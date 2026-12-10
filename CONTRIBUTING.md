# Contributing to ForgeWP

Thanks for helping. ForgeWP is in beta, so bug reports from real themes are as
valuable as code. This guide covers how the repository is laid out, how to run
it, and how a change gets merged.

## Before you start

- **Bugs and ideas:** open an issue with the **Bug report** or **Feature
  request** form, so we have what we need to reproduce or weigh it.
- **Larger changes:** open an issue first and describe the change. Anything
  that touches a public API, CLI command, generated theme files or a data
  contract should be agreed before you write it.
- **Small fixes** (typos, docs, an obvious bug with a test): send a pull
  request straight away.

## Repository layout

This is the framework monorepo, a pnpm workspace. A theme you generate with
`create-forgewp` is a separate project.

| Path | What it is |
| --- | --- |
| `packages/compiler` | `@forgewp/compiler`: the `forgewp` CLI, source analysis, rendering, WordPress generation and export. Most tests live here. |
| `packages/react` | `@forgewp/react`: React bindings, content primitives and schema APIs, for the Vite React and Next.js adapters. |
| `packages/ui` | `@forgewp/ui`: components that `forgewp add` installs. |
| `packages/auth`, `packages/plugin-seo`, `packages/woocommerce` | Auth, SEO and WooCommerce packages. |
| `packages/create-forgewp` | The scaffolder and its `template`, `template-html` and `template-nextjs` folders. |
| `packages/starter`, `packages/html-starter` | The Vite React and HTML starter themes. `pnpm dev` and `pnpm export` run against them. |
| `projects/*` | Example sites and test fixtures, including `nextjs-adapter-fixture` and `parity-fixture`. |
| `scripts/` | Workspace, template-sync, release and end-to-end scripts. |
| `docs/` | Architecture notes and design history for contributors. |

The user documentation at [forgewp.dev](https://www.forgewp.dev) lives in a
separate repository.

## Set up

You need:

- **Node.js** `^22.18.0` or `>=24.11.0` (CI uses 22.18.0).
- **pnpm 10.** The repository commits `pnpm-lock.yaml`; please don't add a
  `package-lock.json` change from npm to your pull request.
- **PHP CLI**, for the tests that check generated PHP.
- **Chrome or Chromium**, only for the browser checks described below.

```sh
git clone https://github.com/El-dorado01/ForgeWP.git
cd ForgeWP
pnpm install
```

## Develop

The root scripts run in the starter theme, which uses the workspace packages,
so a change in `packages/react` or `packages/compiler` shows up straight away.

| Command | What it does |
| --- | --- |
| `pnpm dev` | Start the Vite dev server for the React starter (`packages/starter`). |
| `pnpm dev --html` | The same for the HTML starter (`packages/html-starter`). |
| `pnpm export` | Export the starter as a WordPress theme ZIP. |
| `pnpm typecheck` | Type-check the starter. |
| `pnpm test:create` | Run the `create-forgewp` wizard from this checkout. |
| `pnpm test:create-nextjs` | Scaffold a Next.js project from this checkout without installing. |

To try an export in WordPress, install the ZIP that `pnpm export` reports
through **Appearance → Themes → Add New → Upload Theme**.

If you change `packages/starter` or `packages/html-starter`, run
`pnpm sync:template` so the scaffolder ships the same files, and commit both.
`template-nextjs` is edited directly.

## Test

Run what CI runs before you open a pull request:

```sh
pnpm --filter @forgewp/compiler run test:node-runtime
pnpm typecheck
pnpm --filter @forgewp/compiler run test:adapter-runtime
pnpm --filter @forgewp/compiler run test:adapter-types
pnpm --filter @forgewp/compiler test
pnpm export
```

While you work, `pnpm --dir packages/compiler test` (Vitest) is the quickest
loop, and you can pass a file to run just one test, for example
`pnpm --filter @forgewp/compiler exec vitest run test/functions/add-component.test.js`.

Other checks, for the areas they cover:

- **Export fixture:** `pnpm --filter @forgewp/compiler run test:export-fixture`
  (CI runs it on every push to `main`).
- **Next.js adapter:** `pnpm --filter @forgewp/compiler exec vitest run test/blocks/nextjs-fixture.test.js`.
- **Packages that have their own `typecheck`** (`react`, `auth`,
  `woocommerce`): `pnpm --filter @forgewp/react typecheck`, and so on.
- **Auth in a browser:** see [packages/compiler/test/browser/README.md](packages/compiler/test/browser/README.md).
- **Native vs decoupled parity** runs in CI against a real WordPress when you
  change `packages/react`, `packages/compiler` or the parity fixture. It needs
  Docker to run locally; see `scripts/parity/`.

There is no linter or formatter set up yet. Match the style of the file you
are editing, and keep the TypeScript checks passing.

Local preview and tests don't replace WordPress. If your change affects
generated PHP, the editor, cookies, permissions or plugins, check the exported
theme in a real WordPress install and say in the pull request what you
checked.

## Make a change

- Keep changes small and focused, with no unrelated refactors.
- Prefer additive, backward-compatible changes. Don't silently rename or
  remove exports, commands, config keys or generated fields; if old behavior
  has to change, add a migration note.
- Add or update a test for the behavior you change, next to the closest
  existing test.
- Edit source files, not generated output.
- If you change something users see (an API, a CLI command, generated
  output), say in the pull request what the documentation should say.

## Commits and pull requests

1. Fork the repository and create a branch from `main`, for example
   `fix/next-i18n` or `docs/contributing`.
2. Write commit messages in the style the history uses:
   `type(scope): what changed`, with a type of `fix`, `feat`, `docs`, `ci`,
   `test` or `refactor`, and the package as the scope when it helps, such as
   `fix(compiler): …` or `feat(react): …`.
3. Add a line under **Unreleased** in [CHANGELOG.md](CHANGELOG.md) for
   anything a user of the published packages would notice: what changed, in
   plain words, and which package. Skip it for internal changes such as tests
   or CI.
4. Open a pull request against `main`. Describe the problem, what you changed,
   how you tested it, and anything you couldn't check.
5. CI must be green before a maintainer merges.

Maintainers handle version numbers and publishing to npm; please don't bump a
`version` in your pull request. The release steps are in
[scripts/release/README.md](scripts/release/README.md).

## Security

Please don't report a security problem in a public issue. Use the
**Report a vulnerability** button on the repository's **Security** tab to
reach the maintainers privately.

## License

By contributing, you agree that your contributions are licensed under the
MIT License that covers this project.
