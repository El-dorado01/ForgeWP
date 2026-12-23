import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';
import { stripTsFromScript, stripTsFromTsx } from '../../lib/ts-to-js.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const packagesDir = path.resolve(__dirname, '../../..');
const read = (file) => fs.readFileSync(file, 'utf8').replace(/\r\n/g, '\n');

/** The code as TypeScript itself emits it (JSX kept), ignoring layout, trailing commas and extra parentheses. */
function emitted(code) {
  const { outputText } = ts.transpileModule(code, {
    fileName: 'file.tsx',
    compilerOptions: {
      target: ts.ScriptTarget.ESNext,
      module: ts.ModuleKind.ESNext,
      jsx: ts.JsxEmit.Preserve,
      removeComments: true,
    },
  });
  return outputText.replace(/[\s()]+/g, '').replace(/,(?=[}\])])/g, '');
}

function templateSources(dir) {
  return fs.readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile() && /\.tsx?$/.test(entry.name) && !entry.name.endsWith('.d.ts'))
    .map((entry) => path.join(entry.parentPath, entry.name))
    .filter((file) => !file.includes('node_modules'));
}

describe('ts-to-js', () => {
  it('ships an identical converter in create-forgewp and the compiler', () => {
    expect(read(path.join(packagesDir, 'create-forgewp/lib/ts-to-js.js'))).toBe(
      read(path.join(packagesDir, 'compiler/lib/ts-to-js.js')),
    );
  });

  const files = ['create-forgewp/template', 'create-forgewp/template-nextjs', 'compiler/templates/auth']
    .flatMap((dir) => templateSources(path.join(packagesDir, dir)));

  it.each(files.map((file) => [path.relative(packagesDir, file), file]))(
    'only removes types from %s',
    (_name, file) => {
      const source = read(file);
      const converted = file.endsWith('.tsx') ? stripTsFromTsx(source) : stripTsFromScript(source);
      expect(emitted(converted)).toBe(emitted(source).replaceAll('src/app/page.tsx', 'src/app/page.jsx'));
    },
  );

  it('keeps comparisons, string lines, directives and glob patterns', () => {
    const source = `'use client';
import { type Foo } from './types';
const glob = import.meta.glob("./layouts/*.{tsx,jsx}", { eager: true });
const [errors, setErrors] = useState<{
  name?: string;
  check?: (value: string) => boolean;
}>({});
if (key.toLowerCase() !== "d") run(document.getElementById('root')!);
const label = (
  'Resend verification email'
);
`;
    expect(stripTsFromTsx(source)).toBe(`'use client';
const glob = import.meta.glob("./layouts/*.{tsx,jsx}", { eager: true });
const [errors, setErrors] = useState({});
if (key.toLowerCase() !== "d") run(document.getElementById('root'));
const label = (
  'Resend verification email'
);
`);
  });
});
