(() => {

  /* ---------- ASCII wordmark ---------- */
  const L = {
    B:["██████╗ ","██╔══██╗","██████╔╝","██╔══██╗","██████╔╝","╚═════╝ "],
    E:["███████╗","██╔════╝","█████╗  ","██╔══╝  ","███████╗","╚══════╝"],
    N:["███╗   ██╗","████╗  ██║","██╔██╗ ██║","██║╚██╗██║","██║ ╚████║","╚═╝  ╚═══╝"],
    G:[" ██████╗ ","██╔════╝ ","██║  ███╗","██║   ██║","╚██████╔╝"," ╚═════╝ "],
    K:["██╗  ██╗","██║ ██╔╝","█████╔╝ ","██╔═██╗ ","██║  ██╗","╚═╝  ╚═╝"],
    L:["██╗     ","██║     ","██║     ","██║     ","███████╗","╚══════╝"]
  };
  const word = "BENGKEL".split("");
  document.getElementById('ascii').textContent =
    [0,1,2,3,4,5].map(r => word.map(c => L[c][r]).join("")).join("\n");

  // The landscape starts in the space beside (or below) the introduction.
  // A fixed Bayer pattern quantises the light. Only the mist changes between frames.
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const threshold = [0,32,8,40,2,34,10,42,48,16,56,24,50,18,58,26,12,44,4,36,14,46,6,38,60,28,52,20,62,30,54,22,3,35,11,43,1,33,9,41,51,19,59,27,49,17,57,25,15,47,7,39,13,45,5,37,63,31,55,23,61,29,53,21].map(v => (v + .5) / 64);
  const palette = ['ffffff','e5efff','acd3ff','68dbcd','5a98fb','345fff','2346bb','142d73']
    .map(hex => [0,2,4].map(i => parseInt(hex.slice(i,i+2),16)));
  const clamp = x => Math.max(0,Math.min(1,x));
  const smooth = x => clamp(x)**2 * (3-2*clamp(x));
  function hash(i) {
    let n = Math.imul(i ^ 515, 0x45d9f3b);
    n = Math.imul(n ^ n >>> 16, 0x45d9f3b);
    return ((n ^ n >>> 16) >>> 0) / 4294967296;
  }
  function noise(x) {
    const i = Math.floor(x);
    return hash(i) + (hash(i+1) - hash(i))*smooth(x-i);
  }
  function ridge(x) {
    return (noise(x*6)-.5)*.16 + (noise(x*17)-.5)*.07 +
      (noise(x*52)-.5)*.032 + (noise(x*144)-.5)*.017 + (noise(x*391)-.5)*.009;
  }
  // Small details are drawn once, on the same grid as the ridges. The numbers
  // are indices into the landscape palette. Fractional tones share its dither.
  function shophouse(set, hill, x, y) {
    // Two pixels per architectural unit leave room for the lettering and tiles.
    function rect(dx,dy,w,h,ink) {
      for(let i=0;i<2*w;i++)for(let j=0;j<2*h;j++)set(x+2*dx+i,y+2*dy+j,ink);
    }
    function stamp(dx,dy,rows) {
      rows.forEach((line,j)=>{
        for(let i=0;i<line.length;i++)if(line[i]!=='.')rect(dx+i,dy+j,1,1,+line[i]);
      });
    }
    function palm(offset, height, lean) {
      const base=hill(x+offset);
      for(let t=0;t<height;t++){
        const u=t/height, trunk=x+offset+Math.round(lean*u*(2-u));
        for(let i=0;i<6-3*u;i++)set(trunk+i,base-t,i===0?4:t%6?7:6);
      }
      const tip=x+offset+lean;
      for(const [dx,dy,arc] of [[-35,3,10],[34,6,11],[15,-17,5],[-20,-12,5],[-23,22,8],[22,27,10],[-6,24,4]]) {
        for(let i=0;i<=32;i++){
          const u=i/32,px=tip+Math.round(dx*u),py=base-height+Math.round(dy*u-4*arc*u*(1-u));
          const fringe=(3+7*hash(i+dx))*Math.sin(Math.PI*u);
          for(let k=0;k<=fringe;k++){
            const end=px+Math.round(dx*k*.011);
            set(end,py+k,k<1?4.5:k<3?6:7);
            if(k<4)set(end+1,py+k,6.8);
          }
        }
      }
    }
    palm(84,100,10);
    palm(-79,56,-9);
    palm(115,63,10);
    // A side wall, stepped parapet and three arched shuttered windows.
    for(let i=0;i<12;i++){
      const drop=Math.floor(i/2);
      rect(18+i,-41+drop,1,41-drop,6.4);
      if(i%4<2)rect(18+i,-36+drop,1,11,7);
      rect(18+i,-18+drop,1,14-drop,7);
      rect(18+i,-43+drop,1,2,7);
      rect(18+i,-drop,1,1+drop,7);
    }
    rect(-20,-41,40,42,7);
    rect(-19,-41,38,21,.45);
    for(const dx of [-19,-7,4,16])rect(dx,-40,1,19,1.8);
    rect(-21,-43,42,3,7);
    rect(-20,-42,40,1,0);
    stamp(-8,-48,[
      '......77777......',
      '....771111177....',
      '...7111767117....',
      '..711176367117...',
      '77111117671111777',
      '11111111111111111'
    ]);
    for(const dx of [-16,-5,6]){
      stamp(dx,-38,[
        '...7777...','..711117..','.71777717.','7177007717',
        '7177777717','7777777777','7366373667','7377373777',
        '7366373667','7377373777','7366373667','7377373777',
        '7366373667','7777777777','0111111111'
      ]);
    }
    // Painted fascia with a 5 × 7 pixel sign.
    rect(-21,-24,42,6,7);
    rect(-20,-23.5,40,.5,4);
    rect(-20,-18.5,40,.5,4);
    const letters = {
      B:[30,17,17,30,17,17,30], E:[31,16,16,30,16,16,31],
      N:[17,25,25,21,19,19,17], G:[14,17,16,23,17,17,14],
      K:[17,18,20,24,20,18,17], L:[16,16,16,16,16,16,31]
    };
    word.forEach((letter,n)=>letters[letter].forEach((bits,j)=>{
      for(let i=0;i<5;i++)if(bits&(16>>i))set(x-26+n*8+i,y-45+j,0);
    }));
    for(const dx of [-34,34]){
      for(let i=-2;i<=2;i++){set(x+dx+i,y-42,3);set(x+dx,y-42+i,3)}
    }
    // Recessed door, shop windows and scalloped striped awning.
    for(const dx of [-17,6]){
      rect(dx,-12,11,9,6);
      for(const a of [1,6]) {
        rect(dx+a,-11,4,5,3);
        rect(dx+a,-11,4,1,1);
        for(let i=0;i<6;i++)set(x+(dx+a)*2+i,y-15-i,0);
      }
      rect(dx,-5,11,1,7);rect(dx,-4,11,1,3);
    }
    for(const dx of [-4,1])rect(dx,-12,3,10,2.7);
    for(const dx of [-19,-6,5,18])rect(dx,-14,1,14,1);
    for(let i=0;i<10;i++){
      const dx=-20+i*4;
      rect(dx,-19,4,5,i%2?5.25:0);
      rect(dx,-14,4,1,i%2?6:1);
      rect(dx+1,-13,2,1,i%2?6:1);
    }
    rect(-7,-1,14,2,1);rect(-10,1,20,1,5);rect(-9,2,18,1,2);
    rect(-8,3,16,.5,6);
    for(const dx of [-23,17]){
      rect(dx,-4,5,4,7);
      rect(dx,-4,4,1,1);
      stamp(dx,-9,['3...4','64.34','35356','.6464','..36.']);
    }
    rect(19,-27,14,1,7);
    rect(29,-26,1,3,7);
    stamp(24,-24,[
      '77777777777','70000000007','70050500007','70000000007',
      '70777777007','70777770707','70777777007','70077700007',
      '70000000007','77777777777'
    ]);
  }

  function landscape(canvas, footer = false) {
    const ctx = canvas.getContext('2d',{alpha:false});
    if(!ctx)return;
    // WebKit can measure the default 300 × 150 canvas before styles arrive.
    // Wait for the full-width layout so a stretched image never covers the text.
    canvas.style.visibility = 'hidden';
    let w, h, image, glow, depth, waves, frame, timer, isVisible = false, paused = false;
    function build() {
      const {width,height} = canvas.getBoundingClientRect();
      if(!width || !height || getComputedStyle(canvas).position!=='absolute')return;
      const small = width <= 760;
      const px = footer ? Math.max(2.5,width/900) :
        small ? Math.min(1.8,width/268) : Math.max(1.5,Math.min(width/510,2.7));
      const cols = Math.round(width/px), rows = Math.round(height/px);
      if(!cols || !rows || (w===cols && h===rows))return;
      canvas.width = w = cols;
      canvas.height = h = rows;
      image = ctx.createImageData(w,h);
      waves = new Float32Array(w);
      glow = new Float32Array(w*h);
      depth = new Float32Array(w*h);
      const hero = canvas.parentElement;
      // On large screens the mountains continue behind the sample window.
      const line = footer ? h*.85 : Math.round(h*hero.getBoundingClientRect().height/height);
      // A fixed-size sprite sits on a responsive hill, away from the text.
      const scene=hero.querySelector('.scenery');
      const span=scene ? scene.offsetWidth*w/width : w;
      const shop=scene ? Math.round(scene.offsetLeft*w/width + span*(small ? .52 : .5)) : 0;
      const horizon=scene ? scene.offsetTop*h/height : 0;
      const rise=line-horizon;
      const ground=Math.round(horizon+rise*(small ? .77 : .65));
      const radius=footer ? Math.min(line*.108,w*.042) : Math.round(Math.min(span*.15,small ? 24 : 31));
      const cx=footer ? w*.22 : shop-Math.max(69,span*(small ? .34 : .4));
      const cy=footer ? line*.625 : ground-(small ? 94 : 100);
      function hill(i) {
        const dx=i-shop, side=Math.max(0,Math.abs(dx)-47);
        return ground + Math.round(dx<0 ? side*(.54+ridge(18+i/w)) : -side*(.115+ridge(2+i/w)));
      }
      const gain = footer ? .91 : 1.1;
      const clouds = Array.from({length:h},(_,j)=>noise(j*.14+6)*.32+noise(j*.041)*.56);
      for(let i=0;i<w;i++){
        const x=i/w, side=Math.abs(2*x-1);
        const edge = smooth((side - (small ? .53 : .31)) / (small ? .47 : .61));
        const margin=scene ? smooth((i-shop+span*.79)/(span*.53)) : 0;
        const bank=footer ? h : hill(i);
        const valley = 1 - side**1.5;
        const slopes = Array.from({length:6},(_,k)=>{
          const u = x + k*4.23 + (footer?50:22);
          const peak = .088 * Math.sin(13*u) + .06 * Math.cos(24*u);
          if(footer)return line*(.39 + valley*.68 + .135*k + peak + ridge(u) + (x > .5 ? .02 : 0));
          const crest=.34+.28*valley+.095*k+peak+ridge(u);
          return horizon+rise*crest;
        });
        for(let j=0;j<h;j++){
          const y=(j-horizon)/rise, n=j*w+i;
          const r=Math.hypot(i-cx,j-cy)/radius;
          const ray = Math.exp(-r*.65)*(footer ? 2.1 : 2.5);
          const stripe = clouds[j] - .42 + .28*(noise(i*.012+j*.075)-.5);
          let value;
          if(footer) {
            const mist = Math.max(0,stripe) * (1.15+noise(j*.005)*.95);
            value = (.14 + smooth(y*1.2)*2.55 + mist) * (.44+.56*edge) + ray;
          } else {
            value=.65+smooth((y+.27)/.83)*1.45 + stripe*.66 + ray*.45;
          }
          let drift= .17;
          for (let k=0;k<slopes.length;k++) {
            const dy=(j-slopes[k])/rise;
            if(dy<0)continue;
            const haze=smooth(dy*5);
            // Darker foreground ridges alternate with lighter banks of mist.
            value = 3.35 + k*.89 - haze*1.85 + .32*ray +
              (noise(x*15+j*.017+k*20)-.5)*.75 + stripe*.56;
            drift=haze*.22;
          }
          if(j>=bank) {
            const drop=j-bank;
            value=6.5-smooth(drop/19)*2.9 + smooth(drop/80)*1.5 + stripe*.85 -
              noise(i*.05+j*.04)*.7 + .25*Math.sin((i+j)*.14);
          }
          let mask;
          if(footer) {
            mask=smooth((y-.08)/.5)*(edge+(1-edge)*smooth((y-.69)/.56)*.76)*smooth((1-j/h)*4);
          } else {
            // Let the near ridges meet the page edge. Reserve white sky for copy.
            mask=small ? smooth(y/.4) :
              Math.max(margin*smooth((y+.32)/.62), smooth((y-.79+side*.025)/.21));
          }
          glow[n]=value*mask*gain;
          depth[n]=drift*mask*gain;
        }
      }
      // Draw the scenery once. Opaque sprite pixels stay still when the mist moves.
      if(!footer) {
        const set=(x,y,ink)=>{
          if(x<0||x>=w||y<0||y>=h)return;
          const n=y*w+x;
          glow[n]=ink;depth[n]=0;
        };
        // Pixel clouds, with level bases and a thin bank of drifting mist.
        function cloud(x,y,size) {
          for(let i=-size;i<=size;i++){
            const offset=i/size;
            const top=size*(.26*Math.sqrt(1-offset*offset)+.12*ridge(12+offset)+
              .12*Math.sin(11*offset+3)*Math.cos(offset*1.5)+.03*noise(i*.3));
            for(let j=0;j<top;j++)set(x+i,y-j,j>top-2?0:.75-.8*j/top);
            if(i<.74*size)set(x+i+7,y+3,.45);
          }
        }
        cloud(shop+88,ground-76,44);
        cloud(shop+52,ground-108,25);
        cloud(shop-66,ground-56,24);
        // A cool sun and narrow wisps of cloud set back behind the palms.
        const sx=Math.round(cx),sy=Math.round(cy),r=Math.round(radius);
        for(let j=-r;j<=r;j++){
          const dx=Math.round(Math.sqrt(r*r-j*j));
          for(let i=-dx;i<=dx;i++)set(sx+i,sy+j,3.6-.72*j/radius);
        }
        for(const [x0,dy,len] of [[-1.5,.22,.95],[-1.8,.30,1.5],[.55,-.34,1],[.40,-.26,1.6]]){
          for(let i=0;i<r*len;i++)set(sx+Math.round(r*x0)+i,sy+Math.round(r*dy),.55);
        }
        // Distant birds in the clear sky.
        const flock=small ? [[-r+8,-r-1],[-r+16,-r-5],[-r+28,-r-8]]
          : [[-r+4,-r-1],[-r+15,-r-8],[-r+29,-r-12]];
        for(const [dx,dy] of flock) {
          const x=Math.round(cx)+dx,y=Math.round(cy)+dy;
          for(let i=-3;i<=3;i++)set(x+i,y+Math.max(0,2-Math.abs(i)),6);
        }
        // Layered shrubs along the ridge, with small bright leaf clusters.
        function hedge(i,base,height,ink) {
          for(let k=0;k<height;k++){
            const leaf=hash(i+Math.floor(k/2)*349);
            set(i,base-k,ink+leaf*.9-(k>height-4?1.6:0));
          }
        }
        for(let i=0;i<w;i++){
          const d=i-shop;
          if(d>-45&&d<54)continue;
          const ht=3+noise(i*.11)*9+noise(i*.031)*14+hash(i)*4;
          hedge(i,hill(i),ht,5.9);
        }
        // Follow the slope down from the door. Widen the path on bends.
        const length=line-ground;
        const swing=Math.min(span*1.1,length*2.3);
        for(let j=ground;j<line;j++) {
          const t=(j-ground)/length;
          const bend=shop + (Math.sin(t*7)*.135 - t*.30)*swing;
          const slope=(Math.cos(t*7)*.945 - .30)*swing/length;
          const half=(6+10*t)*Math.hypot(1,slope*.45);
          for(let i=Math.ceil(bend-half);i<=bend+half;i++){
            if(j<hill(i))continue;
            const edge=Math.abs(i-bend)/half;
            set(i,j,edge>.91?5.6:.5+edge*.8+t+noise(i*.06+j*.1)*.55);
          }
        }
        // Cropped foliage frames the valley without crossing the path.
        for(let i=0;i<w;i++){
          const edge=Math.abs(i/w-.5)*2;
          const bank=smooth((edge-.4)/.6)*(rise*.15+noise(i*.019)*15);
          const base=small ? line-1 : line+Math.round((h-line)*(.24+noise(i*.018)*.16));
          hedge(i,base,bank*(.75+.45*noise(i*.15))+hash(i)*3,6.5);
        }
        shophouse(set,hill,shop,ground);
        // The front ridge fades back to paper beside the window.
        if(line<h){
          for(let j=line;j<h;j++){
            const fade=smooth((h-j)/(h-line)*1.22);
            for(let i=0;i<w;i++){
              glow[j*w+i]*=fade;
              depth[j*w+i]*=fade;
            }
          }
        }
      }
      paint(0);
      canvas.style.visibility = '';
    }
    function paint(t) {
      if(!image)return;
      const data=image.data;
      const phase = t * .00038;
      for(let i=0;i<w;i++)waves[i]=Math.sin(i*.03+phase)*.64+Math.cos(i*.013-phase)*.36;
      for(let j=0;j<h;j++){
        const band = Math.sin(j*.14-phase*1.35);
        for(let i=0;i<w;i++){
          const n=j*w+i, v=glow[n]+depth[n]*waves[i]*band;
          const k=Math.max(0,Math.min(palette.length-1,Math.floor(v+threshold[(j&7)*8+(i&7)])));
          const c=palette[k];
          data[4*n]=c[0];data[4*n+1]=c[1];data[4*n+2]=c[2];data[4*n+3]=255;
        }
      }
      ctx.putImageData(image,0,0);
    }
    function sync(){
      clearInterval(timer);
      if(motion.matches){paint(0);return}
      if(isVisible&&!paused&&!document.hidden)timer=setInterval(()=>paint(performance.now()),125);
    }
    const size=()=>{cancelAnimationFrame(frame);frame=requestAnimationFrame(build)};
    new ResizeObserver(size).observe(canvas);
    new IntersectionObserver(([entry])=>{isVisible=entry.isIntersecting;sync()}).observe(canvas);
    document.addEventListener('visibilitychange',sync);
    motion.addEventListener('change',sync);
    build();
    return (value)=>{paused=value;sync()};
  }
  const fields=[landscape(document.querySelector('#heroDither')),landscape(document.querySelector('#ctaDither'),true)];


  const steps=document.querySelectorAll('[data-step]');
  const scenes=document.querySelectorAll('[data-scene]');
  steps.forEach(btn=>btn.addEventListener('click',()=>{
    for(const b of steps)b.setAttribute('aria-pressed',String(btn===b));
    for(const scene of scenes)scene.hidden=scene.dataset.scene!==btn.dataset.step;
  }));
  const toggle=document.querySelector('.menu-toggle'),links=document.querySelector('.links');
  const menu=open=>{toggle.setAttribute('aria-expanded',String(open));links.classList.toggle('open',open)};
  document.addEventListener('click',e=>menu(toggle.contains(e.target)&&!links.classList.contains('open')));
  document.addEventListener('keydown',e=>{
    if(e.key==='Escape'&&links.classList.contains('open')){menu(false);toggle.focus()}
  });
  const themes=document.querySelector('.site-themes');
  if (window.BengkelTheme?.open) {
    themes.hidden=false;
    themes.addEventListener('click',()=>{
      // On a phone, focus goes back to the visible menu trigger when the dialog closes.
      if (links.classList.contains('open')) {
        menu(false);
        toggle.focus();
      }
      window.BengkelTheme.open();
    });
  }
  const pause=document.querySelector('.motion');
  pause.addEventListener('click',()=>{
    const off=pause.getAttribute('aria-pressed')!=='true';
    pause.setAttribute('aria-pressed',String(off));
    pause.textContent=off?'Play motion':'Pause motion';
    for(const f of fields)f?.(off);
  });
})();
