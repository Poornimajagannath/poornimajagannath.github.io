#!/usr/bin/env node
/**
 * Builds the Vercel copy of the site into vercel-out/ and writes vercel.json.
 *
 * - Copies the already-built static site (the repo root) and leaves out source files.
 * - Points absolute site URLs at the Vercel address (override with SITE_URL).
 * - Writes 404.md, the Markdown version of the "page not found" page.
 * - Writes vercel.json with routes so that Accept: text/markdown gets the .md
 *   version of each page, and unknown paths return a 404 in Markdown or HTML.
 *
 * Nothing here changes the GitHub Pages site. The root files are only read.
 */
import {
  cpSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { extname, join, relative, resolve } from "node:path";

export const GITHUB_PAGES_URL = "https://poornimajagannath.github.io";
export const DEFAULT_SITE_URL = "https://poornimajagannath.vercel.app";

// Source and tooling files that are not part of the public site.
const EXCLUDE = new Set([
  ".git",
  ".github",
  ".blume",
  ".cursorignore",
  ".cursorindexingignore",
  ".gitignore",
  ".nojekyll",
  ".vercel",
  ".vercelignore",
  "README.md",
  "_headers",
  "blume.config.ts",
  "content",
  "dist",
  "node_modules",
  "package-lock.json",
  "package.json",
  "pages",
  "posthog",
  "public",
  "scripts",
  "test",
  "theme.css",
  "vercel-out",
  "vercel.json",
]);

const TEXT_EXT = new Set([
  ".html",
  ".md",
  ".txt",
  ".xml",
  ".json",
  ".svg",
  ".js",
  ".css",
]);

// Matches an Accept header that lists text/markdown (with or without a q value).
export const MARKDOWN_ACCEPT = "(^|.*[,\\s])text/markdown(\\s*;.*|\\s*,.*|\\s*)$";

function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) walk(full, out);
    else out.push(full);
  }
  return out;
}

function frontmatterTitle(text) {
  const m = text.match(/^---\r?\n([\s\S]*?)\r?\n---/);
  const t = m && m[1].match(/^title:\s*(.+)$/m);
  return t ? t[1].replace(/^["']|["']$/g, "").trim() : null;
}

/** Page routes (like "/work/agent-ready-docs") that have a .md file next to them. */
export function pageRoutes(outDir) {
  const routes = [];
  for (const file of walk(outDir)) {
    const rel = relative(outDir, file).split("\\").join("/");
    if (!rel.endsWith(".md")) continue;
    if (rel === "404.md") continue;
    if (rel === "index.md") routes.push("/");
    else routes.push("/" + rel.slice(0, -3));
  }
  return routes.sort();
}

export function buildRoutes(pages) {
  const markdownHeader = [{ type: "header", key: "accept", value: MARKDOWN_ACCEPT }];
  const routes = [
    // Every response depends on the Accept header, so say so to caches.
    { src: "/(.*)", headers: { Vary: "Accept" }, continue: true },
    {
      src: "/(.*)\\.md",
      headers: { "Content-Type": "text/markdown; charset=utf-8" },
      continue: true,
    },
    {
      src: "/(.*)\\.txt",
      headers: { "Content-Type": "text/plain; charset=utf-8" },
      continue: true,
    },
    {
      src: "/",
      headers: {
        Link:
          '</agent-readability.json>; rel="describedby"; type="application/json", </llms.txt>; rel="describedby"; type="text/plain", </index.md>; rel="alternate"; type="text/markdown"',
      },
      continue: true,
    },
  ];
  // Markdown for each real page, only when the visitor asks for it.
  for (const page of pages) {
    if (page === "/") {
      routes.push({ src: "/", has: markdownHeader, dest: "/index.md" });
    } else {
      routes.push({
        src: `${page}/?`,
        has: markdownHeader,
        dest: `${page}.md`,
        headers: { "Content-Type": "text/markdown; charset=utf-8" },
      });
    }
  }
  routes.push({ handle: "filesystem" });
  // Nothing matched: a 404 that is Markdown for Markdown requests, HTML for the rest.
  routes.push({
    src: "/(.*)",
    has: markdownHeader,
    status: 404,
    headers: { "Content-Type": "text/markdown; charset=utf-8" },
    dest: "/404.md",
  });
  routes.push({ src: "/(.*)", status: 404, dest: "/404.html" });
  return routes;
}

export function build404Markdown(outDir, siteUrl) {
  const lines = [
    "---",
    "title: Page not found",
    "description: This page does not exist on this site.",
    "---",
    "",
    "# Page not found",
    "",
    "There is no page at this address. This is the portfolio of Poornima Jagannath, who leads developer experience for Visa Acceptance Platform (VAP).",
    "",
    "Pages that do exist:",
    "",
  ];
  for (const page of pageRoutes(outDir)) {
    const md = join(outDir, page === "/" ? "index.md" : `${page.slice(1)}.md`);
    const title = frontmatterTitle(readFileSync(md, "utf8")) ?? (page === "/" ? "Home" : page);
    lines.push(`- [${title}](${siteUrl}${page})`);
  }
  lines.push(
    "",
    `For a short guide to the whole site, read [llms.txt](${siteUrl}/llms.txt).`,
    "",
  );
  return lines.join("\n");
}

export function buildVercelSite({
  root = resolve(import.meta.dirname, ".."),
  outDir = join(root, "vercel-out"),
  siteUrl = process.env.SITE_URL || DEFAULT_SITE_URL,
  writeConfig = true,
} = {}) {
  rmSync(outDir, { recursive: true, force: true });
  mkdirSync(outDir, { recursive: true });

  for (const name of readdirSync(root)) {
    if (EXCLUDE.has(name) || name.endsWith(".mdx")) continue;
    cpSync(join(root, name), join(outDir, name), { recursive: true });
  }

  // Point absolute site URLs at the Vercel address.
  for (const file of walk(outDir)) {
    if (!TEXT_EXT.has(extname(file))) continue;
    const text = readFileSync(file, "utf8");
    if (!text.includes(GITHUB_PAGES_URL)) continue;
    writeFileSync(file, text.split(GITHUB_PAGES_URL).join(siteUrl));
  }

  writeFileSync(join(outDir, "404.md"), build404Markdown(outDir, siteUrl));

  const config = {
    $schema: "https://openapi.vercel.sh/vercel.json",
    framework: null,
    installCommand: "echo 'no install needed'",
    buildCommand: "node scripts/build-vercel.mjs",
    outputDirectory: "vercel-out",
    routes: buildRoutes(pageRoutes(outDir)),
  };
  if (writeConfig) {
    writeFileSync(join(root, "vercel.json"), JSON.stringify(config, null, 2) + "\n");
  }
  return { outDir, config };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const { outDir, config } = buildVercelSite();
  console.log(`Wrote ${outDir} and vercel.json (${config.routes.length} routes)`);
  if (!existsSync(join(outDir, "404.md"))) process.exit(1);
}
