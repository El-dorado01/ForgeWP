import { afterAll, describe, expect, it } from "vitest";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const bin = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../bin/make-shell.js",
);
const root = fs.mkdtempSync(path.join(os.tmpdir(), "forgewp-make-shell-"));
afterAll(() => fs.rmSync(root, { recursive: true, force: true }));

fs.mkdirSync(path.join(root, "src/blocks"), { recursive: true });
fs.writeFileSync(
  path.join(root, "src/blocks/CardRow.tsx"),
  `import { defineBlock } from '@forgewp/react';
export default defineBlock({
  name: 'card-row',
  title: 'Card row',
  attributes: {},
  innerBlocks: { allowedBlocks: ['feature-card'], template: [['feature-card']] },
  shell: { className: 'px-5' },
  edit: () => null,
});
`,
);

const makeShell = (...args) =>
  spawnSync(process.execPath, [bin, ...args, "--yes"], {
    cwd: root,
    encoding: "utf8",
  });

describe("make:shell children", () => {
  it("accepts another shell as a child, and still warns about a block that does not exist", () => {
    const result = makeShell(
      "PageSections",
      "--children=card-row,nowhere",
      "--layout=stack",
    );
    expect(result.status).toBe(0);
    expect(result.stdout).not.toContain('"card-row" is not a known block');
    expect(result.stdout).toContain('"nowhere" is not a known block');

    const shell = fs.readFileSync(
      path.join(root, "src/blocks/PageSections.tsx"),
      "utf8",
    );
    expect(shell).toContain('"card-row"');
    expect(shell).toContain('orientation: "vertical"');
  });
});
