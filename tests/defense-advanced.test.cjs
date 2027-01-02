const {test}=require('node:test'),assert=require('node:assert/strict'),path=require('node:path');
const {createGameEngine}=require('./helpers/game-engine.cjs'),root=path.join(__dirname,'..');
function start(seed=7){const h=createGameEngine(root,{seed});h.run("stageMode='defenseAdvanced';reset(false)");return h;}
function place(h,kind){h.c.kind=kind;return h.run(`(()=>{const f=indoorWorld.floors[0].footprint;for(let y=120;y<f.h-120;y+=60)for(let x=100;x<f.w-100;x+=60)if(defensePlace(kind,x,y))return true;return false;})()`);}
test('advanced defense is a separate developer-only outdoor prototype with no normal progression changes',()=>{
 const h=createGameEngine(root);assert.equal(h.run("stageAvailableForSelection('defenseAdvanced')"),false);
 h.run('developerModeEnabled=true');assert.equal(h.run("setSelectedStage('defenseAdvanced')"),true);assert.equal(h.nodes.get('stageDeploy').textContent,'防衛（上級）で出撃');
 h.run("state='stage';deploySelectedStage();reset(false)");assert.equal(h.run('stageMode'),'defenseAdvanced');assert.equal(h.run('currentStageId()'),'defenseAdvanced');assert.equal(h.run('isDefenseTest()'),true);assert.equal(h.run("STAGE_ORDER.some(s=>s.id==='defenseAdvanced')"),false);
 assert.equal(h.run('indoorWorld.floors[0].rooms.length'),0);assert.equal(h.run('indoorWorld.floors[0].doors.length'),0);
});
test('ordinary forest trees are halved with native dimensions, random roads/rivers/bridges and four usable vehicles',()=>{
 const signatures=new Set(),pairs=new Set();
 for(let seed=1;seed<=16;seed++){
  const h=start(seed);assert.equal(h.run("ZONES.length===1&&ZONES[0].n==='森林'"),true);
  assert.equal(h.run('covers.filter(c=>c.kd===6).length'),h.run('Math.round(defenseState.forestReferenceCount*.5)'));
  assert.equal(h.run('covers.filter(c=>c.kd===6).every(c=>c.w>=TREE_BOX&&c.h>=TREE_BOX)'),true);
  assert.equal(h.run('roadBands.length'),1);assert.equal(h.run('water.length'),2);assert.equal(h.run('bridges.length'),1);
  assert.equal(h.run('water.every(w=>!ov2(w,defenseState.generator,50))&&roadBands.every(w=>!ov2(w,defenseState.generator,50))'),true);
  assert.equal(h.run('cars.length'),4);assert.equal(h.run("cars.filter(v=>v.kind==='tank'&&v.t.id!=='armored').length"),2);
  assert.equal(h.run("cars.filter(v=>v.t.id==='armored').length"),1);assert.equal(h.run('cars.filter(v=>v.defenseJeep).length'),1);
  assert.equal(h.run('cars.every(v=>!hitsC(v.x,v.y,40,v)&&!inWaterAt(v.x,v.y,40)&&v.f>0)'),true,'vehicles seed '+seed);
  assert.equal(h.run('defenseState.generator.w'),h.run('COMMAND_BASE_W'));assert.equal(h.run('defenseState.generator.h'),h.run('COMMAND_BASE_H'));
  assert.equal(h.run('defenseState.hp'),100);assert.equal(h.run('defenseState.remaining'),180);
  signatures.add(h.run('JSON.stringify([roadBands,water,bridges].map(a=>a.map(o=>[o.x,o.y,o.w,o.h])))'));
  pairs.add(h.run("defenseState.radioColors.slice().sort().join(',')"));
  h.run('draw();drawMission();syncDefensePlacement()');
 }
 assert.ok(signatures.size>8);assert.deepEqual([...pairs].sort(),['green,red','green,white','red,white']);
});
test('all spawn sides, radios and both objective approaches are connected by the bridge navigation',()=>{
 for(const seed of [1,7,13,42,87,120]){
  const h=start(seed);h.run(`const grid=indoorWorld.floors[0].navigation.grid,entry=indoorGridPoint(grid,indoorGridSafePoint(grid,p)),seen=new Set([entry]),queue=[entry];
   for(let i=0;i<queue.length;i++){const id=queue[i],x=id%grid.cols,y=Math.floor(id/grid.cols);for(const n of [x?id-1:-1,x+1<grid.cols?id+1:-1,y?id-grid.cols:-1,y+1<grid.rows?id+grid.cols:-1])if(n>=0&&!grid.solid[n]&&!seen.has(n)){seen.add(n);queue.push(n);}}
   const points=[...defenseState.approaches,...defenseState.gates.map(g=>({x:g.x,y:g.side<0?12:WH-12})),...[radio,whiteRadio,redRadio].filter(Boolean)];`);
  assert.equal(h.run('points.every(q=>seen.has(indoorGridPoint(grid,indoorGridSafePoint(grid,q))))'),true,'reachable seed '+seed);
  assert.equal(h.run('[radio,whiteRadio,redRadio].filter(Boolean).length'),2);
  assert.equal(h.run('[radio,whiteRadio,redRadio].filter(Boolean).every(q=>!hitsC(q.x,q.y,18)&&!inWaterAt(q.x,q.y,18))'),true);
 }
});
test('advanced uses intermediate stocks plus one gatling; placement, movement, rotation and stock return work',()=>{
 const h=start();h.run('syncDefensePlacement()');assert.equal(h.nodes.get('defensePlace_gatling').hidden,false);
 assert.equal(h.run('JSON.stringify(defenseState.stock)'),JSON.stringify({crate:8,barrel:8,barrier:2,turret:5,gatling:1,ally:12,commander:4}));
 assert.equal(place(h,'gatling'),true);h.run('const tower=cars.find(v=>v.defenseGatling),hit=defensePlanHit(tower)');
 assert.equal(h.run('tower.v'),500);assert.equal(h.run('hit.kind'),'gatling');assert.equal(h.run('defenseState.stock.gatling'),0);assert.equal(place(h,'gatling'),false);
 assert.equal(h.run('gunTowerAvailable(tower)'),true);assert.equal(h.run("boardEnemyGunTower(tower,{x:tower.x,y:tower.y,alive:true,elite:false})"),false);
 h.run(`let destination;for(let y=120;y<WH-120&&!destination;y+=70)for(let x=100;x<WW-100;x+=70)if(defensePlacementValid('gatling',x,y,tower)){destination={x,y};break;}`);
 assert.equal(h.run('defenseMovePlacement(hit,destination)'),true);
 h.run("defenseState.planGesture={id:1,mode:'rotate',hit,kind:'gatling',held:true,angle:1,point:destination};defensePlanUp({pointerId:1,preventDefault(){},stopPropagation(){}})");assert.equal(h.run('tower.aim'),1);
 h.run('defenseState.deleteMode=true;defenseRemovePlacement(defensePlanHit(tower))');assert.equal(h.run('defenseState.stock.gatling'),1);assert.equal(h.run('cars.some(v=>v.defenseGatling)'),false);
 assert.equal(h.run("defensePlacementValid('gatling',bridges[0].x-50,bridges[0].y+20)"),false);
});
test('both north and south send three raiders per wave with intermediate intervals and classes/caps',()=>{
 const h=start();h.run("beginDefenseInvasion();updateDefenseMission(10);const sides=new Set(humans.map(h=>h.defenseGate.side))");assert.equal(h.run('humans.length'),3);assert.equal(h.run('sides.size'),2);assert.equal(h.run('humans.every(h=>!h.defenseEntering)'),true);
 for(const [remaining,interval,cap] of [[180,6,24],[119,4,36],[59,3,48]]){
  h.c.remaining=remaining;h.run('defenseState.remaining=remaining;humans=[];for(let i=0;i<100;i++)defenseSpawnWave()');assert.equal(h.run('defenseWaveInterval()'),interval);assert.ok(h.run('humans.length')<=cap);assert.ok(h.run('humans.length')>0);
 }
});
test('raiders cross the outdoor map and attack the headquarters through shared combat',()=>{
 const h=start(7);h.run("beginDefenseInvasion();defenseState.phase='defend';defenseSpawnWave();const attackers=[...humans];for(let i=0;i<1800;i++){for(const h of attackers)updateDefenseRaider(h,.05);for(let j=bullets.length-1;j>=0;j--){const b=bullets[j],a={x:b.x,y:b.y};b.x+=b.vx*.05;b.y+=b.vy*.05;if(segmentHitsCover(a,b,defenseState.generator)){damageDefenseGenerator(1);bullets.splice(j,1);}}if(defenseState.hp<100)break;}");
 assert.ok(h.run('defenseState.hp')<100);
});
test('real enemy bullets damage only the defended building; friendly fire does not change durability',()=>{
 const h=start();h.run("beginDefenseInvasion();updateDefenseMission(10);humans=[];const q=defenseState.generator,rc=coverHitRect(q),cx=q.x+q.w/2;fire(cx,rc.y-20,Math.PI/2,'e','r',330,200);update(.1)");assert.equal(h.run('defenseState.hp'),99);
 h.run("fire(cx,rc.y-20,Math.PI/2,'p','v',330,200);update(.1)");assert.equal(h.run('defenseState.hp'),99);
});
test('outdoor defense uses the same pause, grace, failure/success and score exclusion',()=>{
 for(const success of [false,true]){
  const h=start();h.run("beginDefenseInvasion();state='paused';updateDefenseMission(9)");assert.equal(h.run('defenseState.grace'),10);
  h.run("state='play';updateDefenseMission(10)");h.run(success?'defenseState.remaining=.1;updateDefenseMission(.1)':'damageDefenseGenerator(100)');assert.equal(h.run('state'),'defenseEnding');h.run('draw();drawMission();updateDefenseEnding(2)');assert.equal(h.run('state'),success?'succeeded':'failed');assert.equal(h.run('scoreStats.debugUsed'),true);
 }
});
test('briefing and stage switching preserve all existing indoor defense and ordinary stages',()=>{
 const h=start();h.run("state='briefing';syncMissionBriefing()");assert.match(h.nodes.get('missionBriefingTitle').textContent,/上級/);assert.match(h.nodes.get('missionIndoorDocuments').textContent,/ガトリング1基/);
 h.run("defenseTest=true;defenseBeginner=true;stageMode='indoor';reset(false);syncDefensePlacement()");assert.equal(h.run('defenseState.stock.commander'),2);assert.equal(h.run('defenseState.stock.ally'),8);assert.equal(h.nodes.get('defensePlace_gatling').hidden,true);
 h.run('defenseBeginner=false;reset(false)');assert.equal(h.run('defenseState.stock.commander'),4);assert.equal(h.run('defenseState.gates.length'),3);
 h.run("stageMode='base';reset(false)");assert.equal(h.run('defenseTest'),false);assert.equal(h.run('defenseState'),null);
});

test('placed gatling can be boarded with A and fires the existing 500-round weapon',()=>{
 const h=start();assert.equal(place(h,'gatling'),true);
 h.run("const tower=cars.find(v=>v.defenseGatling);beginDefenseInvasion();p.x=tower.x+55;p.y=tower.y;interact=true;update(.016)");
 assert.equal(h.run('p.tank===tower'),true);
 h.run("fireGunTower(tower,0,'p',p)");assert.equal(h.run('tower.v'),499);assert.equal(h.run('bullets.some(b=>b.gatling)'),true);
});

test('bridge destruction and tree destruction refresh the outdoor navigation grid',()=>{
 const h=start();h.run('const grid=indoorWorld.floors[0].navigation.grid,br=bridges[0],bx=br.x+br.w/2,by=br.y+br.h/2,bridgeCell=indoorGridPoint(grid,{x:bx,y:by})');
 h.run('const raiderGrid=indoorWorld.floors[0].navigation.raiderNavigation.grid');assert.equal(h.run('grid.solid[bridgeCell]'),0);h.run('damageBridgeByBomb(bx,by,42)');assert.equal(h.run('grid.solid[bridgeCell]'),1);assert.equal(h.run('raiderGrid===indoorWorld.floors[0].navigation.raiderNavigation.grid'),true);assert.equal(h.run('raiderGrid.solid[bridgeCell]'),0);
 h.run('const tree=covers.find(c=>c.kd===6&&!c.jungleAsset&&!water.some(w=>ov2(c,w,70))),tx=tree.x+tree.w/2,ty=tree.y+tree.h/2,treeCell=indoorGridPoint(grid,{x:tx,y:ty})');
 assert.equal(h.run('grid.solid[treeCell]'),1);assert.equal(h.run('raiderGrid.solid[treeCell]'),1);h.run('carve(tx,ty,tree.w*2,true)');assert.equal(h.run('grid.solid[treeCell]'),0);assert.equal(h.run('raiderGrid.solid[treeCell]'),0);
});

test('advanced hides world health bars while preserving the corner HUD and indoor bars',()=>{
 for(const mode of ['advanced','beginner','intermediate']){
  const h=start();if(mode!=='advanced')h.run(`defenseTest=true;defenseBeginner=${mode==='beginner'};stageMode='indoor';reset(false)`);
  h.run("defenseState.phase='defend';let rects=[],hudCalls=0;const oldHud=drawDefenseStatusHud;drawDefenseStatusHud=(...args)=>{hudCalls++;oldHud(...args)};g.fillRect=(x,y,w,h)=>rects.push({x,y,w,h,color:g.fillStyle});const defender={x:p.x,y:p.y,defenseHp:3,defensePlaced:true};drawDefenseAllyHealth(defender);drawDefenseMission()");
  assert.equal(h.run("rects.some(r=>r.color==='#a6de87'&&r.w===6&&r.h===4)"),mode!=='advanced');
  assert.equal(h.run("rects.some(r=>r.color==='#9ed16c'&&r.w===112&&r.h===5)"),mode!=='advanced');
  assert.equal(h.run('hudCalls'),1);assert.equal(h.run('defenseState.hp'),100);assert.equal(h.run('defenseAllySurvives(defender)'),true);assert.equal(h.run('defender.defenseHp'),2);
 }
});
test('advanced enemy infantry wade in both directions without a bridge while allies retain dry routes',()=>{
 for(const seed of [1,7,13,42,87,120])for(const side of [-1,1]){
  const h=start(seed);h.c.side=side;
  h.run(`const br=bridges[0],ry=br.y+br.h/2,rh=br.h;bridges=[];water=[{x:0,y:ry-rh/2,w:WW,h:rh,flowDir:1,flowSpeed:12}];refreshDefenseAdvancedNavigation();
   const nav=indoorWorld.floors[0].navigation,riverCell=indoorGridPoint(nav.grid,{x:WW/2,y:ry}),raider={x:WW/2,y:ry-side*(rh/2+70),alive:true,defenseRaider:true},goal={x:WW/2,y:ry+side*(rh/2+90)};
   humans=[raider];let enteredWater=false;for(let i=0;i<1200&&side*(raider.y-goal.y)<-12;i++){moveDefenseAdvancedActor(raider,goal,.05,72);if(inWaterAt(raider.x,raider.y,0))enteredWater=true;}`);
  assert.equal(h.run('nav.grid.solid[riverCell]'),1);assert.equal(h.run('nav.raiderNavigation.grid.solid[riverCell]'),0);
  assert.equal(h.run('enteredWater'),true,'entered water '+seed+' '+side);
  assert.equal(h.run('side*(raider.y-ry)>rh/2'),true,'crossed without bridge '+seed+' '+side);
 }
});

test('advanced reinforcement radio is white in the world and plan and keeps its reinforcement effect',()=>{
 const h=start(7);assert.equal(h.run('!!whiteRadio'),true);assert.equal(h.run('whiteRadio.defenseColor'),'white');
 h.run("beginDefenseInvasion();let worldCalls=[],planRects=[];const originalRadio=drawRadioPickup;drawRadioPickup=(...args)=>{worldCalls.push(args);originalRadio(...args)};p.x=whiteRadio.x;p.y=whiteRadio.y;draw();const planContext={fillRect(...args){planRects.push({args,color:this.fillStyle})}};drawDefenseAdvancedPlanTerrain(planContext)");
 assert.equal(h.run('worldCalls.some(a=>a[0]===whiteRadio.x&&a[1]===whiteRadio.y&&a[2]===true)'),true);
 assert.equal(h.run("planRects.some(r=>r.color==='#f4f3e9'&&r.args[0]===whiteRadio.x-12&&r.args[1]===whiteRadio.y-12)"),true);
 h.run("let bodyColors=[];g.fillRect=(...args)=>{if(args[0]===-12&&args[1]===-11&&args[2]===24&&args[3]===24)bodyColors.push(g.fillStyle)};drawRadioPickup(0,0,true)");assert.equal(h.run('bodyColors[0]'),'#f4f3e9');
 h.run('update(.016)');assert.equal(h.run('whiteRadio.got'),true);assert.equal(h.run('!!reinforcementPass'),true);assert.equal(h.run('!!reinforcementPass.cargoFlight'),false);
});
