import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, expect, it } from 'vitest';
import { compileBlocks } from '../../lib/blocks/index.js';

let root;
afterEach(() => fs.rmSync(root, { recursive: true, force: true }));

function compile(attributes, tagName = 'p') {
  root = fs.mkdtempSync(path.join(os.tmpdir(), 'forgewp-formatted-'));
  fs.mkdirSync(path.join(root, 'src/blocks'), { recursive: true });
  fs.writeFileSync(path.join(root, 'src/blocks/Note.tsx'), `
    import { defineBlock, WpEditable } from '@forgewp/react';
    export default defineBlock({
      name: 'note', title: 'Note',
      attributes: ${attributes},
      edit: ({ attributes, setAttributes }) => (
        <aside><WpEditable tagName='${tagName}' value={attributes.text} onChange={(value) => setAttributes({ text: value })} /></aside>
      ),
      save: ({ attributes }) => <aside title={attributes.text}><p>{attributes.text}</p></aside>,
    });
  `);
  const out = path.join(root, 'out');
  compileBlocks(root, out);
  const read = (file) => fs.readFileSync(path.join(out, 'blocks/note', file), 'utf8');
  return { php: read('render.php'), json: read('block.json') };
}

it('shows bold text and links typed in a <WpEditable> paragraph', () => {
  const { php } = compile("{ text: { type: 'string', default: 'Hi' } }");
  expect(php).toMatch(/<p><\?php echo wp_kses_post\( \$attributes\['text'\]/);
  expect(php).toMatch(/title="<\?php echo esc_attr\(/);
});

it('keeps plain text plain: headings, and attributes with their own control', () => {
  expect(compile("{ text: { type: 'string', default: 'Hi' } }", 'h3').php).toContain("esc_html( $attributes['text']");
  fs.rmSync(root, { recursive: true, force: true });
  expect(compile("{ text: { type: 'string', control: 'text' } }").php).toContain("esc_html( $attributes['text']");
});

it("keeps the developer's folder and compiler notes out of block.json", () => {
  const { json } = compile("{ text: { type: 'string', default: 'Hi' } }");
  expect(json).not.toContain(root);
  expect(Object.keys(JSON.parse(json))).not.toEqual(expect.arrayContaining(['importMap']));
});
