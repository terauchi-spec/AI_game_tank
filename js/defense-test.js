// Developer-only prototype. Indoor scenery/navigation and ordinary combat remain shared.
const DEFENSE_TEST_STAGE={id:'defenseTest',name:'防衛（中級）',target:'大型発電機を3分防衛'};
const DEFENSE_BEGINNER_STAGE={id:'defenseBeginner',name:'防衛（初級）',target:'兵器生産ラインを3分防衛'};
const DEFENSE_SECONDS=180,DEFENSE_GENERATOR_HP=100;
const DEFENSE_LINE_WIDTH=420,DEFENSE_LINE_HEIGHT=210;
const DEFENSE_TURRET_SCAN_RANGE=384,DEFENSE_TURRET_FIRE_RANGE=408,DEFENSE_TURRET_HALF_ARC=31.5*Math.PI/180;
let defenseState=null,defenseSmokeSprite=null;
// Dimensions from the previous layout are used only to calculate its 50% furniture budget.
const DEFENSE_REFERENCE_FURNITURE=['ultra_freezer','centrifuge','incubator','wash_station','transport_container','cooling_unit'];
function isDefenseBeginner(){return defenseTest&&defenseBeginner&&stageMode==='indoor';}
function isDefenseTest(){return defenseTest&&(stageMode==='indoor'||stageMode==='defenseAdvanced')&&!!defenseState;}
function defenseCutWall(c,gap){
 if(!ov2(c,gap,0))return[c];
 const out=[];
 if(c.x<gap.x)out.push({...c,w:gap.x-c.x});
 if(c.x+c.w>gap.x+gap.w)out.push({...c,x:gap.x+gap.w,w:c.x+c.w-gap.x-gap.w});
 if(c.y<gap.y)out.push({...c,x:Math.max(c.x,gap.x),w:Math.min(c.x+c.w,gap.x+gap.w)-Math.max(c.x,gap.x),h:gap.y-c.y});
 if(c.y+c.h>gap.y+gap.h)out.push({...c,x:Math.max(c.x,gap.x),y:gap.y+gap.h,w:Math.min(c.x+c.w,gap.x+gap.w)-Math.max(c.x,gap.x),h:c.y+c.h-gap.y-gap.h});
 return out.filter(q=>q.w>0&&q.h>0);
}
function defenseBeginnerSupplyRoom(f,gate){
 const nav=f.navigation,start=indoorGuardCell(nav,{x:gate.x,y:gate.y-gate.side*24});
 const distances=Array(35).fill(Infinity),queue=[start];distances[start]=0;
 for(let at=0;at<queue.length;at++)for(const next of nav.neighbors[queue[at]])if(!Number.isFinite(distances[next])){
  distances[next]=distances[queue[at]]+1;queue.push(next);
 }
 const candidates=f.rooms.some(r=>r.defenseSupplyRoom)?f.rooms.filter(r=>r.defenseSupplyRoom):f.rooms;
 const ranked=candidates.map(room=>({room,distance:Math.min(...room.tiles.map(t=>distances[indoorGuardCell(nav,{x:t.x+t.w/2,y:t.y+t.h/2})]))}))
  .filter(q=>Number.isFinite(q.distance)).sort((a,b)=>b.distance-a.distance||b.room.y-a.room.y||b.room.w*b.room.h-a.room.w*a.room.h);
 for(const {room} of ranked){
  let best=null;
  // Fit in the actual tile union, keeping a walking margin and the original 2:1 artwork ratio.
  const centers=[{x:room.x+room.w/2,y:room.y+room.h/2},...room.tiles.map(t=>({x:t.x+t.w/2,y:t.y+t.h/2}))];
  for(const center of centers){
   let lo=0,hi=1;
   for(let i=0;i<16;i++){
    const scale=(lo+hi)/2,w=DEFENSE_LINE_WIDTH*scale+80,h=DEFENSE_LINE_HEIGHT*scale+80,x=center.x-w/2,y=center.y-h/2;
    const area=room.tiles.reduce((sum,t)=>sum+Math.max(0,Math.min(x+w,t.x+t.w)-Math.max(x,t.x))*Math.max(0,Math.min(y+h,t.y+t.h)-Math.max(y,t.y)),0);
    if(area>=w*h-1e-6)lo=scale;else hi=scale;
   }
   if(!best||lo>best.scale)best={room,center,scale:lo,rect:{x:center.x-DEFENSE_LINE_WIDTH*lo/2,y:center.y-DEFENSE_LINE_HEIGHT*lo/2,w:DEFENSE_LINE_WIDTH*lo,h:DEFENSE_LINE_HEIGHT*lo}};
  }
  if(best?.scale>.1)return best;
 }
 throw Error('防衛初級：入口から離れた生産室を配置できません');
}
// Place original-size artwork once. Never shrink furniture to fit the smaller floor.
function setupDefenseNativeFurniture(f,entranceSpace){
 const props=f.props.filter(q=>!q.defenseGenerator);
 const sizes=q=>{if(q.defenseLabFurniture)return laboratoryPropSize(q.propArt);const length=INDOOR_PROP_LENGTH[q.propArt]||(q.propArt==='bed'?104:q.propArt==='container'?140:70),aspect=INDOOR_PROP_ASPECT[q.propArt];
  return q.w>q.h?{w:length,h:length*aspect}:{w:length*aspect,h:length};};
 let wallPlacement=false;
 const goal=f.props.find(q=>q.defenseGenerator);
 const goalSpace={x:goal.x-120,y:goal.y-120,w:goal.w+240,h:goal.h+240};
 const pending=new Set(props);covers=covers.filter(q=>!pending.has(q));f.props=f.props.filter(q=>!pending.has(q));
 props.sort((a,b)=>{const x=sizes(a),y=sizes(b);return y.w*y.h-x.w*x.h;});
 const place=(q,checkRoute=false)=>{
  const room=f.rooms.find(r=>r.id===q.roomId);if(!room)return false;
  const {w,h}=sizes(q);if(!Number.isFinite(w*h))return false;
  const points=[];
  if(wallPlacement){
   // Follow actual wall segments, including partitions, rather than invisible tile edges.
   for(const wall of covers)if(wall.indoorWall){
    if(wall.w>=wall.h){
     const left=Math.max(room.x+12,wall.x),right=Math.min(room.x+room.w-12,wall.x+wall.w);
     for(let x=left;x+w<=right;x+=w+14)for(const y of [wall.y-h-10,wall.y+wall.h+10])points.push({x,y});
    }else{
     const top=Math.max(room.y+12,wall.y),bottom=Math.min(room.y+room.h-12,wall.y+wall.h);
     for(let y=top;y+h<=bottom;y+=h+14)for(const x of [wall.x-w-10,wall.x+wall.w+10])points.push({x,y});
    }
   }
  }else{
   points.push({x:q.x+q.w/2-w/2,y:q.y+q.h/2-h/2});
   for(const t of room.tiles)for(const [u,v] of [[0,0],[1,0],[0,1],[1,1],[.5,.5]])points.push({x:t.x+14+u*(t.w-w-28),y:t.y+14+v*(t.h-h-28)});
  }
  const spot=points.find(p=>{
   const rect={...p,w,h},pad={x:p.x-8,y:p.y-8,w:w+16,h:h+16};
   const area=room.tiles.reduce((sum,t)=>sum+Math.max(0,Math.min(pad.x+pad.w,t.x+t.w)-Math.max(pad.x,t.x))*Math.max(0,Math.min(pad.y+pad.h,t.y+t.h)-Math.max(pad.y,t.y)),0);
   return area>=pad.w*pad.h-1e-5&&(!wallPlacement||!ov2(rect,goalSpace,0))&&!ov2(rect,entranceSpace,8)&&!covers.some(c=>ov2(rect,c,8))&&(!checkRoute||connected(rect));
  });
  if(!spot)return false;
  Object.assign(q,spot,{w,h});covers.push(q);f.props.push(q);return true; };
 for(const q of props)place(q);
 // A bounded occupancy test runs only during setup, keeping every room and doorway reachable.
 rebuildSpatialGrid();indoorRefreshDamagedNavigation(f.footprint.x+f.footprint.w/2,f.footprint.y+f.footprint.h/2,Math.max(f.footprint.w,f.footprint.h));
 const grid=f.navigation.grid,seen=new Uint8Array(grid.solid.length),queue=new Int32Array(grid.solid.length);
 const connected=rect=>{
  const changed=[],x0=Math.max(0,Math.ceil((rect.x-10-grid.x)/grid.step-.5)),x1=Math.min(grid.cols-1,Math.floor((rect.x+rect.w+10-grid.x)/grid.step-.5)),
   y0=Math.max(0,Math.ceil((rect.y-10-grid.y)/grid.step-.5)),y1=Math.min(grid.rows-1,Math.floor((rect.y+rect.h+10-grid.y)/grid.step-.5));
  for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){const id=y*grid.cols+x;if(!grid.solid[id]){grid.solid[id]=1;changed.push(id);}}
  seen.fill(0);let head=0,tail=1;
  const gate=f.openings[0],start=indoorGridPoint(grid,indoorGridSafePoint(grid,{x:gate.x,y:gate.y-gate.side*48}));queue[0]=start;seen[start]=1;
  while(head<tail){const id=queue[head++],x=id%grid.cols,y=Math.floor(id/grid.cols);for(const next of [x?id-1:-1,x+1<grid.cols?id+1:-1,y?id-grid.cols:-1,y+1<grid.rows?id+grid.cols:-1])if(next>=0&&!seen[next]&&!grid.solid[next]){seen[next]=1;queue[tail++]=next;}}
  const reachable=q=>seen[indoorGridPoint(grid,indoorGridSafePoint(grid,q))];
  const ok=f.rooms.every(r=>r.tiles.some(t=>reachable({x:t.x+t.w/2,y:t.y+t.h/2})))&&f.doors.every(d=>
   reachable({x:d.x+(d.vertical?32:0),y:d.y+(d.vertical?0:32)})&&reachable({x:d.x-(d.vertical?32:0),y:d.y-(d.vertical?0:32)}));
  if(!ok)for(const id of changed)grid.solid[id]=0;
  return ok;
 };
 const common=['cabinet','personal_lockers','desk','shelf','weapon_rack','equipment','container','operations_table','server_rack'];
 for(const room of f.rooms){
  const target=Math.min(16,Math.max(6,Math.ceil(room.size*.7)));let count=f.props.filter(q=>q.roomId===room.id&&!q.defenseGenerator).length;
  for(let attempt=0;attempt<target*3&&count<target&&f.props.length<41;attempt++){
   const lab=attempt%3===0,kind=lab?DEFENSE_REFERENCE_FURNITURE[(room.id+Math.floor(attempt/3))%DEFENSE_REFERENCE_FURNITURE.length]:common[(room.id+attempt)%common.length];
   const tile=room.tiles[attempt%room.tiles.length];
   const q={x:tile.x+14,y:tile.y+14,w:1,h:2,kd:1,indoorProp:true,propKind:'roomSupport',propArt:kind,propZone:'room',roomId:room.id,purpose:room.purpose,hp:999999,...(lab?{defenseLabFurniture:true}:{})};
   if(place(q,true))count++;
  }
 }

 // Count the previous plan once, then replace it with half as many standard infiltration props.
 const reference=f.props.filter(q=>!q.defenseGenerator),budget=Math.round(reference.length*.5),remove=new Set(reference);
 f.defenseFurnitureReferenceCount=reference.length;f.defenseFurnitureTargetCount=budget;
 covers=covers.filter(q=>!remove.has(q));f.props=f.props.filter(q=>!remove.has(q));
 rebuildSpatialGrid();indoorRefreshDamagedNavigation(f.footprint.x+f.footprint.w/2,f.footprint.y+f.footprint.h/2,Math.max(f.footprint.w,f.footprint.h));
 wallPlacement=true;
 let placed=0;
 for(let pass=0;pass<Math.max(12,budget*2)&&placed<budget;pass++)for(const room of f.rooms){
  if(placed>=budget)break;
  const kind=common[(room.id+pass)%common.length];
  const q={x:room.x,y:room.y,w:1,h:2,kd:1,indoorProp:true,propKind:'roomSupport',propArt:kind,propZone:'room',roomId:room.id,purpose:room.purpose,hp:999999};
  if(place(q,true)||place({...q,w:2,h:1},true))placed++;
 }

}
function setupDefenseWorld(){
 const beginner=isDefenseBeginner();
 loadDefenseTurretArt();
 const w=indoorWorld,f=w.floors[0],fp=f.footprint;
 // Expand the playable stage, without scaling or moving the building.
 WW=Math.round(960*1.05);
 const stageHeight=fp.h/(beginner?.6:1)+INDOOR_FORECOURT_DEPTH*2;
 const outdoorDepth=(INDOOR_FORECOURT_DEPTH+stageHeight*.025)*.5*(beginner?.6:1);
 const outdoorBounds={left:0,right:WW,top:fp.y-outdoorDepth,bottom:fp.y+fp.h+outdoorDepth};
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
 // Select any three candidates; a single side may contain all entrances.
 for(const q of candidates)if(gates.every(g=>D(g,q)>fp.w/5*.9)&&(!fixedGenerator||!ov2({x:q.x-50,y:q.side<0?q.y:q.y-155,w:100,h:155},fixedGenerator,12))){gates.push(q);if(gates.length===3)break;}
 // Select one broad entrance; the generated rooms share the same orientation.
 if(beginner){const side=w.defenseEntranceSide;gates.splice(0,gates.length,{x:fp.x+fp.w/2,y:side<0?fp.y:fp.y+fp.h,side,w:82*3});}
 // Reserve a visible wall section between each window and the new entrances.
 // The replacement perimeter below seals removed windows without changing the gates.
 f.windows=f.windows.filter(q=>{
  const halfW=q.vertical?13:33,halfH=q.vertical?30:20;
  const rect={x:q.x-halfW,y:q.y-halfH,w:halfW*2,h:halfH*2};
  return !gates.some(g=>ov2(rect,{x:g.x-g.w/2,y:g.y-35,w:g.w,h:70},32));
 });
 const retainedWindows=new Set(f.windows);
 covers=covers.filter(c=>!c.indoorWindow||retainedWindows.has(c.window));
 // Replace the generated outer walls, rather than layering a second perimeter.
 const onX=(c,x)=>Math.abs(c.x+c.w/2-x)<.01,onY=(c,y)=>Math.abs(c.y+c.h/2-y)<.01;
 const horizontal=covers.find(c=>c.indoorWall&&onY(c,fp.y));
 const vertical=covers.find(c=>c.indoorWall&&onX(c,fp.x));
 const ht=horizontal?.h||16,vt=vertical?.w||16;
 covers=covers.filter(c=>!c.indoorWall||!(onX(c,fp.x)||onX(c,fp.x+fp.w)||onY(c,fp.y)||onY(c,fp.y+fp.h)));
 const perimeter=[{x:fp.x-vt/2,y:fp.y-ht/2,w:fp.w+vt,h:ht},{x:fp.x-vt/2,y:fp.y+fp.h-ht/2,w:fp.w+vt,h:ht},
  {x:fp.x-vt/2,y:fp.y+ht/2,w:vt,h:fp.h-ht},{x:fp.x+fp.w-vt/2,y:fp.y+ht/2,w:vt,h:fp.h-ht}];
 covers.push(...perimeter.map(q=>({...q,kd:1,indoorWall:true,defensePerimeter:true,hp:999999})));
 for(const gate of gates){const gap={x:gate.x-gate.w/2,y:gate.y-35,w:gate.w,h:70};covers=covers.flatMap(c=>c.indoorWall||c.indoorWindow?defenseCutWall(c,gap):[c]);}
 const entranceSpace=beginner?{x:f.navigation.columnEdges[1],y:gates[0].side<0?fp.y+12:f.navigation.rowEdges[5]+28,w:f.navigation.columnEdges[4]-f.navigation.columnEdges[1],h:f.navigation.rowEdges[2]-fp.y-40}:null;
 for(const gate of gates){const passage=entranceSpace||{x:gate.x-(gate.w+18)/2,y:gate.side<0?gate.y:gate.y-120,w:gate.w+18,h:120};covers=covers.filter(c=>!c.indoorProp||c===fixedGenerator||!ov2(c,passage,8));}
 f.props=f.props.filter(c=>covers.includes(c));
 f.openings=gates;f.entrances=gates.map(q=>({x:q.x,y:q.y}));f.entrance=f.entrances[0];f.emergency=null;
 const entranceRoom=beginner?f.rooms[0]:null;if(entranceRoom)entranceRoom.name='エントランス';
 // Intermediate defense reserves the central generator room; beginner uses the rear room.
 const supply=beginner?defenseBeginnerSupplyRoom(f,gates[0]):null;
 const center=supply?.center||{x:fp.x+fp.w/2,y:fp.y+fp.h/2};
 const room=supply?.room||f.rooms.find(r=>r.tiles.some(t=>center.x>=t.x&&center.x<t.x+t.w&&center.y>=t.y&&center.y<t.y+t.h));
 if(!room)throw Error('防衛ステージ：中央の発電室がありません');
 room.name=beginner?'生産室':'発電室';room.purpose=beginner?'operations':'utilities';
 const original=f.props.find(q=>q.propKind==='generator'||q.propArt==='generator');
 const originalWidth=INDOOR_PROP_LENGTH.generator*INDOOR_PROP_ASPECT.generator;
 const originalHeight=INDOOR_PROP_LENGTH.generator;
 const generator={...(original||{}),x:center.x-originalWidth,y:center.y-originalHeight,w:originalWidth*2,h:originalHeight*2,
  kd:1,indoorProp:true,propKind:'generator',propArt:'generator',propZone:'room',roomId:room.id,purpose:'utilities',hp:999999,defenseGenerator:true};
 if(beginner)Object.assign(generator,{...supply.rect,propKind:'defense_production_line',propArt:'defense_production_line',purpose:'operations',defenseProductionLine:true,noMovementCollision:false});
 if(beginner)indoorPropImage('defense_production_line');
 const margin={x:generator.x-24,y:generator.y-24,w:generator.w+48,h:generator.h+48};
 if(!beginner&&![margin,{x:margin.x+margin.w,y:margin.y+margin.h,w:0,h:0}].every(q=>room.tiles.some(t=>q.x>=t.x&&q.x<=t.x+t.w&&q.y>=t.y&&q.y<=t.y+t.h)))throw Error('防衛ステージ：発電機が中央の部屋に収まりません');
 covers=covers.filter(q=>!q.indoorProp||!ov2(q,room,0)&&q.propKind!=='generator'&&q.propArt!=='generator');
 f.props=f.props.filter(q=>covers.includes(q));covers.push(generator);f.props.push(generator);
 if(beginner)setupDefenseNativeFurniture(f,entranceSpace);

 defenseCancelPlanGesture();
 defenseState={beginner,...(beginner?{entranceSpace,entranceRoom}:{}),targetName:beginner?'兵器生産ライン':'大型発電機',outdoorBounds,smokeTime:0,phase:'prepare',planDirty:true,planZoom:1,planPanX:0,planPanY:0,deleteMode:false,remaining:DEFENSE_SECONDS,hp:DEFENSE_GENERATOR_HP,maxHp:DEFENSE_GENERATOR_HP,
  spawnCount:0,generator,generatorRoom:room,originalGeneratorSize:{w:originalWidth,h:originalHeight},gates,spawnT:0,waves:0,selection:null,facing:-Math.PI/2,stock:{crate:beginner?4:8,barrel:beginner?4:8,turret:beginner?1:5,ally:beginner?8:12,commander:beginner?2:4}};
 setupDefenseApproaches(f,room);
 setupDefenseOutdoorTrees(f,outdoorBounds,gates);
 rebuildSpatialGrid();indoorRefreshDamagedNavigation(fp.x+fp.w/2,fp.y+fp.h/2,Math.max(fp.w,fp.h));
 let start=indoorGridSafePoint(f.navigation.grid,{x:generator.x+generator.w+45,y:generator.y+generator.h/2});
 if(beginner){const clear=parachuteLandingSpot({x:start.x,landY:start.y,indoorFloor:1});if(!clear)throw Error('防衛初級：開始位置がありません');start=clear;}
 p.x=start.x;p.y=start.y;p.body=p.ang=beginner?gates[0].side*Math.PI/2:-Math.PI/2;
 scoreStats.stage=currentStageId();scoreStats.debugUsed=true;scoreStats.objectiveTotal=1;scoreStats.documentTotal=0;scoreStats.startY=p.y;
 clearInfiltrationRenderCache();captureBuildingGroundMarks();
 say('全体平面図で配置し、「準備完了」で侵攻開始');
}
// Sparse scenery, generated once. Reserve the entire spawn-to-entrance walking lanes.
function setupDefenseOutdoorTrees(f,bounds,gates){
 const fp=f.footprint,trees=[];
 let seed=2166136261;for(const g of gates)seed=Math.imul(seed^(g.x*1000|0)^(g.y*1000|0),16777619)>>>0;
 const random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
 for(const side of [-1,1]){
  const top=side<0?bounds.top:fp.y+fp.h,bottom=side<0?fp.y:bounds.bottom;
  let placed=0;
  for(let attempt=0;attempt<160&&placed<4;attempt++){
   const size=TREE_BOX*(.85+random()*.25),half=size/2;
   const cy=top+100+half+random()*Math.max(0,bottom-top-200-size),cx=48+half+random()*(WW-96-size);
   if(gates.some(g=>g.side===side&&Math.abs(cx-g.x)<Math.max(120,g.w/2)+size*.37+18))continue;
   if(trees.some(t=>Math.hypot(cx-t.x-t.w/2,cy-t.y-t.h/2)<145))continue;
   const tree={x:cx-half,y:cy-half,w:size,h:size,kd:6,indoorExterior:true,defenseOutdoorTree:true,hp:999999};
   trees.push(tree);placed++;
  }
 }
 covers.push(...trees);indoorWorld.exterior=trees;
}
function setupDefenseMission(){mission={index:0,points:[],progress:0,defense:true};}
function defenseFinish(success){
 if(!isDefenseTest()||defenseState.phase==='ended')return;
 defenseState.phase='ended';if(indoorWorld?.alarm)indoorWorld.alarm.active=false;defenseState.selection=null;for(const key in keys)keys[key]=false;bombReq=false;skillReq=false;interact=false;shake=0;
 state=success?'succeeded':'failed';successFrameDrawn=false;failureFrameDrawn=false;
 scoreStats.objectiveProgress=success?1:Math.max(0,1-defenseState.remaining/DEFENSE_SECONDS);
 finalizeScore(success);sfx(success?'win':'lose');syncDefensePlacement();
}
function damageDefenseGenerator(amount){
 if(!isDefenseTest()||defenseState.phase!=='defend'||state!=='play')return;
 if(!(amount>0))return;
 const d=defenseState;d.generatorHitCount=(d.generatorQuietT>0?d.generatorHitCount||0:0)+1;d.generatorQuietT=5;if(d.generatorHitCount>=2&&indoorWorld?.alarm)indoorWorld.alarm.active=true;
 defenseState.hp=Math.max(0,defenseState.hp-amount);
 if(defenseState.hp<=0)beginDefenseEnding(false);
}
function defensePlacementGeometry(kind,x,y){
 if(kind==='barrier')return{rect:{x:x-BARRIER_LONG/2,y:y-BARRIER_SHORT/2,w:BARRIER_LONG,h:BARRIER_SHORT},radius:BARRIER_LONG/2+8};
 const size=['ally','commander'].includes(kind)?22:kind==='gatling'?GUN_TOWER_TYPE.clearance*2:kind==='turret'?66:kind==='barrel'?BARREL_SIZE:CRATE_W;
 const rect={x:x-size/2,y:y-size/2,w:size,h:kind==='crate'?CRATE_H:size};
 return{rect,radius:Math.max(rect.w,rect.h)/2+8};
}
function defensePlacementValid(kind,x,y,ignore=null){
 const d=defenseState,f=indoorWorld.floors[0].footprint,{rect,radius}=defensePlacementGeometry(kind,x,y);
 if(kind==='barrier')return !!d.advanced&&defenseAdvancedBarrierValid(rect,ignore);
 return !(rect.x<f.x+12||rect.x+rect.w>f.x+f.w-12||rect.y<f.y+12||rect.y+rect.h>f.y+f.h-12||
 nearbyCovers(x,y,radius+6).some(c=>circleHitsCover(x,y,radius,c))||nearbyObjects(x,y,radius+6).some(o=>o!==ignore&&circleHitsObject(x,y,radius,o))||circleHitsBase(x,y,radius,true)||inWaterAt(x,y,radius)||
 D({x,y},p)<radius+18||d.gates.some(q=>d.beginner?Math.abs(x-q.x)<q.w/2+radius&&Math.abs(y-q.y)<100:D(q,{x,y})<100)||cars.some(v=>v!==ignore&&D(v,{x,y})<radius+45)||allies.some(a=>a!==ignore&&a.alive&&D(a,{x,y})<radius+16));
}
function defensePlace(kind,x,y,facing=defenseState?.facing){
 const d=defenseState;if(!isDefenseTest()||state!=='play'||d.phase!=='prepare'||!Object.hasOwn(d.stock,kind)||d.stock[kind]<=0)return false;
 const {rect,radius}=defensePlacementGeometry(kind,x,y);
 if(!defensePlacementValid(kind,x,y)){d.planNotice='ここには配置できません。壁・'+(d.beginner?'兵器生産ライン':'発電機')+'・入口・他の配置物から離してください';say('ここには配置できない');return false;}
 if(['ally','commander'].includes(kind))allies.push({x,y,id:++allySeq,alive:true,chute:0,shotCd:.2,burstLeft:3,face:facing,defenseFacing:facing,slot:(d.beginner?8:12)-d.stock.ally,speedScale:1,frontCommander:kind==='commander',defenseKind:kind,defenseHome:{x,y},defenseHp:3,defensePlaced:true});
 else if(kind==='barrier')covers.push({...rect,kd:7,defenseBarrier:true,defenseBarrierId:d.barrierSeq=(d.barrierSeq||0)+1,defensePlaced:true});
 else if(kind==='gatling')cars.push({...makeGunTower({x,y}),defenseGatling:true,defensePlaced:true,body:facing,aim:facing,defenseFacing:facing});
 else if(kind==='turret')cars.push({...makeGunTower({x,y}),t:{...GUN_TOWER_TYPE,vmax:40,range:DEFENSE_TURRET_FIRE_RANGE},v:40,defenseFriendly:true,body:facing,aim:facing,defenseFacing:facing,defenseBurstLeft:5,defenseRestT:0,defenseScanT:0,defenseShotT:0});
 else objects.push({...rect,kind,mgHits:0,indoorExplosive:true,defensePlaced:true});
 d.planNotice=null;d.stock[kind]--;if(d.stock[kind]===0)d.selection=null;d.planDirty=true;rebuildSpatialGrid();indoorRefreshDamagedNavigation(x,y,radius+20);burst(x,y,8,'#c6c9c5',75);sfx('build');say('配置しました。続けて配置するか、準備完了を押してください');syncDefensePlacement();return true;
}
function defenseWaveInterval(){return 6/defenseWaveScale()*(defenseState.beginner?1.75:1);}
function defenseWaveScale(){const elapsed=DEFENSE_SECONDS-defenseState.remaining;return elapsed>=120?2:elapsed>=60?1.5:1;}
function defenseSpawnWave(){
 const d=defenseState;if(d.phase!=='defend')return;
 // Hard cap limits path searches and rendering on phones; blocked gates defer arrivals.
 const cap=24*defenseWaveScale(),live=humans.filter(h=>h.alive);if(live.length>=cap)return;
 // Preserve beginner's two arrivals per wave while using the single entrance.
 const arrivals=d.beginner?2:d.gates.length,wave=[];
 for(let lane=0;lane<arrivals;lane++){
  const gate=d.gates[lane%d.gates.length];
  if(humans.filter(h=>h.alive).length>=cap)break;
  const bounds=d.outdoorBounds,entryOffset=0;let spot=null;
  for(let attempt=0;attempt<(d.beginner?8:1);attempt++){
   const candidate={x:d.beginner?24+R()*(WW-48):Math.max(24,Math.min(WW-24,gate.x+(R()-.5)*240)),y:gate.side<0?bounds.top+12:bounds.bottom-12};
   if(!hitsC(candidate.x,candidate.y,9)&&!humans.some(h=>h.alive&&D(h,candidate)<28)){spot=candidate;break;}
  }
  if(!spot)continue;
  const sequence=++d.spawnCount,elapsed=DEFENSE_SECONDS-d.remaining,shield=!d.beginner&&sequence%(elapsed>=60?3:5)===0,commander=defenseCommanderSpawn(elapsed,shield),elite=elapsed>=60&&!shield&&!commander&&sequence%4===0;
  humans.push({...spot,defenseShield:shield,defenseRoute:d.advanced?(gate.side<0?0:1):sequence%d.approaches.length,defenseRouteDone:false,alive:true,elite,commander:commander?'blue':null,st:0,sus:0,lost:0,cd:1,burstLeft:0,face:-gate.side*Math.PI/2,
   path:[],wi:0,dir:1,loop:false,stk:0,target:null,indoorFloor:1,defenseRaider:true,defenseGate:gate,...(d.beginner?{defenseGateOffset:entryOffset}:{}),defenseEntering:!d.advanced,
   defenseApproach:{x:gate.x,y:gate.y+gate.side*55},defenseMove:{},defenseMode:'制圧',bu:true,chatCooldown:99999});
  if(d.beginner)wave.push(humans[humans.length-1]);
 }
 // Preserve left-to-right order so arrivals never cross or queue behind the same entry lane.
 if(d.beginner)wave.sort((a,b)=>a.x-b.x).forEach((h,i)=>h.defenseGateOffset=(i?1:-1)*h.defenseGate.w/3);
 indoorWorld.floors[0].guards=humans;d.waves++;
}
// Visual interpolation leaves targeting, shot timing and accuracy unchanged.
function smoothDefenseTurret(v,dt){
 const from=v.defenseRenderAim??v.defenseFacing??v.body??v.aim;
 const delta=Math.atan2(Math.sin(v.aim-from),Math.cos(v.aim-from));
 v.defenseRenderAim=from+delta*(1-Math.exp(-dt*12));
}
// Same pivot and scale as the right-facing upper layer; mouth at x=96%.
// Local bounds of the upper artwork at 144 x 115.2 world pixels; no base legs.
const DEFENSE_TURRET_SOLIDS=[[-39,-21,71,42],[-34,-39,43,18],[32,-6,47,12]];
function defenseTurretOverlap(v,x,y,r){
 const dx=x-v.x,dy=y-v.y;if(Math.abs(dx)>90+r||Math.abs(dy)>90+r)return 0;
 const a=defensePlanActive()?(v.aim??v.body??0):(v.defenseRenderAim??v.aim??v.body??0),c=Math.cos(a),s=Math.sin(a);
 const lx=dx*c+dy*s,ly=dy*c-dx*s;let depth=0;
 for(const [bx,by,w,h] of DEFENSE_TURRET_SOLIDS){
  const ox=Math.max(bx-lx,0,lx-bx-w),oy=Math.max(by-ly,0,ly-by-h);
  const d=ox||oy?r-Math.hypot(ox,oy):r+Math.min(lx-bx,bx+w-lx,ly-by,by+h-ly);
  depth=Math.max(depth,d);
 }
 return depth;
}
function defenseTurretBlocks(x,y,r,actor=null){
 if(!isDefenseTest())return false;
 for(const v of cars)if((v.defenseFriendly||v.defenseGatling)&&!v.destroyed&&v!==actor){
  const depth=defenseTurretOverlap(v,x,y,r);if(depth<=0)continue;
  // A rotating upper layer must not trap a unit already touching it.
  if(actor&&depth<defenseTurretOverlap(v,actor.x,actor.y,r)-.001)continue;
  return true;
 }
 return false;
}
function defenseTurretMuzzle(v){
 const angle=v.defenseRenderAim??v.aim??v.defenseFacing??v.body??0,distance=144*(.96-.41);
 return{x:v.x+Math.cos(angle)*distance,y:v.y+Math.sin(angle)*distance};
}
function updateDefenseTurrets(dt){
 for(const v of cars)if(v.defenseFriendly&&!v.destroyed&&p.tank!==v&&partner?.vehicle!==v){
  v.defenseRestT=Math.max(0,(v.defenseRestT||0)-dt);v.defenseScanT-=dt;v.defenseShotT=Math.max(0,v.defenseShotT-dt);
  if(v.defenseScanT<=0){v.defenseScanT=.25;v.defenseTarget=humans.filter(h=>h.alive&&!(h.stun>0)&&D(h,v)<DEFENSE_TURRET_SCAN_RANGE&&defenseTurretInArc(v,h)&&los(v,h)).sort((a,b)=>D(a,v)-D(b,v))[0]||null;}
  const h=v.defenseTarget;if(!h?.alive||v.v<=0||D(h,v)>DEFENSE_TURRET_FIRE_RANGE||!defenseTurretInArc(v,h)||!los(v,h)){v.spinActive=false;v.spinTime=0;v.aim=v.defenseFacing??v.body??-Math.PI/2;smoothDefenseTurret(v,dt);continue;}
  v.aim=Math.atan2(h.y-v.y,h.x-v.x);smoothDefenseTurret(v,dt);if(!updateGunTowerSpin(v,dt,true))continue;
  if(v.defenseShotT<=0&&v.defenseRestT<=0){
   const muzzle=defenseTurretMuzzle(v);if(!los(v,muzzle))continue;
   v.defenseShotT=.18;v.v--;v.defenseBurstLeft=(v.defenseBurstLeft??5)-1;
   if(v.defenseBurstLeft<=0){v.defenseBurstLeft=5;v.defenseRestT=3;}
   fire(muzzle.x,muzzle.y,Math.atan2(h.y-muzzle.y,h.x-muzzle.x),'ally','v',600,Math.max(1,DEFENSE_TURRET_FIRE_RANGE-D(v,muzzle)));v.gunT=.08;
  }
 }
}
function updateDefenseMission(dt){
 if(!isDefenseTest()||state!=='play')return;
 const d=defenseState,b=d.outdoorBounds;
 indoorClampToFloor(p,{x:b.left,y:b.top,w:b.right-b.left,h:b.bottom-b.top},p.tank?24:10);if(!d.advanced)updateInfiltrationDoors(dt);
 if(d.phase==='prepare'){syncDefensePlacement();return;}
 d.smokeTime=(d.smokeTime+dt)%3;
 if(d.phase==='grace'){const used=Math.min(dt,d.grace);d.grace=Math.max(0,d.grace-dt);if(d.grace>1e-9)return;d.grace=0;d.phase='defend';d.spawnT=defenseWaveInterval();defenseSpawnWave();say('敵の侵攻開始！3分間、'+d.targetName+'を守れ');dt=Math.max(0,dt-used);}
 if(d.phase!=='defend')return;
 d.generatorQuietT=Math.max(0,(d.generatorQuietT||0)-dt);if(d.generatorQuietT<=0){d.generatorHitCount=0;if(indoorWorld?.alarm)indoorWorld.alarm.active=false;}else if(indoorWorld?.alarm?.active)indoorWorld.alarm.elapsed+=dt;
 d.remaining=Math.max(0,d.remaining-dt);
 if(d.hp<=0){beginDefenseEnding(false);return;}
 if(d.remaining<=1e-9){d.remaining=0;beginDefenseEnding(true);return;}
 const interval=defenseWaveInterval();d.spawnT=Math.min(d.spawnT,interval)-dt;if(d.spawnT<=0){d.spawnT=interval;defenseSpawnWave();}
 if(d.advanced)updateDefenseAdvancedTankSpawns(dt);
 updateDefenseTurrets(dt);syncDefensePlacement();
}
function defenseGeneratorPoint(h){
 const q=defenseState.generator,c={x:q.x+q.w/2,y:q.y+q.h/2};
 const dx=h.x-c.x,dy=h.y-c.y,k=Math.max(Math.abs(dx)/(q.w/2+3),Math.abs(dy)/(q.h/2+3),.001);
 return{x:c.x+dx/k,y:c.y+dy/k};
}
// Outdoor pursuit must use a doorway instead of steering into the perimeter wall.
function defenseMoveRaiderTo(h,goal,dt,speed,visible=null){
 const f=indoorWorld.floors[0].footprint;
 const outside=h.y<f.y||h.y>f.y+f.h||h.x<f.x||h.x>f.x+f.w||h.defenseEntering&&h.defenseGate&&h.defenseGate.side*(h.y-h.defenseGate.y)>=-30;
 if(!outside)return indoorMoveGuardTo(h,goal,dt,speed,h.defenseMove);
 // Unit separation can leave a soldier overlapping the outside edge of a wall.
 // Release it outward only; never relocate it through the wall into the building.
 if(h.defenseOutdoorBlocked&&hitsC(h.x,h.y,8,h)){
  const side=h.y<=f.y?-1:h.y>=f.y+f.h?1:0;
  if(side)for(let distance=4;distance<=64;distance+=4)if(!hitsC(h.x,h.y+side*distance,8,h)){
   mv(h,0,side*distance,8);break;
  }
 }
 const goalOutside=goal.y<f.y||goal.y>f.y+f.h||goal.x<f.x||goal.x>f.x+f.w;
 let dest=goal;
 if(!goalOutside||!(visible??los(h,goal))){
  const side=h.y<f.y?-1:h.y>f.y+f.h?1:h.defenseGate?.side||-1;
  const gates=defenseState.gates.filter(g=>g.side===side);
  const gate=gates.includes(h.defenseGate)?h.defenseGate:(gates.length?gates:defenseState.gates).reduce((a,b)=>D(h,a)<D(h,b)?a:b);
  h.defenseGate=gate;
  const outerY=gate.y+gate.side*55,gateX=gate.x+(h.defenseGateOffset||0);
  // First get clear of the wall, then align with the opening, then cross it.
  dest=Math.abs(h.x-gateX)>8?{x:h.x,y:outerY}:{x:gateX,y:gate.y-gate.side*64};
  if(Math.abs(h.x-gateX)>8&&Math.abs(h.y-outerY)<3)dest={x:gateX,y:outerY};
  // Full-width beginner arrivals align along the clear outer strip before passing the trees.
  const d=defenseState,spawnY=gate.side<0?d.outdoorBounds.top+12:d.outdoorBounds.bottom-12;
  if(d.beginner&&h.defenseEntering&&Math.abs(h.y-spawnY)<28&&Math.abs(h.x-gateX)>8)dest={x:gateX,y:spawnY};
 }
 const distance=D(h,dest);if(distance<.01)return false;
 const angle=Math.atan2(dest.y-h.y,dest.x-h.x),step=Math.min(distance,speed*dt);
 const oldX=h.x,oldY=h.y;
 mv(h,Math.cos(angle)*step,Math.sin(angle)*step,8);
 h.defenseOutdoorBlocked=Math.hypot(h.x-oldX,h.y-oldY)<step*.1;h.face=angle;return true;
}
function updateDefenseRaider(h,dt){
 if(!isDefenseTest()||!h.defenseRaider)return false;
 const speed=h.elite?1.2:1;
 const d=defenseState;if(d.phase!=='defend'){h.modeFrozen=true;return true;}
 // Shared destruction-stage detection, target selection and memory duration.
 const found=findDetectedTarget(h,h.face);
 if(found)enterHumanFound(h,found.key,.5);
 let target=targetObj(h.target);
 if(h.st&&(!target||!found&&((h.lost-=dt)<=0||D(h,target)>detectDropRange(h.target)))){
  h.st=0;h.target=null;h.foundPause=0;h.sharePause=0;target=null;pauseAfterEnemyDetection(h);h.defenseMove={};
 }
 h.cd=Math.max(0,h.cd-dt);
 if(d.advanced&&h.commander&&updateDefenseAdvancedBarrierTarget(h,target||{x:d.generator.x+d.generator.w/2,y:d.generator.y+d.generator.h/2},dt,false))return true;
 if(h.st&&target){
  h.defenseObjectTarget=null;h.defenseObjectScanT=0;h.defenseObjectPause=0;
  h.defenseMode='発見';h.face=Math.atan2(target.y-h.y,target.x-h.x);
  if(h.foundPause>0){h.foundPause=Math.max(0,h.foundPause-dt);return true;}
  const visible=cachedLos(h,target);
  if(D(h,target)>110||!visible)defenseMoveRaiderTo(h,target,dt,95*speed,visible);
  if(D(h,target)<(h.commander?480:150)&&cachedLos(h,target)&&h.cd<=0)defenseTryShot(h,h.face,h.commander?480:150,dt);else h.defenseAimT=0;
  return true;
 }
 if(h.defenseEntering){
  const gate=h.defenseGate;h.defenseMode='制圧';
  defenseMoveRaiderTo(h,{x:gate.x+(h.defenseGateOffset||0),y:gate.y-gate.side*64},dt,72*speed);
  if(gate.side*(h.y-gate.y)<-30){h.defenseEntering=false;h.defenseApproach=null;}
  return true;
 }
 if(updateDefenseObstacleTarget(h,dt))return true;
 if(enemyModePaused(h,dt)){h.defenseMode='制圧';return true;}
 const edge=defenseGeneratorPoint(h),q=d.generator,center={x:q.x+q.w/2,y:q.y+q.h/2};
 if(!h.defenseRouteDone&&D(h,d.approaches[h.defenseRoute||0])<65){h.defenseRouteDone=true;h.defenseMove={};h.defensePlanT=0;}
 if(h.defenseRouteDone&&D(h,edge)<240&&los(h,edge)){
  h.defenseMode='破壊';h.face=Math.atan2(center.y-h.y,center.x-h.x);
  if(h.cd<=0)defenseTryShot(h,h.face,h.commander?480:360,dt);
 }else{
  h.defenseMode='制圧';
  h.defensePlanT=(h.defensePlanT||0)-dt;
  if(!h.defenseRouteDone&&D(h,d.approaches[h.defenseRoute||0])<65){h.defenseRouteDone=true;h.defenseMove={};h.defensePlanT=0;}
  if(h.defensePlanT<=0){h.defensePlanT=1;h.defenseGoal=indoorGridSafePoint(indoorWorld.floors[0].navigation.grid,h.defenseRouteDone?edge:d.approaches[h.defenseRoute||0]);}
  indoorMoveGuardTo(h,h.defenseGoal||edge,dt,72*speed,h.defenseMove);
 }
 return true;
}
function defenseTryShot(h,angle,range,dt){
 if(h.commander){h.defenseAimT=(h.defenseAimT||0)+dt;if(h.defenseAimT<.5)return;h.defenseAimT=0;}
 defenseEnemyShot(h,angle,range);
}
function defenseEnemyShot(h,angle,range){
 if(h.commander){h.characterShotAt=performance.now();fire(h.x+Math.cos(angle)*22,h.y+Math.sin(angle)*22,angle,'e','c',enemyCannonSpeed(),480,undefined,'bazooka');const b=bullets[bullets.length-1];b.commanderRocket=true;b.commanderShooter=h;h.cd=4;return;}
 if(h.defenseShield){h.characterShotAt=performance.now();h.defenseShieldOpenUntil=performance.now()+350;fire(h.x,h.y,angle+(R()-.5)*.1,'e','r',330,range);h.burstLeft=0;h.cd=2;return;}

 if(!(h.burstLeft>0))h.burstLeft=3;h.characterShotAt=performance.now();
 fire(h.x,h.y,angle+(R()-.5)*.1,'e','r',330,range);h.burstLeft--;h.cd=h.burstLeft>0?.14:2;
}
function beginDefenseInvasion(){
 if(!isDefenseTest()||state!=='play'||defenseState.phase!=='prepare')return false;
 defenseCancelPlanGesture();
 const d=defenseState;d.phase='grace';d.grace=10;d.selection=null;d.remaining=DEFENSE_SECONDS;d.spawnT=defenseWaveInterval();
 for(const key in keys)keys[key]=false;bombReq=false;skillReq=false;interact=false;
 syncDefensePlacement();say('作戦開始：敵の侵攻まで10秒');return true;
}
function syncDefensePlacement(){
 const panel=document.getElementById('defensePlanning');if(!panel)return;
 const visible=isDefenseTest()&&defenseState.phase==='prepare'&&state==='play';panel.hidden=!visible;
 document.body.classList.toggle('defense-planning',visible);
 if(!visible){defenseCancelPlanGesture();return;}
 const d=defenseState;
 document.getElementById('defensePlanMap').setAttribute('aria-label',d.advanced?'森林の平面図。タップで配置、長押しで方向指定、ドラッグで移動':'建物の平面図。タップで配置、長押しで方向指定、ドラッグで移動');
 document.getElementById('defensePlanLegend').textContent=d.advanced?'黄色：軍司令施設 ／ 水色：タレット・ガトリング ／ 緑：味方兵 ／ 橙：指揮官':d.beginner?'黄色：兵器生産ライン ／ 水色：タレット ／ 緑：味方兵 ／ 橙：指揮官':'黄色：発電機 ／ 水色：タレット ／ 緑：味方兵 ／ 橙：指揮官';
 document.getElementById('defenseDelete').setAttribute('aria-pressed',String(d.deleteMode));
 document.getElementById('defenseDelete').setAttribute('aria-label','削除 '+(d.deleteMode?'ON':'OFF'));
 document.getElementById('defenseDelete').title='削除 '+(d.deleteMode?'ON':'OFF');
 document.getElementById('defensePan').setAttribute('aria-pressed',String(!d.selection&&!d.deleteMode));
 const zoomButton=document.getElementById('defenseZoomToggle');zoomButton.setAttribute('aria-expanded',String(d.planZoom===2));zoomButton.setAttribute('aria-label',d.planZoom===1?'平面図を拡大':'平面図を縮小');zoomButton.title=d.planZoom===1?'拡大':'縮小';

 for(const kind of ['crate','barrel','barrier','turret','gatling','ally','commander']){const b=document.getElementById('defensePlace_'+kind);b.hidden=['gatling','barrier'].includes(kind)&&!d.advanced;b.style.display=b.hidden?'none':'';b.setAttribute('aria-pressed',String(defenseState.selection===kind));b.disabled=!(defenseState.stock[kind]>0);document.getElementById('defenseStock_'+kind).textContent=defenseState.stock[kind]||0;}
 const status=document.getElementById('defensePlanStatus');if(status)status.textContent=d.planNotice||(d.deleteMode?'削除ON：配置したものをタップすると在庫に戻ります':d.planGesture?.held?'指を動かして方向を指定し、離して確定':d.selection?'タップで配置。味方兵・タレットは長押し＋指を動かして方向指定':'配置物をドラッグで移動、建物の外で離すと削除。長押しで方向変更');
 syncDefenseTurretIcon();syncDefenseAllyIcons();drawDefensePlan();
}
function drawDefensePlan(){
 if(!isDefenseTest()||defenseState.phase!=='prepare'||state!=='play')return;
 const map=document.getElementById('defensePlanMap');if(!map)return;
 const bounds=map.getBoundingClientRect(),width=Math.max(1,Math.round(map.clientWidth||bounds.width)),height=Math.max(1,Math.round(map.clientHeight||bounds.height));
 if(width<2||height<2)return;
 const d=defenseState;
 if(map.width!==width||map.height!==height){map.width=width;map.height=height;d.planDirty=true;}
 if(!d.planDirty)return;d.planDirty=false;
 const c=map.getContext('2d'),f=indoorWorld.floors[0],fp=f.footprint;
 const scale=Math.min((width-28)/(fp.w+50),(height-28)/(fp.h+90))*d.planZoom;
 d.planPanX=Math.max(-fp.w*scale/2,Math.min(fp.w*scale/2,d.planPanX));
 d.planPanY=Math.max(-fp.h*scale/2,Math.min(fp.h*scale/2,d.planPanY));
 const ox=(width-fp.w*scale)/2-fp.x*scale+d.planPanX,oy=(height-fp.h*scale)/2-fp.y*scale+d.planPanY;
 d.planTransform={scale,ox,oy,width,height};
 c.setTransform(1,0,0,1,0,0);c.fillStyle='#101c23';c.fillRect(0,0,width,height);
 c.save();c.translate(ox,oy);c.scale(scale,scale);
 c.fillStyle=d.advanced?'#294d2b':'#23343e';c.fillRect(fp.x,fp.y,fp.w,fp.h);
 for(const room of f.rooms){c.fillStyle=room===d.generatorRoom?'#354637':'#2c434f';for(const tile of room.tiles)c.fillRect(tile.x,tile.y,tile.w,tile.h);}
 for(const cover of covers){
  if(cover.defenseGenerator)continue;
  c.fillStyle=cover.indoorDoor?'#60bcb3':cover.indoorWall?'#a6b6bd':'#53616a';
  if(!cover.noHit||cover.indoorDoor)c.fillRect(cover.x,cover.y,Math.max(cover.w,1/scale),Math.max(cover.h,1/scale));
 }
 if(d.advanced)drawDefenseAdvancedPlanTerrain(c);
 const q=d.generator;c.fillStyle='#e8c36e';c.fillRect(q.x,q.y,q.w,q.h);c.strokeStyle='#fff0b0';c.lineWidth=1/scale;c.strokeRect(q.x,q.y,q.w,q.h);
 for(const obj of objects){c.fillStyle=obj.kind==='barrel'?'#dd9673':'#c7ac7c';c.fillRect(obj.x,obj.y,obj.w,obj.h);}
 const marker=(x,y,color,r)=>{c.fillStyle=color;c.beginPath();c.arc(x,y,Math.max(r,4/scale),0,Math.PI*2);c.fill();};
 for(const turret of cars)if(turret.defenseFriendly||turret.defenseGatling){const a=defensePlanFacing(turret,turret.defenseFacing??turret.body??0);c.fillStyle='#8bc6ed22';c.beginPath();c.moveTo(turret.x,turret.y);c.arc(turret.x,turret.y,DEFENSE_TURRET_SCAN_RANGE,a-DEFENSE_TURRET_HALF_ARC,a+DEFENSE_TURRET_HALF_ARC);c.closePath();c.fill();marker(turret.x,turret.y,'#8bc6ed',24);defensePlanArrow(c,turret.x,turret.y,a,scale);}
 for(const ally of allies)if(ally.alive){const a=defensePlanFacing(ally,ally.defenseFacing??ally.face);c.fillStyle=ally.frontCommander?'#ffd48018':'#a6de8718';c.beginPath();c.moveTo(ally.x,ally.y);c.arc(ally.x,ally.y,264,a-Math.PI/2,a+Math.PI/2);c.closePath();c.fill();marker(ally.x,ally.y,ally.frontCommander?'#ffd480':'#a6de87',12);defensePlanArrow(c,ally.x,ally.y,a,scale);}
 const gesture=d.planGesture;
 if(gesture?.mode==='drag'&&gesture.destination){const q=gesture.destination;c.strokeStyle=defenseOutsidePlan(q)?'#ff8277':'#ffe1a4';c.lineWidth=2/scale;c.strokeRect(q.x-18/scale,q.y-18/scale,36/scale,36/scale);}
 if(gesture?.held){const {point,angle}=gesture;c.strokeStyle='#ffe1a4';c.lineWidth=2/scale;c.beginPath();c.arc(point.x,point.y,60/scale,0,Math.PI*2);c.stroke();defensePlanArrow(c,point.x,point.y,angle,scale);}
 marker(p.x,p.y,'#fff5d2',10);c.restore();
 c.textAlign='center';c.textBaseline='middle';c.font='bold 12px system-ui';c.fillStyle='#18251b';
 c.font='bold 11px system-ui';
 for(const gate of d.gates)drawDefensePlanEntrance(c,ox+gate.x*scale,oy+gate.y*scale,gate.side,d.beginner?gate.w*scale:14);
}
// Screen-space markers keep a readable size at either planning zoom level.
function drawDefensePlanEntrance(c,x,y,side,width=14){
 c.save();c.fillStyle=c.strokeStyle='#ffaf87';c.lineWidth=2;c.lineCap='round';c.lineJoin='round';
 c.fillRect(x-width/2,y-3,width,6);
 const tip=y-side*14;
 c.beginPath();c.moveTo(x,y+side*18);c.lineTo(x,tip);
 c.moveTo(x-5,tip+side*6);c.lineTo(x,tip);c.lineTo(x+5,tip+side*6);c.stroke();c.restore();
}
function defensePlanPoint(clientX,clientY){
 const map=document.getElementById('defensePlanMap'),t=defenseState?.planTransform;if(!map||!t)return null;
 const r=map.getBoundingClientRect();if(!r.width||!r.height)return null;
 return{x:((clientX-r.left-(map.clientLeft||0))*t.width/(map.clientWidth||r.width)-t.ox)/t.scale,y:((clientY-r.top-(map.clientTop||0))*t.height/(map.clientHeight||r.height)-t.oy)/t.scale};
}
function defensePlanActive(){return isDefenseTest()&&state==='play'&&defenseState.phase==='prepare';}
function defensePlanHit(point){
 const tolerance=Math.min(30,12/(defenseState.planTransform?.scale||1));
 const candidates=[];
 for(const [list,kind] of [[objects,null],[covers,'barrier'],[cars,'turret'],[allies,'ally']])for(const item of list){
  if(!(kind==='turret'?item.defenseFriendly||item.defenseGatling:item.defensePlaced))continue;
  const radius=kind==='turret'?33:['ally','commander'].includes(kind)?11:0;
  const dx=radius?Math.max(0,Math.abs(point.x-item.x)-radius):Math.max(item.x-point.x,0,point.x-item.x-item.w);
  const dy=radius?Math.max(0,Math.abs(point.y-item.y)-radius):Math.max(item.y-point.y,0,point.y-item.y-item.h);
  if(Math.hypot(dx,dy)<=tolerance)candidates.push({item,kind:item.defenseGatling?'gatling':kind==='ally'?(item.defenseKind||'ally'):kind||item.kind,list,distance:Math.hypot(point.x-(item.x+(radius?0:item.w/2)),point.y-(item.y+(radius?0:item.h/2)))});
 }
 return candidates.sort((a,b)=>a.distance-b.distance)[0]||null;
}
function defenseRemovePlacement(hit,outside=false){
 if(!defensePlanActive()||(!defenseState.deleteMode&&!outside)||!hit)return false;
 const index=hit.list.indexOf(hit.item);if(index<0)return false;
 hit.list.splice(index,1);defenseState.planNotice=null;defenseState.stock[hit.kind]++;defenseState.planDirty=true;
 const q=hit.item;rebuildSpatialGrid();indoorRefreshDamagedNavigation(q.x,q.y,Math.max(q.w||66,q.h||66)+20);
 say('削除して在庫に戻しました');syncDefensePlacement();return true;
}
function defenseCancelPlanGesture(){
 const d=defenseState,g=d?.planGesture;if(!g)return;
 clearTimeout(g.timer);d.planGesture=null;d.planDirty=true;
 const map=document.getElementById('defensePlanMap');
 if(map?.hasPointerCapture?.(g.id))map.releasePointerCapture(g.id);
}
function defensePlanHold(){
 const d=defenseState,g=d?.planGesture;
 if(!defensePlanActive()||!g||!['turret','gatling','ally','commander'].includes(g.kind)||!['place','rotate'].includes(g.mode))return;
 g.held=true;d.planDirty=true;syncDefensePlacement();
}
function defensePlanDown(event){
 if(!defensePlanActive()||event.button>0)return;
 event.preventDefault();event.stopPropagation();
 const d=defenseState;if(d.planGesture){defenseCancelPlanGesture();return;}
 d.planNotice=null;const point=defensePlanPoint(event.clientX,event.clientY);if(!point)return;
 const hit=defensePlanHit(point),rotatable=!!hit;
 const mode=d.deleteMode?'delete':rotatable?'rotate':d.selection?'place':'pan';
 const g=d.planGesture={id:event.pointerId,mode,kind:mode==='rotate'?hit.kind:d.selection,hit,point:mode==='rotate'?defenseItemCenter(hit):point,
  clientX:event.clientX,clientY:event.clientY,panX:d.planPanX,panY:d.planPanY,angle:mode==='rotate'?hit.item.defenseFacing:d.facing,held:false};
 if(mode==='place'){
  if(!defensePlace(g.kind,point.x,point.y,g.angle)){g.mode='cancel';return;}
  const list=g.kind==='barrier'?covers:['turret','gatling'].includes(g.kind)?cars:['ally','commander'].includes(g.kind)?allies:objects;
  g.hit={item:list[list.length-1],kind:g.kind,list};g.point=defenseItemCenter(g.hit);g.mode=['ally','commander','turret','gatling'].includes(g.kind)?'rotate':'placed';
 }
 document.getElementById('defensePlanMap').setPointerCapture(event.pointerId);
 if(['place','rotate'].includes(mode)&&['turret','gatling','ally','commander'].includes(g.kind))g.timer=setTimeout(defensePlanHold,400);
}
function defensePlanMove(event){
 const d=defenseState,g=d?.planGesture;if(!g||event.pointerId!==g.id)return;
 if(!defensePlanActive()){defenseCancelPlanGesture();return;}
 event.preventDefault();event.stopPropagation();
 const dx=event.clientX-g.clientX,dy=event.clientY-g.clientY;
 if(g.mode==='pan'){
  d.planPanX=g.panX+dx;d.planPanY=g.panY+dy;d.planDirty=true;drawDefensePlan();
 }else if(g.mode==='drag'){
  const point=defensePlanPoint(event.clientX,event.clientY);if(point)g.destination={x:g.point.x+(event.clientX-g.clientX)/d.planTransform.scale,y:g.point.y+(event.clientY-g.clientY)/d.planTransform.scale};d.planDirty=true;drawDefensePlan();
 }else if(g.held){
  const point=defensePlanPoint(event.clientX,event.clientY);
  if(point&&Math.hypot(dx,dy)>6)g.angle=Math.atan2(point.y-g.point.y,point.x-g.point.x);
  d.planDirty=true;drawDefensePlan();
 }else if(Math.hypot(dx,dy)>10){clearTimeout(g.timer);if(g.hit&&['rotate','placed'].includes(g.mode)){g.mode='drag';g.destination={x:g.point.x+dx/d.planTransform.scale,y:g.point.y+dy/d.planTransform.scale};d.planDirty=true;drawDefensePlan();}else g.mode='cancel';}
}
function defensePlanUp(event){
 const d=defenseState,g=d?.planGesture;if(!g||event.pointerId!==g.id)return;
 event.preventDefault();event.stopPropagation();
 // Placement is immediate; release commits movement, rotation or deletion.
 defenseCancelPlanGesture();if(!defensePlanActive())return;
 if(g.mode==='drag'){
  const t=d.planTransform;defenseMovePlacement(g.hit,{x:g.point.x+(event.clientX-g.clientX)/t.scale,y:g.point.y+(event.clientY-g.clientY)/t.scale});
 }else if(g.mode==='delete'){
  const point=defensePlanPoint(event.clientX,event.clientY),hit=point&&defensePlanHit(point);
  if(hit&&hit.item===g.hit?.item)defenseRemovePlacement(hit);
 }else if(g.mode==='rotate'&&g.held){
  const q=g.hit.item;q.defenseFacing=g.angle;
  if(['turret','gatling'].includes(g.kind))q.body=q.aim=g.angle;else q.face=g.angle;
 }
 d.planDirty=true;syncDefensePlacement();
}
function defensePlanZoom(zoom){
 if(!defensePlanActive())return;
 defenseCancelPlanGesture();const d=defenseState,next=zoom>=2?2:1,ratio=next/d.planZoom;
 d.planPanX*=ratio;d.planPanY*=ratio;d.planZoom=next;d.planDirty=true;syncDefensePlacement();
}
document.getElementById('defenseZoomToggle').addEventListener('click',()=>{if(defensePlanActive()){defenseState.planPanX=defenseState.planPanY=0;defensePlanZoom(defenseState.planZoom===1?2:1);}});
document.getElementById('defensePan').addEventListener('click',()=>{if(defensePlanActive()){defenseCancelPlanGesture();defenseState.planNotice=null;defenseState.deleteMode=false;defenseState.selection=null;syncDefensePlacement();}});
document.getElementById('defenseDelete').addEventListener('click',()=>{if(defensePlanActive()){defenseCancelPlanGesture();defenseState.planNotice=null;defenseState.deleteMode=!defenseState.deleteMode;defenseState.selection=null;syncDefensePlacement();}});
// Six analytic puffs share one tiny raster: no particles, filters or per-frame allocations.
function drawDefenseGeneratorSmoke(cx,cy){
 if(!isDefenseTest())return;
 const d=defenseState,q=d.generator;
 if(q.defenseProductionLine||q.defenseHeadquarters||d.hp<=0||(d.phase!=='grace'&&d.phase!=='defend'))return;
 if(q.x+q.w+40<cx||q.x-40>cx+W||q.y+q.h<cy||q.y-125>cy+H)return;
 const image=indoorPropImage('generator');if(!image)return;
 const scale=Math.min(q.w/image.naturalWidth,q.h/image.naturalHeight);
 const w=image.naturalWidth*scale,h=image.naturalHeight*scale;
 // Chimney mouth in the original 253 x 384 artwork, using the prop's fitted scale.
 const x=q.x+(q.w-w)/2+w*(197/253),y=q.y+(q.h-h)/2+h*(14/384);
 if(x+45<cx||x-45>cx+W||y+25<cy||y-125>cy+H)return;
 if(!defenseSmokeSprite){
  defenseSmokeSprite=document.createElement('canvas');defenseSmokeSprite.width=defenseSmokeSprite.height=64;
  const c=defenseSmokeSprite.getContext('2d'),shade=c.createRadialGradient(32,32,2,32,32,31);
  shade.addColorStop(0,'rgba(255,255,255,.98)');shade.addColorStop(.5,'rgba(245,248,246,.85)');shade.addColorStop(1,'rgba(235,242,238,0)');
  c.fillStyle=shade;c.fillRect(0,0,64,64);
 }
 g.save();g.imageSmoothingEnabled=true;
 for(let i=0;i<6;i++){
  const age=(d.smokeTime/3+i/6)%1,size=16+age*26;
  const drift=Math.sin(age*4+i)*age*8;
  g.globalAlpha=.95*Math.min(1,age*8)*(1-age);
  g.drawImage(defenseSmokeSprite,x+drift-size/2,y-age*100-size/2,size,size);
 }
 g.restore();
}
function defenseHudLayout(){return{x:W-164,y:12,w:152,h:68,messageY:132};}
function drawDefenseStatusHud(d){
 const b=defenseHudLayout(),urgent=d.phase!=='grace'&&d.remaining<30;
 const seconds=Math.max(0,Math.ceil(d.remaining)),time=d.phase==='grace'?Math.ceil(d.grace)+'秒':Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0');
 g.save();
 g.fillStyle=urgent?'rgba(65,16,14,.92)':'rgba(15,25,20,.88)';g.fillRect(b.x,b.y,b.w,b.h);
 g.strokeStyle=urgent?'#ff8b76':'rgba(220,235,220,.35)';g.lineWidth=urgent?2:1;g.strokeRect(b.x+.5,b.y+.5,b.w-1,b.h-1);
 g.textAlign='left';g.font='bold 11px system-ui';g.fillStyle=urgent?'#ffc2b4':'#dce5d8';g.fillText(d.phase==='grace'?'侵攻まで':'残り',b.x+10,b.y+24);
 g.textAlign='right';g.font=urgent?'bold 23px system-ui':'bold 20px system-ui';
 // Fixed layout and cached HUD primitives; only the warning color gently pulses.
 g.fillStyle=urgent?(Math.sin(performance.now()*.008)>0?'#fff0dc':'#ff7969'):'#ffe2a4';g.fillText(time,b.x+b.w-10,b.y+27);
 const ratio=Math.max(0,Math.min(1,d.hp/d.maxHp));
 drawVehicleHudIcon('shield',b.x+18,b.y+51,'#c8d7df');
 drawVehicleHudGauge(b.x+36,b.y+47,b.w-48,ratio,ratio<.3?'#ef645b':ratio<.5?'#ffd16b':'#9ed16c');
 g.restore();
}
function drawDefenseMission(){
 syncDefensePlacement();const hud=document.getElementById('missionHud');if(hud)hud.style.display='none';
 if(!isDefenseTest()||defenseState.phase==='prepare'||!['play','paused','defenseEnding'].includes(state))return;
 const d=defenseState;g.save();g.setTransform(1,0,0,1,0,0);g.textAlign='center';
 const q=d.generator,x=q.x+q.w/2-camX,y=q.y-cam-18;
 if(!d.advanced){g.fillStyle='#17241c';g.fillRect(x-58,y,116,9);g.fillStyle=d.hp<30?'#ef645b':'#9ed16c';g.fillRect(x-56,y+2,112*d.hp/d.maxHp,5);}
 // Exhaust overlays the generator's world health bar; the corner HUD stays above it.
 g.save();g.translate(-camX,-cam);drawDefenseGeneratorSmoke(camX,cam);g.restore();
 drawDefenseStatusHud(d);
 g.restore();if(!d.advanced)drawInfiltrationAlarmOverlay(false);if(state==='defenseEnding')drawDefenseEnding();
}
for(const kind of ['crate','barrel','barrier','turret','gatling','ally','commander'])document.getElementById('defensePlace_'+kind).addEventListener('click',()=>{
 if(!isDefenseTest()||state!=='play'||defenseState.phase!=='prepare')return;
 defenseCancelPlanGesture();defenseState.planNotice=null;defenseState.deleteMode=false;defenseState.selection=defenseState.selection===kind?null:kind;
 say(defenseState.selection?'平面図をタップして配置（同じアイコンで解除）':'配置を解除');syncDefensePlacement();
});
document.getElementById('defenseReady').addEventListener('click',beginDefenseInvasion);
document.getElementById('defensePlanPause').addEventListener('click',()=>{if(state==='play')document.getElementById('resetBtn').click();});
document.getElementById('defensePlanMap').addEventListener('pointerdown',defensePlanDown);
document.getElementById('defensePlanMap').addEventListener('pointermove',defensePlanMove);
document.getElementById('defensePlanMap').addEventListener('pointerup',defensePlanUp);
for(const type of ['pointercancel','lostpointercapture'])document.getElementById('defensePlanMap').addEventListener(type,defenseCancelPlanGesture);

function defenseTurretInArc(turret,target){
 const a=Math.atan2(target.y-turret.y,target.x-turret.x)-(turret.defenseFacing??turret.body??-Math.PI/2);
 return Math.abs(Math.atan2(Math.sin(a),Math.cos(a)))<=DEFENSE_TURRET_HALF_ARC+1e-9;
}
function defensePlanArrow(c,x,y,a,scale){
 const r=12/scale;c.strokeStyle='#edf5ed';c.lineWidth=1.5/scale;c.beginPath();c.moveTo(x,y);c.lineTo(x+Math.cos(a)*r,y+Math.sin(a)*r);c.lineTo(x+Math.cos(a)*r-Math.cos(a-.65)*r*.35,y+Math.sin(a)*r-Math.sin(a-.65)*r*.35);c.stroke();
}
// Cached, defense-only artwork. Source canvases share scale and registration.
let defenseTurretArt=null;
function loadDefenseTurretArt(){
 if(!defenseTurretArt)defenseTurretArt={base:makeAssetImage('assets/defense/compact-x-base.webp'),turret:makeAssetImage('assets/defense/turret-upper-feed-v2.webp')};
 return defenseTurretArt;
}
// Preserve the neutral metal frame: recolor only the saturated red core of the lens.
function defenseTurretLensPixels(data,width,height,color){
 if(color==='red')return;
 for(let i=0;i<data.length;i+=4){
  const x=(i/4)%width+.5,y=Math.floor(i/4/width)+.5;
  const core=Math.abs(x-width*.5)<width*.3&&Math.abs(y-height*.5)<height*.3;
  if(core&&data[i]>data[i+1]*1.35&&data[i]>data[i+2]*1.3&&data[i]-data[i+1]>32){
   const light=data[i];data[i]=light*(color==='cyan'?.28:.20);data[i+1]=light*(color==='cyan'?.85:.24);data[i+2]=light*(color==='cyan'?1:.25);
  }
 }
}
// Build the unlit body and three small lens patches once, after the WebP loads.
// Recolor only the red lens pixels; retain the source's metal frame and shading.
function prepareDefenseTurretSensor(art){
 if(art.sensor)return;
 const source=art.turret,w=source.naturalWidth,h=source.naturalHeight;
 const sx=Math.round(w*.36),sy=Math.round(h*.455),sw=Math.round(w*.10),sh=Math.round(h*.10);
 const patches={};
 for(const color of ['off','cyan','red']){
  const c=document.createElement('canvas');c.width=sw;c.height=sh;
  const ctx=c.getContext('2d');ctx.drawImage(source,sx,sy,sw,sh,0,0,sw,sh);
  if(color!=='red'){
   const pixels=ctx.getImageData(0,0,sw,sh),d=pixels.data;
   defenseTurretLensPixels(d,sw,sh,color);
   ctx.putImageData(pixels,0,0);
  }
  patches[color]=c;
 }
 const body=document.createElement('canvas');body.width=w;body.height=h;
 const ctx=body.getContext('2d');ctx.drawImage(source,0,0);ctx.drawImage(patches.off,sx,sy,sw,sh);
 art.sensor={body,patches};
}
function defenseTurretLight(v){return defenseState?.phase==='prepare'?'cyan':v.v>0?'red':'off';}
function drawDefensePixelTurret(v,x,y,angle,showAmmo=true){
 const art=loadDefenseTurretArt();
 if(!assetOK(art.base)||!assetOK(art.turret)){drawDefenseTurretFallback(v,x,y,angle);return;}
 prepareDefenseTurretSensor(art);
 const w=144,h=144,upperH=h*.8,light=defenseTurretLight(v);
 g.save();g.translate(x,y);g.imageSmoothingEnabled=true;
 g.drawImage(art.base,-w*.5,-h*.635,w,h);
 g.rotate(defensePlanActive()?angle:(v.defenseRenderAim??angle));
 g.drawImage(art.sensor.body,-w*.41,-upperH*.505,w,upperH);
 const sensorW=w*.10*1.2,sensorH=upperH*.10*1.2;
 g.drawImage(art.sensor.patches[light],-sensorW/2,-sensorH/2,sensorW,sensorH);
 if(light!=='off'){
  const cyan=light==='cyan',r=4*1.2,glow=g.createRadialGradient(0,0,0,0,0,r);
  glow.addColorStop(0,cyan?'rgba(100,225,255,.95)':'rgba(255,90,75,.95)');
  glow.addColorStop(.4,cyan?'rgba(50,195,255,.65)':'rgba(255,25,15,.65)');
  glow.addColorStop(1,cyan?'rgba(0,180,255,0)':'rgba(255,0,0,0)');
  g.fillStyle=glow;g.fillRect(-r,-r,r*2,r*2);
 }
 g.restore();if(showAmmo)drawDefenseTurretAmmo(v,x,y);
}
// Fallback while the defense-only WebP layers load.
function drawDefenseTurretFallback(v,x,y,angle){
 g.save();g.translate(Math.round(x),Math.round(y));g.scale(1.5,1.5);g.imageSmoothingEnabled=false;
 const box=(color,x,y,w,h)=>{g.fillStyle=color;g.fillRect(x,y,w,h);};
 box('#172521',-28,-24,56,48);box('#3b5145',-24,-20,48,40);
 for(const sx of [-1,1])for(const sy of [-1,1]){box('#192b27',sx*24-6,sy*22-6,12,12);box('#829479',sx*24-3,sy*22-3,6,6);}
 box('#5e755e',-18,-16,36,32);box('#263d34',-12,-10,24,20);
 g.rotate(angle);g.scale(1,.8);box('#1b2c29',-17,-15,34,30);box('#71826b',-13,-11,26,22);box('#a7b494',-10,-10,18,4);
 box('#263a36',8,-10,32,7);box('#263a36',8,3,32,7);box('#82948a',10,-9,26,2);box('#82948a',10,4,26,2);
 box('#152523',36,-12,8,11);box('#152523',36,1,8,11);box('#a7aba2',-8.4,-6.4,12.8,12.8);box(defenseTurretLight(v)==='cyan'?'#64e1ff':defenseTurretLight(v)==='red'?'#ff5749':'#263a36',-6.8,-4.8,9.6,9.6);
 g.restore();drawDefenseTurretAmmo(v,x,y);
}


function setupDefenseApproaches(f,room){
 if(defenseState.beginner){
  // Use the random room's existing doors; never cut the intermediate's central-room doors here.
  const inside=q=>room.tiles.some(t=>q.x>t.x&&q.x<t.x+t.w&&q.y>t.y&&q.y<t.y+t.h);
  const approaches=[];
  for(const door of f.doors){
   if(door.outer)continue;
   const dx=door.vertical?45:0,dy=door.vertical?0:45;
   const a={x:door.x-dx,y:door.y-dy},b={x:door.x+dx,y:door.y+dy};
   if(inside(a)!==inside(b))approaches.push(inside(a)?b:a);
  }
  if(!approaches.length)throw Error('防衛初級：生産室への入口がありません');
  defenseState.approaches=indoorShuffle(approaches,R);return;
 }
 const cx=room.x+room.w/2,cy=room.y+room.h/2;
 const added=[{x:cx,y:room.y,vertical:false,a:7,b:12,dx:0,dy:-65},
  {x:room.x,y:cy,vertical:true,a:15,b:16,dx:-65,dy:0},
  {x:room.x+room.w,y:cy,vertical:true,a:18,b:19,dx:65,dy:0}];
 const approaches=[];
 for(const q of added){
  const gap={x:q.x-(q.vertical?35:48),y:q.y-(q.vertical?80:35),w:q.vertical?70:96,h:q.vertical?160:70};
  covers=covers.flatMap(c=>c.indoorWall?defenseCutWall(c,gap):[c]);
  const door={x:q.x,y:q.y,vertical:q.vertical,halfSpan:(q.vertical?gap.h:gap.w)/2,outer:false,kind:'room-hall',open:0};
  door.cover={...indoorDoorCollisionRect(door),kd:1,indoorDoor:true,noHit:false,hp:999999};covers.push(door.cover);f.doors.push(door);
  for(const [a,b] of [[q.a,q.b],[q.b,q.a]])if(!f.navigation.neighbors[a].includes(b))f.navigation.neighbors[a].push(b);
  approaches.push({x:q.x+q.dx,y:q.y+q.dy});
 }
 approaches.push({x:room.x+90,y:room.y+room.h+65},{x:room.x+room.w-90,y:room.y+room.h+65});
 defenseState.approaches=indoorShuffle(approaches,R);
}
function updateDefenseAlly(a,target,dt){
 if(!isDefenseTest()||!a.defensePlaced)return false;
 a.indoorFloor=1;a.defenseMove??={};a.defenseHome??={x:a.x,y:a.y};
 const wasFound=a.defenseMode==='発見'&&a.defenseEnemy?.alive;
 const visible=target?.alive&&D(a,target)<=264&&defenseAllyInArc(a,target)&&los(a,target);
 if(visible){if(!wasFound)a.defenseFoundPause=1;a.defenseEnemy=target;a.defenseMemory=3;}
 else{a.defenseMemory=Math.max(0,(a.defenseMemory||0)-dt);if(!a.defenseEnemy?.alive||a.defenseMemory<=0)a.defenseEnemy=null;}
 const enemy=a.defenseEnemy;
 if(enemy){
  a.defenseIdleMoving=true;a.defenseIdleT=3;
  a.defenseMode='発見';a.face=Math.atan2(enemy.y-a.y,enemy.x-a.x);
  if(a.defenseFoundPause>0){const used=Math.min(dt,a.defenseFoundPause);a.defenseFoundPause=Math.max(0,a.defenseFoundPause-dt);a.frontAimT=0;a.frontAimTarget=null;if(a.defenseFoundPause>1e-9)return true;a.defenseFoundPause=0;dt=Math.max(0,dt-used);}
  if(a.frontCommander&&updateFrontlineCommander(a,enemy,dt))return true;
  if(D(a,enemy)>110)indoorMoveGuardTo(a,enemy,dt,110,a.defenseMove);
  a.face=Math.atan2(enemy.y-a.y,enemy.x-a.x);
  if(!a.frontCommander&&D(a,enemy)<=160&&los(a,enemy)&&a.shotCd<=0){
   fire(a.x+Math.cos(a.face)*12,a.y+Math.sin(a.face)*12,a.face+(R()-.5)*.08,'ally','v',480,160);
   a.burstLeft=(a.burstLeft||3)-1;if(a.burstLeft<=0){a.burstLeft=3;a.shotCd=2;}else a.shotCd=.16;
  }
 }else{
  a.defenseMode='探索';a.defenseFoundPause=0;a.frontAimT=0;a.frontAimTarget=null;
  a.defenseIdleMoving??=true;a.defenseIdleT=(a.defenseIdleT??(2+R()*2))-dt;
  if(a.defenseIdleT<=0){a.defenseIdleMoving=!a.defenseIdleMoving;a.defenseIdleT=a.defenseIdleMoving?2+R()*2:1.5+R()*2;}
  if(!a.defenseIdleMoving){a.face=(a.defenseFacing??a.face??0)+Math.sin(performance.now()/900+a.id)*.35;return true;}a.defenseHome??={x:a.x,y:a.y};a.defensePatrolT=Math.max(0,(a.defensePatrolT||0)-dt);
  if(!a.defensePatrolGoal||D(a,a.defensePatrolGoal)<24||a.defensePatrolT<=0){
   const nav=indoorWorld.floors[0].navigation,choices=nav.centers.filter(q=>D(q,a.defenseHome)<140&&D(q,a)>40&&!hitsC(q.x,q.y,10));
   a.defensePatrolGoal=choices.length?choices[Math.floor(R()*choices.length)]:null;
   if(!a.defensePatrolGoal)for(let i=0;i<8;i++){const angle=R()*Math.PI*2,r=40+R()*90,q={x:a.defenseHome.x+Math.cos(angle)*r,y:a.defenseHome.y+Math.sin(angle)*r};if(!hitsC(q.x,q.y,12)&&los(a.defenseHome,q)){a.defensePatrolGoal=q;break;}}a.defensePatrolT=5+R()*3;a.defenseMove={};
  }
  if(D(a,a.defenseHome)>160){a.defensePatrolGoal=null;indoorMoveGuardTo(a,a.defenseHome,dt,48,a.defenseMove);}
  else if(a.defensePatrolGoal){const x=a.x,y=a.y;indoorMoveGuardTo(a,a.defensePatrolGoal,dt,48,a.defenseMove);if(D(a,a.defenseHome)>160){a.x=x;a.y=y;a.defensePatrolGoal=null;a.defenseMove={};}}
  else a.face=(a.defenseFacing??0)+Math.sin(performance.now()/900+a.id)*Math.PI/3;
 }
 return true;
}
function defenseShieldBlocks(h,b){
 if((h?.defenseShieldOpenUntil||0)>performance.now()||!h?.defenseShield||!h.alive||h.stun>0||h.stunRecover>0||h.blastAirT>0||h.houndPinned||!['v','r'].includes(b.k))return false;
 const incoming=Math.atan2(-b.vy,-b.vx)-(h.face||0);
 return Math.cos(incoming)>=.5;
}
function defenseShieldImpact(h,b){burst(b.x,b.y,4,'#c2e1e7',80);}
function drawDefenseShield(x,y,face,h){
 if(!h?.defenseShield||h.stun>0||h.blastAirT>0)return;
 g.save();g.translate(x,y);g.rotate(face);if((h.defenseShieldOpenUntil||0)>performance.now()){g.translate(-1,14);g.rotate(Math.PI/2);}g.fillStyle='#172b3c';g.fillRect(8,-15,7,30);g.fillStyle='#507a9c';g.fillRect(9,-12,5,24);g.fillStyle='#a8bfca';g.fillRect(13,-9,2,18);g.fillStyle='#263f51';g.fillRect(10,-5,3,10);g.restore();
}

// Defense-only durability. Return true when the existing fatal-hit path must be skipped.
function defenseAllySurvives(a){
 if(!isDefenseTest())return false;
 a.defenseHp=Math.max(0,(a.defenseHp??3)-1);
 return a.defenseHp>0;
}
function drawDefenseAllyHealth(a){
 if(!isDefenseTest())return;
 if(!defenseState.advanced){g.fillStyle='#182b22';g.fillRect(a.x-camX-12,a.y-cam-25,24,6);
 g.fillStyle='#a6de87';for(let i=0;i<(a.defenseHp??3);i++)g.fillRect(a.x-camX-11+i*8,a.y-cam-24,6,4);}
 if(a.defensePlaced&&a.defenseMode==='発見'&&a.defenseEnemy?.alive&&!(a.stun>0||a.stunRecover>0||a.blastAirT>0)){lab('!',a.x,a.y-30,'bold 18px system-ui','#8ddfff');
  if(a.frontCommander&&a.frontAimT>0&&a.shotCd<=0&&!(a.whistleT>0)){g.save();g.fillStyle='rgba(0,0,0,.58)';g.fillRect(a.x-camX-22,a.y-cam+24,44,5);g.fillStyle='#8ddfff';g.fillRect(a.x-camX-22,a.y-cam+24,44*Math.min(1,a.frontAimT/.5),5);g.restore();}
 }
}

function defenseItemCenter(hit){const q=hit.item;return ['crate','barrel','barrier'].includes(hit.kind)?{x:q.x+q.w/2,y:q.y+q.h/2}:{x:q.x,y:q.y};}
function defenseOutsidePlan(point){const f=indoorWorld.floors[0].footprint;return point.x<f.x||point.x>f.x+f.w||point.y<f.y||point.y>f.y+f.h;}
function defenseMovePlacement(hit,point){
 if(!defensePlanActive()||!hit||!hit.list.includes(hit.item))return false;
 if(defenseOutsidePlan(point))return defenseRemovePlacement(hit,true);
 const q=hit.item,old=defenseItemCenter(hit);
 if(!defensePlacementValid(hit.kind,point.x,point.y,q)){defenseState.planNotice='ここには移動できません。元の位置に戻しました';return false;}
 q.x+=point.x-old.x;q.y+=point.y-old.y;
 if(q.defenseHome){q.defenseHome={...point};q.defensePatrolGoal=null;q.defenseMove={};}
 rebuildSpatialGrid();for(const pos of [old,point])indoorRefreshDamagedNavigation(pos.x,pos.y,100);
 defenseState.planDirty=true;return true;
}

function drawDefenseTurretAmmo(v,x,y){
 if(!isDefenseTest()||!v.defenseFriendly||v.destroyed)return;
 const max=v.t.vmax,ammo=Math.max(0,Math.min(max,v.v)),fraction=ammo/max;
 g.save();g.fillStyle='#17241c';g.fillRect(x-25,y-39,50,8);
 g.fillStyle=fraction<=.2?'#ef7568':'#b7df83';g.fillRect(x-24,y-38,48*fraction,6);
 g.font='bold 10px system-ui';g.textAlign='center';g.textBaseline='bottom';g.fillStyle=ammo===0?'#ff9a8d':'#edf4e7';g.fillText(ammo+'/'+max,x,y-41);g.restore();
}

// Map the central 3x3 cells to 95% of their former physical width/height,
// while the outer footprint uses 110% width and 90% height.
function defenseLayoutAxis(value,vertical){
 const start=vertical?80:70,end=vertical?1340:970,center=vertical?710:520,lo=center-270,hi=center+270,ratio=.95/(vertical?.9:1.1),innerLo=center-270*ratio,innerHi=center+270*ratio;
 if(value<lo)return start+(value-start)*(innerLo-start)/(lo-start);
 if(value>hi)return innerHi+(value-hi)*(end-innerHi)/(end-hi);
 return center+(value-center)*ratio;
}

function defensePlanFacing(item,fallback){const gesture=defenseState?.planGesture;return gesture?.held&&gesture.hit?.item===item?gesture.angle:fallback;}
function defenseAllyInArc(a,target){return Math.cos(Math.atan2(target.y-a.y,target.x-a.x)-(a.face??a.defenseFacing??0))>=-1e-9;}
function defenseCommanderSpawn(elapsed,shield){
 const d=defenseState,rate=elapsed>=120?15:elapsed>=60?8:0;
 if(d.commanderRate!==rate){d.commanderRate=rate;d.commanderBudget=0;}
 d.commanderBudget=(d.commanderBudget||0)+rate;
 if(!shield&&d.commanderBudget>=100){d.commanderBudget-=100;return true;}
 return false;
}

function beginDefenseEnding(success){
 if(!isDefenseTest()||defenseState.phase==='ending'||defenseState.phase==='ended')return false;
 const d=defenseState;d.phase='ending';d.endingSuccess=success;d.endingTime=0;d.sparkleClock={elapsed:.5};d.sparkleObjects=[{x:d.generator.x,y:d.generator.y,width:d.generator.w,height:d.generator.h}];state='defenseEnding';
 if(indoorWorld?.alarm)indoorWorld.alarm.active=false;
 d.selection=null;for(const key in keys)keys[key]=false;bombReq=false;skillReq=false;interact=false;shake=0;
 if(!success)sfx('shellExplosion',{x:d.generator.x,y:d.generator.y});
 say(success?d.targetName+'の防衛に成功！':d.targetName+'が破壊された');syncDefensePlacement();return true;
}
function updateDefenseEnding(dt){
 if(!isDefenseTest()||state!=='defenseEnding'||defenseState.phase!=='ending')return;
 defenseState.endingTime+=dt;
 if(!defenseState.endingSuccess){
  defenseState.destructionClock=(defenseState.destructionClock||0)-dt;
  if(defenseState.destructionClock<=0){defenseState.destructionClock=.1;goalDestructionFx(defenseState.generator);}
  for(const f of fx)f.l-=dt;fx=fx.filter(f=>f.l>0);updateParts(dt);
  flash=Math.max(0,flash-dt*2.5);
 }
 if(defenseState.endingTime>=2-1e-9)defenseFinish(defenseState.endingSuccess);
}
function defenseEndingCamera(){const q=defenseState.generator;return{x:q.x+q.w/2-W/2,y:q.y+q.h/2-H/2};}
function drawDefenseEnding(){
 const d=defenseState,q=d.generator,t=d.endingTime,x=q.x+q.w/2-camX,y=q.y+q.h/2-cam;
 g.save();g.setTransform(1,0,0,1,0,0);
 if(d.endingSuccess){
  d.sparkleClock.elapsed=t+.5;drawFrontlineVictorySparkles(d.sparkleClock,d.sparkleObjects);
 }
 g.restore();
}

function defenseObjectAim(h,o){
 const r=objectHitRect(o),cx=r.x+r.w/2,cy=r.y+r.h/2,dx=h.x-cx,dy=h.y-cy,k=Math.max(Math.abs(dx)/(r.w/2+2),Math.abs(dy)/(r.h/2+2),.001);
 return{x:cx+dx/k,y:cy+dy/k};
}
function updateDefenseObstacleTarget(h,dt){
 if(!isDefenseTest()||defenseState.phase!=='defend')return false;
 h.defenseObjectScanT=(h.defenseObjectScanT||0)-dt;
 if(h.defenseObjectTarget&&!objects.includes(h.defenseObjectTarget)){h.defenseObjectTarget=null;h.defenseObjectScanT=0;h.defenseAimT=0;}
 if(h.defenseObjectScanT<=0){
  h.defenseObjectScanT=.25;let best=null,bestDistance=Infinity;
  for(const o of nearbyObjects(h.x,h.y,480)){
   if(!['crate','barrel'].includes(o.kind)||o.wrecked||!objects.includes(o))continue;
   const point=defenseObjectAim(h,o),distance=D(h,point);
   if(distance<bestDistance&&canDetect(h,point,h.face,'defenseObject')){best=o;bestDistance=distance;}
  }
  if(best!==h.defenseObjectTarget){h.defenseObjectPause=best?foundModePause():0;h.defenseAimT=0;}
  h.defenseObjectTarget=best;
 }
 const object=h.defenseObjectTarget;if(!object)return false;
 const point=defenseObjectAim(h,object);
 h.defenseMode='破壊';h.face=Math.atan2(point.y-h.y,point.x-h.x);
 if(h.defenseObjectPause>0){h.defenseObjectPause=Math.max(0,h.defenseObjectPause-dt);return true;}
 if(h.cd<=0)defenseTryShot(h,h.face,Math.max(360,D(h,point)+40),dt);
 return true;
}

function syncDefenseTurretIcon(){
 const art=loadDefenseTurretArt(),assets=[art.base,art.turret];
 if(!assets.every(assetOK))return;
 const icon=document.getElementById('defenseIcon_turret');if(!icon)return;
 if(icon.defenseIconAssets?.every((image,i)=>image===assets[i]))return;
 icon.width=icon.height=96;
 const context=icon.getContext('2d'),saved=g;context.save();
 try{
  context.clearRect(0,0,96,96);context.translate(48,40);context.scale(.55,.55);g=context;
  drawDefensePixelTurret({v:40,aim:Math.PI/2,defenseRenderAim:Math.PI/2},0,0,Math.PI/2,false);
  icon.defenseIconAssets=assets.slice();
 }finally{g=saved;context.restore();}
}
function syncDefenseAllyIcons(){
 const assets=[CHARACTER_ART.player_plain,CHARACTER_ART.rifle,CHARACTER_ART.launcher];
 if(!assets.every(assetOK))return;
 for(const kind of ['ally','commander']){
  const icon=document.getElementById('defenseIcon_'+kind);if(!icon)continue;
  if(icon.defenseIconAssets?.every((image,i)=>image===assets[i]))continue;
  icon.width=icon.height=96;
  const context=icon.getContext('2d'),saved=g;context.save();
  try{
   context.clearRect(0,0,96,96);context.translate(48,36);context.scale(1.6,1.6);g=context;
   const actor={x:0,y:0,alive:true,frontCommander:kind==='commander',characterShotAt:-1e9};
   soldier(0,0,Math.PI/2,true,false,false,false,actor.frontCommander?'blue':'',true,false,actor);
   icon.defenseIconAssets=assets.slice();
  }finally{g=saved;context.restore();}
 }
}
