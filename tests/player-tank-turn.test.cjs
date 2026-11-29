const {test}=require('node:test'),assert=require('node:assert/strict'),path=require('node:path');
const {createGameEngine}=require('./helpers/game-engine.cjs');
const root=path.join(__dirname,'..');
function start(){
 const h=createGameEngine(root,{touch:true});
 h.run(`stageMode='beginner';reset(false);state='play';
  covers=[];objects=[];humans=[];etanks=[];cars=[];water=[];mud=[];bushes=[];allies=[];roadTruckEvents=[];
  mission=null;rebuildSpatialGrid();touchTurretAngle=.7;
  playerMove=(dx,dy)=>{p.x+=dx;p.y+=dy;return Math.hypot(dx,dy);};`);
 return h;
}
test('all seven player tanks stop to pivot on opposite input and resume at the original speed',()=>{
 const h=start();
 assert.equal(h.run(`(()=>{
  for(const type of TYPES)for(const [key,body] of [['ArrowLeft',0],['ArrowRight',Math.PI],['ArrowUp',Math.PI/2],['ArrowDown',-Math.PI/2]]){
   for(const key of Object.keys(keys))keys[key]=false;
   p.x=480;p.y=5000;p.body=body;p.ang=.7;
   p.tank={kind:'tank',t:type,f:100,v:100,c:100};keys[key]=true;
   const frames=Math.ceil(180/type.pivotRate*60);
   for(let frame=0;frame<frames-1;frame++){
    update(1/60);
    if(p.x!==480||p.y!==5000||p.tank.f!==100||Math.abs(p.ang-.7)>1e-9)return false;
   }
   update(1/60);
   if(Math.abs(Math.hypot(p.x-480,p.y-5000)-type.sp/60)>1e-8||p.tank.playerPivoting)return false;
   if(Math.abs(p.tank.f-(100-type.sp/60*.04))>1e-8)return false;
  }
  return true;
 })()`),true);
});
test('straight controls retain immediate movement; infantry and fighters still face input immediately',()=>{
 const h=start();
 assert.equal(h.run(`(()=>{
  for(const [vehicle,body] of [[{kind:'tank',t:TYPES[0],f:100},0],
   [{kind:'fighter',t:FIGHTER_TYPE,f:100,hp:FIGHTER_TYPE.hp},Math.PI],[null,Math.PI]]){
   p.x=480;p.y=5000;p.body=body;p.tank=vehicle;
   keys.ArrowRight=true;update(1/60);
   if(!(p.x>480)||p.y!==5000||p.body!==0)return false;
  }
  return true;
 })()`),true);
});
test('release and empty fuel stop a player pivot, and changing the requested direction follows the short turn',()=>{
 const h=start();
 assert.equal(h.run(`(()=>{
  p.tank={kind:'tank',t:TYPES[0],f:100};p.x=480;p.y=5000;p.body=0;
  keys.ArrowLeft=true;update(.1);const turned=p.body;
  keys.ArrowLeft=false;update(.1);
  if(p.body!==turned||p.tank.playerPivoting)return false;
  keys.ArrowLeft=true;update(.1);const before=p.body;
  keys.ArrowLeft=false;keys.ArrowUp=true;update(.1);
  if(Math.abs(p.body-before)>TYPES[0].pivotRate*Math.PI/180*.1+1e-9||p.x!==480||p.y!==5000)return false;
  p.tank.f=0;const stopped=p.body;update(.1);
  return p.body===stopped&&!p.tank.playerPivoting&&p.x===480&&p.y===5000;
 })()`),true);
});
test('player pivots use each model rate independently of frame rate',()=>{
 const h=start();
 assert.equal(h.run(`(()=>{
  for(const type of TYPES)for(const dt of [1/30,1/60,1/120]){
   p.body=0;p.tank={kind:'tank',t:type};
   for(let frame=0;frame<Math.ceil(180/type.pivotRate/dt)-1;frame++)if(turnPlayerTankBody(Math.PI,dt))return false;
   if(!turnPlayerTankBody(Math.PI,dt)||Math.abs(angD(Math.PI,p.body))>1e-8)return false;
  }
  return true;
 })()`),true);
});

test('all tracked tanks steer on arcs for perpendicular and diagonal inputs at every frame rate',()=>{
 const h=start();
 assert.equal(h.run(`(()=>{
  for(const type of TYPES)for(const dt of [1/30,1/60,1/120])for(const desired of [-Math.PI/2,-Math.PI/4,Math.PI/4,Math.PI/2]){
   for(const key of Object.keys(keys))keys[key]=false;
   p.x=480;p.y=5000;p.body=0;p.ang=.7;p.tank={kind:'tank',t:type,f:100};
   keys[desired<0?'ArrowUp':'ArrowDown']=true;
   if(Math.abs(desired)<Math.PI/2)keys.ArrowRight=true;
   update(dt);
   if(Math.abs(p.body-desired)<1e-6||Math.abs(p.body-Math.sign(desired)*type.turnRate*Math.PI/180*dt)>1e-8)return false;
   if(!(p.x>480)||Math.sign(p.y-5000)!==Math.sign(desired)||p.tank.playerPivoting||p.tank.f>=100||Math.abs(p.ang-.7)>1e-8)return false;
   const frames=Math.ceil(Math.abs(desired)/(type.turnRate*Math.PI/180)/dt);
   for(let i=1;i<frames;i++)update(dt);
   if(Math.abs(angD(desired,p.body))>1e-8)return false;
   const remaining=frames*dt-Math.abs(desired)/(type.turnRate*Math.PI/180);
   if(Math.abs(p.x-(480+24*Math.abs(Math.sin(desired))+Math.cos(desired)*type.sp*remaining))>1e-7||Math.abs(p.y-(5000+24*Math.sign(desired)*(1-Math.cos(desired))+Math.sin(desired)*type.sp*remaining))>1e-7)return false;
   const x=p.x,y=p.y;update(dt);
   if(Math.abs(Math.hypot(p.x-x,p.y-y)-type.sp*dt)>1e-8)return false;
  }
  return true;
 })()`),true);
});

test('trucks and armored cars steer smoothly on arcs and pivot before reversing at 30/60/120fps',()=>{
 const h=start();
 assert.equal(h.run(`(()=>{
  for(const [kind,type] of [['truck',TRUCK_TYPE],['tank',ARMORED_TYPE]]){
   const rate=(kind==='truck'?405:202.5)*Math.PI/180;
   for(const dt of [1/30,1/60,1/120])for(const desired of [-Math.PI/2,-Math.PI/4,Math.PI/4,Math.PI/2,Math.PI]){
    for(const key of Object.keys(keys))keys[key]=false;
    p.x=480;p.y=5000;p.body=0;p.ang=.7;p.tank={kind,t:type,f:100,v:120};
    if(desired===Math.PI)keys.ArrowLeft=true;
    else {keys[desired<0?'ArrowUp':'ArrowDown']=true;if(Math.abs(desired)<Math.PI/2)keys.ArrowRight=true;}
    const frames=Math.ceil(Math.abs(desired)/rate/dt);
    for(let i=0;i<frames;i++){
     const before=p.body;update(dt);
     if(Math.abs(angD(p.body,before))>rate*dt+1e-9)return false;
     if(i===0&&Math.abs(angD(desired,p.body))<1e-6)return false;
     if(desired===Math.PI&&i<frames-1&&(p.x!==480||p.y!==5000||p.tank.f!==100))return false;
     if(kind==='truck'&&Math.abs(angD(p.ang,p.body))>1e-9)return false;
     if(kind==='tank'&&Math.abs(p.ang-.7)>1e-9)return false;
    }
    if(Math.abs(angD(desired,p.body))>1e-9||p.tank.playerPivoting)return false;
    const x=p.x,y=p.y;update(dt);
    if(Math.abs(Math.hypot(p.x-x,p.y-y)-type.sp*dt)>1e-8)return false;
    if(Math.abs(angD(Math.atan2(p.y-y,p.x-x),p.body))>1e-9)return false;
   }
  }
  return true;
 })()`),true);
});

test('wheel vehicle steering takes the shortest angle and stops on release or empty fuel',()=>{
 const h=start();
 assert.equal(h.run(`(()=>{
  for(const [kind,type] of [['truck',TRUCK_TYPE],['tank',ARMORED_TYPE]]){
   for(const key of Object.keys(keys))keys[key]=false;
   p.x=480;p.y=5000;p.body=-Math.PI+.02;p.tank={kind,t:type,f:100};
   keys.ArrowLeft=true;update(1/60);
   if(Math.abs(Math.atan2(Math.sin(Math.PI-p.body),Math.cos(Math.PI-p.body)))>1e-9)return false;
   keys.ArrowLeft=false;keys.ArrowRight=true;update(1/60);
   if(!p.tank.playerPivoting)return false;
   keys.ArrowRight=false;const stopped=p.body,x=p.x,y=p.y;update(1/60);
   if(p.body!==stopped||p.x!==x||p.y!==y||p.tank.playerPivoting)return false;
   keys.ArrowRight=true;p.tank.f=0;update(1/60);
   if(p.body!==stopped||p.x!==x||p.y!==y)return false;
  }
  return true;
 })()`),true);
});
