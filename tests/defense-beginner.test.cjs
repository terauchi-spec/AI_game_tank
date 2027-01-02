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
test('beginner defends the production-line sprite independently of capture beginner, without generator smoke and with one available turret',()=>{
 const h=start();h.run("const q=defenseState.generator;const image=indoorPropImage(q.propArt);let smokeDraws=0;g.drawImage=()=>smokeDraws++;beginDefenseInvasion();drawDefenseGeneratorSmoke(q.x,q.y)");
 assert.equal(h.run("image===indoorPropImage('defense_production_line')"),true);assert.match(h.run('image.src'),/weapon_production_line\.webp/);assert.equal(h.run("image===indoorPropImage('defense_supplies')"),false);assert.equal(h.run('q.w/q.h'),2);
 h.run('image.naturalWidth=640;image.naturalHeight=320;const cargoDraws=[];g.drawImage=(...a)=>cargoDraws.push(a);drawInfiltrationPropSprite(q)');
 assert.equal(h.run('cargoDraws.length'),1);assert.equal(h.run('cargoDraws[0][1]'),h.run('q.x'));assert.equal(h.run('cargoDraws[0][3]'),h.run('q.w'));assert.equal(h.run('cargoDraws[0][4]'),h.run('q.h'));
 assert.equal(h.run('q.defenseProductionLine'),true);assert.equal(h.run('smokeDraws'),0);assert.equal(h.run('defenseSmokeSprite'),null);
 h.run("defenseState.phase='prepare';syncDefensePlacement()");assert.equal(h.nodes.get('defensePlace_turret').hidden,false);
 assert.equal(h.run('defenseState.stock.turret'),1);
 assert.equal(h.run('defenseState.stock.ally'),8);assert.equal(h.run('defenseState.stock.commander'),2);
});
test('one triple-width random north or south entrance stays open, connected to all rooms and separate from windows across layouts',()=>{
 for(const seed of Array.from({length:80},(_,i)=>i+1)){
 const h=start(seed);h.run(`const f=indoorWorld.floors[0],grid=f.navigation.grid,fp=f.footprint;
 const entry=indoorGridPoint(grid,indoorGridSafePoint(grid,p)),seen=new Set([entry]),queue=[entry];
 for(let at=0;at<queue.length;at++){const id=queue[at],x=id%grid.cols,y=Math.floor(id/grid.cols);for(const next of [x>0?id-1:-1,x+1<grid.cols?id+1:-1,y>0?id-grid.cols:-1,y+1<grid.rows?id+grid.cols:-1])if(next>=0&&!grid.solid[next]&&!seen.has(next)){seen.add(next);queue.push(next);}}
 const reachable=q=>seen.has(indoorGridPoint(grid,indoorGridSafePoint(grid,q)));
 `);
 assert.equal(h.run('defenseState.gates.length'),1);
 assert.equal(h.run('defenseState.gates.every((q,i)=>q.w===246&&[-1,1].includes(q.side)&&q.y===(q.side<0?fp.y:fp.y+fp.h)&&Math.abs(q.x-fp.x-fp.w*.5)<1e-6&&!hitsC(q.x,q.y,8)&&!hitsC(q.x,q.y-q.side*35,8)&&reachable({x:q.x,y:q.y-q.side*64}))'),true,'gate seed '+seed);
 assert.equal(h.run('f.rooms.every(r=>r.tiles.some(t=>reachable({x:t.x+t.w/2,y:t.y+t.h/2})))'),true,'room seed '+seed);
 assert.equal(h.run('f.windows.every(q=>defenseState.gates.every(grid=>Math.abs(q.x-grid.x)>=123+33+32||Math.abs(q.y-grid.y)>=85))'),true,'windows seed '+seed);
 assert.equal(h.run('hitsM(p.x,p.y,8)'),false,'player seed '+seed);
 assert.equal(h.run('[-110,-82,0,82,110].every(dx=>!hitsC(defenseState.gates[0].x+dx,defenseState.gates[0].y,8))'),true,'full opening seed '+seed);
 assert.equal(h.run('defenseState.approaches.every(reachable)'),true,'approaches seed '+seed);
 assert.equal(h.run('(()=>{const q=defenseState.generator,r=defenseState.generatorRoom,x=q.x-40,y=q.y-40,w=q.w+80,h=q.h+80;return r.tiles.reduce((sum,t)=>sum+Math.max(0,Math.min(x+w,t.x+t.w)-Math.max(x,t.x))*Math.max(0,Math.min(y+h,t.y+t.h)-Math.max(y,t.y)),0)>=w*h-1e-5;})()'),true,'supplies clearance seed '+seed);
 }
});
test('beginner enemy waves never contain shields in any phase and use only the selected entrance',()=>{
 const h=start();h.run("beginDefenseInvasion();updateDefenseMission(10);const waveRecords=[];for(const remaining of [180,100,50,1]){humans=[];defenseState.remaining=remaining;for(let i=0;i<20;i++){defenseSpawnWave();waveRecords.push(...humans);humans=[];}}");
 assert.ok(h.run('waveRecords.length>100'));assert.equal(h.run('waveRecords.some(h=>h.defenseShield)'),false);
 assert.equal(h.run('waveRecords.every(h=>h.defenseGate===defenseState.gates[0]&&h.indoorFloor===1)'),true);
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
test('player can leave and reenter beginner defense through the selected entrance',()=>{
 const h=start();h.run("beginDefenseInvasion();const gate=defenseState.gates[0];p.x=gate.x;p.y=gate.y-gate.side*24;mv(p,0,gate.side*48,8)");
 assert.ok(h.run('gate.side*(p.y-gate.y)>0'));
 h.run('mv(p,0,-gate.side*48,8)');assert.ok(h.run('gate.side*(p.y-gate.y)<0'));
});


test('switching from beginner back to intermediate restores the generator and turret palette',()=>{
 const h=start();h.run('syncDefensePlacement()');assert.equal(h.run('STAGE_NAMES.indoor'),'防衛（初級）：兵器生産ライン');
 assert.equal(h.nodes.get('defensePlanLegend').textContent,'黄色：兵器生産ライン ／ 水色：タレット ／ 緑：味方兵 ／ 橙：指揮官');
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
  assert.equal(h.run('f.props.length-1'),h.run('Math.round(f.defenseFurnitureReferenceCount*.5)'),'half inventory seed '+seed);
  assert.equal(h.run('f.props.filter(q=>!q.defenseGenerator).every(q=>!ov2(q,defenseState.generator,120))'),true,'goal space seed '+seed);
  assert.equal(h.run('f.navigation.centers.every(p=>f.rooms.filter(r=>r.tiles.some(t=>p.x>t.x&&p.x<t.x+t.w&&p.y>t.y&&p.y<t.y+t.h)).length===1)'),true,'complete partition seed '+seed);
  assert.equal(h.run('f.doors.every(d=>d.kind===\'room-room\')'),true,'room doors seed '+seed);
  assert.equal(h.run('f.rooms.includes(room)&&room.defenseSupplyRoom'),true);
  assert.ok(h.run('Math.abs(room.w-fp.w)')<1e-6,'rear width seed '+seed);
  assert.ok(h.run('Math.abs(defenseState.gates[0].side<0?room.y+room.h-fp.y-fp.h:room.y-fp.y)')<1e-6,'rear edge seed '+seed);
  assert.ok(h.run('room.w*room.h/(fp.w*fp.h)')>=.4,'rear area seed '+seed);
  assert.ok(h.run('room.size')>=15,'rear room cells seed '+seed);
  assert.ok(Math.abs(h.run('defenseState.generator.w')-420)<.01,'enlarged width seed '+seed);
  assert.ok(Math.abs(h.run('defenseState.generator.h')-210)<.01,'enlarged height seed '+seed);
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
test('all eight regular defense soldiers can be placed and restored independently of commanders',()=>{
 const h=start();
 for(let i=0;i<8;i++)assert.equal(h.run(`(()=>{const fp=indoorWorld.floors[0].footprint;for(let y=fp.y+60;y<fp.y+fp.h-60;y+=45)for(let x=fp.x+45;x<fp.x+fp.w-45;x+=45)if(defensePlace('ally',x,y))return true;return false;})()`),true);
 assert.equal(h.run('defenseState.stock.ally'),0);assert.equal(h.run('allies.length'),8);
 assert.equal(h.run('allies.every((a,i)=>a.slot===i)'),true);assert.equal(h.run("defensePlace('ally',p.x,p.y)"),false);
 assert.equal(h.run('defenseState.stock.commander'),2);
 assert.equal(h.run("defensePlacementValid('ally',defenseState.gates[0].x+110,defenseState.gates[0].y-defenseState.gates[0].side*40)"),false);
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
  assert.equal(h.run('(defenseState.gates[0].side<0?nav.centers.slice(0,10):nav.centers.slice(25)).every(p=>entry.tiles.some(t=>p.x>t.x&&p.x<t.x+t.w&&p.y>t.y&&p.y<t.y+t.h))'),true,'joined front seed '+seed);
  assert.ok(h.run('space.w')>h.run('defenseState.gates[0].w'),'entrance width seed '+seed);
  assert.ok(h.run('space.h')>250,'entrance depth seed '+seed);
  assert.equal(h.run('f.props.some(q=>ov2(q,space,8))'),false,'clear furniture seed '+seed);
  assert.equal(h.run('covers.some(q=>(q.indoorWall||q.indoorDoor)&&ov2(q,space,0))'),false,'clear walls seed '+seed);
  assert.equal(h.run('(()=>{for(let y=space.y+12;y<space.y+space.h-12;y+=24)for(let x=space.x+12;x<space.x+space.w-12;x+=24)if(hitsC(x,y,8))return false;return true})()'),true,'walkable entrance seed '+seed);
 }
});


test('beginner intervals are 75 percent longer than intermediate and the next wave respects them',()=>{
 for(const [remaining,easyInterval,normalInterval] of [[180,10.5,6],[119,7,4],[59,5.25,3]]){
  for(const easy of [true,false]){
   const h=start(7,easy);h.run('beginDefenseInvasion();updateDefenseMission(10)');h.c.remaining=remaining;
   h.run('defenseState.remaining=remaining;humans=[];defenseState.spawnT=defenseWaveInterval();');
   const interval=easy?easyInterval:normalInterval;assert.ok(Math.abs(h.run('defenseWaveInterval()')-interval)<1e-9);
   h.c.delay=interval-.05;h.run('updateDefenseMission(delay)');assert.equal(h.run('humans.length'),0);
   h.run('updateDefenseMission(.06)');assert.ok(h.run('humans.length')>0);
  }
 }
});
test('beginner stocks allow four crates, four barrels and one working turret with stock restored on removal',()=>{
 const h=start();assert.equal(h.run('defenseState.stock.crate'),4);assert.equal(h.run('defenseState.stock.barrel'),4);assert.equal(h.run('defenseState.stock.turret'),1);
 const place=()=>h.run(`(()=>{const f=indoorWorld.floors[0].footprint;for(let y=f.y+70;y<f.y+f.h-70;y+=60)for(let x=f.x+70;x<f.x+f.w-70;x+=60)if(defensePlace('turret',x,y))return true;return false})()`);
 assert.equal(place(),true);assert.equal(h.run('defenseState.stock.turret'),0);assert.equal(place(),false);
 assert.equal(h.run('cars[0].v'),40);assert.equal(h.run('cars[0].defenseFriendly'),true);
 h.run('defenseState.deleteMode=true;defenseRemovePlacement(defensePlanHit(cars[0]))');assert.equal(h.run('defenseState.stock.turret'),1);
});
test('both entrance directions occur and indoor furniture retains standard world dimensions',()=>{
 const sides=new Set();let furniture=0;
 for(let seed=1;seed<=24;seed++){
  const h=start(seed);sides.add(h.run('defenseState.gates[0].side'));
  assert.equal(h.run(`indoorWorld.floors[0].props.filter(q=>!q.defenseGenerator).every(q=>{
   const length=INDOOR_PROP_LENGTH[q.propArt]||(q.propArt==='bed'?104:q.propArt==='container'?140:70),aspect=INDOOR_PROP_ASPECT[q.propArt];
   return Math.abs(Math.max(q.w,q.h)-length)<1e-6&&Math.abs(Math.min(q.w,q.h)-length*aspect)<1e-6;
  })`),true,'native furniture seed '+seed);
  furniture+=h.run('indoorWorld.floors[0].props.filter(q=>!q.defenseGenerator).length');
 }
 assert.deepEqual([...sides].sort(),[-1,1]);assert.ok(furniture>0);
});

test('beginner briefing shows the current stocks and the north-or-south entrance',()=>{
 const h=start();h.run("state='briefing';syncMissionBriefing()");
 assert.equal(h.nodes.get('missionIndoorDocuments').textContent,'全体平面図で木箱4個・ドラム缶4個・タレット1基・味方兵8人・指揮官2人を配置');
 assert.match(h.nodes.get('missionIndoorExitRule').textContent,/北か南の1入口/);
});


test('beginner raiders open doors from their navigation stopping distance without changing other actors',()=>{
 const h=start(42);
 assert.equal(h.run("indoorDoorTouches({x:0,y:0,vertical:false},{x:0,y:22,defenseRaider:true},32)"),true);
 assert.equal(h.run("indoorDoorTouches({x:0,y:0,vertical:false},{x:0,y:22},32)"),false);
 h.run('defenseBeginner=false;reset(false)');
 assert.equal(h.run("indoorDoorTouches({x:0,y:0,vertical:false},{x:0,y:22,defenseRaider:true},32)"),false);
});
test('half as many standard infiltration props sit by walls and leave the defense target clear',()=>{
 const kinds=new Set();
 for(const seed of [1,2,3,7,13,42]){
  const h=start(seed);const props=JSON.parse(h.run('JSON.stringify(indoorWorld.floors[0].props.filter(q=>!q.defenseGenerator))'));
  assert.equal(props.length,h.run('indoorWorld.floors[0].defenseFurnitureTargetCount'),'half count seed '+seed);
  assert.equal(props.length,Math.round(h.run('indoorWorld.floors[0].defenseFurnitureReferenceCount')*.5));assert.ok(props.length<=20);
  for(const q of props){kinds.add(q.propArt);assert.equal(q.defenseLabFurniture,undefined);}
  assert.equal(h.run('indoorWorld.floors[0].props.filter(q=>!q.defenseGenerator).every(q=>Object.hasOwn(INDOOR_PROP_ASPECT,q.propArt))'),true);
  assert.equal(h.run('indoorWorld.floors[0].props.filter(q=>!q.defenseGenerator).every(q=>!ov2(q,defenseState.generator,120))'),true,'target clearance seed '+seed);
  assert.equal(h.run(`indoorWorld.floors[0].props.filter(q=>!q.defenseGenerator).every(q=>covers.some(w=>w.indoorWall&&(
   w.w>=w.h?Math.min(Math.abs(q.y+q.h-w.y),Math.abs(q.y-w.y-w.h))<=10.01&&q.x<w.x+w.w&&q.x+q.w>w.x:
   Math.min(Math.abs(q.x+q.w-w.x),Math.abs(q.x-w.x-w.w))<=10.01&&q.y<w.y+w.h&&q.y+q.h>w.y)))`),true,'wall placement seed '+seed);
  assert.equal(h.run('(()=>{const a=indoorWorld.floors[0].props;return a.every(q=>a.every(other=>q===other||!ov2(q,other,0)))})()'),true,'nonoverlapping props seed '+seed);
  assert.equal(h.run('indoorWorld.floors[0].props.filter(q=>!q.defenseGenerator).every(q=>!covers.some(c=>(c.indoorWall||c.indoorDoor)&&ov2(q,c,4)))'),true,'wall/door clearance seed '+seed);
  h.run('draw();drawMission()');
 }
 assert.ok(kinds.size>=6);
});
test('standard furniture reuses cached images and no laboratory images load for beginner defense',()=>{
 const h=start();h.run("const im=indoorPropImage('cabinet');im.complete=false;const oldStamp=indoorRasterAssetStamp('props');im.complete=true;const newStamp=indoorRasterAssetStamp('props')");
 assert.equal(h.run("im===indoorPropImage('cabinet')"),true);assert.notEqual(h.run('oldStamp'),h.run('newStamp'));h.run('draw();drawMission()');assert.equal(h.run('Object.keys(laboratoryImages).length'),0);
});


test('production line blocks movement and still takes enemy bullets',()=>{
 const h=start();h.run('const q=defenseState.generator,cx=q.x+q.w/2,cy=q.y+q.h/2,grid=indoorWorld.floors[0].navigation.grid');
 assert.equal(h.run('hitsC(cx,cy,8)'),true);assert.equal(h.run('grid.solid[indoorGridPoint(grid,{x:cx,y:cy})]'),1);
 assert.equal(h.run('circleHitsCover(cx,cy,8,q)'),true);
 h.run('p.x=q.x-16;p.y=cy;for(let i=0;i<50;i++)mv(p,10,0,8)');assert.ok(h.run('p.x<q.x'));
 h.run("beginDefenseInvasion();updateDefenseMission(10);fire(cx,coverHitRect(q).y-24,Math.PI/2,'e','r',330,150);update(.1)");assert.ok(h.run('defenseState.hp')<100);
});
test('production line draws no ground shadow while other furniture keeps its shadows',()=>{
 const h=start();h.run("const q=defenseState.generator;let shadows=[],rounded=0;g.fillRect=(...a)=>{if(g.fillStyle==='rgba(0,0,0,.26)')shadows.push(a)};g.roundRect=()=>rounded++;indoorUncachedProps(0,q.y-50)");
 assert.equal(h.run('rounded'),0);
 assert.equal(h.run('shadows.some(a=>a[0]===q.x+4&&a[1]===q.y+5&&a[2]===q.w&&a[3]===q.h)'),false);
 h.run('const other=indoorWorld.floors[0].props.find(o=>!o.defenseGenerator);shadows=[];indoorUncachedProps(0,other.y-40)');
 assert.equal(h.run('shadows.some(a=>a[0]===other.x+4&&a[1]===other.y+5&&a[2]===other.w&&a[3]===other.h)'),true);
});

test('production-line collision follows visible artwork rather than transparent sprite padding',()=>{
 const h=start();h.run('const q=defenseState.generator,rc=coverHitRect(q),cx=q.x+q.w/2,cy=q.y+q.h/2');
 for(const [field,value] of [['x','q.x+q.w*7/1024'],['y','q.y+q.h*40/512'],['w','q.w*1012/1024'],['h','q.h*431/512']])assert.equal(h.run('rc.'+field),h.run(value));
 assert.equal(h.run('coverSpriteRect(q).h'),h.run('q.h'));assert.equal(h.run('coverSpriteRect(q).y'),h.run('q.y'));
 for(const point of ['{x:cx,y:q.y+2}','{x:cx,y:q.y+q.h-2}']){
  h.run('var edge='+point);
  assert.equal(h.run('circleHitsCover(edge.x,edge.y,1,q)'),false);
  assert.equal(h.run('pointHitsCover(edge.x,edge.y,q)'),false);
  assert.equal(h.run('segmentHitsCover({x:q.x-5,y:edge.y},{x:q.x+q.w+5,y:edge.y},q)'),false);
  h.run('p.x=cx-10;p.y=edge.y;mv(p,20,0,1)');assert.equal(h.run('p.x'),h.run('cx+10'));
 }
 for(const point of ['{x:cx,y:rc.y+.1}','{x:cx,y:rc.y+rc.h-.1}','{x:rc.x+.1,y:cy}','{x:rc.x+rc.w-.1,y:cy}']){
  h.run('var edge='+point);assert.equal(h.run('circleHitsCover(edge.x,edge.y,1,q)'),true);assert.equal(h.run('pointHitsCover(edge.x,edge.y,q)'),true);
 }
 h.run('p.x=cx;p.y=rc.y-10;for(let i=0;i<15;i++)mv(p,0,2,1)');assert.ok(h.run('p.y<=rc.y-1'));
 h.run('const grid=indoorWorld.floors[0].navigation.grid');assert.equal(h.run('grid.solid[indoorGridPoint(grid,{x:cx,y:cy})]'),1);
 h.run('defenseBeginner=false;reset(false);const normal=defenseState.generator');assert.equal(h.run('JSON.stringify(coverHitRect(normal))'),h.run('JSON.stringify({x:normal.x,y:normal.y,w:normal.w,h:normal.h})'));
});

test('beginner has two commanders with independent stock and deletion restores it',()=>{
 const h=start();h.run('syncDefensePlacement()');assert.equal(h.nodes.get('defenseStock_commander').textContent,2);
 for(let i=0;i<2;i++)assert.equal(h.run(`(()=>{const fp=indoorWorld.floors[0].footprint;for(let y=fp.y+60;y<fp.y+fp.h-60;y+=45)for(let x=fp.x+45;x<fp.x+fp.w-45;x+=45)if(defensePlace('commander',x,y))return true;return false;})()`),true);
 assert.equal(h.run('defenseState.stock.commander'),0);assert.equal(h.run('allies.filter(a=>a.frontCommander).length'),2);assert.equal(h.run('defenseState.stock.ally'),8);
 assert.equal(h.run("defensePlace('commander',p.x,p.y)"),false);
 h.run('defenseState.deleteMode=true;defenseRemovePlacement(defensePlanHit(allies[0]))');assert.equal(h.run('defenseState.stock.commander'),1);
 h.run('defenseBeginner=false;reset(false)');assert.equal(h.run('defenseState.stock.commander'),4);
});
test('beginner arrivals sample the full horizontal width on either entrance side and reach the entrance',()=>{
 const sides=new Set();
 for(const seed of [7,17,42,87,120]){
  const h=start(seed);sides.add(h.run('defenseState.gates[0].side'));
  h.run("beginDefenseInvasion();defenseState.phase='defend';const samples=[];for(let i=0;i<100;i++){humans=[];defenseSpawnWave();samples.push(...humans.map(h=>h.x));}humans=[];defenseSpawnWave();const arrivals=[...humans],gate=defenseState.gates[0],bounds=defenseState.outdoorBounds;arrivals.sort((a,b)=>a.x-b.x);arrivals[0].x=24;arrivals[1].x=WW-24");
  assert.equal(h.run('arrivals.length'),2);assert.equal(h.run('samples.every(x=>x>=24&&x<=WW-24)'),true);assert.ok(h.run('Math.min(...samples)<24+(WW-48)*.05&&Math.max(...samples)>WW-24-(WW-48)*.05'));
  assert.equal(h.run('arrivals.every(h=>h.y===(gate.side<0?bounds.top+12:bounds.bottom-12)&&h.defenseGate===gate)'),true);
  h.run('for(let i=0;i<700;i++)for(const h of arrivals)if(h.defenseEntering)updateDefenseRaider(h,.05)');
  assert.equal(h.run('arrivals.every(h=>!h.defenseEntering)'),true,'edge arrivals seed '+seed);
 }
 assert.deepEqual([...sides].sort(),[-1,1]);
});
test('beginner entrance highlight spans its full opening at both zoom levels and entrance sides',()=>{
 const sides=new Set();
 for(const seed of [7,17,42,87,120]){
  const h=start(seed);sides.add(h.run('defenseState.gates[0].side'));
  h.run('const originalMarker=drawDefensePlanEntrance;let markers=[];drawDefensePlanEntrance=(c,...args)=>{markers.push(args);originalMarker(c,...args)}');
  for(const zoom of [1,2]){
   h.c.zoom=zoom;h.run('markers=[];defenseState.planZoom=zoom;defenseState.planPanX=25;defenseState.planPanY=-15;defenseState.planDirty=true;drawDefensePlan();var gate=defenseState.gates[0],t=defenseState.planTransform');
   assert.equal(h.run('markers.length'),1);assert.equal(h.run('markers[0][3]'),h.run('gate.w*t.scale'));
   assert.equal(h.run('markers[0][0]-markers[0][3]/2'),h.run('t.ox+gate.x*t.scale-gate.w*t.scale/2'));
   assert.equal(h.run('markers[0][1]'),h.run('t.oy+gate.y*t.scale'));assert.equal(h.run('markers[0][2]'),h.run('gate.side'));
  }
 }
 assert.deepEqual([...sides].sort(),[-1,1]);
 const h=start(7,false);h.run('let rects=[];drawDefensePlanEntrance({save(){},restore(){},fillRect(...a){rects.push(a)},beginPath(){},moveTo(){},lineTo(){},stroke(){}},100,100,-1)');assert.equal(h.run('rects[0][2]'),14);
});
