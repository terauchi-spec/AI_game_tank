// Approved armored car: independently rotating WebP hull/turret over six pixel tires.
const ARMORED_CAR_BODY_SCALE=1.05,ARMORED_CAR_TURRET_SCALE=1.3;
const armoredCarArtwork=new Map(),armoredCarLoadState=new Map();
function armoredCarImage(layer){
 let image=armoredCarArtwork.get(layer);
 if(!image){
  image=new Image();image.decoding='async';
  const load={retries:0,failed:false,nextRetryAt:0};
  armoredCarArtwork.set(layer,image);armoredCarLoadState.set(layer,load);
  image.onload=()=>{load.failed=false;};
  image.onerror=()=>{load.failed=true;load.nextRetryAt=Date.now()+1000;};
  image.src='/assets/vehicles/player/armored/'+layer+'-short-six-wheel.webp?v=2026.12.01.2312';
 }else{
  const load=armoredCarLoadState.get(layer);
  // A transient initial failure must not permanently lock this vehicle to pixel art.
  // Retry only failed images, at most twice, never create a polling timer.
  if(load.failed&&load.retries<2&&Date.now()>=load.nextRetryAt){
   load.failed=false;load.retries++;
   image.src='/assets/vehicles/player/armored/'+layer+'-short-six-wheel.webp?v=2026.12.01.2312&retry='+load.retries;
  }
 }
 return image;
}
function loadArmoredCarArtwork(){armoredCarImage('hull');armoredCarImage('turret');}
function drawArmoredCarArt(x,y,body,ang,vehicle=null){
 const hull=armoredCarImage('hull'),turret=armoredCarImage('turret');
 if(!hull.complete||!(hull.naturalWidth>0)||!turret.complete||!(turret.naturalWidth>0))return false;
 if(typeof sharedVehicleTireStrip!=='function')return false;
 // Match the legacy outer tire width while retaining the approved source aspect ratio.
 const height=72*ARMORED_CAR_BODY_SCALE,width=height*400/698,scale=height/698;
 const tireWidth=46*scale,tireHeight=134*scale;
 const phase=((truckTirePhase(vehicle,x,y,body)%4)+4)%4,strip=sharedVehicleTireStrip();
 g.save();g.translate(x,y);g.rotate(body+Math.PI/2);
 g.save();g.translate(3,4);g.globalAlpha*=.26;g.fillStyle='#000';g.beginPath();
 g.roundRect(-width*.455,-height*.46,width*.91,height*.98,4);g.fill();g.restore();
 g.imageSmoothingEnabled=false;
 for(const row of [232,383,534])for(const side of [-1,1]){
  drawStaticRaster(strip,0,phase,8,20,side*198*scale-tireWidth/2,(row-344)*scale-tireHeight/2,tireWidth,tireHeight);
 }
 g.imageSmoothingEnabled=true;g.imageSmoothingQuality='high';
 g.drawImage(hull,-199*scale,-344*scale,width,height);g.restore();
 // Scale the gun independently, retaining its original mounting pivot.
 const turretScale=72/698*ARMORED_CAR_TURRET_SCALE,turretWidth=158*turretScale,turretHeight=307*turretScale;
 g.save();g.translate(x,y);g.rotate(ang+Math.PI/2);
 g.imageSmoothingEnabled=true;g.imageSmoothingQuality='high';
 g.drawImage(turret,-79*turretScale,-256*turretScale,turretWidth,turretHeight);
 g.restore();return true;
}

// Three overlapping circles follow the visible enlarged chassis, not the gun barrel.
// Reuse the same footprint for movement, shots, crushing and enemy vehicle contact.
function armoredCarActor(actor){
 const v=actor===p?p.tank:actor?.vehicle||actor;
 return v?.t?.id==='armored';
}
function armoredCarCircles(actor,x,y,test){
 const body=actor===p?p.body:actor?.vehicle?actor.face:actor.body||0;
 const ux=Math.cos(body),uy=Math.sin(body);
 for(const d of [-14,0,14])if(test(x+ux*d*ARMORED_CAR_BODY_SCALE,y+uy*d*ARMORED_CAR_BODY_SCALE,22*ARMORED_CAR_BODY_SCALE))return true;
 return false;
}
function armoredCarTerrainBlocked(actor,x,y){
 return armoredCarCircles(actor,x,y,(cx,cy,r)=>cx<=r||cx>=WW-r||cy<=r||cy>=WH-r||hitsC(cx,cy,r));
}
function armoredCarCircleHit(actor,x,y,r=0){
 return armoredCarCircles(actor,actor.x,actor.y,(cx,cy,cr)=>Math.hypot(x-cx,y-cy)<=cr+r);
}
function armoredCarBulletImpact(actor,a,b){
 let first=Infinity;
 armoredCarCircles(actor,actor.x,actor.y,(cx,cy,r)=>{
  const dx=b.x-a.x,dy=b.y-a.y,rx=a.x-cx,ry=a.y-cy,c=rx*rx+ry*ry-r*r,len=dx*dx+dy*dy;
  if(c<=0){first=0;return false;}if(len<=0)return false;
  const dot=rx*dx+ry*dy,disc=dot*dot-len*c;
  if(disc>=0){const t=(-dot-Math.sqrt(disc))/len;if(t>=0&&t<=1)first=Math.min(first,t);}
  return false;
 });
 return first<=1?{x:a.x+(b.x-a.x)*Math.min(1,first+1e-6),y:a.y+(b.y-a.y)*Math.min(1,first+1e-6)}:null;
}
