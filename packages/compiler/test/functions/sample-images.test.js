import { describe, expect, it } from 'vitest';
import { forgewpVirtualPlugin } from '../../lib/virtual-plugin.js';
import { sampleImageFallbackScript } from '../../lib/sample-images.js';

function transformFor(command) {
  const plugin = forgewpVirtualPlugin({ projectRoot: process.cwd() });
  plugin.configResolved({ command });
  return plugin.transformIndexHtml();
}

describe('sample image fallback', () => {
  it('is a self-contained script', () => {
    const script = sampleImageFallbackScript(1234);
    expect(() => new Function(script)).not.toThrow();
    expect(script).toContain('(1234, function drawSampleImage');
    expect(script).not.toContain('</script');
  });

  it('is injected by the dev server and never by a build', () => {
    expect(transformFor('serve')).toEqual([
      { tag: 'script', children: sampleImageFallbackScript(), injectTo: 'head-prepend' },
    ]);
    expect(transformFor('build')).toBeUndefined();
  });
});
