import { traverse, tryParseSource } from './ast-parser.js';
import { resolveImportedDefaults } from './editor-scope.js';

/**
 * Local variables of the components nested in a block, collected while their markup is expanded.
 * render.php is one flat scope, so each gets a name of its own there.
 *
 * @typedef {{ declarations: string[], nextId: number, attributes: string[], unboundInEditor?: boolean }} NestedLocals
 */

/**
 * @param {string[]} [attributes] names of the block's attributes
 * @returns {NestedLocals}
 */
export function createNestedLocals(attributes = []) {
  return { declarations: [], nextId: 1, attributes };
}

const SKIP_KEYS = new Set(['loc', 'range', 'extra', 'leadingComments', 'innerComments', 'trailingComments']);

function visit(node, callback) {
  if (!node || typeof node.type !== 'string' || callback(node) === false) return;
  for (const [key, value] of Object.entries(node)) {
    if (SKIP_KEYS.has(key)) continue;
    for (const child of Array.isArray(value) ? value : [value]) {
      if (child && typeof child.type === 'string') visit(child, callback);
    }
  }
}

function contains(node, test) {
  let found = false;
  visit(node, (child) => {
    found ||= test(child);
    return !found;
  });
  return found;
}

const isJsx = (node) => node.type === 'JSXElement' || node.type === 'JSXFragment';
const isFunction = (node) => /Function/.test(node.type);
const isHookCall = (node) =>
  node.type === 'CallExpression' && node.callee.type === 'Identifier' && /^use[A-Z]/.test(node.callee.name);
const isPath = (node) =>
  node.type === 'Identifier' || (node.type === 'MemberExpression' && !node.computed && isPath(node.object));
const isLiteral = (node) => /^(?:String|Numeric|Boolean|Null)Literal$/.test(node.type);
const keyName = (property) => property.key.name ?? property.key.value;

function withoutTypes(node) {
  return ['TSAsExpression', 'TSNonNullExpression', 'TSSatisfiesExpression', 'ParenthesizedExpression'].includes(node.type)
    ? withoutTypes(node.expression)
    : node;
}

/** A string in single quotes, where PHP leaves a `$` alone. Control characters need double ones. */
function quote(text) {
  // eslint-disable-next-line no-control-regex
  if (/[\u0000-\u001f]/.test(text)) return JSON.stringify(text);
  return `'${text.replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`;
}

function toSource(value) {
  if (typeof value === 'string') return quote(value);
  if (Array.isArray(value)) return `[${value.map(toSource).join(', ')}]`;
  if (!value || typeof value !== 'object') return String(value);
  return `{ ${Object.entries(value).map(([key, item]) => `${quote(key)}: ${toSource(item)}`).join(', ')} }`;
}

/** Names that an expression reads. Property names are left out. */
function namesIn(text) {
  const names = new Set();
  const ast = tryParseSource(`(${text})`);
  if (!ast) return names;
  traverse(ast, {
    'Identifier|JSXIdentifier'(path) {
      if (path.isReferencedIdentifier()) names.add(path.node.name);
    },
  });
  return names;
}

/** Names that the parameters of a loop's callback declare. */
export function loopNamesOf(params) {
  const names = [];
  for (const param of params) visit(param, (node) => void (node.type === 'Identifier' && names.push(node.name)));
  return names;
}

function applyEdits(text, offset, edits) {
  return edits
    .sort((a, b) => b.start - a.start)
    .reduce((out, { start, end, value }) => out.slice(0, start - offset) + value + out.slice(end - offset), text);
}

function findComponent(ast, name) {
  let found = null;
  traverse(ast, {
    Function(path) {
      const { parent, node } = path;
      const ownName = node.id?.name ?? (parent.type === 'VariableDeclarator' ? parent.id.name : null);
      if (ownName !== name) return;
      found = path;
      path.stop();
    },
  });
  return found;
}

/** The attributes of `<Card title="A" {...attributes}>`: values by prop name, and whether any are spread. */
function readCallSite(element, text) {
  const props = new Map();
  let spreadsAttributes = false;
  let spreadsOther = false;
  for (const attribute of element.openingElement.attributes) {
    if (attribute.type === 'JSXSpreadAttribute') {
      if (attribute.argument.type === 'Identifier' && attribute.argument.name === 'attributes') spreadsAttributes = true;
      else spreadsOther = true;
      continue;
    }
    if (attribute.name.type !== 'JSXIdentifier') continue;
    const { value } = attribute;
    let expression = 'true';
    if (value?.type === 'StringLiteral') expression = quote(value.value);
    else if (value?.type === 'JSXExpressionContainer') {
      const inner = withoutTypes(value.expression);
      expression = isLiteral(inner) ? toSource(inner.value ?? null) : text.slice(inner.start, inner.end);
    } else if (value) expression = text.slice(value.start, value.end);
    props.set(attribute.name.name, { expression, source: text.slice(attribute.start, attribute.end) });
  }
  const children = element.closingElement
    ? text.slice(element.openingElement.end, element.closingElement.start)
    : '';
  if (children.trim()) props.set('children', { expression: `<>${children}</>`, markup: children });
  return { props, spreadsAttributes, spreadsOther };
}

/**
 * Markup of a component nested in a block, with its props, children and local variables bound.
 *
 * Props are written as what the parent passes. A local variable is written as its value, except
 * where the value reads WordPress (`useWpMeta(...)`) or is a list: those are declared once, under
 * a new name, in `locals`.
 *
 * @param {{ jsx: string, sourceCode: string, sourceFilePath: string }} component
 * @param {string} name
 * @param {any} element call site
 * @param {string} text source that `element` was parsed from
 * @param {{ themeRoot: string, locals: NestedLocals, loopNames: Set<string> }} context
 *   `loopNames` are the variables of the loops around the call site, which have no value outside them.
 *   In a `<WpQueryLoop>`, it has that name too: hooks read each post of the loop there.
 * @returns {string}
 */
export function bindNestedComponent(component, name, element, text, { themeRoot, locals, loopNames }) {
  const { jsx, sourceCode, sourceFilePath } = component;
  const ast = tryParseSource(sourceCode);
  const fn = ast && findComponent(ast, name);
  const jsxStart = fn ? sourceCode.indexOf(jsx, fn.node.start) : -1;
  if (jsxStart === -1 || jsxStart > fn.node.end) return jsx;

  const callSite = readCallSite(element, text);
  /** Value of each binding, by the binding itself, so that a shadowed name is left alone. */
  const values = new Map();
  /** Bindings of a component's whole `props` object. */
  const propObjects = new Set();
  const edits = [];
  const bind = (id, value) => {
    const binding = fn.scope.getBinding(id);
    if (binding && value !== null) values.set(binding, value);
  };

  /** What the parent passes for a prop, or null when that isn't known. */
  const propValue = (key, fallback) => {
    const passed = callSite.props.get(key)?.expression;
    if (passed !== undefined) return passed;
    if (key === 'setAttributes' || callSite.spreadsOther) return null;
    // <Hero /> with no props at all reads the block's attributes by name.
    if (callSite.props.size === 0 && !callSite.spreadsAttributes && locals.attributes.includes(key)) {
      return `attributes.${key}`;
    }
    if (!callSite.spreadsAttributes) return fallback ?? 'null';
    return fallback === null ? `attributes.${key}` : `attributes.${key} ?? ${fallback}`;
  };

  /** Edits that put the known values into source from `start` to `end`. */
  const editsWithin = (start, end) => {
    const found = [];
    const add = (from, to, value) => {
      if (from >= start && to <= end) found.push({ start: from, end: to, value });
    };
    for (const [binding, value] of values) {
      for (const { node, parent, parentPath } of binding.referencePaths) {
        if (node.start < start || node.end > end) continue;
        if (node.type === 'JSXIdentifier') {
          // <Icon /> with a component passed as a prop.
          if (/^[A-Z]\w*$/.test(value)) add(node.start, node.end, value);
        } else if (parent.type === 'ObjectProperty' && parent.shorthand) {
          add(parent.start, parent.end, `${node.name}: ${value}`);
        } else if (
          parent.type === 'JSXExpressionContainer' &&
          value.startsWith('<') &&
          isJsx(parentPath.parent)
        ) {
          // An element as a child needs no braces.
          add(parent.start, parent.end, value.replace(/^<>([\s\S]*)<\/>$/, '$1'));
        } else {
          const standsAlone =
            parent.type === 'JSXExpressionContainer' || /^(?:[\w$]+(?:\.[\w$]+)*|'[^'\\]*')$/.test(value);
          add(node.start, node.end, standsAlone ? value : `(${value})`);
        }
      }
    }
    for (const binding of propObjects) {
      for (const { node, parent } of binding.referencePaths) {
        if (parent.type !== 'MemberExpression' || parent.object !== node || parent.computed) continue;
        const value = propValue(parent.property.name, null);
        if (value !== null) add(parent.start, parent.end, /^[\w$.]+$/.test(value) ? value : `(${value})`);
      }
    }
    return found;
  };

  // Constants of the component's file, and the defaults it imports from its schema.
  for (const statement of ast.program.body) {
    const declaration = statement.type === 'ExportNamedDeclaration' ? statement.declaration : statement;
    if (declaration?.type !== 'VariableDeclaration' || declaration.kind !== 'const') continue;
    for (const { id, init } of declaration.declarations) {
      if (id.type === 'Identifier' && init && isLiteral(withoutTypes(init))) {
        bind(id.name, toSource(withoutTypes(init).value ?? null));
      }
    }
  }
  for (const [local, defaults] of Object.entries(resolveImportedDefaults(sourceCode, sourceFilePath, themeRoot))) {
    for (const { parent, node } of fn.scope.getBinding(local)?.referencePaths ?? []) {
      if (parent.type !== 'MemberExpression' || parent.object !== node || parent.computed) continue;
      const value = toSource(defaults[parent.property.name] ?? null);
      edits.push({ start: parent.start, end: parent.end, value });
    }
  }
  const withDefaults = (node) =>
    applyEdits(sourceCode.slice(node.start, node.end), node.start, [
      ...editsWithin(node.start, node.end),
      ...edits.filter(({ start, end }) => start >= node.start && end <= node.end),
    ]);

  const readsLoop = (value) =>
    [...namesIn(value)].some((id) => loopNames.has(id) || (loopNames.has('WpQueryLoop') && id.startsWith('useWp')));
  const declare = (id, value) => {
    const unique = `${id}__${locals.nextId++}`;
    locals.declarations.push(`const ${unique} = ${value};`);
    return unique;
  };

  /** Properties taken out of the props, or out of another object. */
  const bindPattern = (pattern, valueOf) => {
    const taken = [];
    for (const property of pattern.properties) {
      if (property.type !== 'ObjectProperty' || property.computed) continue;
      taken.push(keyName(property));
      const hasDefault = property.value.type === 'AssignmentPattern';
      const target = hasDefault ? property.value.left : property.value;
      if (target.type !== 'Identifier') continue;
      const fallback = hasDefault ? withDefaults(withoutTypes(property.value.right)) : null;
      const value = valueOf(keyName(property), fallback);
      // A default list, such as `photos = defaults.photos`, can be read more than once.
      const isDefaultList = value !== null && value === fallback && value.startsWith('[') && !readsLoop(value);
      bind(target.name, isDefaultList ? declare(target.name, value) : value);
    }
    const rest = pattern.properties.find((property) => property.type === 'RestElement');
    return { taken, rest: rest ? fn.scope.getBinding(rest.argument.name) : null };
  };
  const bindProps = (pattern) => {
    const { taken, rest } = bindPattern(pattern, propValue);
    if (!rest) return;
    forward(rest, taken);
  };
  /** `{...rest}` as the attributes that the parent passes, and its children where the element has none. */
  const forward = (binding, taken) => {
    const forwarded = [...callSite.props]
      .filter(([key, { source }]) => source && !taken.includes(key) && !['key', 'ref'].includes(key))
      .map(([, { source }]) => source)
      .join(' ');
    const children = taken.includes('children') ? '' : (callSite.props.get('children')?.markup ?? '');
    for (const { parent, parentPath } of binding.referencePaths) {
      if (parent.type !== 'JSXSpreadAttribute') continue;
      edits.push({ start: parent.start, end: parent.end, value: forwarded });
      const element = parentPath.parentPath.parent;
      if (!children || element.children.length > 0) continue;
      const tag = element.openingElement;
      edits.push(
        tag.selfClosing
          ? { start: tag.end - 2, end: tag.end, value: `>${children}</${sourceCode.slice(tag.name.start, tag.name.end)}>` }
          : { start: tag.end, end: tag.end, value: children },
      );
    }
  };

  const [param] = fn.node.params;
  if (param?.type === 'ObjectPattern') bindProps(param);
  else if (param?.type === 'Identifier') {
    propObjects.add(fn.scope.getBinding(param.name));
    forward(fn.scope.getBinding(param.name), []);
  }

  for (const statement of fn.node.body.type === 'BlockStatement' ? fn.node.body.body : []) {
    if (statement.type !== 'VariableDeclaration') continue;
    for (const { id, init: typed } of statement.declarations) {
      if (!typed) continue;
      const init = withoutTypes(typed);
      if (id.type === 'ObjectPattern') {
        if (init.type === 'Identifier' && propObjects.has(fn.scope.getBinding(init.name))) bindProps(id);
        else if (isPath(init)) {
          const object = withDefaults(init);
          bindPattern(id, (key, fallback) => (fallback === null ? `${object}.${key}` : `${object}.${key} ?? ${fallback}`));
        }
        continue;
      }
      // A helper function stays a call, and a variable that changes has no single value.
      if (id.type !== 'Identifier' || isFunction(init) || !fn.scope.getBinding(id.name)?.constant) continue;
      const value = withDefaults(init);
      const isLooped = fn.scope.getBinding(id.name).referencePaths.some(
        ({ parent, node }) => parent.type === 'MemberExpression' && parent.object === node && parent.property.name === 'map',
      );
      const isDeclared =
        !contains(init, isJsx) &&
        ((isLooped && !isPath(init)) ||
          contains(init, (node) => isHookCall(node) || node.type === 'ArrayExpression' || node.type === 'ObjectExpression'));
      bind(id.name, isDeclared && !readsLoop(value) ? declare(id.name, value) : value);
    }
  }

  // A loop in this component must not reuse a name that a value from outside it reads.
  const outsideNames = new Set([...values.values()].flatMap((value) => [...namesIn(value)]));
  fn.traverse({
    Function(path) {
      for (const [id, binding] of Object.entries(path.scope.bindings)) {
        if (outsideNames.has(id)) values.set(binding, `${id}__${locals.nextId++}`);
      }
    },
  });
  for (const [binding, value] of values) {
    if (binding.scope === fn.scope || binding.scope.block === ast.program) continue;
    const { node, parent } = findDeclaration(binding);
    if (node.start < jsxStart) continue;
    const shorthand = parent?.type === 'ObjectProperty' && parent.shorthand;
    edits.push({ start: node.start, end: node.start + node.name.length, value: shorthand ? `${node.name}: ${value}` : value });
  }

  const jsxEnd = jsxStart + jsx.length;
  return applyEdits(jsx, jsxStart, [
    ...editsWithin(jsxStart, jsxEnd),
    ...edits.filter(({ start, end }) => start >= jsxStart && end <= jsxEnd),
  ]);
}

/** The name in `(item) =>` or `({ title }) =>`, with the property that holds it. */
function findDeclaration(binding) {
  let parent = null;
  visit(binding.path.node, (node) => {
    if (node.type === 'ObjectProperty' && (node.value === binding.identifier || node.value.left === binding.identifier)) {
      parent = node;
    }
    return !parent;
  });
  return { node: binding.identifier, parent };
}
