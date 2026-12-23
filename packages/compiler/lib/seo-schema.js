import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { parseSource } from './blocks/ast-parser.js';

/** @typedef {(expression: string, propName: string) => string} TranslateFn Turns a JS expression into PHP, or returns "" when it can't. */

export function extractBalancedJsxExpression(src, propName) {
  const regex = new RegExp(`\\b${propName}\\s*=\\s*\\{`);
  const match = regex.exec(src);
  if (!match) return '';
  let braces = 1;
  const start = match.index + match[0].length;
  let i = start;
  while (braces > 0 && i < src.length) {
    const ch = src[i];
    if (ch === '"' || ch === "'" || ch === '`') {
      const quote = ch;
      i++;
      while (i < src.length) {
        if (src[i] === '\\') {
          i += 2;
          continue;
        }
        if (src[i] === quote) {
          i++;
          break;
        }
        i++;
      }
      continue;
    }
    if (ch === '/' && src[i + 1] === '/') {
      while (i < src.length && src[i] !== '\n') i++;
      continue;
    }
    if (ch === '/' && src[i + 1] === '*') {
      i += 2;
      while (i < src.length && !(src[i] === '*' && src[i + 1] === '/')) i++;
      i += 2;
      continue;
    }
    if (ch === '{') braces++;
    else if (ch === '}') braces--;
    i++;
  }
  return braces === 0 ? src.slice(start, i - 1).trim() : '';
}

function collectLocalVars(fileSrc) {
  const vars = new Map();
  if (!fileSrc) return vars;
  try {
    const ast = parseSource(fileSrc);
    for (const stmt of ast.program.body) {
      const decl = stmt.type === 'ExportNamedDeclaration' ? stmt.declaration : stmt;
      if (decl?.type === 'VariableDeclaration') {
        for (const d of decl.declarations) {
          if (d.id?.type === 'Identifier' && d.init) {
            vars.set(d.id.name, d.init);
          }
        }
      }
    }
  } catch {
    // Fall back to regex only if full file fails to parse
  }
  return vars;
}

function getObjectKey(prop) {
  if (prop.computed) {
    throw new Error('Computed property keys are not supported in <WpHead schema={...}>');
  }
  const k = prop.key;
  if (k.type === 'Identifier') return k.name;
  if (k.type === 'StringLiteral' || k.type === 'NumericLiteral') return String(k.value);
  throw new Error(`Unsupported schema property key type: ${k.type}`);
}

// JSON for inside <script type="application/ld+json">: a "<" in a value
// (for example "</script>") would end the tag early, so write it as \u003c.
function jsonLd(value) {
  return JSON.stringify(value).replace(/</g, '\\u003c');
}

function serializeAstNode(node, rawSource, fileSrc, localVars, translateFn, depth = 0) {
  if (depth > 32) throw new Error('Schema object nesting too deep');
  if (!node) throw new Error('Empty schema node');

  switch (node.type) {
    case 'ParenthesizedExpression':
    case 'TSAsExpression':
    case 'TSSatisfiesExpression':
    case 'TSTypeAssertion':
      return serializeAstNode(node.expression, rawSource, fileSrc, localVars, translateFn, depth + 1);

    case 'StringLiteral':
      return jsonLd(node.value);

    case 'NumericLiteral':
      return jsonLd(node.value);

    case 'BooleanLiteral':
      return jsonLd(node.value);

    case 'NullLiteral':
      return 'null';

    case 'UnaryExpression':
      if (node.operator === '-' && node.argument?.type === 'NumericLiteral') {
        return jsonLd(-node.argument.value);
      }
      break;

    case 'TemplateLiteral':
      if (node.expressions.length === 0) {
        return jsonLd(node.quasis.map((q) => q.value.cooked ?? q.value.raw).join(''));
      }
      break;

    case 'ArrayExpression': {
      const items = [];
      for (const el of node.elements) {
        if (!el) {
          items.push('null');
        } else if (el.type === 'SpreadElement') {
          throw new Error('Spread elements are not supported in <WpHead schema={...}>');
        } else {
          items.push(serializeAstNode(el, rawSource, fileSrc, localVars, translateFn, depth + 1));
        }
      }
      return `[${items.join(', ')}]`;
    }

    case 'ObjectExpression': {
      const entries = [];
      for (const prop of node.properties) {
        if (prop.type === 'SpreadElement') {
          throw new Error('Spread properties are not supported in <WpHead schema={...}>');
        }
        if (prop.type !== 'ObjectProperty') {
          throw new Error(`Unsupported object member "${prop.type}" in <WpHead schema={...}>`);
        }
        const key = jsonLd(getObjectKey(prop));
        const val = serializeAstNode(prop.value, rawSource, fileSrc, localVars, translateFn, depth + 1);
        entries.push(`${key}: ${val}`);
      }
      return `{ ${entries.join(', ')} }`;
    }

    case 'Identifier': {
      const localInit = localVars.get(node.name);
      if (localInit) {
        return serializeAstNode(localInit, fileSrc, fileSrc, localVars, translateFn, depth + 1);
      }
      const phpVal = translateFn(node.name, '');
      if (phpVal) {
        return phpVal.includes('<?php') ? `"${phpVal}"` : jsonLd(phpVal);
      }
      break;
    }

    default: {
      const exprText = rawSource.slice(node.start, node.end).trim();
      const phpVal = translateFn(exprText, '');
      if (phpVal) {
        // PHP tags stay unescaped inside JSON string quotes; escape literal quotes outside PHP tags.
        if (phpVal.includes('<?php')) {
          return `"${phpVal}"`;
        }
        return jsonLd(phpVal);
      }
      break;
    }
  }

  const snippet = rawSource.slice(node.start, node.end).trim();
  throw new Error(`Cannot serialize <WpHead schema={...}> expression to JSON-LD: ${snippet}`);
}

/**
 * @param {string} schemaExpr
 * @param {string} [fileSrc]
 * @param {TranslateFn} [translateFn]
 * @returns {string}
 */
export function compileSchemaObject(schemaExpr, fileSrc = '', translateFn = () => '') {
  const trimmed = String(schemaExpr || '').trim();
  if (!trimmed) return '';

  const wrapped = `(${trimmed})`;
  const ast = parseSource(wrapped);
  const stmt = ast.program.body[0];
  const expr = stmt?.type === 'ExpressionStatement' ? stmt.expression : null;
  if (!expr) {
    throw new Error('Invalid <WpHead schema={...}> expression');
  }

  const localVars = collectLocalVars(fileSrc);
  const compiled = serializeAstNode(expr, wrapped, fileSrc, localVars, translateFn, 0);

  // Verify the output is valid JSON once any inline PHP tags are replaced by placeholders.
  const testJson = compiled.replace(/<\?php[\s\S]*?\?>/g, '__PHP__');
  JSON.parse(testJson);
  return compiled;
}

/**
 * @param {string} filePath
 * @param {TranslateFn} [translateFn]
 * @returns {Record<string, string>}
 */
export function extractSeoPropsFromSource(filePath, translateFn = () => '') {
  if (!filePath || !existsSync(filePath)) return {};

  let src = readFileSync(filePath, 'utf8');
  src = src.replace(/\{\/\*[\s\S]*?\*\/\}/g, '');

  const seoMatch = src.match(/<(?:SEO|WpHead)\b([^>]*?)(?:\/>|>)/s);
  if (!seoMatch) {
    const importRegex = /import\s+.*?\s+from\s+['"](\.\.?\/[^'"]+)['"]/g;
    let match;
    const dir = path.dirname(filePath);
    while ((match = importRegex.exec(src)) !== null) {
      const relativePath = match[1];
      for (const ext of ['.tsx', '.ts', '.jsx', '.js', '/index.tsx', '/index.ts', '/index.jsx', '/index.js']) {
        const resolvedPath = path.resolve(dir, relativePath + ext);
        if (existsSync(resolvedPath)) {
          const importedProps = extractSeoPropsFromSource(resolvedPath, translateFn);
          if (Object.keys(importedProps).length > 0) {
            return importedProps;
          }
        }
      }
    }
    return {};
  }

  const attribsStr = seoMatch[1];
  const props = {};

  let m;
  const dqPattern = /(\w+)\s*=\s*"([^"]*)"/g;
  while ((m = dqPattern.exec(attribsStr)) !== null) props[m[1]] = m[2];

  const sqPattern = /(\w+)\s*=\s*'([^']*)'/g;
  while ((m = sqPattern.exec(attribsStr)) !== null)
    if (!props[m[1]]) props[m[1]] = m[2];

  const jsxPattern = /(\w+)\s*=\s*\{["']([^"']*)["']\}/g;
  while ((m = jsxPattern.exec(attribsStr)) !== null)
    if (!props[m[1]]) props[m[1]] = m[2];

  const exprPattern = /(\w+)\s*=\s*\{([^}]*)\}/g;
  while ((m = exprPattern.exec(attribsStr)) !== null) {
    const propName = m[1];
    const expression = m[2].trim();
    if (!props[propName]) {
      let resolvedExpression = expression;
      if (/^[a-zA-Z_$][a-zA-Z0-9_$]*$/.test(expression)) {
        const declRegex = new RegExp(
          `(?:const|let|var)\\s+${expression}\\s*=\\s*([^;\\n]+)`,
        );
        const declMatch = src.match(declRegex);
        if (declMatch) {
          resolvedExpression = declMatch[1].trim();
        }
      }
      const phpVal = translateFn(resolvedExpression, propName);
      if (phpVal) {
        props[propName] = phpVal;
      }
    }
  }

  if (attribsStr.includes('schema=')) {
    const rawSchema = extractBalancedJsxExpression(src, 'schema');
    if (rawSchema) {
      const compiledSchema = compileSchemaObject(rawSchema, src, translateFn);
      if (compiledSchema) {
        props['schema'] = compiledSchema;
      }
    }
  }

  return props;
}

export function buildHeadHtml(base, override = {}) {
  const cleanOverride = {};
  for (const [key, val] of Object.entries(override || {})) {
    if (val !== undefined && val !== '') cleanOverride[key] = val;
  }
  const p = { ...base, ...cleanOverride };
  const {
    title,
    description,
    keywords,
    ogTitle,
    ogDescription,
    ogImage,
    ogType = 'website',
    twitterCard = 'summary_large_image',
    twitterCreator,
    canonical,
  } = p;

  const tags = [];
  if (title && !title.includes('FORGEWP')) tags.push(`<title>${title}</title>`);
  if (description)
    tags.push(`<meta name="description" content="${description}">`);
  if (keywords) tags.push(`<meta name="keywords" content="${keywords}">`);
  if (canonical) tags.push(`<link rel="canonical" href="${canonical}">`);

  tags.push(`<meta property="og:type" content="${ogType}">`);
  const ogTitleVal = ogTitle || title;
  if (ogTitleVal && !ogTitleVal.includes('FORGEWP')) {
    tags.push(`<meta property="og:title" content="${ogTitleVal}">`);
  }
  const ogDescVal = ogDescription || description;
  if (ogDescVal)
    tags.push(`<meta property="og:description" content="${ogDescVal}">`);
  if (ogImage) tags.push(`<meta property="og:image" content="${ogImage}">`);

  tags.push(`<meta name="twitter:card" content="${twitterCard}">`);
  if (ogTitleVal && !ogTitleVal.includes('FORGEWP')) {
    tags.push(`<meta name="twitter:title" content="${ogTitleVal}">`);
  }
  if (ogDescVal)
    tags.push(`<meta name="twitter:description" content="${ogDescVal}">`);
  if (twitterCreator)
    tags.push(`<meta name="twitter:creator" content="${twitterCreator}">`);
  if (p.schema) {
    tags.push(`<script type="application/ld+json">\n${p.schema}\n</script>`);
  }

  return tags.join('\n');
}
