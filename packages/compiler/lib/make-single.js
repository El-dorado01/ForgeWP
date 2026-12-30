import path from 'node:path';
import { closestMatch } from './closest-match.js';
import { loadFrameworkAdapter } from './framework-adapter.js';
import { loadConfig } from './load-config.js';
import { BUILT_IN_POST_TYPES, loadPostTypeSources, projectPostTypes } from './post-types.js';

async function loadProject(projectRoot) {
  let config = {};
  try {
    config = await loadConfig(projectRoot);
  } catch {
    // Use defaults, like the other make:* commands.
  }
  const adapterModule = await loadFrameworkAdapter(config.frameworkAdapter || 'react');
  return { config, adapter: adapterModule.default || adapterModule };
}

function printResult(ui, kind, postType, result) {
  if (result.status === 'exists') {
    console.log(ui.info(`Kept existing ${kind} page`, result.file));
    return;
  }
  console.log(ui.created(`${kind} page`, postType, result.file));
  if (result.route?.status === 'added') console.log(ui.done('Added preview route', result.route.file));
  if (result.route?.status === 'exists') {
    console.log(ui.info(`Kept existing ${kind === 'archive' ? 'list' : `/${postType}/`} route`, result.route.file));
  }
  if (result.route?.status === 'missing' || result.route?.status === 'manual') {
    console.log(ui.warn('Could not add a preview route', `add one for ${result.file} in ${result.route.file}`));
  }
  if (result.note) console.log(ui.detail(result.note));
  if (result.previewUrl) {
    console.log(ui.hint('Next', `open ${ui.command(result.previewUrl)} ${ui.c.dim('with pnpm dev running')}`));
  }
}

const KINDS = {
  single: { command: 'make:single', hook: 'onMakeSingle', plural: 'single pages' },
  archive: { command: 'make:archive', hook: 'onMakeArchive', plural: 'archive pages' },
};

/**
 * Create a post type's single page (one post) or archive page (the list of posts), in the
 * project's own routing convention, and print what happened.
 * @returns {Promise<{ ok: boolean, message?: string, details?: string[] }>}
 */
async function makePostTypePage(kind, projectRoot, { postType, ui }) {
  const { command, hook, plural } = KINDS[kind];
  const { config, adapter } = await loadProject(projectRoot);
  if (typeof adapter[hook] !== 'function') {
    return { ok: false, message: `The ${config.frameworkAdapter} adapter does not support ${plural}.` };
  }
  if (BUILT_IN_POST_TYPES.includes(postType)) {
    return {
      ok: false,
      message: `"${postType}" is built into WordPress.`,
      details: [`${command} creates pages for custom post types, such as project or portfolio.`],
    };
  }

  const known = projectPostTypes(projectRoot, config);
  if (!known.includes(postType)) {
    const suggestion = closestMatch(postType, known);
    return {
      ok: false,
      message: `There is no "${postType}" post type in this project.`,
      details: [
        ...(suggestion ? [`Did you mean ${ui.command(`pnpm forgewp ${command} ${suggestion}`)}?`] : []),
        ...(known.length > 0 ? [`Post types here: ${known.join(', ')}`] : []),
        `To create it with its single page, run ${ui.command(`pnpm forgewp make:post-type ${postType}`)}`,
      ],
    };
  }
  // WordPress would never show the page, so say why instead of creating it.
  const declared = config.postTypes?.[postType];
  if (kind === 'archive' && (declared?.hasArchive === false || declared?.rewrite === false)) {
    const setting = declared.hasArchive === false ? 'hasArchive' : 'rewrite';
    return {
      ok: false,
      message: `"${postType}" has no list address in WordPress.`,
      details: [`wp.config sets postTypes.${postType}.${setting} to false. Remove that line first, then run this command again.`],
    };
  }

  const sources = loadPostTypeSources(projectRoot, config);
  const samplePost = Array.isArray(sources[postType]) ? sources[postType][0] : undefined;
  const result = await adapter[hook](path.resolve(projectRoot), { postType, samplePost, config });
  printResult(ui, kind, postType, result);
  return { ok: true };
}

export const makeSingle = (projectRoot, options) => makePostTypePage('single', projectRoot, options);
export const makeArchive = (projectRoot, options) => makePostTypePage('archive', projectRoot, options);
