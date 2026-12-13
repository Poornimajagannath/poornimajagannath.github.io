import {readFileSync as read, writeFileSync as write} from 'node:fs';
import {join} from 'node:path';

export function renderPortfolio(root) {
  const base='https://poornimajagannath.github.io/';
  const name='Poornima Jagannath';
  const home=read(join(root,'index.html'),'utf8');
  const nav=home.match(/<nav\b[^>]*>[\s\S]*?<\/nav>/)[0].replace('href="#"','href="/"').replace('href="#work"','href="/work/"');
  const footer=home.match(/<footer>[\s\S]*?<\/footer>/)[0];
  const map=join(root,'sitemap.xml');
  const xml=read(map,'utf8').replace(/([^/])<\/loc>/g,'$1/</loc>');
  write(map,xml);
  for(const [,url] of xml.matchAll(/<loc>([^<]+)<\/loc>/g)){
    const path=new URL(url).pathname.slice(1);
    if(!path) continue;
    const file=join(root,path,'index.html');
    const html=read(file,'utf8');
    const body=html.match(/<article\b[^>]*>([\s\S]*?)<\/article>/)?.[1];
    if(!body) throw Error('Missing article '+path);
    const title=body.match(/<h1[^>]*>(.*?)<\/h1>/s)[1].replace(/<[^>]*>/g,'');
    const description=html.match(/<meta name="description" content="([^"]*)"/)[1];
    const group=path.split('/')[0];
    const nested=path.split('/').length>2;
    const label={writing:'Writing',building:'Building',work:'Selected work'}[group];
    const type=nested?'Article':group==='about'?'ProfilePage':label?'CollectionPage':'WebPage';
    const person={'@type':'Person','@id':base+'#poornima',name,url:base};
    const data={'@context':'https://schema.org','@type':type,url,name:title,description,author:person,
      ...(nested?{headline:title,mainEntityOfPage:url}:{}),...(group==='about'?{mainEntity:person}:{})};
    const feedback=html.match(/<section aria-label="Was this page helpful\?"[\s\S]*?<\/section>/)?.[0]||'';
    const script=html.match(/<script[^>]+src="\/_astro\/PageFeedback[^>]*><\/script>/)?.[0]||'';
    const back=nested?'<a href="/'+group+'/">← '+label+'</a>':'<a href="/">← Poornima Jagannath</a>';
    const lab=path==='work/agent-ready-docs/'?'<p><a href="/#lab">Try the interactive payment documentation example</a></p>':'';
    write(file,`<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title} | ${name}</title><meta name="description" content="${description}">
<link rel="canonical" href="${url}"><link rel="icon" href="/favicon.svg">
<link rel="alternate" type="text/markdown" href="/${path.slice(0,-1)}.md">
<meta property="og:title" content="${title} | ${name}"><meta property="og:description" content="${description}">
<meta property="og:type" content="${nested?'article':'website'}"><meta property="og:url" content="${url}">
<meta property="og:image" content="${base}assets/rose-arch.webp">
<script type="application/ld+json">${JSON.stringify(data).replaceAll('<','\\u003c')}</script>
<link rel="stylesheet" href="/assets/reading.css"></head><body>
<header>${nav}<div>${back}</div></header>
<main><article>${body}${lab}</article>${feedback}${script}</main>${footer}
<script src="/assets/posthog-config.js"></script><script src="/assets/posthog-loader.js"></script></body></html>`);
  }
}
