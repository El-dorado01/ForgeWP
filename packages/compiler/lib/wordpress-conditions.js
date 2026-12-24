import { parse } from '@babel/parser';
import traverseModule from '@babel/traverse';

const traverse = traverseModule.default || traverseModule;

/**
 * `{readTime && <p>{readTime} min read</p>}` has to be decided on the visitor's site.
 *
 * During export a data hook returns a token such as `__FORGEWP_CUSTOM_FIELD__read_time__`,
 * which JavaScript always treats as true, so the condition used to disappear and WordPress
 * printed the element for every post. The SSR loader rewrites `&&` and `? :` in JSX children
 * into calls to `whenWordPress()`, which leaves markers around the element when a condition is
 * a token. `compileConditionMarkers()` turns those markers into a PHP `if`.
 */

const IMPORT_NAME = '__forgewpWhen';
const START = 'forgewp-if-start';
const ELSE = 'forgewp-if-else';
const END = 'forgewp-if-end';

/** Tokens for values that are always there, so there is nothing to ask WordPress. */
const ALWAYS_SET = /^__FORGEWP_(?:ASSET__|THEME_URI__|HOME_URL__|I18N_|ROUTELINK:|PAGELINK_|URLENCODE_)/;

/**
 * @param {string} code Source of a theme component
 * @param {string} runtimeUrl Module specifier that exports `whenWordPress`
 * @returns {string}
 */
export function rewriteJsxConditions(code, runtimeUrl) {
  if (!/&&|\?/.test(code)) return code;
  let ast;
  try {
    ast = parse(code, { sourceType: 'module', plugins: ['jsx', 'typescript'], tokens: true });
  } catch {
    return code; // The loader reports syntax errors itself.
  }

  const edits = [];
  const insert = (at, text) => edits.push({ start: at, end: at, text });
  // Only the operator is replaced, so parentheses and comments around it stay balanced.
  const replaceOperator = (operator, from, to, text) => {
    const token = ast.tokens.find(
      (t) => t.start >= from && t.end <= to && code.slice(t.start, t.end) === operator,
    );
    if (!token) return false;
    edits.push({ start: token.start, end: token.end, text });
    return true;
  };

  const rewrite = (node) => {
    const before = edits.length;
    if (node.type === 'ConditionalExpression') {
      insert(node.start, `${IMPORT_NAME}([() => (`);
      const ok =
        replaceOperator('?', node.test.end, node.consequent.start, ')], () => (') &&
        replaceOperator(':', node.consequent.end, node.alternate.start, '), () => (');
      insert(node.end, '))');
      if (!ok) edits.length = before;
      return;
    }
    // `a && b && <p />` is ((a && b) && <p />): every operand but the last is a condition.
    const operands = [node.right];
    let left = node.left;
    while (left.type === 'LogicalExpression' && left.operator === '&&' && !left.extra?.parenthesized) {
      operands.unshift(left.right);
      left = left.left;
    }
    operands.unshift(left);
    insert(node.start, `${IMPORT_NAME}([() => (`);
    let ok = true;
    for (let i = 1; i < operands.length; i++) {
      const last = i === operands.length - 1;
      ok = ok && replaceOperator('&&', operands[i - 1].end, operands[i].start, last ? ')], () => (' : '), () => (');
    }
    insert(node.end, '))');
    if (!ok) edits.length = before;
  };

  traverse(ast, {
    JSXExpressionContainer(path) {
      if (!path.parentPath.isJSXElement() && !path.parentPath.isJSXFragment()) return;
      const { expression } = path.node;
      if (
        expression.type === 'ConditionalExpression' ||
        (expression.type === 'LogicalExpression' && expression.operator === '&&')
      ) {
        rewrite(expression);
      }
    },
  });
  if (edits.length === 0) return code;

  let result = code;
  edits
    .map((edit, order) => ({ ...edit, order }))
    .sort((a, b) => b.start - a.start || b.order - a.order)
    .forEach(({ start, end, text }) => {
      result = result.slice(0, start) + text + result.slice(end);
    });
  return `import { whenWordPress as ${IMPORT_NAME} } from ${JSON.stringify(runtimeUrl)};\n${result}`;
}

function isWordPressValue(value) {
  return typeof value === 'string' && value.startsWith('__FORGEWP_') && !ALWAYS_SET.test(value);
}

/**
 * @param {Array<() => unknown>} conditions Operands of the condition, in order
 * @param {() => unknown} whenTrue
 * @param {(() => unknown)} [whenFalse] Omitted for `&&`
 */
export function whenWordPress(conditions, whenTrue, whenFalse) {
  const tests = [];
  for (const condition of conditions) {
    const value = condition();
    if (isWordPressValue(value)) tests.push(value);
    else if (!value) return whenFalse ? whenFalse() : value;
  }
  if (tests.length === 0) return whenTrue();

  const { createElement, Fragment } = globalThis.React;
  return createElement(
    Fragment,
    null,
    createElement(START, null, ...tests.map((test, i) => createElement('forgewp-if-test', { key: i }, test))),
    whenTrue(),
    whenFalse ? createElement(ELSE) : null,
    whenFalse ? whenFalse() : null,
    createElement(END),
  );
}

/**
 * Runs before the token passes of processMarkup(): each test keeps its token, so whatever
 * PHP prints the value also decides whether there is one.
 *
 * @param {string} html
 * @returns {string}
 */
export function compileConditionMarkers(html) {
  if (!html.includes(`<${START}>`)) return html;
  return html
    .replace(new RegExp(`<${START}>([\\s\\S]*?)</${START}>`, 'g'), (_match, body) => {
      const tests = [...body.matchAll(/<forgewp-if-test>([\s\S]*?)<\/forgewp-if-test>/g)].map((m) => m[1]);
      const buffers = tests
        .map((token) =>
          token === '__FORGEWP_THE_CONTENT__'
            ? '<?php $forgewp_if[] = trim( get_the_content() ); ?>'
            : `<?php ob_start(); ?>${token}<?php $forgewp_if[] = ${
                isBooleanMeta(token)
                  ? "in_array( trim( ob_get_clean() ), array( '1', 'true' ), true ) ? '1' : ''"
                  : 'trim( ob_get_clean() )'
              }; ?>`,
        )
        .join('');
      return `<?php $forgewp_if = array(); ?>${buffers}<?php if ( ! in_array( '', $forgewp_if, true ) ) : ?>`;
    })
    .replace(new RegExp(`<${ELSE}></${ELSE}>`, 'g'), '<?php else : ?>')
    .replace(new RegExp(`<${END}></${END}>`, 'g'), '<?php endif; ?>');
}

/** A field whose default is `true` or `false` is a switch: WordPress stores it as "1" or "0". */
function isBooleanMeta(token) {
  return /^__FORGEWP_META_.*_DEFAULT_(?:true|false)__$/i.test(token);
}

/**
 * `useWpOption('contact_email')` without a second argument shows the default declared in
 * cms/site-options in the local preview. Give WordPress the same default. Theme mods likewise.
 *
 * @param {string} html
 * @param {{ options?: Record<string, { default?: unknown }>, themeMods?: Record<string, unknown> }} config
 * @returns {string}
 */
export function applyDeclaredDefaults(html, config) {
  if (!html) return html;
  const encode = (value) => encodeURIComponent(String(value)).replace(/_/g, '%5F').replace(/'/g, '%27');
  const fill = (kind, read) => (match, name) => {
    const value = read(name);
    return value === undefined || value === null || value === '' || typeof value === 'object'
      ? match
      : `__FORGEWP_${kind}_${name}_DEFAULT_${encode(value)}__`;
  };
  return html
    .replace(/__FORGEWP_OPTION_((?:(?!_DEFAULT_)[a-zA-Z0-9_-])+)_DEFAULT___/g, fill('OPTION', (name) => config?.options?.[name]?.default))
    .replace(/__FORGEWP_THEME_MOD_((?:(?!_DEFAULT_)[a-zA-Z0-9_-])+)_DEFAULT___/g, fill('THEME_MOD', (name) => config?.themeMods?.[name]));
}
