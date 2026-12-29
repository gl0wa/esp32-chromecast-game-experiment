'use strict';

function createGarden(context = ctx) {
  let ctx = context;
  const tau = Math.PI * 2, ink = '#392d45', milk = '#fff9dc';
  const crops = [
    ['#e63755','#ff6972','#ff9eb1'], ['#f27425','#ffb332','#ffe06c'],
    ['#7846bc','#aa77ef','#ceafff'], ['#e33481','#ff73a0','#fff2ed']
  ];
  const beds = Array.from({length:8}, (_, i) => ({
    x:230 + i%4*270 + (i<4 ? -28 : 28), y:i<4 ? 288 : 540,
    type:i%4, progress:0
  }));
  const dust = [], flights = [];
  let time=0, stage=0, round=0, pause=0, count=0;
  let x=640, y=410, tx=x, ty=y, facing=1, wide=false, aiming=false;
  let rain=0, sunshine=0;
  let helper=null, hx=1100, hy=110, target=null;

  function burst(px,py,n) {
    for(let i=0;i<n;i++) {
      const angle=Math.random()*tau, speed=70+Math.random()*160;
      dust.push({x:px,y:py,vx:Math.cos(angle)*speed,vy:Math.sin(angle)*speed-85,
        color:['#fff9ce','#ffce34','#ff7b99','#74edce'][i%4],life:.8});
    }
  }

  function tend(b,amount) {
    if(b.progress>=1) return;
    b.progress=Math.min(1,b.progress+amount);
    if(b.progress<1) return;
    score++;
    count++;
    if(stage===0) sounds.play('spring', 1.3, 0.18);
    else if(stage===1) sounds.play('spark', 1.1, 0.18);
    else if(count===beds.length) sounds.play('party', 1.1, 0.8);
    else sounds.play('squish', 1.15, 0.18);
    burst(b.x,b.y,16);
    if(stage===2) flights.push({x:b.x,y:b.y,type:b.type,t:0});
    if(count===beds.length) {
      pause=stage===2 ? 2.8 : 1;
      if(stage===2) burst(640,240,64);
    }
  }

  function update(dt,p) {
    time+=dt;
    for(let i=dust.length-1;i>=0;i--) {
      const d=dust[i];
      d.x+=d.vx*dt;
      d.y+=d.vy*dt;
      d.vy+=380*dt;
      d.life-=dt;
      if(d.life<=0) dust.splice(i,1);
    }
    for(let i=flights.length-1;i>=0;i--) {
      if((flights[i].t+=dt*1.35)>=1) {
        flights.splice(i,1);
        burst(1135,65,8);
      }
    }
    const speed=310*dt/Math.max(1,Math.hypot(p.x,p.y));
    x=clamp(x+p.x*speed,76,1204);
    y=clamp(y+p.y*speed,223,638);
    if(Math.abs(p.x)>.1) facing=Math.sign(p.x);
    aiming=Math.hypot(p.u,p.v)>.12;
    tx=x+(aiming ? p.u*180 : 0);
    ty=y+(aiming ? p.v*165 : 0);
    if(!rain && (p.a || p.pressA)) sounds.play('bubble', 0.85, 0.55);
    if(!sunshine && (p.b || p.pressB)) sounds.play('spark', 1.35, 0.9);
    rain=p.a || p.pressA ? .45 : Math.max(0,rain-dt);
    sunshine=p.b || p.pressB ? 1.85 : Math.max(0,sunshine-dt);
    wide=rain>0;
    target=null;
    helper=null;
    if(pause>0) {
      pause=Math.max(0,pause-dt);
      if(!pause) {
        stage=(stage+1)%3;
        if(!stage) round++;
        count=0;
        for(const b of beds) {
          b.progress=0;
          if(!stage) b.type=(b.type+1)%4;
        }
      }
      return;
    }
    let distance=wide ? 164 : 110;
    for(const b of beds) {
      if(b.progress===1) continue;
      const d=Math.hypot(tx-b.x,ty-b.y);
      if(d<distance) {
        distance=d;
        target=b;
      }
    }
    // A broad shower can reach two neighbors. B sends the sun to the next plant.
    for(const b of beds) {
      if(b===target || (wide && Math.hypot(tx-b.x,ty-b.y)<164))
        tend(b,dt*(wide ? 2.6 : 1.65));
    }
    if(sunshine>0) {
      helper=beds.reduce((best,b) => {
        if(b===target || b.progress===1) return best;
        return !best || Math.hypot(b.x-hx,b.y-hy)<Math.hypot(best.x-hx,best.y-hy) ? b : best;
      },null);
      if(helper) {
        const f=1-Math.exp(-12*dt);
        hx+=(helper.x+62-hx)*f;
        hy+=(helper.y-50-hy)*f;
        if(Math.hypot(hx-helper.x,hy-helper.y)<100) tend(helper,dt*1.5);
      }
    }
  }

  function oval(x,y,w,h,color,angle=0) {
    ctx.beginPath();
    ctx.ellipse(x,y,w,h,angle,0,tau);
    ctx.fillStyle=color;
    ctx.fill();
  }
  function box(x,y,w,h,r,color) {
    const d=Math.min(w/2,h/2,r);
    ctx.beginPath();
    ctx.moveTo(x+d,y);
    ctx.arcTo(x+w,y,x+w,y+h,d);
    ctx.arcTo(x+w,y+h,x,y+h,d);
    ctx.arcTo(x,y+h,x,y,d);
    ctx.arcTo(x,y,x+w,y,d);
    ctx.fillStyle=color;
    ctx.fill();
  }
  function line(x,y,u,v,width,color) {
    ctx.beginPath();
    ctx.moveTo(x,y);
    ctx.lineTo(u,v);
    ctx.lineWidth=width;
    ctx.strokeStyle=color;
    ctx.stroke();
  }
  function label(str,x,y,size,color=ink) {
    ctx.textAlign='center';
    ctx.textBaseline='middle';
    ctx.font='900 '+size+'px "Trebuchet MS", sans-serif';
    ctx.fillStyle=color;
    ctx.fillText(str,x,y);
  }
  function leaf(x,y,dir,s) {
    oval(x+dir*21*s,y-12*s,29*s,14*s,'#197454',-dir*.55);
    oval(x+dir*22*s,y-16*s,25*s,11*s,'#72cc49',-dir*.55);
    line(x,y,x+dir*32*s,y-20*s,3*s,'#339557');
  }
  function flower(x,y,s,type) {
    ctx.save();
    ctx.translate(x,y);
    ctx.scale(s,s);
    for(let i=0;i<8;i++) {
      ctx.rotate(tau/8);
      oval(0,-26,15,21,crops[type][0]);
      oval(0,-28,14,18,crops[type][2]);
      oval(0,-21,6,9,'#ffffff70');
    }
    oval(0,1,21,21,'#ea8b31');
    oval(0,-2,19,18,'#ffdb42');
    for(let i=0;i<6;i++) {
      ctx.rotate(tau/6);
      oval(0,-12,2,2,'#fffaae');
    }
    ctx.restore();
  }
  function fruit(x,y,s,type) {
    const [dark,light]=crops[type];
    ctx.save();
    ctx.translate(x,y);
    ctx.scale(s,s);
    if(type===2) {
      for(const [u,v] of [[0,27],[-14,6],[14,6],[-25,-15],[0,-17],[25,-15]]) {
        oval(u,v,17,18,dark);
        oval(u,v-4,15,13,light);
        oval(u-5,v-8,5,4,'#ffeaff');
      }
    } else {
      oval(0,3,41,40,dark);
      oval(-2,-4,38,33,light);
      if(type===1) {
        for(const d of [-1,1]) oval(d*19,1,15,35,'#ff9625');
        oval(0,0,14,37,'#ffc341');
      }
      if(type===0) {
        for(let i=-2;i<=2;i++)
          for(let j=0;j<2;j++) oval(i*12,6+j*13-Math.abs(i)*3,2,4,'#ffe899');
      }
      oval(-22,-15,9,5,'#fff5ce',-.68);
      oval(-30,-4,3,3,milk);
    }
    line(0,-32,7,-46,7,'#5d733c');
    leaf(0,-30,-1,.58);
    leaf(0,-30,1,.48);
    ctx.restore();
  }
  function bee(x,y,s,dir) {
    ctx.save();
    ctx.translate(x,y);
    ctx.scale(s*dir,s);
    const flap=Math.sin(time*28)*.36;
    for(const d of [-1,1]) {
      line(12,-18,12+d*13,-37,3,ink);
      oval(12+d*13,-37,4,4,ink);
    }
    for(let i=0;i<2;i++) {
      const a=.5+i*.6+flap;
      const u=-12-24*Math.cos(a), v=-13-24*Math.sin(a);
      oval(u,v,29,14,'#5eb4c2',a);
      oval(u,v-1,26,11,'#e6ffff',a);
    }
    oval(-34,3,14,5,ink);
    oval(0,0,40,29,ink);
    oval(0,0,36,25,'#ffb526');
    oval(2,-5,33,20,'#ffdf45');
    oval(-15,0,9,26,ink);
    oval(15,-1,22,23,'#ffdf45');
    for(const u of [7,27]) {
      oval(u,-4,4,6,ink);
      oval(u+1,-6,1.5,2,'white');
      oval(u,6,5,3,'#ff9078');
    }
    ctx.beginPath();
    ctx.arc(17,2,5,.25,Math.PI-.25);
    ctx.strokeStyle=ink;
    ctx.lineWidth=3;
    ctx.stroke();
    ctx.restore();
  }
  function landscape() {
    const sky=ctx.createLinearGradient(0,0,0,190);
    sky.addColorStop(0,'#67cfee');
    sky.addColorStop(1,'#fffcdd');
    ctx.fillStyle=sky;
    ctx.fillRect(0,0,1280,720);
    oval(935,76,62,62,'#fff9bd66');
    oval(935,76,47,47,'#ffe67d');
    for(let i=0;i<6;i++) oval(i*260,202,218,92+i%2*21,i%2?'#79c994':'#52b498');
    ctx.fillStyle='#9cdc6b';
    ctx.fillRect(0,165,1280,555);
    for(let i=0;i<25;i++) {
      const u=i*55;
      oval(u,163,43,30+13*Math.sin(i),'#409d67');
      box(u-12,128,24,61,12,'#f3d09a');
      box(u-12,126,21,57,10,'#fff0c4');
    }
    box(-10,147,1300,15,4,'#ffe4b2');
    for(let i=0;i<134;i++) {
      const u=i*173%1280,v=191+(i*i*31+i*103)%530;
      oval(u,v,8+i%9,4,i%2?'#b8e978':'#89cd61');
      if(i%4===0) {
        oval(u-4,v-3,3,7,'#64b859',-.6);
        oval(u+3,v-4,3,8,'#64b859',.5);
      }
    }
    for(let i=0;i<16;i++) {
      const u=i%2 ? 1260-i*3 : 15+i*3,v=220+i*31;
      oval(u,v,56,41,'#53b467');
      oval(u,v-10,52,36,'#71c950');
      flower(u,v-8,.34,i%4);
    }
    for(const row of [0,1]) {
      const u=row?123:67,v=210+row*252;
      box(u,v+14,1080,180,80,'#74b855');
      box(u,v,1080,182,80,'#a45939');
      box(u,v-5,1080,172,80,'#f2ad61');
      box(u+10,v+4,1060,151,73,'#804037');
      box(u+10,v+15,1060,141,70,'#a55a40');
      for(let j=0;j<54;j++)
        oval(u+58+j*89%962,v+36+(j*j*17)%105,4+j%7,4,j%2?'#884637':'#c5744c',j);
    }
  }
  let scenery;
  function drawLandscape() {
    if (scenery === undefined) scenery = cacheScenery(landscape, cached => { ctx = cached || context; });
    if (scenery) ctx.drawImage(scenery,0,0);
    else landscape();
    for(let i=0;i<5;i++) {
      const u=(i*330+time*11)%1600-160, v=64+i%2*34;
      oval(u,v,70,15,'#fffdf1');
      oval(u-19,v-13,29,27,'#fffdf1');
      oval(u+19,v-8,26,21,'#fffdf1');
    }
  }
  function plant(b) {
    const {x,y,type,progress:q}=b, done=q===1;
    const sway=Math.sin(time*3+x)*3;
    oval(x,y+47,75,18,'#783835');
    oval(x,y+42,63,14,'#874537');
    if(stage===2 && done) {
      leaf(x,y+44,1,.65);
      leaf(x,y+44,-1,.6);
    } else {
      const growth=stage ? 1 : q;
      const top=y+20-growth*36;
      line(x,y+43,x+sway,top,11,'#1a7149');
      line(x-2,y+41,x+sway-2,top,5,'#85db51');
      for(const dir of [-1,1]) {
        leaf(x,y+41,dir,.86+growth*.48);
        if(growth>.25) leaf(x,y+19,dir,growth);
      }
      if(stage===0 && !done) {
        leaf(x+sway,top,-1,.75);
        leaf(x+sway,top,1,.82);
        if(q>0) flower(x+sway,top,q,type);
      } else if(stage===2 || (stage===1 && done)) {
        fruit(x+sway,top+6+Math.sin(time*4+x)*3,1-.28*(stage===2?q:0),type);
      } else flower(x+sway,top,1+.12*q,type);
    }
    if(done) {
      oval(x,y+51,18,18,'#227959');
      line(x-8,y+50,x-2,y+56,5,milk);
      line(x-2,y+56,x+9,y+44,5,milk);
    } else if(q || target===b || helper===b) {
      box(x-48,y+47,96,15,8,ink);
      box(x-45,y+50,90*q,9,5,'#ffe455');
    }
  }
  function basket(x,y) {
    oval(x,y-8,43,35,'#904734');
    oval(x,y-8,35,28,'#fffae4');
    for(let i=0;i<count && stage===2;i++)
      fruit(x-30+(i%4)*20,y-12-Math.floor(i/4)*15,.29,beds[i].type);
    box(x-45,y-5,90,35,14,'#c57237');
    for(let i=-2;i<=2;i++) box(x+i*15-4,y,8,28,4,'#eca046');
    box(x-49,y-7,98,11,5,'#ffbf57');
  }
  function draw() {
    ctx.save();
    ctx.lineCap='round';
    drawLandscape();
    for(const b of beds) plant(b);
    for(const d of dust) {
      const r=d.life*7;
      oval(d.x,d.y,r*.65,r,d.color,d.life*9);
    }
    const px=target ? target.x : tx, py=target ? target.y : ty;
    if(!pause) {
      const color=['#80ebff','#ffdf40','#fff7cb'][stage];
      if(aiming || target) {
        for(let i=0;i<10;i++) {
          const t=(time*1.6+i*.1)%1;
          const u=x+(px-x)*t, v=y-46+(py-y+46)*t;
          oval(u+Math.sin(i*17)*t*(wide?41:16),v,4,stage?4:8,color);
        }
      }
      ctx.strokeStyle=color;
      ctx.lineWidth=5;
      for(let i=0;i<4;i++) {
        const a=i*tau/4+time*.65;
        ctx.beginPath();
        ctx.arc(px,py,target ? 77 : 30,a,a+1.05);
        ctx.stroke();
      }
    }
    if(wide && !pause) {
      for(let i=0;i<24;i++) {
        const d=(time*1.9+i*.137)%1;
        oval(tx+145*Math.sin(i*31),ty-134+d*190,3,8,'#92eeff',.12);
      }
    }
    if(helper) {
      for(let i=0;i<12;i++) {
        const a=time*2+i*tau/12;
        oval(hx+Math.cos(a)*37,hy+Math.sin(a)*37,9,4,'#ffcb31',a);
      }
      oval(hx,hy,28,28,'#ff9828');
      oval(hx,hy-2,26,26,'#ffe551');
      for(const d of [-1,1]) {
        oval(hx+d*10,hy-5,3,5,ink);
        oval(hx+d*15,hy+4,5,3,'#ff9770');
      }
      oval(hx,hy+7,5,4,ink);
    }
    bee(x,y-66+5*Math.sin(time*5),1.1,facing);

    box(362,24,556,68,34,'#276c6666');
    box(362,19,556,68,34,milk);
    label(['Water the sprouts','Pollinate the flowers','Pick the fruit'][stage],590,54,30);
    box(786,28,119,50,25,'#227959');
    label(count+' / 8',846,54,26,milk);
    box(1032,18,205,88,40,'#fffae4');
    if(stage===2) basket(1135,65);
    else {
      flower(1077,62,.62,round%4);
      label('Garden '+(round+1),1160,64,23);
    }
    for(const f of flights) {
      const t=f.t;
      fruit(f.x+(1135-f.x)*t,f.y+(65-f.y)*t-150*Math.sin(t*Math.PI),1-.7*t,f.type);
    }
    if(pause && stage===2) {
      box(380,291,520,122,50,milk);
      label('Basket full!',640,352,48);
      flower(450,352,.78,0);
      flower(830,352,.78,1);
    }
    ctx.restore();
  }

  function icon() {
    ctx.save();
    ctx.lineCap='round';
    oval(0,49,116,19,'#519646');
    oval(0,43,112,17,'#90d852');
    for(let i=-1;i<=1;i++) {
      const u=i*65;
      line(u,43,u,7,8,'#287e4b');
      leaf(u,44,1,.8);
      leaf(u,44,-1,.88);
      if(i<0) fruit(u,6,.83,0);
      else flower(u,i?4:-18,.86,i?2:1);
    }
    bee(-73,-28,.57,1);
    ctx.restore();
  }
  return {update,draw,icon};
}
