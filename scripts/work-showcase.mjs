// Keep the authored headings, summaries and deep links in the static index.
export function showcase(html) {
  const labels = ['Developer platform','AI & developer tools','People & strategy'];
  const art = ['sandbox','assistant','team'];
  const rows = [...html.matchAll(/<h2 id="([^"]+)"><a href="([^"]+)">([^<]+)<\/a><\/h2>\s*<p>([^<]+)<\/p>/g)];
  if(rows.length !== labels.length) throw Error('Check the Work index headings and summaries');
  const cards = rows.map(([,id,href,title,summary],i)=>`
    <a class="story" href="${href}" id="${id}" aria-labelledby="title-${i}">
      <img src="/assets/work-${art[i]}.svg" alt="">
      <div class="copy">
        <small>0${i+1}　/　${labels[i]}</small>
        <h2 id="title-${i}">${title}</h2>
        <p>${summary}</p>
        <span>Read case study <b aria-hidden="true">→</b></span>
      </div>
    </a>`).join('');
  return `<div class="showcase">
    <div class="intro"><h1>Selected <em>work</em></h1>
    <p>I lead the product team behind developer experience at Visa Acceptance Platform. Here are three decisions that shaped our work.</p></div>
    <div class="stories">${cards}</div></div>`;
}
