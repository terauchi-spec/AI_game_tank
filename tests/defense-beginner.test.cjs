const {test}=require('node:test'),assert=require('node:assert/strict'),path=require('node:path');
const {createGameEngine}=require('./helpers/game-engine.cjs'),root=path.join(__dirname,'..');
function start(seed=7,easy=true){const h=createGameEngine(root,{seed});h.run(`defenseTest=true;defenseBeginner=${easy};stageMode='indoor';reset(false)`);return h;}
test('beginner defense is a separate selectable prototype and preserves ordinary stage progression',()=>{
 const h=createGameEngine(root);assert.equal(h.run("stageAvailableForSelection('defenseBeginner')"),false);
 h.run('developerModeEnabled=true');assert.equal(h.run("setSelectedStage('defenseBeginner')"),true);
 assert.equal(h.nodes.get('stageDeploy').textContent,'防衛（初級）で出撃');
 h.run("state='stage';deploySelectedStage()");assert.equal(h.run('defenseBeginner&&defenseTest'),true);assert.equal(h.run('stageMode'),'indoor');
 assert.equal(h.run('currentStageId()'),'defenseBeginner');assert.equal(h.run("STAGE_ORDER.some(s=>s.id==='defenseBeginner')"),false);
 h.run("state='stage';selectedStageId='defenseTest';deploySelectedStage()");assert.equal(h.run('defenseBeginner'),false);assert.equal(h.run('currentStageId()'),'defenseTest');
});
test('beginner stage height is 60 percent, building width is 70 percent and intermediate stays unchanged',()=>{
 const small=start(),normal=start(7,false);
 for(const h of [small,normal])h.run('const f=indoorWorld.floors[0].footprint,b=defenseState.outdoorBounds');
 assert.ok(Math.abs(small.run('f.w')/normal.run('f.w')-.7)<1e-8);
 assert.ok(Math.abs(small.run('f.h')/normal.run('f.h')-.6)<1e-8);
 assert.ok(Math.abs(small.run('b.bottom-b.top')/normal.run('b.bottom-b.top')-.6)<1e-8);
 assert.equal(small.run('WW'),normal.run('WW'));assert.equal(normal.run('f.w'),990);
 assert.equal(small.run('defenseState.hp'),100);assert.equal(small.run('defenseState.remaining'),180);
 assert.equal(normal.run('defenseState.gates.length'),3);assert.equal(normal.run('defenseState.stock.turret'),5);
});
test('beginner defends the same supplies image as capture beginner, without generator smoke or turrets',()=>{
 const h=start();h.run("const q=defenseState.generator;const image=indoorPropImage(q.propArt);let smokeDraws=0;g.drawImage=()=>smokeDraws++;beginDefenseInvasion();drawDefenseGeneratorSmoke(q.x,q.y)");
 assert.equal(h.run('image===COVER_IMG.frontline_cargo_small'),true);assert.equal(h.run('q.w/q.h'),2);
 h.run('image.naturalWidth=640;image.naturalHeight=320;const cargoDraws=[];g.drawImage=(...a)=>cargoDraws.push(a);drawInfiltrationPropSprite(q)');
 assert.equal(h.run('cargoDraws.length'),1);assert.equal(h.run('cargoDraws[0][1]'),h.run('q.x'));assert.equal(h.run('cargoDraws[0][3]'),280);assert.equal(h.run('cargoDraws[0][4]'),140);
 assert.equal(h.run('q.defenseSupply'),true);assert.equal(h.run('smokeDraws'),0);assert.equal(h.run('defenseSmokeSprite'),null);
 h.run("defenseState.phase='prepare';syncDefensePlacement()");assert.equal(h.nodes.get('defensePlace_turret').hidden,true);
 assert.equal(h.run("defensePlace('turret',p.x,p.y)"),false);assert.equal(h.run('defenseState.stock.turret'),0);
 assert.equal(h.run('defenseState.stock.ally'),12);assert.equal(h.run('defenseState.stock.commander'),4);
});
test('fixed north entrances stay open, connected to all rooms and separate from windows across layouts',()=>{
 for(const seed of [1,2,3,7,17,42,87,120,250,345,500,1000]){
 const h=start(seed);h.run(`const f=indoorWorld.floors[0],grid=f.navigation.grid,fp=f.footprint;
 const entry=indoorGridPoint(grid,indoorGridSafePoint(grid,p)),seen=new Set([entry]),queue=[entry];
 for(let at=0;at<queue.length;at++){const id=queue[at],x=id%grid.cols,y=Math.floor(id/grid.cols);for(const next of [x>0?id-1:-1,x+1<grid.cols?id+1:-1,y>0?id-grid.cols:-1,y+1<grid.rows?id+grid.cols:-1])if(next>=0&&!grid.solid[next]&&!seen.has(next)){seen.add(next);queue.push(next);}}
 const reachable=q=>seen.has(indoorGridPoint(grid,indoorGridSafePoint(grid,q)));
 `);
 assert.equal(h.run('defenseState.gates.length'),2);
 assert.equal(h.run('defenseState.gates.every((q,i)=>q.side===-1&&q.y===fp.y&&Math.abs(q.x-fp.x-fp.w*[.3,.7][i])<1e-6&&!hitsC(q.x,q.y,8)&&!hitsC(q.x,q.y+35,8)&&reachable({x:q.x,y:q.y+64}))'),true,'gate seed '+seed);
 assert.equal(h.run('f.rooms.every(r=>r.tiles.some(t=>reachable({x:t.x+t.w/2,y:t.y+t.h/2})))'),true,'room seed '+seed);
 assert.equal(h.run('f.windows.every(q=>defenseState.gates.every(grid=>Math.abs(q.x-grid.x)>=41+33+32||Math.abs(q.y-grid.y)>=85))'),true,'windows seed '+seed);
 assert.equal(h.run('hitsM(p.x,p.y,8)'),false,'player seed '+seed);
 }
});
test('beginner enemy waves never contain shields in any phase and use only the two north entrances',()=>{
 const h=start();h.run("beginDefenseInvasion();updateDefenseMission(10);const waveRecords=[];for(const remaining of [180,100,50,1]){humans=[];defenseState.remaining=remaining;for(let i=0;i<20;i++){defenseSpawnWave();waveRecords.push(...humans);humans=[];}}");
 assert.ok(h.run('waveRecords.length>100'));assert.equal(h.run('waveRecords.some(h=>h.defenseShield)'),false);
 assert.equal(h.run('waveRecords.every(h=>h.defenseGate.side===-1&&h.indoorFloor===1)'),true);
});
test('supplies can be damaged and use the existing failure and success sequences',()=>{
 for(const success of [false,true]){
 const h=start();h.run('beginDefenseInvasion();updateDefenseMission(10)');
 h.run(success?'defenseState.remaining=.1;updateDefenseMission(.1)':'damageDefenseGenerator(100)');
 assert.equal(h.run('state'),'defenseEnding');assert.equal(h.run('defenseState.endingSuccess'),success);
 h.run('draw();drawMission();updateDefenseEnding(2)');assert.equal(h.run('state'),success?'succeeded':'failed');
 }
});


test('beginner raiders reach both fixed entrances from outside without wall penetration',()=>{
 for(const seed of [7,17,42,87,120]){
  const h=start(seed);h.run("beginDefenseInvasion();defenseState.phase='defend';defenseSpawnWave();const arrivals=[...humans];for(let i=0;i<600;i++)for(const h of arrivals)if(h.defenseEntering)updateDefenseRaider(h,.05)");
  assert.equal(h.run('arrivals.length'),2);assert.equal(h.run('arrivals.every(h=>!h.defenseEntering)'),true,'seed '+seed);
 }
});
test('player can leave and reenter beginner defense through the north entrances',()=>{
 const h=start();h.run("beginDefenseInvasion();const gate=defenseState.gates[0];p.x=gate.x;p.y=gate.y+24;mv(p,0,-48,8)");
 assert.ok(h.run('p.y<gate.y'));
 h.run('mv(p,0,48,8)');assert.ok(h.run('p.y>gate.y'));
});


test('switching from beginner back to intermediate restores the generator and turret palette',()=>{
 const h=start();h.run('syncDefensePlacement()');assert.equal(h.run('STAGE_NAMES.indoor'),'防衛（初級）：軍需物資');
 assert.equal(h.nodes.get('defensePlanLegend').textContent,'黄色：軍需物資 ／ 緑：味方兵 ／ 橙：指揮官');
 h.run('defenseBeginner=false;reset(false);syncDefensePlacement()');
 assert.equal(h.run('defenseState.generator.propArt'),'generator');assert.equal(h.run('defenseState.gates.length'),3);
 assert.equal(h.run('defenseState.stock.turret'),5);assert.equal(h.nodes.get('defensePlace_turret').hidden,false);
 assert.equal(h.run('STAGE_NAMES.indoor'),'防衛（中級）：大型発電機');
 assert.equal(h.nodes.get('defensePlanLegend').textContent,'黄色：発電機 ／ 水色：タレット ／ 緑：味方兵 ／ 橙：指揮官');
});
