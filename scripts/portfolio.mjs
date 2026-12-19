import {execFileSync} from 'node:child_process';
import {existsSync} from 'node:fs';
import {showcase} from "./work-showcase.mjs";
import {readFileSync as read, writeFileSync as write} from 'node:fs';
import {join} from 'node:path';

function lastModified(url) {
  const repo = join(import.meta.dirname, '..');
  const route = new URL(url).pathname.slice(1, -1);
  const index = `content/${route}/index.mdx`;
  const source = !route ? 'pages/index.astro' :
    existsSync(join(repo, index)) ? index : `content/${route}.mdx`;
  const date = execFileSync('git', ['log', '-1', '--format=%cs', '--', source],
    {cwd: repo, encoding: 'utf8'}).trim();
  if (!date) throw Error('No Git history for ' + source);
  return date;
}

export function renderPortfolio(root) {
  cleanIndexes(root);
  const base='https://poornimajagannath.vercel.app/';
  const name='Poornima Jagannath';
  const home=read(join(root,'index.html'),'utf8');
  const nav=home.match(/<nav\b[^>]*>[\s\S]*?<\/nav>/)[0].replace('href="#"','href="/"').replace('href="#work"','href="/work/"');
  const footer=home.match(/<footer>[\s\S]*?<\/footer>/)[0];
  const map=join(root,'sitemap.xml');
  const aliases = { 'building/':'lab/', 'projects/':'lab/#daily-learning-cards', 'connect/':'contact/' };
  const demo = read(join(import.meta.dirname,'demo.html'),'utf8');
  let xml=read(map,'utf8').replace(/([^/])<\/loc>/g,'$1/</loc>');
  for(const [old,to] of Object.entries(aliases)){
    xml=xml.replace('<url><loc>'+base+old+'</loc></url>','');
    write(join(root,old,'index.html'), `<!doctype html><html lang="en"><head><title>Page moved</title>
<link rel="canonical" href="${base}${to.split('#')[0]}"><meta http-equiv="refresh" content="0;url=/${to}"></head>
<body><a href="/${to}">Continue to ${to.split('/')[0]}</a></body></html>`);
  }
  xml = xml.replace(/<loc>([^<]+)<\/loc>/g,
    (loc, url) => `${loc}<lastmod>${lastModified(url)}</lastmod>`);
  write(map,xml.replace(/^ +$/gm,''));
  for(const [,url] of xml.matchAll(/<loc>([^<]+)<\/loc>/g)){
    const path=new URL(url).pathname.slice(1);
    if(!path) continue;
    const file=join(root,path,'index.html');
    const html=read(file,'utf8');
    let body=html.match(/<article\b[^>]*>([\s\S]*?)<\/article>/)?.[1];
    if(!body) throw Error('Missing article '+path);
    if(path==='lab/') body=body.replace(/<h2/,demo+'<h2');
    const title=body.match(/<h1[^>]*>(.*?)<\/h1>/s)[1].replace(/<[^>]*>/g,'');
    if(path==='work/') body=showcase(body);
    const description=html.match(/<meta name="description" content="([^"]*)"/)[1];
    const group=path.split('/')[0];
    const nested=path.split('/').length>2;
    const label={writing:'Writing',building:'Writing',lab:'Lab',work:'Selected work'}[group];
    const type=nested?'Article':group==='about'?'ProfilePage':label?'CollectionPage':'WebPage';
    const person={'@type':'Person','@id':base+'#poornima',name,url:base};
    const data={'@context':'https://schema.org','@type':type,url,name:title,description,author:person,
      ...(nested?{headline:title,mainEntityOfPage:url}:{}),...(group==='about'?{mainEntity:person}:{})};
    const feedback=html.match(/<section aria-label="Was this page helpful\?"[\s\S]*?<\/section>/)?.[0]||'';
    const script=html.match(/<script[^>]+src="\/_astro\/PageFeedback[^>]*><\/script>/)?.[0]||'';
    const back=nested?'<a href="/'+(group==='building'?'writing':group)+'/">← '+label+'</a>':'<a href="/">← Poornima Jagannath</a>';
    const lab=path==='work/agent-ready-docs/'?'<p><a href="/lab/#guide-demo">Try the interactive payment documentation example</a></p>':'';
    write(file,`<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title} | ${name}</title><meta name="description" content="${description}">
<link rel="canonical" href="${url}"><link rel="icon" href="/favicon.svg">
<link rel="alternate" type="text/markdown" href="/${path.slice(0,-1)}.md">
<meta property="og:title" content="${title} | ${name}"><meta property="og:description" content="${description}">
<meta property="og:type" content="${nested?'article':'website'}"><meta property="og:url" content="${url}">
<meta property="og:image" content="${base}assets/rose-arch.webp">
<script type="application/ld+json">${JSON.stringify(data).replaceAll('<','\\u003c')}</script>
<link rel="stylesheet" href="/assets/reading.css">${path==='work/'?'<link rel="stylesheet" href="/assets/work.css">':''}</head><body>
<header>${nav}<div>${back}</div></header>
<main><article data-section="${group}">${body}${lab}</article>${feedback}${script}</main>${footer}
<script src="/assets/posthog-config.js"></script><script src="/assets/posthog-loader.js"></script><script src="/assets/portfolio-events.js"></script></body></html>`);
  }
}

// Exclude legacy landing pages from machine-readable discovery indexes.
export function cleanIndexes(root) {
  for(const name of ['llms.txt','index.md','index.mdx','llms-full.txt']){
    const file=join(root,name);
    const text=read(file,'utf8')
      .replace(/^# (Lab|Contact)\nSource: [^\n]+\n\n\[Continue to (lab|contact)\].*\n\n/gm,'')
      .replace(/^## (Projects|Say hello)\n\n- .*This page has moved\.\n\n/gm,'')
      .replace(/^- .*This page has moved\.\n/gm,'');
    write(file,text);
  }
}
