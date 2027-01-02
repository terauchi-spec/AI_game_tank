// Outdoor defense adapter. Rendering, vehicles, weapons and the defense mission stay shared.
const DEFENSE_ADVANCED_STAGE={id:'defenseAdvanced',name:'防衛（上級）',target:'森林の軍司令施設を3分防衛'};
function isDefenseAdvanced(){return typeof stageMode!=='undefined'&&stageMode==='defenseAdvanced';}
function setupDefenseAdvancedWorld(){
 WW=960;WH=2600;defenseTest=true;defenseBeginner=false;
 const style=ZONE_STYLE['森林'];ZONES=[{n:'森林',y0:WH,y1:0,g:style.g,p:style.p.slice(),pat:null}];
 base={x:-10000,y:-10000,w:1,h:1,hp:30,maxHp:30,deadAt:0};
 covers=[];objects=[];cars=[];etanks=[];humans=[];bullets=[];parts=[];bombs=[];items=[];waves=[];fx=[];bushes=[];water=[];bridges=[];mud=[];roadBands=[];
 const q={x:WW/2-COMMAND_BASE_W/2,y:WH/2-COMMAND_BASE_H/2,w:COMMAND_BASE_W,h:COMMAND_BASE_H,kd:3,hp:999999,defenseGenerator:true,defenseHeadquarters:true};
 // A randomly positioned crossing always has a traversable bridge. Reuse ordinary river rendering/current.
 const riverY=R()<.5?650:1950,rh=110+R()*70,bw=176+R()*64,bx=120+R()*(WW-bw-240),flowDir=R()<.5?-1:1,flowSpeed=6+R()*24;
 water.push({x:0,y:riverY-rh/2,w:bx,h:rh,flowDir,flowSpeed},{x:bx+bw,y:riverY-rh/2,w:WW-bx-bw,h:rh,flowDir,flowSpeed});
 bridges.push({x:bx,y:riverY-rh/2,w:bw,h:rh,flowDir,flowSpeed});
 const roadY=(riverY<WH/2?1950:650)+(R()-.5)*120,kind=R()<.5?'asphalt':'dirt',roadH=kind==='asphalt'?176:96;
 roadBands.push({x:0,y:roadY-roadH/2,w:WW,h:roadH,kind,lanes:kind==='asphalt'?2:1});
 // Generate the ordinary forest first, then keep half the eligible trees. Never scale tree artwork.
 genCovers();covers.forEach(c=>c.y*=MAP_SCALE);setupForestBroadleafTrees();
 const bridgeX=bx+bw/2;
 const lane=[{x:WW/2,y:40},{x:WW/2,y:riverY-rh/2-90},{x:bridgeX,y:riverY-rh/2-90},{x:bridgeX,y:riverY+rh/2+90},{x:WW/2,y:riverY+rh/2+90},{x:WW/2,y:WH-40}];
 const parking=[{x:q.x-100,y:WH/2-90},{x:q.x-100,y:WH/2+90},{x:q.x+q.w+100,y:WH/2-90},{x:q.x+q.w+100,y:WH/2+90}];
 const eligible=covers.filter(c=>c.kd===6&&c.x>=20&&c.x+c.w<=WW-20&&c.y>=100&&c.y+c.h<=WH-100&&
  !ov2(c,{x:q.x-36,y:q.y-60,w:q.w+72,h:q.h+120},0)&&!parking.some(v=>circleHitsCover(v.x,v.y,82,c))&&
  !water.some(w=>ov2(c,w,28))&&!roadBands.some(r=>ov2(c,r,25))&&
  !lane.some((a,i)=>i+1<lane.length&&segmentHitsCover(a,lane[i+1],c,42)));
 const forestReferenceCount=eligible.length;indoorShuffle(eligible,R);covers=eligible.slice(0,Math.round(eligible.length*.5));covers.push(q);
 const types=[TYPES[R()*TYPES.length|0],TYPES[R()*TYPES.length|0],ARMORED_TYPE,{...TRUCK_TYPE,n:'ジープ'}];
 types.forEach((t,i)=>cars.push({...parking[i],t,kind:i===3?'truck':'tank',hp:t.hp,c:t.cmax||0,v:t.vmax||0,f:t.fmax,ch:0,mgHits:0,body:i<2?-Math.PI/2:Math.PI/2,defenseInitialVehicle:true,...(i===3?{defenseJeep:true}:{})}));
 const fp={x:0,y:0,w:WW,h:WH},step=24,cols=Math.ceil(WW/step),rows=Math.ceil(WH/step),length=cols*rows;
 const grid={x:0,y:0,step,cols,rows,solid:new Uint8Array(length),parents:new Int32Array(length),seen:new Uint16Array(length),queue:new Int32Array(length),epoch:0};
 const floor={number:1,footprint:fp,rooms:[],props:[],walls:[],guards:humans,doors:[],stairObstacles:[],navigation:{grid,centers:[]}};
 // Only the shared path grid and planning footprint are used; no indoor geometry or indoor rendering.
 indoorWorld={outdoorDefense:true,currentFloor:0,floors:[floor],alarm:{active:false,elapsed:0},exterior:[]};
 const doubleNorth=R()<.5;
 const gates=[{x:WW*.35,y:0,side:-1,w:82},{x:WW*.65,y:WH,side:1,w:82},{x:WW*.65,y:doubleNorth?0:WH,side:doubleNorth?-1:1,w:82}];
 defenseCancelPlanGesture();
 defenseState={advanced:true,beginner:false,targetName:'軍司令施設',outdoorBounds:{left:0,right:WW,top:0,bottom:WH},forestReferenceCount,
  generator:q,generatorRoom:null,gates,approaches:[{x:WW/2,y:q.y-100},{x:WW/2,y:q.y+q.h+100}],smokeTime:0,phase:'prepare',
  planDirty:true,planZoom:1,planPanX:0,planPanY:0,deleteMode:false,remaining:DEFENSE_SECONDS,hp:DEFENSE_GENERATOR_HP,maxHp:DEFENSE_GENERATOR_HP,
  spawnCount:0,spawnT:0,waves:0,selection:null,facing:-Math.PI/2,stock:{crate:8,barrel:8,turret:5,gatling:1,ally:12,commander:4}};
 p.x=WW/2;p.y=q.y+q.h+70;p.body=p.ang=-Math.PI/2;
 rebuildSpatialGrid();refreshDefenseAdvancedNavigation();
 const choices=indoorShuffle(['green','white','red'],R).slice(0,2),placed=[];
 for(const color of choices){
  const candidates=indoorWorld.floors[0].navigation.centers.filter(v=>v.x>80&&v.x<WW-80&&v.y>180&&v.y<WH-180&&D(v,p)>160&&
   !ov2({x:v.x-20,y:v.y-20,w:40,h:40},q,100)&&!cars.some(c=>D(c,v)<100)&&placed.every(a=>D(a,v)>200)&&!hitsC(v.x,v.y,18)&&!inWaterAt(v.x,v.y,18));
  if(!candidates.length)throw Error('防衛上級：無線機の配置場所がありません');
  const point={...candidates[R()*candidates.length|0],got:false,defenseColor:color};placed.push(point);
  if(color==='green')radio=point;else if(color==='white')whiteRadio=point;else redRadio=point;
 }
 defenseState.radioColors=choices;
 rebuildSpatialGrid();refreshDefenseAdvancedNavigation();captureBuildingGroundMarks();
 scoreStats.stage=currentStageId();scoreStats.debugUsed=true;scoreStats.objectiveTotal=1;scoreStats.documentTotal=0;scoreStats.startY=p.y;
 weatherNext=99999;baseSpawnT=99999;loadDefenseTurretArt();say('森林の平面図で配置し、「準備完了」で侵攻開始');
}
function refreshDefenseAdvancedNavigation(){
 if(!isDefenseAdvanced()||!indoorWorld?.outdoorDefense)return;
 const floor=indoorWorld.floors[0],nav=floor.navigation,grid=nav.grid;grid.solid.fill(0);grid.seen.fill(0);grid.epoch=0;
 // Enemy infantry can ford anywhere; allies and placement keep the existing dry-land grid.
 const raider=nav.raiderNavigation??={grid:{...grid,solid:new Uint8Array(grid.solid.length),parents:new Int32Array(grid.solid.length),seen:new Uint16Array(grid.solid.length),queue:new Int32Array(grid.solid.length),epoch:0}};
 const rects=[...covers.filter(c=>!c.noHit&&!c.noMovementCollision).map(coverHitRect),...objects.map(objectHitRect),...water];
 for(let i=0;i<rects.length;i++){
  // Copy obstacle occupancy before water is added to the dry-land grid.
  if(i===rects.length-water.length)raider.grid.solid.set(grid.solid);
  const rect=rects[i];if(!rect)continue;
  const x0=Math.max(0,Math.ceil((rect.x-11)/grid.step-.5)),x1=Math.min(grid.cols-1,Math.floor((rect.x+rect.w+11)/grid.step-.5));
  const y0=Math.max(0,Math.ceil((rect.y-11)/grid.step-.5)),y1=Math.min(grid.rows-1,Math.floor((rect.y+rect.h+11)/grid.step-.5));
  for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++)grid.solid[y*grid.cols+x]=1;
 }
 if(!water.length)raider.grid.solid.set(grid.solid);
 raider.grid.seen.fill(0);raider.grid.epoch=0;
 floor.navigation.centers=[];
 for(let id=0;id<grid.solid.length;id++)if(!grid.solid[id]&&id%grid.cols>0&&id%grid.cols<grid.cols-1&&Math.floor(id/grid.cols)<grid.rows-1){
  floor.navigation.centers.push({x:(id%grid.cols+.5)*grid.step,y:(Math.floor(id/grid.cols)+.5)*grid.step});
 }
 for(const actor of [...humans,...allies])if(actor.defenseMove)actor.defenseMove.routePath=null;
}
function moveDefenseAdvancedActor(actor,goal,dt,speed,moveState=null){
 if(!goal)return false;
 const a=moveState||(actor.defenseMove??={}),floorNav=indoorWorld.floors[0].navigation,nav=actor.defenseRaider?floorNav.raiderNavigation:floorNav;
 a.routeT=Math.max(0,(a.routeT||0)-dt);
 if(!a.routePath?.length||a.routeT<=0||!a.routeGoal||D(a.routeGoal,goal)>50){
  a.routeGoal={x:goal.x,y:goal.y};a.routePath=indoorGridDetour(nav,actor,goal,nav.grid.solid.length);a.routeT=2;
 }
 if(!a.routePath?.length)return false;
 while(a.routePath.length>1&&D(actor,a.routePath[0])<9)a.routePath.shift();
 const dest=a.routePath[0],distance=D(actor,dest);if(distance<2)return true;
 const angle=Math.atan2(dest.y-actor.y,dest.x-actor.x),step=Math.min(distance,speed*dt),x=actor.x,y=actor.y;
 mv(actor,Math.cos(angle)*step,Math.sin(angle)*step,8);actor.face=angle;
 if(Math.hypot(actor.x-x,actor.y-y)<step*.1)a.routeT=Math.min(a.routeT,.25);
 return true;
}
function drawDefenseHeadquarters(q){
 const image=COVER_IMG.command_building_1;
 if(assetOK(image))g.drawImage(image,q.x,q.y,q.w,q.h);
 else{g.fillStyle='#65705a';g.fillRect(q.x,q.y,q.w,q.h);}
 return true;
}
function drawDefenseAdvancedPlanTerrain(c){
 // Called in world coordinates, without a separate full-map raster.
 for(const r of roadBands){c.fillStyle=r.kind==='asphalt'?'#596163':'#80704d';c.fillRect(r.x,r.y,r.w,r.h);}
 c.fillStyle='#326c83';for(const r of water)c.fillRect(r.x,r.y,r.w,r.h);
 c.fillStyle='#9c8e68';for(const r of bridges)c.fillRect(r.x,r.y,r.w,r.h);
 for(const v of cars)if(v.defenseInitialVehicle){c.fillStyle='#c7d0b1';c.fillRect(v.x-22,v.y-30,44,60);}
 for(const r of [radio,whiteRadio,redRadio])if(r&&!r.got){c.fillStyle=r.defenseColor==='red'?'#e3756b':r.defenseColor==='white'?'#f4f3e9':'#8ac681';c.fillRect(r.x-12,r.y-12,24,24);}
}
