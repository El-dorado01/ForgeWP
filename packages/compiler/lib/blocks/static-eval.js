/**
 * Statically evaluate a pure-data expression node (Phase 3): object/array
 * literals, string/number/boolean/null literals, expressionless template
 * literals, unary +/-/!, spreads of statically-known values, `as const` /
 * satisfies unwrapping, identifiers resolved from `bindings`, and calls to
 * whitelisted `callables` (the defineEditable field helpers) whose arguments
 * are themselves static. Anything else throws — the caller decides whether
 * to fall back to the legacy `new Function` eval. No arbitrary code
 * execution on this path, and no stub-scope maintenance.
 */
export function evaluateStaticNode(node, bindings = {}, callables = {}) {
  switch (node.type) {
    case 'StringLiteral':
    case 'NumericLiteral':
    case 'BooleanLiteral':
      return node.value;
    case 'NullLiteral':
      return null;
    case 'Identifier':
      if (node.name === 'undefined') return undefined;
      if (Object.prototype.hasOwnProperty.call(bindings, node.name))
        return bindings[node.name];
      throw new Error(`unresolvable identifier "${node.name}"`);
    case 'TemplateLiteral':
      if (node.expressions.length === 0) return node.quasis[0].value.cooked;
      throw new Error('template literal with expressions');
    case 'UnaryExpression': {
      const v = evaluateStaticNode(node.argument, bindings, callables);
      if (node.operator === '-') return -v;
      if (node.operator === '+') return +v;
      if (node.operator === '!') return !v;
      throw new Error(`unary ${node.operator}`);
    }
    case 'TSAsExpression':
    case 'TSSatisfiesExpression':
    case 'TSNonNullExpression':
    case 'TSTypeAssertion':
    case 'ParenthesizedExpression':
      return evaluateStaticNode(node.expression, bindings, callables);
    case 'ArrayExpression': {
      const arr = [];
      for (const el of node.elements) {
        if (el === null) continue;
        if (el.type === 'SpreadElement') {
          arr.push(...evaluateStaticNode(el.argument, bindings, callables));
        } else {
          arr.push(evaluateStaticNode(el, bindings, callables));
        }
      }
      return arr;
    }
    case 'ObjectExpression': {
      const obj = {};
      for (const prop of node.properties) {
        if (prop.type === 'SpreadElement') {
          Object.assign(
            obj,
            evaluateStaticNode(prop.argument, bindings, callables),
          );
          continue;
        }
        if (prop.type !== 'ObjectProperty' || prop.computed)
          throw new Error(`object ${prop.type}`);
        const key =
          prop.key.type === 'Identifier'
            ? prop.key.name
            : prop.key.type === 'StringLiteral' ||
                prop.key.type === 'NumericLiteral'
              ? String(prop.key.value)
              : null;
        if (key === null) throw new Error('non-static object key');
        obj[key] = evaluateStaticNode(prop.value, bindings, callables);
      }
      return obj;
    }
    case 'CallExpression': {
      if (
        node.callee.type === 'Identifier' &&
        Object.prototype.hasOwnProperty.call(callables, node.callee.name)
      ) {
        const args = node.arguments.map((a) =>
          evaluateStaticNode(a, bindings, callables),
        );
        return callables[node.callee.name](...args);
      }
      throw new Error(
        `call to ${node.callee.type === 'Identifier' ? node.callee.name : node.callee.type}`,
      );
    }
    default:
      throw new Error(node.type);
  }
}
