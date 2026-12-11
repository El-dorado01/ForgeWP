# create-forgewp 🚀

The official initializer for **ForgeWP** themes.

Scaffold a high-performance, React-powered WordPress theme project in seconds. Featuring **Vite**, **Tailwind CSS 4**, and a pre-configured WordPress template engine.

## 🏁 Quick Start

```bash
npx create-forgewp
```

Or with specific options:

```bash
npx create-forgewp my-new-theme --yes --adapter html
# Next.js App Router (native WordPress export & decoupled)
npx create-forgewp my-next-theme --yes --adapter nextjs
# Or
npx create-forgewp --projectName my-new-theme --adapter react
```

## 🧱 Starters and add-ons

Every project starts from a **starter**. Today each adapter has one, **Blank**:

| Adapter | What the Blank starter gives you |
| --- | --- |
| React (`--adapter react`, default) | A home page, default and blank layouts, an example block, and sample posts, a sample custom post type and menus in `cms/` |
| Next.js (`--adapter nextjs`) | An App Router home page and 404 page, an example block, sample pages in `cms/`, and a `.env.example` for decoupled mode |
| HTML (`--adapter html`) | An empty static HTML page to fill in, with sample posts and menus in `cms/` |

The React adapter also takes **add-ons**:

| Add-on | Flag | What it adds |
| --- | --- | --- |
| WooCommerce | `--woocommerce` (on by default; `--no-woocommerce` to leave it out) | `@forgewp/woocommerce`: product, cart and checkout hooks and components, with `cms/products.ts` for sample products |
| Auth | `--auth` | `@forgewp/auth`: login, sign-up, email check, password reset and account pages (`/login`, `/signup`, `/verify-email`, `/forgot-password`, `/reset-password`, `/account`), with sample users and roles in `cms/` |

```bash
# Blank React starter with Auth and without WooCommerce
npx create-forgewp my-theme --yes --auth --no-woocommerce
```

## 🛠️ What's Included?

- **Vite 6** Dev Server with HMR.
- **Tailwind CSS 4** with the "Sharp Edge" preset.
- **WordPress Compiler** for one-click theme generation.
- **Component Registry** integration (shadcn/ui compatible).
- **TypeScript** configured for React 19.

## 🧩 Framework Adapter Support

`create-forgewp` scaffolds a theme with a framework adapter boundary built in. The default adapter is `react`, but ForgeWP supports multiple adapters through the compiler package.

The starter template uses `@forgewp/compiler` to load the selected adapter at build time and discover hydration entrypoints via `getHydrationRollupInputs(__dirname)`.

### Example `wp.config.ts`

```ts
export default {
  name: 'My ForgeWP Theme',
  slug: 'my-forgewp-theme',
  version: '0.1.0',
  description: 'A ForgeWP starter theme',
  textDomain: 'my-forgewp-theme',
  frameworkAdapter: 'html',
};
```

This will make the compiler use the `html` adapter for static HTML-based themes instead of React.

## 📖 Usage

```bash
Usage:
  npx create-forgewp [project-directory] [options]

Options:
  --adapter <name>    react, nextjs or html (default: react)
  --starter <name>    blank (default: blank)
  --woocommerce       Add WooCommerce (React; on by default with --yes)
  --no-woocommerce    Leave WooCommerce out
  --auth              Add Auth (React)
  --js                JavaScript & JSX instead of TypeScript
  -y, --yes           Use defaults (skip prompts)
  --no-install        Skip dependency install
  -h, --help          Show help
```

---

Built with ❤️ for the WordPress Community.
