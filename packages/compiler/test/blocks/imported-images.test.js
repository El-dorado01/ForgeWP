import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { compileBlocks } from '../../lib/blocks/index.js';
import { inlineImportedImages } from '../../lib/blocks/imported-images.js';

let tempRoot;
afterEach(() => {
  if (tempRoot) fs.rmSync(tempRoot, { recursive: true, force: true });
  tempRoot = undefined;
});

const packagedPath = (file) => file.replace('src/assets/desk.jpg', 'assets/desk-abc123.jpg');
const PACKAGED = '/assets/desk-abc123.jpg';

function compile(files, slug) {
  tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'forgewp-block-images-'));
  const outDir = path.join(tempRoot, 'out');
  fs.mkdirSync(outDir);
  for (const [name, source] of Object.entries(files)) {
    const file = path.join(tempRoot, 'theme', name);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, source);
  }
  compileBlocks(path.join(tempRoot, 'theme'), outDir, { packagedPath });
  const read = (name) => fs.readFileSync(path.join(outDir, 'blocks', slug, name), 'utf8');
  return { php: read('render.php'), block: JSON.parse(read('block.json')) };
}

describe('Images imported in blocks', () => {
  it('uses the packaged file as an attribute default, a fallback, and a plain image', () => {
    const { php, block } = compile(
      {
        'src/blocks/Photo.tsx': `import { defineBlock, WpImage } from '@forgewp/react';
import desk from '../assets/desk.jpg';
export default defineBlock({
  name: 'photo', title: 'Photo', category: 'text',
  attributes: { photo: { type: 'object', control: 'image', default: desk } },
  edit: ({ attributes }) => <div><WpImage src={attributes.photo || desk} alt="A" /><img src={desk} alt="B" /></div>,
  save: ({ attributes }) => <div><WpImage src={attributes.photo || desk} alt="A" /><img src={desk} alt="B" /><img src={attributes.photo} alt="C" /></div>,
});`,
      },
      'photo',
    );
    expect(block.attributes.photo.default).toBe(PACKAGED);
    expect(php).toContain(`?: "${PACKAGED}"`);
    expect(php).toMatch(/<img src="<\?php echo esc_url\( forgewp_resolve_image_source\( ["']\/assets\/desk-abc123\.jpg["'] \) \); \?>" alt="B"/);
    expect(php).toMatch(/forgewp_resolve_image_source\( \(?\$attributes\['photo'\] \?\? null\)? \) \); \?>" alt="C"/);
    expect(php).not.toContain('$desk');
    expect(php).not.toContain("['desk']");
  });

  it('reads an imported default from a section schema', () => {
    const { php, block } = compile(
      {
        'cms/editables/sections/crew.ts': `import { defineEditable, image } from '@forgewp/react';
import desk from '../../../src/assets/desk.jpg';
export const editable = defineEditable({ photo: image({ default: desk }) });`,
        'cms/editables/crew.ts': `export const pageEditableSections = [{ section: 'crew', prefix: 'crew_' }];
export const editable = buildPageEditable([]);`,
        'src/components/Crew.tsx': `import { pickEditable, useWpMeta, WpImage } from '@forgewp/react';
import { editable as pageEditable, defaults } from '../../cms/editables/crew';
export const editable = pickEditable(pageEditable, { photo: 'crew_photo' });
/**
 * @forgewp-block
 * title: Crew
 * category: theme
 */
export function Crew({ photo: photoProp }) {
  const photoMeta = useWpMeta('crew_photo', defaults.crew_photo);
  const photo = photoProp ?? photoMeta;
  return <section><WpImage src={photo} alt="A" /></section>;
}
export default Crew;`,
      },
      'crew',
    );
    expect(block.attributes.photo.default).toBe(PACKAGED);
    expect(php).toContain(`forgewp_get_meta_value('crew_photo', '${PACKAGED}'`);
  });

  it('replaces uses of the import only', () => {
    const out = inlineImportedImages(
      `import desk from './assets/desk.jpg';
const a = { desk, b: desk, desk: 1 };
const c = a.desk + desk.src;
const d = (desk) => desk;`,
      '/theme/src/x.tsx',
      { themeRoot: '/theme', packagedPath },
    );
    expect(out).toBe(`import desk from './assets/desk.jpg';
const a = { desk: "${PACKAGED}", b: "${PACKAGED}", desk: 1 };
const c = a.desk + "${PACKAGED}";
const d = (desk) => desk;`);
  });
});
