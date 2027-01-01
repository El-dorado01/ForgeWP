import { traverse, tryParseSource } from './ast-parser.js';
import { evaluateStaticNode } from './static-eval.js';

const isPlainObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
const isJsx = (node) => node?.type === 'JSXElement' || node?.type === 'JSXFragment';
const isMember = (node) =>
  (node.type === 'MemberExpression' || node.type === 'OptionalMemberExpression') && !node.computed;

/**
 * Blocks are compiled from a component's markup alone. A list declared above the component
 * (`const photos = [{ … }]`) isn't part of it, so `{photos.map((photo) => <img src={photo.src} />)}`
 * had nothing to loop over and printed nothing. This writes the items out, one copy of the
 * markup each. Lists with values that are only known in WordPress are left as they are.
 *
 * It also drops type assertions on attributes, as in `style={{ … } as CSSProperties}`: the
 * markup emitters look for the object itself.
 *
 * @param {string} code
 * @returns {string}
 */
export function writeOutStaticLists(code) {
  let out = code;
  if (/\.map\(/.test(out) && /^\s*(?:export\s+)?const\s/m.test(out)) {
    out = rewrite(out, (edits) => ({
      JSXExpressionContainer(path) {
        const { expression } = path.node;
        if (!isJsx(path.parent) || !isMapCall(expression)) return;
        const list = expression.callee.object;
        if (list.type !== 'Identifier') return;
        const items = topLevelList(path.scope.getBinding(list.name));
        const text = items && writeOutItems(path.get('expression'), items, out);
        if (text === null || text === undefined) return;
        edits.push([path.node.start, path.node.end, text]);
        path.skip();
      },
    }));
  }
  if (/=\{[\s\S]*?\b(?:as|satisfies)\s/.test(out)) {
    out = rewrite(out, (edits) => ({
      JSXAttribute({ node }) {
        const expression = node.value?.type === 'JSXExpressionContainer' ? node.value.expression : null;
        if (expression?.type !== 'TSAsExpression' && expression?.type !== 'TSSatisfiesExpression') return;
        let value = expression;
        while (value.type === 'TSAsExpression' || value.type === 'TSSatisfiesExpression') value = value.expression;
        edits.push([expression.start, expression.end, out.slice(value.start, value.end)]);
      },
    }));
  }
  return out;
}

function rewrite(code, visitor) {
  const ast = tryParseSource(code);
  if (!ast) return code;
  const edits = [];
  traverse(ast, visitor(edits));
  return applyEdits(code, edits);
}

function applyEdits(code, edits, offset = 0) {
  return edits
    .sort((a, b) => b[0] - a[0])
    .reduce((text, [start, end, value]) => text.slice(0, start - offset) + value + text.slice(end - offset), code);
}

function isMapCall(node) {
  return (
    node.type === 'CallExpression' &&
    isMember(node.callee) &&
    node.callee.property.name === 'map' &&
    node.arguments.length === 1 &&
    node.arguments[0].type === 'ArrowFunctionExpression'
  );
}

/** The items of a `const` array at the top of the file, or null when a value isn't static. */
function topLevelList(binding) {
  if (!binding || binding.kind !== 'const' || binding.scope.block.type !== 'Program') return null;
  const init = binding.path.isVariableDeclarator() ? binding.path.node.init : null;
  if (!init || binding.path.node.id.type !== 'Identifier') return null;
  const bindings = {};
  for (const [name, other] of Object.entries(binding.scope.bindings)) {
    if (other === binding || other.kind !== 'const' || !other.path.isVariableDeclarator()) continue;
    try {
      bindings[name] = evaluateStaticNode(other.path.node.init);
    } catch {
      // Not static. A list that uses it isn't either.
    }
  }
  try {
    const items = evaluateStaticNode(init, bindings);
    return Array.isArray(items) ? items : null;
  } catch {
    return null;
  }
}

/** The markup of `list.map((item, index) => <JSX/>)` for each item, or null when it can't be written out. */
function writeOutItems(callPath, items, code) {
  const arrow = callPath.get('arguments.0');
  const [itemParam, indexParam] = arrow.node.params;
  if (arrow.node.params.length > 2 || (indexParam && indexParam.type !== 'Identifier')) return null;

  let body = arrow.get('body');
  if (body.isBlockStatement()) {
    const [only, more] = body.get('body');
    if (more || !only?.isReturnStatement()) return null;
    body = only.get('argument');
  }
  if (!isJsx(body.node)) return null;

  const copies = [];
  for (const [index, item] of items.entries()) {
    const values = itemParam ? paramValues(itemParam, item) : new Map();
    if (!values) return null;
    if (indexParam) values.set(indexParam.name, index);
    const edits = [];
    for (const [name, value] of values) {
      for (const reference of arrow.scope.getBinding(name)?.referencePaths ?? []) {
        const edit = writeOutReference(reference, value, code);
        if (!edit) return null;
        edits.push(edit);
      }
    }
    // The markup of a list inside this one was written out whole.
    const outer = edits.filter(
      ([start, end], i) => !edits.some(([s, e], j) => j !== i && s <= start && e >= end && (s < start || e > end)),
    );
    copies.push(applyEdits(code.slice(body.node.start, body.node.end), outer, body.node.start));
  }
  return copies.join('\n');
}

/** Parameter name → value for one item, or null for a pattern this doesn't follow. */
function paramValues(param, item) {
  if (param.type === 'Identifier') return new Map([[param.name, item]]);
  if (param.type !== 'ObjectPattern' || !isPlainObject(item)) return null;
  const values = new Map();
  for (const property of param.properties) {
    if (property.type !== 'ObjectProperty' || property.computed) return null;
    let value = item[property.key.name ?? property.key.value];
    let target = property.value;
    if (target.type === 'AssignmentPattern') {
      if (value === undefined) {
        try {
          value = evaluateStaticNode(target.right);
        } catch {
          return null;
        }
      }
      target = target.left;
    }
    if (target.type !== 'Identifier') return null;
    values.set(target.name, value);
  }
  return values;
}

/** One use of an item (`photo`, `photo.src`) as [start, end, text], or null when it can't be a plain value. */
function writeOutReference(reference, value, code) {
  if (!reference.isIdentifier()) return null; // <item.icon />, <Icon />
  let path = reference;
  while (isPlainObject(value) && isMember(path.parent) && path.parent.object === path.node) {
    value = value[path.parent.property.name];
    path = path.parentPath;
  }

  const call = path.parentPath?.parentPath;
  if (Array.isArray(value) && call && isMapCall(call.node) && call.node.callee.object === path.node) {
    const container = call.parentPath;
    const text = container.isJSXExpressionContainer() && isJsx(container.parent) ? writeOutItems(call, value, code) : null;
    // Its own items can still refer to this one: leave the whole list alone then.
    return text === null || usesOuterItem(call, reference) ? null : [container.node.start, container.node.end, text];
  }

  const { node, parent } = path;
  if (parent.type === 'JSXSpreadAttribute') return null;
  const text = toSource(value);
  if (parent.type === 'ObjectProperty' && parent.shorthand) {
    return [parent.start, parent.end, `${parent.key.name}: ${text}`];
  }
  return [node.start, node.end, text];
}

function usesOuterItem(call, reference) {
  const binding = reference.scope.getBinding(reference.node.name);
  const { start, end } = call.node.arguments[0];
  return Boolean(binding?.referencePaths.some(({ node }) => node.start >= start && node.end <= end));
}

function toSource(value) {
  if (value === undefined) return 'undefined';
  if (typeof value === 'number' && value < 0) return `(${value})`;
  return isPlainObject(value) ? `(${JSON.stringify(value)})` : JSON.stringify(value);
}
