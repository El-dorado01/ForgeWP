#!/usr/bin/env node

import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { createUi } from '../lib/terminal-ui.js';

import readline from "node:readline/promises";
import { stdin as input, stdout as output } from "node:process";
import { editableSlug, editableTargets, resolveEditableTarget } from "../lib/editable-targets.js";
import { loadConfig } from "../lib/load-config.js";
import { getProjectExtensions } from "../lib/project-language.js";

const ui = createUi();
const { c } = ui;

const args = process.argv.slice(2);
let rawName = args.find(a => !a.startsWith("-"));

// Support --name AboutPage or --name=AboutPage
const nameIndex = args.indexOf("--name");
if (nameIndex !== -1 && args[nameIndex + 1]) {
  rawName = args[nameIndex + 1];
} else {
  const nameEqual = args.find(a => a.startsWith("--name="));
  if (nameEqual) {
    rawName = nameEqual.split("=")[1];
  }
}

const projectRoot = process.cwd();

if (!existsSync(path.join(projectRoot, "src"))) {
  console.error(ui.errorBlock("No src/ folder here.", "Run this from your theme project root."));
  process.exit(1);
}

let config = {};
try {
  config = (await loadConfig(projectRoot)) || {};
} catch {
  // Without a readable config, names are still matched against the pages.
}

if (!rawName) {
  const pages = editableTargets(projectRoot, config).filter(({ file }) => file).map(({ name }) => name);
  // Only ask when someone is at the keyboard; otherwise show the missing-name error.
  if (process.stdin.isTTY) {
    console.log(ui.detail(`Your pages: ${pages.join(", ")}`));
    const rl = readline.createInterface({ input, output });
    try {
      const answer = await rl.question(`  ${c.orange(ui.symbols.active)} Which page is it for? ${c.dim("(FrontPage is your homepage)")}: `);
      rawName = answer.trim();
    } catch (err) {}
    rl.close();
  }
  if (!rawName) {
    console.error(ui.errorBlock("Missing page name.", `Example: ${ui.command("pnpm forgewp make:editable FrontPage")}`, `Your pages: ${pages.join(", ")}`));
    process.exit(1);
  }
}

if (!editableSlug(rawName)) {
  console.error(ui.errorBlock("Invalid page name.", "Use letters, numbers, dashes and underscores."));
  process.exit(1);
}

// The file's name decides which page gets the fields, so use the page's own name
// (HomePage -> front-page, AboutPage -> about for About.tsx).
const { slug, requested, target, suggestion } = resolveEditableTarget(projectRoot, rawName, config);
const renamed = slug !== requested;

const readableTitle = slug
  .split("-")
  .map(w => w.charAt(0).toUpperCase() + w.slice(1))
  .join(" ");

// Parse --fields=name:type,name2:type2 (type defaults to "text" when omitted)
const VALID_TYPES = ["text", "richText", "image", "boolean", "repeater", "color", "url", "select", "number", "icon"];
let fieldsList = [];
const fieldsArg = args.find(a => /^-+fields=/.test(a));
if (fieldsArg) {
  const raw = fieldsArg.split("=")[1] || "";
  fieldsList = raw.split(",").map(f => f.trim()).filter(Boolean).map(f => {
    const [fieldName, fieldType] = f.split(":").map(s => s.trim());
    const type = VALID_TYPES.includes(fieldType) ? fieldType : "text";
    return { name: fieldName, type };
  });
} else {
  const fieldsIndex = args.findIndex(a => a === "--fields");
  if (fieldsIndex !== -1 && args[fieldsIndex + 1]) {
    fieldsList = args[fieldsIndex + 1].split(",").map(f => f.trim()).filter(Boolean).map(f => {
      const [fieldName, fieldType] = f.split(":").map(s => s.trim());
      const type = VALID_TYPES.includes(fieldType) ? fieldType : "text";
      return { name: fieldName, type };
    });
  }
}

if (fieldsList.length === 0) {
  fieldsList = [
    { name: "hero_title", type: "text" },
    { name: "hero_subtitle", type: "text" },
  ];
}

const { scriptExt } = getProjectExtensions(projectRoot);
const editablesDir = path.join(projectRoot, "cms", "editables");
if (!existsSync(editablesDir)) {
  mkdirSync(editablesDir, { recursive: true });
}

const targetFile = path.join(editablesDir, `${slug}${scriptExt}`);
if (existsSync(targetFile)) {
  console.error(ui.errorBlock(`Already exists: cms/editables/${slug}${scriptExt}`, target ? `It holds the fields for ${target.file || target.name}. Add your new fields to that file.` : "Choose a different name, or edit the existing schema."));
  process.exit(1);
}

const toLabel = (name) =>
  name
    .replace(/[_-]+/g, " ")
    .split(" ")
    .map(w => w.charAt(0).toUpperCase() + w.slice(1))
    .join(" ");

const usedTypes = Array.from(new Set(fieldsList.map(f => f.type))).sort();
const importList = ["defineEditable", "getEditableDefaults", ...usedTypes].join(",\n  ");

const fieldsPhp = fieldsList
  .map(({ name, type }) => {
    const label = toLabel(name);
    if (type === "image") {
      return `  ${name}: image({
    label: '${label}',
    default: '',
  }),`;
    }
    if (type === "boolean") {
      return `  ${name}: boolean({
    label: '${label}',
    default: false,
  }),`;
    }
    return `  ${name}: ${type}({
    label: '${label}',
    default: 'Edit me',
  }),`;
  })
  .join("\n");

const schemaTemplate = `/**
 * ${readableTitle} — single editable contract.
 *
 * Source of truth for:
 *  - ACF field group (${target?.file || target?.name || `page-${slug}.php`})
 *  - useWpMeta defaults on this template's section components
 *
 * Read a field with useWpMeta('key', defaults.key), or share a subset with
 * a Gutenberg block via pickEditable(editable, { localName: 'key' }).
 *
 * Available field helpers: text, richText, image, boolean, repeater,
 * color, url, select, number, icon — import the ones you use above.
 */
import {
  ${importList},
} from '@forgewp/react';

export const editable = defineEditable({
${fieldsPhp}
});

export const defaults = getEditableDefaults(editable);
`;

writeFileSync(targetFile, schemaTemplate, "utf8");

console.log(`\n${ui.created("editable schema", slug, `cms/editables/${slug}${scriptExt}`)}`);
if (target) {
  const label = target.file || `every ${target.slug.replace(/^single-/, "")}`;
  if (target.slug === "front-page" && renamed) {
    console.log(ui.detail(`WordPress calls the homepage "front page", so "${rawName}" became ${slug}.`));
  } else if (renamed) {
    console.log(ui.detail(`"${rawName}" became ${slug}, to match your page's name.`));
  }
  console.log(ui.detail(`These fields belong to ${label}.`));
} else {
  const pageName = requested.split("-").map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join("");
  console.log(ui.warn(`You have no page called ${pageName} yet, so WordPress has nowhere to show these fields.`));
  if (suggestion) console.log(ui.detail(`Did you mean ${suggestion.name}?`));
  console.log(ui.detail(`For a new page:      ${ui.command(`pnpm forgewp make:page ${pageName}`)}`));
  if (/landing|welcome|start|main|root/.test(requested)) {
    console.log(ui.detail(`For your homepage:   delete this file and run ${ui.command("pnpm forgewp make:editable FrontPage")}`));
  }
}

const importFrom = path.dirname(target?.file || "src/app/pages/page.tsx");
const importPath = path.relative(importFrom, `cms/editables/${slug}`).replaceAll("\\", "/");
console.log(ui.detail(target?.file ? `Use it in ${target.file}:` : "Use it in a page:"));
console.log(`      ${ui.command(`import { defaults } from '${importPath}';`)}`);
console.log(`      ${ui.command(`const ${fieldsList[0].name} = useWpMeta('${fieldsList[0].name}', defaults.${fieldsList[0].name});`)}\n`);
