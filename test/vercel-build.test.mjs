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
  assert.ok(llms.includes(`${DEFAULT_SITE_URL}/lab`));
  assert.ok(!llms.includes(`${GITHUB_PAGES_URL}/lab`));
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
    readFileSync(join(outDir, "lab.md"), "utf8"),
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
    assert.doesNotMatch(text, /github\.com\/Poornimajagannath\/docs-evals/i, file);
    for (const link of linksIn(text)) links.add(link);
  }

  const missing = [];
  const external = [];
  for (const link of links) {
    if (link === DEFAULT_SITE_URL + "/{route}.md") continue; // Manifest template, checked separately.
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

for (const [host, dir] of [["Pages", root], ["Vercel", outDir]]) {
  const read = file => readFileSync(join(dir, file), "utf8");
  test(`${host} publishes Speaking and its Markdown mirror`, () => {
    for (const page of ["index.html", "work/index.html", "contact/index.html"]) {
      assert.ok(read(page).includes('href="/speaking/"'), page);
    }
    for (const page of ["speaking/index.html", "speaking.md"]) {
      assert.match(read(page), /Cybersource Developer Education Series/);
      assert.doesNotMatch(read(page), /TODO/);
    }
    assert.ok(read("llms.txt").includes(DEFAULT_SITE_URL + "/speaking"));
    assert.ok(config.routes.some(r => r.src === "/speaking/?" && r.has && r.dest === "/speaking.md"));
  });

  test(`${host} uses the Vercel canonical, dated sitemap and shared author`, () => {
    const sitemap = read("sitemap.xml");
    assert.ok(sitemap.includes(DEFAULT_SITE_URL + "/speaking/"));
    assert.ok(sitemap.includes(DEFAULT_SITE_URL + "/writing/"));
    assert.ok(read("robots.txt").includes("Sitemap: " + DEFAULT_SITE_URL + "/sitemap.xml"));
    assert.equal(JSON.parse(read("agent-readability.json")).artifacts.markdown.pattern,
      DEFAULT_SITE_URL + "/{route}.md");
    for (const [, entry] of sitemap.matchAll(/<url>(.*?)<\/url>/gs)) {
      assert.match(entry, /<lastmod>\d{4}-\d{2}-\d{2}<\/lastmod>/);
      const url = entry.match(/<loc>([^<]+)<\/loc>/)[1];
      assert.equal(new URL(url).origin, DEFAULT_SITE_URL);
      const path = new URL(url).pathname;
      const html = read(path + "index.html");
      assert.ok(html.includes('<link rel="canonical" href="' + url + '">'), url);
      assert.ok(html.includes('<meta property="og:url" content="' + url + '">'), url);
      assert.ok(html.includes("/assets/rose-arch.webp") || html.includes("/assets/reading.css"), url);
      const data = JSON.parse(html.match(/<script type="application\/ld\+json">(.*?)<\/script>/s)[1]);
      assert.equal(data.url, url);
      const person = path === "/" ? data : data.author;
      assert.equal(person["@id"], DEFAULT_SITE_URL + "/#poornima");
      if (path === "/") {
        assert.equal(person.jobTitle, "Director of Product Management");
        assert.deepEqual(person.worksFor, {"@type": "Organization", name: "Visa"});
      }
      if (path.startsWith("/writing/") || data["@type"] === "Article") {
        assert.ok(html.includes('By <a href="/about/">Poornima Jagannath</a>'), url);
      }
    }
  });
}
