# poornimajagannath.github.io

Personal site built with [Blume](https://useblume.dev/) 1.3.

## Develop

Requires Node.js 22.19+.

```bash
npm install
npm run dev
```

## Publish to GitHub Pages

Builds with Blume and syncs `dist/` to the repo root (the user Pages site):

```bash
npm run publish:site
git add -A && git commit -m "Rebuild site" && git push
```

Source lives in `content/`, `pages/`, `blume.config.ts`, and `theme.css`.

## Vercel copy (Markdown for agents)

The same site is also deployed to Vercel, which can answer `Accept: text/markdown`
(GitHub Pages cannot). `npm run build:vercel` copies the built site into `vercel-out/`,
points absolute URLs at the Vercel address, adds `404.md`, and rewrites `vercel.json`.

- Browsers get HTML. A request with `Accept: text/markdown` gets the page's `.md` file
  (`Content-Type: text/markdown`, `Vary: Accept`).
- Unknown paths return a 404 whose body is Markdown when Markdown is asked for, HTML otherwise.
- `vercel.json` is generated; `npm test` fails if it is out of date.
- Nothing here changes the GitHub Pages site.

### Moving visitors from github.io later (not set up)

GitHub Pages cannot redirect on its own. When Poornima decides, the options are a
`<meta http-equiv="refresh">` plus `<link rel="canonical">` in the Pages HTML pointing at the
Vercel address, or a small `404.html`/`index.html` script redirect. Either needs a change to the
Pages site, so it is left for a separate PR.
