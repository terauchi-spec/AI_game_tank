const {test}=require('node:test'),assert=require('node:assert/strict'),path=require('node:path');
const {createGameEngine}=require('./helpers/game-engine.cjs');
function scene(){const h=createGameEngine(path.join(__dirname,'..'));h.run(`stageMode='beginner';reset(false);state='play';covers=[];objects=[];humans=[];etanks=[];cars=[];water=[];mud=[];bushes=[];allies=[];partner=null;hound=null;mission=null;roadTruckEvents=[];p.x=500;p.y=5000;p.body=0;p.tank={kind:'tank',t:ARMORED_TYPE,f:95,c:0,v:120};rebuildSpatialGrid();`);return h;}
test('armored collision follows long chassis and rotates independently from the gun',()=>{
 const h=scene();assert.equal(h.run(`(()=>{if(!armoredCarCircleHit(p,535,5000)||armoredCarCircleHit(p,500,5025))return false;p.ang=Math.PI/2;if(!armoredCarCircleHit(p,535,5000))return false;p.body=Math.PI/2;return armoredCarCircleHit(p,500,5035)&&!armoredCarCircleHit(p,525,5000);})()`),true);
});
test('movement stops the visible nose at walls but allows clearance beside the narrower hull',()=>{
 const h=scene();assert.equal(h.run(`(()=>{covers=[{x:539,y:4960,w:10,h:80,kd:1}];rebuildSpatialGrid();playerMove(8,0,28,.1);if(p.x!==500)return false;covers=[{x:440,y:5026,w:160,h:10,kd:1}];rebuildSpatialGrid();playerMove(5,0,28,.1);return p.x===505;})()`),true);
});
test('enemy rounds hit the nose but miss outside the narrower side, including after rotation',()=>{
 const h=scene();assert.equal(h.run(`(()=>{const shot=(x,y)=>enemyPlayerBulletImpact({from:'e',x,y:5040},x,4960);if(!shot(534,5040)||shot(500,5040)===null)return false;const miss=enemyPlayerBulletImpact({from:'e',x:540,y:5025},460,5025);if(miss)return false;p.body=Math.PI/2;return !!enemyPlayerBulletImpact({from:'e',x:540,y:5034},460,5034);})()`),true);
});
test('turning cannot rotate the long chassis through adjacent scenery',()=>{
 const h=scene();assert.equal(h.run(`(()=>{covers=[{x:450,y:5027,w:100,h:10,kd:1}];rebuildSpatialGrid();const before=p.body;turnPlayerTankBody(Math.PI/2,1);return p.body===before&&p.tank.armoredTurnBlocked;})()`),true);
});
test('coasting armored cars and partner vehicles share the directional obstacle footprint',()=>{
 const h=scene();assert.equal(h.run(`(()=>{covers=[{x:539,y:4960,w:10,h:80,kd:1}];rebuildSpatialGrid();const v={x:500,y:5000,body:0,t:ARMORED_TYPE};mv(v,8,0,28);const a={x:500,y:5000,face:0,vehicle:v};mv(a,8,0,27);return v.x===500&&a.x===500;})()`),true);
});
test('enemy tank contact includes the armored nose and produces both vehicle wrecks',()=>{
 const h=scene();assert.equal(h.run(`(()=>{debugInvincible=false;areaDebugEnabled=false;etanks=[{x:560,y:5000,alive:true,body:0,ang:0}];const hit=checkDrivenTruckCrash();return hit&&!p.tank&&!etanks[0].alive&&tankWrecks.length===2;})()`),true);
});

test('five percent body enlargement expands both the nose and side collision envelope',()=>{
 const h=scene();assert.equal(h.run(`armoredCarCircleHit(p,537.6,5000)&&armoredCarCircleHit(p,500,5023)&&!armoredCarCircleHit(p,538,5000)&&!armoredCarCircleHit(p,500,5023.3)`),true);
});
