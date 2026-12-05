#!/usr/bin/env node
/**
 * Build with Blume, then sync dist/ into the repo root for GitHub Pages
 * (user site served from the branch root).
 *
 * Preserves source/tooling directories that are not part of the static output.
 */
import { spawnSync } from "node:child_process";
import {
  cpSync,
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { join, resolve } from "node:path";

const root = resolve(import.meta.dirname, "..");
const dist = join(root, "dist");

const preserve = new Set([
  ".git",
  ".github",
  ".gitignore",
  ".blume",
  "blume.config.ts",
  "theme.css",
  "content",
  "pages",
  "public",
  "scripts",
  "posthog",
  "package.json",
  "package-lock.json",
  "node_modules",
  "dist",
  "README.md",
]);

const build = spawnSync("npx", ["blume", "build"], {
  cwd: root,
  stdio: "inherit",
  env: process.env,
});
if (build.status !== 0) {
  process.exit(build.status ?? 1);
}

if (!existsSync(dist)) {
  console.error("dist/ missing after blume build");
  process.exit(1);
}

// Blume regenerates llms.txt from the page tree. Insert the when-to-use
// section under the opening summary so the next publish keeps it.
const whenToUse = readFileSync(
  join(root, "scripts", "llms-when-to-use.md"),
  "utf8",
).trim();
for (const name of ["llms.txt", "index.md", "index.mdx"]) {
  const file = join(dist, name);
  if (!existsSync(file)) continue;
  const text = readFileSync(file, "utf8");
  if (text.includes("## When to reach out")) continue;
  const marker = "\n\n## ";
  const idx = text.indexOf(marker);
  const next =
    idx === -1
      ? `${text.trim()}\n\n${whenToUse}\n`
      : `${text.slice(0, idx)}\n\n${whenToUse}${text.slice(idx)}`;
  writeFileSync(file, next.endsWith("\n") ? next : `${next}\n`);
}

// The homepage identity tags are authored in pages/index.astro and land in
// <main>. Move them into <head> so a scanner reading the head still sees them.
const homeFile = join(dist, "index.html");
if (existsSync(homeFile)) {
  let html = readFileSync(homeFile, "utf8");
  const hoisted = [];
  html = html.replace(/<meta\b[^>]*\bname="keywords"[^>]*>/g, (tag) => {
    hoisted.push(tag);
    return "";
  });
  html = html.replace(
    /<script\b[^>]*\btype="application\/ld\+json"[^>]*>[\s\S]*?<\/script>/g,
    (tag) => {
      hoisted.push(tag);
      return "";
    },
  );
  if (hoisted.length > 0 && html.includes("</head>")) {
    html = html.replace("</head>", `${hoisted.join("")}</head>`);
    writeFileSync(homeFile, html);
  }
}

for (const name of readdirSync(root)) {
  if (preserve.has(name)) continue;
  // Keep dotfiles that are intentional site markers if present in dist later
  if (name.startsWith(".") && name !== ".nojekyll") continue;
  rmSync(join(root, name), { recursive: true, force: true });
}

for (const name of readdirSync(dist)) {
  const from = join(dist, name);
  const to = join(root, name);
  if (existsSync(to)) {
    rmSync(to, { recursive: true, force: true });
  }
  cpSync(from, to, { recursive: true });
}

// Ensure stats snapshot remains available if Blume didn't emit it
const statsSrc = join(root, "public", "stats");
const statsDest = join(root, "stats");
if (existsSync(statsSrc) && !existsSync(statsDest)) {
  mkdirSync(statsDest, { recursive: true });
  cpSync(statsSrc, statsDest, { recursive: true });
}

console.log("Published dist/ → repo root for GitHub Pages.");
