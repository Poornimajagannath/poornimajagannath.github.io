(() => {
  const hero = document.querySelector('header');
  const canvas = hero.querySelector('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const button = hero.querySelector('button');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const portrait = matchMedia('(max-aspect-ratio:11/10)');
  const compact = matchMedia('(max-width:760px),(max-height:520px) and (max-width:960px)');
  const random = () => Math.random();
  const petals = Array.from({length: 22}, () => ({
    x: random(), z: random(), phase: random()*6.28, offset: random()
  }));
  const lights = Array.from({length: 150}, () => ({
    x: random(), y: random(), phase: random()*6.28, size: random()
  }));
  let width, height, visible = false, paused = false, frame, last = 0, time = 0;
  const {sin, cos, PI} = Math;

  function paint(t) {
    const mobile = portrait.matches;
    const water = compact.matches ? height : height * (mobile ? .923 : .785);
    ctx.clearRect(0, 0, width, height);
    // A broad shaft of warm light crosses the left wall.
    const x = width*(.21+.13*sin(.42*t));
    const sun = ctx.createLinearGradient(x,0,x-width*.37,height*.34);
    sun.addColorStop(0,'#fff7cf00');
    sun.addColorStop(.48,'#ffefc730');
    sun.addColorStop(1,'#fff7cf00');
    ctx.fillStyle = sun;
    ctx.fillRect(0,0,width,water);
    // Short horizontal highlights drift in bands, longer toward the viewer.
    ctx.fillStyle = '#fff6d7';
    if (!compact.matches) for (const l of lights) {
      const wave = t*(1.6+l.size)+l.phase;
      const length = (2+13*l.size)*(1+l.y)*Math.min(1,width/850);
      ctx.globalAlpha = .72*Math.pow((1+sin(wave))*.5,4);
      ctx.beginPath();
      ctx.ellipse(l.x*width+length*cos(wave*.55), water+l.y*(height-water)+1.8*sin(wave),
        length*(.65+.34*sin(wave)), .45+l.y*.75, 0, 0, 2*PI);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    for (const p of petals.slice(0, compact.matches ? 7 : mobile ? 11 : 22)) {
      const fall = (p.offset + t*(.043+.046*p.z))%1;
      const angle = p.phase + t*(1.3+p.z);
      const y = (water+20)*fall-15;
      const x = width*((p.x+fall*.18+.033*sin(angle*.65))%1);
      // Leave the central text clear.
      const edge = Math.min(1, Math.max(0,(Math.abs(x/width-.5)-.22)*9));
      const opacity = compact.matches
        ? Math.max(0,Math.min(1,(Math.abs(x/width-.5)-.32)*9,(y-64)/30))
        : mobile && fall>.66 ? 1 : edge;
      if(!opacity) continue;
      const size = (4+10*p.z)*(mobile ? .65 : 1);
      ctx.save();
      ctx.translate(x,y);
      ctx.rotate(.65*sin(angle)+p.phase+fall*PI);
      ctx.scale(size,size*(.25+.75*Math.abs(cos(angle))));
      ctx.globalAlpha = opacity*Math.min(1,fall*10,(1-fall)*13);
      const tint=ctx.createLinearGradient(-1,0,1,0);
      tint.addColorStop(0,'#ce4e73');
      tint.addColorStop(.55,'#ffabbe');
      tint.addColorStop(1,'#fff6ee');
      ctx.fillStyle=tint;
      ctx.beginPath();
      ctx.moveTo(-1,0);
      ctx.bezierCurveTo(-.3,-.58,.9,-.9,.92,-.09);
      ctx.bezierCurveTo(1,.52,.05,.85,-1,0);
      ctx.fill();
      ctx.restore();
    }
  }

  function tick(now) {
    frame = requestAnimationFrame(tick);
    if (now-last < 32) return;
    time += Math.min(now-last,70)/1000;
    last = now;
    paint(time);
  }
  function sync() {
    cancelAnimationFrame(frame);
    canvas.hidden = button.hidden = reduced.matches;
    button.setAttribute('aria-label',paused?'Play banner animation':'Pause banner animation');
    button.classList.toggle('paused',paused);
    if (!paused && !document.hidden && visible && !reduced.matches) frame=requestAnimationFrame(tick);
  }
  button.onclick = () => {paused=!paused; sync()};
  reduced.addEventListener('change',sync);
  document.addEventListener('visibilitychange',sync);
  new ResizeObserver(() => {
    width=hero.clientWidth;
    height=hero.clientHeight;
    const ratio=Math.min(devicePixelRatio,1.5);
    canvas.width=width*ratio;
    canvas.height=height*ratio;
    ctx.setTransform(ratio,0,0,ratio,0,0);
    if (!reduced.matches) paint(time);
  }).observe(hero);
  new IntersectionObserver(([entry])=>{visible=entry.isIntersecting;sync()}).observe(hero);
  sync();
})();
