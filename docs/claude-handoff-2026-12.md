# Claude handoff, 2026-12-03

**Written by:** Claude (cloud session `session_014BUPqRDuAs72cnDSp3k4t2`), at `main` `773e472`.
**For:** the next Claude session (the founder is moving on to the cloud
infrastructure / Agent Studio work in a new repository) and Gemini.
Read this first, then [agent-handoff.md](agent-handoff.md) (older, longer:
ownership, contracts, code map, gotchas).

---

## 1. Where ForgeWP stands

Pre-beta work is finished and published. Beta is due **2026-12-31**.

- **npm, live, published from GitHub with provenance:**
  `@forgewp/compiler` 0.6.1, `@forgewp/react` 0.6.1, `create-forgewp` 0.6.1,
  `@forgewp/ui` 0.4.6, `@forgewp/plugin-seo` 0.4.5, `@forgewp/auth` 0.1.4,
  `@forgewp/woocommerce` 0.2.1. Tags `v0.6.0`, `v0.6.1`.
  `npm create forgewp@latest` was tested as a new user after the release.
  Changes per version: [CHANGELOG.md](../CHANGELOG.md).
- **`main` is green** on CI, Export Validation, Next.js research fixture and
  Parity (native vs decoupled, 173/173 with WooCommerce; also nightly at 02:17 UTC).
- **Done this session (2026-11-24 → 11-25):** R7 legacy commerce routes removed;
  Gemini's LocalWP findings fixed; **R8** `transformBackendPhp`; **R9**
  hand-written Companion Plugin sources (contract §16 in
  [resource-contracts.md](resource-contracts.md): `src/server/plugin/{src,includes,templates,assets}`,
  Composer at export, `FORGEWP_COMPANION_<SLUG>_DIR/_URL`, hooks
  `forgewp_companion_ready/activated/upgraded/deactivated/uninstall`,
  **Settings → <Name> Companion** page with a "delete data on uninstall"
  checkbox, off by default); smaller exports with no quality loss (WebP `src`,
  2560px cap, originals pruned, lossless PNG → WebP, font dedupe,
  `assets.exclude`, unused-file warning); quiet export output with `--verbose`;
  `.forgewp/render/` for build intermediates; CI hardening + nightly parity;
  docs pages in `forgewp-docs` (companion-plugin-code, parity-checks, export
  size, CLI `--verbose`, config reference).
- **Still open (not blocking beta):** the unchecked items in
  [FORGEWP_FRAMEWORK_UX_AND_CONTENT_MODEL_IMPROVEMENT_BRIEF.md](../FORGEWP_FRAMEWORK_UX_AND_CONTENT_MODEL_IMPROVEMENT_BRIEF.md)
  (live role/mail checks for Native Forms, component install UX, docs
  discoverability, B5/B6 post-beta), Gemini's LocalWP pass of §16.9 and the
  Hospitality licensing plugin on top of R9.

## 2. Releasing (works, tested end to end)

Click-by-click guide: [scripts/release/README.md](../scripts/release/README.md).

1. Ask Claude to **"prepare a release"** (versions, template ranges, lockfile,
   CHANGELOG, new-user test, merge when CI is green).
2. GitHub → **Actions** → **Release to npm** → **Run workflow** → untick
   **Dry run**, tick **Publish directly** → green **Run workflow**.

How it works: `.github/workflows/release.yml` + `scripts/release/publish.mjs`.
npm trusted publishing (OIDC, npm 11.21.1, no token anywhere), `--provenance`,
packages in dependency order, versions already on npm are skipped (re-runs are
safe), pre-releases go to their own dist-tag (`beta`). The founder ticked
**Allow npm publish** on each package's Trusted Publisher. Without that tick only
staged publishing works (the default when **Publish directly** is unticked: an
owner approves each version with two-factor). The tag step tags the commit
the run published from; a failed tag does not fail the release.

Lessons: GitHub refuses a workflow-made tag on an older commit whose workflow
files differ from `main`'s; `npm stage reject/approve` needs a two-factor
browser approval per package, and the link only shows in a terminal (run under
`script`).

## 3. Working with the founder

- Not a developer by trade: give **plain, click-by-click steps** (which page,
  which button, where on the screen). Recommend one option instead of listing many.
- Has given standing approval to merge to `main` after CI is green
  (`git push origin HEAD:main`) and to do what's needed; still confirm before
  anything public or irreversible that wasn't asked for.
- Never ask for secrets in chat (use the credential form, or `npm login
  --auth-type=web` with the founder approving in the browser; `npm logout` after).
- Never commit `.env.localwp`. Commit trailers: `Co-Authored-By: Claude …` and
  the session link; no model names in commits or code.
- Every handoff ends with **"Verified in a browser against WordPress: yes/no"**.
- Image/export compression must never lower quality.
- Gemini works locally on the founder's Windows machine with LocalWP; Claude
  works in the cloud sandbox (`scripts/cloud-e2e/sandbox.sh`, WordPress on
  `localhost:8080`, `PARITY_WOOCOMMERCE=1 scripts/parity/run.sh`).

## 4. Repos and branches

- `El-dorado01/ForgeWP`: the framework (pnpm workspace, `packages/*`,
  `projects/*` example sites).
- `El-dorado01/forgewp-docs`: the public documentation.
- The last session's work branch in both was `claude/pensive-pasteur-tov58c`
  (fully merged into `main`).

Verified in a browser against WordPress: yes (export/companion work in the
cloud sandbox; npm release verified by a fresh `npm create forgewp@latest`).
