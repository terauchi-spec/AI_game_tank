const {test}=require('node:test'),assert=require('node:assert/strict'),path=require('node:path');
const {createGameEngine}=require('./helpers/game-engine.cjs'),root=path.join(__dirname,'..');
function start(seed=7){const h=createGameEngine(root,{seed});h.run("stageMode='defenseAdvanced';reset(false)");return h;}
function openField(h){h.run('covers=[defenseState.generator];cars=[];objects=[];allies=[];humans=[];etanks=[];water=[];bridges=[];p.x=WW-70;p.y=WH-70;rebuildSpatialGrid();refreshDefenseAdvancedNavigation()');}
test('advanced spawns one ordinary enemy tank every twenty defense seconds, not during preparation/grace/pause',()=>{
 const h=start();h.run('updateDefenseMission(100)');assert.equal(h.run('etanks.length'),0);
 h.run('beginDefenseInvasion();updateDefenseMission(9.9)');assert.equal(h.run('etanks.length'),0);
 h.run('updateDefenseMission(.1);updateDefenseMission(19.99)');assert.equal(h.run('etanks.length'),0);
 h.run("state='paused';updateDefenseMission(100);state='play';updateDefenseMission(.01)");assert.equal(h.run('etanks.length'),1);
 h.run('updateDefenseMission(20)');assert.equal(h.run('etanks.length'),2);assert.equal(h.run('etanks.every(e=>e.defenseRaiderTank&&!e.highPerformance)'),true);
 h.run('reset(false)');assert.equal(h.run('etanks.length'),0);assert.equal(h.run('defenseState.tankSpawnT'),20);
});
test('enemy tanks independently sample both map edges and spawn with safe terrain/unit clearance',()=>{
 const sides=new Set();
 for(let seed=1;seed<=12;seed++){
  const h=start(seed);h.run("defenseState.phase='defend';const spawns=[];for(let i=0;i<12;i++){etanks=[];spawnDefenseAdvancedTank();spawns.push(...etanks)}");
  assert.equal(h.run('spawns.length'),12);assert.equal(h.run('spawns.every(e=>e.y===(e.defenseSpawnSide<0?48:WH-48)&&!hitsC(e.x,e.y,TANK_HIT)&&!inWaterAt(e.x,e.y,TANK_HIT))'),true);
  JSON.parse(h.run('JSON.stringify(spawns.map(e=>e.defenseSpawnSide))')).forEach(s=>sides.add(s));
 }
 assert.deepEqual([...sides].sort(),[-1,1]);
});
test('advanced uses destruction-stage rain timing, rain duration and clearing behavior',()=>{
 const h=start();assert.ok(h.run('weatherNext>=15&&weatherNext<50'));assert.equal(h.run('weather'),'clear');
 h.run("weatherNext=.01;updateWeather(.02)");assert.equal(h.run('weather'),'rain');assert.equal(h.run('weatherT'),30);
 h.run('updateWeather(5)');assert.ok(h.run('rainIntensity')>0);
 h.run('updateWeather(30)');assert.equal(h.run('weather'),'clear');assert.ok(h.run('weatherNext>=22&&weatherNext<60'));
});
test('two native hazard-striped barriers can be placed, moved and removed with independent stock and collision',()=>{
 const h=start();openField(h);h.run('syncDefensePlacement()');assert.equal(h.nodes.get('defensePlace_barrier').hidden,false);assert.equal(h.run('defenseState.stock.barrier'),2);
 h.run("drawDefensePlan();defenseState.selection='barrier';const t=defenseState.planTransform,event={pointerId:1,button:0,clientX:t.ox+350*t.scale,clientY:t.oy+500*t.scale,preventDefault(){},stopPropagation(){}};defensePlanDown(event);defensePlanUp(event)");assert.equal(h.run('defenseState.stock.barrier'),1);assert.equal(h.run("defensePlace('barrier',650,500)"),true);assert.equal(h.run("defensePlace('barrier',480,700)"),false);
 h.run('const wall=covers.find(c=>c.defenseBarrier),hit=defensePlanHit({x:wall.x+wall.w/2,y:wall.y+wall.h/2})');
 assert.equal(h.run('wall.kd'),7);assert.equal(h.run('wall.w'),h.run('BARRIER_LONG'));assert.equal(h.run('wall.h'),h.run('BARRIER_SHORT'));assert.equal(h.run('hit.kind'),'barrier');
 assert.equal(h.run('hitsC(350,500,8)'),true);assert.equal(h.run('defenseMovePlacement(hit,{x:350,y:650})'),true);assert.equal(h.run('hitsC(350,500,8)'),false);assert.equal(h.run('hitsC(350,650,8)'),true);
 h.run('defenseState.deleteMode=true;defenseRemovePlacement(defensePlanHit({x:350,y:650}))');assert.equal(h.run('defenseState.stock.barrier'),1);assert.equal(h.run('hitsC(350,650,8)'),false);
 h.run("defenseTest=true;defenseBeginner=false;stageMode='indoor';reset(false);syncDefensePlacement()");assert.equal(h.nodes.get('defensePlace_barrier').hidden,true);assert.equal(h.run("defensePlace('barrier',p.x,p.y)"),false);
});
test('tank-width routes keep concrete obstacles blocked and reuse the grid during changes',()=>{
 const h=start();openField(h);h.run("defensePlace('barrier',480,600);const grid=indoorWorld.floors[0].navigation.tankNavigation.grid,id=indoorGridPoint(grid,{x:480,y:600})");
 assert.equal(h.run('grid.solid[id]'),1);h.run('const wall=covers.find(c=>c.defenseBarrier);carve(480,600,300,true)');assert.equal(h.run('grid.solid[id]'),0);assert.equal(h.run('grid===indoorWorld.floors[0].navigation.tankNavigation.grid'),true);
});
for(const kind of ['tank','commander'])test(kind+' fires at its blocking barrier before advancing, even offscreen',()=>{
 const h=start();openField(h);h.c.kind=kind;
 h.run(`defensePlace('barrier',WW/2,defenseState.generator.y-300);const wall=covers.find(c=>c.defenseBarrier);beginDefenseInvasion();defenseState.phase='defend';
 if(kind==='tank'){spawnDefenseAdvancedTank();var actor=etanks[0];actor.cc=0;}else{defenseSpawnWave();var actor=humans[0];humans=[actor];actor.commander='blue';actor.cd=0;actor.defenseRoute=0;}
 actor.x=WW/2;actor.y=wall.y-180;actor.face=actor.body=actor.ang=Math.PI/2;const startY=actor.y;
 defenseState.gates=[];defenseState.tankSpawnT=99999;cam=WH-720;let movedBeforeDamage=false,damaged=false,shots=0;
 const originalFire=fire;fire=(...args)=>{shots++;originalFire(...args)};
 for(let i=0;i<1000;i++){update(.05);if(!covers.includes(wall))damaged=true;if(actor.y>startY+4&&!damaged)movedBeforeDamage=true;if(actor.y>wall.y+wall.h+45)break;}`);
 assert.ok(h.run('shots')>0);assert.equal(h.run('movedBeforeDamage'),false);assert.equal(h.run('damaged'),true);assert.equal(h.run('actor.alive'),true);assert.ok(h.run('actor.y>wall.y+wall.h+20'),'crosses after breaking '+kind);
 assert.equal(h.run('covers.filter(c=>c.fr&&c.defenseBarrier).every(c=>c.defenseBarrierId===wall.defenseBarrierId)'),true);
});
test('an unobstructed enemy tank advances and damages the headquarters with standard shells',()=>{
 const h=start();openField(h);h.run("beginDefenseInvasion();defenseState.phase='defend';spawnDefenseAdvancedTank();const e=etanks[0];e.x=WW/2;e.y=defenseState.generator.y-280;e.body=e.ang=Math.PI/2;e.cc=0;defenseState.gates=[];defenseState.tankSpawnT=99999;for(let i=0;i<300&&defenseState.hp===100;i++)update(.05)");assert.ok(h.run('defenseState.hp')<100);
});
