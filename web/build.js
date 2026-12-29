'use strict';

function createBuild() {
  const c = ctx, ink = '#193b54', white = '#fffbea', gold = '#ffc638';
  const paints = [
    ['#ff6955','#cd3d39'], ['#45d5ba','#13978d'], ['#ffcf40','#ed9225'],
    ['#74b9ff','#427dd2'], ['#c094fb','#835bd0'], ['#ff91b6','#dc5088']
  ];
  // Two deliveries per build. Each row lists the finished pieces from left to right.
  const plans = [
    [['arch',3],['gate',2],['arch',1], ['spire',0],['fort',4],['spire',5]],
    [['wheel',4],['wheel',1],['drive',0], ['cargo',2],['cab',3],['stack',1]],
    [['foot',3],['panel',0],['foot',4], ['hand',2],['bot',1],['hand',5]]
  ];
  const yard = i => 166 + i * 139, site = i => 783 + i % 3 * 132;
  const level = i => i < 3 ? 442 : 326;
  let stage = 0, row = 0, time = 0, x = yard(1), y = 235;
  let held = -1, focus = -1, dwell = 0, pause = 0, delivery = 0, moved = false;
  const projects = ['Sandcastle', 'Toy Train', 'Friendly Robot'];
  let finished = 0;
  const placed = new Set(), sparks = [];
  function source(i) { return yard((i + 1 + (stage + row) % 2) % 3); }
  function burst(px, py, count) {
    for (let i = 0; i < count; i++) {
      sparks.push({x:px,y:py,vx:Math.random()*440-220,vy:-120-Math.random()*380,
        color:paints[i%6][0],life:1.2+Math.random()*.5});
    }
  }
  function update(dt, p) {
    time += dt;
    for (let i = sparks.length-1; i >= 0; i--) {
      const s = sparks[i];
      s.x += s.vx*dt; s.y += s.vy*dt; s.vy += 660*dt;
      if ((s.life -= dt) <= 0) sparks.splice(i,1);
    }
    if (pause > 0) {
      y = Math.max(205,y-390*dt);
      pause -= dt;
      if (pause <= 0) {
        if (row === 1) { placed.clear(); stage = (stage+1)%plans.length; }
        row = 1-row;
        delivery = .65;
      }
      return;
    }
    if (delivery > 0) { delivery = Math.max(0,delivery-dt); return; }

    const dx = p.x + p.u*.45, dy = p.y + p.v*.45;
    const guide = p.b || p.pressB, magnet = p.a || p.pressA;
    moved = moved || !!(guide || magnet || Math.abs(dx)+Math.abs(dy) > .12);
    if (!guide) x = clamp(x+dx*410*dt,108,1115);
    let next = held;
    if (held < 0) {
      for (let i=row*3; i<row*3+3; i++) {
        if (!placed.has(i) && (next < 0 || Math.abs(source(i)-x)<Math.abs(source(next)-x))) next=i;
      }
    }
    if (next !== focus) dwell = 0;
    focus = next;
    const tx = held < 0 ? source(next) : site(next);
    const ty = held < 0 ? 442 : level(next);
    const gap = Math.abs(tx-x);
    const assist = guide || (magnet && gap < 175);
    if (assist || (gap < 56 && Math.abs(dx)<.15)) x += clamp(tx-x,-480*dt,480*dt);
    // The hoist clears the load in transit and descends when lined up.
    const aim = gap < 82 ? ty : 207;
    if (Math.abs(dy)>.12 && !assist) y = clamp(y+dy*360*dt,186,455);
    else y += clamp(aim-y,-440*dt,440*dt);
    if (moved && (assist || Math.abs(dx)<.3) && Math.abs(tx-x)<49 && Math.abs(ty-y)<41) {
      dwell += dt;
      if (magnet || dwell > .14) {
        x = tx; y = ty; dwell = 0;
        if (held < 0) {
          held = next;
          sounds.play('click', 1, 0.15);
        } else {
          placed.add(held);
          held = -1;
          score++;
          const done = placed.size === 6;
          if (done) {
            finished++;
            score+=3;
            sounds.play('party', 0.9, 0.8);
            burst(760,354,40);
            burst(1060,354,40);
          } else {
            sounds.play('thunk', 0.95 + placed.size * 0.03, 0.18);
          }
          burst(x,y+64,done ? 66 : 13);
          if (placed.size%3 === 0) pause = done ? 2.7 : .65;
        }
      }
    } else dwell = 0;
  }

  function paint(fill, stroke, width) {
    if (fill) { c.fillStyle = fill; c.fill(); }
    if (stroke) { c.strokeStyle = stroke; c.lineWidth = width; c.stroke(); }
  }
  function box(x,y,w,h,r,fill,stroke,width=4,base=r) {
    const top = Math.min(r,w/2,h/2), bottom = Math.min(top,base);
    c.beginPath(); c.moveTo(x+top,y);
    c.arcTo(x+w,y,x+w,y+h,top);
    c.arcTo(x+w,y+h,x,y+h,bottom);
    c.arcTo(x,y+h,x,y,bottom);
    c.arcTo(x,y,x+w,y,top);
    c.closePath(); paint(fill,stroke,width);
  }
  function oval(x,y,r,fill,stroke,width=4,ry=r) {
    c.beginPath(); c.ellipse(x,y,r,ry,0,0,Math.PI*2); paint(fill,stroke,width);
  }
  function path(points,fill,stroke,width=4) {
    c.beginPath(); c.moveTo(points[0],points[1]);
    for (let i=2;i<points.length;i+=2) c.lineTo(points[i],points[i+1]);
    if (fill) c.closePath();
    paint(fill,stroke,width);
  }
  function star(x,y,r,color=gold) {
    const points = [];
    for(let i=0;i<10;i++) {
      const a=i*Math.PI/5, d=i%2 ? r*.5 : r;
      points.push(x+Math.sin(a)*d,y-Math.cos(a)*d);
    }
    path(points,color,ink,3);
  }
  function face(x,y) {
    for (const d of [-1,1]) {
      oval(x+d*20,y,5,ink);
      oval(x+d*27,y+9,7,'#ff8b79',null,0,4);
    }
    c.beginPath(); c.arc(x,y+2,9,.2,Math.PI-.2); paint(null,ink,4);
  }
  function wheel(x,y,r) {
    oval(x,y,r,'#3f5470',ink,5);
    oval(x,y,r*.68,white,ink);
    oval(x,y,r*.36,gold,ink,3);
    oval(x-3,y-3,3,white);
  }
  function windowPane(x,y,w,h) {
    box(x,y,w,h,9,'#94ecf6',ink);
    path([x+8,y+h-10,x+w-12,y+7],null,white,5);
  }
  function piece(index,px,py) {
    const [kind,palette] = plans[stage][index], [color,dark] = paints[palette];
    c.save(); c.translate(px,py);
    function block(x,y,w,h,r=12) {
      box(x,y,w,h,r,dark,ink,5);
      box(x+3,y+3,w-6,h-13,r-2,color);
      path([x+13,y+9,x+w-14,y+9],null,'#ffffff77',4);
    }
    switch (kind) {
      case 'spire':
        block(-60,83,120,31,8);
        path([-64,86,-7,7,0,4,7,7,64,86],color,ink,5);
        path([0,10,57,83,30,83],dark);
        star(0,56,17,white);
        break;
      case 'fort':
        block(-60,30,120,84);
        for (const dx of [-44,0,44]) box(dx-15,4,30,39,5,color,ink);
        box(-57,35,114,17,1,color);
        star(0,73,28);
        break;
      case 'gate':
        block(-65,2,130,112);
        box(-37,28,74,86,36,'#b86340',ink,4,3);
        path([0,31,0,112],null,ink);
        for (const d of [-1,1]) oval(d*12,78,6,gold,ink,2);
        break;
      case 'arch':
        block(-65,2,130,112);
        windowPane(-23,23,46,57);
        path([0,25,0,80,-25,80,25,80],null,ink);
        for (const d of [-1,1]) box(d*46-9,88,18,8,3,dark);
        break;
      case 'wheel': case 'drive':
        block(-65,2,130,70);
        if (kind==='drive') wheel(0,68,45);
        else for (const d of [-1,1]) wheel(d*31,81,31);
        break;
      case 'cargo':
        block(-63,30,126,84);
        for (const d of [-1,1]) box(d*34-7,32,14,79,3,white,ink,3);
        star(0,72,21);
        break;
      case 'cab':
        block(-53,16,106,98);
        windowPane(-33,33,66,54);
        box(-63,3,126,21,8,dark,ink);
        break;
      case 'stack':
        block(-7,18,40,52,6); block(-18,6,62,24,7);
        block(-64,54,125,60);
        oval(30,81,15,gold,ink);
        break;
      case 'foot':
        block(-41,3,82,69); block(-62,58,124,56);
        for (const d of [-1,0,1]) box(20*d-5,71,10,22,5,dark);
        break;
      case 'panel':
        block(-64,3,128,111);
        box(-44,22,88,64,11,ink);
        for (let i=0;i<4;i++) box(i*18-33,61-i*9,11,16+i*9,3,i===3 ? gold : '#62efb7');
        break;
      case 'bot':
        oval(0,12,10,gold,ink); block(-64,24,128,90,22);
        box(-48,43,96,49,20,white,ink); face(0,62);
        break;
      case 'hand':
        if (index===5) c.scale(-1,1);
        block(-21,62,84,46);
        block(-46,33,62,65,21);
        for (const d of [-1,1]) block(-27+d*23,8,26,48);
        oval(-15,71,11,white,ink);
        break;
    }
    c.restore();
  }
  function sky() {
    const g=c.createLinearGradient(0,0,0,455);
    g.addColorStop(0,'#69ccfa'); g.addColorStop(1,'#e1fbff');
    box(0,0,1280,720,0,g);
    oval(627,188,77,'#fff9b54d'); oval(627,188,57,'#ffde65',white,6);
    face(627,189);
    for(let i=0;i<6;i++) {
      const px=(i*308+time*11)%1760-220, py=145+i%3*57;
      box(px,py,187,33,16,'#ffffffcd');
      oval(px+65,py,38,white); oval(px+109,py,48,white); oval(px+146,py,24,white);
    }
    for (let i=0;i<11;i++) oval(i*138,455,159,i%2 ? '#7dd5bb':'#97dfca',null,0,90+52*Math.sin(i*3.4));
    box(0,429,1280,160,0,'#52c9e6');
    for(let i=0;i<30;i++) box(i*93%1290+9*Math.sin(time+i),435+i*37%98,42,5,3,'#b1f5f6');
    c.save(); c.translate(600+40*Math.sin(time*.25),468+4*Math.sin(time*2));
    c.rotate(.05*Math.cos(time*2));
    path([-51,0,51,0,30,22,-32,22],'#ef6553',ink);
    path([0,-84,0,0],null,ink);
    path([-8,-76,-8,-9,-48,-9],white,ink,3);
    path([8,-58,8,-9,45,-9],gold,ink,3);
    c.restore();
    box(0,533,1280,187,0,'#9bde6a');
    box(0,547,1280,107,0,'#f1cc89');
    box(0,555,1280,89,0,'#ffe2a6');
    for (let i=0;i<54;i++) {
      const px=i*167%1280,py=668+i*13%51;
      if(i%5) path([px-6,py-5,px,py,px+5,py-8],null,'#65bb62',4);
      else {
        for(let j=0;j<5;j++) oval(px+Math.sin(j*1.257)*9,py+Math.cos(j*1.257)*9,6,white);
        oval(px,py,6,'#ffa82c');
      }
    }
  }
  function hazard(x,y,w) {
    box(x,y,w,24,6,gold,ink);
    for(let i=6;i<w-21;i+=33) path([x+i,y+22,x+i+11,y+2,x+i+23,y+2,x+i+12,y+22],ink);
  }
  function tower() {
    for(let i=0;i<5;i++) {
      const h=80+i*101;
      for(const d of [0,1]) {
        const a=[1158+d*72,h,1230-d*72,h+101];
        path(a,null,ink,17); path(a,null,'#efa325',10);
      }
    }
    for(const xx of [1147,1219]) box(xx,55,22,540,5,gold,ink);
    box(1125,574,138,52,10,'#48627b',ink); hazard(1125,570,138);
    box(1122,85,144,122,16,gold,ink,5);
    windowPane(1134,96,120,83);
    // A little hard-hatted cat in the cab.
    path([1155,140,1152,117,1173,130,1214,130,1235,117,1231,142],'#ed9150',ink);
    oval(1194,148,40,'#ffb460',ink,4,27); face(1194,145);
    oval(1194,122,32,gold,ink,4,22);
    box(1155,119,78,10,5,gold,ink,3);
    box(1189,97,10,22,5,'#ffed91');
    for (let i=0;i<4;i++) box(1141+i*14,186,8,12,4,ink);
    oval(1246,192,7,Math.sin(time*4)>0 ? '#ff775b':white,ink,2);

    box(24,16,1231,64,9,'#f49b26',ink,5);
    for(let i=0;i<20;i++) {
      const a=35+i*60;
      path([a,29,a+52,29,a+26,65],'#a0e3ff',ink,3);
    }
    box(21,11,1238,15,7,gold,ink);
    box(21,67,1238,17,7,gold,ink);
  }
  function grab(px,py,carrying) {
    for(const d of [-1,1]) {
      path([px+11*d,94,px+11*d,py-35],null,ink,5);
      oval(px+d*23,78,12,'#617991',ink); oval(px+d*23,78,4,white);
      const jaw = carrying ? 42 : 57;
      path([px+25*d,py-40,px+jaw*d,py-18,px+jaw*d,py-4],null,ink,16);
      path([px+25*d,py-40,px+jaw*d,py-18,px+jaw*d,py-4],null,gold,8);
    }
    box(px-45,85,90,25,9,'#ff7154',ink);
    hazard(px-34,py-52,68);
    box(px-30,py-27,60,25,7,'#ed5647',ink);
    oval(px,py-15,7,carrying ? '#72ffb6':white,ink,2);
  }
  function draw() {
    c.save(); c.lineJoin='round'; c.lineCap='round';
    sky(); tower();
    oval(912,612,218,'#c8945766',null,0,15);
    box(699,560,432,47,10,'#497492',ink);
    box(696,558,434,18,8,'#85cde1',ink);
    for(let i=0;i<6;i++) oval(742+i*69,592,9,placed.has(i) ? '#78fdb5':'#23425c',ink,3);
    for(let i=0;i<6;i++) {
      const px=site(i),py=level(i);
      if(placed.has(i)) { piece(i,px,py); continue; }
      const target = held===i;
      c.save();
      c.globalAlpha = target ? .83 : i>=3 && !row ? .3 : .63;
      box(px-63,py+2,126,112,13,white);
      c.globalAlpha = target ? .65+.19*Math.sin(time*6) : i>=3 && !row ? .17 : .37;
      piece(i,px,py);
      c.restore();
      c.setLineDash([10,8]);
      box(px-63,py+2,126,112,13,null,target ? white : '#2055789c',target ? 6 : 3);
      c.setLineDash([]);
    }
    c.save();
    c.translate(-530*(delivery/.65)**2,0);
    oval(300,631,246,'#c8945766',null,0,13);
    box(72,566,464,42,11,'#cc473e',ink);
    for (const xx of [120,195,409,484]) wheel(xx,603,32);
    box(66,558,473,25,8,'#ff745a',ink);
    hazard(236,574,132);
    for(let i=row*3;i<row*3+3;i++) {
      if(!placed.has(i) && held!==i) piece(i,source(i),442);
    }
    c.restore();

    if (held>=0) piece(held,x,y);
    grab(x,y,held>=0);
    if (pause<=0 && !delivery) {
      // A moving chevron points along the rail toward the next action.
      const tx=held>=0 ? site(held) : focus<0 ? yard(1) : source(focus);
      const dir=Math.sign(tx-x);
      if(Math.abs(tx-x)>67) {
        const px=x+dir*(82+6*Math.sin(time*6));
        path([px-dir*10,132,px+dir*6,148,px-dir*10,164],null,ink,17);
        path([px-dir*10,132,px+dir*6,148,px-dir*10,164],null,gold,9);
      } else if(!moved) {
        const py=335+7*Math.sin(time*5);
        path([x-15,py,x,py+15,x+15,py],null,ink,17);
        path([x-15,py,x,py+15,x+15,py],null,gold,9);
      }
    }
    if(placed.size===6) {
      box(442,123,378,54,24,ink);
      c.fillStyle=white; c.textAlign='center'; c.font='bold 27px sans-serif';
      c.fillText(projects[stage]+' ready!  ★ '+finished,631,158);

      for(let i=-1;i<=1;i++) star(915+i*78,247+Math.abs(i)*30+6*Math.sin(time*6+i),i===0?43:32);
    }
    for(const s of sparks) {
      c.save(); c.translate(s.x,s.y); c.rotate(s.life*8);
      box(-6,-4,12,8,2,s.color); c.restore();
    }
    c.restore();
  }
  function icon() {
    c.save(); c.lineJoin='round'; c.lineCap='round';
    c.scale(.49,.49);
    box(159,-117,54,242,6,gold,ink,7);
    for(let i=0;i<4;i++) path([167,i*49-85,205,i*49-64,167,i*49-43],'#97e6ff',ink,4);
    hazard(131,105,114);
    box(-218,-130,452,34,8,gold,ink,7);
    for(let i=0;i<11;i++) path([-208+39*i,-122,-175+39*i,-122,-192+39*i,-104],ink);
    windowPane(124,-88,114,71); face(181,-57);
    piece(0,-179,17); piece(1,-47,17);
    c.translate(40,-188); grab(46,189,true);
    piece(3,46,189); c.restore();
  }
  return {update,draw,icon};
}
