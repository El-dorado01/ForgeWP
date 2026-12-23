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

function printResult(ui, postType, result) {
  if (result.status === 'exists') {
    console.log(ui.info('Kept existing single page', result.file));
    return;
  }
  console.log(ui.created('single page', postType, result.file));
  if (result.route?.status === 'added') console.log(ui.done('Added preview route', result.route.file));
  if (result.route?.status === 'exists') {
    console.log(ui.info(`Kept existing /${postType}/ route`, result.route.file));
  }
  if (result.route?.status === 'missing' || result.route?.status === 'manual') {
    console.log(ui.warn('Could not add a preview route', `add one for ${result.file} in ${result.route.file}`));
  }
  if (result.note) console.log(ui.detail(result.note));
  if (result.previewUrl) {
    console.log(ui.hint('Next', `open ${ui.command(result.previewUrl)} ${ui.c.dim('with pnpm dev running')}`));
  }
}

/**
 * Create the page that shows one post of `postType`, in the project's own
 * routing convention, and print what happened.
 * @returns {Promise<{ ok: boolean, message?: string, details?: string[] }>}
 */
export async function makeSingle(projectRoot, { postType, ui }) {
  const { config, adapter } = await loadProject(projectRoot);
  if (typeof adapter.onMakeSingle !== 'function') {
    return { ok: false, message: `The ${config.frameworkAdapter} adapter does not support single pages.` };
  }
  if (BUILT_IN_POST_TYPES.includes(postType)) {
    return {
      ok: false,
      message: `"${postType}" is built into WordPress.`,
      details: ['make:single creates pages for custom post types, such as project or portfolio.'],
    };
  }

  const known = projectPostTypes(projectRoot, config);
  if (!known.includes(postType)) {
    const suggestion = closestMatch(postType, known);
    return {
      ok: false,
      message: `There is no "${postType}" post type in this project.`,
      details: [
        ...(suggestion ? [`Did you mean ${ui.command(`pnpm forgewp make:single ${suggestion}`)}?`] : []),
        ...(known.length > 0 ? [`Post types here: ${known.join(', ')}`] : []),
        `To create it with its single page, run ${ui.command(`pnpm forgewp make:post-type ${postType}`)}`,
      ],
    };
  }

  const sources = loadPostTypeSources(projectRoot, config);
  const samplePost = Array.isArray(sources[postType]) ? sources[postType][0] : undefined;
  const result = await adapter.onMakeSingle(path.resolve(projectRoot), { postType, samplePost, config });
  printResult(ui, postType, result);
  return { ok: true };
}
