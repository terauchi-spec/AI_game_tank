const {test}=require('node:test'),assert=require('node:assert/strict');
const {touchInputHarness}=require('./helpers/touch-input.cjs');
const key='tankGameControlTypeV1';
function fixture(options={}){
 const h=touchInputHarness(options);Object.assign(h.c,{dPressHandled:false,mdown:true});
 h.run(h.html.slice(h.html.indexOf('const clearInputs=()=>'),h.html.indexOf("const resetBtn=document.getElementById('resetBtn');")));
 h.c.resetBtn={addEventListener(){},focus(){}};h.c.stopGameAudio=()=>{};h.c.finishPartnerOrder=()=>{};h.c.finalizeScore=()=>{throw Error('switching must not end the mission');};h.c.backToTitle=()=>{};h.c.syncMissionFailure=()=>{};
 h.run(h.html.slice(h.html.indexOf("const gameMenu=document.getElementById('gameMenu');"),h.html.indexOf("document.addEventListener('visibilitychange',()=>{if(document.hidden)clearInputs();});")));
 return h;
}

test('large buttons switch while paused, keep tap input and persist selection',()=>{
 const h=fixture();h.c.openGameMenu();h.nodes.controlType2Btn.emit('click');
 assert.equal(h.c.state,'paused');assert.equal(h.storage.get(key),'2');assert.equal(h.run('largeButtonsMode'),true);assert.equal(h.run('continuousTouchMode'),false);
 assert.ok(h.doc.body.classList.contains('large-buttons'));assert.equal(h.nodes.continuousSurface.events.size,0);
 h.c.resumeGameMenu();h.start(h.nodes.stick,1,95,50);h.start(h.nodes.aBtn,2);assert.equal(h.c.interact,true);h.end(2);assert.equal(h.c.keys.KeyA,false);assert.equal(h.c.keys.ArrowRight,true);h.end(1);
 h.c.openGameMenu();h.nodes.controlType1Btn.emit('click');assert.equal(h.storage.get(key),'1');assert.ok(!h.doc.body.classList.contains('large-buttons'));
});
test('saved type2 restores big buttons and old slide URL cannot enable sliding',()=>{
 for(const saved of [null,'1','2']){const h=fixture({savedControlType:saved,continuousTouch:true});assert.equal(h.run('largeButtonsMode'),saved==='2');assert.equal(h.run('continuousTouchMode'),false);assert.equal(h.nodes.continuousSurface.events.size,0);}
});
test('denied storage still allows switching only while paused',()=>{
 const h=fixture({storageThrows:true});h.nodes.controlType2Btn.emit('click');assert.equal(h.run('largeButtonsMode'),false);h.c.openGameMenu();h.nodes.controlType2Btn.emit('click');assert.equal(h.run('largeButtonsMode'),true);assert.equal(h.c.state,'paused');
});
