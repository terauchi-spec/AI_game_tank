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
 assert.equal(h.run('cargoDraws.length'),1);assert.equal(h.run('cargoDraws[0][1]'),h.run('q.x'));assert.equal(h.run('cargoDraws[0][3]'),h.run('q.w'));assert.equal(h.run('cargoDraws[0][4]'),h.run('q.h'));
 assert.equal(h.run('q.defenseSupply'),true);assert.equal(h.run('smokeDraws'),0);assert.equal(h.run('defenseSmokeSprite'),null);
 h.run("defenseState.phase='prepare';syncDefensePlacement()");assert.equal(h.nodes.get('defensePlace_turret').hidden,true);
 assert.equal(h.run("defensePlace('turret',p.x,p.y)"),false);assert.equal(h.run('defenseState.stock.turret'),0);
 assert.equal(h.run('defenseState.stock.ally'),6);assert.equal(h.run('defenseState.stock.commander'),4);
});
test('one triple-width north entrance stays open, connected to all rooms and separate from windows across layouts',()=>{
 for(const seed of Array.from({length:80},(_,i)=>i+1)){
 const h=start(seed);h.run(`const f=indoorWorld.floors[0],grid=f.navigation.grid,fp=f.footprint;
 const entry=indoorGridPoint(grid,indoorGridSafePoint(grid,p)),seen=new Set([entry]),queue=[entry];
 for(let at=0;at<queue.length;at++){const id=queue[at],x=id%grid.cols,y=Math.floor(id/grid.cols);for(const next of [x>0?id-1:-1,x+1<grid.cols?id+1:-1,y>0?id-grid.cols:-1,y+1<grid.rows?id+grid.cols:-1])if(next>=0&&!grid.solid[next]&&!seen.has(next)){seen.add(next);queue.push(next);}}
 const reachable=q=>seen.has(indoorGridPoint(grid,indoorGridSafePoint(grid,q)));
 `);
 assert.equal(h.run('defenseState.gates.length'),1);
 assert.equal(h.run('defenseState.gates.every((q,i)=>q.w===246&&q.side===-1&&q.y===fp.y&&Math.abs(q.x-fp.x-fp.w*.5)<1e-6&&!hitsC(q.x,q.y,8)&&!hitsC(q.x,q.y+35,8)&&reachable({x:q.x,y:q.y+64}))'),true,'gate seed '+seed);
 assert.equal(h.run('f.rooms.every(r=>r.tiles.some(t=>reachable({x:t.x+t.w/2,y:t.y+t.h/2})))'),true,'room seed '+seed);
 assert.equal(h.run('f.windows.every(q=>defenseState.gates.every(grid=>Math.abs(q.x-grid.x)>=123+33+32||Math.abs(q.y-grid.y)>=85))'),true,'windows seed '+seed);
 assert.equal(h.run('hitsM(p.x,p.y,8)'),false,'player seed '+seed);
 assert.equal(h.run('[-110,-82,0,82,110].every(dx=>!hitsC(defenseState.gates[0].x+dx,fp.y,8))'),true,'full opening seed '+seed);
 assert.equal(h.run('defenseState.approaches.every(reachable)'),true,'approaches seed '+seed);
 assert.equal(h.run('(()=>{const q=defenseState.generator,r=defenseState.generatorRoom,x=q.x-40,y=q.y-40,w=q.w+80,h=q.h+80;return r.tiles.reduce((sum,t)=>sum+Math.max(0,Math.min(x+w,t.x+t.w)-Math.max(x,t.x))*Math.max(0,Math.min(y+h,t.y+t.h)-Math.max(y,t.y)),0)>=w*h-1e-5;})()'),true,'supplies clearance seed '+seed);
 }
});
test('beginner enemy waves never contain shields in any phase and use only the north entrance',()=>{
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


test('beginner raiders reach the single broad entrance from outside without wall penetration',()=>{
 for(const seed of [7,17,42,87,120]){
  const h=start(seed);h.run("beginDefenseInvasion();defenseState.phase='defend';defenseSpawnWave();const arrivals=[...humans];for(let i=0;i<600;i++)for(const h of arrivals)if(h.defenseEntering)updateDefenseRaider(h,.05)");
  assert.equal(h.run('arrivals.length'),2);assert.equal(h.run('arrivals.every(h=>!h.defenseEntering)'),true,'seed '+seed);
 }
});
test('player can leave and reenter beginner defense through the north entrance',()=>{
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


test('two to four rooms cover the entire building without corridors and reserve a spacious rear supplies room',()=>{
 const signatures=new Set(),counts=new Set();
 for(let seed=1;seed<=80;seed++){
  const h=start(seed);h.run('const f=indoorWorld.floors[0],fp=f.footprint,room=defenseState.generatorRoom');
  const count=h.run('f.rooms.length');assert.ok(count>=2&&count<=4,'room count seed '+seed);counts.add(count);
  assert.equal(h.run('f.corridors.length'),0,'corridors seed '+seed);
  assert.equal(h.run('f.lobbyArea'),null,'no lobby seed '+seed);
  assert.equal(h.run('f.navigation.centers.every(p=>f.rooms.filter(r=>r.tiles.some(t=>p.x>t.x&&p.x<t.x+t.w&&p.y>t.y&&p.y<t.y+t.h)).length===1)'),true,'complete partition seed '+seed);
  assert.equal(h.run('f.doors.every(d=>d.kind===\'room-room\')'),true,'room doors seed '+seed);
  assert.equal(h.run('f.rooms.includes(room)&&room.defenseSupplyRoom'),true);
  assert.ok(h.run('Math.abs(room.w-fp.w)')<1e-6,'rear width seed '+seed);
  assert.ok(h.run('Math.abs(room.y+room.h-fp.y-fp.h)')<1e-6,'rear edge seed '+seed);
  assert.ok(h.run('room.w*room.h/(fp.w*fp.h)')>=.4,'rear area seed '+seed);
  assert.ok(h.run('room.size')>=15,'rear room cells seed '+seed);
  assert.ok(h.run('defenseState.generator.w')>279,'full size supplies seed '+seed);
  assert.equal(h.run('hitsM(p.x,p.y,8)'),false,'start seed '+seed);
  signatures.add(h.run('JSON.stringify(f.rooms.map(r=>r.tiles))'));
 }
 assert.ok(signatures.size>=6);assert.deepEqual([...counts].sort(),[2,3,4]);
});
test('morning uses full daylight without lighting overlays and intermediate retains its lighting',()=>{
 const h=start();
 h.run('let overlayDraws=0;gm.drawImage=()=>overlayDraws++;drawInfiltrationLighting(0,0)');
 assert.equal(h.run('overlayDraws'),0);assert.equal(h.run('indoorShadeCanvas'),null);
 assert.equal(h.run('indoorLightLevel(p.x,p.y)'),1);
 h.run('defenseBeginner=false;reset(false);drawInfiltrationLighting(0,0)');
 assert.ok(h.run('overlayDraws')>0);assert.ok(h.run('indoorLightLevel(p.x,p.y)')<1);
 assert.equal(h.run('defenseState.stock.ally'),12);assert.equal(h.run('defenseState.stock.commander'),4);
});
test('all six regular defense soldiers can be placed and restored independently of commanders',()=>{
 const h=start();
 for(let i=0;i<6;i++)assert.equal(h.run(`(()=>{const fp=indoorWorld.floors[0].footprint;for(let y=fp.y+60;y<fp.y+fp.h-60;y+=45)for(let x=fp.x+45;x<fp.x+fp.w-45;x+=45)if(defensePlace('ally',x,y))return true;return false;})()`),true);
 assert.equal(h.run('defenseState.stock.ally'),0);assert.equal(h.run('allies.length'),6);
 assert.equal(h.run('defenseState.stock.commander'),4);
 assert.equal(h.run("defensePlacementValid('ally',defenseState.gates[0].x+110,defenseState.gates[0].y+40)"),false);
 h.run('defenseState.deleteMode=true;defenseRemovePlacement(defensePlanHit(allies[0]))');
 assert.equal(h.run('defenseState.stock.ally'),1);
});


test('raiders can invade and damage the distant supplies in the shared combat simulation',()=>{
 for(const seed of [7,13,42]){
  const h=start(seed);
  h.run("beginDefenseInvasion();updateDefenseMission(10);debugInvincible=true;p.dig=10000;let defenseClock=1000;performance.now=()=>defenseClock");
  h.run("for(let i=0;i<1700&&state==='play'&&defenseState.hp===100;i++){defenseClock+=100;update(.1)}");
  assert.ok(h.run('defenseState.hp')<100,'damage seed '+seed);
 }
});


test('every beginner plan keeps a joined entrance room and a furniture-free entrance space',()=>{
 for(let seed=1;seed<=80;seed++){
  const h=start(seed);h.run('const f=indoorWorld.floors[0],nav=f.navigation,entry=defenseState.entranceRoom,space=defenseState.entranceSpace');
  assert.equal(h.run('entry.name'),'エントランス');
  assert.equal(h.run('entry===defenseState.generatorRoom'),false);
  assert.equal(h.run('nav.centers.slice(0,10).every(p=>entry.tiles.some(t=>p.x>t.x&&p.x<t.x+t.w&&p.y>t.y&&p.y<t.y+t.h))'),true,'joined front seed '+seed);
  assert.ok(h.run('space.w')>h.run('defenseState.gates[0].w'),'entrance width seed '+seed);
  assert.ok(h.run('space.h')>250,'entrance depth seed '+seed);
  assert.equal(h.run('f.props.some(q=>ov2(q,space,8))'),false,'clear furniture seed '+seed);
  assert.equal(h.run('covers.some(q=>(q.indoorWall||q.indoorDoor)&&ov2(q,space,0))'),false,'clear walls seed '+seed);
  assert.equal(h.run('(()=>{for(let y=space.y+12;y<space.y+space.h-12;y+=24)for(let x=space.x+12;x<space.x+space.w-12;x+=24)if(hitsC(x,y,8))return false;return true})()'),true,'walkable entrance seed '+seed);
 }
});
