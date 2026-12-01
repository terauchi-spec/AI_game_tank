const {test}=require('node:test'),assert=require('node:assert/strict');
const {createGameEngine}=require('./helpers/game-engine.cjs');
test('large jungle trees release 1–3 birds, with bounded flocks, animated wings, expiry and stage isolation',()=>{
 const h=createGameEngine(require('node:path').join(__dirname,'..'));
 assert.equal(h.run(`(()=>{stageMode='escapeTest';const tree={x:100,y:100,w:332,h:332,jungleAsset:'fern_tree'};startleJungleBirds(tree);const n=jungleStartledBirds.length;if(n<1||n>3)return false;startleJungleBirds(tree);if(jungleStartledBirds.length!==n)return false;const b=jungleStartledBirds[0],x=b.x,y=b.y,phase=b.phase;updateJungleBirds(.1);drawJungleBirds(0,0);if(b.x===x||b.y>=y||b.phase===phase)return false;updateJungleBirds(4);if(jungleStartledBirds.length)return false;stageMode='beginner';startleJungleBirds(tree);if(jungleStartledBirds.length)return false;stageMode='escapeTest';startleJungleBirds({...tree,jungleAsset:'palm'});if(jungleStartledBirds.length)return false;for(let i=0;i<20;i++)startleJungleBirds({...tree});if(jungleStartledBirds.length>18)return false;reset(false);return jungleStartledBirds.length===0;})()`),true);
});
for(const debug of [false,true])test('commander bazooka releases birds in '+(debug?'jungle debug':'rescue intermediate'),()=>{
 const h=createGameEngine(require('node:path').join(__dirname,'..'));
 assert.equal(h.run(`(()=>{stageMode='${debug?'base':'escapeTest'}';areaDebugEnabled=${debug};selectedAreaDebug=${debug?"'密林'":'null'};p={x:5000,y:5000,dig:0};camX=0;cam=0;const tree={x:100,y:100,w:332,h:332,jungleAsset:'fern_tree'};covers=[tree];objects=[];base=null;rebuildSpatialGrid();combatVipTarget=()=>null;scoreStats=null;let blasts=0;commanderRocketBlast=()=>blasts++;const removed=updateCommanderRocket({x:150,y:150,sx:140,sy:150,from:'e'},140,150,false);return removed&&blasts===1&&jungleStartledBirds.length>=1&&jungleStartledBirds.length<=3;})()`),true);
});

for(const debug of [false,true])test('player cannon generates visible birds in '+(debug?'jungle debug':'rescue intermediate'),()=>{
 const h=createGameEngine(require('node:path').join(__dirname,'..'),{touch:true});
 assert.equal(h.run(`(()=>{stageMode='escapeTest';reset(false);state='play';const tree=covers.find(c=>c.jungleAsset==='fern_tree');p.x=tree.x-80;p.y=tree.y+tree.h*.7;cam=tree.y+tree.h*.55;camX=0;humans=[];etanks=[];objects=[];cars=[];allies=[];mission=null;water=[];mud=[];bushes=[];covers=[tree];rebuildSpatialGrid();stageMode='${debug?'base':'escapeTest'}';areaDebugEnabled=${debug};selectedAreaDebug=${debug?"'密林'":'null'};const impactY=p.y;fire(tree.x-20,impactY,0,'p','c',600,600,3);for(let i=0;i<12&&!jungleStartledBirds.length;i++)update(1/60);return !bullets.length&&jungleStartledBirds.length>=1&&jungleStartledBirds.length<=3&&jungleStartledBirds.every(b=>drawPointInView(b.x,b.y,camX,cam,0)&&Math.abs(b.y-impactY)<40);})()`),true);
});
test('bird rendering is opaque immediately, flaps wings and restores the canvas state',()=>{
 const h=createGameEngine(require('node:path').join(__dirname,'..'));
 assert.equal(h.run(`(()=>{stageMode='escapeTest';startleJungleBirds({x:100,y:100,w:332,h:332,jungleAsset:'fern_tree'},150,300);const calls=[];let alpha=.1;g=new Proxy({save(){calls.push('save')},restore(){calls.push('restore')},get globalAlpha(){return alpha},set globalAlpha(v){alpha=v},stroke(){calls.push(alpha)},quadraticCurveTo(...args){calls.push(args)},},{get(o,k){return k in o?o[k]:()=>{}}});drawJungleBirds(0,0);const first=calls.filter(Array.isArray).map(a=>a.join(',')).join('|');if(!calls.includes(1)||calls.filter(c=>c==='save').length!==calls.filter(c=>c==='restore').length)return false;calls.length=0;updateJungleBirds(.1);drawJungleBirds(0,0);return first!==calls.filter(Array.isArray).map(a=>a.join(',')).join('|');})()`),true);
});

test('other debug terrains do not release jungle birds',()=>{
 const h=createGameEngine(require('node:path').join(__dirname,'..'));
 assert.equal(h.run(`(()=>{stageMode='base';areaDebugEnabled=true;const tree={x:100,y:100,w:332,h:332,jungleAsset:'fern_tree'};for(const name of ['森林','砂漠','草原']){selectedAreaDebug=name;startleJungleBirds(tree);}selectedAreaDebug='密林';areaDebugEnabled=false;startleJungleBirds(tree);return jungleStartledBirds.length===0;})()`),true);
});
test('only giant fern trees release birds once per sortie, including their surviving fragments',()=>{
 const h=createGameEngine(require('node:path').join(__dirname,'..'));
 assert.equal(h.run(`(()=>{stageMode='escapeTest';const tree={x:100,y:100,w:332,h:332,jungleAsset:'fern_tree'};for(const asset of ['palm','broadleaf_tree'])startleJungleBirds({...tree,jungleAsset:asset});if(jungleStartledBirds.length)return false;startleJungleBirds(tree);if(!jungleStartledBirds.length)return false;updateJungleBirds(4);startleJungleBirds(tree);startleJungleBirds({...tree,fr:1,x:120,y:120,w:14,h:14,ox0:100,oy0:100,ow0:332,oh0:332});if(jungleStartledBirds.length)return false;reset(false);stageMode='escapeTest';startleJungleBirds(tree);return jungleStartledBirds.length>=1&&jungleStartledBirds.length<=3;})()`),true);
});
test('flock count includes 1, 2 and 3 birds and flight speeds are 1.5 times the previous range',()=>{
 const h=createGameEngine(require('node:path').join(__dirname,'..'));
 assert.equal(h.run(`(()=>{stageMode='escapeTest';const random=Math.random;try{for(const [value,count] of [[0,1],[.5,2],[.999,3]]){Math.random=()=>value;startleJungleBirds({x:count*400,y:100,w:332,h:332,jungleAsset:'fern_tree'});if(jungleStartledBirds.length!==count||!jungleStartledBirds.every(b=>Math.abs(Math.hypot(b.vx,b.vy)-(95+value*20)*1.5)<1e-8))return false;updateJungleBirds(4);}return true;}finally{Math.random=random;}})()`),true);
});
