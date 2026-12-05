/**
 * Rules the publish step has to keep enforcing.
 * Blume rewrites llms.txt from the page list and drops the when-to-use block.
 * The homepage identity tags are authored in the page body; scanners read <head>.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";

export const preserve = new Set([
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
  "test",
  "package.json",
  "package-lock.json",
  "node_modules",
  "dist",
  "README.md",
  "vercel.json",
  "vercel-out",
]);

export function readWhenToUse(root) {
  return readFileSync(join(root, "scripts", "llms-when-to-use.md"), "utf8").trim();
}

export function insertWhenToUse(text, section) {
  const block = section.trim();
  if (text.includes("## When to reach out")) return text;
  const marker = "\n\n## ";
  const idx = text.indexOf(marker);
  const next =
    idx === -1
      ? `${text.trim()}\n\n${block}\n`
      : `${text.slice(0, idx)}\n\n${block}${text.slice(idx)}`;
  return next.endsWith("\n") ? next : `${next}\n`;
}

export function hoistHomeIdentity(html) {
  const hoisted = [];
  let next = html.replace(/<meta\b[^>]*\bname="keywords"[^>]*>/g, (tag) => {
    hoisted.push(tag);
    return "";
  });
  next = next.replace(
    /<script\b[^>]*\btype="application\/ld\+json"[^>]*>[\s\S]*?<\/script>/g,
    (tag) => {
      hoisted.push(tag);
      return "";
    },
  );
  if (hoisted.length > 0 && next.includes("</head>")) {
    next = next.replace("</head>", `${hoisted.join("")}</head>`);
  }
  return next;
}
