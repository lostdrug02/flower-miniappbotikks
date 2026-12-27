(() => {
  const canvas = document.getElementById("rose");
  const ctx = canvas.getContext("2d");
  const giftBtn = document.getElementById("gift");
  const scatterBtn = document.getElementById("scatter");
  const title = document.getElementById("recipient");
  const note = document.getElementById("note");
  const params = new URLSearchParams(location.search);
  const to = params.get("to"), from = params.get("from"), msg = params.get("msg");
  if (to) title.textContent = `Для ${to}`;
  if (msg) note.textContent = msg;
  else if (from) note.textContent = `С теплом от ${from}`;

  const tg = window.Telegram?.WebApp;
  if (tg) { tg.ready(); tg.expand(); }

  let w = 0, h = 0;
  // Start from an elevated side/three-quarter camera angle rather than looking straight down.
  let rotY = -0.25, rotX = 0.16, targetY = rotY, targetX = rotX;
  let scatter = 0, targetScatter = 0, intro = 0, introStart = performance.now(), dragging = false, lastX = 0, lastY = 0;
  let previousTime = 0;
  const particles = [];
  const glyphs = ["·", "▪", "▫", "♡", "♥", "✦", "✧", "rose", "love", "❀", "✿"];
  const rand = (a,b) => a + Math.random() * (b-a);

  // Each petal is a curved 3D surface. Sampling the surfaces produces a recognizable layered rose head.
  function addPetal(angle, baseR, length, width, baseZ, density, colorBias) {
    const n = Math.round(density);
    for (let i=0; i<n; i++) {
      // Slightly bias samples toward the petal interior while keeping a crisp outer contour.
      const t = Math.pow(Math.random(), 0.78);
      const s = rand(-1,1);
      const petalWidth = width * Math.pow(Math.max(0, Math.sin(Math.PI * t)), 0.72);
      const radial = baseR + t * length;
      const lateral = s * petalWidth;
      const cup = 0.13 * s*s + 0.09 * Math.sin(Math.PI*t) - 0.07*t;
      const x0 = radial * Math.cos(angle) - lateral * Math.sin(angle);
      const y0 = radial * Math.sin(angle) + lateral * Math.cos(angle);
      const z0 = baseZ + cup + 0.035 * Math.sin(angle*3 + t*4);
      const edge = Math.abs(s);
      const tone = Math.random();
      // Petal rims are brighter, with deep crimson in the folds between layers.
      let color;
      if (edge > 0.82 || tone > 0.93) color = "white";
      else if (colorBias + tone > 1.05) color = "light";
      else if (tone < 0.25) color = "deep";
      else color = "pink";
      particles.push({
        x:x0, y:y0, z:z0, ox:x0, oy:y0, oz:z0,
        char: glyphs[Math.floor(Math.random()*glyphs.length)],
        size: rand(3.0,5.2) * (Math.random()<0.08 ? 1.35 : 1),
        color, seed: Math.random()*Math.PI*2,
        scatterX: rand(-1,1), scatterY: rand(-1,1), scatterZ: rand(-1,1),
        startX: rand(-2.2,2.2), startY: rand(-1.9,1.9), startZ: rand(-1.3,1.3)
      });
    }
  }

  // Outer open petals, middle petals, then a tight spiral of inner petals.
  const layers = [
    {count:9, base:0.16, len:0.83, width:0.37, z:-0.18, density:850, bias:0.12, offset:0.08},
    {count:8, base:0.09, len:0.70, width:0.32, z:-0.015, density:780, bias:0.28, offset:0.42},
    {count:7, base:0.035, len:0.56, width:0.275, z:0.13, density:720, bias:0.42, offset:0.15},
    {count:6, base:0.0, len:0.40, width:0.225, z:0.25, density:620, bias:0.55, offset:0.53},
    {count:5, base:0.0, len:0.255, width:0.16, z:0.36, density:470, bias:0.68, offset:0.18}
  ];
  for (const layer of layers) {
    for (let j=0; j<layer.count; j++) {
      const a = (j/layer.count)*Math.PI*2 + layer.offset;
      addPetal(a, layer.base, layer.len, layer.width, layer.z, layer.density, layer.bias);
    }
  }

  // Small curled center gives the rose its characteristic spiral.
  for (let i=0; i<650; i++) {
    const t = i/650, a = t*Math.PI*9;
    const r = 0.018 + t*0.19;
    const x = Math.cos(a)*r, y = Math.sin(a)*r, z = 0.39 + t*0.12;
    particles.push({x,y,z,ox:x,oy:y,oz:z,char:glyphs[i%glyphs.length],
      size:rand(3.4,5.4),color:i%5===0?"white":"light",
      seed:Math.random()*6,scatterX:rand(-1,1),scatterY:rand(-1,1),scatterZ:rand(-1,1),
      startX:rand(-2.2,2.2),startY:rand(-1.9,1.9),startZ:rand(-1.3,1.3)});
  }

  function resize() {
    const rect = canvas.getBoundingClientRect();
    const dpr = Math.min(devicePixelRatio || 1, 2);
    w = rect.width; h = rect.height;
    canvas.width = Math.round(w*dpr); canvas.height = Math.round(h*dpr);
    ctx.setTransform(dpr,0,0,dpr,0,0);
  }
  new ResizeObserver(resize).observe(canvas); resize();

  function frame(now) {
    requestAnimationFrame(frame);
    const dt = previousTime ? Math.min((now - previousTime) / 1000, 0.04) : 1 / 60;
    previousTime = now;

    // Frame-rate-independent easing keeps the motion smooth on both fast and slow devices.
    const ease = 1 - Math.exp(-4.2 * dt);
    rotY += (targetY-rotY)*ease;
    rotX += (targetX-rotX)*ease;
    scatter += (targetScatter-scatter)*(1 - Math.exp(-2.8 * dt));

    // On every fresh page open, the particles gently fly in and assemble the rose.
    const introRaw = Math.min(1, (now - introStart) / 2600);
    intro = introRaw * introRaw * (3 - 2 * introRaw); // smoothstep
    // Slow, continuous horizontal turn around the flower's vertical axis.
    if (!dragging) targetY += 0.48 * dt;

    ctx.clearRect(0,0,w,h);
    const scale = Math.min(w,h)*0.43;
    const cx=w/2, cy=h*0.49;
    const cyaw=Math.cos(rotY), syaw=Math.sin(rotY);
    const cp=Math.cos(rotX), sp=Math.sin(rotX);
    const projected=[];

    const scatterEase = scatter * scatter * (3 - 2 * scatter);
    for (const p of particles) {
      const ix = p.startX + (p.ox - p.startX) * intro;
      const iy = p.startY + (p.oy - p.startY) * intro;
      const iz = p.startZ + (p.oz - p.startZ) * intro;
      const sx=ix + p.scatterX*scatterEase*1.65;
      const sy=iy + p.scatterY*scatterEase*1.65;
      const sz=iz + p.scatterZ*scatterEase*1.25;
      const x1=sx*cyaw - sz*syaw;
      const z1=sx*syaw + sz*cyaw;
      const y1=sy*cp - z1*sp;
      const z2=sy*sp + z1*cp;
      const perspective=1/(2.35-z2*0.48);
      projected.push({p,x:cx+x1*scale*perspective,y:cy+y1*scale*perspective,z:z2,perspective,alpha:intro*(1-scatterEase*0.18)});
    }
    projected.sort((a,b)=>a.z-b.z);

    for (const q of projected) {
      const depth=Math.max(0.52,Math.min(1.12,0.82+q.z*0.32));
      let fill;
      if(q.p.color==="white") fill=`rgba(255,238,247,${depth})`;
      else if(q.p.color==="light") fill=`rgba(255,112,171,${depth})`;
      else if(q.p.color==="deep") fill=`rgba(157,19,69,${depth})`;
      else fill=`rgba(226,43,111,${depth})`;
      ctx.globalAlpha = q.alpha;
      ctx.fillStyle=fill;
      ctx.font=`${Math.max(2.4,q.p.size*q.perspective)}px Georgia, serif`;
      ctx.fillText(q.p.char,q.x,q.y);
    }
    ctx.globalAlpha = 1;
  }
  requestAnimationFrame(frame);

  canvas.addEventListener("pointerdown",e=>{dragging=true;lastX=e.clientX;lastY=e.clientY;canvas.setPointerCapture(e.pointerId);});
  canvas.addEventListener("pointermove",e=>{
    if(!dragging)return;
    targetY+=(e.clientX-lastX)*0.0065;
    targetX=Math.max(-0.18,Math.min(0.55,targetX+(e.clientY-lastY)*0.0032));
    lastX=e.clientX;lastY=e.clientY;
  });
  canvas.addEventListener("pointerup",()=>dragging=false);
  canvas.addEventListener("pointercancel",()=>dragging=false);

  scatterBtn.addEventListener("click",()=>{
    targetScatter=targetScatter>0.35?0:1;
    scatterBtn.textContent=targetScatter>0.35?"Собрать розу обратно":"Рассыпать частички";
  });

  giftBtn.addEventListener("click",()=>{
    const recipient=prompt("Кому подарим розу? (имя)")||"тебя";
    const sender=prompt("От кого подарок? (имя)")||"";
    const message=prompt("Добавь короткое послание")||"Некоторые чувства невозможно выразить словами.";
    const shareUrl=new URL(location.href);
    shareUrl.search=new URLSearchParams({to:recipient,from:sender,msg:message}).toString();
    const text=`Для ${recipient} 🌹 Открой свой подарок`;
    const shareLink=`https://t.me/share/url?url=${encodeURIComponent(shareUrl.toString())}&text=${encodeURIComponent(text)}`;
    if(tg?.openTelegramLink)tg.openTelegramLink(shareLink);
    else window.open(shareLink,"_blank","noopener");
  });
})();