/**
 * Flags a phone number, a street address, or a date of birth in site text.
 * Mentions of those words, with no actual value, are allowed.
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, extname } from "node:path";

const TEXT_EXT = new Set([
  ".md",
  ".mdx",
  ".txt",
  ".astro",
  ".mjs",
  ".js",
  ".ts",
  ".css",
  ".html",
  ".svg",
  ".json",
]);

const SKIP_DIRS = new Set([
  ".git",
  "node_modules",
  "_astro",
  "dist",
  ".blume",
  "og",
]);

const PHONE =
  /(?:\+\d{1,3}[\s.-])?\(?\d{3}\)?[\s.-]\d{3}[\s.-]\d{4}\b|(?<![\w+])\+\d{10,15}\b/g;

const STREET =
  /\b\d{1,6}\s+(?:[A-Za-z0-9.'-]+\s+){0,4}(?:Street|St\.?|Avenue|Ave\.?|Road|Rd\.?|Boulevard|Blvd\.?|Lane|Ln\.?|Drive|Dr\.?|Court|Ct\.?|Place|Pl\.?|Terrace|Ter\.?)\b/gi;

const DOB =
  /\b(?:born(?:\s+on)?|date of birth|birthdate|birth date|d\.?\s*o\.?\s*b\.?)\b[^\n.]{0,40}?(\d{1,2}[\/.-]\d{1,2}[\/.-]\d{2,4}|(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:tember)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\s+\d{1,2},?\s+\d{4})/gi;

const PRIVATE_KEY =
  /"(?:telephone|faxNumber|streetAddress|postalCode|birthDate|homeLocation)"\s*:|itemprop="(?:telephone|streetAddress|birthDate)"/g;

export function findPrivateData(text) {
  const hits = [];
  for (const [kind, pattern] of [
    ["phone", PHONE],
    ["street", STREET],
    ["dob", DOB],
    ["private-field", PRIVATE_KEY],
  ]) {
    pattern.lastIndex = 0;
    for (const match of text.matchAll(pattern)) {
      hits.push({ kind, match: match[0] });
    }
  }
  return hits;
}

function walk(dir, files) {
  for (const name of readdirSync(dir)) {
    if (SKIP_DIRS.has(name)) continue;
    const path = join(dir, name);
    const stat = statSync(path);
    if (stat.isDirectory()) {
      walk(path, files);
      continue;
    }
    if (name === "package-lock.json") continue;
    if (!TEXT_EXT.has(extname(name))) continue;
    files.push(path);
  }
  return files;
}

export function scanRepo(root) {
  const findings = [];
  for (const path of walk(root, [])) {
    const text = readFileSync(path, "utf8");
    for (const hit of findPrivateData(text)) {
      const line = text.slice(0, text.indexOf(hit.match)).split("\n").length;
      findings.push({ path, line, ...hit });
    }
  }
  return findings;
}

const isCli =
  process.argv[1] &&
  import.meta.url === new URL(`file://${process.argv[1]}`).href;

if (isCli) {
  const root = new URL("..", import.meta.url);
  const findings = scanRepo(root.pathname);
  if (findings.length === 0) {
    console.log("No phone number, street address, or date of birth found.");
  } else {
    for (const hit of findings) {
      console.error(`${hit.path}:${hit.line} ${hit.kind}: ${hit.match}`);
    }
    process.exit(1);
  }
}
