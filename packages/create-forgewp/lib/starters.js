/**
 * The starters and add-ons `create-forgewp` can scaffold, with the names and
 * descriptions shown in `--help`, the prompts and the README.
 *
 * Only list what the templates in this package actually contain. A new starter
 * (for example a blog) gets its own entry here once its template exists.
 */

/** Starters: the project you begin from. Every adapter has one today. */
export const STARTERS = {
  blank: {
    label: 'Blank',
    describe: {
      react: 'a home page, default and blank layouts, an example block, and sample posts, a sample custom post type and menus in cms/',
      nextjs: 'an App Router home page and 404 page, an example block, sample pages in cms/, and a .env.example for decoupled mode',
      html: 'an empty static HTML page to fill in, with sample posts and menus in cms/',
    },
  },
};

export const DEFAULT_STARTER = 'blank';

/**
 * Add-ons: optional packages layered on the React starter. `id` is the value
 * stored in the scaffold config's `features` list.
 */
export const ADD_ONS = {
  woocommerce: {
    id: 'ecommerce',
    label: 'WooCommerce',
    flag: '--woocommerce',
    package: '@forgewp/woocommerce',
    hint: 'product, cart and checkout hooks and components, with cms/products.ts for sample products',
  },
  auth: {
    id: 'auth',
    label: 'Auth',
    flag: '--auth',
    package: '@forgewp/auth',
    hint: 'login, sign-up, email check, password reset and account pages, with sample users in cms/',
  },
};

/** Add-ons a scaffold gets with --yes and no add-on flags. */
export const DEFAULT_FEATURES = ['ecommerce'];

/** Adapters that take add-ons. */
export const ADD_ON_ADAPTERS = new Set(['react']);
