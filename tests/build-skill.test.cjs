const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const html=fs.readFileSync(require.resolve('../index.html'),'utf8');
const functions=html.slice(html.indexOf('function activeBuiltWalls(){'),html.indexOf('function pointSegDistance('));
const overlap=(a,b,m=0)=>a.x<b.x+b.w+m&&a.x+a.w+m>b.x&&a.y<b.y+b.h+m&&a.y+a.h+m>b.y;
function harness(){
 const c={p:{x:500,y:500,body:0},covers:[],objects:[],builtWalls:[],water:[],base:{x:-1000,y:-1000,w:1,h:1},
  WW:3000,WH:3000,stageMode:'base',now:1000,performance:{now:()=>c.now},ov2:overlap,coverHitRect:o=>o.noHit&&!o.indoorDoor?null:o,objectHitRect:o=>o,
  circleHitsRect:(x,y,r,q)=>x+r>q.x&&x-r<q.x+q.w&&y+r>q.y&&y-r<q.y+q.h,
  burst(){},sfx(){},say(t){c.message=t;}};
 const segment=(a,b,r,pad)=>{
  if(!r)return false;
  const steps=Math.ceil(Math.hypot(b.x-a.x,b.y-a.y));
  for(let i=0;i<=steps;i++){const t=steps?i/steps:0,x=a.x+(b.x-a.x)*t,y=a.y+(b.y-a.y)*t;
   if(x>=r.x-pad&&x<=r.x+r.w+pad&&y>=r.y-pad&&y<=r.y+r.h+pad)return true;
  }return false;
 };
 c.segmentHitsCover=(a,b,r,pad)=>!r.noHit&&segment(a,b,r,pad);c.segmentHitsObject=segment;
 c.coversInBox=(x,y,x2,y2)=>c.covers.filter(r=>overlap(r,{x,y,w:x2-x,h:y2-y}));
 c.objectsInBox=(x,y,x2,y2)=>c.objects.filter(r=>overlap(r,{x,y,w:x2-x,h:y2-y}));
 c.indoorFloorEdgeBlocked=(_p,x,y)=>x<470||x>570||y<480||y>520;
 vm.createContext(c);vm.runInContext(functions,c);return c;
}
function safe(c,obstacles){
 for(const q of c.builtWalls.at(-1).parts){
  assert.ok(!c.circleHitsRect(c.p.x,c.p.y,14,q),'keep player clear');
  for(const o of obstacles)assert.ok(!overlap(q,o,2),'no obstacle overlap');
  assert.ok(q.x>=6&&q.x+q.w<=c.WW-6&&q.y>=6&&q.y+q.h<=c.WH-6);
 }
}
test('open ground retains the original full wall and facing in eight directions',()=>{
 for(let i=0;i<8;i++){
  const c=harness();c.p.body=i*Math.PI/4;assert.equal(c.placeBuildWall(),true);safe(c,[]);
  const parts=c.builtWalls[0].parts;assert.equal(parts.length,i%2?7:1);
  if(!(i%2))assert.equal(Math.max(parts[0].w,parts[0].h),88);
 }
});
test('blocked default position moves to nearby free space around covers, cargo, water and headquarters',()=>{
 for(const type of ['covers','objects','water','base']){
  const c=harness(),o={x:548,y:450,w:30,h:100};if(type==='base')c.base=o;else c[type].push(o);
  assert.equal(c.placeBuildWall(),true,type);safe(c,[o]);
 }
});
test('narrow spaces shorten the wall instead of rejecting the skill',()=>{
 const c=harness(),walls=[{x:450,y:400,w:150,h:80},{x:450,y:520,w:150,h:80},{x:400,y:400,w:70,h:200},{x:570,y:400,w:80,h:200}];
 c.covers.push(...walls);assert.equal(c.placeBuildWall(),true);safe(c,walls);
 assert.ok(c.builtWalls[0].parts.every(q=>q.h<=36));
});
test('upper-floor edges and automatic door panels remain free, including open doors',()=>{
 const c=harness();c.stageMode='indoor';const door={x:540,y:480,w:12,h:40,indoorDoor:true,noHit:true};c.covers.push(door);
 assert.equal(c.placeBuildWall(),true);safe(c,[door]);
 for(const q of c.builtWalls[0].parts)assert.ok(q.x>=470&&q.x+q.w<=570&&q.y>=480&&q.y+q.h<=520);
});
test('an enclosed player cannot build through walls and failure adds nothing',()=>{
 const c=harness();c.covers.push({x:480,y:480,w:40,h:4},{x:480,y:516,w:40,h:4},{x:480,y:480,w:4,h:40},{x:516,y:480,w:4,h:40});
 assert.equal(c.placeBuildWall(),false);assert.equal(c.covers.length,4);assert.equal(c.builtWalls.length,0);
});
test('five successful builds are allowed; the sixth is rejected and destroyed walls free a slot',()=>{
 const c=harness();for(let i=0;i<5;i++){c.p.x=100+i*150;assert.equal(c.placeBuildWall(),true);}
 assert.equal(c.builtWalls.length,5);assert.equal(c.placeBuildWall(),false);assert.match(c.message,/5/);
 const gone=c.builtWalls[0].parts;c.covers=c.covers.filter(q=>!gone.includes(q));c.p.x=100;
 assert.equal(c.placeBuildWall(),true);assert.equal(c.builtWalls.length,5);
});
test('placement queries local obstacles only once per press',()=>{
 const c=harness();let coverQueries=0,objectQueries=0;
 c.coversInBox=()=>{coverQueries++;return[]};c.objectsInBox=()=>{objectQueries++;return[]};
 assert.equal(c.placeBuildWall(),true);assert.equal(coverQueries,1);assert.equal(objectQueries,1);
});
test('moving builds behind actual travel in eight directions, even when facing elsewhere',()=>{
 for(let i=0;i<8;i++){
  const c=harness(),angle=i*Math.PI/4;
  c.p.body=angle+Math.PI/2;c.p.buildMoveX=Math.cos(angle)*2;c.p.buildMoveY=Math.sin(angle)*2;
  assert.equal(c.placeBuildWall(),true);safe(c,[]);
  for(const q of c.builtWalls[0].parts)for(const x of [q.x,q.x+q.w])for(const y of [q.y,q.y+q.h])
   assert.ok((x-c.p.x)*Math.cos(angle)+(y-c.p.y)*Math.sin(angle)<0,'entire wall behind travel');
 }
});
test('stopping immediately restores front placement without remembering previous travel',()=>{
 const c=harness();c.p.buildMoveX=2;assert.equal(c.placeBuildWall(),true);
 assert.ok(c.builtWalls[0].parts.every(q=>q.x+q.w<c.p.x));
 c.p.buildMoveX=0;c.p.buildMoveY=0;assert.equal(c.placeBuildWall(),true);
 assert.ok(c.builtWalls[1].parts.every(q=>q.x>c.p.x));
});
test('rear obstruction adapts behind the player instead of switching to the front',()=>{
 const c=harness();c.p.buildMoveX=2;const obstacle={x:424,y:450,w:30,h:100};c.covers.push(obstacle);
 assert.equal(c.placeBuildWall(),true);safe(c,[obstacle]);
 assert.ok(c.builtWalls[0].parts.every(q=>q.x+q.w<c.p.x));
});
test('current-frame travel tracking includes wall slides and clears on a stationary frame',()=>{
 const start=html.indexOf(" if(skill==='build'){p.buildMoveX="),end=html.indexOf('\n',start);
 const c={skill:'build',p:{x:500,y:502},buildStartX:500,buildStartY:500};vm.createContext(c);
 vm.runInContext(html.slice(start,end),c);assert.equal(c.p.buildMoveX,0);assert.equal(c.p.buildMoveY,2);
 c.buildStartY=502;vm.runInContext(html.slice(start,end),c);assert.equal(c.p.buildMoveX,0);assert.equal(c.p.buildMoveY,0);
});
test('walls survive off-screen until ten seconds, then release collision and their build slot',()=>{
 const c=harness();c.placeBuildWall();const unrelated={x:20,y:20,w:10,h:10};c.covers.push(unrelated);
 c.now=10999;c.cleanBuiltWalls(2500,2500);assert.equal(c.builtWalls.length,1);assert.ok(c.covers.length>1);
 c.now=11000;c.cleanBuiltWalls(500,500);assert.equal(c.builtWalls.length,0);assert.deepEqual(Array.from(c.covers),[unrelated]);
 assert.equal(c.placeBuildWall(),true);
});
test('walls remain visible and solid until expiry',()=>{
 const c=harness();c.placeBuildWall();const wall=c.builtWalls[0],count=c.covers.length;
 for(const [age,hidden] of [[0,false],[8499,false],[8500,true],[8750,false],[9000,true],[9250,false],[9500,true],[9750,false],[9999,false]]){
  c.now=1000+age;c.cleanBuiltWalls(500,500);assert.equal(wall.blinkHidden,false,'age '+age);assert.equal(c.covers.length,count);
 }
 c.now=11000;c.cleanBuiltWalls(500,500);assert.equal(c.covers.length,0);
});
test('damaged wall pieces retain expiry without blinking',()=>{
 const c=harness();c.placeBuildWall();
 Object.assign(c,{coverFragmentRect:o=>o,coverHitCircle:()=>null,rockHitEllipse:()=>null,FRAG_COLORS:{1:['#777']},CCol:[],
  markFragmentRenderRemoved(){},markFragmentRenderDirty(){}});
 vm.runInContext(html.slice(html.indexOf('function carve('),html.indexOf('function useSkill(')),c);
 const wall=c.builtWalls[0],part=wall.parts[0];c.carve(part.x+part.w/2,part.y+part.h/2,7,false,null);
 assert.ok(c.covers.length>1);assert.ok(c.covers.every(q=>q.fr&&q.buildGroup===wall));
 c.now=9500;c.cleanBuiltWalls(500,500);assert.equal(c.builtWalls.length,1);assert.equal(wall.blinkHidden,false);
 assert.ok(c.covers.every(q=>!q.buildGroup.blinkHidden));
 c.now=11000;c.cleanBuiltWalls(500,500);assert.equal(c.covers.length,0);assert.equal(c.builtWalls.length,0);
});

test('small walls share exactly five normal wall units and destroyed groups release capacity',()=>{
 const c=harness();for(let i=0;i<20;i++){c.p.x=100+i*120;assert.equal(c.placeBuildWall(true),true);}
 assert.equal(c.placeBuildWall(true),false);assert.equal(c.placeBuildWall(),false);
 const removed=c.builtWalls.slice(0,4).flatMap(w=>w.parts);c.covers=c.covers.filter(q=>!removed.includes(q));c.p.x=100;
 assert.equal(c.placeBuildWall(),true);assert.equal(c.builtWalls.reduce((n,w)=>n+w.buildCost,0),440);
});
test('holding locks facing, starts small construction after threshold, stops on release and respects charge',()=>{
 const c=harness();c.skill='build';c.keys={KeyS:true};c.p.scd=0;c.p.ang=0;c.setSkillCooldown=t=>{c.p.scd=t;};
 c.updateBuildHold(.1);assert.equal(c.builtWalls.length,0);c.p.body=1;c.p.ang=2;c.updateBuildHold(.21);
 assert.equal(c.p.body,0);assert.equal(c.p.ang,0);assert.equal(c.builtWalls.length,1);assert.equal(c.builtWalls[0].buildCost,22);
 c.updateBuildHold(1);assert.equal(c.builtWalls.length,1,'standing cannot pile up walls');
 c.p.x+=120;c.updateBuildHold(.2);assert.equal(c.builtWalls.length,2);c.keys.KeyS=false;c.updateBuildHold(.01);assert.equal(c.p.buildHold,null);assert.equal(c.p.scd,1.5);
 c.keys.KeyS=true;c.updateBuildHold(1);assert.equal(c.builtWalls.length,2,'cooldown blocks a new hold');
});

test('held small walls stay ahead of locked facing regardless of travel direction',()=>{
 for(let i=0;i<8;i++)for(const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1],[0,0]]){
  const c=harness();c.p.body=i*Math.PI/4;c.p.buildMoveX=dx;c.p.buildMoveY=dy;
  assert.equal(c.placeBuildWall(true),true);safe(c,[]);
  for(const q of c.builtWalls[0].parts)for(const [x,y] of [[q.x,q.y],[q.x+q.w,q.y+q.h]])assert.ok((x-c.p.x)*Math.cos(c.p.body)+(y-c.p.y)*Math.sin(c.p.body)>0);
 }
});

test('normal and small walls emit placement smoke exactly once at expiry',()=>{
 for(const small of [false,true]){const c=harness(),smoke=[];c.burst=(...args)=>smoke.push(args);c.placeBuildWall(small);const placed=smoke[0];c.now=10999;c.cleanBuiltWalls();assert.equal(smoke.length,1);c.now=11000;c.cleanBuiltWalls();assert.deepEqual(smoke[1],placed);c.cleanBuiltWalls();assert.equal(smoke.length,2);}
});
