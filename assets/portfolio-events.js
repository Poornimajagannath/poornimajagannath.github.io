(() => {
  const page = location.pathname.replace(/\/$/, '') || '/';
  const track = (event, properties = {}) => {
    if (new URLSearchParams(location.search).get('utm_source') === 'portfolio_qa') return;
    window.posthog?.capture?.(event, { page, ...properties });
  };
  const study = page.startsWith('/work/');
  const essay = /^\/(writing|building)\//.test(page);
  if (page === '/') track('portfolio_home_viewed');
  if (page === '/work') track('work_viewed');
  if (page === '/lab') track('lab_viewed');
  if (page === '/contact') track('contact_viewed');
  if (study || essay) {
    const kind = study ? 'case_study' : 'essay';
    track(kind + '_viewed');
    const article = document.querySelector('main article');
    const seen = new Set();
    function measure() {
      if (document.hidden || !article) return;
      const { top, height } = article.getBoundingClientRect();
      for (const depth of [50, 90]) {
        if (height && (innerHeight - top) / height >= depth / 100 && !seen.has(depth)) {
          seen.add(depth);
          track(kind + (depth === 50 ? '_halfway' : '_end_reached'), { depth });
        }
      }
    }
    window.addEventListener('scroll', measure, {passive:true});
    window.addEventListener('resize', measure);
    document.addEventListener('visibilitychange', measure);
    measure();
  }
  document.addEventListener('click', event => {
    const link = event.target.closest('a');
    if (!link) return;
    if (link.hostname === 'www.linkedin.com' && link.pathname.startsWith('/in/poornima-j'))
      track('linkedin_clicked', { placement:link.closest('footer') ? 'footer' : 'body' });
    if (page === '/lab' && link.closest('article') && link.hostname === 'github.com')
      track('lab_repository_clicked', { project:link.pathname.split('/').pop() });
  });

const buttons=document.querySelectorAll('#guide-demo button'),guide=document.querySelector('#guide'),result=document.querySelector('#result');
if(!guide)return;
const original=[guide.innerHTML,result.innerHTML];
buttons.forEach((button,i)=>button.onclick=()=>{
if(button.getAttribute("aria-pressed")==="true")return;
track("lab_guide_changed",{version:i?"revised":"first"});
buttons.forEach(b=>b.setAttribute('aria-pressed',String(b===button)));
guide.innerHTML=i?'For USD, send the amount in cents. For $12.50 use<br><code>{"amount":1250,"currency":"USD"}</code>':original[0];
result.innerHTML=i?'Check for <code>status: "authorized"</code> in the response. Now you know both the input and the success condition.':original[1];
});
})();
