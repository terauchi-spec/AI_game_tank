const {test}=require('node:test'),assert=require('node:assert/strict'),path=require('node:path');
const {createGameEngine}=require('./helpers/game-engine.cjs'),root=path.join(__dirname,'..');
function start(){const h=createGameEngine(root);h.run("defenseTest=true;stageMode='indoor';indoorBeginner=false;reset(false);drawDefensePlan()");return h;}
function place(h,kind){h.c.kind=kind;assert.equal(h.run(`(()=>{const fp=indoorWorld.floors[0].footprint;for(let y=fp.y+100;y<fp.y+fp.h-100;y+=90)for(let x=fp.x+90;x<fp.x+fp.w-90;x+=90)if(defensePlace(kind,x,y))return true;return false;})()`),true);}
function events(h){h.run(`function planEvent(x,y,id=1){const t=defenseState.planTransform;return{pointerId:id,button:0,clientX:t.ox+x*t.scale,clientY:t.oy+y*t.scale,preventDefault(){},stopPropagation(){}};}`);}
test('zoom and pan preserve coordinate mapping; reset and mission restart restore full plan',()=>{
 const h=start();events(h);h.run('defensePlanZoom(3);const originalScale=defenseState.planTransform.scale;defensePlanDown(planEvent(0,0));defensePlanMove({...planEvent(0,0),clientX:100,clientY:160});defensePlanUp({...planEvent(0,0),clientX:100,clientY:160})');
 assert.equal(h.run('defenseState.planZoom'),2);assert.notEqual(h.run('defenseState.planPanX'),0);
 assert.equal(h.run('(()=>{const e=planEvent(480,10500),q=defensePlanPoint(e.clientX,e.clientY);return Math.abs(q.x-480)<1e-8&&Math.abs(q.y-10500)<1e-8})()'),true);
 h.run('defensePlanZoom(99)');assert.equal(h.run('defenseState.planZoom'),2);h.run('defensePlanZoom(-1)');assert.equal(h.run('defenseState.planZoom'),1);
 h.run('reset(false)');assert.equal(h.run('defenseState.planZoom'),1);assert.equal(h.run('defenseState.planPanX'),0);
});
test('placement types return stock on deletion; only player placements are removable and navigation opens',()=>{
 const h=start();
 for(const kind of ['crate','barrel','turret','ally']){
  place(h,kind);h.c.kind=kind;h.run(`const list${kind}=kind==='ally'?allies:kind==='turret'?cars:objects;const item${kind}=list${kind}[list${kind}.length-1];defenseState.deleteMode=true`);
  const initial=kind==='turret'?5:kind==='ally'?12:8;
  assert.equal(h.run(`defenseRemovePlacement(defensePlanHit({x:item${kind}.x+(item${kind}.w||0)/2,y:item${kind}.y+(item${kind}.h||0)/2}))`),true);
  assert.equal(h.run(`defenseState.stock[kind]`),initial);assert.equal(h.run(`list${kind}.includes(item${kind})`),false);
 }
 assert.equal(h.run('defensePlanHit({x:defenseState.generator.x,y:defenseState.generator.y})'),null);
 place(h,'crate');assert.equal(h.run('hitsM(objects[0].x+objects[0].w/2,objects[0].y+objects[0].h/2,2)'),true);
 h.run('defenseRemovePlacement(defensePlanHit({x:objects[0].x+objects[0].w/2,y:objects[0].y+objects[0].h/2}))');
 assert.equal(h.run('objects.length'),0);h.run('beginDefenseInvasion()');assert.equal(h.run('defenseRemovePlacement({})'),false);
});
test('held placement rotates on release; cancelling rotation preserves direction and immediate placement',()=>{
 for(const kind of ['turret','ally']){
  const h=start();events(h);place(h,kind);h.c.kind=kind;
  h.run("const original=kind==='turret'?cars.pop():allies.pop();defenseState.stock[kind]++;defenseState.selection=kind;defensePlanDown(planEvent(original.x,original.y));defensePlanHold();defensePlanMove(planEvent(original.x+150,original.y));defensePlanUp(planEvent(original.x+150,original.y))");
  assert.equal(h.run("(kind==='turret'?cars[0]:allies[0]).defenseFacing"),0);
  h.run('defensePlanDown(planEvent(original.x,original.y));defensePlanHold();defensePlanMove(planEvent(original.x,original.y+150));defensePlanUp(planEvent(original.x,original.y+150))');
  assert.equal(h.run("(kind==='turret'?cars[0]:allies[0]).defenseFacing"),Math.PI/2);
  h.run('defensePlanDown(planEvent(original.x,original.y));defensePlanHold();defensePlanMove(planEvent(original.x-150,original.y));defenseCancelPlanGesture()');
  assert.equal(h.run("(kind==='turret'?cars[0]:allies[0]).defenseFacing"),Math.PI/2);
  h.run(`let fresh;const fp=indoorWorld.floors[0].footprint;for(let y=fp.y+100;y<fp.y+fp.h-100&&!fresh;y+=90)for(let x=fp.x+90;x<fp.x+fp.w-90;x+=90)if(defensePlacementValid(kind,x,y)){fresh={x,y};break;}defensePlanDown(planEvent(fresh.x,fresh.y));defensePlanMove(planEvent(fresh.x+150,fresh.y));defensePlanUp(planEvent(fresh.x+150,fresh.y))`);
  assert.equal(h.run("(kind==='turret'?cars:allies).length"),2);
 }
});
test('delete gesture cancellation, movement and phase change cannot delete or place',()=>{
 const h=start();events(h);place(h,'ally');h.run('defenseState.deleteMode=true;const q=allies[0];defensePlanDown(planEvent(q.x,q.y));defenseCancelPlanGesture();defensePlanUp(planEvent(q.x,q.y))');assert.equal(h.run('allies.length'),1);
 h.run('defensePlanDown(planEvent(q.x,q.y));defensePlanMove(planEvent(q.x+200,q.y));defensePlanUp(planEvent(q.x+200,q.y))');assert.equal(h.run('allies.length'),1);
 h.run('defensePlanDown(planEvent(q.x,q.y));beginDefenseInvasion();defensePlanUp(planEvent(q.x,q.y))');assert.equal(h.run('allies.length'),1);
});

test('defense has independent commander stock, five turrets, three-hit durability and existing commander weapons',()=>{
 const h=start();assert.equal(h.run('defenseState.stock.turret'),5);
 for(let i=0;i<4;i++)place(h,'commander');assert.equal(h.run('defenseState.stock.commander'),0);assert.equal(h.run('defenseState.stock.ally'),12);
 assert.equal(h.run('allies.every(a=>a.frontCommander&&a.defenseHp===3)'),true);
 h.run('const officer=allies[0];defenseState.deleteMode=true;defenseRemovePlacement(defensePlanHit(officer))');assert.equal(h.run('defenseState.stock.commander'),1);assert.equal(h.run('defenseState.stock.ally'),12);
 h.run("beginDefenseInvasion();const a=allies[0];p.x=0;p.y=0;const enemy={x:a.x+90,y:a.y,alive:true};los=()=>true;frontlineCommanderRadio=()=>{};a.shotCd=0;updateDefenseAlly(a,enemy,1.5)");
 assert.equal(h.run('bullets.some(b=>b.commanderRocket&&b.from===\'ally\')'),true);
 h.run('commanderRocketBlast(a.x,a.y)');assert.equal(h.run('a.defenseHp'),2);assert.equal(h.run('a.alive'),true);
 h.run('commanderRocketBlast(a.x,a.y)');assert.equal(h.run('a.defenseHp'),1);assert.equal(h.run('a.alive'),true);
 h.run('commanderRocketBlast(a.x,a.y)');assert.equal(h.run('a.defenseHp'),0);assert.equal(h.run('a.alive'),false);
 h.run("defenseTest=false;const other={alive:true};");assert.equal(h.run('defenseAllySurvives(other)'),false);assert.equal(h.run('other.defenseHp'),undefined);
});

test('placement is immediate and the same held gesture rotates without spending a second stock',()=>{
 const h=start();events(h);place(h,'ally');h.run("const q=allies.pop();defenseState.stock.ally++;defenseState.selection='ally';defensePlanDown(planEvent(q.x,q.y))");
 assert.equal(h.run('allies.length'),1);assert.equal(h.run('defenseState.stock.ally'),11);
 h.run('defensePlanHold();defensePlanMove(planEvent(q.x+150,q.y));defensePlanUp(planEvent(q.x+150,q.y))');assert.equal(h.run('allies.length'),1);assert.equal(h.run('allies[0].defenseFacing'),0);
});
test('ordinary enemy bullets consume one defense life and the third hit removes the soldier',()=>{
 const h=start();place(h,'ally');h.run("beginDefenseInvasion();const placedSoldier=allies[0];debugInvincible=true;p.x=0;p.y=0;indoorMoveGuardTo=()=>false");
 for(let i=0;i<3;i++){
  h.run("fire(placedSoldier.x-4,placedSoldier.y,0,'e','r',100,100);update(.01)");
  assert.equal(h.run('placedSoldier.defenseHp'),2-i);assert.equal(h.run('placedSoldier.alive'),i<2);
 }
});

test('all five placement types drag without spending stock, reject blocked moves and delete outside the building',()=>{
 for(const kind of ['crate','barrel','turret','ally','commander']){
  const h=start();events(h);place(h,kind);h.c.kind=kind;
  h.run("const list=kind==='turret'?cars:['ally','commander'].includes(kind)?allies:objects;const item=list[0],hit={item,kind,list},original=defenseItemCenter(hit),stock=defenseState.stock[kind];const fp=indoorWorld.floors[0].footprint;let destination;for(let y=fp.y+100;y<fp.y+fp.h-100&&!destination;y+=90)for(let x=fp.x+90;x<fp.x+fp.w-90;x+=90)if(Math.hypot(x-original.x,y-original.y)>150&&defensePlacementValid(kind,x,y,item)){destination={x,y};break;}");
  assert.equal(h.run('!!destination'),true);
  h.run('defensePlanDown(planEvent(original.x,original.y));defensePlanMove(planEvent(destination.x,destination.y))');
  assert.equal(h.run('defenseState.planGesture.mode'),'drag');assert.equal(h.run('defenseItemCenter(hit).x===original.x'),true);
  h.run('defensePlanUp(planEvent(destination.x,destination.y))');assert.equal(h.run('Math.abs(defenseItemCenter(hit).x-destination.x)<1e-7'),true);assert.equal(h.run('defenseState.stock[kind]===stock'),true);
  assert.equal(h.run('defenseMovePlacement(hit,{x:defenseState.generator.x,y:defenseState.generator.y})'),false);
  h.run('defensePlanDown(planEvent(destination.x,destination.y));defensePlanMove(planEvent(original.x,original.y));defenseCancelPlanGesture()');assert.equal(h.run('Math.abs(defenseItemCenter(hit).x-destination.x)<1e-7'),true);
  h.run('defensePlanDown(planEvent(destination.x,destination.y));defensePlanMove(planEvent(fp.x-100,fp.y-100));defensePlanUp(planEvent(fp.x-100,fp.y-100))');assert.equal(h.run('list.includes(item)'),false);assert.equal(h.run('defenseState.stock[kind]===stock+1'),true);
 }
});

test('defense turret has exactly 40 rounds, empties after 40 shots and leaves ordinary towers at 500',()=>{
 const h=start();place(h,'turret');assert.equal(h.run('cars[0].v'),40);assert.equal(h.run('cars[0].t.vmax'),40);assert.equal(h.run('makeGunTower({x:0,y:0}).v'),500);assert.equal(h.run('GUN_TOWER_TYPE.vmax'),500);
 h.run("const turret=cars[0];turret.defenseFacing=0;humans=[{x:turret.x+80,y:turret.y,alive:true}];los=()=>true;let fired=0;fire=()=>{fired++};for(let i=0;i<180*60;i++)updateDefenseTurrets(1/60)");
 assert.equal(h.run('fired'),40);assert.equal(h.run('turret.v'),0);
 h.run('let ammoLabels=[];const ammoOldText=g.fillText;g.fillText=(text,...args)=>{ammoLabels.push(text);ammoOldText(text,...args);};drawDefensePixelTurret(turret,100,100,0)');assert.equal(h.run('ammoLabels.includes("0/40")'),true);
 h.run('ammoLabels=[];defenseTest=false;drawDefenseTurretAmmo(turret,100,100)');assert.equal(h.run('ammoLabels.length'),0);
});

test('defense turret uses longer detection and firing ranges with a narrower cone; ordinary towers keep their range',()=>{
 const h=start();place(h,'turret');h.run("const tower=cars[0];tower.defenseFacing=0;los=()=>true;const enemy={x:tower.x+383,y:tower.y,alive:true};humans=[enemy];for(let i=0;i<60;i++)updateDefenseTurrets(1/60)");
 assert.equal(h.run('tower.defenseTarget===enemy'),true);assert.ok(h.run('tower.v')<40);assert.ok(Math.abs(h.run('bullets[0].life*600+D(tower,bullets[0])')-408)<1e-6);
 h.run('enemy.x=tower.x+409;const before=tower.v;updateDefenseTurrets(.01)');assert.equal(h.run('tower.v===before'),true);
 h.run('tower.defenseScanT=0;tower.defenseTarget=null;enemy.x=tower.x+385;updateDefenseTurrets(.01)');assert.equal(h.run('tower.defenseTarget'),null);
 assert.equal(h.run('defenseTurretInArc(tower,{x:tower.x+200*Math.cos(31.5*Math.PI/180),y:tower.y+200*Math.sin(31.5*Math.PI/180)})'),true);
 assert.equal(h.run('defenseTurretInArc(tower,{x:tower.x+200*Math.cos(32*Math.PI/180),y:tower.y+200*Math.sin(32*Math.PI/180)})'),false);
 h.run("bullets=[];fireGunTower(tower,0,'p')");assert.ok(Math.abs(h.run('bullets[0].life*GUN_TOWER_TYPE.speed')-408)<1e-6);
 h.run("const regular=makeGunTower({x:0,y:0});bullets=[];fireGunTower(regular,0,'p')");assert.equal(h.run('bullets[0].life*GUN_TOWER_TYPE.speed'),400);
});

test('planning icons use the actual allied soldier renderer facing down, distinguish commanders and render only once',()=>{
 const h=start();h.run("for(const name of ['player_plain','rifle','launcher'])CHARACTER_ART[name]={complete:true,naturalWidth:256,naturalHeight:256};let iconCalls=[];const originalSoldier=soldier,originalContext=g;soldier=(...args)=>iconCalls.push({face:args[2],player:args[3],commander:args[7],weapon:args[8],stripe:args[9],radio:args[10].frontCommander});syncDefenseAllyIcons();syncDefenseAllyIcons()");
 const calls=JSON.parse(h.run('JSON.stringify(iconCalls)'));assert.equal(calls.length,2);
 assert.deepEqual(calls.map(c=>c.face),[Math.PI/2,Math.PI/2]);assert.deepEqual(calls.map(c=>c.commander),['','blue']);assert.deepEqual(calls.map(c=>c.radio),[false,true]);assert.ok(calls.every(c=>c.player&&c.weapon&&c.stripe===false));assert.equal(h.run('g===originalContext'),true);
 h.run('CHARACTER_ART.player_plain={complete:true,naturalWidth:256,naturalHeight:256};syncDefenseAllyIcons()');assert.equal(h.run('iconCalls.length'),4);
});

test('turret palette draws cached base and downward upper artwork without ammunition HUD',()=>{
 const h=start();h.run("const art=loadDefenseTurretArt(),icon=document.getElementById('defenseIcon_turret'),context=icon.getContext('2d');icon.defenseIconAssets=null;let layers=[],angles=[],ammoCalls=0;context.drawImage=(image,...a)=>layers.push(image);context.rotate=a=>angles.push(a);icon.getContext=()=>context;drawDefenseTurretAmmo=()=>ammoCalls++;const previous=g;syncDefenseTurretIcon();syncDefenseTurretIcon()");
 assert.equal(h.run('layers.length'),3);assert.equal(h.run('layers[0]===art.base'),true);assert.equal(h.run('layers[1]===art.sensor.body'),true);assert.equal(h.run('angles[0]'),Math.PI/2);assert.equal(h.run('ammoCalls'),0);assert.equal(h.run('g===previous'),true);
});
test('planning entrances have matching-color arrows pointing from outside into building on both sides',()=>{
 const h=start();h.run("let strokes=[],points=[],rects=[];const c={save(){},restore(){},beginPath(){},moveTo(x,y){points.push([x,y])},lineTo(x,y){points.push([x,y])},stroke(){strokes.push(this.strokeStyle)},fillRect(...a){rects.push(a)}};drawDefensePlanEntrance(c,100,200,-1);drawDefensePlanEntrance(c,100,400,1)");
 assert.deepEqual(JSON.parse(h.run('JSON.stringify(strokes)')),['#ffaf87','#ffaf87']);
 assert.ok(h.run('points[0][1]<200&&points[1][1]>200'));
 assert.ok(h.run('points[5][1]>400&&points[6][1]<400'));assert.equal(h.run('rects.length'),2);
 h.run('let entrances=[];drawDefensePlanEntrance=(c,x,y,side)=>entrances.push(side);defenseState.planDirty=true;drawDefensePlan()');assert.equal(h.run('entrances.length'),3);
});
