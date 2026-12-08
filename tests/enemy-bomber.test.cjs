const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const html=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8'),source=fs.readFileSync(path.join(__dirname,'../js/enemy-bomber.js'),'utf8');
function harness(rolls=[0,.5]){
 const sounds=[],rects=[],texts=[],gradients=[],damage=[],draws=[],terrain=[];let blasts=0,wrecks=0;
 const gm={save(){},restore(){},setTransform(){},beginPath(){},ellipse(){},arc(){},fill(){},stroke(){},fillRect(...args){rects.push(args);},strokeText(){},fillText(...args){texts.push(args[0]);},createLinearGradient(...args){const stops=[];const gradient={args,stops,addColorStop(...s){stops.push(s);}};gradients.push(gradient);return gradient;}};
 const c={beginPlayerDamage:()=>true,ZONES:[{n:'草原',y0:13200,y1:10800},{n:'森林',y0:10800,y1:7000},{n:'草原',y0:7000,y1:2000},{n:'敵司令本部',y0:2000,y1:-400}],stageMode:'front',areaDebugEnabled:false,frontlineBeginner:false,frontlineOni:false,state:'play',WW:960,W:480,H:800,mission:{index:0,enemyWavesStarted:false},view:{x:0,y:8500,w:480,h:800},p:{x:900,y:9000,hp:3,dig:0,tank:null},allies:[],partner:null,hound:null,humans:[],etanks:[],enemyDogs:[],objects:[],debugInvincible:false,shake:0,flash:0,FIGHTER_TYPE:{hp:8},performance:{now:()=>1000},
 R:()=>rolls.length?rolls.shift():.5,isFrontlineAdvanced:()=>!c.frontlineBeginner&&!c.frontlineOni&&c.stageMode==='front'&&c.stageId!=='frontIntermediate',isFrontlineBeginner:()=>c.frontlineBeginner,isFrontlineOni:()=>c.frontlineOni,frontlineView:()=>c.view,sfx:s=>sounds.push(s),fb(){blasts++;},burst(){},scatterSpinifexAt(){},igniteNatureInBlast(){},cannonCoverDebris(){},damageBridgeByBomb(){},damageObjectsInRadius(){},carve(...args){terrain.push(args);},recordPlayerDamage(...args){damage.push(args);},beginBlastFlight(){},triggerPlayerDeath(){c.state='dying';},wreck(){wrecks++;c.p.tank=null;},stunHound(t){c.hound.stun=t;},partnerVehicleDestroyed(q){q.vehicle=null;q.down=true;},gm,g:gm,drawSupportBomber(...args){draws.push(args);}};
 vm.createContext(c);vm.runInContext(source,c);return{c,sounds,rects,texts,gradients,damage,draws,terrain,get blasts(){return blasts;},get wrecks(){return wrecks;}};
}
function run(s,seconds,step=.05){for(let t=0;t<seconds-1e-9;t+=step)s.c.updateEnemyBomber(Math.min(step,seconds-t));}
function objects(s){const c=s.c;Object.assign(c,{nearbyObjects:()=>c.objects,objectHitRect:o=>o,newCombatAction(){throw Error('enemy blast must never claim player combat credit');},playerCannonGroundImpact(){throw Error('enemy chain must not use player explosion damage');},carveMazeWalls(){}});vm.runInContext(html.slice(html.indexOf('let lastObjectExplosionSfx='),html.indexOf('function drawObject(')),c);}

test('enemy bombers are scheduled only in advanced capture, excluding beginner, Oni, debug and other stages',()=>{
 for(const settings of [{stageMode:'base'},{stageMode:'beginner'},{stageMode:'indoor'},{frontlineBeginner:true},{frontlineOni:true},{areaDebugEnabled:true}]){const s=harness();Object.assign(s.c,settings);s.c.setupEnemyBomber();assert.equal(s.c.mission.enemyAirRaid,undefined);s.c.updateEnemyBomber(100);s.c.drawEnemyBomberWarning();assert.equal(s.rects.length,0);}
 const s=harness();s.c.setupEnemyBomber();assert.ok(s.c.mission.enemyAirRaid);s.c.updateEnemyBomber(100);assert.equal(s.c.mission.enemyAirRaid.phase,'idle');assert.equal(s.sounds.length,0);
});
test('only shuffled areas trigger warnings, including shuffled grassland but excluding the start and HQ',()=>{
 for(const [y,expected] of [[13200,'idle'],[12000,'idle'],[10800,'idle'],[10799,'warning'],[7000,'warning'],[5000,'warning'],[2001,'warning'],[2000,'idle'],[1000,'idle']]){
  const s=harness(),c=s.c;c.p.y=y;c.mission.enemyWavesStarted=true;c.setupEnemyBomber();c.updateEnemyBomber(.1);
  assert.equal(c.mission.enemyAirRaid.phase,expected,`player y=${y}`);
 }
});
test('a warning commits the pass and horizontal lane even after retreating to the starting grassland',()=>{
 const s=harness(),c=s.c;c.setupEnemyBomber();c.mission.enemyWavesStarted=true;c.updateEnemyBomber(.1);c.updateEnemyBomber(4.9);
 const raid=c.mission.enemyAirRaid,route=JSON.parse(JSON.stringify(raid.route));c.p.y=12000;c.view={x:480,y:11500,w:480,h:800};c.updateEnemyBomber(.1);
 assert.equal(raid.phase,'flight');assert.equal(raid.remaining,0);assert.equal(raid.passes,1);assert.equal(raid.plane.x,route.x);assert.equal(raid.plane.y,11320);assert.equal(raid.plane.endY,12480);
 c.view.y=20000;run(s,20);assert.equal(raid.phase,'done');assert.equal(s.blasts,25);assert.equal(s.sounds.filter(s=>s==='airWarning').length,1);
});
test('horizontal flight positions span the entire area independently of camera position and viewport width',()=>{
 for(const roll of [0,.125,.5,.875,.999999])for(const view of [{x:0,w:480},{x:480,w:480},{x:60,w:840}]){
  const s=harness([0,roll]),c=s.c;Object.assign(c.view,view);c.setupEnemyBomber();c.mission.enemyWavesStarted=true;c.updateEnemyBomber(.1);assert.equal(c.mission.enemyAirRaid.route.x,roll*960);
  c.view.x=240;c.view.w=300;c.updateEnemyBomber(5);assert.equal(c.mission.enemyAirRaid.plane.x,roll*960);
 }
});
test('an advancing camera and the northern area edge both get a fully offscreen bomber at spawn',()=>{
 for(const viewY of [7200,1400]){
  const s=harness([0,.25,.5]),c=s.c;c.setupEnemyBomber();c.mission.enemyWavesStarted=true;c.updateEnemyBomber(.1);
  const raid=c.mission.enemyAirRaid;
  c.view.y=viewY;c.updateEnemyBomber(4.99);assert.equal(raid.plane,null);
  c.updateEnemyBomber(.01);assert.equal(raid.phase,'flight');
  assert.equal(raid.plane.x,240);assert.equal(raid.plane.y,viewY-180);assert.equal(raid.plane.endY,viewY+c.view.h+180);
  assert.ok(raid.plane.y+115<c.view.y);
  c.updateEnemyBomber(.05);assert.equal(raid.plane.y,viewY-161);
 }
});
test('the exact warning messages precede aircraft appearance by five seconds',()=>{
 const s=harness([0,.99]),c=s.c;c.setupEnemyBomber();c.mission.enemyWavesStarted=true;c.updateEnemyBomber(.02);const raid=c.mission.enemyAirRaid;assert.equal(raid.phase,'warning');assert.equal(raid.timer,5);c.drawEnemyBomberWarning();assert.deepEqual(s.texts,['敵の通信を傍受！','敵の爆撃機がそちらに向かっている']);
 c.updateEnemyBomber(4.999);assert.equal(raid.plane,null);assert.equal(raid.bombs.length,0);c.updateEnemyBomber(.001);assert.equal(raid.phase,'flight');assert.equal(raid.plane.x,950.4);assert.equal(raid.plane.y,8320);assert.equal(raid.bombs.length,0);
});
test('warnings project the locked world-space flight band, clipping offscreen areas and caching the red gradient',()=>{
 for(const roll of [0,.125,.25,.375,.5,.625,.75,.875,1]){
  const s=harness([0,roll]),c=s.c;c.setupEnemyBomber();c.mission.enemyWavesStarted=true;c.updateEnemyBomber(.1);
  const check=()=>{s.rects.length=0;c.drawEnemyBomberWarning();const left=roll*960-c.view.x-160,x=Math.max(0,left),right=Math.min(c.W,left+320);if(right>x){assert.deepEqual(s.rects[0],[x,0,right-x,150]);}else assert.equal(s.rects.length,0);};
  check();if(s.gradients.length){assert.deepEqual(s.gradients[0].stops,[[0,'rgba(190,22,18,.48)'],[1,'rgba(190,22,18,0)']]);check();assert.equal(s.gradients.length,1);}
  c.view.x=240;check();c.updateEnemyBomber(5);assert.equal(c.mission.enemyAirRaid.plane.x,roll*960);check();assert.equal(s.texts.at(-1),'敵爆撃機 通過中');
 }
});
test('a full run contains one or two complete 25-bomb carpet passes, with bounded in-flight bombs',()=>{
 for(const [roll,count] of [[0,1],[.99,2]]){
  const s=harness([roll,.5]),c=s.c;c.setupEnemyBomber();c.mission.enemyWavesStarted=true;c.mission.index=1;let peak=0;
  for(let i=0;i<6000;i++){c.updateEnemyBomber(.05);peak=Math.max(peak,c.mission.enemyAirRaid.bombs.length);}
  const raid=c.mission.enemyAirRaid;assert.equal(raid.phase,'done');assert.equal(raid.passes,count);assert.equal(raid.remaining,0);assert.equal(s.blasts,count*25);assert.ok(peak<=4);assert.equal(s.sounds.filter(s=>s==='airWarning').length,count);s.rects.length=0;c.drawEnemyBomberWarning();assert.equal(s.rects.length,0);
 }
});
test('warning remains active during the aircraft pass and resets cleanly for a new mission',()=>{
 const s=harness(),c=s.c;c.setupEnemyBomber();c.mission.enemyWavesStarted=true;c.updateEnemyBomber(.01);c.updateEnemyBomber(5);run(s,1);assert.equal(c.mission.enemyAirRaid.phase,'flight');c.drawEnemyBomberAircraft();assert.ok(s.draws.some(args=>args[2]===true));c.drawEnemyBomberWarning();assert.ok(s.rects.length>0);
 c.state='dying';const y=c.mission.enemyAirRaid.plane.y;c.updateEnemyBomber(10);assert.equal(c.mission.enemyAirRaid.plane.y,y);s.rects.length=0;c.drawEnemyBomberWarning();assert.equal(s.rects.length,0);
 c.state='play';c.setupEnemyBomber();assert.equal(c.mission.enemyAirRaid.phase,'idle');assert.equal(c.mission.enemyAirRaid.passes,0);assert.equal(c.mission.enemyAirRaid.bombs.length,0);
});
test('bomb damage applies to player troops and companions but never enemy infantry, tanks or dogs',()=>{
 const s=harness(),c=s.c;c.p={x:100,y:100,hp:3,dig:0,tank:null};c.allies=[{x:100,y:100,alive:true},{x:100,y:100,alive:true,chute:1},{x:500,y:500,alive:true}];c.partner={x:100,y:100,hp:3,down:false,vehicle:null};c.hound={x:100,y:100,stun:0};c.humans=[{x:100,y:100,alive:true}];c.etanks=[{x:100,y:100,alive:true,ch:0}];c.enemyDogs=[{x:100,y:100,stun:0}];c.enemyBomberBlast(100,100);
 assert.equal(c.p.hp,2);assert.equal(c.allies[0].alive,false);assert.equal(c.allies[1].alive,true);assert.equal(c.allies[2].alive,true);assert.equal(c.partner.hp,2);assert.equal(c.hound.stun,5);assert.equal(c.humans[0].alive,true);assert.equal(c.etanks[0].ch,0);assert.equal(c.enemyDogs[0].stun,0);assert.deepEqual(s.damage,[[1/3]]);assert.deepEqual(s.terrain[0],[100,100,100,false,null,true]);
});
test('vehicles take actual damage; shared partner vehicles are not hit twice and hiding/debug protects the player',()=>{
 const s=harness(),c=s.c;c.p={x:100,y:100,hp:3,dig:0,tank:{kind:'tank',ch:0,t:{armor:3}}};c.partner={x:100,y:100,hp:3,down:false,vehicle:c.p.tank};c.enemyBomberBlast(100,100);assert.equal(c.p.tank.ch,1.1);assert.equal(c.partner.hp,3);assert.equal(s.damage.length,1);c.enemyBomberBlast(100,100);c.enemyBomberBlast(100,100);assert.equal(s.wrecks,1);
 c.partner=null;c.p.tank={kind:'truck'};c.enemyBomberBlast(100,100);assert.equal(s.wrecks,2);c.p.tank={kind:'fighter',hp:8};c.enemyBomberBlast(100,100);assert.equal(c.p.tank.hp,5);
 c.p.tank=null;c.p.dig=1;c.enemyBomberBlast(100,100);assert.equal(c.p.hp,3);c.p.dig=0;c.debugInvincible=true;c.enemyBomberBlast(100,100);assert.equal(c.p.hp,3);
});
test('enemy-owned delayed object chains retain enemy immunity and never award combat points',()=>{
 const s=harness(),c=s.c;objects(s);c.objects=[{x:100,y:100,w:20,h:20,kind:'barrel'},{x:180,y:100,w:20,h:20,kind:'crate'}];c.humans=[{x:110,y:110,alive:true}];c.etanks=[{x:110,y:110,alive:true}];c.enemyDogs=[{x:110,y:110,stun:0}];c.enemyBomberBlast(110,110);assert.ok(c.objects.every(o=>o.enemyAirStrikeOrigin&&o.burnT===3));c.updateBurningObjects(3.1);assert.equal(c.objects.length,0);assert.equal(c.humans[0].alive,true);assert.equal(c.etanks[0].alive,true);assert.equal(c.enemyDogs[0].stun,0);
});
test('a later player hit reclaims an enemy-ignited object instead of inheriting enemy immunity',()=>{
 const s=harness(),c=s.c;objects(s);const barrel={x:100,y:100,w:20,h:20,kind:'barrel'};c.objects=[barrel];c.damageObject(barrel,'enemyBomb');assert.equal(barrel.enemyAirStrikeOrigin,true);c.damageObject(barrel,'mg');assert.equal(barrel.enemyAirStrikeOrigin,undefined);
});
test('enemy artwork reuses the support bomber geometry with a blue palette and reversed heading',()=>{
 const s=harness(),c=s.c,colors=[],rotations=[],paths=[];c.g=new Proxy({}, {get:(_o,k)=>(...args)=>{if(k==='rotate')rotations.push(args[0]);if(k==='moveTo'||k==='lineTo')paths.push([k,...args]);},set:(o,k,v)=>{if(k==='fillStyle')colors.push(v);o[k]=v;return true;}});
 vm.runInContext(html.slice(html.indexOf('function drawSupportBomber('),html.indexOf('function armoredShape(')),c);c.drawSupportBomber(0,0);const friendly=JSON.stringify(paths);assert.ok(colors.includes('#596650'));assert.equal(rotations[0],-Math.PI/2);colors.length=0;paths.length=0;rotations.length=0;c.drawSupportBomber(0,0,true);assert.ok(colors.includes('#4b66a1'));assert.equal(rotations[0],Math.PI/2);assert.equal(JSON.stringify(paths),friendly);
});
test('setup, world drawing and screen-space alerts are integrated without altering friendly carpet bombing',()=>{
 assert.match(html,/setupFrontlineBoundary\(\);if\(typeof setupEnemyBomber/);assert.match(html,/updateFrontlineWaves\(dt\);if\(typeof updateEnemyBomber/);assert.match(html,/drawEnemyBomberAircraft\(\)/);assert.match(html,/drawFrontlineVictorySignal\(\);if\(typeof drawEnemyBomberWarning==='function'\)drawEnemyBomberWarning\(\)/);assert.match(html,/<script src="js\/enemy-bomber.js\?v=/);assert.match(html,/maxDrops:25/);assert.match(html,/airstrike\.drop=\.14/);
});

test('friendly and enemy aircraft bombs break bridges into river gaps while preserving surviving spans and current',()=>{
 for(const kind of ['radio','fighter','enemy']){
  const s=harness(),c=s.c;
  Object.assign(c,{bridges:[{x:100,y:200,w:100,h:200,flowDir:-1,flowSpeed:14,burnT:2,bridgeBurn:true},{x:600,y:200,w:100,h:200}],water:[],riverFlowDir:b=>b.flowDir,riverFlowSpeed:b=>b.flowSpeed,newCombatAction:()=>1,stunHoundAtBlast(){},radioStrikeKillContext:0,explode(){},baseHitRect:()=>({x:0,y:0,w:1,h:1}),base:{hp:0}});
  vm.runInContext(html.slice(html.indexOf('function damageBridgeByBomb('),html.indexOf('function bombBlast(')),c);
  vm.runInContext(html.slice(html.indexOf('function airBombBlast('),html.indexOf('function fighterBomb(')),c);
  const blast=()=>kind==='enemy'?c.enemyBomberBlast(150,300):c.airBombBlast(150,300,kind);
  blast();assert.equal(c.bridges.length,3,kind);assert.deepEqual(Array.from(c.bridges,b=>[b.x,b.y,b.h]),[[100,200,58],[100,342,58],[600,200,200]]);
  assert.equal(c.water.length,1);assert.deepEqual(JSON.parse(JSON.stringify(c.water[0])),{x:100,y:258,w:100,h:84,flowDir:-1,flowSpeed:14});
  assert.ok(c.bridges.slice(0,2).every(b=>b.burnT===undefined&&b.bridgeBurn===false));
  blast();assert.equal(c.water.length,1,'repeated blast in an open gap does not add duplicate water');assert.equal(c.radioStrikeKillContext,0);
 }
});
test('aircraft bomb misses leave bridges and river unchanged; direct hits remove a narrow bridge completely',()=>{
 for(const kind of ['radio','enemy']){
  const s=harness(),c=s.c;Object.assign(c,{bridges:[{x:100,y:270,w:100,h:60,flowDir:1,flowSpeed:8}],water:[],riverFlowDir:b=>b.flowDir,riverFlowSpeed:b=>b.flowSpeed,newCombatAction:()=>1,stunHoundAtBlast(){},radioStrikeKillContext:0,explode(){},baseHitRect:()=>({x:0,y:0,w:1,h:1}),base:{hp:0}});
  vm.runInContext(html.slice(html.indexOf('function damageBridgeByBomb('),html.indexOf('function bombBlast(')),c);vm.runInContext(html.slice(html.indexOf('function airBombBlast('),html.indexOf('function fighterBomb(')),c);
  const blast=(x,y)=>kind==='enemy'?c.enemyBomberBlast(x,y):c.airBombBlast(x,y);
  blast(500,300);assert.equal(c.bridges.length,1);assert.equal(c.water.length,0);blast(150,300);assert.equal(c.bridges.length,0);assert.equal(c.water.length,1);assert.equal(c.water[0].h,60);
 }
});

test('interception has an exact half-open 50% boundary and is exclusive to advanced capture',()=>{
 for(const [roll,expected] of [[0,true],[.499999,true],[.5,false],[.999999,false]]){
  const s=harness([0,.5,roll]),c=s.c;c.setupEnemyBomber();c.mission.enemyWavesStarted=true;c.updateEnemyBomber(.01);c.updateEnemyBomber(5);
  assert.equal(c.mission.enemyAirRaid.plane.intercept,expected);
 }
 const s=harness([0,.5,0]),c=s.c;c.stageId='frontIntermediate';c.setupEnemyBomber();c.mission.enemyWavesStarted=true;c.updateEnemyBomber(.01);c.updateEnemyBomber(5);assert.equal(c.mission.enemyAirRaid.plane.intercept,false);
});
test('fighter enters from either side, downs the bomber once and stops further drops while existing bombs land',()=>{
 for(const routeRoll of [.2,.8]){
  const s=harness([0,routeRoll,0]),c=s.c;Object.assign(c,{nearbyCovers:()=>[],nearbyBushes:()=>[],bridges:[],igniteNature(){},igniteBridge(){}});
  c.setupEnemyBomber();c.mission.enemyWavesStarted=true;c.updateEnemyBomber(.01);c.updateEnemyBomber(5);c.R=()=>routeRoll;
  run(s,.6,.02);const raid=c.mission.enemyAirRaid;assert.ok(raid.fighter);assert.equal(raid.fighter.dir,routeRoll===.2?1:-1);
  assert.ok(raid.fighter.dir===1?raid.fighter.x<c.view.x:raid.fighter.x>c.view.x+c.view.w);
  run(s,.8,.02);assert.equal(raid.plane.falling,true);const drops=raid.plane.drops;assert.ok(drops<25);
  run(s,5,.02);assert.equal(raid.plane,null);assert.equal(raid.fighter,null);assert.equal(raid.wrecks.length,1);assert.equal(raid.phase,'done');assert.ok(s.blasts>=drops+2&&s.blasts<=drops+6,'falling uses a bounded number of shared explosion effects');
  c.drawEnemyBomberWarning();assert.equal(s.texts.length,0);
  c.setupEnemyBomber();assert.equal(c.mission.enemyAirRaid.wrecks.length,0);
 }
});
test('real flame ignition burns nearby trees, grass and bridges, preserves other cover and resets with mission',()=>{
 const {createGameEngine}=require('./helpers/game-engine.cjs');const h=createGameEngine(path.join(__dirname,'..'));
 h.run("stageMode='front';skill='throw';fx=[];parts=[];waves=[];water=[];covers=[];bushes=[];objects=[];humans=[];p={x:900,y:9000,hp:3};scoreStats=newScoreStats();currentStageId=()=> 'front';state='play';weather='sun';mission={};setupEnemyBomber();tree={x:450,y:500,w:60,h:60,kd:6};wall={x:500,y:500,w:60,h:60,kd:1};farTree={x:800,y:500,w:60,h:60,kd:6};grass={x:470,y:550,w:40,h:40};bridge={x:470,y:580,w:100,h:80};covers=[tree,wall,farTree];bushes=[grass];bridges=[bridge];objects=[];rebuildSpatialGrid();crashEnemyBomber(mission.enemyAirRaid,{x:480,y:520});drawEnemyBomberWrecks(0,0);drawInterceptionFighter({x:100,y:520,dir:1},{x:400,y:520});");
 assert.equal(h.run('tree.burnT'),5);assert.equal(h.run('grass.burnT'),5);assert.equal(h.run('bridge.burnT'),5);assert.equal(h.run('wall.burnT'),undefined);assert.equal(h.run('farTree.burnT'),undefined);
 h.run("for(let i=0;i<105;i++)updateBurningNature(.05);drawEnemyBomberWrecks(0,0);");assert.equal(h.run('covers.includes(tree)'),false);assert.equal(h.run('bushes.includes(grass)'),false);assert.equal(h.run('bridges.includes(bridge)'),false);assert.equal(h.run('mission.enemyAirRaid.wrecks.length'),1);
 h.run("weather='rain';tree.burnT=undefined;covers=[tree];bushes=[grass];grass.burnT=undefined;bridges=[];rebuildSpatialGrid();crashEnemyBomber(mission.enemyAirRaid,{x:480,y:520});");assert.equal(h.run('tree.burnT'),undefined);assert.equal(h.run('grass.burnT'),undefined);
});

function debugHarness(roll=.5){
 const s=harness(),c=s.c;
 Object.assign(c,{areaDebugEnabled:true,areaDebugEnemyBomber:true,isDeveloperMode:()=>true,stageMode:'base',mission:null,debugInvincible:true,R:()=>roll,nearbyCovers:()=>[],nearbyBushes:()=>[],bridges:[],igniteNature(){},igniteBridge(){}});
 c.setupAreaDebugEnemyBomber();return s;
}
test('area debug raids require both the switch and an authenticated developer and stay separate from missions',()=>{
 for(const settings of [{areaDebugEnemyBomber:false},{isDeveloperMode:()=>false},{areaDebugEnabled:false}]){
  const s=debugHarness();Object.assign(s.c,settings);s.c.setupAreaDebugEnemyBomber();assert.equal(s.c.enemyBomberRaid(),s.c.areaDebugEnabled?null:undefined);s.c.updateEnemyBomber(120);assert.equal(s.sounds.length,0);
 }
 const s=debugHarness();assert.equal(s.c.mission,null);assert.equal(s.c.enemyBomberRaid().debug,true);
});
test('area debug warns at 25 seconds, spawns at 30 and repeats every 30 without a two-pass cap',()=>{
 const s=debugHarness(),c=s.c,raid=c.enemyBomberRaid();run(s,24.95);assert.equal(raid.phase,'idle');run(s,.05);assert.equal(raid.phase,'warning');c.drawEnemyBomberWarning();assert.ok(s.texts.includes('敵の通信を傍受！'));
 run(s,4.95);assert.equal(raid.passes,0);run(s,.05);assert.equal(raid.passes,1);assert.equal(raid.plane.intercept,false);
 run(s,30);assert.equal(raid.passes,2);run(s,30);assert.equal(raid.passes,3);assert.equal(s.sounds.filter(x=>x==='airWarning').length,3);assert.equal(c.mission,null);
});
test('each debug pass independently rolls 50% interception and bounds permanent wrecks during long tests',()=>{
 for(const roll of [.499999,.5]){
  const s=debugHarness(roll),c=s.c,raid=c.enemyBomberRaid();run(s,30);assert.equal(raid.plane.intercept,roll<.5);
  run(s,30*8);assert.equal(raid.passes,9);assert.equal(raid.wrecks.length,roll<.5?6:0);assert.ok(raid.bombs.length<=4);
 }
});
test('debug timers pause outside play and resetting or switching off clears raid state',()=>{
 const s=debugHarness(),c=s.c,raid=c.enemyBomberRaid();run(s,20);c.state='pause';run(s,90);assert.ok(Math.abs(raid.nextPassT-10)<1e-8);c.state='play';c.setupAreaDebugEnemyBomber();assert.equal(c.enemyBomberRaid().nextPassT,30);
 c.areaDebugEnemyBomber=false;c.setupAreaDebugEnemyBomber();assert.equal(c.enemyBomberRaid(),null);c.drawEnemyBomberAircraft();c.drawEnemyBomberWarning();
});
test('area picker switch reflects ON/OFF and accepts changes only from the developer area picker',()=>{
 const source=fs.readFileSync(path.join(__dirname,'../js/canyon.js'),'utf8'),nodes=new Map();const get=id=>{if(!nodes.has(id))nodes.set(id,{checked:false,textContent:'',addEventListener(_event,fn){this.change=fn;}});return nodes.get(id);};
 const c={state:'areaPick',areaDebugEnemyBomber:false,isDeveloperMode:()=>true,document:{body:{classList:{toggle(){}}},getElementById:get}};vm.createContext(c);vm.runInContext(source.slice(source.indexOf('function syncAreaDebugPicker()'),source.indexOf('const areaList=')),c);
 c.syncAreaDebugPicker();assert.equal(get('areaDebugEnemyBomberState').textContent,'OFF');const input=get('areaDebugEnemyBomber');input.checked=true;input.change({target:input});assert.equal(c.areaDebugEnemyBomber,true);assert.equal(get('areaDebugEnemyBomberState').textContent,'ON');
 c.isDeveloperMode=()=>false;input.checked=false;input.change({target:input});assert.equal(c.areaDebugEnemyBomber,true);assert.equal(input.checked,true);c.isDeveloperMode=()=>true;c.state='play';input.checked=false;input.change({target:input});assert.equal(c.areaDebugEnemyBomber,true);
 assert.match(html,/id="areaDebugEnemyBomber" type="checkbox" role="switch"/);
});
test('real area debug initialization keeps mission null and ticks raids from the ordinary game update',()=>{
 const {createGameEngine}=require('./helpers/game-engine.cjs');const h=createGameEngine(path.join(__dirname,'..'));
 h.run("setDeveloperMode(true);areaDebugEnabled=true;selectedAreaDebug='草原';areaDebugEnemyBomber=true;stageMode='base';skill='throw';reset(false);state='play';update(.016);draw(null);drawEnemyBomberWarning();");
 assert.equal(h.run('mission'),null);assert.ok(Math.abs(h.run('enemyBomberRaid().nextPassT')-29.984)<1e-9);
 assert.equal(h.run('!!radio&&!radio.got&&!!whiteRadio&&!whiteRadio.got&&D(radio,whiteRadio)>60'),true);
 assert.equal(h.run('hitsM(radio.x,radio.y,12)||hitsM(whiteRadio.x,whiteRadio.y,12)'),false);
 h.run('enemyBomberBlast(p.x,p.y);');assert.equal(h.run('p.hp'),2);
 h.run('enemyBomberBlast(p.x,p.y);');assert.equal(h.run('p.hp'),2);
 h.run('enemyBomberBlast(p.x,p.y);');assert.equal(h.run('state'), 'play');
 h.run("areaDebugEnabled=false;stageMode='base';setupMission();");assert.equal(h.run('enemyBomberRaid()'),undefined);
});

test('crash preserves the actual final bank angle and scale and detaches exactly one wing',()=>{
 for(const roll of [0,.99]){
  const s=debugHarness(roll),c=s.c,raid=c.enemyBomberRaid();
  c.crashEnemyBomber(raid,{x:300,y:400,fallT:.9,fallAngle:1.17,fallScale:.685});
  const wreck=raid.wrecks[0];assert.equal(wreck.angle,1.17);assert.equal(wreck.scale,.685);assert.equal(wreck.missingWing,roll<.5?-1:1);
  const wings=[],rotations=[];c.g=new Proxy({}, {get:(_o,k)=>(...a)=>{if(k==='rotate')rotations.push(a[0]);},set:(o,k,v)=>(o[k]=v,true)});
  vm.runInContext(html.slice(html.indexOf('function drawSupportBomber('),html.indexOf('function armoredShape(')),c);
  c.drawSupportBomberWing=(...a)=>wings.push(a);c.drawEnemyBomberWrecks(0,0);
  assert.equal(rotations[0],1.17);assert.equal(wings.filter(a=>a[3]==='whole').length,1);assert.equal(wings.filter(a=>a[3]==='root').length,1);assert.equal(wings.filter(a=>a[3]==='tip').length,1);
  assert.equal(wings.find(a=>a[3]==='root')[0],wreck.missingWing);assert.equal(wings.find(a=>a[3]==='tip')[0],wreck.missingWing);
 }
});
test('crash ignites trees, grass and bridges through 150px inclusive and leaves more distant scenery alone',()=>{
 const s=debugHarness(),c=s.c,burned=[];
 const trees=[149,150,151].map(d=>({x:300+d,y:400,w:10,h:10,kd:6})),grass=[149,150,151].map(d=>({x:300,y:400+d,w:10,h:10})),bridges=[149,150,151].map(d=>({x:300-d-10,y:400,w:10,h:10}));
 c.nearbyCovers=()=>trees;c.nearbyBushes=()=>grass;c.bridges=bridges;c.igniteNature=o=>burned.push(o);c.igniteBridge=o=>burned.push(o);
 c.crashEnemyBomber(c.enemyBomberRaid(),{x:300,y:400});
 for(const group of [trees,grass,bridges]){assert.ok(burned.includes(group[0]));assert.ok(burned.includes(group[1]));assert.ok(!burned.includes(group[2]));}
});
test('falling and ground impacts share the bomb explosion artwork without applying bomb damage in midair',()=>{
 const s=debugHarness(0),c=s.c,raid=c.enemyBomberRaid(),effects=[];run(s,30);
 const original=c.enemyBomberExplosionFx;c.enemyBomberExplosionFx=(...args)=>{effects.push(args);original(...args);};
 run(s,3);assert.equal(raid.wrecks.length,1);assert.ok(effects.some(a=>a[2]===.35&&a[3]===false));assert.ok(effects.some(a=>a[2]===1.25));assert.ok(effects.filter(a=>a[2]!==undefined).length<=6);
 const rotations=[];c.g=new Proxy({}, {get:(_o,k)=>(...a)=>{if(k==='rotate')rotations.push(a[0]);if(k==='ellipse')throw Error('no solid falling flame ellipses');},set:(o,k,v)=>(o[k]=v,true)});c.drawSupportBomber=()=>{};raid.bombs=[];raid.fighter=null;raid.plane={x:300,y:400,falling:true,fallT:.5,fallAngle:.65,fallScale:.825};c.drawEnemyBomberAircraft();assert.ok(rotations.includes(.65));
});

test('detailed aircraft and left/right wreck artwork is cached once and reused across frames',()=>{
 const s=debugHarness(),c=s.c;let created=0,painted=0,blits=0;
 c.g=new Proxy({}, {get:(_o,k)=>k==='drawImage'?()=>blits++:()=>{},set:(o,k,v)=>(o[k]=v,true)});
 c.document={createElement:()=>{created++;return{getContext:()=>c.g};}};
 const paint=()=>painted++;
 for(let frame=0;frame<20;frame++){c.drawCachedEnemyAircraft('wreck:-1',paint,-1);c.drawCachedEnemyAircraft('wreck:1',paint,1);c.drawCachedEnemyAircraft('fighter',paint,0,192,160);}
 assert.equal(created,3);assert.equal(painted,3);assert.equal(blits,60);
});

test('advanced capture allows at most one fighter in a run, with a fresh allowance after restart',()=>{
 const s=harness([.99,.5,0]),c=s.c;Object.assign(c,{nearbyCovers:()=>[],nearbyBushes:()=>[],bridges:[],igniteNature(){},igniteBridge(){}});
 c.setupEnemyBomber();c.mission.enemyWavesStarted=true;c.mission.index=1;c.updateEnemyBomber(.01);c.updateEnemyBomber(5);c.R=()=>0;run(s,5);
 const raid=c.mission.enemyAirRaid;assert.equal(raid.fighterUsed,true);assert.equal(raid.wrecks.length,1);
 run(s,60);assert.equal(raid.passes,2);assert.equal(raid.wrecks.length,1);assert.equal(s.sounds.filter(x=>x==='jetFlying').length,1);
 c.setupEnemyBomber();assert.equal(c.mission.enemyAirRaid.fighterUsed,false);
});
test('a failed first interception roll leaves the second bomber eligible for the 50% roll',()=>{
 const s=harness([.99,.5,.99]),c=s.c;Object.assign(c,{nearbyCovers:()=>[],nearbyBushes:()=>[],bridges:[],igniteNature(){},igniteBridge(){}});
 c.setupEnemyBomber();c.mission.enemyWavesStarted=true;c.mission.index=1;c.updateEnemyBomber(.01);c.updateEnemyBomber(5);assert.equal(c.mission.enemyAirRaid.plane.intercept,false);
 run(s,6);c.R=()=>0;run(s,60);assert.equal(c.mission.enemyAirRaid.wrecks.length,1);assert.equal(s.sounds.filter(x=>x==='jetFlying').length,1);
});
test('crash clears hard cover within 150px while burning trees and retaining distant and objective cover',()=>{
 const {createGameEngine}=require('./helpers/game-engine.cjs'),h=createGameEngine(path.join(__dirname,'..'));
 h.run("stageMode='front';state='play';weather='clear';fx=[];parts=[];waves=[];water=[];objects=[];bushes=[];bridges=[];humans=[];p={x:900,y:9000};scoreStats=newScoreStats();mission={};setupEnemyBomber();tree={x:450,y:500,w:40,h:40,kd:6};wall={x:500,y:500,w:40,h:40,kd:1};farWall={x:900,y:500,w:40,h:40,kd:1};objective={x:480,y:500,w:40,h:40,kd:1,frontAntenna:true};covers=[tree,wall,farWall,objective];rebuildSpatialGrid();crashEnemyBomber(mission.enemyAirRaid,{x:480,y:520});");
 assert.equal(h.run('covers.includes(wall)'),false);assert.equal(h.run('covers.includes(tree)'),true);assert.equal(h.run('tree.burnT'),5);assert.equal(h.run('covers.includes(farWall)'),true);assert.equal(h.run('covers.includes(objective)'),true);assert.equal(h.run('scoreStats.coverDestroyed'),0);
});

test('interceptor tracers stay straight in either heading and ignore bomber movement after launch',()=>{
 for(const dir of [-1,1]){
  const s=harness(),c=s.c;c.drawCachedEnemyAircraft=()=>{};
  const fighter={x:200,y:300,dir,speed:1200,shot:0,exitT:1.6},raid={fighter,plane:{x:200+dir*1000,y:300}};
  c.updateEnemyBomberInterception(raid,.01);
  let lines=[],start;c.g=new Proxy({}, {get:(_o,k)=>(...args)=>{if(k==='moveTo')start=args;if(k==='lineTo')lines.push([start,args]);},set:(o,k,v)=>(o[k]=v,true)});
  c.drawInterceptionFighter(fighter,raid.plane);assert.equal(lines.length,2);
  for(const [a,b] of lines){assert.equal(a[1],b[1]);assert.equal(b[0]-a[0],dir*22);}
  const before=JSON.stringify(lines);lines=[];raid.plane={x:900,y:50,falling:true};c.drawInterceptionFighter(fighter,raid.plane);assert.equal(JSON.stringify(lines),before);
  const t=fighter.tracers.find(t=>t.active),x=t.x,y=t.y;c.updateEnemyBomberInterception(raid,.1);
  assert.equal(t.y,y);assert.ok((t.x-x)*dir>0);
 }
});
test('tracer range doubles and rounds expire in firing order after the bomber starts falling',()=>{
 const s=harness(),c=s.c,fighter={x:0,y:300,dir:1,speed:1200,shot:0,exitT:1.6},raid={fighter,plane:{x:5000,y:300}};
 c.updateEnemyBomberInterception(raid,.01);const pool=fighter.tracers,first=pool.find(t=>t.active);
 c.updateEnemyBomberInterception(raid,.075);const second=pool.find(t=>t.active&&t!==first);assert.ok(second);
 raid.plane.falling=true;fighter.exitT=1.6;
 const range=2*(4*64+22),speed=64/.075;
 c.updateEnemyBomberInterception(raid,(range-1)/speed-.075);
 assert.equal(first.active,true);assert.equal(second.active,true);assert.ok(Math.abs(first.travel-(range-1))<1e-8);
 c.updateEnemyBomberInterception(raid,2/speed);assert.equal(first.active,false);assert.equal(second.active,true);
 c.updateEnemyBomberInterception(raid,.075);assert.equal(second.active,false);assert.equal(fighter.tracers,pool);
 assert.equal(s.sounds.filter(x=>x==='mg').length,2);assert.equal(pool.length,12);
});
test('tracer pool stays bounded during continuous fire and drains even without a bomber',()=>{
 const s=harness(),c=s.c,fighter={x:0,y:300,dir:1,speed:1200,shot:0,exitT:1.6},raid={fighter,plane:{x:100000,y:300}};
 c.updateEnemyBomberInterception(raid,.01);const pool=fighter.tracers;
 for(let i=0;i<1000;i++)c.updateEnemyBomberInterception(raid,.01);
 assert.equal(fighter.tracers,pool);assert.ok(pool.some(t=>t.active));assert.ok(pool.filter(t=>t.active).length<=10);
 raid.plane=null;c.updateEnemyBomberInterception(raid,.7);assert.ok(pool.every(t=>!t.active));assert.ok(raid.fighter);
});
test('fighter arrival starts 0.6 seconds into the bomber pass',()=>{
 const s=debugHarness(0),c=s.c;run(s,30);const raid=c.enemyBomberRaid();assert.equal(raid.plane.intercept,true);
 run(s,.59,.01);assert.equal(raid.fighter,null);assert.equal(s.sounds.includes('jetFlying'),false);run(s,.02,.01);assert.ok(raid.fighter);assert.equal(s.sounds.includes('jetFlying'),false);
 const delay=raid.fighter.jetSeDelay;run(s,delay-.01,.005);assert.equal(s.sounds.includes('jetFlying'),false);
 c.state='paused';run(s,1);assert.equal(s.sounds.includes('jetFlying'),false);c.state='play';run(s,.011,.001);assert.equal(s.sounds.filter(x=>x==='jetFlying').length,1);
 run(s,2,.01);assert.equal(s.sounds.filter(x=>x==='jetFlying').length,1);
});

test('decisive raids recur and roll a fresh 50% interception chance',()=>{
 for(const roll of [.49,.5]){
  const s=harness([.5,.5,roll]),c=s.c;
  c.zoneAt=()=>({n:'砂漠'});
  c.setupEnemyBomber(true);
  const raid=c.mission.enemyAirRaid;
  raid.fighterUsed=true;
  c.updateEnemyBomber(19);
  assert.equal(raid.phase,'idle');
  c.updateEnemyBomber(1);
  assert.equal(raid.phase,'warning');
  c.updateEnemyBomber(5);
  assert.equal(raid.plane.intercept,roll<.5);
  raid.plane.y=raid.plane.endY;raid.plane.drops=25;
  c.updateEnemyBomber(.01);
  assert.equal(raid.phase,'idle');
  assert.ok(raid.nextPassT>=19.99&&raid.nextPassT<=30);
 }
});
