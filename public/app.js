(() => {
  const canvas = document.getElementById('rose');
  const ctx = canvas.getContext('2d', { alpha: true });
  const scatterBtn = document.getElementById('scatter');
  const giftBtn = document.getElementById('gift');
  let W=0,H=0,dpr=1, points=[], angle=0, targetAngle=0, drag=false,lastX=0;
  let intro=0, scatter=0, scatterTarget=0, last=performance.now();
  const TAU=Math.PI*2;
  const rand=(a,b)=>a+Math.random()*(b-a);
  const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));

  // Each petal is a curved, cupped surface. Dense samples create the dotted/text-like
  // particle texture visible in the reference clip.
  function makePetal(layer, index, count, size, lift, depth, widthScale) {
    const rot=TAU*index/count + (layer%2)*0.17;
    const rows=25, cols=15;
    for(let ri=0;ri<=rows;ri++){
      const u=0.08+0.92*ri/rows;
      const shape=Math.pow(Math.sin(Math.PI*u*0.88),0.72);
      for(let ci=0;ci<=cols;ci++){
        const v=-1+2*ci/cols;
        const w=size*widthScale*shape;
        // A petal curls inward at its base and rolls back at its rim.
        const lx=v*w;
        const ly=lift*u + 0.13*Math.sin(Math.PI*u) - 0.10*v*v*u;
        const lz=depth + 0.16*Math.sin(Math.PI*u) - 0.24*Math.pow(Math.abs(v),2.2)*u
                 + 0.09*Math.sin(v*Math.PI)*u;
        const ca=Math.cos(rot),sa=Math.sin(rot);
        const radial=0.22+size*0.38*u;
        const x=ca*(radial+ly*0.12)-sa*lx;
        const y=sa*(radial+ly*0.12)+ca*lx;
        const z=lz + 0.13*Math.cos(rot*2)*u;
        const edge=Math.pow(Math.abs(v),1.7);
        const shade=clamp(0.55+0.25*Math.sin(rot+u*3)+0.23*(1-edge)+rand(-0.13,0.13),0,1);
        const white=(Math.sin(index*7.1+ri*1.9+ci*2.7)>0.80);
        points.push({x,y,z,shade,white,seed:rand(0,TAU),size:rand(.75,1.35)});
      }
    }
  }

  function buildRose(){
    points=[];
    // Outer petals make the rounded silhouette; inner layers curl toward the center.
    for(let i=0;i<8;i++) makePetal(0,i,8,1.04,0.58,-0.10,1.0);
    for(let i=0;i<7;i++) makePetal(1,i,7,0.78,0.68,0.18,0.90);
    for(let i=0;i<6;i++) makePetal(2,i,6,0.55,0.70,0.42,0.82);
    for(let i=0;i<5;i++) makePetal(3,i,5,0.34,0.66,0.62,0.78);
    // Tight spiral at the heart of the flower.
    for(let i=0;i<850;i++){
      const t=i/850, a=t*TAU*3.4, r=0.045+0.27*t;
      points.push({x:Math.cos(a)*r,y:Math.sin(a)*r,z:0.72+0.10*Math.sin(a),shade:rand(.35,.95),white:Math.random()>.79,seed:rand(0,TAU),size:rand(.8,1.3)});
    }
  }

  function resize(){
    const r=canvas.getBoundingClientRect(); dpr=Math.min(devicePixelRatio||1,2);
    W=r.width;H=r.height;canvas.width=Math.round(W*dpr);canvas.height=Math.round(H*dpr);
    ctx.setTransform(dpr,0,0,dpr,0,0);
  }
  new ResizeObserver(resize).observe(canvas); resize(); buildRose();

  function project(p, rot, time){
    // Horizontal turn: rotate the flower around its vertical axis.
    const x=p.x*Math.cos(rot)+p.z*Math.sin(rot);
    const z=-p.x*Math.sin(rot)+p.z*Math.cos(rot);
    const y=p.y;
    const perspective=3.8/(3.8+z*0.48);
    const scale=Math.min(W,H)*0.205*perspective;
    return {x:W*.5+x*scale,y:H*.48-y*scale,z,scale};
  }

  function draw(now){
    const dt=Math.min(.04,(now-last)/1000);last=now;
    if(!drag) targetAngle+=dt*0.24;
    angle+=(targetAngle-angle)*Math.min(1,dt*4.5);
    intro=Math.min(1,intro+dt*0.34);
    scatter+=(scatterTarget-scatter)*Math.min(1,dt*2.6);
    ctx.clearRect(0,0,W,H);
    const t=now/1000;
    const sorted=points.map(p=>{
      const q=project(p,angle,t);
      const drift=scatter*(0.6+0.7*Math.sin(p.seed+t*1.8));
      return {p,q,x:q.x+Math.cos(p.seed)*drift*85,y:q.y+Math.sin(p.seed*1.3)*drift*85,z:q.z};
    }).sort((a,b)=>a.z-b.z);
    const fade=clamp(intro*1.25,0,1)*(1-scatter*.96);
    for(const o of sorted){
      const {p,q}=o;
      const twinkle=.75+.25*Math.sin(t*2.2+p.seed);
      const alpha=fade*twinkle*(0.78+0.22*p.shade);
      const front=clamp((o.z+1.1)/2.2,0.25,1);
      const s=p.size*(0.72+front*.45)*(Math.min(W,H)/390);
      const pink=p.white ? [255,224,242] : [230,38+Math.round(p.shade*42),133+Math.round(p.shade*55)];
      ctx.globalAlpha=alpha;
      ctx.fillStyle=`rgb(${pink[0]},${pink[1]},${pink[2]})`;
      // Small rectangular particles mimic the dotted glyph texture in the reference.
      ctx.fillRect(o.x,o.y,Math.max(.8,s*1.05),Math.max(.8,s*.72));
    }
    ctx.globalAlpha=1;
    requestAnimationFrame(draw);
  }
  requestAnimationFrame(draw);

  function pointerDown(e){drag=true;lastX=e.clientX;canvas.setPointerCapture?.(e.pointerId);}
  function pointerMove(e){if(!drag)return;const dx=e.clientX-lastX;lastX=e.clientX;targetAngle+=dx*.009;}
  function pointerUp(){drag=false;}
  canvas.addEventListener('pointerdown',pointerDown);
  canvas.addEventListener('pointermove',pointerMove);
  canvas.addEventListener('pointerup',pointerUp);
  canvas.addEventListener('pointercancel',pointerUp);
  scatterBtn.addEventListener('click',()=>{scatterTarget=scatterTarget>.5?0:1;scatterBtn.textContent=scatterTarget?'Собрать розу':'Рассыпать частички';});
  giftBtn.addEventListener('click',()=>{scatterTarget=0;intro=0;targetAngle=angle;});
  // Telegram Mini App safe-area support, when available.
  try { window.Telegram?.WebApp?.ready(); window.Telegram?.WebApp?.expand(); } catch(e) {}
})();