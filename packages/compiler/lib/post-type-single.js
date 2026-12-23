import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { tryParseSource } from './blocks/ast-parser.js';
import { reactPostTypeTemplates } from './post-types.js';
import { POST_TYPE_DIR } from './template-discovery.js';
import { getProjectExtensions, writeScaffoldFile } from './project-language.js';

const ROUTES_FILES = ['routes.tsx', 'routes.jsx', 'routes.ts', 'routes.js'];
const FALLBACK_MARKER = '{/* Fallback route */}';

/** `case-study` → `CaseStudy` */
export function postTypePascalCase(postType) {
  return postType
    .split(/[^a-zA-Z0-9]+/)
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join('');
}

function singleSource(postType, componentName, customField = 'your_field') {
  return `import { WpImage, useWpContent, useWpDate, useWpTitle } from "@forgewp/react";

/**
 * The design of one "${postType}" post. Exports to single-${postType}.php.
 * To show a custom field, read it with useWpCustomField("${customField}").
 */
export default function ${componentName}() {
  const title = useWpTitle();
  const date = useWpDate();
  const content = useWpContent();

  return (
    <article className="mx-auto max-w-3xl px-5 py-16">
      <h1 className="text-4xl font-bold">{title}</h1>
      <p className="mt-3 text-sm text-muted-foreground">{date}</p>
      <WpImage field="featuredImage" size="large" className="mt-8 w-full rounded-md" />
      <div
        className="prose mt-8 max-w-none"
        dangerouslySetInnerHTML={{ __html: content }}
      />
    </article>
  );
}
`;
}

/** Adds `WpQueryLoop` and the page component to the imports of a routes file. */
function addRouteImports(source, ast, componentName, postType) {
  const imports = ast.program.body.filter((node) => node.type === 'ImportDeclaration');
  const edits = [];
  const newLines = [];

  const hasLoop = imports.some((node) => node.specifiers.some((s) => s.local.name === 'WpQueryLoop'));
  if (!hasLoop) {
    const named = imports.find(
      (node) =>
        node.source.value === '@forgewp/react' &&
        node.importKind !== 'type' &&
        node.specifiers.some((s) => s.type === 'ImportSpecifier'),
    );
    if (named) edits.push({ at: named.specifiers.at(-1).end, text: ', WpQueryLoop' });
    else newLines.push('import { WpQueryLoop } from "@forgewp/react";');
  }
  newLines.push(`import ${componentName} from "./${POST_TYPE_DIR}/single-${postType}";`);

  if (imports.length > 0) edits.push({ at: imports.at(-1).end, text: `\n${newLines.join('\n')}` });
  else edits.push({ at: 0, text: `${newLines.join('\n')}\n` });

  return edits
    .sort((a, b) => b.at - a.at)
    .reduce((code, { at, text }) => code.slice(0, at) + text + code.slice(at), source);
}

/**
 * Adds the local preview route /<postType>/:id to src/app/routes.
 * @returns {{ status: 'added' | 'exists' | 'missing' | 'manual', file: string }}
 */
function addPreviewRoute(themeRoot, postType, componentName) {
  const name = ROUTES_FILES.find((file) => existsSync(path.join(themeRoot, 'src', 'app', file)));
  if (!name) return { status: 'missing', file: 'src/app/routes.tsx' };
  const file = `src/app/${name}`;
  const routesPath = path.join(themeRoot, 'src', 'app', name);
  const source = readFileSync(routesPath, 'utf8');
  if (new RegExp(`path\\s*=\\s*\\{?\\s*["']/${postType}/:`).test(source)) return { status: 'exists', file };

  const ast = tryParseSource(source);
  const marker = source.includes(FALLBACK_MARKER) ? FALLBACK_MARKER : '</Switch>';
  if (!ast || !source.includes(marker)) return { status: 'manual', file };

  // The loop gives the page its post, the way WordPress does on the live site.
  const preview = [
    `<WpQueryLoop postType="${postType}" postId={Number(params.id)}>`,
    `  <${componentName} />`,
    '</WpQueryLoop>',
  ];
  const indent = (lines, by) => lines.map((line) => ' '.repeat(by) + line);
  const params = /\.tsx?$/.test(name) ? '({ params }: any)' : '({ params })';
  const route = source.includes('withLayout')
    ? [
        '<Route',
        `  path="/${postType}/:id"`,
        `  component={withLayout(${params} => (`,
        ...indent(preview, 4),
        '  ))}',
        '/>',
      ]
    : [
        `<Route path="/${postType}/:id">`,
        `  {(params${/\.tsx?$/.test(name) ? ': any' : ''}) => (`,
        ...indent(preview, 4),
        '  )}',
        '</Route>',
      ];
  const block = [`{/* Single ${postType} preview */}`, ...route];

  const at = source.lastIndexOf(marker);
  const lineStart = source.lastIndexOf('\n', at) + 1;
  const markerIndent = /^\s*/.exec(source.slice(lineStart, at))[0].length;
  const blockIndent = marker === FALLBACK_MARKER ? markerIndent : markerIndent + 2;
  const withRoute =
    `${source.slice(0, lineStart)}${indent(block, blockIndent).join('\n')}\n` +
    `${marker === FALLBACK_MARKER ? '\n' : ''}${source.slice(lineStart)}`;
  // Imports sit above the route, so their positions still match the parsed source.
  writeFileSync(routesPath, addRouteImports(withRoute, ast, componentName, postType), 'utf8');
  return { status: 'added', file };
}

/**
 * React/Vite: writes src/app/<POST_TYPE_DIR>/single-<postType> and its preview route.
 * An existing design is kept unless `overwrite` is set.
 */
export function scaffoldReactSingle(themeRoot, { postType, samplePost, overwrite = false }) {
  const { jsxExt } = getProjectExtensions(themeRoot);
  const existing = reactPostTypeTemplates(themeRoot).find(
    (template) => template.kind === 'single' && template.postType === postType,
  );
  const file = existing?.file || `src/app/${POST_TYPE_DIR}/single-${postType}${jsxExt}`;
  // A design in src/app/pages was never written by this command, so it is not reset.
  if (existing && !(overwrite && !file.startsWith('src/app/pages/'))) return { status: 'exists', file };

  mkdirSync(path.dirname(path.join(themeRoot, file)), { recursive: true });
  const componentName = `Single${postTypePascalCase(postType)}`;
  const customField = Object.keys(samplePost?.customFields || {})[0];
  writeScaffoldFile(themeRoot, path.join(themeRoot, file), singleSource(postType, componentName, customField));
  return {
    status: 'created',
    file,
    route: addPreviewRoute(themeRoot, postType, componentName),
    previewUrl: samplePost?.id ? `http://localhost:5173/${postType}/${samplePost.id}` : null,
  };
}
