const {test}=require('node:test'),assert=require('node:assert/strict');
const {createGameEngine}=require('./helpers/game-engine.cjs');
test('large jungle trees release 2–3 birds, with bounded flocks, animated wings, expiry and stage isolation',()=>{
 const h=createGameEngine(require('node:path').join(__dirname,'..'));
 assert.equal(h.run(`(()=>{stageMode='escapeTest';const tree={x:100,y:100,w:332,h:332,jungleAsset:'fern_tree'};startleJungleBirds(tree);const n=jungleStartledBirds.length;if(n<2||n>3)return false;startleJungleBirds(tree);if(jungleStartledBirds.length!==n)return false;const b=jungleStartledBirds[0],x=b.x,y=b.y,phase=b.phase;updateJungleBirds(.1);drawJungleBirds(0,0);if(b.x===x||b.y>=y||b.phase===phase)return false;updateJungleBirds(3);if(jungleStartledBirds.length)return false;stageMode='beginner';startleJungleBirds(tree);if(jungleStartledBirds.length)return false;stageMode='escapeTest';startleJungleBirds({...tree,jungleAsset:'palm'});if(jungleStartledBirds.length)return false;for(let i=0;i<20;i++)startleJungleBirds({...tree});if(jungleStartledBirds.length>18)return false;reset(false);return jungleStartledBirds.length===0;})()`),true);
});
test('commander bazooka direct tree impact releases birds while retaining its explosion',()=>{
 const h=createGameEngine(require('node:path').join(__dirname,'..'));
 assert.equal(h.run(`(()=>{stageMode='escapeTest';p={x:5000,y:5000,dig:0};camX=0;cam=0;const tree={x:100,y:100,w:332,h:332,jungleAsset:'fern_tree'};covers=[tree];objects=[];base=null;rebuildSpatialGrid();combatVipTarget=()=>null;scoreStats=null;let blasts=0;commanderRocketBlast=()=>blasts++;const removed=updateCommanderRocket({x:150,y:150,sx:140,sy:150,from:'e'},140,150,false);return removed&&blasts===1&&jungleStartledBirds.length>=2&&jungleStartledBirds.length<=3;})()`),true);
});
