import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { compileBlocks } from '../../lib/blocks/index.js';
import { resetEditableIssues } from '../../lib/blocks/scanner.js';
import { writeOutStaticLists } from '../../lib/blocks/static-lists.js';

let tempRoot;
afterEach(() => {
  if (tempRoot) fs.rmSync(tempRoot, { recursive: true, force: true });
  tempRoot = undefined;
});

/** Compiles src/components/<name>.tsx files, one of them marked with @forgewp-block. */
function compile(components, slug) {
  tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'forgewp-component-blocks-'));
  const themeRoot = path.join(tempRoot, 'theme');
  const outDir = path.join(tempRoot, 'out');
  fs.mkdirSync(path.join(themeRoot, 'src/components'), { recursive: true });
  fs.mkdirSync(outDir);
  for (const [name, source] of Object.entries(components)) {
    fs.writeFileSync(path.join(themeRoot, 'src/components', name), source);
  }
  const blocks = compileBlocks(themeRoot, outDir, { packagedPath: (file) => file.replace('src/', '') });
  const read = (name) => fs.readFileSync(path.join(outDir, 'blocks', slug, name), 'utf8');
  return {
    php: read('render.php'),
    attributes: JSON.parse(read('block.json')).attributes,
    editor: blocks.find((block) => block.name === `forgewp/${slug}`).customEditJsx,
  };
}

const PHOTO_ROW = `import type { CSSProperties } from 'react';
import { WpImage } from '@forgewp/react';
import arch from '../assets/arch.jpg';
import dune from '../assets/dune.jpg';

const photos = [
  { place: -1, src: arch },
  { place: 0, src: dune },
];
`;
const PHOTO_ROW_BODY = `export function PhotoRow() {
  return (
    <div className='row'>
      {photos.map((photo) => (
        <div key={photo.place} style={{ '--place': photo.place } as CSSProperties}>
          <WpImage src={photo.src} alt='' />
        </div>
      ))}
    </div>
  );
}
`;

describe('Components as blocks', () => {
  it('prints a list that is declared above the component', () => {
    const { php, editor } = compile(
      { 'photo-row.tsx': `${PHOTO_ROW}\n/**\n * @forgewp-block\n * title: Photo row\n */\n${PHOTO_ROW_BODY}` },
      'photo-row',
    );
    expect(php).toContain("forgewp_resolve_image_source('/assets/arch.jpg'");
    expect(php).toContain("forgewp_resolve_image_source('/assets/dune.jpg'");
    expect(php).toMatch(/style="--place: <\?php echo esc_attr\( \(?-1\)? \); \?>;"/);
    expect(php).not.toContain('$photos');
    expect(editor).toContain('/assets/arch.jpg');
    expect(editor).not.toContain('photos.map');
  });

  it('prints the list of a nested component when the block has a setting of the same name', () => {
    const { php } = compile(
      {
        'photo-row.tsx': PHOTO_ROW + PHOTO_ROW_BODY,
        'banner.tsx': `import { PhotoRow } from './photo-row';
interface BannerProps { title: string; photos?: boolean }
/**
 * @forgewp-block
 * title: Banner
 */
export function Banner({ title, photos = true }: BannerProps) {
  return <section><h2>{title}</h2>{photos && <PhotoRow />}</section>;
}`,
      },
      'banner',
    );
    expect(php).toContain("if (($attributes['photos'] ?? null))");
    expect(php).toContain("forgewp_resolve_image_source('/assets/dune.jpg'");
    expect(php).not.toContain('foreach');
  });

  it('reads each post in a component inside WpQueryLoop', () => {
    const { php } = compile(
      {
        'card.tsx': `import { useWpCustomField, useWpDate, useWpTitle, WpImage } from '@forgewp/react';
export function Card() {
  const title = useWpTitle();
  const date = useWpDate();
  const minutes = useWpCustomField('read_time');
  return (
    <article>
      <WpImage field='featuredImage' size='large' />
      <h3>{title}</h3>
      <p>
        {date}
        {minutes && <span>, {minutes} min</span>}
      </p>
    </article>
  );
}`,
        'latest.tsx': `import { WpQueryLoop } from '@forgewp/react';
import { Card } from './card';
/**
 * @forgewp-block
 * title: Latest
 */
export function Latest({ title = 'Latest posts' }: { title?: string }) {
  return <section><h2>{title}</h2><WpQueryLoop postType='post'><Card /></WpQueryLoop></section>;
}`,
      },
      'latest',
    );
    const [before, loop] = php.split('->the_post();');
    expect(before).not.toContain('get_the_title()');
    expect(loop).toContain('esc_html( get_the_title() )');
    expect(loop).toContain('if (has_post_thumbnail())');
    expect(loop).toContain("forgewp_resolve_image_source(get_post_thumbnail_id(), 'large')");
    // React shows nothing for the line break between the date and the span.
    expect(loop).toMatch(/get_the_date\(\) \); \?><\?php if/);
  });

  it("uses a prop's default, and skips props that nobody can type", () => {
    const { attributes } = compile(
      {
        'panel.tsx': `import type { ReactNode } from 'react';
interface PanelProps {
  title?: string;
  columns?: number;
  open?: boolean;
  plain: string;
  children?: ReactNode;
  onSelect?: (value: string) => void;
  setAttributes?: (values: Partial<PanelProps>) => void;
}
/**
 * @forgewp-block
 * title: Panel
 */
export function Panel({ title = 'Hello', columns = 3, open = true, plain }: PanelProps) {
  return <section><h2>{title}</h2><p>{plain}</p>{open && <b>{columns}</b>}</section>;
}`,
      },
      'panel',
    );
    const { paddingX: _x, paddingY: _y, ...own } = attributes;
    expect(own).toEqual({
      title: { type: 'string', default: 'Hello' },
      columns: { type: 'number', default: 3 },
      open: { type: 'boolean', default: true },
      plain: { type: 'string', default: '' },
    });
  });

  it('prints the default list of a nested component, which reads it from its own schema', () => {
    const { php, editor } = compile(
      {
        'photo-row.tsx': `import { defineEditable, getEditableDefaults, image, repeater, WpImage } from '@forgewp/react';
import arch from '../assets/arch.jpg';
export const editable = defineEditable({
  photos: repeater({ label: 'Photos', min: 1, fields: { photo: image({ label: 'Photo' }) }, default: [{ photo: { url: arch, alt: '' } }] }),
});
const defaults = getEditableDefaults(editable);
export function PhotoRow({ photos = defaults.photos }: { photos?: typeof defaults.photos }) {
  const middle = (photos.length - 1) / 2;
  return <div>{photos.map((item, index) => <p key={index} title={index - middle}><WpImage src={item.photo} alt='' /></p>)}</div>;
}`,
        'banner.tsx': `import { PhotoRow } from './photo-row';
/**
 * @forgewp-block
 * title: Banner
 */
export function Banner({ title }: { title: string }) {
  return <section><h2>{title}</h2><PhotoRow /></section>;
}`,
      },
      'banner',
    );
    expect(php).toMatch(/\$photos__1 = \[\["photo" => \["url" => "\/assets\/arch\.jpg"/);
    expect(php).toMatch(/foreach \(\(.*\$photos__1/);
    expect(php).toContain("forgewp_image_srcset($item['photo'])");
    expect(editor).toContain('/assets/arch.jpg');
    const lint = spawnSync('php', ['-l'], { input: php, encoding: 'utf8' });
    expect(lint.stdout).toContain('No syntax errors');
  });

  it('shows the children of a nested component that passes on its props', () => {
    const { php, editor } = compile(
      {
        'card.tsx': `import { cn } from 'cn';
export function Card({ className, ...props }: React.ComponentProps<'div'>) {
  return <div data-slot='card' className={cn('flex gap-4', className)} {...props} />;
}
export function CardAction({ className, ...props }: React.ComponentProps<'div'>) {
  return <div className={cn('self-end', className)} {...props} />;
}`,
        'teaser.tsx': `import { WpEditable, WpImage } from '@forgewp/react';
import { Card, CardAction } from './card';
/**
 * @forgewp-block
 * title: Teaser
 */
export function Teaser({ title, setAttributes }: { title: string; setAttributes?: (v: { title: string }) => void }) {
  return (
    <Card className='p-6' id='teaser'>
      <WpImage src='/assets/a.jpg' alt='' />
      {setAttributes ? <WpEditable tagName='span' value={title} onChange={(value) => setAttributes({ title: value })} /> : title}
      <CardAction>More</CardAction>
    </Card>
  );
}`,
      },
      'teaser',
    );
    for (const classes of ['"flex gap-4 p-6"', '"self-end"']) {
      expect(php).toContain(`class=${classes}`.replace(/"$/, ''));
      expect(editor).toContain(classes);
    }
    expect(editor).toContain('wp.blockEditor.RichText');
    expect(editor).toContain('More');
    expect(editor).toContain('id: "teaser"');
    expect(editor).toContain('alt: ""');
    expect(editor).not.toMatch(/\bcn\(|\bclassName\s*\)/);
  });

  it('keeps cn() for class names that depend on a setting', () => {
    const { editor } = compile(
      {
        'note.tsx': `import { cn } from 'cn';
/**
 * @forgewp-block
 * title: Note
 */
export function Note({ big, text }: { big: boolean; text: string }) {
  return <p className={cn('p-4', big && 'text-xl')}>{text}</p>;
}`,
      },
      'note',
    );
    expect(editor).toContain('var cn = function');
  });

  it('reads a list whose field helpers have other names, and says when it can\'t read one', () => {
    const source = (title) => `import { defineEditable, text as textField } from '@forgewp/react';
export const editable = defineEditable({ text: textField({ label: 'Text', default: ${title} }) });
/**
 * @forgewp-block
 * title: Line
 */
export function Line({ text }: { text: string }) {
  return <p>{text}</p>;
}`;
    expect(compile({ 'line.tsx': source("'Hi'") }, 'line').attributes.text.default).toBe('Hi');
    fs.rmSync(tempRoot, { recursive: true, force: true });

    resetEditableIssues();
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    compile({ 'line.tsx': source('window.name') }, 'line');
    expect(warn.mock.calls.flat().join('\n')).toContain("The list `editable` in src/components/line.tsx can't be read");
    warn.mockRestore();
  });
});

describe('writeOutStaticLists', () => {
  it('writes out destructured items, indexes, missing values and nested lists', () => {
    const out = writeOutStaticLists(`const rows = [{ name: 'A', tags: ['x', 'y'] }, { name: 'B', tags: [], note: 'n' }] as const;
const List = () => <ul>{rows.map(({ name: label, tags, note }, i) => <li title={label}>{i}{note}{tags.map((tag) => <i>{tag}</i>)}</li>)}</ul>;`);
    expect(out.split('\n').slice(1).join('')).toBe(
      'const List = () => <ul><li title={"A"}>{0}{undefined}<i>{"x"}</i><i>{"y"}</i></li><li title={"B"}>{1}{"n"}</li></ul>;',
    );
  });

  it.each([
    ['a value from WordPress', `const rows = [{ url: useWpOption('x') }];\nconst L = () => <ul>{rows.map((row) => <li>{row.url}</li>)}</ul>;`],
    ['a component as a value', `const rows = [{ icon: Phone }];\nconst L = () => <ul>{rows.map((row) => <li><row.icon /></li>)}</ul>;`],
    ['a prop with the same name', `const rows = [1];\nconst L = ({ rows }) => <ul>{rows.map((row) => <li>{row}</li>)}</ul>;`],
    ['a list that changes', `let rows = [1];\nconst L = () => <ul>{rows.map((row) => <li>{row}</li>)}</ul>;`],
  ])('leaves %s alone', (_, code) => {
    expect(writeOutStaticLists(code)).toBe(code);
  });
});
