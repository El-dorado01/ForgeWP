# Changelog

All notable changes to the published ForgeWP packages. Versions follow
[semantic versioning](https://semver.org); before 1.0, a minor version
(0.5 → 0.6) can contain breaking changes.

Changes merged to `main` go under **Unreleased** until they are published.
When a release is prepared, that section becomes the release's dated section
and a new, empty **Unreleased** section starts above it.

## Unreleased

## 2027-01-02: compiler 0.6.31, create-forgewp 0.6.30 patch

| Package | Version |
| --- | --- |
| `@forgewp/compiler` | 0.6.30 → **0.6.31** |
| `create-forgewp` | 0.6.29 → **0.6.30** |

Existing projects: update with `pnpm update @forgewp/compiler`, then export again.

### Improvements

- **The homepage can be built with blocks from the editor** (`@forgewp/compiler`). Open the page that is your homepage and
  check **Build this page with blocks** under **ForgeWP Page Settings**. It switches the page to the ForgeWP Builder
  template, which WordPress only offers in Quick Edit for the homepage. Uncheck it to show the homepage from your theme
  again.
- **Lists in the block sidebar are easier to read** (`@forgewp/compiler`). A row of photos is called "Photo 1" instead
  of a cut-off file address, the text above the list says how many items it takes, and photos that come with the
  theme show in the sidebar.
- **Photos from the Media Library load in the right size in blocks** (`@forgewp/compiler`). `<WpImage>` in a block now
  has the smaller sizes that WordPress makes (`srcset`). It always loaded the original.

### Fixes

- **A component's own default list shows when another block uses the component** (`@forgewp/compiler`). With
  `PhotoStrip({ photos = defaults.photos })` inside a `Hero` block, the hero had no photos on the site, or PHP with a
  syntax error when the defaults came from another file. The hero's text also stays editable in place.
- **Components that pass on their props show in the block editor** (`@forgewp/compiler`). A block made with shadcn's
  `Card` (`{ className, ...props }`) was an empty box there, or lost the card's own class names.
- **`cn('text-sm', 'text-lg')` gives the same class names in blocks as in React** (`@forgewp/compiler`): the last one
  wins. Blocks kept both, and the text could have the wrong size.
- **A photo chosen in a list keeps its ID and alternative text** (`@forgewp/compiler`), like a single photo field. Only
  its address was saved. Photos that are already saved keep working.
- **`default: { url: photo, alt: '…' }` shows on a page until someone picks a photo** (`@forgewp/compiler`). With an
  imported photo, nothing was shown.
- **`make:shell` lists your shells too** (`@forgewp/compiler`), so a page of sections can hold a row of cards. It said
  that a shell used as a child was "not a known block", although it worked.
- **Field helpers can be imported under another name** (`@forgewp/compiler`), such as `text as textField`, and the export
  says so when it can't read a block's `editable` list. It left the list out without a word.

## 2027-01-01: compiler 0.6.30, react 0.6.15, create-forgewp 0.6.29 patch

| Package | Version |
| --- | --- |
| `@forgewp/compiler` | 0.6.29 → **0.6.30** |
| `@forgewp/react` | 0.6.14 → **0.6.15** |
| `create-forgewp` | 0.6.28 → **0.6.29** |

Existing projects: update with `pnpm update @forgewp/compiler @forgewp/react`, then export again.

### Improvements

- **A component's own defaults become its block's defaults** (`@forgewp/compiler`). With `@forgewp-block` on
  `LatestPosts({ title = 'Latest posts' })`, a new block starts with that title. It started empty before.

### Fixes

- **A list declared above a component shows in its block** (`@forgewp/compiler`). `const photos = [...]` with
  `photos.map(...)` printed nothing in WordPress when the component was used as a block, or inside one. So did
  attributes with a type assertion, such as `style={{ '--place': 1 } as CSSProperties}`.
- **A component inside `<WpQueryLoop>` in a block reads each post** (`@forgewp/compiler`). Every card showed the title,
  link and date of the page that the block is on.
- **`<WpImage field="featuredImage">` works in blocks** (`@forgewp/compiler`). It was a broken image. A post without a
  featured image shows none.
- **`children` and function props no longer become boxes in the block sidebar** (`@forgewp/compiler`), and a line break
  between two values no longer adds a space on the site.
- **`BlockArea` with `previewBlocks` shows bold text, links and line breaks** (`@forgewp/react`), as the exported site
  does. The tags were visible on the dev server.

## 2026-12-31: compiler 0.6.29, create-forgewp 0.6.28 patch

| Package | Version |
| --- | --- |
| `@forgewp/compiler` | 0.6.28 → **0.6.29** |
| `create-forgewp` | 0.6.27 → **0.6.28** |

Existing projects: update with `pnpm update @forgewp/compiler`, then export again.

### Improvements

- **Any icon works in blocks and icon fields** (`@forgewp/compiler`). `<WpIcon>` in a block, and the choices of an
  `icon` control or field, showed nothing in WordPress unless the icon was one of 16 built-in ones. The export now adds
  every icon that your code names, for visitors and for the block editor, and warns about a name that doesn't exist.

### Fixes

- **Bold text, links and line breaks typed in a `<WpEditable>` paragraph reach the site** (`@forgewp/compiler`).
  Visitors saw the tags as text (`<strong>`) unless the attribute had `control: 'richText'`. That is now the default for
  such an attribute. Use `control: 'text'` for plain text only. Headings stay plain text.
- **Dashicons show inside the block editor's canvas** (`@forgewp/compiler`).
- **`block.json` no longer contains the project's folder on your computer** (`@forgewp/compiler`).

## 2026-12-31: compiler 0.6.28, create-forgewp 0.6.27 patch

| Package | Version |
| --- | --- |
| `@forgewp/compiler` | 0.6.27 → **0.6.28** |
| `create-forgewp` | 0.6.26 → **0.6.27** |

Existing projects: update with `pnpm update @forgewp/compiler`.

### Fixes

- **`pnpm export` and `forgewp doctor` warn about filter page files that WordPress never gets** (`@forgewp/compiler`).
  A `taxonomy-<name>.tsx` in `src/app/cpts/` was skipped without a message: it belongs in `src/app/`. So were
  `category.tsx` and `tag.tsx`: post categories and tags use `archive.tsx`.

## 2026-12-31: compiler 0.6.27, plugin-seo 0.4.6, create-forgewp 0.6.26 patch

| Package | Version |
| --- | --- |
| `@forgewp/compiler` | 0.6.26 → **0.6.27** |
| `@forgewp/plugin-seo` | 0.4.5 → **0.4.6** |
| `create-forgewp` | 0.6.25 → **0.6.26** |

Existing projects: update with `pnpm update @forgewp/compiler @forgewp/plugin-seo`, then export again.

### Fixes

- **A Site Icon set in WordPress now replaces the theme's favicon** (`@forgewp/compiler`). Both used to be on the page,
  and Chrome kept showing the theme's. Without a Site Icon, the site shows the theme's favicon as before.
- **A changed favicon shows up after the new theme is installed** (`@forgewp/compiler`). Its address now has a version,
  so browsers no longer keep the old one from their cache.
- **`favicon: 'public/favicon.svg'` works** (`@forgewp/compiler`). It pointed at a file that isn't in the theme, without
  a warning. The export now also warns when the file isn't in `public/`.
- **`seoPlugin()` no longer adds a second favicon link** (`@forgewp/plugin-seo`).

## 2026-12-30: compiler 0.6.26, create-forgewp 0.6.25 patch

| Package | Version |
| --- | --- |
| `@forgewp/compiler` | 0.6.25 → **0.6.26** |
| `create-forgewp` | 0.6.24 → **0.6.25** |

Existing projects: update with `pnpm update @forgewp/compiler @forgewp/react`, then export again.

### Improvements

- **`make:archive <post-type>` creates the list page of a custom post type** (`@forgewp/compiler`). In React/Vite it
  writes `src/app/cpts/archive-<type>.tsx` and a preview route at the type's WordPress address. In Next.js it writes
  `src/app/<base>/page.tsx`. It never overwrites a page.

### Fixes

- **Photos survive a renamed theme or a copied project** (`@forgewp/compiler`). The image cache could point at files in
  the old export folder, so the new theme ZIP had links to responsive photos that weren't in it.

## 2026-12-30: compiler 0.6.25, react 0.6.14, create-forgewp 0.6.24 patch

| Package | Version |
| --- | --- |
| `@forgewp/compiler` | 0.6.24 → **0.6.25** |
| `@forgewp/react` | 0.6.13 → **0.6.14** |
| `create-forgewp` | 0.6.23 → **0.6.24** |

Existing projects: update with `pnpm update @forgewp/compiler @forgewp/react`, then export again.

### Improvements

- **`<WpPagination />` links to newer and older posts** (`@forgewp/react`, `@forgewp/compiler`). Archive templates had no
  way to reach page 2. Place it next to the first `<WpQueryLoop>`. WordPress prints each link only when that page exists.

### Fixes

- **The Posts page uses your archive design** (`@forgewp/compiler`). The page chosen as "Posts page" in Settings → Reading
  now shows `src/app/archive.tsx`. Before, it fell back to `index.php`, a plain list without a design. `useWpArchiveTitle()`
  prints that page's title there instead of "Archives".
- **A route that previews a post type's list is not exported as a page** (`@forgewp/compiler`). With
  `archive-project.tsx`, a `/projects` route or menu link no longer adds a second "Projects" page in WordPress or a
  "Potential route collision" warning. Pages created by earlier exports stay until you delete them.
- **Deleted templates leave the theme** (`@forgewp/compiler`). After you removed `404.tsx`, `archive.tsx`, `single.tsx`,
  or an `archive-<type>` or `taxonomy-<name>` file, the next export still contained its old design.

## 2026-12-30: compiler 0.6.24, react 0.6.13, create-forgewp 0.6.23 patch

| Package | Version |
| --- | --- |
| `@forgewp/compiler` | 0.6.23 → **0.6.24** |
| `@forgewp/react` | 0.6.12 → **0.6.13** |
| `create-forgewp` | 0.6.22 → **0.6.23** |

Existing projects: update with `pnpm update @forgewp/compiler @forgewp/react`, then export again.

### Fixes

- **`style: 'shadcn'` in `wp.config.ts` rounds the corners** (`@forgewp/compiler`, `@forgewp/react`). `<PresetsStyle />`
  ignored it, so `rounded-sm`, `rounded-md` and `rounded-lg` stayed square in development and in WordPress. Themes with
  `style: 'shadcn'` now get 4, 6 and 8 px corners there. For square ones, set `style: 'forgewp'` or use
  `<PresetsStyle style="forgewp" />`.

## 2026-12-30: compiler 0.6.23, react 0.6.12, create-forgewp 0.6.22 patch

| Package | Version |
| --- | --- |
| `@forgewp/compiler` | 0.6.22 → **0.6.23** |
| `@forgewp/react` | 0.6.11 → **0.6.12** |
| `create-forgewp` | 0.6.21 → **0.6.22** |

Existing projects: update with `pnpm update @forgewp/compiler @forgewp/react`, then export again.

### Improvements

- **`make:editable` understands the name you give it.** `HomePage`, `Home` and `Index` now create the homepage's
  fields, like `FrontPage`. Other names match your page with or without "Page", so `About` and `AboutPage` both work
  for `About.tsx`. The command says which file the fields belong to and prints an import path that works there.
  `make:section --page` accepts the same names.
- **A name that matches no page is no longer silent.** `make:editable` still creates the file, but says that the page
  doesn't exist yet and how to create it. `forgewp export` and `forgewp doctor` list field files that match no page,
  whose fields WordPress never shows.

### Fixes

- **Photos that come from WordPress show in `<WpImage>`** (`@forgewp/compiler`). `<WpImage src={useWpMeta('photo', hero)} />`
  exported a broken image, and so did a `src` or `alt` from any other WordPress hook, such as `alt={useWpTitle()}`. The
  page now shows the default photo, with its WebP sizes, until an editor picks one. The picked photo comes from the
  Media Library with its own sizes. If that photo is deleted, the default shows again.
- **`<img src={useWpMeta('photo', hero)} />` works too**, with an imported image or a path from `public/`.
- **An editable schema can use an imported image as a default.** `image({ default: hero })` made the export skip the
  whole schema, so none of its fields showed in WordPress.
- **Components inside a block's markup keep their data on the page.** In `<div><Card title={heading}>…</Card></div>`,
  the component's props, children and variables, such as `const title = useWpMeta(…)`, printed empty in `render.php`.
  Components from an import with several names, such as `import { Card, CardTitle } from '…'`, lost their markup, and
  `cn(…)` gave an empty class. Text joined with `+` also stopped the page with a PHP error.
- **Imported images work in Gutenberg blocks.** `import hero from '../assets/hero.jpg'` had no value in a block, so
  `src={hero}`, `src={attributes.photo || hero}` and `default: hero` came out broken. A plain `<img>` in a block now
  also resolves theme paths and photos from the Media Library, in the editor and on the page.
- **A photo picked in a section block reaches the page field it shares.** ACF saved `0` instead of the photo.
- **Default photos are no longer saved into pages.** The path went stale when a later export renamed the file. Default
  photos in repeater rows, which are saved, now follow the renamed file.
- **Block variables that came out empty now have their value**: hooks without a default (`useWpTitle()`), theme settings
  (`useWpThemeMod`), comparisons (`count > 1`), class objects in `cn({ … })`, and components imported or exported under
  another name. A nested component with variables of its own shows as on the page in the editor, also when a variable is
  called `name` or `status`.
- **`<WpImage>` keeps `style`, `title` and `data-*` attributes** in the export.
- **"Coming next", 404 and other generated pages get all their styles.** Their Tailwind classes were missing from the CSS
  unless the project used the same ones, so "Coming next" had no space at the top.
- **Interactive components keep all their content** (`@forgewp/compiler`, `@forgewp/react`). When one was exported by name
  from a file with another name, only its button was left after the page loaded. In the browser, a photo field now has the
  shape of its default, so `<img src={useWpMeta('photo', '/a.jpg')} />` no longer turns into `[object Object]`, and
  `<WpRepeater>` shows its rows.
- **Repeater rows edited on the homepage show without ACF Pro.** The boxes saved, but the page kept the default rows.

### Next.js

- **`<WpImage>` and `<WpRepeater>` work in Server Components** (`@forgewp/react`), with fields from
  `wpClient.getEditable()`.
- **An imported image works as the default of a photo field**, in development, in decoupled mode and in the export. It
  used to export as `[object Object]`. TypeScript accepts it too.
- **WordPress hooks in client components are live in the export.** `useWpMeta()`, `useWpOption()` and others kept the
  value from the build.
- **`next/image` works in `next dev`**, which stopped with an error about `output: 'export'`. In decoupled mode it can load
  photos from the site in `FORGEWP_WP_URL`.
- **Interactive components can use imported images and `next/image`.** The export failed on them.
- **Imported images get their WebP sizes** with the file names that Next.js 16 uses, and icons and image preloads in the
  head point at the theme.

## 2026-12-29: compiler 0.6.22, create-forgewp 0.6.21 patch

| Package | Version |
| --- | --- |
| `@forgewp/compiler` | 0.6.21 → **0.6.22** |
| `create-forgewp` | 0.6.20 → **0.6.21** |

Existing projects: update with `pnpm update @forgewp/compiler`. Components that are already installed don't change.

### Fixes

- **`forgewp add` installs shadcn's current components.** New projects named a `tailwind.config.js` in
  `components.json` that doesn't exist, so shadcn installed its older Tailwind CSS 3 components. The entry is now
  empty, and `forgewp add` empties it in existing projects where the file is missing.

## 2026-12-29: compiler 0.6.21, react 0.6.11, create-forgewp 0.6.20 patch

| Package | Version |
| --- | --- |
| `@forgewp/compiler` | 0.6.20 → **0.6.21** |
| `@forgewp/react` | 0.6.10 → **0.6.11** |
| `create-forgewp` | 0.6.19 → **0.6.20** |

Existing projects: update both with `pnpm update @forgewp/compiler @forgewp/react`, then export again.

### Fixes

- **Images imported from `src/assets/` show in WordPress.** `import hero from "../assets/hero.jpg"` with
  `<WpImage src={hero} />` or `<img src={hero} />` exported a broken URL. They now point at the packaged file
  and get the same WebP sizes as images from `public/`. Small files that Vite inlines are packaged too.
- **`<WpIcon>` shows in the dev server, and any icon works in WordPress.** The dev server showed a grey square for
  every icon, and WordPress printed only the 16 icons of the built-in list. A name that is known during export is now
  read from the project's own icon package and written into the template as SVG. The export warns about a name the
  package doesn't have. Names that come from WordPress, such as an icon field, still use the built-in list.
- **Theme images keep an empty `alt`.** `alt=""` was dropped, so screen readers read out the file name of a
  decorative image.
- **`width` and `height` of theme images match the image** when the same file is used in two places with different sizes.
- **`<WpLink>` opens the next page at the top** (`@forgewp/react`). In the dev server, a click kept the
  scroll position, so the next page could open partway down. It now starts at the top, or at the element
  a `#hash` names. A link to a section of the same page now scrolls to it as well. Links on the exported
  site were not affected.

## 2026-12-29: compiler 0.6.20, react 0.6.10, create-forgewp 0.6.19 patch

| Package | Version |
| --- | --- |
| `@forgewp/compiler` | 0.6.19 → **0.6.20** |
| `@forgewp/react` | 0.6.9 → **0.6.10** |
| `create-forgewp` | 0.6.18 → **0.6.19** |

Existing projects: update both with `pnpm update @forgewp/compiler @forgewp/react`, then export again.

### Fixes

- **`<WpMenu>` shows the menu from WordPress** (`@forgewp/compiler`, `@forgewp/react`).
  An exported theme always printed the links from `cms/menus.ts`, so changes in Appearance → Menus
  didn't show on the site. `<WpMenu location="primary" />` now prints the menu assigned to that location,
  including sub items, link targets and CSS classes. `cms/menus.ts` still fills the local preview and the
  first menu WordPress creates. A location with no menu, or an empty one, prints an empty `<nav>`.
  `<WpMenu>` with `items` or `renderItem`, and `useWpMenu()` outside a hydrated island, still write the
  `cms/menus.ts` items.

## 2026-12-25: compiler 0.6.19, create-forgewp 0.6.18 patch

| Package | Version |
| --- | --- |
| `@forgewp/compiler` | 0.6.18 → **0.6.19** |
| `create-forgewp` | 0.6.17 → **0.6.18** |

Existing projects: update with `pnpm update @forgewp/compiler`, then export again.

### Fixes

- **Contact and social settings no longer show twice in WordPress** (`@forgewp/compiler`).
  Every theme added "Contact Information" and "Social Media Accounts" to the Customizer, even when the
  same options were on Appearance → Theme Options or the theme never used them. Options listed in
  `cms/site-options` now appear only in Theme Options. A built-in contact or social option that the theme
  uses without listing it keeps its Customizer control, so it can still be edited. Saved values don't change.

## 2026-12-24: compiler 0.6.18, create-forgewp 0.6.17 patch

| Package | Version |
| --- | --- |
| `@forgewp/compiler` | 0.6.17 → **0.6.18** |
| `create-forgewp` | 0.6.16 → **0.6.17** |

Existing projects: update with `pnpm update @forgewp/compiler`, then export again.

### Fixes

- **Conditions on WordPress values are decided in WordPress** (`@forgewp/compiler`).
  `{readTime && <p>{readTime} min read</p>}` in JSX lost its condition on export, so posts without the
  field still printed "min read". `&&` and `? :` around elements now export as a PHP `if` when the value
  comes from a data hook such as `useWpCustomField`, `useWpExcerpt`, `useWpFeaturedImage`, `useWpOption` or
  `useWpThemeMod`. Comparisons (`value === "x" && …`) and early returns are still decided during export.
- **Options and theme mods use their declared default** (`@forgewp/compiler`). `useWpOption("contact_email")`
  without a second argument showed the default from `cms/site-options.ts` in the local preview but printed
  nothing in WordPress until the option was saved. The export now uses the same default, and
  `useWpThemeMod()` does the same with `cms/theme-mods.ts`.
- **An apostrophe in a `useWpThemeMod()` default** no longer breaks the exported PHP (`@forgewp/compiler`).

## 2026-12-24: compiler 0.6.17, create-forgewp 0.6.16 patch

| Package | Version |
| --- | --- |
| `@forgewp/compiler` | 0.6.16 → **0.6.17** |
| `create-forgewp` | 0.6.15 → **0.6.16** |

### Security

- **Query endpoints return only public data** (`@forgewp/compiler`). The REST endpoints an exported theme
  adds for `useWpQuery` no longer include WordPress's protected custom fields (names starting with `_`),
  or the content, excerpt and custom fields of password-protected posts. Update with
  `pnpm update @forgewp/compiler`, then export and install the theme again. A theme that reads a protected
  field from `useWpQuery` results needs to store that value under a name without the leading `_`.

## 2026-12-24: compiler 0.6.16, react 0.6.9, create-forgewp 0.6.15 patch

| Package | Version |
| --- | --- |
| `@forgewp/compiler` | 0.6.15 → **0.6.16** |
| `@forgewp/react` | 0.6.8 → **0.6.9** |
| `create-forgewp` | 0.6.14 → **0.6.15** |

Existing projects: update with `pnpm update @forgewp/compiler @forgewp/react`, then export again.

### Fixes

- **Sample images no longer show as broken in the local preview** (`@forgewp/compiler`). The sample
  posts use photos from picsum.photos. When that site is down or blocked on your network, `pnpm dev`
  now shows a drawn stand-in for each photo and says so in the browser console. The URLs in
  `cms/mock-data.ts`, your own images and exported themes are unchanged. Existing projects get this
  with `pnpm update @forgewp/compiler`.
- **`useWpQuery` shows the site's own posts on WordPress** (`@forgewp/react`, `@forgewp/compiler`). In
  an exported theme it kept listing the sample posts from `cms/mock-data.ts`. It now loads posts from the
  site, including search, categories, pagination and `queryId` queries, with any permalink setting. The
  local preview still uses the sample posts. Export the theme again to get this.
- **`<WpQueryLoop>` in an interactive component shows the site's own posts** (`@forgewp/react`,
  `@forgewp/compiler`). The page loaded with the right posts, then replaced them with the sample posts
  when the component started. It now keeps them. When a prop such as `categoryName` changes in the
  browser, the loop loads the new posts; use `useWpQuery` with a `queryId` to change a custom field or
  taxonomy filter there. `pnpm dev` warns in the browser console when a loop does that.
- **`make:post-type` in a Next.js project** adds two sample images to `public/images/` instead of
  linking to picsum.photos.
- **No random photo for posts without a featured image.** On a WordPress site, `useWpQuery` posts have an
  empty `featuredImage`, `useWpFeaturedImage` returns an empty string and `<WpImage>` prints nothing, the
  same as in the exported PHP.

## 2026-12-23: compiler 0.6.15, create-forgewp 0.6.14 patch

| Package | Version |
| --- | --- |
| `@forgewp/compiler` | 0.6.14 → **0.6.15** |
| `create-forgewp` | 0.6.13 → **0.6.14** |

Existing projects: update with `pnpm update @forgewp/compiler`, then export again.

### Fixes

- **Links in blocks keep their settings.** Inside a block, `<WpLink>` exported only `href` and
  `className`; `target`, `rel`, `style`, `id` and `aria-*` were lost. The `<Link>` alias exported its
  text without a link. Both now export like a plain `<a>`.
- **An explicit `<Hydrate>` works on its own.** `<Hydrate trigger="click"><Menu /></Hydrate>` around a
  component ForgeWP also detects as interactive got a second, automatic boundary inside it. On the home
  page the export failed with "missing compiled chunk for island(s): hydrate"; in page templates the
  component did not become interactive. The boundary you write is now the only one, with your `trigger`,
  `media` and other props.
- **Importing `Hydrate` after another name** (`import { WpLink, Hydrate }`) no longer adds a second
  import of it.
- **Blocks can write `edit` and `save` as methods.** `edit({ attributes }) { … }` exported part of its
  source code into the page. It now exports the same as `edit: ({ attributes }) => …`.

### Changed

- The starter's "Go back home" link and the card from `forgewp make:loop` use `<WpLink>`, so they
  change pages without a reload in the local preview.

### Removed

- **Leftover `WpLoop` code** (`@forgewp/compiler`). `WpLoop` was only left in the old
  `src/.forgewp/wordpress.tsx` template, which new projects don't get. `<WpQueryLoop>` is the one loop
  component: with no props it shows blog posts, and in archive templates it uses the page's own query.
  If an old project imports `WpLoop` from that file, replace it with `<WpQueryLoop>` before running
  `forgewp sync:hooks`.

## 2026-12-23: compiler 0.6.14, react 0.6.8, create-forgewp 0.6.13 patch

| Package | Version |
| --- | --- |
| `@forgewp/compiler` | 0.6.13 → **0.6.14** |
| `@forgewp/react` | 0.6.7 → **0.6.8** |
| `create-forgewp` | 0.6.12 → **0.6.13** |

JavaScript projects (`create-forgewp --js`) work again, from local preview to export. TypeScript
projects need no changes; update with `pnpm update @forgewp/compiler @forgewp/react`.

### Fixes

- **React/Vite projects created with `--js` can be exported.** `forgewp export` only looked for
  `src/app/page.tsx` and stopped with "Cannot find module". Pages, templates, layouts, headers,
  interactive components, editable schemas and the files in `cms/` now work the same in `.jsx`/`.js`
  as in `.tsx`/`.ts`.
- **Interactive components hydrate in JavaScript projects.** Finding them needs the `typescript`
  package, which a JavaScript project doesn't install, so the compiler now brings its own.
- **Next.js projects created with `--js` start and export.** `next.config.mjs` stopped with "Stripping
  types is currently unsupported for files under node_modules", so `@forgewp/react/next` is now
  published as JavaScript with separate types.
- **Dev preview in JavaScript projects** uses the colors and fonts from `wp.config.js`, and the
  sample products, users and roles from `cms/*.js`.
- **`create-forgewp --js` converts the starters correctly.** The conversion broke the Auth sign-up and
  login forms, removed `'use client'` from the Next.js components, reversed the D key theme switch and
  stopped `routes.jsx` from finding the files in `layouts/`. In a project you already created, compare
  those files with a new `--js` project.

## 2026-12-23: compiler 0.6.13 patch

| Package | Version |
| --- | --- |
| `@forgewp/compiler` | 0.6.12 → **0.6.13** |

New projects already accept this version (`^0.6.12`). Existing projects get it with
`pnpm update @forgewp/compiler`; no project files need to change.

### Added

- **`make:post-type` also creates the single page.** `forgewp make:post-type portfolio` now writes
  the page for one portfolio post and its local preview: `src/app/cpts/single-portfolio.tsx` plus
  a route in `routes.tsx` for React/Vite, `src/app/portfolio/[slug]/page.tsx` for Next.js. Pass
  `--no-single` to add only the post type.
- **`make:single <post-type>`** creates that page for a post type you already have. It never
  overwrites an existing page, and suggests the closest name for a typo.
- **`src/app/cpts/` for React/Vite projects.** `single-<type>.tsx` and `archive-<type>.tsx`
  now have their own folder. Files directly in `src/app` still export; `doctor` and `export` point
  them out, and `forgewp move:cpts` moves them and updates every import. When a template is in
  both places, the one in `cpts/` is used and you get a warning. `single.tsx`, `archive.tsx`,
  `404.tsx` and `taxonomy-<name>.tsx` stay in `src/app`. Next.js keeps its route folders.
- **`doctor` and `export` warn about templates with no post type**, for example
  `single-projects.tsx` when the post type is `project`. It is a warning, not an error, because a
  WordPress plugin can register the type.

### Changed

- **`sync:routes` creates the same single page** as `make:single`: one `cpts/single-<type>.tsx` file, with
  sample data from the preview route. It used to add a second file, `pages/Single<Type>Page.tsx`,
  which also exported an unused page template. Existing two-file pages keep working, and `--force`
  leaves them alone.

### Fixes

- **`make:post-type` with a dash in the name** (`case-study`) wrote an unquoted key that broke
  `cms/mock-data.ts`.
- **`make:post-type` no longer says a type exists** when the name only matches a field in the mock
  data, such as `title`. Names over WordPress's 20-character limit are refused up front.

## 2026-12-23: compiler 0.6.12, react 0.6.7 patch

| Package | Version |
| --- | --- |
| `@forgewp/compiler` | 0.6.11 → **0.6.12** |
| `@forgewp/react` | 0.6.6 → **0.6.7** |
| `create-forgewp` | 0.6.11 → **0.6.12** |

New projects install `@forgewp/compiler` `^0.6.12` and `@forgewp/react` `^0.6.7`. Existing
projects get both fixes with `pnpm update @forgewp/compiler @forgewp/react` and a fresh
`pnpm export`; no project files need to change.

### Fixes

- **Post excerpts keep their styling** (`@forgewp/compiler`). `useWpExcerpt()` exported as
  `the_excerpt()`, which prints its own `<p>`. Inside the usual
  `<p className="…">{excerpt}</p>` the browser closed the styled paragraph early, so the
  excerpt lost its size and colour in WordPress. It now exports as escaped plain text, the same
  as the dev preview.
- **Readable post dates in the dev preview** (`@forgewp/react`). `useWpDate()` and
  `useWpModifiedDate()` showed the raw mock date (`2026-05-10T09:00:00Z`). ISO dates now show as
  "May 10, 2026", WordPress's default format. Dates written any other way are left alone, and
  exported themes still use the format from **Settings → General**.

## 2026-12-21: compiler 0.6.11, react 0.6.6 patch

| Package | Version |
| --- | --- |
| `@forgewp/compiler` | 0.6.10 → **0.6.11** |
| `@forgewp/react` | 0.6.5 → **0.6.6** |
| `create-forgewp` | 0.6.10 → **0.6.11** |

New projects install `@forgewp/compiler` `^0.6.11` and `@forgewp/react` `^0.6.6`. Existing
projects get every fix below with `pnpm update @forgewp/compiler @forgewp/react` and a fresh
`pnpm export`; no project files need to change.

### Fixes

- **Archive pages list the right posts** (`@forgewp/compiler`, `@forgewp/react`). In Vite
  projects every `<WpQueryLoop>` exported as its own new `WP_Query`, so `/category/engineering/`
  listed every post and `/page/2/` repeated page 1. The first `<WpQueryLoop>` without filter
  props in `archive.tsx`, `archive-<type>.tsx` or `taxonomy*.tsx` now loops over the query
  WordPress already ran for that URL (category, tag, author, date or post type archive), and
  WordPress paginates it. On these loops the number of posts per page comes from
  **Settings → Reading → Blog pages show at most**. Loops with filters, and any later loop on
  the same template, keep their own query. `useMainQuery={true|false}` now works in Vite to force
  either behaviour.
- **Post type and taxonomy archives no longer repeat the page** (`@forgewp/compiler`).
  `archive-<type>.php` and `taxonomy*.php` included the whole page once per post.
- **Post cards no longer hydrate the whole template** (`@forgewp/compiler`). `useWpPermalink`,
  `useWpDate`, `useWpField`, `useWpTaxonomyList` and `useWpPagePath` export as PHP, but the
  compiler treated them as browser-only, so any template with a post card that links to its
  post (the usual archive) shipped JavaScript and was re-rendered in the browser.
- **The theme's own text domain in translations** (`@forgewp/compiler`). Block `render.php`
  files and `useWpCustomField` fallbacks wrapped strings in `__()` with the text domain
  `hotelchecker24`, left over from another project, so their translations never loaded. They
  now use `textDomain` from `wp.config.ts`.

### Added

- **`useWpArchiveTitle()`** (`@forgewp/react`) shows the heading of the archive being viewed,
  such as "Category: Engineering". It exports as `the_archive_title()`. `useWpTitle()` outside a
  loop on an archive page prints the first post's title instead.
- **`pnpm forgewp doctor` warns about static `useWpQuery` lists** (`@forgewp/compiler`). When
  `useWpQuery` is the only thing in a component that needs the browser, doctor suggests
  `<WpQueryLoop>`, which exports as a PHP loop with no JavaScript.

## 2026-12-21: compiler 0.6.10 patch

| Package | Version |
| --- | --- |
| `@forgewp/compiler` | 0.6.9 → **0.6.10** |
| `create-forgewp` | 0.6.9 → **0.6.10** |

New projects install `@forgewp/compiler` `^0.6.10`. Existing projects created with 0.6.9
get the compiler fixes with `pnpm update @forgewp/compiler`; the palette slug change below
needs two small edits in the project (the export warning says which).

### Fixes

- **`pnpm dev` uses your `wp.config.ts` colours and fonts** (`@forgewp/compiler`). The
  dev server never set the `--wp--preset--*` variables that WordPress prints from
  `theme.json`, because the starter layout renders `<PresetsStyle />` without props. Every
  Tailwind token that points at a preset (`bg-brand`, `font-sans`, `text-foreground` …) showed
  its `globals.css` fallback in dev and a different value in the exported theme (for example
  an orange `text-brand` in dev and the palette's `#ff000c` in WordPress). The dev runtime now
  writes the palette, font sizes, font families and layout sizes from `wp.config.ts` as
  `--wp--preset--*` variables, loads the configured Google Fonts, and reloads the page when
  `wp.config.ts` changes. Existing projects get the fix by updating `@forgewp/compiler`; no
  project files change. Export output is unchanged.
- **Block editor colours work with the starter palette** (`create-forgewp`, `@forgewp/compiler`).
  The starter palette named its text colour `text`. WordPress prints
  `.has-text-color { color: var(--wp--preset--color--text) !important }` for it, and also puts
  `has-text-color` on every block with a custom text colour, so any text colour an editor picked
  showed as the palette's text colour. New projects use the slug `foreground`
  (`--wp--preset--color--foreground` in `globals.css`). `forgewp export` now warns when the palette
  uses `text`, `link` or `border`, and `theme.json`'s default text colour also accepts `foreground`.
  To fix an existing project, change `slug: 'text'` to `slug: 'foreground'` in `wp.config.ts` and
  `--wp--preset--color--text` to `--wp--preset--color--foreground` in `src/app/globals.css`.
- **`forgewp export` install hint matches WordPress** (`@forgewp/compiler`). The last line now reads
  "Appearance → Themes → Add Theme → Upload Theme". WordPress renamed the button from
  "Add New Theme" to "Add Theme" in 6.8; the old hint said "Add New".

## 2026-12-15: create-forgewp 0.6.9 patch

| Package | Version |
| --- | --- |
| `create-forgewp` | 0.6.8 → **0.6.9** |

New projects now install `@forgewp/compiler` `^0.6.9`, `@forgewp/react` `^0.6.5` and
`@forgewp/plugin-seo` `^0.4.5`, the versions already on npm. No other package changes.

### Features

- **Named starters and add-ons in `create-forgewp`.** `--help`, the prompts and the
  README now name the **Blank** starter and say what it contains for each adapter, and
  describe the **WooCommerce** and **Auth** add-ons for React. New flags: `--starter blank`,
  `--woocommerce` / `--no-woocommerce` and `--auth`, so add-ons can be picked with `--yes`.
  The "Created" line names the starter and add-ons.

### Fixes

- **New projects install on pnpm 11 and 12** (`create-forgewp`). pnpm 11+ blocks dependency
  install scripts unless they are approved, so `pnpm dlx create-forgewp` stopped with
  `ERR_PNPM_IGNORED_BUILDS` for esbuild (used by Vite and the compiler) and left the project
  without dependencies. When pnpm is the package manager, the scaffold now writes a
  `pnpm-workspace.yaml` that approves esbuild under `allowBuilds` (pnpm 11+) and
  `onlyBuiltDependencies` (pnpm 10). It writes nothing on pnpm 9, which runs install scripts
  anyway, or when the project is created inside an existing pnpm workspace.
- **The Auth add-on scaffolds again** (`create-forgewp`). Choosing Auth stopped with
  `ENOENT … login-form.tsx`, because the scaffold looked for component files that the auth
  templates no longer have. It now copies the auth form components, their UI primitives
  and all six pages, registers `/login`, `/signup`, `/verify-email`, `/forgot-password`,
  `/reset-password` and `/account`, adds `@radix-ui/react-label` and
  `@radix-ui/react-separator`, and writes real line breaks in the auth email bodies.
- **The WooCommerce add-on adds `@forgewp/woocommerce`** (`create-forgewp`). Its
  `cms/products.ts` imported the package without listing it in `package.json`.

### CI

- New **Scaffold and export** workflow: on every push to `main` and every pull request it
  scaffolds fresh projects with `create-forgewp` (React with WooCommerce on Node 22.18 and
  24, React with Auth, and Next.js), installs them, runs `forgewp export --validate` and
  checks the theme ZIP.

## 2026-12-11: 0.6.9 patch

| Package | Version |
| --- | --- |
| `@forgewp/compiler` | 0.6.8 → **0.6.9** |
| `@forgewp/react` | 0.6.4 → **0.6.5** |

New projects already install `@forgewp/compiler` `^0.6.8` and `@forgewp/react` `^0.6.4`,
so they get this patch without a new `create-forgewp`. In an existing Vite project, update
both packages together: the hooks in `@forgewp/react` emit the values that
`@forgewp/compiler` turns into PHP.

### Fixes

- **Vite themes read options, page links and meta from WordPress** (`@forgewp/react`,
  `@forgewp/compiler`). In a Vite React export, `useWpOption`, `useWpThemeMod`,
  `useWpThemeUri`, `useWpPageLink` (and `useWpPagePath`), `useWpMeta` and
  `useWpTaxonomyList` wrote their build-time value into the HTML, so changes made in
  WordPress didn't show outside hydrated islands. They now become `get_option()`,
  `get_theme_mod()`, `get_template_directory_uri()`, the resolved page's permalink,
  `forgewp_get_meta_value()` and `get_the_term_list()`, as on Next.js. When one of these
  values is passed as a prop to an island, it's now JSON-escaped in the island's props,
  so quotes, backslashes and the line breaks that rich text adds don't break hydration.
  A page link with the fallback `/` and no matching page goes to the localized home URL.
  `<WpMenu>` is unchanged and still writes the `cms/menus.ts` items.

## 2026-12-10: 0.6.8 patch

| Package | Version |
| --- | --- |
| `@forgewp/compiler` | 0.6.7 → **0.6.8** |
| `@forgewp/react` | 0.6.3 → **0.6.4** |
| `@forgewp/ui` | 0.4.7 → **0.4.8** |
| `create-forgewp` | 0.6.7 → **0.6.8** |

New projects install `@forgewp/compiler` `^0.6.8` and `@forgewp/react` `^0.6.4`.
`@forgewp/compiler` 0.6.8 depends on `@forgewp/ui` 0.4.8 (the new `premium-gallery`).

### Fixes

- **Translations work on Next.js themes** (`@forgewp/react`). On Next.js App Router,
  `useWpI18n()` could not be used in a Server Component and client components baked the
  primary language into the export, so a WordPress site never switched language. New
  `getWpI18n()` (also importable as `useWpI18n` in Server Components, through the
  `react-server` export condition) emits the same gettext calls as Vite React during
  `forgewp export`, and translates from `cms/translations.ts` (`translations` option) or
  `await wpClient.getI18n()` (`initialData`) in `next dev`. Client components prerendered by
  the export emit them too. Cloud gap GAP-016.
- **`forgewp add` works in Next.js pages** (`@forgewp/compiler`, `@forgewp/ui`). Interactive
  components (`fade-reveal`, `premium-gallery`, `navbar`) are written with `'use client'` in a
  Next.js project, so a page that imports them builds; new `components.json` files set
  `rsc: true` so shadcn does the same. Vite React projects are unchanged. `premium-gallery`
  no longer imports `framer-motion`, which it never declared: its hover animation is a CSS
  transition. Cloud gap GAP-017.
- **New sites get a working X (Twitter) link** (`create-forgewp`). The starter's
  `social_twitter` option defaulted to `https://twitter`, which isn't an address; it is now
  `https://x.com`. Cloud gap GAP-018.

## 2026-12-09: 0.6.7 patch

| Package | Version |
| --- | --- |
| `@forgewp/compiler` | 0.6.6 → **0.6.7** |
| `create-forgewp` | 0.6.6 → **0.6.7** |

New projects install `@forgewp/compiler` `^0.6.7`. `@forgewp/react` stays at 0.6.3, `@forgewp/ui` at 0.4.7.

### Fixes

- **Next.js islands can use `next/navigation`** (`@forgewp/compiler`). A `'use client'`
  component inside `<Hydrate>` that called `usePathname()`, `useRouter()` or
  `useSearchParams()` bundled Next's client router, which reads `process`, so on WordPress
  the island failed to load (`ReferenceError: process is not defined`) and stayed static.
  Island bundles now map these hooks to `window.location` and `history`, as they already map
  `next/link` to `<a>`. `usePathname()` drops WordPress's trailing slash (`/about/` →
  `/about`) to match the path Next rendered. Cloud gap GAP-015.

## 2026-12-09: 0.6.6 patch

| Package | Version |
| --- | --- |
| `@forgewp/compiler` | 0.6.5 → **0.6.6** |
| `create-forgewp` | 0.6.5 → **0.6.6** |

New projects install `@forgewp/compiler` `^0.6.6`. `@forgewp/react` stays at 0.6.3, `@forgewp/ui` at 0.4.7.

### Fixes

- **A translated image `alt` no longer breaks the page on WordPress** (`@forgewp/compiler`).
  `<WpImage alt={__("…")} />` exported a broken `<img>` tag and a PHP parse error
  (HTTP 500) since 0.6.5 started exporting `useWpI18n().__()` as translation calls.
  The alt is now translated inside the image (`__()` for `wp_get_attachment_image`,
  `esc_html__` in a plain `<img>`). Found by ForgeWP Cloud (GAP-013 follow-up).

## 2026-12-08: 0.6.5 patch

| Package | Version |
| --- | --- |
| `@forgewp/compiler` | 0.6.4 → **0.6.5** |
| `@forgewp/react` | 0.6.2 → **0.6.3** |
| `@forgewp/ui` | 0.4.6 → **0.4.7** |
| `create-forgewp` | 0.6.4 → **0.6.5** |

New projects install `@forgewp/compiler` `^0.6.5` and `@forgewp/react` `^0.6.3`.
`@forgewp/compiler` 0.6.5 depends on `@forgewp/ui` 0.4.7 (the new `fade-reveal`).

### Fixes

- **JSON-LD `schema` objects in `<WpHead schema={{ ... }} />` emit valid JSON**
  (`@forgewp/compiler`). Object literals with unquoted keys, single-quoted
  strings, trailing commas, and dynamic expressions such as `useWpSiteTitle()`
  are now parsed via the Babel AST in `packages/compiler/lib/seo-schema.js` and
  serialized with `JSON.stringify` instead of printing broken JS literals inside
  `<script type="application/ld+json">`. A `<` in a string value is written as
  `\u003c`, so a value can't close the script tag. An expression that can't be
  turned into JSON now fails the export with a message naming it, instead of
  writing invalid JSON-LD. Found by ForgeWP Cloud (GAP-012).
- **The front page's `<WpHead>` is used on the front page** (`@forgewp/compiler`).
  `src/app/page.tsx` `<WpHead>` props merge over the `src/app/layout.tsx`
  defaults into a new `forgewp-static/front-page-head.html`, which WordPress
  serves on the front page, so it keeps its own title, description,
  canonical/OG tags and structured data. `head.html`, the head for every view
  without its own (posts, 404, search, archives), keeps the layout's defaults
  only. Found by ForgeWP Cloud (GAP-011).
- **`fade-reveal` has no undeclared runtime dependency** (`@forgewp/ui`).
  Rewrote `packages/ui/components/fade-reveal/forgewp.tsx` with standard React
  hooks, CSS transitions, `IntersectionObserver`, and `useReducedMotion` from
  `@forgewp/react` so `add-component` works without `framer-motion`.
  Found by ForgeWP Cloud (GAP-010).
- **Local preview `/wp-json/*` requests return REST JSON instead of `index.html`**
  (`@forgewp/compiler`). The Vite dev server now intercepts `/wp-json` routes:
  it proxies to `FORGEWP_WP_URL` (forwarding `X-WP-Nonce` and auth headers) when
  set, or returns REST-shaped JSON `401` (`rest_not_logged_in`) for
  `/wp-json/wp/v2/users/me` and `404` (`rest_no_route`) for other routes.
  Found by ForgeWP Cloud (GAP-009).
- **Auto-split components and interactive pages hydrate reliably on WordPress**
  (`@forgewp/compiler`). Fixed Rollup entry discovery and Smart Page/Component
  Hydration so auto-split files under `src/components/` and interactive pages
  under `src/app/pages/` keep their original island chunk entries, and export
  now fails loudly if any emitted `data-forgewp-hydrate` /
  `data-forgewp-auto-island` marker has no matching chunk in the Vite manifest.
  Found by ForgeWP Cloud (GAP-014).
- **`useWpI18n().__()` exports PHP `gettext` calls instead of baked English text**
  (`@forgewp/react`, `@forgewp/compiler`). During compile-time static rendering,
  `useWpI18n().__()` now returns `__FORGEWP_I18N_<text>__` tokens that compile
  to `<?php echo esc_html__('...', '<textDomain>'); ?>` wired to WordPress
  `gettext` and `translations.json` (plus `&#x27;` apostrophe decoding).
  Found by ForgeWP Cloud (GAP-013).

## 2026-12-05: 0.6.4 patch

| Package | Version |
| --- | --- |
| `@forgewp/compiler` | 0.6.3 → **0.6.4** |
| `create-forgewp` | 0.6.3 → **0.6.4** |

New projects install `@forgewp/compiler` `^0.6.4`. `@forgewp/react` stays at 0.6.2.

### Fixes

- **A page made with `make:page` shows its content in the local preview**
  (`@forgewp/compiler`, `create-forgewp`). `make:page` wrote only a named export,
  and the routes file's `withLayout()` rendered the module's default export, so a
  page imported as the routes file documents (`import * as AboutPage`) showed only
  the layout. Every check passed, because the layout alone renders without errors.
  `make:page` now also writes `export default`, and `withLayout()` falls back to
  a module's only exported component, so pages scaffolded before this fix render
  too. Existing projects get the fallback the next time the compiler regenerates
  `src/app/routes.tsx`, or by copying `pageComponent()` from the new template.
  Found by ForgeWP Cloud (GAP-008).

## 2026-12-03: 0.6.3 patch

| Package | Version |
| --- | --- |
| `@forgewp/compiler` | 0.6.2 → **0.6.3** |
| `create-forgewp` | 0.6.2 → **0.6.3** |

New projects install `@forgewp/compiler` `^0.6.3`. `@forgewp/react` stays at 0.6.2.

### Fixes

- **A page's own `<header>` and `<footer>` stay on WordPress** (`@forgewp/compiler`).
  The export removed the layout's shared header and footer from each page by tag
  name, so it also removed ones that belong to the page: a footer on a page whose
  layout has none, or a hero `<header>` under a layout with a site header. The
  local preview was fine, so the loss only showed after installing the theme.
  Found by ForgeWP Cloud (GAP-005).
- **`make:section` works with any name and for several sections on one page**
  (`@forgewp/compiler`). Two-word names such as `TranslatorHero` generated field
  names with a hyphen, which did not compile; they now use underscores. A new
  section is added to the page's existing `cms/editables/<page>.ts`, so it passes
  `tsc` with no hand edits. A page schema that is not composed from sections is left
  unchanged, and the command says what to add. Found by ForgeWP Cloud (GAP-006, GAP-007).

## 2026-12-03: 0.6.2 patch

| Package | Version |
| --- | --- |
| `@forgewp/compiler` | 0.6.1 → **0.6.2** |
| `@forgewp/react` | 0.6.1 → **0.6.2** |
| `create-forgewp` | 0.6.1 → **0.6.2** |

New projects install `@forgewp/react` and `@forgewp/compiler` `^0.6.2`.
Fixes found by ForgeWP Cloud, which runs every scaffolder on a fresh project
and expects `tsc`, `forgewp doctor` and `forgewp export` to pass untouched.

### Fixes

- **`make:section` output passes `tsc`** (`@forgewp/react`). `buildPageEditable()`,
  `pickEditable()` and `mergeEditable()` now keep each field's type, so
  `getEditableDefaults()` and `useWpMeta()` give `string` for a text field
  instead of the union of every field type. As a side effect, a `pickEditable()`
  map that names a key the page schema does not have is now a type error
  (it used to be silently empty at runtime).
- **Next.js `make:shell` output passes `tsc`** (`@forgewp/react`). `defineBlock()`'s
  `save` component receives `children` (a shell's inner blocks) in its props type.
- **`make:island` no longer breaks `forgewp export`** on Vite React
  (`@forgewp/compiler`). The island scanner ignored nothing: the `<Hydrate>`
  example in the new island's doc comment was read as an island named
  `hydrate`, and export failed with "missing compiled chunk". Comments are now
  skipped, including commented-out JSX.
- **`forgewp add` for ForgeWP components works offline** (`@forgewp/compiler`).
  `404`, `fade-reveal`, `hero-section`, `navbar`, `premium-gallery` and
  `pricing-table` install from `@forgewp/ui` without running shadcn. Other
  components run a pinned shadcn CLI (4.23.1) instead of `shadcn@latest`, and a
  failed install says which hosts it needs.
- **`hospitality` example:** the front page schema was missing the
  `mediaPartners → media_partners` rename, so the page registered the field as
  `partners_mediaPartners` while the component read `partners_media_partners`.
  Found by the stricter `pickEditable()` types.

## 2026-11-25: release from GitHub

| Package | Version |
| --- | --- |
| `@forgewp/compiler` | 0.6.0 → **0.6.1** |
| `@forgewp/react` | 0.6.0 → **0.6.1** |
| `create-forgewp` | 0.6.0 → **0.6.1** |
| `@forgewp/woocommerce` | 0.2.0 → **0.2.1** |
| `@forgewp/auth` | 0.1.3 → **0.1.4** |
| `@forgewp/ui` | 0.4.5 → **0.4.6** |
| `@forgewp/plugin-seo` | 0.4.4 → **0.4.5** |

No code changes. The first release published by GitHub Actions with npm
trusted publishing: every package now links to its source in the ForgeWP
repository and carries a provenance statement showing it was built there.

## 2026-11-25: pre-beta

| Package | Version |
| --- | --- |
| `@forgewp/compiler` | 0.5.0 → **0.6.0** |
| `@forgewp/react` | 0.5.0 → **0.6.0** |
| `create-forgewp` | 0.5.0 → **0.6.0** |
| `@forgewp/woocommerce` | 0.1.1 → **0.2.0** |
| `@forgewp/auth` | 0.1.2 → 0.1.3 |
| `@forgewp/ui` | 0.4.4 → 0.4.5 |
| `@forgewp/plugin-seo` | 0.4.3 → 0.4.4 |

### Breaking changes

- **WooCommerce routes.** The old cart, checkout and wishlist routes
  (`/cart/add`, `/cart/sync`, `/checkout/process`, `/wishlist/toggle`, …) are
  removed. `@forgewp/woocommerce` 0.2 uses the new routes (`/cart/items`,
  `/checkout`, …). Prices are whole numbers in the currency's smallest unit
  (`2950` = $29.50); show them with `formatMoney()`.
- **Security token for changes.** On the WordPress site itself, a logged-in
  visitor's changes (cart, wishlist, account, checkout) need the page's
  `X-WP-Nonce`. ForgeWP's hooks send it; add it to your own `fetch()` calls.
- **Decoupled builds fail loudly.** A Next.js build or request that cannot
  reach WordPress now retries once and then stops with an error, instead of
  silently showing sample data.
- **Companion Plugin.** Every export also creates `<slug>-companion`: the
  backend (content types, REST API, forms, sign-in, settings). The theme keeps
  a built-in copy, so one theme ZIP still works on its own.

### New

- **Your own plugin code** in `src/server/plugin/`: folders, namespaced
  classes, Composer libraries (installed at export), CSS and templates,
  setup hooks (`forgewp_companion_ready`, `_activated`, `_upgraded`,
  `_deactivated`, `_uninstall`), and a **Settings → Companion** page with a
  "delete data on uninstall" checkbox (off by default).
- **`transformBackendPhp`** hook for compiler plugins.
- **SEO and editable fields in decoupled mode** (`/seo`, `/editables`), with
  Yoast, Rank Math, Polylang and WPML.
- **Smaller exports**, with no quality loss: WebP `src`, originals left out once
  replaced, a 2560px size cap, lossless PNG → WebP, merged duplicate fonts. A
  warning lists large unused files; `assets.exclude` leaves files out.
- **Quieter export output**: steps, a summary and grouped warnings;
  `--verbose` lists everything.
- `@forgewp/woocommerce`: one shared cart (`useWpCart` / `WpCartProvider`),
  cart tokens for shops on another domain, gateway-safe checkout,
  `WpCheckoutSubmitButton`, and components usable in Next.js server pages.

### Fixed

- Activating the Companion Plugin next to the active ForgeWP theme now runs
  its activation step.
- `export --validate` no longer fails for interactive islands with a hyphen
  in their name.
- Composer works on Windows (`composer.bat`).
- `@forgewp/plugin-seo` accepts compiler 0.5 and later (npm refused to
  install it next to compiler 0.6).
