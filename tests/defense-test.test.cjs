const {test}=require('node:test'),assert=require('node:assert/strict'),path=require('node:path');
const {createGameEngine}=require('./helpers/game-engine.cjs'),root=path.join(__dirname,'..');
function start(seed=7){const h=createGameEngine(root,{seed});h.run("defenseTest=true;stageMode='indoor';indoorBeginner=false;reset(false)");return h;}
test('prototype access is developer-only and ordinary progress order is unchanged',()=>{
 const h=createGameEngine(root);assert.equal(h.run("stageAvailableForSelection('defenseTest')"),false);h.run('developerModeEnabled=true');assert.equal(h.run("stageAvailableForSelection('defenseTest')"),true);assert.equal(h.run("STAGE_ORDER.some(s=>s.id==='defenseTest')"),false);
});
test('single indoor floor has exactly three usable random entrances, generator, no stairs or starting enemies',()=>{
 const layouts=[];
 for(const seed of [7,17,42,87]){const h=start(seed);assert.equal(h.run('indoorWorld.floors.length'),1);assert.equal(h.run('defenseState.gates.length'),3);assert.equal(h.run('humans.length'),0);assert.equal(h.run('indoorWorld.floors[0].stairs.length'),0);assert.equal(h.run('defenseState.hp'),100);
  assert.equal(h.run('defenseState.gates.every(q=>!hitsC(q.x,q.y,8)&&!hitsC(q.x,q.y-q.side*35,8))'),true);layouts.push(h.run('JSON.stringify(defenseState.gates)'));h.run('update(1/60);draw();drawMission()');}
 assert.ok(new Set(layouts).size>1);
});
test('Ready starts a separate ten-second grace before the full 180-second defense',()=>{
 const h=start();h.run("keys.ArrowRight=true;const planningX=p.x;update(600);draw();drawMission()");assert.equal(h.run('defenseState.phase'),'prepare');assert.equal(h.run('humans.length'),0);assert.equal(h.run('p.x===planningX'),true);
 h.run("state='paused'");assert.equal(h.run('beginDefenseInvasion()'),false);h.run("state='play'");assert.equal(h.run('beginDefenseInvasion()'),true);assert.equal(h.run('beginDefenseInvasion()'),false);assert.equal(h.run('humans.length'),0);assert.equal(h.run('defenseState.grace'),10);
 h.run('updateDefenseMission(9.9)');assert.equal(h.run('humans.length'),0);assert.equal(h.run('defenseState.remaining'),180);h.run('updateDefenseMission(.1)');assert.equal(h.run('humans.length'),3);assert.equal(h.run('defenseState.phase'),'defend');
 h.run("state='paused';updateDefenseMission(40)");assert.equal(h.run('defenseState.remaining'),180);h.run("state='play';updateDefenseMission(179.9)");h.run('updateDefenseMission(.1)');assert.equal(h.run('state'),'defenseEnding');h.run('updateDefenseEnding(2)');assert.equal(h.run('state'),'succeeded');
});
test('placement honors phase, inventory, overlap, entrances and generator safety; no enemy auto-boarding friendly turrets',()=>{
 const h=start();assert.equal(h.run("defensePlace('barrel',defenseState.generator.x,defenseState.generator.y)"),false);
 assert.equal(h.run("defensePlace('crate',defenseState.gates[0].x,defenseState.gates[0].y)"),false);
 for(const kind of ['crate','barrel','turret']){h.c.kind=kind;assert.equal(h.run(`(()=>{const fp=indoorWorld.floors[0].footprint;for(let y=fp.y+100;y<fp.y+fp.h-100;y+=90)for(let x=fp.x+90;x<fp.x+fp.w-90;x+=90)if(defensePlace(kind,x,y))return true;return false;})()`),true);}
 assert.equal(h.run('defenseState.stock.crate'),7);assert.equal(h.run('defenseState.stock.barrel'),7);assert.equal(h.run('defenseState.stock.turret'),4);
 h.run("beginDefenseInvasion();updateDefenseMission(10);humans[0].x=cars[0].x;humans[0].y=cars[0].y;cars[0].reboardT=0;updateGunTowers(1)");assert.equal(h.run('!!cars[0].gunner'),false);assert.equal(h.run("defensePlace('crate',p.x,p.y)"),false);
});
test('generator damage is invasion-only and starts a destruction sequence at zero; results never enter regular records',()=>{
 const h=start();h.run('damageDefenseGenerator(100)');assert.equal(h.run('defenseState.hp'),100);h.run('beginDefenseInvasion();updateDefenseMission(10);damageDefenseGenerator(99)');assert.equal(h.run('state'),'play');h.run('damageDefenseGenerator(1)');assert.equal(h.run('state'),'defenseEnding');h.run('updateDefenseEnding(2)');assert.equal(h.run('state'),'failed');assert.equal(h.run('scoreStats.final.cleared'),false);assert.equal(h.run('!!scoreStats.leaderboardQueued'),false);assert.equal(h.run('!!scoreStats.stageResultRecorded'),false);
});
test('active enemy population is capped even when gates keep clearing',()=>{
 const h=start();h.run('beginDefenseInvasion();updateDefenseMission(10)');h.run('for(let i=0;i<50;i++){for(const h of humans){h.x=400+i;h.y=10000+i;}defenseSpawnWave();}');assert.ok(h.run('humans.filter(h=>h.alive).length')<=24);
});

test('raiders traverse the doors and physically shoot the generator in the shared simulation',()=>{
 const h=start();h.run("beginDefenseInvasion();updateDefenseMission(10);debugInvincible=true;p.dig=10000;let defenseClock=1000;performance.now=()=>defenseClock");
 const result=JSON.parse(h.run(`(()=>{const modes=new Set();for(let i=0;i<1200&&state==='play';i++){defenseClock+=100;update(.1);for(const enemy of humans)modes.add(enemy.defenseMode);}return JSON.stringify({state,hp:defenseState.hp,modes:[...modes],enemies:humans.filter(h=>h.alive).length});})()`));
 assert.equal(result.state,'defenseEnding');h.run('updateDefenseEnding(2)');assert.equal(h.run('state'),'failed');assert.equal(result.hp,0);assert.ok(result.modes.includes('制圧'));assert.ok(result.modes.includes('破壊'));assert.ok(result.enemies<=h.run('24*defenseWaveScale()'));
});
test('destruction-style sightings switch to combat and memory expiry resumes conquest',()=>{
 const h=start();h.run("beginDefenseInvasion();updateDefenseMission(10);const raider=humans[0];raider.defenseEntering=false;raider.x=p.x+70;raider.y=p.y;raider.face=Math.PI;const savedDefenseDetection=findDetectedTarget;findDetectedTarget=()=>({key:'p'});updateDefenseRaider(raider,.05)");
 assert.equal(h.run('raider.defenseMode'),'発見');assert.equal(h.run('raider.st'),1);
 h.run('findDetectedTarget=()=>null;raider.lost=.01;updateDefenseRaider(raider,.1);findDetectedTarget=savedDefenseDetection');assert.equal(h.run('raider.st'),0);assert.notEqual(h.run('raider.defenseMode'),'発見');
});
test('friendly automatic turret completes its shared spin-up and consumes ammunition',()=>{
 const h=start();h.run("beginDefenseInvasion();updateDefenseMission(10);const turret={...makeGunTower({x:400,y:10000}),defenseFriendly:true,defenseFacing:0,defenseScanT:0,defenseShotT:0};cars=[turret];humans=[{x:500,y:10000,alive:true,defenseEntering:false}];los=()=>true;for(let i=0;i<8;i++){updateGunTowers(.1);updateDefenseTurrets(.1);}");
 assert.ok(h.run('turret.v')<500);assert.ok(h.run("bullets.some(b=>b.from==='ally')"));assert.equal(h.run('!!turret.gunner'),false);
});
test('leaving the prototype restores the ordinary indoor mission and resets defense state',()=>{
 const h=start();h.run("defenseTest=false;stageMode='indoor';reset(false)");assert.equal(h.run('defenseState'),null);assert.equal(h.run('indoorWorld.floors.length'),2);assert.equal(h.run('!!mission.defense'),false);assert.equal(h.run('currentStageId()'),'indoor');
});

test('generator is centered inside the central room and exactly doubles both original dimensions across layouts',()=>{
 for(const seed of [1,7,17,42,87,123]){const h=start(seed);assert.equal(h.run(`(()=>{const d=defenseState,g=d.generator,r=d.generatorRoom,f=indoorWorld.floors[0].footprint;return g.x+g.w/2===f.x+f.w/2&&g.y+g.h/2===f.y+f.h/2&&g.w===d.originalGeneratorSize.w*2&&g.h===d.originalGeneratorSize.h*2&&g.x>r.x&&g.x+g.w<r.x+r.w&&g.y>r.y&&g.y+g.h<r.y+r.h;})()`),true);}
});
test('plan coordinates round-trip to world locations and exactly twelve placed allies explore without disappearing',()=>{
 const h=start();h.run('drawDefensePlan()');assert.equal(h.run(`(()=>{const t=defenseState.planTransform,p=defensePlanPoint(t.ox+480*t.scale,t.oy+10500*t.scale);return Math.abs(p.x-480)<1e-8&&Math.abs(p.y-10500)<1e-8;})()`),true);
 assert.equal(h.run(`(()=>{const fp=indoorWorld.floors[0].footprint;let n=0;for(let y=fp.y+100;y<fp.y+fp.h-100;y+=70)for(let x=fp.x+90;x<fp.x+fp.w-90;x+=70)if(defensePlace('ally',x,y))n++;return n;})()`),12);assert.equal(h.run('defenseState.stock.ally'),0);
 h.run('const station=allies.map(a=>({x:a.x,y:a.y}));beginDefenseInvasion();updateDefenseMission(10);humans=[];p.x=900;p.y=11600;updateAlly(1)');assert.equal(h.run('allies.length'),12);assert.equal(h.run('allies.some((a,i)=>a.x!==station[i].x||a.y!==station[i].y)'),true);
});

test('plan tap mapping excludes canvas border and page offsets',()=>{
 const h=start(),map=h.c.document.getElementById('defensePlanMap');map.clientWidth=280;map.clientHeight=550;map.clientLeft=1;map.clientTop=1;map.getBoundingClientRect=()=>({left:10,top:20,width:282,height:552});h.run('drawDefensePlan()');
 assert.equal(h.run(`(()=>{const t=defenseState.planTransform,p=defensePlanPoint(11+t.ox+480*t.scale,21+t.oy+10500*t.scale);return Math.abs(p.x-480)<1e-8&&Math.abs(p.y-10500)<1e-8;})()`),true);
});

test('turret is limited to a sixty-three-degree cone and rests three seconds after each five shots',()=>{
 const h=start();h.run("beginDefenseInvasion();updateDefenseMission(10);const t={...makeGunTower({x:400,y:10000}),defenseFriendly:true,defenseFacing:0,defenseScanT:0,defenseShotT:0};cars=[t];humans=[{x:500,y:10000,alive:true}];los=()=>true;let clock=0;const times=[];fire=()=>times.push(clock);for(let i=0;i<900;i++){clock+=.01;updateDefenseTurrets(.01)}");
 const times=JSON.parse(h.run('JSON.stringify(times)'));assert.ok(times.length>=10);for(let i=5;i<times.length;i+=5)assert.ok(times[i]-times[i-1]>=2.99&&times[i]-times[i-1]<3.03);
 assert.equal(h.run('defenseTurretInArc(t,{x:500,y:10100})'),false);assert.equal(h.run('defenseTurretInArc(t,{x:399,y:10000})'),false);assert.equal(h.run('defenseTurretInArc(t,{x:450,y:10100})'),false);
 h.run('humans[0].x=300;const before=t.v;for(let i=0;i<400;i++)updateDefenseTurrets(.01)');assert.equal(h.run('t.v===before'),true);
});
test('selected facing is stored on turrets and allies; idle allies look around it and pixel turret renders',()=>{
 const h=start();h.run('defenseState.facing=Math.PI');for(const kind of ['turret','ally']){h.c.kind=kind;assert.equal(h.run(`(()=>{const fp=indoorWorld.floors[0].footprint;for(let y=fp.y+100;y<fp.y+fp.h-100;y+=80)for(let x=fp.x+90;x<fp.x+fp.w-90;x+=80)if(defensePlace(kind,x,y))return true;return false;})()`),true);}
 assert.equal(h.run('cars[0].defenseFacing'),Math.PI);assert.equal(h.run('allies[0].defenseFacing'),Math.PI);
 h.run('drawDefensePixelTurret(cars[0],100,100,Math.PI);beginDefenseInvasion();const original=allies[0].face;updateAlly(.1)');assert.notEqual(h.run('allies[0].face'),Math.PI);assert.equal(h.run('allies[0].defenseMode'),'探索');
});

test('waves split over five approaches, spawn one shield carrier per five enemies and cap turrets at five',()=>{
 const h=start();assert.equal(h.run('defenseState.stock.turret'),5);h.run('beginDefenseInvasion();updateDefenseMission(10);for(let i=0;i<4;i++){for(const h of humans){h.x=300;h.y=10500;}defenseSpawnWave();}');
 assert.equal(h.run('humans.length'),15);assert.equal(h.run('humans.filter(h=>h.defenseShield).length'),3);assert.equal(h.run('new Set(humans.map(h=>h.defenseRoute)).size'),5);assert.equal(h.run('defenseState.approaches.length'),5);
});
test('frontal MG rounds hit shields while rear MG, sniper and cannon attacks bypass them',()=>{
 const h=start();h.run("beginDefenseInvasion();updateDefenseMission(10);humans=[{...humans[0],x:300,y:10542,defenseShield:true,defenseEntering:false,defenseRouteDone:true,face:0}];p.x=340;p.y=10542;debugInvincible=true;bullets=[{x:315,y:10542,vx:-200,vy:0,life:1,k:'v',from:'p'}];update(.05)");assert.equal(h.run('humans[0].alive'),true);
 assert.equal(h.run("defenseShieldBlocks(humans[0],{k:'c',vx:-100,vy:0})"),false);assert.equal(h.run("defenseShieldBlocks(humans[0],{k:'s',vx:-100,vy:0})"),false);
 h.run("bullets=[{x:285,y:10542,vx:200,vy:0,life:1,k:'v',from:'p'}];update(.05)");assert.equal(h.run('humans[0].alive'),false);
});
test('defense allies approach detected enemies and fire three-shot bursts with two-second rest',()=>{
 const h=start();h.run("beginDefenseInvasion();updateDefenseMission(10);const a={x:300,y:10500,id:99,alive:true,defensePlaced:true,defenseFacing:0,shotCd:0,burstLeft:3};const enemy={x:440,y:10500,alive:true};let moves=0,clock=0;const times=[];los=()=>true;indoorMoveGuardTo=()=>{moves++;return true};fire=()=>times.push(clock);for(let i=0;i<600;i++){clock+=.01;a.shotCd-=.01;updateDefenseAlly(a,enemy,.01)}");
 assert.ok(h.run('moves')>0);assert.equal(h.run('a.defenseMode'),'発見');const times=JSON.parse(h.run('JSON.stringify(times)'));assert.ok(times.length>=6);for(let i=3;i<times.length;i+=3)assert.ok(times[i]-times[i-1]>=1.99&&times[i]-times[i-1]<2.03);
 h.run('enemy.alive=false;updateDefenseAlly(a,null,4)');assert.equal(h.run('a.defenseMode'),'探索');
});

test('defense phases introduce white infantry then commanders',()=>{
 for(const [remaining,white,commander] of [[180,false,false],[120,true,true],[60,true,true]]){
  const h=start();h.c.remaining=remaining;h.run("beginDefenseInvasion();defenseState.phase='defend';defenseState.remaining=remaining;for(let i=0;i<10;i++){for(const h of humans){h.x=350;h.y=10500;}defenseSpawnWave();}");
  assert.equal(h.run('humans.some(h=>h.elite)'),white);assert.equal(h.run('humans.some(h=>h.commander)'),commander);assert.ok(h.run('humans.length<=24*defenseWaveScale()'));
 }
});
test('shield infantry fire singles and expose their front only during shooting',()=>{
 const h=start();h.run("const shield={x:300,y:10500,alive:true,defenseShield:true,face:0};const incoming={k:'v',vx:-100,vy:0};defenseEnemyShot(shield,0,150)");
 assert.equal(h.run('bullets.length'),1);assert.equal(h.run('shield.burstLeft'),0);assert.equal(h.run('shield.cd'),2);assert.equal(h.run('defenseShieldBlocks(shield,incoming)'),false);
 h.run('performance.now=()=>1400');assert.equal(h.run('defenseShieldBlocks(shield,incoming)'),true);h.run('drawDefenseShield(0,0,0,shield)');
});
test('defense commanders fire shared bazooka rockets after aiming and damage the generator',()=>{
 const h=start();h.run("beginDefenseInvasion();defenseState.phase='defend';const officer={x:400,y:10500,commander:'blue'};defenseTryShot(officer,0,480,.49)");assert.equal(h.run('bullets.length'),0);
 h.run('defenseTryShot(officer,0,480,.01)');assert.equal(h.run('bullets[0].commanderRocket'),true);assert.equal(h.run('officer.cd'),4);
 h.run('commanderRocketBlast(defenseState.generator.x,defenseState.generator.y)');assert.equal(h.run('defenseState.hp'),92);
});
test('idle defense allies keep their original home and patrol locally',()=>{
 const h=start();h.run("const a={x:350,y:10500,alive:true,id:999,defensePlaced:true,defenseHome:{x:350,y:10500},shotCd:0};for(let i=0;i<600;i++)updateDefenseAlly(a,null,.05)");
 assert.equal(h.run('a.defenseHome.x'),350);assert.ok(h.run('D(a,a.defenseHome)')<=160);
 assert.equal(h.run('!a.defensePatrolGoal||D(a.defensePatrolGoal,a.defenseHome)<=140'),true);
});

test('shield frequency changes exactly at sixty seconds and remains one in three in the final minute',()=>{
 for(const [remaining,expected] of [[180,4],[120.01,4],[120,8],[60,8]]){
  const h=start();h.c.remaining=remaining;h.run("beginDefenseInvasion();defenseState.phase='defend';defenseState.remaining=remaining;for(let i=0;i<8;i++){for(const h of humans){h.x=350;h.y=10500;}defenseSpawnWave();}");
  assert.equal(h.run('humans.length'),24);assert.equal(h.run('humans.filter(h=>h.defenseShield).length'),expected);
 }
});
test('planning sync keeps icon markup intact and exposes zoom and deletion states',()=>{
 const h=start(),zoom=h.c.document.getElementById('defenseZoomToggle'),del=h.c.document.getElementById('defenseDelete');const attrs={};zoom.setAttribute=(k,v)=>attrs['zoom:'+k]=v;del.setAttribute=(k,v)=>attrs['delete:'+k]=v;zoom.textContent='icon';del.textContent='icon';
 h.run('defensePlanZoom(2);defenseState.deleteMode=true;syncDefensePlacement()');
 assert.equal(attrs['zoom:aria-expanded'],'true');assert.equal(attrs['zoom:aria-label'],'平面図を縮小');assert.equal(attrs['delete:aria-pressed'],'true');assert.equal(attrs['delete:aria-label'],'削除 ON');assert.equal(zoom.textContent,'icon');assert.equal(del.textContent,'icon');
 h.run('defensePlanZoom(1)');assert.equal(attrs['zoom:aria-expanded'],'false');assert.equal(attrs['zoom:aria-label'],'平面図を拡大');
});

test('wave intensity rises after each minute and population stays bounded by the phase cap',()=>{
 for(const [remaining,scale,interval,cap] of [[180,1,6,24],[120,1.5,4,36],[60,2,3,48]]){
  const h=start();h.c.remaining=remaining;h.run("beginDefenseInvasion();defenseState.phase='defend';defenseState.remaining=remaining;defenseState.spawnT=0;updateDefenseMission(.01)");
  assert.equal(h.run('defenseWaveScale()'),scale);assert.equal(h.run('defenseState.spawnT'),interval);
  h.run('for(let i=0;i<30;i++){for(const h of humans){h.x=350;h.y=10500;}defenseSpawnWave();}');assert.equal(h.run('humans.length'),cap);
 }
});
test('two generator hits trigger the shared alarm and five quiet seconds reset it; pause freezes it',()=>{
 const h=start();h.run('beginDefenseInvasion();updateDefenseMission(10);humans=[];damageDefenseGenerator(1)');assert.equal(h.run('indoorWorld.alarm.active'),false);
 h.run('updateDefenseMission(1);damageDefenseGenerator(1)');assert.equal(h.run('indoorWorld.alarm.active'),true);
 h.run("state='paused';updateDefenseMission(10)");assert.equal(h.run('defenseState.generatorQuietT'),5);
 h.run("state='play';updateDefenseMission(4.9);damageDefenseGenerator(1);updateDefenseMission(4.9)");assert.equal(h.run('indoorWorld.alarm.active'),true);
 h.run('updateDefenseMission(.1)');assert.equal(h.run('indoorWorld.alarm.active'),false);
 h.run('damageDefenseGenerator(1)');assert.equal(h.run('indoorWorld.alarm.active'),false);h.run('damageDefenseGenerator(1);drawDefenseMission()');assert.equal(h.run('indoorWorld.alarm.active'),true);
 h.run('defenseFinish(true)');assert.equal(h.run('indoorWorld.alarm.active'),false);
});
test('idle defenders alternate motion and rest but react immediately when an enemy appears',()=>{
 const h=start();h.run("const guard={x:350,y:10500,alive:true,id:55,defensePlaced:true,defenseHome:{x:350,y:10500},shotCd:0};let moves=0;indoorMoveGuardTo=()=>{moves++;return true;};updateDefenseAlly(guard,null,.1);const afterWalk=moves;guard.defenseIdleT=.01;updateDefenseAlly(guard,null,.02);const beforeRest=moves;updateDefenseAlly(guard,null,.5)");
 assert.equal(h.run('guard.defenseIdleMoving'),false);assert.equal(h.run('moves===beforeRest'),true);
 h.run("los=()=>true;updateDefenseAlly(guard,{x:550,y:10500,alive:true},.1)");assert.equal(h.run('guard.defenseMode'),'発見');assert.ok(h.run('moves')===h.run('beforeRest'));
});

test('defense hides alarm eyes while retaining the warning; other indoor overlays keep eyes by default',()=>{
 const h=start();h.run("beginDefenseInvasion();updateDefenseMission(10);damageDefenseGenerator(1);damageDefenseGenerator(1);let eyeCalls=0,warningCalls=0;drawInfiltrationAlarmEyes=()=>{eyeCalls++;};const oldText=gm.fillText;gm.fillText=(text,...args)=>{if(text==='館内アラート')warningCalls++;oldText(text,...args);};drawDefenseMission()");
 assert.equal(h.run('eyeCalls'),0);assert.equal(h.run('warningCalls'),1);assert.equal(h.run('indoorWorld.alarm.active'),true);
 h.run('defenseTest=false;drawInfiltrationAlarmOverlay()');assert.equal(h.run('eyeCalls'),1);assert.equal(h.run('warningCalls'),2);
});

test('defense footprint and central room use requested dimensions across varied connected layouts',()=>{
 const layouts=new Set(),hallLayouts=new Set();
 for(let seed=1;seed<=24;seed++){
  const h=start(seed);
  const result=JSON.parse(h.run(`(()=>{const f=indoorWorld.floors[0],fp=f.footprint,r=defenseState.generatorRoom,g=f.navigation.grid;
   const start=indoorGridPoint(g,indoorGridSafePoint(g,p)),seen=new Set([start]),queue=[start];
   for(let at=0;at<queue.length;at++){const id=queue[at],x=id%g.cols,y=Math.floor(id/g.cols);for(const next of [x>0?id-1:-1,x+1<g.cols?id+1:-1,y>0?id-g.cols:-1,y+1<g.rows?id+g.cols:-1])if(next>=0&&!g.solid[next]&&!seen.has(next)){seen.add(next);queue.push(next);}}
   const reachable=q=>seen.has(indoorGridPoint(g,indoorGridSafePoint(g,q)));
   return JSON.stringify({w:fp.w,h:fp.h,rw:r.w,rh:r.h,rooms:f.rooms.length,layout:f.rooms.map(r=>r.tiles.map(t=>[t.x,t.y,t.w,t.h])),halls:f.corridors.map(t=>[t.x,t.y]),gates:defenseState.gates.every(q=>reachable({x:q.x,y:q.y-q.side*64})),roomAccess:f.rooms.every(r=>r.tiles.some(t=>reachable({x:t.x+t.w/2,y:t.y+t.h/2}))),cellCenters:f.navigation.centers.every((q,i)=>indoorGuardCell(f.navigation,q)===i)});})()`));
  assert.ok(Math.abs(result.w-990)<1e-6);assert.ok(Math.abs(result.h-1984.5)<1e-6);assert.ok(Math.abs(result.rw-513)<1e-6);assert.ok(Math.abs(result.rh-897.75)<1e-6);
  assert.equal(result.gates,true,'entrance connectivity seed '+seed);assert.equal(result.roomAccess,true,'room connectivity seed '+seed);assert.equal(result.cellCenters,true);
  layouts.add(JSON.stringify(result.layout));hallLayouts.add(JSON.stringify(result.halls));
 }
 assert.ok(layouts.size>=12);assert.ok(hallLayouts.size>=3);
});

test('entrance lottery permits all three on either side as well as mixed sides',()=>{
 const northCounts=new Set();
 for(let seed=1;seed<=48;seed++){
  const h=start(seed);const gates=JSON.parse(h.run('JSON.stringify(defenseState.gates)'));assert.equal(gates.length,3);
  northCounts.add(gates.filter(q=>q.side===-1).length);
  assert.equal(h.run('defenseState.gates.every(q=>!hitsC(q.x,q.y,8)&&!hitsC(q.x,q.y-q.side*35,8))'),true);
 }
 assert.deepEqual([...northCounts].sort(),[0,1,2,3]);
});

test('defense allies detect only the forward half-plane, select a forward enemy and display an exclamation',()=>{
 const h=start();h.run("const defender={x:350,y:10500,id:777,alive:true,defensePlaced:true,face:0,shotCd:0};const front={x:500,y:10500,alive:true},back={x:300,y:10500,alive:true};los=()=>true;updateDefenseAlly(defender,back,.01)");
 assert.equal(h.run('!!defender.defenseEnemy'),false);h.run('allies=[defender];humans=[back,front];allyTargetRefreshAt=0;updateAlly(.01)');assert.equal(h.run('defender.defenseEnemy===front'),true);
 h.run("let marks=[];g.fillText=text=>marks.push(text);drawDefenseAllyHealth(defender)");assert.equal(h.run('labels.some(l=>l.t==="!"&&l.c==="#8ddfff")'),true);
 h.run('defenseTest=false;marks=[];drawDefenseAllyHealth(defender)');assert.equal(h.run('marks.length'),0);
});
test('held facing previews track cones without committing actor rotation',()=>{
 const h=start();h.run("const unit={defenseFacing:0};defenseState.planGesture={held:true,hit:{item:unit},angle:Math.PI/2}");assert.equal(h.run('defensePlanFacing(unit,0)'),Math.PI/2);assert.equal(h.run('unit.defenseFacing'),0);
 h.run('defenseState.planGesture=null');assert.equal(h.run('defensePlanFacing(unit,0)'),0);
});
test('commander quotas approach 8 and 15 percent without replacing shield soldiers',()=>{
 const h=start();
 for(const [elapsed,expected] of [[0,0],[60,24],[120,45]]){h.c.elapsed=elapsed;const count=h.run('(()=>{let n=0;for(let i=1;i<=300;i++){const shield=i%(elapsed>=60?3:5)===0;const commander=defenseCommanderSpawn(elapsed,shield);if(commander&&shield)throw Error("overlap");if(commander)n++;}return n;})()');assert.ok(Math.abs(count-expected)<=1);}
});
test('white defense raiders move 20 percent faster when entering, advancing and pursuing',()=>{
 const h=start();h.run("beginDefenseInvasion();defenseState.phase='defend';const raider={x:350,y:10500,alive:true,elite:true,defenseRaider:true,defenseEntering:true,defenseGate:{x:350,y:10500,side:-1},cd:0};let delta=0;mv=(h,x,y)=>delta=Math.hypot(x,y);updateDefenseRaider(raider,.1)");assert.ok(Math.abs(h.run('delta')-8.64)<1e-6);
 h.run("raider.defenseEntering=false;findDetectedTarget=()=>null;enemyModePaused=()=>false;let moveSpeed=0;indoorMoveGuardTo=(h,q,dt,speed)=>{moveSpeed=speed;};updateDefenseRaider(raider,.01)");assert.ok(Math.abs(h.run('moveSpeed')-86.4)<1e-6);
 h.run("p.x=550;p.y=10500;raider.st=1;raider.target='p';raider.foundPause=0;findDetectedTarget=()=>({key:'p'});updateDefenseRaider(raider,.01)");assert.ok(Math.abs(h.run('moveSpeed')-114)<1e-6);
});

test('new defense sightings stop movement and shooting for one second without repeatedly delaying combat',()=>{
 const h=start();h.run("const guard={x:300,y:10500,id:71,alive:true,defensePlaced:true,face:0,shotCd:0,burstLeft:3};const enemy={x:440,y:10500,alive:true};los=()=>true;let moves=0,shots=0;indoorMoveGuardTo=()=>{moves++};fire=()=>{shots++};updateDefenseAlly(guard,enemy,.99)");
 assert.equal(h.run('moves'),0);assert.equal(h.run('shots'),0);assert.equal(h.run('guard.defenseMode'),'発見');
 h.run('updateDefenseAlly(guard,enemy,.01)');assert.ok(h.run('moves')>0);assert.equal(h.run('shots'),1);
 h.run('const afterFirst=moves;updateDefenseAlly(guard,enemy,.01)');assert.ok(h.run('moves')>h.run('afterFirst'));assert.equal(h.run('guard.defenseFoundPause'),0);
 h.run('guard.defenseMemory=0;updateDefenseAlly(guard,null,.01);const beforeAgain=moves;updateDefenseAlly(guard,enemy,.1)');assert.equal(h.run('moves===beforeAgain'),true);
});
test('defense commander stops to charge for the shared half second and displays progress',()=>{
 const h=start();h.run("const officer={x:300,y:10500,id:72,alive:true,defensePlaced:true,frontCommander:true,face:0,shotCd:0};const enemy={x:500,y:10500,alive:true};los=()=>true;frontlineCommanderRadio=()=>{};let moves=0;indoorMoveGuardTo=()=>{moves++};updateDefenseAlly(officer,enemy,1);updateDefenseAlly(officer,enemy,.25)");
 assert.equal(h.run('moves'),0);assert.equal(h.run('bullets.length'),0);assert.ok(Math.abs(h.run('officer.frontAimT')-.25)<1e-6);
 h.run('let gaugeWidths=[];g.fillRect=(x,y,w,h)=>{if(h===5)gaugeWidths.push(w);};drawDefenseAllyHealth(officer)');assert.equal(h.run('gaugeWidths.includes(22)'),true);
 h.run('updateDefenseAlly(officer,enemy,.24)');assert.equal(h.run('bullets.length'),0);h.run('updateDefenseAlly(officer,enemy,.01)');assert.equal(h.run('bullets[0].commanderRocket'),true);assert.equal(h.run('officer.shotCd'),4);
 h.run('officer.frontAimT=.2;officer.defenseMemory=0;updateDefenseAlly(officer,null,.01)');assert.equal(h.run('officer.frontAimT'),0);
});

test('generator outcomes freeze combat for two seconds, render the effect and finalize exactly once',()=>{
 for(const success of [false,true]){
  const h=start();h.c.success=success;h.run("beginDefenseInvasion();updateDefenseMission(10);let finalCalls=0;const originalFinalize=finalizeScore;finalizeScore=(...args)=>{finalCalls++;return originalFinalize(...args);};if(success){defenseState.remaining=.01;updateDefenseMission(.01);}else damageDefenseGenerator(100);");
  assert.equal(h.run('state'),'defenseEnding');assert.equal(h.run('defenseState.phase'),'ending');assert.equal(h.run('finalCalls'),0);assert.equal(h.run('scoreStats.finalized'),false);
  h.run("const oldX=p.x,oldEnemyX=humans[0].x,oldCount=humans.length;keys.ArrowRight=true;bombReq=true;skillReq=true;update(.5);draw();drawMission();damageDefenseGenerator(10)");
  assert.equal(h.run('p.x===oldX&&humans[0].x===oldEnemyX&&humans.length===oldCount'),true);assert.equal(h.run('state'),'defenseEnding');assert.equal(h.run('defenseState.hp'),success?100:0);
  h.run("state='paused';updateDefenseEnding(10)");assert.equal(h.run('defenseState.endingTime'),.5);
  h.run("state='defenseEnding';updateDefenseEnding(1.49);draw();drawMission()");assert.equal(h.run('state'),'defenseEnding');
  h.run('updateDefenseEnding(.01)');assert.equal(h.run('state'),success?'succeeded':'failed');assert.equal(h.run('finalCalls'),1);assert.equal(h.run('scoreStats.final.cleared'),success);
  h.run('updateDefenseEnding(10);defenseFinish(success)');assert.equal(h.run('finalCalls'),1);
 }
});

test('defense soldiers spot crates and barrels only with a clear line of sight and within their vision',()=>{
 for(const kind of ['crate','barrel']){
  const h=start();h.c.kind=kind;h.run("beginDefenseInvasion();defenseState.phase='defend';covers=[];objects=[{x:400,y:9980,w:40,h:40,kind,indoorExplosive:true,mgHits:0}];rebuildSpatialGrid();const raider={x:200,y:10000,alive:true,face:0,cd:0};");
  assert.equal(h.run('updateDefenseObstacleTarget(raider,.01)'),true);assert.equal(h.run('raider.defenseObjectTarget===objects[0]'),true);
  h.run('raider.defenseObjectPause=0;updateDefenseObstacleTarget(raider,.01)');assert.equal(h.run('bullets.length'),1);
  h.run('raider.face=Math.PI;raider.defenseObjectScanT=0');assert.equal(h.run('updateDefenseObstacleTarget(raider,.01)'),false);
  h.run('raider.face=0;covers=[{x:300,y:9950,w:20,h:100,kd:1,hp:999999}];rebuildSpatialGrid();raider.defenseObjectScanT=0');assert.equal(h.run('updateDefenseObstacleTarget(raider,.01)'),false);
  h.run('covers=[];objects[0].x=900;rebuildSpatialGrid();raider.defenseObjectScanT=0');assert.equal(h.run('updateDefenseObstacleTarget(raider,.01)'),false);
  h.run('defenseTest=false');assert.equal(h.run('updateDefenseObstacleTarget(raider,.01)'),false);
 }
});
test('defense enemy bullets physically damage and destroy both obstacle types using existing object damage',()=>{
 for(const kind of ['crate','barrel']){
  const h=start();h.c.kind=kind;h.run("beginDefenseInvasion();defenseState.phase='defend';covers=[];objects=[{x:400,y:9980,w:40,h:40,kind,indoorExplosive:true,mgHits:0}];const obstacle=objects[0];rebuildSpatialGrid();const raider={x:200,y:10000,alive:true,face:0,cd:0,defenseRaider:true,defenseEntering:false,defenseRouteDone:false,defenseRoute:0,defenseMove:{},chatCooldown:999};humans=[raider];findDetectedTarget=()=>null;p.x=200;p.y=10300;p.dig=9999;debugInvincible=true;for(let i=0;i<240&&objects.includes(obstacle);i++)update(.05)");
  assert.ok(h.run('obstacle.mgHits')>=2);assert.equal(h.run('objects.includes(obstacle)'),false);
  h.run('updateDefenseObstacleTarget(raider,.25)');assert.equal(h.run('raider.defenseObjectTarget'),null);
 }
});
test('defense success invokes the unchanged beginner capture sparkle renderer on the generator',()=>{
 const h=start();h.run('let sparkleCalls=0;drawFrontlineVictorySparkles=(clock,objects)=>{sparkleCalls++;if(objects[0].width!==defenseState.generator.w||objects[0].height!==defenseState.generator.h)throw Error("wrong target");};beginDefenseEnding(true);updateDefenseEnding(.5);drawDefenseEnding()');assert.equal(h.run('sparkleCalls'),1);assert.equal(h.run('defenseState.sparkleClock.elapsed'),1);
});

test('defense failure reuses goal destruction particles and advances their lifetime',()=>{
 const h=start();h.run("let goalCalls=0;const goalFx=goalDestructionFx;goalDestructionFx=q=>{if(q!==defenseState.generator)throw Error('wrong target');goalCalls++;goalFx(q);};beginDefenseEnding(false);updateDefenseEnding(.05)");
 assert.equal(h.run('goalCalls'),1);assert.ok(h.run('fx.length')>0);assert.ok(h.run('fx.every(f=>f.l<.45)'));
 h.run('updateDefenseEnding(.11)');assert.equal(h.run('goalCalls'),2);h.run('draw();drawDefenseEnding()');
});
test('autonomous defense turrets cannot be boarded while ordinary towers remain available',()=>{
 const h=start();h.run("const turret=makeGunTower({x:200,y:200});turret.defenseFriendly=true");assert.equal(h.run('gunTowerAvailable(turret)'),false);h.run('turret.defenseFriendly=false');assert.equal(h.run('gunTowerAvailable(turret)'),true);
});
test('alarm warning sound is muted only in defense',()=>{
 const h=start();h.run("let ticks=0;sfx=n=>{if(n==='indoorTick')ticks++;};indoorWorld.alarm.active=false;indoorRefreshAlarm('test')");assert.equal(h.run('ticks'),0);
 h.run("defenseTest=false;indoorWorld.alarm.active=false;indoorWorld.alarm.witnesses=new Set();indoorWorld.alarm.noiseCount=0;indoorWorld.alarm.bodyCount=0;indoorRefreshAlarm('test')");assert.equal(h.run('ticks'),1);
});

test('defense turret keeps the base, narrows its upper layer and caches enlarged lens patches',()=>{
 const h=start();h.run("const art=loadDefenseTurretArt();let layers=[],rotations=[];g.drawImage=(im,...args)=>layers.push({im,args});g.rotate=a=>rotations.push(a);const tower={...makeGunTower({x:200,y:200}),defenseFriendly:true,v:40};drawDefensePixelTurret(tower,100,100,Math.PI);const sensor=art.sensor");
 assert.equal(h.run('loadDefenseTurretArt()===art'),true);
 assert.equal(h.run('layers[0].im===art.base&&layers[1].im===sensor.body&&layers[2].im===sensor.patches.cyan'),true);
 assert.equal(h.run('layers[0].args[3]'),144);assert.equal(h.run('layers[1].args[3]'),144*.8);
 assert.equal(h.run('layers[2].args[2]'),144*.1*1.2);assert.equal(h.run('layers[2].args[3]'),144*.8*.1*1.2);
 assert.equal(h.run('rotations[0]'),Math.PI);
 h.run('drawDefensePixelTurret(tower,100,100,0)');assert.equal(h.run('art.sensor===sensor'),true);
 assert.equal(h.run('tower.v'),40);assert.equal(h.run('gunTowerAvailable(tower)'),false);
});
test('defense lens is cyan during preparation, red with ammunition and unlit when empty',()=>{
 const h=start();h.run("const tower={v:40};let colors=[];g.createRadialGradient=()=>({addColorStop:(p,c)=>colors.push(c)});drawDefensePixelTurret(tower,100,100,0)");
 assert.equal(h.run('defenseTurretLight(tower)'), 'cyan');assert.equal(h.run("colors.includes('rgba(100,225,255,.95)')"),true);
 h.run('beginDefenseInvasion();colors=[];drawDefensePixelTurret(tower,100,100,0)');assert.equal(h.run('defenseTurretLight(tower)'), 'red');assert.equal(h.run("colors.includes('rgba(255,90,75,.95)')"),true);
 h.run('tower.v=0;colors=[];drawDefensePixelTurret(tower,100,100,0)');assert.equal(h.run('defenseTurretLight(tower)'), 'off');assert.equal(h.run('colors.length'),0);
});

test('defense visual rotation crosses angle wrap smoothly and converges independently of frame rate',()=>{
 const h=start();h.run('const a={aim:-Math.PI+.1,defenseFacing:Math.PI-.1};smoothDefenseTurret(a,.01)');assert.ok(h.run('a.defenseRenderAim>Math.PI-.1&&a.defenseRenderAim<Math.PI+.1'));
 h.run('const fast={aim:1,defenseFacing:0},slow={aim:1,defenseFacing:0};for(let i=0;i<60;i++)smoothDefenseTurret(fast,1/60);for(let i=0;i<30;i++)smoothDefenseTurret(slow,1/30)');assert.ok(h.run('Math.abs(fast.defenseRenderAim-slow.defenseRenderAim)<1e-9'));assert.equal(h.run('fast.aim'),1);assert.ok(h.run('Math.abs(fast.defenseRenderAim-1)<.001'));
});

test('defense shots originate at enlarged rendered muzzle and blocked barrels cannot shoot through walls',()=>{
 const h=start();h.run("const tower={...makeGunTower({x:300,y:10500}),defenseFriendly:true,defenseFacing:0,aim:0,defenseRenderAim:0,defenseScanT:1,defenseRestT:0,defenseShotT:0,defenseBurstLeft:5,v:40};const enemy={x:550,y:10500,alive:true};tower.defenseTarget=enemy;cars=[tower];los=()=>true;updateGunTowerSpin=()=>true;updateDefenseTurrets(.01)");
 assert.equal(h.run('bullets.length'),1);assert.ok(Math.abs(h.run('bullets[0].x')-(300+144*.55))<1e-6);assert.equal(h.run('bullets[0].y'),10500);assert.equal(h.run('tower.v'),39);
 h.run('tower.defenseShotT=0;tower.defenseRestT=0;los=(a,b)=>b===enemy;updateDefenseTurrets(.01)');assert.equal(h.run('bullets.length'),1);assert.equal(h.run('tower.v'),39);
});

test('defense preserves building and width while halving north and south outdoor depth',()=>{
 const h=createGameEngine(root);h.run("let footprintBefore;const setupOriginal=setupDefenseWorld;setupDefenseWorld=()=>{footprintBefore=JSON.stringify(indoorWorld.floors[0].footprint);setupOriginal();};defenseTest=true;stageMode='indoor';reset(false)");
 assert.equal(h.run('WW'),1008);assert.equal(h.run('JSON.stringify(indoorWorld.floors[0].footprint)===footprintBefore'),true);
 assert.ok(h.run('(()=>{const f=indoorWorld.floors[0].footprint,b=infiltrationFloorBounds(),depth=(INDOOR_FORECOURT_DEPTH+(f.h+2*INDOOR_FORECOURT_DEPTH)*.025)*.5;return Math.abs(f.y-b.top-depth)<1e-9&&Math.abs(b.bottom-f.y-f.h-depth)<1e-9;})()'));
 h.run("let terrainName;terrainSurfacePattern=z=>{terrainName=z.n;return null;};drawInfiltrationFloors(0,infiltrationFloorBounds().top)");assert.equal(h.run('terrainName'),'森林');
 h.run("defenseTest=false;stageMode='base';reset(false)");assert.equal(h.run('WW'),960);
});
test('raiders walk from outer stage edges to entrances and enter without crossing walls',()=>{
 for(const seed of [7,17,42,87,120,250]){
  const h=start(seed);h.run("beginDefenseInvasion();defenseState.phase='defend';defenseSpawnWave();const arrivals=[...humans]");
  assert.equal(h.run('arrivals.length'),3);
  assert.equal(h.run('arrivals.every(h=>Math.abs(h.y-(h.defenseGate.side<0?defenseState.outdoorBounds.top+12:defenseState.outdoorBounds.bottom-12))<1e-8)'),true);
  assert.equal(h.run('arrivals.every(h=>Math.abs(h.y-h.defenseGate.y)>100)'),true);
  h.run('for(let i=0;i<600;i++)for(const h of arrivals)if(h.defenseEntering)updateDefenseRaider(h,.05)');
  assert.equal(h.run('arrivals.every(h=>!h.defenseEntering)'),true,'seed '+seed);
 }
});

test('player can walk through a defense entrance outside and back, bounded by the stage',()=>{
 const h=start();h.run("const gate=defenseState.gates[0];p.x=gate.x;p.y=gate.y-gate.side*35;for(let i=0;i<60;i++){mv(p,0,gate.side*2,8);updateDefenseMission(0)}");
 assert.ok(h.run('gate.side*(p.y-gate.y)>40'));
 h.run('for(let i=0;i<60;i++){mv(p,0,-gate.side*2,8);updateDefenseMission(0)}');assert.ok(h.run('gate.side*(p.y-gate.y)<-25'));
 h.run('p.x=-100;p.y=defenseState.outdoorBounds.top-100;updateDefenseMission(0)');assert.equal(h.run('p.x'),10);assert.equal(h.run('p.y'),h.run('defenseState.outdoorBounds.top+10'));
});
test('outdoor entering raider detects and fires at player, then resumes entry after losing target',()=>{
 const h=start();h.run("beginDefenseInvasion();defenseState.phase='defend';defenseSpawnWave();const raider=humans[0];raider.face=0;p.x=raider.x+80;p.y=raider.y;const originalFind=findDetectedTarget;updateDefenseRaider(raider,.01)");
 assert.equal(h.run('raider.defenseEntering'),true);assert.equal(h.run('raider.defenseMode'),'発見');assert.equal(h.run('raider.target'),'p');
 h.run('raider.foundPause=0;raider.sharePause=0;raider.cd=0;updateDefenseRaider(raider,.1)');assert.ok(h.run('bullets.some(b=>b.from===\'e\')'));
 h.run('findDetectedTarget=()=>null;raider.lost=0;updateDefenseRaider(raider,.1)');assert.equal(h.run('raider.defenseMode'),'制圧');assert.equal(h.run('!!raider.defenseApproach'),true);
});

test('outdoor pursuit recovers from wall positions and reaches a doorway instead of camping behind a nearby target',()=>{
 for(const seed of [7,17,42,87]){
 const h=start(seed);h.run("beginDefenseInvasion();defenseState.phase='defend';const gate=defenseState.gates[0],f=indoorWorld.floors[0].footprint;const raider={x:Math.max(f.x+40,Math.min(f.x+f.w-40,gate.x+150)),y:gate.y+gate.side*18,alive:true,defenseRaider:true,defenseEntering:true,defenseGate:gate,defenseMove:{},face:-gate.side*Math.PI/2,cd:100};humans=[raider];const goal={x:gate.x,y:gate.y-gate.side*64};for(let i=0;i<500&&gate.side*(raider.y-gate.y)>-30;i++)defenseMoveRaiderTo(raider,goal,.05,95)");
 assert.ok(h.run('gate.side*(raider.y-gate.y)<-30'),'seed '+seed);
 }
 const h=start();h.run("beginDefenseInvasion();defenseState.phase='defend';const gate=defenseState.gates[0];p.x=gate.x;p.y=gate.y-gate.side*30;const raider={x:gate.x+120,y:gate.y+gate.side*18,alive:true,defenseRaider:true,defenseEntering:true,defenseGate:gate,defenseMove:{},face:0,st:1,target:'p',lost:5,cd:100};findDetectedTarget=()=>null;cachedLos=()=>false;let moved=0;defenseMoveRaiderTo=()=>moved++;updateDefenseRaider(raider,.05)");assert.equal(h.run('moved'),1);
});

test('outdoor pursuit reuses existing visibility cache and still refreshes it as time passes',()=>{
 const h=start();h.run("beginDefenseInvasion();defenseState.phase='defend';const gate=defenseState.gates[0];p.x=gate.x+150;p.y=gate.y+gate.side*250;const raider={x:gate.x,y:gate.y+gate.side*250,alive:true,defenseRaider:true,defenseEntering:true,defenseGate:gate,defenseMove:{},st:1,target:'p',lost:100,cd:100};humans=[raider];findDetectedTarget=()=>({key:'p',obj:p});let clock=1000,checks=0;performance.now=()=>clock;const oldLos=los;los=(...args)=>{checks++;return oldLos(...args)};for(let i=0;i<10;i++){clock+=16;updateDefenseRaider(raider,1/60)}");
 assert.ok(h.run('checks>1&&checks<=3'));assert.ok(h.run('raider.x>gate.x'));assert.equal(h.run('raider.defenseMode'),'発見');
});

test('upper turret collision follows rotation, blocks bodies and barrels but leaves base legs clear',()=>{
 const h=start();h.run("const tower={...makeGunTower({x:450,y:10500}),defenseFriendly:true,aim:0,body:0};cars=[tower]");
 assert.equal(h.run('defenseTurretBlocks(450,10500,8)'),true);
 assert.equal(h.run('defenseTurretBlocks(520,10500,8)'),true);
 assert.equal(h.run('defenseTurretBlocks(490,10540,8)'),false);
 h.run('tower.aim=Math.PI/2');assert.equal(h.run('defenseTurretBlocks(450,10570,8)'),true);assert.equal(h.run('defenseTurretBlocks(520,10500,8)'),false);
 h.run("tower.aim=0;tower.defenseRenderAim=Math.PI/2;beginDefenseInvasion()");assert.equal(h.run('defenseTurretBlocks(450,10570,8)'),true);
 h.run('tower.destroyed=true');assert.equal(h.run('defenseTurretBlocks(450,10500,8)'),false);
 h.run('tower.destroyed=false;defenseTest=false');assert.equal(h.run('defenseTurretBlocks(450,10500,8)'),false);
});
test('movement cannot pass through the upper turret and overlapping actors can move out',()=>{
 const h=start();h.run("const tower={...makeGunTower({x:450,y:10500}),defenseFriendly:true,aim:0,body:0};cars=[tower];covers=[];objects=[];rebuildSpatialGrid();p.x=450;p.y=10540;const oldY=p.y;mv(p,0,-20,8)");assert.equal(h.run('p.y===oldY'),true);
 h.run('p.x=450;p.y=10500');assert.equal(h.run('tankBlocked(p,450,10501,8)'),false);assert.equal(h.run('defenseTurretBlocks(450,10501,8)'),true);
 h.run('tower.destroyed=true;mv(p,0,40,8)');assert.equal(h.run('p.y'),10540);
});

test('defense detours route around the rotating turret upper layer',()=>{
 const h=start();h.run("cars=[{...makeGunTower({x:100,y:100}),defenseFriendly:true,aim:0}];const count=400;const grid={x:0,y:0,step:10,cols:20,rows:20,solid:new Uint8Array(count),seen:new Uint16Array(count),parents:new Int32Array(count),queue:new Int32Array(count),epoch:0};const path=indoorGridDetour({grid},{x:15,y:105},{x:195,y:105},850)");
 assert.ok(h.run('path&&path.length>0'));
 assert.equal(h.run('path.every(q=>!defenseTurretBlocks(q.x,q.y,10))'),true);
 assert.ok(h.run('path.some(q=>Math.abs(q.y-105)>25)'));
});

test('automatic defense turret engages an outside enemy still approaching an entrance',()=>{
 const h=start();h.run("beginDefenseInvasion();defenseState.phase='defend';const turret={...makeGunTower({x:400,y:10000}),defenseFriendly:true,defenseFacing:0,defenseScanT:0,defenseShotT:0};cars=[turret];humans=[{x:600,y:10000,alive:true,defenseEntering:true}];los=()=>true;for(let i=0;i<12;i++){updateGunTowers(.1);updateDefenseTurrets(.1)}");
 assert.ok(h.run('turret.v<500'));assert.ok(h.run("bullets.some(b=>b.from==='ally')"));
});

test('defense turret can fire through an actual entrance at outdoor raiders across layouts',()=>{
 for(const seed of [7,17,42,87]){
 const h=start(seed);h.run("beginDefenseInvasion();defenseState.phase='defend';const gate=defenseState.gates[0],angle=gate.side*Math.PI/2;const turret={...makeGunTower({x:gate.x,y:gate.y-gate.side*110}),defenseFriendly:true,defenseFacing:angle,aim:angle,defenseScanT:0,defenseShotT:0};cars=[turret];humans=[{x:gate.x,y:gate.y+gate.side*110,alive:true,defenseEntering:true}];for(let i=0;i<12;i++){updateGunTowers(.1);updateDefenseTurrets(.1)}");
 assert.ok(h.run('turret.v<500'),'seed '+seed);
 }
});

test('defense ordinary allies detect beyond firing range but shoot only within 160px with 160px travel',()=>{
 const h=start();h.run("const guard={x:300,y:10500,id:801,alive:true,defensePlaced:true,face:0,shotCd:0,burstLeft:3};const enemy={x:461,y:10500,alive:true};los=()=>true;indoorMoveGuardTo=()=>{};let ranges=[];fire=(...args)=>ranges.push(args[6]);updateDefenseAlly(guard,enemy,1.1)");
 assert.equal(h.run('guard.defenseMode'),'発見');assert.equal(h.run('ranges.length'),0);
 h.run('enemy.x=460;updateDefenseAlly(guard,enemy,.01)');assert.equal(h.run('ranges.length'),1);assert.equal(h.run('ranges[0]'),160);
});

test('defense door panels and colliders meet both wall ends in each layout',()=>{
 for(const seed of [7,17,42,87,120,250]){
  const h=start(seed);const gaps=h.run(`JSON.stringify(indoorWorld.floors[0].doors.map(d=>{
   const axis=d.vertical?'y':'x',size=d.vertical?'h':'w',cross=d.vertical?'x':'y',cs=d.vertical?'w':'h',center=d[axis];
   const walls=covers.filter(w=>w.indoorWall&&w[cross]<=d[cross]&&w[cross]+w[cs]>=d[cross]);
   const lo=Math.max(...walls.filter(w=>w[axis]+w[size]<=center).map(w=>w[axis]+w[size]));
   const hi=Math.min(...walls.filter(w=>w[axis]>=center).map(w=>w[axis]));
   const rect=indoorDoorCollisionRect(d);
   return{v:d.vertical,finite:Number.isFinite(d.halfSpan),left:center-d.halfSpan-lo,right:hi-center-d.halfSpan,collider:rect[size]-d.halfSpan*2};
  }))`);
  for(const gap of JSON.parse(gaps)){assert.equal(gap.finite,true,JSON.stringify({seed,gap}));assert.ok(Math.abs(gap.left)<1e-7,JSON.stringify({seed,gap}));assert.ok(Math.abs(gap.right)<1e-7);assert.ok(Math.abs(gap.collider)<1e-7);}
 }
});

test('defense exterior walls use one native-thickness perimeter with three unchanged entrances',()=>{
 for(const seed of [7,17,42,87,120,250]){
 const h=createGameEngine(root,{seed});h.run("defenseTest=true;stageMode='indoor';let oldThickness;const original=setupDefenseWorld;setupDefenseWorld=()=>{const fp=indoorWorld.floors[0].footprint;oldThickness=covers.find(c=>c.indoorWall&&Math.abs(c.y+c.h/2-fp.y)<.01).h;original();};reset(false);const fp=indoorWorld.floors[0].footprint;const outer=covers.filter(c=>c.indoorWall&&(Math.abs(c.x+c.w/2-fp.x)<.01||Math.abs(c.x+c.w/2-fp.x-fp.w)<.01||Math.abs(c.y+c.h/2-fp.y)<.01||Math.abs(c.y+c.h/2-fp.y-fp.h)<.01))");
 assert.equal(h.run('outer.every(c=>c.defensePerimeter)'),true);
 assert.ok(h.run('outer.filter(c=>c.w>c.h).every(c=>Math.abs(c.h-oldThickness)<1e-7)'));
 assert.equal(h.run('outer.some((a,i)=>outer.some((b,j)=>j>i&&Math.min(a.x+a.w,b.x+b.w)-Math.max(a.x,b.x)>.001&&Math.min(a.y+a.h,b.y+b.h)-Math.max(a.y,b.y)>.001))'),false);
 assert.equal(h.run('defenseState.gates.length'),3);assert.equal(h.run('defenseState.gates.every(g=>g.w===82&&!hitsC(g.x,g.y,8))'),true);
 }
});

test('generator-room added door artwork fills the full 160px vertical and 96px horizontal apertures',()=>{
 const h=start();h.run("const added=indoorWorld.floors[0].doors.slice(-3);let draws=[];indoorPropImage=()=>({naturalWidth:512,naturalHeight:75});g.drawImage=(...args)=>draws.push(args);for(const door of added)drawInfiltrationDoorPanels(door,0,door.halfSpan,door.halfSpan)");
 assert.equal(h.run('added.length'),3);assert.equal(h.run('draws.length'),6);
 for(let i=0;i<3;i++){
 const half=h.run('added['+i+'].halfSpan');assert.equal(half,i===0?48:80);
 assert.equal(h.run('draws['+(i*2)+'][5]'),-half);assert.equal(h.run('draws['+(i*2)+'][7]'),half);
 assert.equal(h.run('draws['+(i*2+1)+'][5]'),0);assert.equal(h.run('draws['+(i*2+1)+'][7]'),half);
 }
});

test('defense HUD aligns timer and shield gauge at upper right, separating messages',()=>{
 const h=start();h.run("beginDefenseInvasion();let texts=[],icons=[],gauges=[];g.fillText=(text,x,y)=>texts.push({text,x,y,font:g.font});drawVehicleHudIcon=(...a)=>icons.push(a);drawVehicleHudGauge=(...a)=>gauges.push(a);defenseState.hp=50;defenseState.remaining=120;defenseState.phase='defend';drawDefenseStatusHud(defenseState);const box=defenseHudLayout()");
 assert.equal(h.run("texts.some(t=>t.text==='2:00'&&t.x>W/2&&t.y<80)"),true);
 assert.equal(h.run("texts.some(t=>t.text.includes('50')||t.text.includes('100'))"),false);
 assert.equal(h.run("icons[0][0]"),'shield');assert.equal(h.run('gauges[0][3]'),.5);
 assert.equal(h.run('box.x+box.w'),h.run('W-12'));assert.ok(h.run('box.messageY-25>box.y+box.h'));
 h.run("texts=[];defenseState.remaining=30;drawDefenseStatusHud(defenseState)");assert.equal(h.run("texts.find(t=>t.text==='0:30').font"),'bold 20px system-ui');
 h.run("texts=[];defenseState.remaining=29.9;drawDefenseStatusHud(defenseState)");assert.equal(h.run("texts.find(t=>t.text==='0:30').font"),'bold 23px system-ui');
 h.run("gauges=[];defenseState.hp=0;drawDefenseStatusHud(defenseState)");assert.equal(h.run('gauges[0][3]'),0);
});

test('defense message rendering remains below the upper-right status card',()=>{
 const h=start();h.run("beginDefenseInvasion();msg='防衛テストメッセージ';msgT=2;let messagePosition=null;const originalText=gm.fillText;gm.fillText=(text,...a)=>{if(text===msg)messagePosition=a;originalText(text,...a);};draw()");
 assert.ok(h.run('!!messagePosition'));assert.equal(h.run('messagePosition[0]'),h.run('W/2'));assert.equal(h.run('messagePosition[1]'),h.run('defenseHudLayout().messageY'));
});

test('defense outdoor trees are sparse on both sides and leave all spawn lanes and entrance approaches clear',()=>{
 const layouts=[];
 for(const seed of [7,17,42,87,120,250,345,500]){
 const h=start(seed);h.run("const trees=covers.filter(c=>c.defenseOutdoorTree),f=indoorWorld.floors[0].footprint,b=defenseState.outdoorBounds");
 assert.ok(h.run('trees.length>0&&trees.length<=8'));
 assert.ok(h.run('trees.some(t=>t.y+t.h<f.y)&&trees.some(t=>t.y>f.y+f.h)'),String(seed));
 assert.equal(h.run('trees.every(t=>t.kd===6&&t.x>=0&&t.x+t.w<=WW&&t.y>=b.top&&t.y+t.h<=b.bottom)'),true);
 assert.equal(h.run('trees.every(t=>defenseState.gates.every(g=>(t.y<f.y?-1:1)!==g.side||Math.abs(t.x+t.w/2-g.x)>=120+t.w*.37+18))'),true);
 assert.equal(h.run('trees.every(t=>indoorWorld.exterior.includes(t))'),true);
 layouts.push(h.run('JSON.stringify(trees.map(t=>[t.x,t.y,t.w]))'));
 }
 assert.ok(new Set(layouts).size>1);
});

test('perimeter artwork repeats without stretching or changing wall colliders',()=>{
 const h=start();h.run(`
 const walls=covers.filter(c=>c.defensePerimeter),before=JSON.stringify(walls);
 COVER_IMG.maze_wall={complete:true,naturalWidth:256,naturalHeight:82};
 COVER_IMG.maze_wall_vertical={complete:true,naturalWidth:125,naturalHeight:768};
 let wallDraws=[];g.drawImage=(...args)=>wallDraws.push(args);
 const horizontal=walls.filter(c=>c.w>c.h).sort((a,b)=>b.w-a.w)[0];
 drawCoverAsset(horizontal);const horizontalDraws=wallDraws;wallDraws=[];
 const vertical=walls.find(c=>c.h>c.w);drawCoverAsset(vertical);const verticalDraws=wallDraws;
 `);
 assert.ok(h.run('horizontalDraws.length>2'));
 assert.ok(h.run('horizontalDraws.every(a=>Math.abs(a[7]/a[3]-a[8]/a[4])<1e-9)'));
 assert.ok(h.run('Math.abs(horizontalDraws.reduce((sum,a)=>sum+a[7],0)-horizontal.w)<1e-7'));
 assert.ok(h.run('horizontalDraws.at(-1)[3]<256'));
 assert.ok(h.run('verticalDraws.length>3'));
 assert.ok(h.run('verticalDraws.slice(0,-1).every(a=>Math.abs(a[7]/a[3]-a[8]/a[4])<1e-9)'));
 assert.ok(h.run('Math.abs(verticalDraws.reduce((sum,a)=>sum+a[8],0)-vertical.h)<1e-7'));
 assert.equal(h.run('JSON.stringify(walls)'),h.run('before'));
});

test('defense windows leave a wall gap beside entrances and remove their obsolete glass colliders',()=>{
 let removed=0,retained=0;
 for(const seed of [7,17,42,87,120,250,345,500]){
 const h=createGameEngine(root,{seed});h.run(`
 defenseTest=true;stageMode='indoor';indoorBeginner=false;
 let originalWindows;const originalSetup=setupDefenseWorld;
 setupDefenseWorld=()=>{originalWindows=[...indoorWorld.floors[0].windows];originalSetup();};reset(false);
 const f=indoorWorld.floors[0],gates=defenseState.gates;
 const close=q=>gates.some(g=>Math.abs(q.x-g.x)<g.w/2+(q.vertical?13:33)+32&&Math.abs(q.y-g.y)<35+(q.vertical?30:20)+32);
 `);
 assert.equal(h.run('f.windows.every(q=>!close(q))'),true);
 assert.equal(h.run('originalWindows.filter(q=>!close(q)).every(q=>f.windows.includes(q))'),true);
 assert.equal(h.run('covers.filter(c=>c.indoorWindow).every(c=>f.windows.includes(c.window))'),true);
 assert.equal(h.run('gates.length===3&&gates.every(g=>!hitsC(g.x,g.y,8))'),true);
 assert.equal(h.run('originalWindows.filter(q=>close(q)).every(q=>!covers.includes(q.cover)&&!f.windows.includes(q))'),true);
 removed+=h.run('originalWindows.length-f.windows.length');retained+=h.run('f.windows.length');
 }
 assert.ok(removed>0);assert.ok(retained>0);
});

test('generator smoke reuses six bounded puffs, follows the fitted chimney and disappears after a 100px rise',()=>{
 const h=start();h.run(`
 beginDefenseInvasion();indoorPropImage=()=>({naturalWidth:253,naturalHeight:384});
 const q=defenseState.generator,cx=q.x-40,cy=q.y-120;
 let smokeDraws=[];g.drawImage=(...a)=>smokeDraws.push({a,alpha:g.globalAlpha});
 const chimneyX=q.x+q.w*197/253,chimneyY=q.y+q.h*14/384;
 drawDefenseGeneratorSmoke(cx,cy);const sharedSmoke=defenseSmokeSprite;
 `);
 assert.equal(h.run('smokeDraws.length'),6);
 assert.equal(h.run('smokeDraws.every(({a,alpha})=>a[0]===sharedSmoke&&a[3]<=42&&a[4]<=42&&alpha>=0&&alpha<=.95)'),true);
 assert.equal(h.run('smokeDraws.every(({a})=>Math.abs(a[1]+a[3]/2-chimneyX)<=8&&chimneyY-(a[2]+a[4]/2)>=0&&chimneyY-(a[2]+a[4]/2)<100)'),true);
 h.run('smokeDraws=[];defenseState.smokeTime=2.999;drawDefenseGeneratorSmoke(cx,cy)');
 assert.equal(h.run('defenseSmokeSprite===sharedSmoke'),true);
 assert.ok(h.run('smokeDraws[0].alpha<.001'));
 assert.ok(h.run('chimneyY-(smokeDraws[0].a[2]+smokeDraws[0].a[4]/2)>99'));
 h.run('smokeDraws=[];drawDefenseGeneratorSmoke(cx+W+1000,cy)');assert.equal(h.run('smokeDraws.length'),0);
 h.run('defenseState.hp=0;drawDefenseGeneratorSmoke(cx,cy)');assert.equal(h.run('smokeDraws.length'),0);
});

test('generator smoke advances during grace and defense, freezes when paused and resets with the stage',()=>{
 const h=start();assert.equal(h.run('defenseState.smokeTime'),0);
 h.run('beginDefenseInvasion();updateDefenseMission(.5)');assert.equal(h.run('defenseState.smokeTime'),.5);
 h.run("state='paused';updateDefenseMission(1)");assert.equal(h.run('defenseState.smokeTime'),.5);
 h.run("state='play';defenseState.phase='defend';updateDefenseMission(3.25)");assert.equal(h.run('defenseState.smokeTime'),.75);
 h.run('reset(false)');assert.equal(h.run('defenseState.smokeTime'),0);
 h.run('updateDefenseMission(1)');assert.equal(h.run('defenseState.smokeTime'),0);
});


test('generator smoke overlays the world health bar after lighting, below the corner HUD on mobile and desktop',()=>{
 for(const touch of [false,true]){
  const h=createGameEngine(root,{touch,width:390,height:844});
  h.run("defenseTest=true;stageMode='indoor';indoorBeginner=false;reset(false);beginDefenseInvasion();const layers=[];drawInfiltrationLighting=()=>layers.push('lighting');drawDefenseGeneratorSmoke=()=>layers.push('smoke');drawDefenseStatusHud=()=>layers.push('HUD');g.fillRect=(x,y,w,h)=>{if(w===116&&h===9)layers.push('health');};draw();drawDefenseMission()");
  assert.equal(h.run("layers.join(',')"),'lighting,health,smoke,HUD');
 }
});


test('empty turret switches off only red lens pixels and keeps the source metal frame',()=>{
 const h=start();h.run(`const pixels=new Uint8ClampedArray(32*32*4);const core=(16*32+16)*4,frame=(16*32+2)*4,innerMetal=(16*32+14)*4;
  pixels.set([240,30,20,255],core);pixels.set([180,145,130,255],frame);pixels.set([170,160,145,255],innerMetal);
  defenseTurretLensPixels(pixels,32,32,'off');`);
 assert.deepEqual(Array.from(h.run('pixels.slice(frame,frame+4)')),[180,145,130,255]);
 assert.deepEqual(Array.from(h.run('pixels.slice(innerMetal,innerMetal+4)')),[170,160,145,255]);
 assert.ok(h.run('pixels[core]')<60);assert.equal(h.run('pixels[core+3]'),255);
});


test('fallback defense turret keeps a silver rim after ammunition is exhausted',()=>{
 const h=start();h.run("beginDefenseInvasion();let frames=[];g.fillRect=(...a)=>{if(g.fillStyle==='#a7aba2')frames.push(a)};drawDefenseTurretFallback({v:0},100,100,0)");
 assert.equal(h.run('frames.length'),1);assert.deepEqual(Array.from(h.run('frames[0]')),[-8.4,-6.4,12.8,12.8]);
});
