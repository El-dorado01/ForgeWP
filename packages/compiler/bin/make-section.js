#!/usr/bin/env node

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { createUi } from '../lib/terminal-ui.js';
import { resolveEditableTarget } from '../lib/editable-targets.js';
import { loadConfig } from '../lib/load-config.js';
import { getProjectExtensions, writeScaffoldFile } from '../lib/project-language.js';

const ui = createUi();
const { c } = ui;

const args = process.argv.slice(2);

function getOption(name, fallback = '') {
  const exactIndex = args.indexOf(`--${name}`);
  if (exactIndex !== -1 && args[exactIndex + 1]) return args[exactIndex + 1];
  const equal = args.find((arg) => arg.startsWith(`--${name}=`));
  return equal ? equal.slice(name.length + 3) : fallback;
}

function toKebabCase(value) {
  return value
    .replace(/([a-z0-9])([A-Z])/g, '$1-$2')
    .replace(/[\s_]+/g, '-')
    .toLowerCase()
    .replace(/[^a-z0-9-]/g, '')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
}

function toPascalCase(value) {
  return value
    .split(/[-_\s]+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join('');
}

function toSnakeCase(value) {
  return value
    .replace(/([a-z0-9])([A-Z])/g, '$1_$2')
    .replace(/[\s-]+/g, '_')
    .toLowerCase();
}

function parseFields() {
  const raw = getOption('fields');
  if (!raw) {
    return [
      { name: 'title', type: 'text' },
      { name: 'description', type: 'richText' },
    ];
  }

  const validTypes = new Set([
    'text',
    'richText',
    'image',
    'boolean',
    'repeater',
    'color',
    'url',
    'select',
    'number',
    'icon',
  ]);

  return raw
    .split(',')
    .map((entry) => entry.trim())
    .filter(Boolean)
    .map((entry) => {
      const [name, requestedType = 'text'] = entry
        .split(':')
        .map((part) => part.trim());
      return {
        name,
        type: validTypes.has(requestedType) ? requestedType : 'text',
      };
    })
    .filter((field) => /^[a-zA-Z_$][\w$]*$/.test(field.name));
}

const rawName = getOption('name') || args.find((arg) => !arg.startsWith('-'));
if (!rawName) {
  console.error(ui.errorBlock('Missing section name.', `Example: ${ui.command('pnpm forgewp make:section HeroSection --page=front-page --block')}`));
  process.exit(1);
}

const projectRoot = process.cwd();
if (!existsSync(path.join(projectRoot, 'src'))) {
  console.error(ui.errorBlock('No src/ folder here.', 'Run this from your theme project root.'));
  process.exit(1);
}

const componentName = toPascalCase(rawName);
const slug =
  toKebabCase(componentName.replace(/Section$/, '')) ||
  toKebabCase(componentName);
const fields = parseFields();
const withBlock = args.includes('--block') || args.includes('--block=true');

if (fields.length === 0) {
  console.error(ui.errorBlock('No valid fields were provided.', `Example: ${ui.command('--fields=title:text,body:richText')}`));
  process.exit(1);
}

const { scriptExt, jsxExt } = getProjectExtensions(projectRoot);
// --page=home and --page=HomePage mean front-page, as in make:editable. An
// existing schema keeps its name.
let pageSlug = toKebabCase(getOption('page', 'front-page'));
if (!existsSync(path.join(projectRoot, 'cms', 'editables', `${pageSlug}${scriptExt}`))) {
  let config = {};
  try {
    config = (await loadConfig(projectRoot)) || {};
  } catch {}
  pageSlug = resolveEditableTarget(projectRoot, pageSlug, config).slug;
}
const schemaDir = path.join(projectRoot, 'cms', 'editables', 'sections');
const componentDir = path.join(projectRoot, 'src', 'components');
const schemaFile = path.join(schemaDir, `${slug}${scriptExt}`);
const pageFile = path.join(projectRoot, 'cms', 'editables', `${pageSlug}${scriptExt}`);
const componentFile = path.join(componentDir, `${componentName}${jsxExt}`);
const pageExists = existsSync(pageFile);

for (const target of [schemaFile, componentFile]) {
  if (existsSync(target)) {
    console.error(ui.errorBlock(`Already exists: ${path.relative(projectRoot, target).replaceAll('\\', '/')}`, 'Choose a different name, or remove the existing file first.'));
    process.exit(1);
  }
}

mkdirSync(schemaDir, { recursive: true });
mkdirSync(componentDir, { recursive: true });

const imports = Array.from(
  new Set([
    'defineEditable',
    'getEditableDefaults',
    ...fields.map((field) => field.type),
  ]),
).join(',\n  ');
const fieldDefinitions = fields
  .map(({ name, type }) => {
    const defaultValue =
      type === 'boolean'
        ? 'false'
        : type === 'number'
          ? '0'
          : type === 'image'
            ? "''"
            : type === 'repeater'
              ? '[]'
              : "'Edit me'";
    return `  ${name}: ${type}({\n    label: '${name.replace(/[_-]+/g, ' ')}',\n    default: ${defaultValue},\n  }),`;
  })
  .join('\n');

// Field names are read as `defaults.<name>`, so they cannot contain the slug's hyphens.
const prefix = `${slug.replaceAll('-', '_')}_`;
const pageFields = fields
  .map(({ name }) => `  ${name}: '${prefix}${toSnakeCase(name)}',`)
  .join('\n');
const renameFields = fields
  .map(({ name }) => `      ${name}: '${toSnakeCase(name)}',`)
  .join('\n');

const camelSlug = slug.replace(/-([a-z0-9])/g, (_, ch) => ch.toUpperCase());
const sectionImport = `import { editable as ${camelSlug}Editable } from './sections/${slug}';`;
const mapping = `    prefix: '${prefix}',\n    rename: {\n${renameFields}\n    },\n  },`;
const sectionEntry = `  {\n    section: '${slug}',\n${mapping}`;
const schemaEntry = `  {\n    schema: ${camelSlug}Editable,\n${mapping}`;
const pageSchemaSource = `/**\n * ${pageSlug} — page editable contract composed from sections.\n */\nimport { buildPageEditable, getEditableDefaults } from '@forgewp/react';\n${sectionImport}\n\nexport const pageEditableSections = [\n${sectionEntry}\n];\n\nexport const editable = buildPageEditable([\n${schemaEntry}\n]);\n\nexport const defaults = getEditableDefaults(editable);\n`;

/**
 * Adds this section to a page schema composed like pageSchemaSource.
 * Returns null when the page is written another way.
 */
function addSectionToPage(source) {
  const eol = source.includes('\r\n') ? '\r\n' : '\n';
  let text = source.replaceAll('\r\n', '\n');
  const appendTo = (opening, entry) => {
    // The array's items, up to the first "]" at the start of a line.
    const match = new RegExp(`${opening}\\[\\n([\\s\\S]*?)\\n\\]`).exec(text);
    if (!match) return false;
    const end = match.index + match[0].length - '\n]'.length;
    const comma = match[1].trimEnd().endsWith(',') ? '' : ',';
    text = `${text.slice(0, end)}${comma}\n${entry}${text.slice(end)}`;
    return true;
  };
  const composed =
    appendTo('pageEditableSections = ', sectionEntry) &&
    appendTo('buildPageEditable\\(', schemaEntry);
  const lastImport = [...text.matchAll(/^import [^;]*;$/gm)].at(-1);
  if (!composed || !lastImport) return null;
  const at = lastImport.index + lastImport[0].length;
  text = `${text.slice(0, at)}\n${sectionImport}${text.slice(at)}`;
  return text.replaceAll('\n', eol);
}

const schemaSource = `/**\n * ${componentName} — canonical section content contract.\n *\n * Compose this schema into cms/editables/${pageSlug}${scriptExt} for baked-page ACF\n * fields, then reuse it from the section component and generated block.\n */\nimport {\n  ${imports},\n} from '@forgewp/react';\n\nexport const editable = defineEditable({\n${fieldDefinitions}\n});\n\nexport const defaults = getEditableDefaults(editable);\n`;

const fieldTypes = {
  text: 'string',
  richText: 'string',
  image: 'string',
  color: 'string',
  url: 'string',
  select: 'string',
  icon: 'string',
  boolean: 'boolean',
  number: 'number',
  repeater: 'unknown[]',
};
const props = fields
  .map(({ name, type }) => `  ${name}?: ${fieldTypes[type]};`)
  .join('\n');
const resolvedValues = fields
  .map(
    ({ name }) =>
      `  const ${name}Meta = useWpMeta('${prefix}${toSnakeCase(name)}', defaults.${prefix}${toSnakeCase(name)});\n  const ${name} = ${name}Prop ?? ${name}Meta;`,
  )
  .join('\n');
const renderedFields = fields
  .map(({ name, type }) => {
    if (type !== 'text' && type !== 'richText') {
      return `      <div data-field='${name}'>{String(${name})}</div>`;
    }
    const tagName = type === 'richText' ? 'p' : 'h2';
    return `      {setAttributes ? (\n        <WpEditable\n          tagName='${tagName}'\n          value={${name}}\n          onChange={(value) => setAttributes({ ${name}: value })}\n        />\n      ) : (\n        <${tagName}>{${name}}</${tagName}>\n      )}`;
  })
  .join('\n');
const propDestructuring = fields
  .map(({ name }) => `  ${name}: ${name}Prop,`)
  .join('\n');
const blockAnnotation = withBlock
  ? `/**\n * @forgewp-block\n * title: ${componentName.replace(/([A-Z])/g, ' $1').trim()}\n * category: theme\n * description: Editable ${slug} section.\n */\n`
  : '';

const componentSource = `import { pickEditable, useWpMeta, WpEditable } from '@forgewp/react';\nimport { editable as pageEditable, defaults } from '../../cms/editables/${pageSlug}';\n\nexport const editable = pickEditable(pageEditable, {\n${pageFields}\n});\n\nexport interface ${componentName}Props {\n${props}\n  setAttributes?: (attributes: Partial<${componentName}Props>) => void;\n}\n\n${blockAnnotation}export function ${componentName}({\n${propDestructuring}\n  setAttributes,\n}: ${componentName}Props) {\n${resolvedValues}\n\n  return (\n    <section>\n${renderedFields}\n    </section>\n  );\n}\n\nexport default ${componentName};\n`;

writeScaffoldFile(projectRoot, schemaFile, schemaSource);
let pageStatus = 'created';
if (!pageExists) {
  writeScaffoldFile(projectRoot, pageFile, pageSchemaSource);
} else {
  const source = readFileSync(pageFile, 'utf8');
  const updated = source.includes(`./sections/${slug}'`) ? source : addSectionToPage(source);
  if (updated) writeFileSync(pageFile, updated);
  pageStatus = updated ? 'section added' : 'existing, unchanged';
}
writeScaffoldFile(projectRoot, componentFile, componentSource);

const rel = (file) => path.relative(projectRoot, file).replaceAll('\\', '/');
console.log(`\n${ui.created('section', componentName, rel(componentFile))}`);
console.log(ui.detail(`Schema     ${rel(schemaFile)}`));
console.log(ui.detail(`Page       ${rel(pageFile)}  (${pageStatus})`));
console.log(
  `${pageStatus === 'existing, unchanged'
    ? ui.tip(`${ui.command(rel(pageFile))} is not composed from sections. ${componentName} reads its ${prefix}* fields from it, so add it by hand.`)
    : ui.hint('Next', `${ui.command('pnpm dev')} ${c.dim('to see the section on the page')}`)}\n`,
);
