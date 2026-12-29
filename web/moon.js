function createMoon() {
  const c = ctx, {sin, cos, PI, hypot} = Math, tau = PI * 2;
  const ink = '#18204d', white = '#fff9df', mint = '#79ffdd', sun = '#ffd548';
  const worlds = [
    ['Bubble Bay', '#111645', '#5340a4', '#fa90b9', '#8765cb', '#534298', '#352c73', '#ffa262'],
    ['Mint Peaks', '#081939', '#10648d', '#72efcf', '#429abe', '#305c98', '#21366d', '#fc85b6'],
    ['Peach Crater', '#30194d', '#aa437e', '#ffbc73', '#ce7093', '#914684', '#542b64', '#68edcf']
  ];
  const span = 3700;
  let t = 0, stage = 0, base = 0, launch = 0, fuel = 0, collected = 0;
  let x = 0, y = floor(0), vx = 0, vy = 0, tilt = 0, cam = -300;
  let grounded = true, boost = false, jumping = false, dx = 95, dy = -119;
  const particles = [];
  function terrain(s) {
    return 527 + 46*sin(s/178) - 25*sin(s/87) + 10*sin(s/54);
  }
  function floor(s) { return (terrain(s-49)+terrain(s+49))/2 - 30; }
  function random(i) { const a = sin(i*78.233)*43758.5453; return a-Math.floor(a); }
  function burst(X,Y,n,colors) {
    for(let i=0;i<n;i++) {
      const a = Math.random()*tau, speed = 75+Math.random()*240;
      particles.push({x:X,y:Y,u:speed*cos(a),v:speed*sin(a)-90,
        life:0.6+Math.random()*0.5,color:colors[i%colors.length]});
    }
  }
  const geysers = [1040, 2110, 2860];
  function starPos(i) {
    const s = base + 410 + 535*Math.floor(i/2) + (i%2)*206;
    return [s,terrain(s)-(i%2 ? 262 : 89)+7*sin(t*3+i)];
  }
  function update(dt,p) {
    t += dt;
    for(let i=particles.length-1;i>=0;i--) {
      const f=particles[i];
      f.x+=f.u*dt; f.y+=f.v*dt; f.v+=440*dt;
      if((f.life-=dt)<=0) particles.splice(i,1);
    }
    const jump = p.a || p.y < -0.55;
    const thrust = (p.b || p.y>0.6) && !launch;
    if(thrust && !boost) sounds.play('whoosh', 1.25, 0.65);
    boost = thrust;
    if(launch) {
      launch += dt;
      if(launch >= 2.6) {
        stage++; base+=span; launch=0; fuel=0; collected=0;
        x=base; y=floor(x); cam=x-300;
        grounded=true; vx=vy=tilt=0;
      }
    }
    if(!launch && grounded && ((jump && !jumping) || p.pressA)) {
      vy=-525; grounded=false;
      sounds.play('spring', 1, 0.25);
      burst(x,y+20,8,[white,mint]);
    }
    jumping=jump;
    const target = launch ? 0 : (Math.abs(p.x)>0.1 ? p.x : boost ? 1 : 0)*(boost?620:385);
    const aimed = hypot(p.u,p.v)>0.15;
    dx += ((aimed ? p.u*238 : 95)-dx)*(1-Math.exp(-11*dt));
    dy += ((aimed ? -111+p.v*196 : -119+sin(t*3)*9)-dy)*(1-Math.exp(-11*dt));
    for(let left=dt;left>0;left-=1/90) {
      const h=Math.min(left,1/90);
      vx+=(target-vx)*(1-Math.exp(-h*6));
      const prev=x;
      x=clamp(x+vx*h,base-220,base+span-220);
      const ground=floor(x), slope=(terrain(x+49)-terrain(x-49))/98;
      if(grounded) {
        vy=(ground-floor(prev))/h;
        y=ground;
        const vent = geysers.find(s => Math.abs(x-base-s)<42);
        if (!launch && vent !== undefined && Math.abs(vx)>85) {
          grounded=false; vy=-455;
          sounds.play('spring', 0.88, 0.3);
          burst(x,y+20,14,[mint,white]);
        }
        // A fast ascent carries the wheels clear of a crest.
        if(vy < -155 && floor(x+Math.sign(vx)*60)>ground+vy*60/Math.abs(vx)+7) grounded=false;
      } else {
        vy+=905*h; y+=vy*h;
        if(y>=ground) {
          if(vy>210) {
            sounds.play('thunk', 0.8, 0.30);
            burst(x,y+20,9,[white,'#c7abff']);
          }
          y=ground; vy=0; grounded=true;
        }
      }
      const angle=grounded ? Math.atan(slope) : clamp(vy/1400,-0.36,0.36)*Math.sign(vx);
      tilt+=(angle-tilt)*(1-Math.exp(-15*h));
    }
    dy=Math.min(dy,terrain(x+dx)-y-42);
    cam+=(x-300-cam)*(1-Math.exp(-6*dt));
    for(let i=0;i<12;i++) {
      if(collected & (1<<i)) continue;
      const [sx,sy]=starPos(i);
      if(hypot(x+dx-sx,y+dy-sy)<69 || hypot(x-sx,y-50-sy)<103 ||
          (!(i%2) && Math.abs(x-sx)<67)) {
        collected|=1<<i;
        sounds.play('spark', i%2 ? 1.3 : 1, 0.12);
        if(!(i%2)) fuel++;
        score+=i%2 ? 3 : 1;
        burst(sx,sy,18,[white,i%2 ? mint : sun]);
      }
    }
    if(!launch && fuel===6 && x>=base+span-220) {
      launch=0.001; vx=0; score+=5;
      sounds.play('party', 1.05, 0.8);
      sounds.play('whoosh', 0.8, 0.5);
      burst(base+span,terrain(base+span)-170,50,[mint,sun,white,'#ff6e9a']);
    }
  }

  function move(X,Y,a=0,scale=1) {
    c.save(); c.translate(X,Y); c.rotate(a); c.scale(scale,scale);
  }
  function paint(color,line,w) {
    if(color) { c.fillStyle=color; c.fill(); }
    if(line) { c.strokeStyle=line; c.lineWidth=w; c.stroke(); }
  }
  function oval(X,Y,r,color,h=r,line=null,w=3) {
    c.beginPath(); c.ellipse(X,Y,r,h,0,0,tau); paint(color,line,w);
  }
  function path(points,color,line,w=3) {
    c.beginPath(); c.moveTo(points[0],points[1]);
    for(let i=2;i<points.length;i+=2) c.lineTo(points[i],points[i+1]);
    if(color)c.closePath();
    paint(color,line,w);
  }
  function box(X,Y,W,H,r,color,line,w=3) {
    c.beginPath();
    c.moveTo(X+r,Y); c.arcTo(X+W,Y,X+W,Y+H,r); c.arcTo(X+W,Y+H,X,Y+H,r);
    c.arcTo(X,Y+H,X,Y,r); c.arcTo(X,Y,X+W,Y,r); c.closePath();
    paint(color,line,w);
  }
  function label(msg,X,Y,size,color=white) {
    c.font='900 '+size+'px system-ui, sans-serif'; c.textAlign='center';
    c.textBaseline='middle'; c.fillStyle=color; c.fillText(msg,X,Y);
  }
  function star(X,Y,r,color) {
    const pts=[];
    for(let i=0;i<10;i++) {
      const a=i*PI/5, k=i%2 ? r*0.57 : r;
      pts.push(X+sin(a)*k,Y-cos(a)*k);
    }
    path(pts,color,white,r*0.11);
  }
  function buggy(spin,thrust) {
    if(thrust) {
      path([-72,-35,-143-12*sin(t*40),-24,-69,-12], '#ff7054');
      path([-72,-32,-119,-24,-71,-17], sun);
    }
    path([-72,-42,-88,-101],null,ink,6);
    oval(-88,-101,8,'#ff6171',8,white,3);
    box(-86,-40,32,31,7,'#66749b',ink,5);
    oval(4,-51,53,'#79dbff',53,ink,6);
    oval(4,-54,47,'#3283bd',44);
    // Tiny pilot with springy feelers under a glass canopy.
    path([-10,-65,-18,-81,7,-66,18,-81],null,mint,4);
    for(const s of [-18,18]) oval(s,-81,5,mint);
    oval(3,-54,31,mint,24,ink,4);
    for(const s of [-7,19]) {
      oval(s,-57,4,ink,6); oval(s+1,-59,1.5,white);
      oval(s+Math.sign(s)*6,-48,5,'#ff91ac',3);
    }
    c.beginPath(); c.arc(6,-51,5,0.15,PI-0.15); paint(null,ink,3);
    c.beginPath(); c.arc(4,-51,43,3.54,4.27); paint(null,white,6);
    oval(-13,-91,3,white);
    box(-76,-44,153,49,21,'#ef6632',ink,6);
    box(-70,-42,139,25,12,'#ffad31');
    box(-61,-43,118,7,3,'#ffdf78');
    box(62,-36,20,19,8,white,ink,4);
    for(let i=-1;i<=1;i++) box(i*10-3,-29,6,14,3,ink);
    for(const s of [-49,49]) {
      move(s,0,spin);
      oval(0,0,31,ink);
      for(let j=0;j<12;j++) {
        c.rotate(PI/6); box(-6,-30,12,7,2,'#525880');
      }
      oval(0,0,20,'#afcaf0'); oval(0,0,14,white);
      oval(0,0,9,'#ff962d',9,ink,3);
      for(let j=0;j<3;j++) { c.rotate(tau/3); oval(0,16,2,ink); }
      c.restore();
    }
  }
  function icon() {
    move(0,31,0,0.90); c.lineJoin=c.lineCap='round';
    star(108,-67,19,sun); star(-116,-45,10,mint);
    buggy(0,false); c.restore();
  }
  function sky(w) {
    const g=c.createLinearGradient(0,0,0,515);
    g.addColorStop(0,w[1]); g.addColorStop(0.58,w[2]); g.addColorStop(1,w[3]);
    c.fillStyle=g; c.fillRect(0,0,1280,720);
    for(let i=1;i<=116;i++) {
      const X=((random(i)*1400-cam*0.045)%1400+1400)%1400-60,Y=random(i+927)*400;
      c.globalAlpha=0.62+0.33*sin(i+t*2);
      if(i%11===0) {
        oval(X,Y,7,white,1.5); oval(X,Y,1.5,white,8);
      } else oval(X,Y,0.8+random(i+21)*1.5,white);
    }
    c.globalAlpha=1;
    move(964-0.032*(cam-base),191,-0.27);
    oval(0,0,171,null,38,'#ffaac3',12);
    oval(0,0,97,'#fff0c822'); oval(0,0,88,w[7]);
    c.save(); c.clip();
    for(const [Y,H,color] of [[-60,15,'#fff1c760'],[-38,6,'#fff1c780'],[-19,20,'#a2398144'],[30,12,'#fff1c770'],[50,39,'#9b3b8644']]) {
      c.fillStyle=color; c.fillRect(-90,Y,180,H);
    }
    c.beginPath(); c.arc(0,0,88,0,tau); c.arc(-17,-18,88,0,tau,true);
    c.fillStyle='#62217530'; c.fill('evenodd'); c.restore();
    for(const r of [171,156]) {
      c.beginPath(); c.ellipse(0,0,r,r*0.22,0,0,PI);
      paint(null,r===171?'#ffe9a7':'#ffc2c4',r===171?12:4);
    }
    c.restore();
    for(let layer=0;layer<2;layer++) {
      const scroll=cam*(0.15+layer*0.22);
      const points=[-10,720];
      for(let j=Math.floor(scroll/65)-1;j<=scroll/65+21;j++) {
        const X=j*65-scroll,Y=398+layer*64+sin(j*0.78)*39-random(j+layer*14)*62;
        points.push(X,Y);
      }
      points.push(1380,720);
      path(points,w[4+layer],w[3+layer],5);
    }
  }
  function landscape(w) {
    const pts=[-30,740];
    for(let s=Math.floor(cam/10)*10-20;s<cam+1320;s+=10) pts.push(s-cam,terrain(s));
    pts.push(1320,740);
    path(pts,w[6],w[3],8);
    c.save(); c.clip();
    c.translate(0,19); path(pts,null,w[4],30); c.translate(0,-19);
    for(let i=Math.floor(cam/82)-1;i<cam/82+18;i++) {
      const s=i*82+random(i)*33, Y=terrain(s)+62+random(i+3)*84;
      const r=10+random(i+5)*33;
      oval(s-cam,Y+4,r,w[5],r*0.32);
      oval(s-cam,Y,r,'#100d394d',r*0.30);
      oval(s-cam-22,Y+31,6,w[5],3);
    }
    c.restore();
    for(let i=Math.floor(cam/357);i<(cam+1310)/357;i++) {
      const X=i*357+115-cam,Y=terrain(i*357+115);
      move(X,Y,0,0.7+random(i)*0.6);
      for(const k of [-1,0,1]) {
        move(k*11,0,k*0.36,k?0.68:1);
        path([-10,0,-12,-29,0,-52,12,-29,9,0],w[3]);
        path([0,-52,12,-29,9,0,0,0],w[4]); c.restore();
      }
      oval(0,0,30,w[4],6); c.restore();
    }
  }
  function rocket() {
    move(base+span-cam,terrain(base+span));
    box(-93,-16,186,22,10,'#8894ce',ink,5);
    for(let i=0;i<6;i++) oval(-65+i*26,-6,6,i<fuel?mint:ink);
    c.translate(0,-18-185*launch*launch);
    if(launch) {
      path([-19,0,0,92+sin(48*t)*18,19,0],'#ff7253');
      path([-12,0,0,59,12,0],sun);
    }
    path([-53,0,-48,-43,0,-89,48,-43,53,0,0,-28],'#ff6262',ink,5);
    box(-23,-24,46,26,6,'#7479ae',ink,4);
    oval(0,-85,35,white,74,ink,5);
    path([-30,-122,0,-172,30,-122],'#ff6262',ink,4);
    oval(0,-86,21,'#54cde4',21,ink,6); oval(-6,-93,6,white);
    c.restore();
  }
  function draw() {
    c.save(); c.lineJoin=c.lineCap='round';
    const w=worlds[stage%worlds.length];
    sky(w); landscape(w);
    if(base+span-cam<1410) rocket();
    for(const vent of geysers) {
      const s=base+vent, X=s-cam;
      if(X< -40 || X>1320) continue;
      const Y=terrain(s);
      oval(X,Y,35,w[4],10);
      for(let j=0;j<7;j++) {
        const phase=(t*1.7+j/7)%1;
        oval(X+18*sin(j*2.4),Y-phase*72,4+phase*6,mint+'aa');
      }
    }
    for(let i=0;i<12;i++) {
      if(collected & (1<<i)) continue;
      const [s,Y]=starPos(i),X=s-cam;
      if(X< -60 || X>1340) continue;
      const color=i%2 ? mint : sun, r=i%2 ? 19 : 28;
      move(X,Y,0.14*sin(t*3+i));
      oval(0,0,r*1.52,color+'24');
      star(0,0,r,color);
      oval(-r/6,-1,2,ink,3); oval(r/6,-1,2,ink,3);
      c.restore();
    }
    const X=x-cam;
    oval(X,terrain(x)+3,83,'#13153569',10);
    move(X,y,tilt); buggy(x/30,boost); c.restore();
    move(X+dx,y+dy,sin(t*4)*0.08);
    oval(0,12,8,mint,6+sin(t*16)*2);
    box(-24,-16,48,31,15,white,ink,4);
    box(-17,-10,34,19,9,ink);
    for(const k of [-6,6]) oval(k,-1,3,mint,5);
    c.restore();
    for(const f of particles) {
      c.globalAlpha=Math.min(1,f.life*3);
      oval(f.x-cam,f.y,Math.min(5,f.life*10),f.color);
    }
    c.globalAlpha=1;
    box(393,17,494,62,31,'#151539da','#ffffff44',2);
    label((stage+1)+' · '+w[0],535,48,24);
    for(let i=0;i<6;i++) {
      const X=684+i*33;
      if(i<fuel) star(X,48,15,sun);
      else oval(X,48,10,'#45476c',10,'#898bbb',2);
    }
    if(launch) {
      label('Lift off!',640,159,57);
    } else {
      box(1051,22,204,53,26,'#151539da');
      label(Math.ceil((base+span-220-x)/10)+' m  ➜',1153,47,25);
    }
    c.restore();
  }
  return {update,draw,icon};
}
