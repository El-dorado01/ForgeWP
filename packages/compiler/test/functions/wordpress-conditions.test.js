import { createRequire } from 'node:module';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import ts from 'typescript';
import { processMarkup } from '../../lib/markup-processor.js';
import {
  applyDeclaredDefaults,
  compileConditionMarkers,
  rewriteJsxConditions,
  whenWordPress,
} from '../../lib/wordpress-conditions.js';

const require = createRequire(import.meta.url);
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');

let previousReact;
beforeEach(() => {
  previousReact = globalThis.React;
  globalThis.React = React;
});
afterEach(() => {
  globalThis.React = previousReact;
});

/** Renders a component body the way the export does, with `scope` as its hook values. */
function render(body, scope = {}) {
  const source = rewriteJsxConditions(`export const view = () => (${body});`, 'forgewp:conditions');
  const js = ts
    .transpileModule(source, { compilerOptions: { jsx: ts.JsxEmit.React, target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext } })
    .outputText.replace(/^import .*$/m, '')
    .replace('export const view =', 'return ');
  const view = new Function('React', '__forgewpWhen', ...Object.keys(scope), js)(React, whenWordPress, ...Object.values(scope));
  return processMarkup(renderToStaticMarkup(view()));
}

const readTime = '__FORGEWP_CUSTOM_FIELD__read_time__';

describe('conditions on WordPress values', () => {
  it('prints an element only when the post has the custom field', () => {
    const html = render('<div>{readTime && <p>{readTime} min read</p>}</div>', { readTime });
    expect(html).toMatch(/if \( ! in_array\( '', \$forgewp_if, true \) \) : \?><p>.*'read_time'.* min read<\/p><\?php endif; \?><\/div>$/);
    expect(html).not.toContain('forgewp-if');
    expect(html).not.toContain('__FORGEWP_');
  });

  it('compiles a ternary to if / else', () => {
    const html = render('<div>{readTime ? <b>{readTime}</b> : <i>New</i>}</div>', { readTime });
    expect(html).toMatch(/: \?><b>.*<\/b><\?php else : \?><i>New<\/i><\?php endif; \?>/);
  });

  it('checks every WordPress value of a chain, and JavaScript values right away', () => {
    const scope = { readTime, email: '__FORGEWP_OPTION_contact_email_DEFAULT___', on: true, off: false };
    const html = render('<div>{on && readTime && email && (/* && */ <p>Both</p>)}</div>', scope);
    expect(html.match(/ob_get_clean/g)).toHaveLength(2);
    expect(render('<div>{off && readTime && <p>Both</p>}</div>', scope)).toBe('<div></div>');
  });

  it('nests', () => {
    const html = render('<div>{readTime && <p>{title ? <b>{title}</b> : null}</p>}</div>', { readTime, title: '__FORGEWP_THE_TITLE__' });
    expect(html.match(/<\?php if /g)).toHaveLength(2);
    expect(html.match(/<\?php endif; \?>/g)).toHaveLength(2);
  });

  it('treats a true/false field as a switch', () => {
    expect(render('<div>{show && <p>On</p>}</div>', { show: '__FORGEWP_META_show_DEFAULT_true__' })).toContain("array( '1', 'true' )");
  });

  it('leaves ordinary conditions, attributes and always-present values alone', () => {
    expect(render('<div>{n > 1 ? <b>Many</b> : <b>One</b>}</div>', { n: 1 })).toBe('<div><b>One</b></div>');
    expect(render('<div>{count && <b>x</b>}</div>', { count: 0 })).toBe('<div>0</div>');
    expect(render('<div>{uri && <b>x</b>}</div>', { uri: '__FORGEWP_THEME_URI__' })).toBe('<div><b>x</b></div>');
    const attribute = '<p className={a && "b"} />;';
    expect(rewriteJsxConditions(attribute, 'x')).toBe(attribute);
    expect(compileConditionMarkers('<p>x</p>')).toBe('<p>x</p>');
  });
});

describe('declared defaults', () => {
  const config = {
    options: { contact_email: { default: "it's_me@example.com" }, social_x: { default: '' } },
    themeMods: { footer_text: "Don't copy." },
  };
  const php = (token) => processMarkup(applyDeclaredDefaults(token, config));

  it('fills in the default from the config when the hook has none', () => {
    expect(php('<p>__FORGEWP_OPTION_contact_email_DEFAULT___</p>')).toContain("get_option( 'contact_email', 'it\\'s_me@example.com' )");
    expect(php('<p>__FORGEWP_THEME_MOD_footer_text_DEFAULT___</p>')).toContain("get_theme_mod( 'footer_text', 'Don\\'t copy.' )");
  });

  it('keeps a default given to the hook, and leaves undeclared names empty', () => {
    expect(php('<p>__FORGEWP_OPTION_contact_email_DEFAULT_mine__</p>')).toContain("'contact_email', 'mine'");
    expect(php('<p>__FORGEWP_OPTION_other_DEFAULT___</p>')).toContain("'other', ''");
    expect(php('<p>__FORGEWP_OPTION_social_x_DEFAULT___</p>')).toContain("'social_x', ''");
  });
});
