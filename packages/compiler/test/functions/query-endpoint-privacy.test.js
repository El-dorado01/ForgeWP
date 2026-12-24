import { execFileSync } from 'node:child_process';
import { describe, expect, it } from 'vitest';
import { buildFunctionsPhp } from '../../lib/functions/index.js';

const php = buildFunctionsPhp(
  { textDomain: 'demo', version: '1.0.0' }, { cssFile: 'assets/main.css' }, [], process.cwd(), [], {}, null, [], {},
  [{ queryId: 'feed', postType: 'post' }],
);
const formatter = php.match(/if \(!function_exists\('forgewp_format_rest_post'\)\) \{[\s\S]*?\n\}\n/)[0];

/** Runs the generated formatter with the WordPress functions it calls replaced by stubs. */
function formatPost(password) {
  const script = `
function get_the_title($p) { return 'Title'; }
function get_the_excerpt($p) { return 'Excerpt'; }
function apply_filters($hook, $value) { return $value; }
function get_the_date($f, $p) { return 'Today'; }
function get_the_author_meta($k, $id) { return 'Ada'; }
function has_post_thumbnail($p) { return false; }
function get_permalink($p) { return '/a'; }
function maybe_unserialize($v) { return $v; }
function get_object_taxonomies($t) { return array(); }
function is_protected_meta($key, $type) { return $key[0] === '_'; }
function get_post_meta($id) { return array('city' => array('Lagos'), '_edit_last' => array('1')); }
function get_fields($id) { return array('venue' => 'Hall', '_internal' => 'x'); }
${formatter}
echo json_encode(forgewp_format_rest_post((object) array(
  'ID' => 1, 'post_content' => 'Body', 'post_author' => 1, 'post_type' => 'post', 'post_password' => '${password}',
)));`;
  return JSON.parse(execFileSync('php', ['-r', script], { encoding: 'utf8' }));
}

describe('generated query endpoints', () => {
  it('return public custom fields and leave out protected ones', () => {
    expect(formatPost('')).toMatchObject({ content: 'Body', excerpt: 'Excerpt' });
    expect(formatPost('').customFields).toEqual({ city: 'Lagos', venue: 'Hall' });
  });

  it('return no content, excerpt or custom fields for a password-protected post', () => {
    const post = formatPost('secret');
    expect(post).toMatchObject({ title: 'Title', content: '', excerpt: '' });
    expect(post.customFields).toEqual([]);
  });
});
