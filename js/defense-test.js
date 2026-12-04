// Developer-only prototype. Indoor scenery/navigation and ordinary combat remain shared.
const DEFENSE_TEST_STAGE={id:'defenseTest',name:'防衛（中級）',target:'大型発電機を3分防衛'};
const DEFENSE_PREP_SECONDS=30,DEFENSE_SECONDS=180,DEFENSE_GENERATOR_HP=120;
let defenseState=null;
function isDefenseTest(){return defenseTest&&stageMode==='indoor'&&!!defenseState;}
function defenseCutWall(c,gap){
 if(!ov2(c,gap,0))return[c];
 const out=[];
 if(c.x<gap.x)out.push({...c,w:gap.x-c.x});
 if(c.x+c.w>gap.x+gap.w)out.push({...c,x:gap.x+gap.w,w:c.x+c.w-gap.x-gap.w});
 if(c.y<gap.y)out.push({...c,x:Math.max(c.x,gap.x),w:Math.min(c.x+c.w,gap.x+gap.w)-Math.max(c.x,gap.x),h:gap.y-c.y});
 if(c.y+c.h>gap.y+gap.h)out.push({...c,x:Math.max(c.x,gap.x),y:gap.y+gap.h,w:Math.min(c.x+c.w,gap.x+gap.w)-Math.max(c.x,gap.x),h:c.y+c.h-gap.y-gap.h});
 return out.filter(q=>q.w>0&&q.h>0);
}
function setupDefenseWorld(){
 const w=indoorWorld,f=w.floors[0],fp=f.footprint;
 // Keep the existing 1F room/corridor plan. Remove stairs and all default patrols.
 covers=covers.filter(c=>!c.indoorStairWall&&!w.exterior.includes(c));
 f.stairs=[];f.stair=null;f.stairObstacle=null;f.stairObstacles=[];f.guards=[];f.postGuards=[];
 humans=[];enemyDogs=[];cars=[];etanks=[];items=[];objects=[];w.intel=[];w.exterior=[];roadBands=[];
 w.exits=[];w.exit=null;w.emergency=null;
 // Three fresh, separated north/south entrances. Seal the former outside doors first.
 f.doors=f.doors.filter(d=>{if(!d.outer)return true;covers=covers.filter(c=>c!==d.cover);return false;});
 const fixedGenerator=f.props.find(q=>q.propKind==='generator'||q.propArt==='generator');
 const candidates=[];
 for(const side of [-1,1])for(let col=0;col<5;col++)candidates.push({x:fp.x+(col+.5)*fp.w/5,y:side<0?fp.y:fp.y+fp.h,side,w:82});
 indoorShuffle(candidates,R);const gates=[];
 for(const q of candidates)if(gates.every(g=>D(g,q)>fp.w/5*.9)&&(!fixedGenerator||!ov2({x:q.x-50,y:q.side<0?q.y:q.y-155,w:100,h:155},fixedGenerator,12))){gates.push(q);if(gates.length===3)break;}
 const perimeter=[{x:fp.x-8,y:fp.y-8,w:fp.w+16,h:16},{x:fp.x-8,y:fp.y+fp.h-8,w:fp.w+16,h:16},
  {x:fp.x-8,y:fp.y,w:16,h:fp.h},{x:fp.x+fp.w-8,y:fp.y,w:16,h:fp.h}];
 covers.push(...perimeter.map(q=>({...q,kd:1,indoorWall:true,hp:999999})));
 for(const gate of gates){const gap={x:gate.x-41,y:gate.y-35,w:82,h:70};covers=covers.flatMap(c=>c.indoorWall||c.indoorWindow?defenseCutWall(c,gap):[c]);}
 for(const gate of gates){const passage={x:gate.x-50,y:gate.side<0?gate.y:gate.y-120,w:100,h:120};covers=covers.filter(c=>!c.indoorProp||c===fixedGenerator||!ov2(c,passage,8));}
 f.props=f.props.filter(c=>covers.includes(c));
 f.openings=gates;f.entrances=gates.map(q=>({x:q.x,y:q.y}));f.entrance=f.entrances[0];f.emergency=null;
 // Use a real indoor generator and its existing transparent artwork/collision.
 let generator=f.props.find(q=>q.propKind==='generator'||q.propArt==='generator');
 if(!generator){
  const tile=f.rooms.find(q=>q.tiles.length)?.tiles[0]||f.corridors[0];
  generator={x:tile.x+tile.w/2-76,y:tile.y+tile.h/2-50,w:152,h:100,kd:1,indoorProp:true,propKind:'generator',propArt:'generator',hp:999999};
  covers=covers.filter(q=>!q.indoorProp||!ov2(q,generator,22));f.props=f.props.filter(q=>covers.includes(q));covers.push(generator);f.props.push(generator);
 }
 generator.defenseGenerator=true;
 defenseState={phase:'prepare',prep:DEFENSE_PREP_SECONDS,remaining:DEFENSE_SECONDS,hp:DEFENSE_GENERATOR_HP,maxHp:DEFENSE_GENERATOR_HP,
  generator,gates,spawnT:0,waves:0,selection:null,stock:{crate:8,barrel:8,turret:3}};
 rebuildSpatialGrid();indoorRefreshDamagedNavigation(fp.x+fp.w/2,fp.y+fp.h/2,Math.max(fp.w,fp.h));
 const start=indoorGridSafePoint(f.navigation.grid,{x:generator.x+generator.w+45,y:generator.y+generator.h/2});
 p.x=start.x;p.y=start.y;p.body=p.ang=-Math.PI/2;
 scoreStats.stage='defenseTest';scoreStats.debugUsed=true;scoreStats.objectiveTotal=1;scoreStats.documentTotal=0;scoreStats.startY=p.y;
 clearInfiltrationRenderCache();captureBuildingGroundMarks();
 say('準備30秒：右のアイコンを選び、床をタップして防衛設備を配置');
}
function setupDefenseMission(){mission={index:0,points:[],progress:0,defense:true};}
function defenseFinish(success){
 if(!isDefenseTest()||defenseState.phase==='ended')return;
 defenseState.phase='ended';defenseState.selection=null;for(const key in keys)keys[key]=false;bombReq=false;skillReq=false;interact=false;shake=0;
 state=success?'succeeded':'failed';successFrameDrawn=false;failureFrameDrawn=false;
 scoreStats.objectiveProgress=success?1:Math.max(0,1-defenseState.remaining/DEFENSE_SECONDS);
 finalizeScore(success);sfx(success?'win':'lose');syncDefensePlacement();
}
function damageDefenseGenerator(amount){
 if(!isDefenseTest()||defenseState.phase!=='defend'||state!=='play')return;
 defenseState.hp=Math.max(0,defenseState.hp-amount);
 if(defenseState.hp<=0){const q=defenseState.generator;burst(q.x+q.w/2,q.y+q.h/2,36,'#ff9850',180);say('大型発電機が破壊された');defenseFinish(false);}
}
function defensePlace(kind,x,y){
 const d=defenseState;if(!isDefenseTest()||state!=='play'||d.phase!=='prepare'||!Object.hasOwn(d.stock,kind)||d.stock[kind]<=0)return false;
 const f=indoorWorld.floors[0].footprint,size=kind==='turret'?66:kind==='barrel'?BARREL_SIZE:CRATE_W;
 const rect={x:x-size/2,y:y-size/2,w:size,h:kind==='crate'?CRATE_H:size},radius=Math.max(rect.w,rect.h)/2+8;
 if(rect.x<f.x+12||rect.x+rect.w>f.x+f.w-12||rect.y<f.y+12||rect.y+rect.h>f.y+f.h-12||
  hitsM(x,y,radius)||D({x,y},p)<radius+18||d.gates.some(q=>D(q,{x,y})<100)||cars.some(v=>D(v,{x,y})<radius+45)){
  say('ここには配置できない');return false;
 }
 if(kind==='turret')cars.push({...makeGunTower({x,y}),defenseFriendly:true,defenseScanT:0,defenseShotT:0});
 else objects.push({...rect,kind,mgHits:0,indoorExplosive:true});
 d.stock[kind]--;rebuildSpatialGrid();indoorRefreshDamagedNavigation(x,y,radius+20);burst(x,y,8,'#c6c9c5',75);sfx('build');syncDefensePlacement();return true;
}
function defenseSpawnWave(){
 const d=defenseState;if(d.phase!=='defend')return;
 // Hard cap limits path searches and rendering on phones; blocked gates defer arrivals.
 const live=humans.filter(h=>h.alive);if(live.length>=24)return;
 for(const gate of d.gates){
  if(humans.filter(h=>h.alive).length>=24)break;
  const spot={x:gate.x,y:gate.y+gate.side*24};
  if(hitsC(spot.x,spot.y,9)||humans.some(h=>h.alive&&D(h,spot)<28))continue;
  humans.push({...spot,alive:true,elite:false,commander:null,st:0,sus:0,lost:0,cd:1,burstLeft:0,face:-gate.side*Math.PI/2,
   path:[],wi:0,dir:1,loop:false,stk:0,target:null,indoorFloor:1,defenseRaider:true,defenseGate:gate,defenseEntering:true,
   defenseMove:{},defenseMode:'制圧',bu:true,chatCooldown:99999});
 }
 indoorWorld.floors[0].guards=humans;d.waves++;
}
function updateDefenseTurrets(dt){
 for(const v of cars)if(v.defenseFriendly&&!v.destroyed&&p.tank!==v&&partner?.vehicle!==v){
  v.defenseScanT-=dt;v.defenseShotT=Math.max(0,v.defenseShotT-dt);
  if(v.defenseScanT<=0){v.defenseScanT=.25;v.defenseTarget=humans.filter(h=>h.alive&&!h.defenseEntering&&!(h.stun>0)&&D(h,v)<320&&los(v,h)).sort((a,b)=>D(a,v)-D(b,v))[0]||null;}
  const h=v.defenseTarget;if(!h?.alive||v.v<=0||D(h,v)>340||!los(v,h)){v.spinActive=false;v.spinTime=0;continue;}
  v.aim=Math.atan2(h.y-v.y,h.x-v.x);if(!updateGunTowerSpin(v,dt,true))continue;
  if(v.defenseShotT<=0){v.defenseShotT=.18;v.v--;fire(v.x,v.y,v.aim,'ally','v',600,340);v.gunT=.08;}
 }
}
function updateDefenseMission(dt){
 if(!isDefenseTest()||state!=='play')return;
 const d=defenseState,fp=indoorWorld.floors[0].footprint;
 indoorClampToFloor(p,fp,p.tank?24:10);updateInfiltrationDoors(dt);
 if(d.phase==='prepare'){
  const elapsed=Math.min(dt,d.prep);d.prep=Math.max(0,d.prep-dt);
  if(d.prep>1e-9){syncDefensePlacement();return;}
  d.prep=0;d.phase='defend';d.selection=null;d.spawnT=6;defenseSpawnWave();say('敵の侵攻開始！3分間、発電機を守れ');
  dt=Math.max(0,dt-elapsed);
 }
 if(d.phase!=='defend')return;
 d.remaining=Math.max(0,d.remaining-dt);
 if(d.hp<=0){defenseFinish(false);return;}
 if(d.remaining<=1e-9){d.remaining=0;defenseFinish(true);return;}
 d.spawnT-=dt;if(d.spawnT<=0){d.spawnT=6;defenseSpawnWave();}
 updateDefenseTurrets(dt);syncDefensePlacement();
}
function defenseGeneratorPoint(h){
 const q=defenseState.generator,c={x:q.x+q.w/2,y:q.y+q.h/2};
 const dx=h.x-c.x,dy=h.y-c.y,k=Math.max(Math.abs(dx)/(q.w/2+3),Math.abs(dy)/(q.h/2+3),.001);
 return{x:c.x+dx/k,y:c.y+dy/k};
}
function updateDefenseRaider(h,dt){
 if(!isDefenseTest()||!h.defenseRaider)return false;
 const d=defenseState;if(d.phase!=='defend'){h.modeFrozen=true;return true;}
 if(h.defenseEntering){
  const gate=h.defenseGate;h.defenseMode='制圧';h.face=-gate.side*Math.PI/2;
  mv(h,0,-gate.side*72*dt,8);
  if(gate.side*(h.y-gate.y)<-30)h.defenseEntering=false;
  return true;
 }
 // Shared destruction-stage detection, target selection and memory duration.
 const found=findDetectedTarget(h,h.face);
 if(found)enterHumanFound(h,found.key,.5);
 let target=targetObj(h.target);
 if(h.st&&(!target||!found&&((h.lost-=dt)<=0||D(h,target)>detectDropRange(h.target)))){
  h.st=0;h.target=null;h.foundPause=0;h.sharePause=0;target=null;pauseAfterEnemyDetection(h);h.defenseMove={};
 }
 h.cd=Math.max(0,h.cd-dt);
 if(h.st&&target){
  h.defenseMode='発見';h.face=Math.atan2(target.y-h.y,target.x-h.x);
  if(h.foundPause>0){h.foundPause=Math.max(0,h.foundPause-dt);return true;}
  if(D(h,target)>110)indoorMoveGuardTo(h,target,dt,95,h.defenseMove);
  if(D(h,target)<150&&cachedLos(h,target)&&h.cd<=0)defenseEnemyShot(h,h.face,150);
  return true;
 }
 if(enemyModePaused(h,dt)){h.defenseMode='制圧';return true;}
 const edge=defenseGeneratorPoint(h),q=d.generator,center={x:q.x+q.w/2,y:q.y+q.h/2};
 if(D(h,edge)<240&&los(h,edge)){
  h.defenseMode='破壊';h.face=Math.atan2(center.y-h.y,center.x-h.x);
  if(h.cd<=0)defenseEnemyShot(h,h.face,360);
 }else{
  h.defenseMode='制圧';
  h.defensePlanT=(h.defensePlanT||0)-dt;
  if(h.defensePlanT<=0){h.defensePlanT=1;h.defenseGoal=indoorGridSafePoint(indoorWorld.floors[0].navigation.grid,edge);}
  indoorMoveGuardTo(h,h.defenseGoal||edge,dt,72,h.defenseMove);
 }
 return true;
}
function defenseEnemyShot(h,angle,range){
 if(!(h.burstLeft>0))h.burstLeft=3;h.characterShotAt=performance.now();
 fire(h.x,h.y,angle+(R()-.5)*.1,'e','r',330,range);h.burstLeft--;h.cd=h.burstLeft>0?.14:2;
}
function syncDefensePlacement(){
 const panel=document.getElementById('defensePlacement');if(!panel)return;
 const visible=isDefenseTest()&&defenseState.phase==='prepare'&&state==='play';panel.hidden=!visible;
 if(!visible)return;
 for(const kind of ['crate','barrel','turret']){const b=document.getElementById('defensePlace_'+kind);b.setAttribute('aria-pressed',String(defenseState.selection===kind));b.disabled=defenseState.stock[kind]<=0;document.getElementById('defenseStock_'+kind).textContent=defenseState.stock[kind];}
}
function drawDefenseMission(){
 syncDefensePlacement();const hud=document.getElementById('missionHud');if(hud)hud.style.display='none';
 if(!isDefenseTest()||!['play','paused'].includes(state))return;
 const d=defenseState;g.save();g.setTransform(1,0,0,1,0,0);g.textAlign='center';
 g.font='bold 17px system-ui';g.fillStyle='rgba(15,25,20,.88)';g.fillRect(W/2-145,58,290,64);
 g.fillStyle='#ffe2a4';g.fillText(d.phase==='prepare'?'侵攻まで '+Math.ceil(d.prep)+'秒': '防衛 残り '+Math.floor(Math.ceil(d.remaining)/60)+':'+String(Math.ceil(d.remaining)%60).padStart(2,'0'),W/2,81);
 g.font='13px system-ui';g.fillStyle='#fff';g.fillText('大型発電機 '+d.hp+' / '+d.maxHp,W/2,102);
 const q=d.generator,x=q.x+q.w/2-camX,y=q.y-cam-18;
 g.fillStyle='#17241c';g.fillRect(x-58,y,116,9);g.fillStyle=d.hp<30?'#ef645b':'#9ed16c';g.fillRect(x-56,y+2,112*d.hp/d.maxHp,5);
 g.font='bold 13px system-ui';g.fillStyle='#ffe2a4';g.fillText('防衛対象',x,y-7);
 for(const [i,gate] of d.gates.entries()){g.fillStyle='#ffb27e';g.fillText('入口'+(i+1),gate.x-camX,gate.y-cam-gate.side*28);}
 g.restore();
}
for(const kind of ['crate','barrel','turret'])document.getElementById('defensePlace_'+kind).addEventListener('click',()=>{
 if(!isDefenseTest()||state!=='play'||defenseState.phase!=='prepare')return;
 defenseState.selection=defenseState.selection===kind?null:kind;syncDefensePlacement();
 say(defenseState.selection?'床をタップして配置（同じアイコンで解除）':'配置を解除');
});
cv.addEventListener('pointerdown',event=>{
 if(!isDefenseTest()||state!=='play'||defenseState.phase!=='prepare'||!defenseState.selection)return;
 event.preventDefault();event.stopImmediatePropagation();const rect=cv.getBoundingClientRect();
 defensePlace(defenseState.selection,(event.clientX-rect.left)*W/rect.width+camX,(event.clientY-rect.top)*H/rect.height+cam);
},{capture:true});
