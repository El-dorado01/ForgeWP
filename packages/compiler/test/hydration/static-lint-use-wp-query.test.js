import { afterEach, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { runStaticLintChecks } from '../../lib/hydration/static-lint.js';

let root;
afterEach(() => {
  if (root) fs.rmSync(root, { recursive: true, force: true });
  root = undefined;
});

function theme(files) {
  root = fs.mkdtempSync(path.join(os.tmpdir(), 'forgewp-lint-usewpquery-'));
  for (const [rel, src] of Object.entries(files)) {
    const full = path.join(root, rel);
    fs.mkdirSync(path.dirname(full), { recursive: true });
    fs.writeFileSync(full, src, 'utf8');
  }
  return root;
}

const staticWarnings = (themeRoot) =>
  runStaticLintChecks(themeRoot).filter((v) =>
    /nothing else in it needs the browser/.test(v.message),
  );

describe('static lint: useWpQuery in an otherwise static component', () => {
  it('warns and points to WpQueryLoop', () => {
    const warnings = staticWarnings(
      theme({
        'src/components/LatestPosts.tsx': `import { useWpQuery } from '@forgewp/react';
export function LatestPosts() {
  const { posts } = useWpQuery({ postType: 'post', postsPerPage: 6 });
  return <ul>{posts.map((p) => <li key={p.id}><a href={p.permalink}>{p.title}</a></li>)}</ul>;
}
`,
      }),
    );
    expect(warnings).toHaveLength(1);
    expect(warnings[0].file).toBe('src/components/LatestPosts.tsx');
    expect(warnings[0].severity).toBe('warning');
    expect(warnings[0].message).toContain('<WpQueryLoop>');
  });

  it('stays quiet when the component is interactive anyway', () => {
    const warnings = staticWarnings(
      theme({
        'src/components/Feed.tsx': `import { useState } from 'react';
import { useWpQuery } from '@forgewp/react';
export function Feed() {
  const [cat, setCat] = useState();
  const { posts, loadMore } = useWpQuery({ postType: 'post', categoryName: cat });
  return <div><button onClick={() => setCat('news')}>News</button>{posts.map((p) => <p key={p.id}>{p.title}</p>)}<button onClick={loadMore}>More</button></div>;
}
`,
      }),
    );
    expect(warnings).toEqual([]);
  });
});
