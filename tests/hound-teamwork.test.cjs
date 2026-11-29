const {test}=require('node:test');
const assert=require('node:assert/strict');
const path=require('node:path');
const {createGameEngine}=require('./helpers/game-engine.cjs');
test('hound bite completion adds one teamwork point and other supporting stuns keep their attribution',()=>{
 const h=createGameEngine(path.join(__dirname,'..'));
 h.run("stageMode='base';scoreStats=newScoreStats();humans=[];parts=[];sfx=()=>{};hound={target:{alive:true,x:0,y:0}};finishHoundBite();");
 assert.equal(h.run('scoreStats.houndStuns'),1);
 assert.equal(h.run('scoreStats.allyStuns'),1);
 assert.equal(h.run('teamworkSuccesses(scoreStats)'),1);
 h.run("recordSupportResult('stun','partner')");
 assert.equal(h.run('scoreStats.allyStuns'),2);
 assert.equal(h.run('teamworkSuccesses(scoreStats)'),1);
 h.run('delete scoreStats.houndStuns');assert.equal(h.run('teamworkSuccesses(scoreStats)'),0);
});
test('hound teamwork reaches existing stage thresholds and descriptions disclose the new points',()=>{
 const h=createGameEngine(path.join(__dirname,'..'));
 for(const [stage,total] of [['base',24],['indoor',16]]){
  h.c.sampleStage=stage;h.c.total=total;
  assert.equal(h.run("(()=>{const s=Object.assign(newScoreStats(),{stage:sampleStage,houndStuns:total});return resultMetrics(s,{cleared:false})[6]})()"),100);
 }
 assert.match(h.run('TITLE_TEAMWORK_NOTE'),/猟犬による敵兵の気絶1体＝1pt/);
});
