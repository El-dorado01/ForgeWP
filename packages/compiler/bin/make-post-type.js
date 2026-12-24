#!/usr/bin/env node

import { existsSync, mkdirSync, writeFileSync, readFileSync } from "node:fs";
import path from "node:path";
import { createUi } from '../lib/terminal-ui.js';

import readline from "node:readline/promises";
import { stdin as input, stdout as output } from "node:process";
import { getProjectExtensions } from "../lib/project-language.js";
import { loadMockData } from "../lib/functions/seed-mock-data.js";
import { loadConfig } from "../lib/load-config.js";
import { makeSingle } from "../lib/make-single.js";
import { writeSampleImage } from "../lib/sample-images.js";

const ui = createUi();
const { c } = ui;

const args = process.argv.slice(2);
let rawName = args.find(a => !a.startsWith("-"));

// Support --name portfolio or --name=portfolio
const nameIndex = args.indexOf("--name");
if (nameIndex !== -1 && args[nameIndex + 1]) {
  rawName = args[nameIndex + 1];
} else {
  const nameEqual = args.find(a => a.startsWith("--name="));
  if (nameEqual) {
    rawName = nameEqual.split("=")[1];
  }
}

// Only ask when someone is at the keyboard; otherwise fall through to the missing-name error.
if (!rawName && process.stdin.isTTY) {
  const rl = readline.createInterface({ input, output });
  try {
    const answer = await rl.question(`  ${c.orange(ui.symbols.active)} Post type name: `);
    rawName = answer.trim();
  } catch (err) {}
  rl.close();
}

if (!rawName) {
  console.error(ui.errorBlock("Missing post type name.", `Example: ${ui.command("pnpm forgewp make:post-type portfolio")}`));
  process.exit(1);
}

// WordPress slugs should be lowercase alphanumeric with dashes or underscores
const cleanName = rawName.toLowerCase().replace(/[^a-z0-9_-]/g, "");
if (!cleanName) {
  console.error(ui.errorBlock("Invalid post type name.", "Use lowercase letters, numbers, dashes and underscores."));
  process.exit(1);
}

if (cleanName.length > 20) {
  console.error(ui.errorBlock(`"${cleanName}" is too long for a post type name.`, "WordPress allows up to 20 characters."));
  process.exit(1);
}

const projectRoot = process.cwd();
const skipSingle = args.includes("--no-single");
const { scriptExt } = getProjectExtensions(projectRoot);
const wpDir = path.join(projectRoot, "cms");
const existingScriptMock = ["mock-data.ts", "mock-data.js", "mock-data.mjs"].find((name) =>
  existsSync(path.join(wpDir, name)),
);
const mockDataScriptName = existingScriptMock || `mock-data${scriptExt}`;
const mockDataTsPath = path.join(wpDir, mockDataScriptName);
const mockDataJsonPath = path.join(wpDir, "mock-data.json");
const isTs = Boolean(existingScriptMock) || !existsSync(mockDataJsonPath);
const activeFile = isTs ? `cms/${mockDataScriptName}` : "cms/mock-data.json";

// Ensure cms directory exists
if (!existsSync(wpDir)) {
  mkdirSync(wpDir, { recursive: true });
}

// Parse custom fields if provided via --customFields, -customFields, --custom-fields, etc.
let customFieldsList = [];
const fieldsArg = args.find(a => /^-+custom[Ff]ields=/.test(a) || /^-+custom-fields=/.test(a));
if (fieldsArg) {
  const rawFields = fieldsArg.split("=")[1];
  if (rawFields) {
    customFieldsList = rawFields.split(",").map(f => f.trim()).filter(Boolean);
  }
} else {
  const fieldsIndex = args.findIndex(a => /^-+custom[Ff]ields$/.test(a) || /^-+custom-fields$/.test(a));
  if (fieldsIndex !== -1 && args[fieldsIndex + 1]) {
    customFieldsList = args[fieldsIndex + 1].split(",").map(f => f.trim()).filter(Boolean);
  }
}

// Generate seeded customFields object
const seededCustomFields1 = {};
const seededCustomFields2 = {};

if (customFieldsList.length > 0) {
  for (const field of customFieldsList) {
    seededCustomFields1[field] = `[Seeded ${field} 1]`;
    seededCustomFields2[field] = `[Seeded ${field} 2]`;
  }
} else {
  seededCustomFields1["client_name"] = "Mock Enterprise";
  seededCustomFields1["project_budget"] = "$30,000";

  seededCustomFields2["client_name"] = "Mock Organization";
  seededCustomFields2["project_budget"] = "$55,000";
}

const cleanTitle = cleanName.charAt(0).toUpperCase() + cleanName.slice(1);
const dateStr = new Date().toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" });

// The Vite preview replaces sample photos that do not load. Next.js has no such fallback, so
// its sample posts use images in the project.
let isNext = false;
try {
  isNext = (await loadConfig(projectRoot)).frameworkAdapter === "nextjs";
} catch {
  // makeSingle() below reports a broken config.
}
const sampleImage = (number) =>
  isNext ? `/images/sample-${cleanName}-${number}.jpg` : `https://picsum.photos/seed/${cleanName}${number}/1200/630`;

const seedItems = [
  {
    id: 1,
    slug: `sample-${cleanName}-item-1`,
    title: `Sample ${cleanTitle} Item 1`,
    excerpt: `This is a custom ${cleanName} post seeded dynamically via ForgeWP CLI.`,
    content: `<p>Welcome to your new custom <strong>${cleanName}</strong> post template! Edit this in ${activeFile}.</p>`,
    date: dateStr,
    author: "ForgeWP CLI",
    featuredImage: sampleImage(1),
    customFields: seededCustomFields1
  },
  {
    id: 2,
    slug: `sample-${cleanName}-item-2`,
    title: `Sample ${cleanTitle} Item 2`,
    excerpt: `This is another custom ${cleanName} post seeded dynamically via ForgeWP CLI.`,
    content: `<p>This is the second custom post for the ${cleanName} post type.</p>`,
    date: dateStr,
    author: "ForgeWP CLI",
    featuredImage: sampleImage(2),
    customFields: seededCustomFields2
  }
];

// A slug with a dash (case-study) must be quoted to be a valid object key.
const mockDataKey = /^[a-z_][a-z0-9_]*$/.test(cleanName) ? cleanName : JSON.stringify(cleanName);

if (isTs) {
  if (existsSync(mockDataTsPath)) {
    let content = readFileSync(mockDataTsPath, "utf8");
    const existing = loadMockData(projectRoot);
    const alreadyExists = Object.keys(existing).length > 0
      ? Object.hasOwn(existing, cleanName)
      : content.includes(`"${cleanName}":`) || content.includes(`${cleanName}:`);
    if (alreadyExists) {
      console.warn(`\n${ui.warn(`Post type "${cleanName}" already exists`, activeFile)}`);
      console.log(ui.detail("Open the file to view or edit its fields."));
      console.log(`${ui.detail(`To create its single page, run ${ui.command(`pnpm forgewp make:single ${cleanName}`)}`)}\n`);
      process.exit(0);
    }

    const snippet = `  ${mockDataKey}: ${JSON.stringify(seedItems, null, 4).replace(/^/gm, "  ").trim()},\n`;
    if (content.includes("defineWpPosts({")) {
      content = content.replace("defineWpPosts({", "defineWpPosts({\n" + snippet);
    } else if (content.lastIndexOf("};") !== -1) {
      const idx = content.lastIndexOf("};");
      content = content.slice(0, idx) + snippet + content.slice(idx);
    } else {
      content += `\n\n// Added custom post type: ${cleanName}\n${snippet}`;
    }
    writeFileSync(mockDataTsPath, content, "utf8");
  } else {
    const defaultTs = `import { defineWpPosts } from '@forgewp/react';\n\nexport const mockData = defineWpPosts({\n  post: [],\n  ${mockDataKey}: ${JSON.stringify(seedItems, null, 4).replace(/^/gm, "  ").trim()}\n});\n\nexport default mockData;\n`;
    writeFileSync(mockDataTsPath, defaultTs, "utf8");
  }
} else {
  let mockData = {};
  if (existsSync(mockDataJsonPath)) {
    try {
      mockData = JSON.parse(readFileSync(mockDataJsonPath, "utf8"));
    } catch (err) {
      console.error(`\n${ui.warn("cms/mock-data.json could not be parsed", "starting from an empty file")}`);
      mockData = {};
    }
  }

  if (mockData[cleanName]) {
    console.warn(`\n${ui.warn(`Post type "${cleanName}" already exists`, "cms/mock-data.json")}`);
    console.log(ui.detail("Open the file to view or edit its fields."));
    console.log(`${ui.detail(`To create its single page, run ${ui.command(`pnpm forgewp make:single ${cleanName}`)}`)}\n`);
    process.exit(0);
  }

  mockData[cleanName] = seedItems;
  writeFileSync(mockDataJsonPath, JSON.stringify(mockData, null, 2), "utf8");
}

if (isNext) {
  await writeSampleImage(projectRoot, `sample-${cleanName}-1`);
  await writeSampleImage(projectRoot, `sample-${cleanName}-2`);
}

const suggestedField = customFieldsList.length > 0 ? customFieldsList[0] : "client_name";

console.log(`\n${ui.created("post type", cleanName, activeFile)}`);
if (!skipSingle) {
  try {
    const single = await makeSingle(projectRoot, { postType: cleanName, ui });
    if (!single.ok) console.log(ui.info("No single page created", single.message));
  } catch (err) {
    console.log(ui.warn("Could not create the single page", err.message));
  }
  console.log("");
}
console.log(ui.detail("Seeded with two sample posts. Query them in a page:"));
console.log(`      ${ui.command(`<WpQueryLoop postType="${cleanName}" postsPerPage={2}>`)}`);
console.log(`        ${ui.command(`<h3>{useWpTitle()}</h3>`)}`);
console.log(`        ${ui.command(`<p>{useWpCustomField("${suggestedField}")}</p>`)}`);
console.log(`      ${ui.command(`</WpQueryLoop>`)}\n`);
