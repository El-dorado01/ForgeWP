import fs from 'node:fs';
import path from 'node:path';
import { parseSource, traverse } from '../blocks/ast-parser.js';
import { findDataModule, getProjectExtensions } from '../project-language.js';

/**
 * Converts a Babel AST literal/object/array node to a JS value.
 * Unwraps defineTranslations({...}) (and other) call wrappers.
 */
function astToValue(node) {
  if (!node) return null;
  switch (node.type) {
    case 'StringLiteral':
      return node.value;
    case 'NumericLiteral':
      return node.value;
    case 'BooleanLiteral':
      return node.value;
    case 'NullLiteral':
      return null;
    case 'ArrayExpression':
      return node.elements.map((el) => astToValue(el));
    case 'ObjectExpression': {
      const obj = {};
      for (const prop of node.properties) {
        if (prop.type === 'ObjectProperty') {
          const key = prop.key.name || prop.key.value;
          obj[key] = astToValue(prop.value);
        }
      }
      return obj;
    }
    case 'UnaryExpression': {
      if (node.operator === '-' && node.argument?.type === 'NumericLiteral') {
        return -node.argument.value;
      }
      return null;
    }
    case 'CallExpression': {
      if (node.arguments && node.arguments[0]) {
        return astToValue(node.arguments[0]);
      }
      return null;
    }
    case 'TSAsExpression':
    case 'TSSatisfiesExpression':
    case 'TSTypeAssertion':
    case 'TSNonNullExpression':
      return astToValue(node.expression);
    default:
      return null;
  }
}

function isLocaleMap(value) {
  return value && typeof value === 'object' && !Array.isArray(value);
}

export function translationsSourcePath(themeRoot) {
  const scriptPath = findDataModule(path.join(themeRoot, 'cms', 'translations'));
  const jsonPath = path.join(themeRoot, 'cms', 'translations.json');
  if (scriptPath) return scriptPath;
  if (fs.existsSync(jsonPath)) return jsonPath;
  return null;
}

/**
 * Loads i18n dictionaries from cms/translations.{ts,mjs,js} (preferred) or cms/translations.json.
 *
 * @param {string} themeRoot
 * @returns {Record<string, Record<string, string>>}
 */
export function loadTranslationsData(themeRoot) {
  const scriptPath = findDataModule(path.join(themeRoot, 'cms', 'translations'));
  const jsonPath = path.join(themeRoot, 'cms', 'translations.json');

  if (scriptPath) {
    try {
      const code = fs.readFileSync(scriptPath, 'utf8');
      const ast = parseSource(code);
      let extracted = null;

      traverse(ast, {
        ExportNamedDeclaration(astPath) {
          const decl = astPath.node.declaration;
          if (decl && decl.declarations) {
            for (const d of decl.declarations) {
              if (d.id?.name === 'translations' && d.init) {
                extracted = astToValue(d.init);
              }
            }
          }
        },
        ExportDefaultDeclaration(astPath) {
          if (!extracted && astPath.node.declaration) {
            extracted = astToValue(astPath.node.declaration);
          }
        },
      });

      if (isLocaleMap(extracted)) return extracted;
      if (extracted && isLocaleMap(extracted.translations)) return extracted.translations;
    } catch (e) {
      console.warn(`⚠️  [ForgeWP i18n] Could not load ${scriptPath}: ${e.message}`);
    }
  }

  if (fs.existsSync(jsonPath)) {
    try {
      const raw = JSON.parse(fs.readFileSync(jsonPath, 'utf8'));
      if (isLocaleMap(raw)) return raw;
    } catch (e) {
      console.warn(`⚠️  [ForgeWP i18n] Could not parse ${jsonPath}: ${e.message}`);
    }
  }

  return {};
}

/**
 * Writes translations back to cms/translations.{ts,mjs,js} when that file exists,
 * otherwise to cms/translations.json. Creates a script file in the project's language when neither exists.
 *
 * @param {string} themeRoot
 * @param {Record<string, Record<string, string>>} translations
 * @returns {string} absolute path written
 */
export function writeTranslationsData(themeRoot, translations) {
  const cmsDir = path.join(themeRoot, 'cms');
  if (!fs.existsSync(cmsDir)) {
    fs.mkdirSync(cmsDir, { recursive: true });
  }

  const existing = findDataModule(path.join(cmsDir, 'translations'));
  const scriptPath = existing || path.join(cmsDir, `translations${getProjectExtensions(themeRoot).scriptExt}`);
  const jsonPath = path.join(cmsDir, 'translations.json');
  const body = JSON.stringify(translations, null, 2);

  if (existing || !fs.existsSync(jsonPath)) {
    const content =
      `import { defineTranslations } from '@forgewp/react';\n\n` +
      `export const translations = defineTranslations(${body});\n\n` +
      `export default translations;\n`;
    fs.writeFileSync(scriptPath, content, 'utf8');
    return scriptPath;
  }

  fs.writeFileSync(jsonPath, body, 'utf8');
  return jsonPath;
}
