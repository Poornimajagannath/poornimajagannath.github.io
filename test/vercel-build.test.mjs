import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { findPrivateData } from "../scripts/lint-private.mjs";
import {
  DEFAULT_SITE_URL,
  GITHUB_PAGES_URL,
  MARKDOWN_ACCEPT,
  buildVercelSite,
} from "../scripts/build-vercel.mjs";

const root = join(import.meta.dirname, "..");
const outDir = join(mkdtempSync(join(tmpdir(), "vercel-out-")), "out");
const { config } = buildVercelSite({ root, outDir, writeConfig: false });

test("vercel.json is up to date with scripts/build-vercel.mjs", () => {
  const committed = JSON.parse(readFileSync(join(root, "vercel.json"), "utf8"));
  assert.deepEqual(committed, config);
});

test("Accept matcher picks text/markdown and ignores browser Accept headers", () => {
  const re = new RegExp(MARKDOWN_ACCEPT);
  assert.ok(re.test("text/markdown"));
  assert.ok(re.test("text/markdown, text/html;q=0.9"));
  assert.ok(re.test("text/html;q=0.5, text/markdown;q=0.9"));
  assert.ok(!re.test("text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8"));
  assert.ok(!re.test("text/x-markdown-fake"));
});

test("every page has a Markdown route, and the 404 pair exists", () => {
  for (const page of ["/", "/about", "/work/agent-ready-docs"]) {
    const route = config.routes.find((r) => r.has && new RegExp(`^${r.src}$`).test(page));
    assert.ok(route, `no markdown route for ${page}`);
  }
  assert.ok(existsSync(join(outDir, "404.md")));
  assert.ok(existsSync(join(outDir, "404.html")));
  const last = config.routes.slice(-2);
  assert.equal(last[0].status, 404);
  assert.equal(last[0].dest, "/404.md");
  assert.equal(last[1].status, 404);
  assert.equal(last[1].dest, "/404.html");
  assert.ok(config.routes.some((r) => r.headers?.Vary === "Accept"));
});

test("Vercel copy points at the Vercel address and holds no private data", () => {
  const llms = readFileSync(join(outDir, "llms.txt"), "utf8");
  assert.ok(llms.includes(DEFAULT_SITE_URL));
  assert.ok(!llms.includes(GITHUB_PAGES_URL));
  for (const name of ["llms.txt", "index.md", "404.md", "about.md", "contact.md"]) {
    const text = readFileSync(join(outDir, name), "utf8");
    assert.deepEqual(findPrivateData(text), [], `${name} has private data`);
  }
});
