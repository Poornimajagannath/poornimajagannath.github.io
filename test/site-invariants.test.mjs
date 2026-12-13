import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";
import { findPrivateData, scanRepo } from "../scripts/lint-private.mjs";
import {
  hoistHomeIdentity,
  insertWhenToUse,
  preserve,
  readWhenToUse,
} from "../scripts/publish-rules.mjs";

const root = join(import.meta.dirname, "..");

function read(path) {
  return readFileSync(join(root, path), "utf8");
}

function bodyLength(text) {
  return text.replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n/, "").trim().length;
}

test("public agent-readable pages stay long enough to be useful", () => {
  const pages = [
    "llms.txt",
    "llms-full.txt",
    "index.md",
    "content/about/index.mdx",
    "content/contact/index.mdx",
    "content/privacy/index.mdx",
    "about.md",
    "contact.md",
    "privacy.md",
  ];
  for (const path of pages) {
    const text = read(path);
    assert.ok(
      bodyLength(text) > 500,
      `${path} is visitor-facing and must stay over 500 characters`,
    );
  }
  assert.ok(read("README.md").trim().length > 0);
});

test("llms.txt and the homepage mirror keep the when-to-reach-out section", () => {
  const section = readWhenToUse(root);
  assert.match(section, /^## When to reach out \/ when to use this/);
  assert.ok(section.length > 500);
  for (const path of ["llms.txt", "index.md", "index.mdx"]) {
    const text = read(path);
    assert.ok(
      text.includes(section),
      `${path} is missing the when-to-reach-out section`,
    );
    const intro = text.indexOf("\n## ");
    const at = text.indexOf("## When to reach out");
    assert.equal(at, intro + 1, `${path} should place the section first`);
  }
});

test("publish puts the section back when Blume drops it", () => {
  const section = "## When to reach out / when to use this\n\nUse this site.";
  const generated = "# Poornima Jagannath\n\n> Summary.\n\n## Building\n\n- A page\n";
  const next = insertWhenToUse(generated, section);
  assert.ok(next.indexOf("## When to reach out") < next.indexOf("## Building"));
  assert.equal(insertWhenToUse(next, section), next);

  const noHeadings = "# Title\n\nJust a summary.\n";
  assert.match(insertWhenToUse(noHeadings, section), /summary\.\n\n## When to reach out/);
});

test("publish moves homepage identity tags into head", () => {
  const html =
    '<head><title>t</title></head><body><meta name="keywords" content="docs">' +
    '<script type="application/ld+json">{"@type":"Person"}</script></body>';
  const next = hoistHomeIdentity(html);
  const head = next.slice(0, next.indexOf("</head>"));
  const body = next.slice(next.indexOf("</head>"));
  assert.match(head, /name="keywords"/);
  assert.match(head, /application\/ld\+json/);
  assert.doesNotMatch(body, /name="keywords"/);
  assert.doesNotMatch(body, /ld\+json/);
});

test("committed homepage keeps Person data in head and out of private fields", () => {
  const html = read("index.html");
  const head = html.slice(0, html.indexOf("</head>"));
  assert.match(head, /<title>Poornima Jagannath \| Product Leadership in Developer Experience and Payments<\/title>/);
  const match = head.match(
    /<script\b[^>]*type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/,
  );
  assert.ok(match, "Person JSON-LD should be inside <head>");
  const person = JSON.parse(match[1]);
  assert.equal(person["@type"], "Person");
  assert.equal(person.name, "Poornima Jagannath");
  assert.equal(person.telephone, undefined);
  assert.equal(person.address, undefined);
  assert.equal(person.birthDate, undefined);
  assert.ok(person.sameAs.includes("https://www.linkedin.com/in/poornima-j/"));
  assert.match(read("pages/index.astro"), /<h1[^>]*><em>Poornima<\/em> Jagannath<\/h1>/);
});

test("publish keeps source, tests, and the PostHog notes", () => {
  for (const name of [
    "content",
    "pages",
    "scripts",
    "posthog",
    "test",
    "theme.css",
    "README.md",
    ".github",
    "blume.config.ts",
  ]) {
    assert.ok(preserve.has(name), `${name} would be deleted on publish`);
  }
});

test("the visual theme stays cream, blush, sky, Lora, and navy pills", () => {
  const theme = read("theme.css");
  const config = read("blume.config.ts");
  const home = read("pages/_home/home.css");
  const missing = read("pages/404.astro");

  assert.match(theme, /--blume-background:\s*#fffaf6/);
  assert.match(theme, /--calm-cream:\s*#fffaf2/);
  assert.match(theme, /--calm-pink:\s*#ffe3ef/);
  assert.match(theme, /--calm-blue:\s*#dff0ff/);
  assert.match(theme, /--calm-btn-primary-bg:\s*#172033/);
  assert.match(theme, /--calm-btn-primary-fg:\s*#fff/);
  assert.match(theme, /--calm-panel:\s*#ffffffd1/);
  assert.match(theme, /#ffe3ef/);
  assert.match(theme, /#dff0ff/);

  assert.match(config, /display:\s*"lora"/);
  assert.match(config, /body:\s*"source-sans-3"/);
  const ogFonts = [...config.matchAll(/name:\s*"([^"]+)"/g)].map((m) => m[1]);
  assert.deepEqual(ogFonts, ["Lora", "Lora"]);

  assert.match(home, /\.calm-btn\{[^}]*border-radius:999px/);
  assert.match(home, /\.calm-btn--primary\{background:var\(--calm-btn-primary-bg\)/);
  assert.match(home, /backdrop-filter:\s*blur\(14px\)/);
  assert.match(missing, /border-radius:\s*999px/);
  assert.match(missing, /backdrop-filter:\s*blur\(16px\)/);
  assert.match(missing, /#172033/);
  assert.match(read("pages/index.astro"), /id="lab"/);
  assert.equal(read("assets/frost-p.css"), read("public/assets/frost-p.css"));
});

test("the homepage has a projects section for the family pages", () => {
  const blurbs = [
    "I made a page of short play cards for my daughter. Each day it shows a new set, including numbers, letters, feelings, and Kannada.",
    "I made a counting page for my daughter. It shows a number, the Kannada word, and a tower of blocks she can tap, and a later screen where groups of blocks join.",
    "I made a page of short Sanskrit verses for my daughter, written in English letters, with a button to play them in my voice.",
    "I made a small counting game for my daughter. She picks a friend and counts things into a basket.",
    "I use an AI agent to make a printable one-page newspaper every weekday morning for the kitchen table. The day's family schedule is at the top, with a cute weather strip, a family column, and a news column of real, checked, kid-friendly stories about science, space, animals, sports, and local fun, and it skips crime, war, politics, and scary health news, and it never makes up facts.",
    "I use an AI helper for a calm bedtime with my daughter. It gives a gentle, soothing bedtime routine and story script, and it adjusts when the day ran late.",
    "I make picture-book stories for my daughter with AI, and each story has matching illustrations.",
  ];
  const home = read("pages/index.astro");
  const start = home.indexOf('id="projects"');
  const end = home.indexOf('id="writing"');
  assert.ok(start > 0 && end > start, "projects section should sit before the essays");
  const section = home.slice(start, end).replace(/\s+/g, " ");
  const order = [
    "learning-cards",
    "number-blocks",
    "shlokas",
    "mango-game",
    "newspaper",
    "bedtime",
    "storybooks",
  ];
  let at = 0;
  for (const id of order) {
    const next = section.indexOf(`data-project="${id}"`, at);
    assert.ok(next > at, `${id} is missing or out of order`);
    at = next;
  }
  for (const blurb of blurbs) assert.ok(section.includes(blurb), blurb);
  for (const url of [
    "https://poornimajagannath.github.io/tiny-cards-yn1lv2/today.html",
    "https://poornimajagannath.github.io/tiny-cards-yn1lv2/blocks.html",
    "https://poornimajagannath.github.io/shlokas-for-samaya/",
    "https://poornimajagannath.github.io/anes-mangoes/",
  ]) {
    assert.ok(section.includes(url), url);
  }
  assert.equal(section.match(/target="_blank"/g).length, 4);
  for (const id of ["newspaper", "bedtime", "storybooks"]) {
    const item = section.slice(
      section.indexOf(`data-project="${id}"`),
      section.indexOf("</li>", section.indexOf(`data-project="${id}"`)),
    );
    assert.equal(item.includes("<a "), false, `${id} should stay text-only`);
  }
  assert.doesNotMatch(section, /Samaya|Ane's|Ane’s|\bAne\b|Grok|Firstmate|Tradbot|Deadline Keeper|\bVAC\b|VAP/);
  const notes = read("content/projects/index.mdx").replace(/\s+/g, " ");
  for (const blurb of blurbs) assert.ok(notes.includes(blurb), `projects page missing: ${blurb}`);
  assert.match(home, /Daily learning cards/);
  assert.match(home, /Illustrated storybooks/);
  assert.match(read("scripts/llms-when-to-use.md"), /\[Projects\]\(https:\/\/poornimajagannath\.github\.io\/projects\)/);
  const published = ["index.html", "llms.txt", "llms-full.txt", "projects.md", "index.md"].map(read).join("\n");
  assert.match(published, /id="projects"/);
  assert.match(published, /Daily learning cards/);
  assert.match(published, /Illustrated storybooks/);
  assert.match(read("llms.txt"), /## When to reach out \/ when to use this/);
  const copies = [
    "pages/index.astro",
    "content/projects/index.mdx",
    "index.html",
    "llms.txt",
    "llms-full.txt",
    "projects.md",
    "index.md",
  ]
    .map(read)
    .join("\n");
  assert.doesNotMatch(copies, /recording is not there yet/);
  assert.match(copies, /with a button to play them in my voice/);
});

test("about, contact, and privacy stay linked from home and the 404", () => {
  const home = read("pages/index.astro");
  assert.match(home, /href="\/about"/);
  assert.match(home, /href="\/contact"/);
  assert.match(home, /href="\/privacy"/);
  const missing = read("pages/404.astro");
  assert.match(missing, /href="\/"/);
  assert.match(missing, /href="\/llms\.txt"/);
  assert.match(missing, /href="\/contact"/);
});

test("Node stays on the version the site already requires", () => {
  const pkg = JSON.parse(read("package.json"));
  assert.match(pkg.engines.node, /22\.19/);
});

test("private-data lint catches values and ignores denials", () => {
  const phone = [415, 555, "0134"].join("-");
  const street = [123, "Market", "Street"].join(" ");
  const dob = ["born", "on", "March", "2,", "1990"].join(" ");
  assert.ok(findPrivateData(`Call ${phone} today`).some((hit) => hit.kind === "phone"));
  assert.ok(findPrivateData(`I live at ${street}.`).some((hit) => hit.kind === "street"));
  assert.ok(findPrivateData(dob).some((hit) => hit.kind === "dob"));
  assert.deepEqual(
    findPrivateData(
      "I do not publish a phone number, a home address, or a date of birth here.",
    ),
    [],
  );
  assert.deepEqual(findPrivateData("The address may be mistyped, or the page may have moved."), []);
  assert.deepEqual(findPrivateData('{"@type":"Person","name":"Poornima Jagannath"}'), []);
});

test("the site text has no phone, street address, or date of birth", () => {
  const findings = scanRepo(root);
  assert.deepEqual(
    findings,
    [],
    findings.map((hit) => `${hit.path}:${hit.line} ${hit.kind}: ${hit.match}`).join("\n"),
  );
});
