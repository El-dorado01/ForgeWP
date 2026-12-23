import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { afterEach, describe, expect, it } from 'vitest';
import { compileBlocks } from '../../lib/blocks/index.js';

let root;
afterEach(() => {
  if (root) fs.rmSync(root, { recursive: true, force: true });
  root = undefined;
});

function compile(source) {
  root = fs.mkdtempSync(path.join(os.tmpdir(), 'forgewp-block-links-'));
  fs.mkdirSync(path.join(root, 'src/blocks'), { recursive: true });
  fs.writeFileSync(path.join(root, 'src/blocks/Cta.tsx'), source);
  const [settings] = compileBlocks(root, path.join(root, 'out'), { strict: true });
  const file = path.join(root, 'out/blocks/cta/render.php');
  const lint = spawnSync('php', ['-l', file], { encoding: 'utf8' });
  if (!lint.error) expect(lint.status, lint.stdout).toBe(0);
  return { settings, php: fs.readFileSync(file, 'utf8') };
}

const block = (imports, edit) => `import { defineBlock, ${imports} } from "@forgewp/react"
export default defineBlock({
  name: "cta",
  title: "CTA",
  attributes: {
    label: { type: "string", default: "Go" },
    url: { type: "string", control: "url", default: "/signup" },
    color: { type: "string", default: "#0ea5e9" },
    showBadge: { type: "boolean", default: true },
  },
  ${edit},
})
`;

describe('links in blocks', () => {
  it.each(['WpLink', 'Link'])('exports <%s> with all of its HTML attributes', (tag) => {
    const { php, settings } = compile(
      block(
        tag,
        `edit: ({ attributes }) => (
    <${tag} href={attributes.url} className="button" target="_blank" rel="noopener" aria-label="Sign up" style={{ backgroundColor: attributes.color }} replace onClick={() => {}}>{attributes.label}</${tag}>
  )`,
      ),
    );
    const link = php.slice(php.indexOf('<a '));
    expect(link).toContain(`href="<?php echo esc_url( $attributes['url']`);
    expect(link).toContain('button');
    expect(link).toContain('target="_blank" rel="noopener" aria-label="Sign up"');
    expect(link).toContain('style="background-color: <?php echo esc_attr(');
    expect(link).not.toMatch(/replace|onClick/);
    expect(link).toContain('</a>');
    if (settings.customEditJsx) {
      expect(settings.customEditJsx).toContain('ForgeWpEditorLink');
      expect(settings.customEditJsx).not.toContain('replace');
    }
  });

  it('leaves a Link icon from another package alone', () => {
    const { php } = compile(
      `import { Link } from "lucide-react"\n` +
        block('WpLink', 'edit: () => <p><Link className="size-4" />Text</p>'),
    );
    expect(php).not.toContain('<a ');
  });
});

describe('edit written as a method', () => {
  it('exports conditions as PHP, the same as an arrow function', () => {
    const jsx = `<div>
      {attributes.showBadge && (<span>Limited</span>)}
      <h2>{attributes.label}</h2>
    </div>`;
    const method = compile(block('WpLink', `edit({ attributes }) { return (${jsx}) }`));
    fs.rmSync(root, { recursive: true, force: true });
    const arrow = compile(block('WpLink', `edit: ({ attributes }) => (${jsx})`));
    expect(method.php).toBe(arrow.php);
    expect(method.php).not.toContain('{attributes.');
    expect(method.php).toContain('</h2>');
    expect(Boolean(method.settings.customEditJsx)).toBe(Boolean(arrow.settings.customEditJsx));
  });
});
