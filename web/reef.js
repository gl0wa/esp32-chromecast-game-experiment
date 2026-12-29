function createReef() {
  let c = ctx;
  const pi = Math.PI, tau = pi * 2, {sin, cos, hypot} = Math;
  const ink = '#103552', white = '#fffde9', sun = '#ffdc50';
  const home = {x: 1080, y: 522};
  function makeSub(y) {
    return {x:202, y, dx:0, dy:0, face:1, wand:{x:202,y}, pulse:-1, boost:false};
  }
  const first = makeSub(338);
  let second = null, absent = 0;
  const friends = [], pops = [];
  let t = 0, round = 0, stage, goals, party = 0;

  function begin(next) {
    stage = next;
    const sites = [
      [[390,185],[720,470],[990,225]],
      [[235,490],[627,168],[867,365]],
      [[311,291],[564,523],[1030,170]]
    ];
    goals = stage < 2 ? sites[(round + stage) % sites.length].map(([x,y],i) =>
      ({x,y,baseY:y,kind:(i + round) % 3, gold:next === 1 && i === round % 3})) : stage === 2 ? [home] : [];
    if (stage === 3) party = 3.5;
  }
  begin(0);

  function burst(x,y,n) {
    for (let i=0; i<n; i++) {
      const a = i*tau/n, speed = 65 + 130*Math.random();
      pops.push({x,y,dx:cos(a)*speed,dy:sin(a)*speed-55,life:1,i});
    }
  }

  function steer(sub,p,dt,k) {
    if ((p.a || p.pressA) && !sub.boost) sounds.play('whoosh', 0.8, 0.65);
    sub.boost = p.a || p.pressA;
    const speed = sub.boost ? 489 : 307;
    const scale = speed / Math.max(1,hypot(p.x,p.y));
    sub.dx += (scale*p.x-sub.dx)*k;
    sub.dy += (scale*p.y-sub.dy)*k;
    sub.x = clamp(sub.x + sub.dx*dt,66,1214);
    sub.y = clamp(sub.y + sub.dy*dt,119,606);
    if (Math.abs(sub.dx)>40) sub.face = Math.sign(sub.dx);
    const reach = 184 / Math.max(1,hypot(p.u,p.v));
    sub.wand.x = clamp(sub.x + p.u*reach,22,1258);
    sub.wand.y = clamp(sub.y + p.v*reach,94,640);
    if (sub.pulse >= 0 && (sub.pulse += dt) > .84) sub.pulse = -1;
    if ((p.pressB || p.b) && sub.pulse < 0) {
      sounds.play('sonar', 1, 0.80);
      sub.pulse = 0;
    }
  }
  function reaches(sub,g) {
    const d = hypot(sub.x-g.x,sub.y-g.y);
    if (stage === 2) return d <= 103;
    return d <= 84 || hypot(sub.wand.x-g.x,sub.wand.y-g.y) <= 58 || d <= sub.pulse*296;
  }
  function update(dt,p) {
    t += dt;
    const k = 1-Math.exp(-10*dt);
    steer(first,p,dt,k);
    if (p.p2) {
      if (!second) second = makeSub(first.y > 285 ? 204 : 370);
      absent = 0;
      steer(second,p.p2,dt,k);
    } else if (second && (absent += dt) >= .15) {
      // Keep P2 visible across brief input gaps, but only live pads can rescue.
      second = null;
      for (const f of friends) f.pilot = first;
    }

    for (let i=pops.length-1;i>=0;i--) {
      const q = pops[i];
      q.x += q.dx*dt; q.y += q.dy*dt;
      if ((q.life -= dt) <= 0) pops.splice(i,1);
    }
    first.tail = null;
    if (second) second.tail = null;
    friends.forEach((f,i) => {
      const lead = f.pilot.tail || f.pilot;
      f.pilot.tail = f;
      const dx = lead.x-f.x, dy = lead.y-f.y, d = hypot(dx,dy);
      const follow = Math.max(0,1-(lead === f.pilot ? 109 : 74)/Math.max(d,1));
      const a = i*tau/3 + 2*t;
      const x = stage === 3 ? home.x+cos(a)*131 : f.x+dx*follow;
      const y = stage === 3 ? home.y-68+sin(a)*84 : f.y+dy*follow;
      if (Math.abs(x-f.x)>4) f.face = Math.sign(x-f.x);
      f.x += (x-f.x)*k; f.y += (y-f.y)*k;
    });
    if (stage === 3) {
      if ((party -= dt) <= 0) {
        friends.length = 0;
        round++;
        begin(0);
      }
      return;
    }
    for (let i=goals.length-1;i>=0;i--) {
      const g = goals[i];
      if (stage === 1) {
        const offset = (round % 3 + 1) * 9;
        g.y = g.baseY + sin(t * 1.65 + g.x) * offset;
      }
      const pilot = reaches(first,g) ? first : p.p2 && reaches(second,g) ? second : null;
      if (!pilot) continue;
      if (!stage) friends.push({...g,face:-1,pilot});
      burst(g.x,g.y,stage === 2 ? 54 : 16);
      score += g.gold ? 10 : [10,5,25][stage];
      if (stage === 0) sounds.play('bubble', 1.1, 0.13);
      else if (stage === 1) sounds.play('spark', 1.25, 0.13);
      else sounds.play('party', 0.95, 0.8);
      goals.splice(i,1);
    }
    if (!goals.length) begin(stage+1);
  }

  function at(x,y,s,fn,angle=0,face=1) {
    c.save(); c.translate(x,y); c.rotate(angle); c.scale(face*s,s);
    fn(); c.restore();
  }
  function paint(fill,line,w) {
    if (fill) { c.fillStyle = fill; c.fill(); }
    if (line) { c.strokeStyle = line; c.lineWidth = w; c.stroke(); }
  }
  function oval(x,y,w,h,fill,line,lw=2,a=0) {
    c.beginPath(); c.ellipse(x,y,w,h,a,0,tau); paint(fill,line,lw);
  }
  function path(points,fill,line,w=2) {
    c.beginPath(); c.moveTo(points[0],points[1]);
    for (let i=2;i<points.length;i+=2) c.lineTo(points[i],points[i+1]);
    paint(fill,line,w);
  }
  function grad(y,h,...colors) {
    const g = c.createLinearGradient(0,y,0,y+h);
    colors.forEach((v,i)=>g.addColorStop(i/(colors.length-1),v));
    return g;
  }
  function star(x,y,r,color,n=4) {
    const points = [];
    for (let i=0;i<2*n;i++) {
      const a = pi*i/n, d = i%2 ? .4*r : r;
      points.push(x+sin(a)*d,y-cos(a)*d);
    }
    path(points,color);
  }
  function bubble(x,y,r,lit=false) {
    oval(x,y,r,r,'#cfffff19',lit ? '#acfffb' : '#caffff83',lit ? 3 : 1.5);
    oval(x-r*.48,y-r*.61,r*.25,r*.1,'#ffffffcd',null,0,-.61);
    if (lit) {
      oval(x+r*.68,y+r*.48,r*.17,r*.065,'#fffada',null,0,-.95);
      star(x+r*.76,y-r*.64,10+sin(5*t)*3,white);
    }
  }
  function smile(x,y) {
    c.beginPath(); c.arc(x,y,6,.22,pi-.22); paint(null,ink,2.7);
  }
  function eye(x,y,r) {
    oval(x,y,r,r*1.14,ink);
    oval(x+r*.25,y-r*.36,r*.34,r*.34,white);
  }
  function animal(kind,phase) {
    const flap = sin(t*6+phase);
    if (kind === 0) {
      oval(-30,0,12,17,'#ff9944',ink,3,.15*flap);
      oval(-4,-15,14,10,'#ff6c36',ink,3);
      oval(0,0,29,21,grad(-20,42,'#ffbe39','#ff612b'),ink,3);
      oval(-9,0,7,19,white,null,0,-.13);
      oval(-9,8,11,6,'#ff953b',ink,2,-.32+flap*.25);
      eye(13,-4,5); smile(16,5);
    } else if (kind === 1) {
      for (const side of [-1,1]) {
        oval(-16,side*10,8,18,'#66e0ac',ink,3,-side*.75);
        oval(4,side*12,9,21,'#73efae',ink,3,-side*(.6+.38*flap));
      }
      oval(-6,0,24,19,'#9bfa83',ink,3);
      oval(-6,0,19,15,'#139d82');
      path([-17,-4,-7,-12,4,-6,5,5,-5,12,-16,6,-17,-4],'#56ce69','#075e62',2);
      oval(21,-2,16,15,'#8ffaac',ink,3);
      eye(25,-6,4); smile(28,0);
    } else {
      for (let i=-2;i<=2;i++) {
        const a = i*.35+flap*.24;
        oval(i*10,13,6,14+2*sin(t*5+i),'#e991fb',ink,2,-a);
      }
      oval(0,-6,26,24,grad(-29,46,'#ffb3ea','#b676f4'),ink,3);
      for (const x of [-11,11]) {
        eye(x,-6,4.7); oval(x*1.42,3,5,3,'#ff85b4');
      }
      smile(0,1); oval(-9,-21,6,3,'#ffe0f5');
    }
  }
  function submarine(sub=first) {
    const pink = sub === second;
    path([-13,-24,-13,-45,1,-45],null,ink,13);
    path([-13,-24,-13,-45,1,-45],null,pink ? '#ffa6e4' : sun,7);
    oval(2,-45,4,8,'#ff7041',ink,3);
    oval(-57,0,6,5+Math.abs(sin(t*(sub.boost?32:17)))*19,'#ff7249',ink,3);
    oval(-47,0,10,12,pink ? '#ffa6e4' : sun,ink,4);
    oval(0,0,51,34,pink ? grad(-34,66,'#ffd7fa','#ff73ce','#9a57e9') :
      grad(-34,66,'#fff488','#ffcd29','#ff872d'),ink,4);
    oval(10,0,27,27,pink ? '#b153ba' : '#ed7640',ink,3);
    oval(10,0,22,22,grad(-21,45,'#adfffb','#49ccf5'),ink,3);
    eye(5,-3,3.8); eye(21,-3,3.8); smile(13,4);
    oval(2,-14,6,2.5,white,null,0,-.55);
    oval(-28,9,14,7,pink ? '#b153ba' : '#ff7840',ink,3,-.25);
    oval(-26,-15,9,3,white,null,0,-.3);
    oval(50,0,6,11,white,ink,3);
  }
  function drawSub(sub) {
    const {boost,wand} = sub;
    for (let i=0;i<(boost ? 15 : 6);i++) {
      const a = (i*.37+t*1.3)%1;
      bubble(sub.x-sub.face*(60+a*(boost ? 137 : 64)),sub.y-35*a+sin(i*7+t)*8,3+6*a);
    }
    if (hypot(wand.x-sub.x,wand.y-sub.y)>46) {
      path([sub.x,sub.y,wand.x,wand.y],null,sub === second ? '#ffc6f5bb' : '#ffeaa287',4);
      bubble(wand.x,wand.y,26,true);
      star(wand.x,wand.y,11,sub === second ? '#ffa6e4' : sun);
    }
    at(sub.x,sub.y+4*sin(3*t),1,()=>submarine(sub),sub.face*sub.dy*.00072,sub.face);
  }
  function badgeY(sub) {
    return sub.y+(sub.y > 565 ? -76 : 58);
  }
  function badge(sub,offset) {
    const x = sub.x+offset, y = badgeY(sub);
    oval(x,y,24,17,ink,sub === second ? '#ffa6e4' : sun,2);
    c.textAlign = 'center'; c.textBaseline = 'middle';
    c.font = 'bold 20px sans-serif'; c.fillStyle = white;
    c.fillText(sub === second ? 'P2' : 'P1',x,y+1);
  }

  function coral(color) {
    for (const stroke of [ink,color]) {
      const w = stroke === ink ? 18 : 13;
      path([0,5,0,-68,12,-82,12,-105],null,stroke,w);
      path([0,-26,31,-43,31,-72],null,stroke,w);
      path([0,-51,-25,-68,-25,-91],null,stroke,w);
      path([-25,-69,-45,-69,-45,-83],null,stroke,w);
      path([31,-49,48,-53,48,-66],null,stroke,w);
    }
    for (const [x,y] of [[12,-105],[31,-72],[-25,-91],[-45,-83],[48,-66]])
      oval(x-2,y,3,4,'#ffffff87');
  }
  function kelp(h,color) {
    const lean = 12*sin(t*1.6+h);
    path([0,0,lean*.4,-h*.5,lean,-h],null,color,6);
    for(let i=0;i<8;i++) {
      const side = i%2 ? 1 : -1;
      oval(lean*i/8+side*14,-h*(i+.9)/9,11,h*.16,color,null,0,side*.6);
    }
  }
  function shell() {
    const active = stage>=2;
    oval(0,51,104,17,'#51368250');
    for (let i=-3;i<=3;i++) {
      const a = i*.38;
      at(0,46,1,()=>{
        oval(0,-48,23,56,grad(-103,98,'#ffc4df','#e75eae','#ac4698'),ink,3);
        oval(0,-80,9,16,'#ffecf581');
      },a);
    }
    oval(0,37,83,21,'#883d8a',ink,4);
    if(active) {
      oval(0,0,110+sin(5*t)*6,100+sin(5*t)*6,'#ffed7138',sun,4);
      star(0,-7,42,sun,5); eye(-8,-9,3); eye(8,-9,3); smile(0,-4);
    }
    for (let i=-2;i<=2;i++)
      oval(i*29,48-2*i*i,23,15,'#ff9aca',ink,3);
    for (let i=0;i<3;i++)
      oval((i-1)*32,30,12,12,stage>1 || (stage===1 && i<3-goals.length) ? white : '#552e77');
  }
  function sea() {
    c.fillStyle = grad(0,720,'#45e5df','#078cc3','#104580');
    c.fillRect(0,0,1280,720);
    for(let i=0;i<21;i++) {
      const x = i*69, h = 132+58*cos(i*1.41)+145*Math.pow(Math.abs(x-640)/700,4);
      oval(x,673,103,h,'#085885');
      if(i%3===0) at(x,666-h*.8,.74,()=>kelp(168+i,'#085885'));
    }
    c.beginPath(); c.moveTo(0,577);
    c.bezierCurveTo(348,695,822,520,1280,588);
    c.lineTo(1280,720); c.lineTo(0,720);
    paint(grad(575,154,'#fff09d','#f5a264'),'#fff5bf',6);
    for(let i=0;i<53;i++) oval(i*83%1278,621+i*39%100,3+i%9,3,'#c470503f');
    for(const [x,y,s] of [[41,642,1.3],[178,717,.79],[550,742,.74],[1219,649,1.14],[835,731,.7]]) {
      at(x,y,s,()=>{
        kelp(189,'#067e80');
        at(40,0,.8,()=>kelp(140,'#21c490'));
        at(-25,7,1,()=>coral(x%2 ? '#ff755e' : '#f78bd3'));
        for(let i=-1;i<=1;i++) {
          const h = 48+18*sin(i*4+x);
          oval(30+21*i,-h/2,13,h*.65,'#9869cc',ink,3);
          oval(30+21*i,-h,13,7,'#613a99','#e9a1f7',5);
        }
        oval(0,39,106,49,'#25558a',ink,3);
        oval(58,52,65,41,'#178592',ink,3);
        star(-31,19,24,'#ff9762',5);
      });
    }
  }

  let scenery;
  function drawSea() {
    if (scenery === undefined) scenery = cacheScenery(sea, cached => { c = cached || ctx; });
    if (scenery) c.drawImage(scenery,0,0);
    else sea();
    const ray = grad(0,517,'#d7ffec4d','#d7ffff00');
    for(let i=0;i<10;i++) {
      const x = i*178+32*sin(t*.4+i);
      path([x,0,x+28+i%3*26,0,x-105,520,x-291,520],ray);
    }
    for(let i=0;i<28;i++) oval(i*50,7+sin(i+t)*7,47,12,'#eefffc38');
    for(let i=0;i<14;i++) {
      const x = (1490+(i%7)*41-((t*42+Math.floor(i/7)*782)%1850));
      const y = 214+Math.floor(i/7)*204+38*sin(i*7+t*.9);
      oval(x,y,15,7,'#004b8060');
      path([x+9,y,x+24,y+7,x+24,y-7],'#004b8060');
    }
    for(let i=0;i<47;i++) {
      const x = (i*229)%1280+10*sin(t+i);
      const y = 701-((i*137+t*(12+i%7*4))%730);
      if(i%4===0) bubble(x,y,4+i%8);
      else oval(x,y,2,2,'#defffe88');
    }
    at(home.x,home.y,1,shell);
  }
  function hud() {
    const title = ['Pop the bubbles','Collect the pearls','Swim to the shell','Everyone is home!'][stage];
    at(640,45,1,()=>{
      oval(-195,0,31,31,ink); oval(195,0,31,31,ink);
      c.fillStyle = ink; c.fillRect(-195,-31,390,62);
      c.textBaseline = 'middle'; c.textAlign = 'center';
      c.font = 'bold 29px sans-serif'; c.fillStyle = white;
      c.fillText(title,stage<2 ? -42 : 0,0,305);
      if(stage<2) for(let i=0;i<3;i++) {
        const x = 119+i*31;
        if(i<3-goals.length) star(x,0,14,sun,5);
        else oval(x,0,10,10,null,'#7ae5eb',3);
      }
    });
  }
  function draw() {
    c.save(); c.lineJoin = c.lineCap = 'round';
    drawSea();
    if (first.pulse>=0) oval(first.x,first.y,first.pulse*296,first.pulse*296,null,'#d3ffdb98',4);
    if (second && second.pulse>=0) oval(second.x,second.y,second.pulse*296,second.pulse*296,null,'#ffc6f5bb',4);
    for (const g of goals) {
      if(stage === 2) continue;
      at(g.x,g.y+sin(2*t+g.kind)*6,1,()=>{
        if (!stage) {
          animal(g.kind,g.x);
          bubble(0,0,53+sin(t*3+g.x)*2,true);
        } else {
          const r = 37+sin(4*t)*4;
          oval(0,0,r,r,'#fff68548',sun,2);
          oval(0,0,23,23,g.gold ? grad(-21,44,white,sun,'#ff9945') :
            grad(-21,44,white,'#ffe0f0','#c7a6fd'),white,3);
          oval(-7,-8,7,5,'white');
          star(21,-22,13,white);
        }
      });
    }
    friends.forEach((f,i)=>at(f.x,f.y+6*sin(3*t+i),.91,()=>animal(f.kind,i),0,f.face));
    drawSub(first);
    if (second) drawSub(second);
    for (const q of pops) {
      const r = 11*Math.sqrt(q.life);
      if(q.i%3) star(q.x,q.y,r,q.i%2 ? sun : white,5);
      else bubble(q.x,q.y,r);
    }
    if (second) {
      const gap = first.x-second.x;
      const overlap = Math.abs(badgeY(first)-badgeY(second)) < 38 ? Math.max(0,52-Math.abs(gap)) : 0;
      const offset = gap < 0 ? -overlap/2 : overlap/2;
      badge(first,offset);
      badge(second,-offset);
    }
    hud(); c.restore();
  }
  function icon() {
    c.save(); c.lineJoin = c.lineCap = 'round';
    at(-95,56,.57,()=>coral('#ff7564'));
    at(-35,0,1.15,submarine,-.13);
    at(75,-7,.97,()=>{animal(1,0); bubble(0,0,48,true);},.15,-1);
    bubble(33,-48,8); bubble(51,48,6);
    c.restore();
  }
  return {update,draw,icon};
}
