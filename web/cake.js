'use strict';

function createCake() {
  const c = ctx, tau = Math.PI * 2, ink = '#593344', milk = '#fff9e7';
  const pink = '#ed5777', teal = '#168e86', mint = '#85dfc7', gold = '#ffcb53';
  const sponge = [['#ffcf72','#d98643'],['#ac6245','#763d37'],['#ff99ad','#df6079']];
  const icing = [['#ff87ae','#db497b'],['#a0ead7','#38b5ad'],['#b997ff','#835dce']];
  const names = [['Vanilla','Cocoa','Berry'],['Rose','Mint','Lilac'],['Berries','Stars','Hearts']];
  const steps = ['Sponge','Icing','Topping'];
  const sweets = [pink, gold, mint, '#b890ff', milk];
  let t = 0, order = 0, step = 0, choice = 1, dwell = 0, hint = 0;
  let direction = 0, repeat = 0, pop = 0, spin = 0, served = 0, idle = 0;
  let waitForRelease = false, wish = false;
  const bits = [];
  // Each set of 27 orders includes every recipe once.
  function recipe() {
    const n = (order * 13 + 6) % 27;
    return [n % 3, Math.floor(n / 3) % 3, Math.floor(n / 9)];
  }
  let goal = recipe();

  function at(x,y,s,fn,angle=0) {
    c.save();
    c.translate(x,y);
    c.rotate(angle);
    c.scale(s,s);
    fn();
    c.restore();
  }
  function paint(fill,line,width) {
    if (fill) { c.fillStyle = fill; c.fill(); }
    if (line) { c.lineWidth = width; c.strokeStyle = line; c.stroke(); }
  }
  function oval(x,y,w,h,fill,line,width=4) {
    c.beginPath();
    c.ellipse(x,y,w,h,0,0,tau);
    paint(fill,line,width);
  }
  function box(x,y,w,h,r,fill,line,width=4) {
    r = Math.min(r,w/2,h/2);
    c.beginPath();
    c.moveTo(x+r,y);
    c.arcTo(x+w,y,x+w,y+h,r);
    c.arcTo(x+w,y+h,x,y+h,r);
    c.arcTo(x,y+h,x,y,r);
    c.arcTo(x,y,x+w,y,r);
    c.closePath();
    paint(fill,line,width);
  }
  function path(points,fill,line,width=4) {
    c.beginPath();
    c.moveTo(...points[0]);
    for (const p of points.slice(1)) {
      if (p.length === 2) c.lineTo(...p);
      else if (p.length === 4) c.quadraticCurveTo(...p);
      else c.bezierCurveTo(...p);
    }
    paint(fill,line,width);
  }
  function label(str,x,y,size,color=ink) {
    c.fillStyle = color;
    c.font = '900 '+size+'px "Trebuchet MS", sans-serif';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText(str,x,y);
  }
  function heart(x,y,s,color=pink,line) {
    at(x,y,s,()=>path([[0,19],[-37,-2,-12,-28,0,-12],[12,-28,37,-2,0,19]],color,line,3));
  }
  function star(x,y,r,color=gold,line) {
    const points = [];
    for (let i=0;i<=10;i++) {
      const a=i*tau/10, d=i%2 ? r*.57 : r;
      points.push([x+d*Math.sin(a),y-d*Math.cos(a)]);
    }
    path(points,color,line,3);
  }
  function sweet(i) {
    if (i===0) {
      path([[-20,-6],[-20,-25,20,-25,20,-6],[19,7,8,22,0,22],[-8,22,-19,7,-20,-6]],'#f74958',ink,3);
      for (const x of [-10,0,10]) oval(x,-4,2,3,milk);
      for (const x of [-5,5]) oval(x,6,2,3,milk);
      path([[-17,-16],[-8,-24,-4,-20],[0,-30],[6,-20,17,-20],[11,-12,6,-13],[0,-7],[-6,-14,-17,-16]],'#62cb81',ink,2.5);
    } else if (i===1) star(0,0,24,gold,ink);
    else heart(0,0,1.14,pink,ink);
    if (i) oval(-6,-6,4,3,milk);
  }

  // Local origin is the centre of the bottom of the cake.
  function cake(base,frost,fruit,rotation=0) {
    const [crumb,crust] = sponge[base];
    function layer(y,color,edge) {
      path([[-170,y-50],[-170,y],[-170,y+59,170,y+59,170,y],[170,y-50]],color,edge,5);
    }
    layer(0,crumb,ink);
    layer(-15,crust,crust);
    layer(-25,milk,ink);
    layer(-47,crumb,ink);
    for (let i=0;i<38;i++) {
      const a=i*2.4+rotation;
      if (Math.sin(a)>0) oval(160*Math.cos(a),-84+(i*19%26)+41*Math.sin(a),4,3,crust);
    }
    oval(0,-96,170,44,crumb,ink,5);
    oval(0,-96,145,32,null,crust,3);
    if (frost===undefined) return;
    const [cream,shadow] = icing[frost];
    const edge=[[-170,-96],[-170,-75]];
    for (let i=0;i<10;i++) {
      const x=-170+i*34;
      const y=-75+40*Math.sin((i+1)*Math.PI/10);
      edge.push([x+8,y+30+15*Math.sin(i*4+rotation),x+29,y+27,x+34,y]);
    }
    edge.push([170,-96]);
    path(edge,shadow,ink,5);
    oval(0,-96,170,44,cream,ink,5);
    oval(0,-96,145,33,null,'#ffffff82',5);
    for (let i=0;i<28;i++) {
      const a=i*2.4+rotation, d=Math.sqrt(i/28);
      at(134*d*Math.cos(a),-96+32*d*Math.sin(a),1,
        ()=>box(-6,-2.5,12,5,2.5,sweets[i%5]),a*3);
    }
    if (fruit===undefined) return;
    for (const side of [-1,1]) {
      for (let i=0;i<12;i++) {
        const a=i*tau/12+rotation;
        if ((Math.sin(a)<0?-1:1)!==side) continue;
        at(144*Math.cos(a),-96+35*Math.sin(a),1,()=>{
          oval(0,0,20,11,milk,ink,3);
          oval(0,-8,14,9,milk);
          if (!(i%2)) at(0,-24,.85,()=>sweet(fruit),.2*Math.cos(a));
        });
      }
      if (side<0) at(0,-135,1.75,()=>sweet(fruit));
    }
  }

  function customer(kind,happy) {
    const fur=[milk,'#efaa6c','#ffcc7c','#b6c8ed'][kind];
    for (const sign of [-1,1]) {
      at(58*sign,-50,1,()=>{
        if (!kind) {
          oval(0,-34,28,66,fur,ink,6);
          oval(0,-38,14,46,'#ffb2b4');
        } else if (kind===1) {
          oval(0,-14,38,38,fur,ink,6);
          oval(0,-14,23,23,'#bc7051');
        } else {
          path([[-40,-11],[0,-87,14,-64],[34,-30],[34,12],[-40,-11]],fur,ink,6);
          path([[-15,-19],[7,-48],[19,-13]],'#f89498');
        }
      },sign*.24);
    }
    oval(0,64,80,74,fur,ink,6);
    oval(0,0,103,84,fur,ink,6);
    if (kind>1) for (const i of [-1,0,1]) oval(i*21,-63,6,13,'#59334442');
    for (const sign of [-1,1]) {
      const x=sign*42;
      oval(sign*67,27,19,10,'#ff969a');
      if (happy || t%3.8>3.64) path([[x-12,9],[x,-12,x+12,9]],null,ink,7);
      else {
        oval(x+4,4,11,15,ink);
        oval(x+7,-2,4,5,'white');
      }
      path([[0,20],[sign*6,36,sign*18,23]],null,ink,4);
      at(sign*21,92,1,()=>oval(0,0,23,17,teal,ink),sign*.36);
    }
    oval(0,16,9,6,ink);
    oval(0,92,13,13,mint,ink);
    at(-77,-54,.7,()=>sweet(kind%3),-.4);
  }

  function shop() {
    c.fillStyle='#ffdfbb'; c.fillRect(0,0,1280,720);
    for(let x=0;x<1280;x+=50) box(x,0,24,450,0,'#ffebcc');
    box(30,45,1190,367,72,'#b1e6ed','#cb805d',12);
    oval(775,188,77,77,'#fff6b8');
    for(let i=0;i<3;i++) {
      const x=330+i*269+28*Math.sin(t*.25+i), y=165+i%2*65;
      oval(x,y,75,20,'#ffffef');
      oval(x-16,y-14,32,28,'#ffffef');
      oval(x+23,y-8,30,22,'#ffffef');
    }
    for(let x=42;x<1160;x+=100) {
      const y=275+33*Math.sin(x);
      box(x,y,99,130,7,x%200===42?'#ffc4b3':'#fff0c1');
      path([[x,y],[x+49,y-42],[x+99,y]],'#ed948c');
      for(const dx of [18,60]) box(x+dx,y+15,20,34,10,'#97bdcd');
    }
    for(let i=0;i<26;i++) oval(61+45*i,392,46,51+19*Math.sin(i*7),'#82cfac');
    for(const x of [376,931]) box(x,32,23,374,4,milk,'#cb805d',5);
    box(0,392,1280,42,4,'#db8763',ink);
    for(let i=0;i<16;i++) {
      const x=i*80, color=i%2?milk:'#ff8494';
      path([[x,-4],[x,50],[x,104,x+80,104,x+80,50],[x+80,-4]],color,'#b45960',4);
      box(x+9,4,9,49,5,'#ffffff44');
    }
    c.fillStyle='#ffd2c9'; c.fillRect(0,426,1280,294);
    for(let i=0;i<16;i++) box(i*82,426,41,294,0,'#fff9e765');
    for(let i=0;i<4;i++) box(0,426+i*82,1280,41,0,'#fff9e765');
  }

  function ingredient(i,j) {
    if (!i) at(0,12,.215,()=>cake(j));
    else if (i===1) {
      const [color,edge]=icing[j];
      oval(0,10,35,13,edge,ink);
      path([[-32,7],[-42,-8,-14,-13],[-4,-14,3,-23,-1,-30],[22,-26,20,-14,20,-12],[40,-6,32,7],[20,19,-32,17,-32,7]],color,ink);
      path([[-23,0],[6,0,13,-13]],null,'#ffffffaa',5);
    } else at(0,0,1.06,()=>sweet(j));
  }

  function ticket() {
    for(const x of [1010,1190]) box(x,56,8,86,3,ink);
    box(961,117,284,295,27,'#c57258',ink,5);
    box(968,123,270,274,22,milk);
    for (let i=0;i<3;i++) {
      const y=177+i*85;
      if (i===step && !served) box(978,y-38,250,76,15,'#ffebae');
      at(1021,y,.94,()=>ingredient(i,goal[i]));
      label(steps[i],1119,y,23);
      const done=served || i<step;
      oval(1200,y,17,17,done?teal:'white',done?teal:'#d9a98e',3);
      if (done) path([[1192,y],[1198,y+6],[1209,y-7]],null,milk,5);
      else label(i+1,1200,y,20);
    }
  }

  function tray() {
    box(29,527,1222,171,35,'#c97459',ink,5);
    box(31,522,1218,164,34,'#fff3d4',ink,5);
    label('Match the',163,579,28);
    label(steps[step]+'!',163,620,37,teal);
    for(let i=0;i<3;i++) {
      const x=441+i*218, selected=i===choice;
      const y=selected?588:607;
      const target=i===goal[step] && (hint>0 || idle>4);
      box(x-99,y-63,198,134,24,selected?'#ca7339':'#e5b09b',ink);
      box(x-99,y-68,198,128,24,selected?'#ffdc69':'#fffefa',ink,5);
      at(x,y-20,1.22,()=>ingredient(step,i));
      label(names[step][i],x,y+34,25);
      if (target) star(x+68,y-43,17+3*Math.sin(t*7),gold,ink);
      if (selected) {
        const d=3*Math.sin(t*5);
        path([[x-18,y-89+d],[x+18,y-89+d],[x,y-73+d],[x-18,y-89+d]],pink,ink,5);
        if(dwell>0) box(x-80,y+48,160*clamp(dwell/.65,0,1),8,4,teal);
      }
    }
    for (const sign of [-1,1]) {
      const x=659+sign*347;
      path([[x-sign*7,590],[x+sign*6,605],[x-sign*7,620]],null,ink,8);
    }
    for (let i=0;i<2;i++) {
      const y=580+i*53;
      oval(1067,y,21,21,i?pink:teal,ink,3);
      label(i?'R':'L',1067,y,24,milk);
      label(i?'Hint':'Pick',1151,y,27);
    }
  }

  function draw() {
    c.save();
    c.lineJoin=c.lineCap='round';
    shop();
    const jump=served?Math.abs(Math.sin(served*7))*23:Math.sin(t*3)*4;
    c.save();
    c.beginPath();
    c.rect(0,0,350,420);
    c.clip();
    at(186,306-jump,1,()=>customer(order%4,served));
    c.restore();
    box(0,411,348,19,7,'#eb9d72',ink);
    for(const x of [120,252]) oval(x,411,29,19,[milk,'#efaa6c','#ffcc7c','#b6c8ed'][order%4],ink,5);
    at(302,160+Math.sin(t*2)*4,1,()=>{
      box(-127,-84,254,168,60,'white',ink,5);
      path([[-75,81],[-93,112],[-32,81]],'white',ink,5);
      at(0,31,.56,()=>cake(...goal));
      heart(91,-49,.62);
    });
    ticket();
    oval(670,475,245,30,'#ae524e42');
    oval(670,470,114,21,teal,ink,5);
    path([[580,464],[634,453,617,395],[723,395],[706,453,760,464],[725,482,615,482,580,464]],mint,ink,5);
    oval(670,398,226,60,teal,ink,6);
    oval(670,385,226,60,milk,ink,6);
    oval(670,385,207,51,null,'#ffc4aa',5);
    const preview=goal.slice(0,step);
    preview.push(choice);
    at(670,374,1.15+pop*.1,()=>cake(preview[0],preview[1],preview[2],spin));
    if (served) {
      if (order % 3 === 2) {
        box(659,239,16,63,5,pink,ink);
        for(let i=0;i<3;i++) box(660,252+i*14,14,5,2,milk);
        if(!wish) oval(667,225,9,16+2*Math.sin(t*18),gold);
      }
      box(301,545,678,113,55,teal,ink,6);
      label(order%3===2 && !wish ? 'Make a wish!' : 'Delicious!',640,605,55,milk);
      for(let i=0;i<3;i++) heart(100+i*87,180-((t*68+i*32)%105),.7);
    } else tray();
    for(const b of bits) at(b.x,b.y,b.life,()=>box(-6,-10,12,20,5,b.color),b.angle);
    c.restore();
  }

  function match() {
    pop=1;
    const last=step===2;
    if(last) sounds.play('party', 1, 0.8);
    else sounds.play('squish', 1 + step * 0.2, 0.18);
    for(let i=0;i<(last?64:20);i++) {
      const a=Math.random()*tau, speed=160+Math.random()*330;
      bits.push({x:670,y:265,vx:Math.cos(a)*speed,vy:Math.sin(a)*speed-180,
        color:sweets[i%5],life:1,angle:a,spin:Math.random()*7-3.5});
    }
    if(last) { score++; served=order%3===2?3.5:2.2; wish=false; }
    else {
      step++;
      choice=(goal[step]+1+order%2)%3;
    }
    dwell=idle=hint=0;
  }

  function showHint() {
    if(!hint) sounds.play('sonar', 1.35, 0.8);
    hint=2;
  }

  function update(dt,p) {
    t+=dt;
    pop=Math.max(0,pop-3*dt);
    spin+=(p.u*3+p.v*2)*dt;
    for(let i=bits.length-1;i>=0;i--) {
      const b=bits[i];
      b.x+=b.vx*dt; b.y+=b.vy*dt; b.vy+=600*dt;
      b.angle+=b.spin*dt;
      b.life-=dt*.8;
      if(b.life<=0) bits.splice(i,1);
    }
    const axis=Math.abs(p.x)>=Math.abs(p.y)?p.x:p.y;
    const dir=Math.abs(axis)>.5?Math.sign(axis):0;
    if(served) {
      if(order%3===2 && !wish && (p.pressA || p.pressB || Math.abs(axis)>.5 || served<1.3)) {
        wish=true;
        score++;
        sounds.play('whoosh',1.25);
      }
      waitForRelease=!!dir;
      served=Math.max(0,served-dt);
      if(!served) {
        order++;
        goal=recipe();
        step=0;
        choice=(goal[0]+1)%3;
        direction=0;
      }
      return;
    }
    idle+=dt;
    if(p.b || p.pressB) showHint();
    else hint=Math.max(0,hint-dt);
    // A parked controller shouldn't complete the next customer's order.
    if(!dir) waitForRelease=false;
    if(waitForRelease) return;
    repeat-=dt;
    // A held stick stops on the matching card so a child can keep pushing.
    if(dir && (dir!==direction || (repeat<=0 && choice!==goal[step]))) {
      choice=(choice+dir+3)%3;
      sounds.play('pop', 1.3, 0.12);
      idle=dwell=0;
      repeat=.55;
    }
    direction=dir;
    if(choice===goal[step]) {
      dwell+=dt;
      if(dwell>=.65 || p.pressA || p.a) match();
    } else if(p.pressA) showHint();
  }

  function icon() {
    c.save();
    c.lineJoin=c.lineCap='round';
    at(-62,9,.42,()=>customer(0,false));
    oval(28,47,93,20,mint,ink,3);
    at(28,32,.48,()=>cake(0,0,0));
    star(111,-36,12,gold,ink);
    heart(-7,-51,.63,pink,ink);
    c.restore();
  }
  return {update,draw,icon};
}
