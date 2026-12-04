const {test}=require('node:test'),assert=require('node:assert/strict'),path=require('node:path');
const {createGameEngine}=require('./helpers/game-engine.cjs'),root=path.join(__dirname,'..');
function start(seed=7){const h=createGameEngine(root,{seed});h.run("defenseTest=true;stageMode='indoor';indoorBeginner=false;reset(false)");return h;}
test('prototype access is developer-only and ordinary progress order is unchanged',()=>{
 const h=createGameEngine(root);assert.equal(h.run("stageAvailableForSelection('defenseTest')"),false);h.run('developerModeEnabled=true');assert.equal(h.run("stageAvailableForSelection('defenseTest')"),true);assert.equal(h.run("STAGE_ORDER.some(s=>s.id==='defenseTest')"),false);
});
test('single indoor floor has exactly three usable random entrances, generator, no stairs or starting enemies',()=>{
 const layouts=[];
 for(const seed of [7,17,42,87]){const h=start(seed);assert.equal(h.run('indoorWorld.floors.length'),1);assert.equal(h.run('defenseState.gates.length'),3);assert.equal(h.run('humans.length'),0);assert.equal(h.run('indoorWorld.floors[0].stairs.length'),0);assert.equal(h.run('defenseState.hp'),120);
  assert.equal(h.run('defenseState.gates.every(q=>!hitsC(q.x,q.y,8)&&!hitsC(q.x,q.y-q.side*35,8))'),true);layouts.push(h.run('JSON.stringify(defenseState.gates)'));h.run('update(1/60);draw();drawMission()');}
 assert.ok(new Set(layouts).size>1);
});
test('preparation lasts 30 seconds, defense lasts a separate 180 seconds, pause and briefing freeze timers',()=>{
 const h=start();h.run("state='briefing';updateDefenseMission(40)");assert.equal(h.run('defenseState.prep'),30);h.run("state='paused';updateDefenseMission(40)");assert.equal(h.run('defenseState.prep'),30);
 h.run("state='play';updateDefenseMission(29.9)");assert.equal(h.run('humans.length'),0);h.run('updateDefenseMission(.1)');assert.equal(h.run('defenseState.phase'),'defend');assert.equal(h.run('defenseState.remaining'),180);assert.equal(h.run('humans.length'),3);
 h.run('updateDefenseMission(179.9)');assert.equal(h.run('state'),'play');h.run('updateDefenseMission(.1)');assert.equal(h.run('state'),'succeeded');assert.equal(h.run('scoreStats.final.cleared'),true);
});
test('placement honors phase, inventory, overlap, entrances and generator safety; no enemy auto-boarding friendly turrets',()=>{
 const h=start();assert.equal(h.run("defensePlace('barrel',defenseState.generator.x,defenseState.generator.y)"),false);
 assert.equal(h.run("defensePlace('crate',defenseState.gates[0].x,defenseState.gates[0].y)"),false);
 for(const kind of ['crate','barrel','turret']){h.c.kind=kind;assert.equal(h.run(`(()=>{const fp=indoorWorld.floors[0].footprint;for(let y=fp.y+100;y<fp.y+fp.h-100;y+=90)for(let x=fp.x+90;x<fp.x+fp.w-90;x+=90)if(defensePlace(kind,x,y))return true;return false;})()`),true);}
 assert.equal(h.run('defenseState.stock.crate'),7);assert.equal(h.run('defenseState.stock.barrel'),7);assert.equal(h.run('defenseState.stock.turret'),2);
 h.run("updateDefenseMission(30);humans[0].x=cars[0].x;humans[0].y=cars[0].y;cars[0].reboardT=0;updateGunTowers(1)");assert.equal(h.run('!!cars[0].gunner'),false);assert.equal(h.run("defensePlace('crate',p.x,p.y)"),false);
});
test('generator damage is invasion-only and causes immediate failure at zero; results never enter regular records',()=>{
 const h=start();h.run('damageDefenseGenerator(120)');assert.equal(h.run('defenseState.hp'),120);h.run('updateDefenseMission(30);damageDefenseGenerator(119)');assert.equal(h.run('state'),'play');h.run('damageDefenseGenerator(1)');assert.equal(h.run('state'),'failed');assert.equal(h.run('scoreStats.final.cleared'),false);assert.equal(h.run('!!scoreStats.leaderboardQueued'),false);assert.equal(h.run('!!scoreStats.stageResultRecorded'),false);
});
test('active enemy population is capped even when gates keep clearing',()=>{
 const h=start();h.run('updateDefenseMission(30)');h.run('for(let i=0;i<50;i++){for(const h of humans){h.x=400+i;h.y=10000+i;}defenseSpawnWave();}');assert.ok(h.run('humans.filter(h=>h.alive).length')<=24);
});

test('raiders traverse the doors and physically shoot the generator in the shared simulation',()=>{
 const h=start();h.run("updateDefenseMission(30);debugInvincible=true;p.dig=10000;let defenseClock=1000;performance.now=()=>defenseClock");
 const result=JSON.parse(h.run(`(()=>{const modes=new Set();for(let i=0;i<1200&&state==='play';i++){defenseClock+=100;update(.1);for(const enemy of humans)modes.add(enemy.defenseMode);}return JSON.stringify({state,hp:defenseState.hp,modes:[...modes],enemies:humans.filter(h=>h.alive).length});})()`));
 assert.equal(result.state,'failed');assert.equal(result.hp,0);assert.ok(result.modes.includes('制圧'));assert.ok(result.modes.includes('破壊'));assert.ok(result.enemies<=24);
});
test('destruction-style sightings switch to combat and memory expiry resumes conquest',()=>{
 const h=start();h.run("updateDefenseMission(30);const raider=humans[0];raider.defenseEntering=false;raider.x=p.x+70;raider.y=p.y;raider.face=Math.PI;const savedDefenseDetection=findDetectedTarget;findDetectedTarget=()=>({key:'p'});updateDefenseRaider(raider,.05)");
 assert.equal(h.run('raider.defenseMode'),'発見');assert.equal(h.run('raider.st'),1);
 h.run('findDetectedTarget=()=>null;raider.lost=.01;updateDefenseRaider(raider,.1);findDetectedTarget=savedDefenseDetection');assert.equal(h.run('raider.st'),0);assert.notEqual(h.run('raider.defenseMode'),'発見');
});
test('friendly automatic turret completes its shared spin-up and consumes ammunition',()=>{
 const h=start();h.run("updateDefenseMission(30);const turret={...makeGunTower({x:400,y:10000}),defenseFriendly:true,defenseScanT:0,defenseShotT:0};cars=[turret];humans=[{x:500,y:10000,alive:true,defenseEntering:false}];los=()=>true;for(let i=0;i<8;i++){updateGunTowers(.1);updateDefenseTurrets(.1);}");
 assert.ok(h.run('turret.v')<500);assert.ok(h.run("bullets.some(b=>b.from==='ally')"));assert.equal(h.run('!!turret.gunner'),false);
});
test('leaving the prototype restores the ordinary indoor mission and resets defense state',()=>{
 const h=start();h.run("defenseTest=false;stageMode='indoor';reset(false)");assert.equal(h.run('defenseState'),null);assert.equal(h.run('indoorWorld.floors.length'),2);assert.equal(h.run('!!mission.defense'),false);assert.equal(h.run('currentStageId()'),'indoor');
});
