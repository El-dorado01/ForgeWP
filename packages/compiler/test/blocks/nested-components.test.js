import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { compileBlocks } from '../../lib/blocks/index.js';

let tempRoot;
let compiled;
afterEach(() => {
  if (tempRoot) fs.rmSync(tempRoot, { recursive: true, force: true });
  tempRoot = undefined;
});

/** render.php of a block that renders `jsx`, with `components` in a file of their own. */
function renderPhp(jsx, components, schema) {
  tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'forgewp-nested-'));
  const theme = path.join(tempRoot, 'theme');
  const outDir = path.join(tempRoot, 'out');
  for (const dir of [path.join(theme, 'src/blocks'), path.join(theme, 'src/components'), outDir]) {
    fs.mkdirSync(dir, { recursive: true });
  }
  fs.writeFileSync(path.join(theme, 'src/components/parts.tsx'), components);
  if (schema) {
    fs.mkdirSync(path.join(theme, 'cms/editables'), { recursive: true });
    fs.writeFileSync(path.join(theme, 'cms/editables/team.ts'), schema);
  }
  fs.writeFileSync(
    path.join(theme, 'src/blocks/Sample.tsx'),
    `import { defineBlock } from '@forgewp/react';
import { Part, Title } from '../components/parts';
export default defineBlock({
  name: 'sample', title: 'Sample', category: 'text',
  attributes: { heading: { type: 'string', default: 'H' }, rows: { type: 'array', default: [] } },
  edit: ({ attributes }) => ${jsx},
  save: ({ attributes }) => ${jsx},
});`,
  );
  compiled = compileBlocks(theme, outDir, {});
  return fs.readFileSync(path.join(outDir, 'blocks/sample/render.php'), 'utf8');
}

describe('Components nested in a block', () => {
  it('reads page fields and options into variables of their own', () => {
    const php = renderPhp(
      '<div><Part /></div>',
      `import { useWpMeta, useWpOption } from '@forgewp/react';
function Inner({ outer }) { const t = useWpMeta('b', 'B'); return <i>{t}{outer}</i>; }
export function Part() {
  const t = useWpMeta('a', 'A');
  const notice = useWpOption('site_notice', 'None');
  return <p>{t}{notice}<Inner outer={t} /></p>;
}`,
    );
    expect(php).toContain("$t__1 = forgewp_get_meta_value('a', 'A', false, null);");
    expect(php).toContain("$notice__2 = get_option('site_notice', 'None');");
    expect(php).toContain("$t__3 = forgewp_get_meta_value('b', 'B', false, null);");
    expect(php).toMatch(/<i><\?php echo esc_html\( \$t__3 \?\? '' \); \?><\?php echo esc_html\( \$t__1 \?\? '' \); \?><\/i>/);
  });

  it('uses the props and children of each call', () => {
    const php = renderPhp(
      `<div><Part label={attributes.heading} big><em>One</em></Part><Part label="Two $x" /></div>`,
      `export function Part({ label, tone = 'calm', big, children }) {
  const full = label + '!';
  return <p title={tone}>{full}{big && <b>Big</b>}{children}</p>;
}`,
    );
    expect(php.match(/<p title="calm">/g)).toHaveLength(2);
    expect(php).toContain("(($attributes['heading'] ?? null)) . '!'");
    expect(php).toContain("'Two $x!'");
    expect(php).toMatch(/if \(true\): \?>\s*<b>Big<\/b>\s*<\?php endif; \?><em>One<\/em><\/p>/);
    expect(php).toMatch(/if \(null\): \?>\s*<b>Big<\/b>/);
  });

  it('keeps loop variables apart', () => {
    const php = renderPhp(
      '<div>{attributes.rows.map((item) => (<Part key={item.id} title={item.title} />))}</div>',
      `export const Part = ({ title }) => {
  const text = title || 'Untitled';
  const tags = ['a', 'b'];
  return <ul>{tags.map((item) => (<li>{item}{text}</li>))}</ul>;
};`,
    );
    expect(php).toContain('$tags__1 = ["a", "b"];');
    expect(php).toMatch(/\$tags__1 \?\? array\(\)\) as \$item__2\)/);
    expect(php).toContain("echo esc_html( $item__2 ?? '' )");
    expect(php).toMatch(/\$item\['title'\][^;]*'Untitled'/);
    expect(php).not.toContain('$text');
  });

  it('reads the props object, constants and forwarded attributes', () => {
    const php = renderPhp(
      `<div><Part label="A" id="x" /></div>`,
      `const UNIT = 'EUR';
function Tag({ label, ...rest }) { return <b {...rest}>{label}</b>; }
export function Part(props) { const { id } = props; return <p id={id}>{props.label} {UNIT}<Tag label="T" lang="en" /></p>; }`,
    );
    expect(php).toContain('<p id="x">');
    expect(php).toContain("esc_html( 'A' )");
    expect(php).toContain("esc_html( 'EUR' )");
    expect(php).toContain('<b lang="en">');
  });

  it('renders shadcn-style parts, with several names in one import', () => {
    const php = renderPhp(
      '<div><Part className="p-4"><Title>{attributes.heading}</Title></Part></div>',
      `import { cn } from '@/lib/utils';
export function Part({ className, ...props }) { return <div data-slot="card" className={cn('card', className)} {...props} />; }
export function Title({ className, ...props }) { return <h3 className={cn('title', className)} {...props} />; }`,
    );
    expect(php).toMatch(
      /<div class="card p-4" data-slot="card"><h3 class="title"><\?php echo esc_html\( \$attributes\['heading'\] \?\? '' \); \?><\/h3><\/div>/,
    );
  });

  it('uses the defaults of the schema that the component imports', () => {
    const php = renderPhp(
      '<div><Part /></div>',
      `import { defaults } from '../../cms/editables/team';
import { useWpMeta } from '@forgewp/react';
export function Part() { const t = useWpMeta('title', defaults.title); return <p>{t}</p>; }`,
      `import { defineEditable, text } from '@forgewp/react';
export const editable = defineEditable({ title: text({ default: "It's us" }) });
export const defaults = extractDefaults(editable);`,
    );
    expect(php).toContain("$t__1 = forgewp_get_meta_value('title', 'It\\'s us', false, null);");
  });

  it('finds a component that is imported or exported under another name', () => {
    const php = renderPhp(
      '<div><Part label="A" /></div>',
      `function Card({ label }) { return <b className="card">{label}</b>; }
export { Card as Part };`,
    );
    expect(php).toContain('<b class="card">');
  });

  it('reads settings, comparisons and class objects', () => {
    const php = renderPhp(
      '<div><Part count={3} /></div>',
      `import { useWpThemeMod, useWpTitle } from '@forgewp/react';
import { cn } from '@/lib/utils';
export function Part({ count }) {
  const accent = useWpThemeMod('accent', 'blue');
  const title = useWpTitle();
  const many = count > 1;
  return <p className={cn('p', { many })}>{accent}{title}{many ? 'Many' : 'One'}</p>;
}`,
    );
    expect(php).toContain("get_theme_mod('accent', '') ?: 'blue'");
    expect(php).toContain('get_the_title()');
    expect(php).toContain("3 > 1 ? 'many' : ''");
    expect(php).toContain('if (3 > 1)');
    expect(php).not.toContain('[object Object]');
  });

  it("lets WordPress draw the editor preview when a nested component has its own variables", () => {
    const own = "import { useWpMeta } from '@forgewp/react';\nexport function Part() { const name = useWpMeta('n', 'N'); return <p>{name}</p>; }";
    renderPhp('<div><Part /></div>', own);
    expect(JSON.stringify(compiled)).not.toContain('customEditJsx');
    renderPhp('<div><Part label="x" /></div>', 'export function Part({ label }) { return <p>{label}</p>; }');
    expect(JSON.stringify(compiled)).toContain('customEditJsx');
  });
});
