const {test}=require('node:test'),assert=require('node:assert/strict'),path=require('node:path');
const {createGameEngine}=require('./helpers/game-engine.cjs');
function start(){const h=createGameEngine(path.join(__dirname,'..'));h.run("stageMode='front';state='play';weather='clear';currentStageId=()=> 'front';p={x:900,y:9000,hp:3,tank:null};scoreStats=newScoreStats();mission={};setupEnemyBomber();parts=[];fx=[];waves=[];humans=[];allies=[];cars=[];etanks=[];objects=[];water=[];bridges=[];hound=null;partner=null;base={x:800,y:8000,w:40,h:40,hp:60};const tree={x:500,y:500,w:30,h:30,kd:6};const grass={x:580,y:500,w:30,h:30};const spin={x:510,y:530,w:30,h:30,spinifex:true};const far={x:589,y:500,w:20,h:20,kd:6};covers=[tree,far];bushes=[grass,spin];rebuildSpatialGrid()");return h;}
for(const side of ['ally','enemy'])test(side+' carpet blast ignites within 88px and preserves vegetation until it burns away',()=>{
 const h=start();h.run(side==='ally'?'airBombBlast(500,500)':'enemyBomberBlast(500,500)');
 for(const name of ['tree','grass','spin']){assert.equal(h.run(name+'.burnT'),5,name);assert.equal(h.run('(covers.includes('+name+')||bushes.includes('+name+'))'),true);}
 assert.equal(h.run('far.burnT'),undefined);
 h.run('for(let i=0;i<105;i++)updateBurningNature(.05)');assert.equal(h.run('covers.includes(tree)||bushes.includes(grass)||bushes.includes(spin)'),false);
});
test('both carpet bomb teams respect rain and squall and do not refresh existing fire timers',()=>{
 for(const weather of ['rain','squall'])for(const side of ['ally','enemy']){const h=start();h.run("weather='"+weather+"';"+(side==='ally'?'airBombBlast(500,500)':'enemyBomberBlast(500,500)'));assert.equal(h.run('tree.burnT'),undefined);assert.equal(h.run('grass.burnT'),undefined);}
 const h=start();h.run('igniteNatureInBlast(500,500,88);tree.burnT=2;igniteNatureInBlast(500,500,88)');assert.equal(h.run('tree.burnT'),2);
});
