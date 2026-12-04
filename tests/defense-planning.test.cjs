const {test}=require('node:test'),assert=require('node:assert/strict'),path=require('node:path');
const {createGameEngine}=require('./helpers/game-engine.cjs'),root=path.join(__dirname,'..');
function start(){const h=createGameEngine(root);h.run("defenseTest=true;stageMode='indoor';indoorBeginner=false;reset(false);drawDefensePlan()");return h;}
function place(h,kind){h.c.kind=kind;assert.equal(h.run(`(()=>{const fp=indoorWorld.floors[0].footprint;for(let y=fp.y+100;y<fp.y+fp.h-100;y+=90)for(let x=fp.x+90;x<fp.x+fp.w-90;x+=90)if(defensePlace(kind,x,y))return true;return false;})()`),true);}
function events(h){h.run(`function planEvent(x,y,id=1){const t=defenseState.planTransform;return{pointerId:id,button:0,clientX:t.ox+x*t.scale,clientY:t.oy+y*t.scale,preventDefault(){},stopPropagation(){}};}`);}
test('zoom and pan preserve coordinate mapping; reset and mission restart restore full plan',()=>{
 const h=start();events(h);h.run('defensePlanZoom(3);const originalScale=defenseState.planTransform.scale;defensePlanDown(planEvent(0,0));defensePlanMove({...planEvent(0,0),clientX:100,clientY:160});defensePlanUp({...planEvent(0,0),clientX:100,clientY:160})');
 assert.equal(h.run('defenseState.planZoom'),3);assert.notEqual(h.run('defenseState.planPanX'),0);
 assert.equal(h.run('(()=>{const e=planEvent(480,10500),q=defensePlanPoint(e.clientX,e.clientY);return Math.abs(q.x-480)<1e-8&&Math.abs(q.y-10500)<1e-8})()'),true);
 h.run('defensePlanZoom(99)');assert.equal(h.run('defenseState.planZoom'),4);h.run('defensePlanZoom(-1)');assert.equal(h.run('defenseState.planZoom'),1);
 h.run('reset(false)');assert.equal(h.run('defenseState.planZoom'),1);assert.equal(h.run('defenseState.planPanX'),0);
});
test('all four placement types return stock on deletion; only player placements are removable and navigation opens',()=>{
 const h=start();
 for(const kind of ['crate','barrel','turret','ally']){
  place(h,kind);h.c.kind=kind;h.run(`const list${kind}=kind==='ally'?allies:kind==='turret'?cars:objects;const item${kind}=list${kind}[list${kind}.length-1];defenseState.deleteMode=true`);
  const initial=kind==='turret'?2:kind==='ally'?10:8;
  assert.equal(h.run(`defenseRemovePlacement(defensePlanHit({x:item${kind}.x+(item${kind}.w||0)/2,y:item${kind}.y+(item${kind}.h||0)/2}))`),true);
  assert.equal(h.run(`defenseState.stock[kind]`),initial);assert.equal(h.run(`list${kind}.includes(item${kind})`),false);
 }
 assert.equal(h.run('defensePlanHit({x:defenseState.generator.x,y:defenseState.generator.y})'),null);
 place(h,'crate');assert.equal(h.run('hitsM(objects[0].x+objects[0].w/2,objects[0].y+objects[0].h/2,2)'),true);
 h.run('defenseRemovePlacement(defensePlanHit({x:objects[0].x+objects[0].w/2,y:objects[0].y+objects[0].h/2}))');
 assert.equal(h.run('objects.length'),0);h.run('beginDefenseInvasion()');assert.equal(h.run('defenseRemovePlacement({})'),false);
});
test('held placement points turret or ally on release; drag before hold and pointer cancellation place nothing',()=>{
 for(const kind of ['turret','ally']){
  const h=start();events(h);place(h,kind);h.c.kind=kind;
  h.run("const original=kind==='turret'?cars.pop():allies.pop();defenseState.stock[kind]++;defenseState.selection=kind;defensePlanDown(planEvent(original.x,original.y));defensePlanHold();defensePlanMove(planEvent(original.x+150,original.y));defensePlanUp(planEvent(original.x+150,original.y))");
  assert.equal(h.run("(kind==='turret'?cars[0]:allies[0]).defenseFacing"),0);
  h.run('defensePlanDown(planEvent(original.x,original.y));defensePlanHold();defensePlanMove(planEvent(original.x,original.y+150));defensePlanUp(planEvent(original.x,original.y+150))');
  assert.equal(h.run("(kind==='turret'?cars[0]:allies[0]).defenseFacing"),Math.PI/2);
  h.run('defensePlanDown(planEvent(original.x,original.y));defensePlanHold();defensePlanMove(planEvent(original.x-150,original.y));defenseCancelPlanGesture()');
  assert.equal(h.run("(kind==='turret'?cars[0]:allies[0]).defenseFacing"),Math.PI/2);
  h.run('defensePlanDown(planEvent(original.x+300,original.y));defensePlanMove(planEvent(original.x+450,original.y));defensePlanUp(planEvent(original.x+450,original.y))');
  assert.equal(h.run("(kind==='turret'?cars:allies).length"),1);
 }
});
test('delete gesture cancellation, movement and phase change cannot delete or place',()=>{
 const h=start();events(h);place(h,'ally');h.run('defenseState.deleteMode=true;const q=allies[0];defensePlanDown(planEvent(q.x,q.y));defenseCancelPlanGesture();defensePlanUp(planEvent(q.x,q.y))');assert.equal(h.run('allies.length'),1);
 h.run('defensePlanDown(planEvent(q.x,q.y));defensePlanMove(planEvent(q.x+200,q.y));defensePlanUp(planEvent(q.x+200,q.y))');assert.equal(h.run('allies.length'),1);
 h.run('defensePlanDown(planEvent(q.x,q.y));beginDefenseInvasion();defensePlanUp(planEvent(q.x,q.y))');assert.equal(h.run('allies.length'),1);
});
