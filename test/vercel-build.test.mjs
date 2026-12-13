import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readdirSync, readFileSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { findPrivateData } from "../scripts/lint-private.mjs";
import {
  DEFAULT_SITE_URL,
  GITHUB_PAGES_URL,
  MARKDOWN_ACCEPT,
  buildVercelSite,
  collectSitePaths,
  isSitePath,
  rewriteSiteUrls,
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
  assert.ok(llms.includes(`${DEFAULT_SITE_URL}/projects`));
  assert.ok(!llms.includes(`${GITHUB_PAGES_URL}/projects`));
  assert.ok(!llms.includes(GITHUB_PAGES_URL));
  for (const name of ["llms.txt", "index.md", "404.md", "about.md", "contact.md"]) {
    const text = readFileSync(join(outDir, name), "utf8");
    assert.deepEqual(findPrivateData(text), [], `${name} has private data`);
  }
});

const OTHER_PROJECTS = [
  `${GITHUB_PAGES_URL}/tiny-cards-yn1lv2/today.html`,
  `${GITHUB_PAGES_URL}/tiny-cards-yn1lv2/blocks.html`,
  `${GITHUB_PAGES_URL}/shlokas-for-samaya/`,
  `${GITHUB_PAGES_URL}/anes-mangoes/`,
  `${GITHUB_PAGES_URL}/blocks-for-samaya/`,
];

test("other github.io projects stay on github.io", () => {
  const pages = [
    readFileSync(join(outDir, "index.html"), "utf8"),
    readFileSync(join(outDir, "projects.md"), "utf8"),
    readFileSync(join(outDir, "building.md"), "utf8"),
    readFileSync(join(outDir, "llms-full.txt"), "utf8"),
  ].join("\n");
  for (const url of OTHER_PROJECTS) {
    assert.ok(pages.includes(url), `${url} was rewritten or dropped`);
    const rewritten = url.replace(GITHUB_PAGES_URL, DEFAULT_SITE_URL);
    assert.ok(!pages.includes(rewritten), `${rewritten} should stay on github.io`);
  }
  const sitePaths = collectSitePaths(outDir);
  const sample = [
    `${GITHUB_PAGES_URL}/projects`,
    `${GITHUB_PAGES_URL}/about`,
    `${GITHUB_PAGES_URL}/tiny-cards-yn1lv2/today.html`,
  ].join(" ");
  const next = rewriteSiteUrls(sample, sitePaths);
  assert.ok(next.includes(`${DEFAULT_SITE_URL}/projects`));
  assert.ok(next.includes(`${DEFAULT_SITE_URL}/about`));
  assert.ok(next.includes(`${GITHUB_PAGES_URL}/tiny-cards-yn1lv2/today.html`));
  assert.equal(isSitePath("/projects", sitePaths), true);
  assert.equal(isSitePath("/404", sitePaths), true);
  assert.equal(isSitePath("/tiny-cards-yn1lv2/today.html", sitePaths), false);
  assert.ok(!readFileSync(join(outDir, "404.html"), "utf8").includes(`${GITHUB_PAGES_URL}/404`));
  assert.ok(readFileSync(join(outDir, "404.html"), "utf8").includes(`${DEFAULT_SITE_URL}/404`));
});

function walkOut(dir, files = []) {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) walkOut(full, files);
    else files.push(full);
  }
  return files;
}

function outputHas(pathname) {
  const path = pathname.split(/[?#]/)[0].replace(/\/+$/, "") || "/";
  if (path === "/") return existsSync(join(outDir, "index.html"));
  const rel = path.replace(/^\//, "");
  return (
    existsSync(join(outDir, rel)) ||
    existsSync(join(outDir, rel, "index.html")) ||
    existsSync(join(outDir, `${rel}.html`))
  );
}

function linksIn(text) {
  const found = new Set();
  for (const match of text.matchAll(/https?:\/\/[^\s)"'<>]+/g)) {
    found.add(match[0].replace(/[.,]+$/, ""));
  }
  for (const match of text.matchAll(/\b(?:href|src)=["'](\/[^"'#\s]*)/g)) {
    if (match[1] && match[1] !== "/") found.add(match[1]);
  }
  return found;
}

test("built Vercel links do not 404 and project links stay put", async () => {
  const textExt = new Set([".html", ".md", ".txt", ".xml", ".json", ".svg"]);
  const links = new Set();
  for (const file of walkOut(outDir)) {
    if (!textExt.has(file.slice(file.lastIndexOf(".")))) continue;
    const text = readFileSync(file, "utf8");
    const isSitemap = file === join(outDir, "sitemap.xml");
    const identity = /<link rel="canonical"[^>]*>|<meta property="og:url"[^>]*>|<script type="application\/ld\+json">[\s\S]*?<\/script>/g;
    const content = isSitemap ? "" : text.replace(identity, "");
    for (const link of linksIn(text)) {
      if (link.startsWith(GITHUB_PAGES_URL) && !linksIn(content).has(link)) {
        assert.ok(outputHas(new URL(link).pathname), link);
      } else links.add(link);
    }
  }

  const missing = [];
  const external = [];
  for (const link of links) {
    let host = "";
    let path = link;
    if (link.startsWith("http")) {
      let url;
      try {
        url = new URL(link);
      } catch {
        continue;
      }
      host = url.host;
      path = `${url.pathname}${url.search}`;
    }
    const onThisCopy =
      !link.startsWith("http") ||
      host === "poornimajagannath.vercel.app" ||
      (host === "poornimajagannath.github.io" && isSitePath(path, collectSitePaths(outDir)));
    if (onThisCopy) {
      if (!outputHas(path)) missing.push(link);
      if (host === "poornimajagannath.github.io") {
        missing.push(`${link} should have been rewritten to the Vercel host`);
      }
    } else if (!link.includes("{") && !link.includes("}")) {
      const bareOrigin =
        link.startsWith("http") &&
        (path === "/" || path === "") &&
        host !== "poornimajagannath.github.io" &&
        host !== "poornimajagannath.vercel.app";
      if (!bareOrigin) external.push(link);
    }
  }
  assert.deepEqual(missing, [], missing.join("\n"));

  for (const url of OTHER_PROJECTS) {
    assert.ok(external.includes(url) || [...links].some((link) => link.startsWith(url.replace(/\/$/, ""))), url);
    assert.ok(!outputHas(new URL(url).pathname), `${url} is not a page of this site`);
  }

  const statuses = await Promise.all(
    [...new Set(external)].map(async (url) => {
      let status = 0;
      let error = "";
      for (let attempt = 0; attempt < 2; attempt++) {
        try {
          const response = await fetch(url, { method: "GET", redirect: "follow" });
          status = response.status;
          error = "";
          await response.arrayBuffer();
          break;
        } catch (err) {
          error = err instanceof Error ? err.message : String(err);
        }
      }
      return { url, status, error };
    }),
  );
  const notFound = statuses.filter((item) => item.status === 404 || item.status === 410 || item.error);
  assert.deepEqual(
    notFound,
    [],
    notFound.map((item) => `${item.url} ${item.status || item.error}`).join("\n"),
  );
});

test("Vercel keeps the GitHub Pages canonical and author on every portfolio page", () => {
  const sitemap = readFileSync(join(outDir, "sitemap.xml"), "utf8");
  assert.ok(sitemap.includes(GITHUB_PAGES_URL + "/writing/"));
  for (const [,url] of sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)) {
    const html = readFileSync(join(outDir,new URL(url).pathname,"index.html"),"utf8");
    assert.ok(html.includes('<link rel="canonical" href="' + url + '">'), url);
    assert.ok(html.includes(GITHUB_PAGES_URL + "/#poornima"), url);
    assert.ok(html.includes("/assets/rose-arch.webp") || html.includes("/assets/reading.css"),url);
  }
});
