const {test}=require('node:test'),assert=require('node:assert/strict'),path=require('node:path');
const {createGameEngine}=require('./helpers/game-engine.cjs');
const root=path.join(__dirname,'..');
test('VIP atlas advances through four frames with travel and stops when blocked or standing',()=>{
 const h=createGameEngine(root);assert.equal(h.run(`(()=>{const actor={x:100,y:100},frames=new Set();let now=1000;escapeVipWalkFrame(actor,100,100,true,now);for(let i=0;i<80;i++){actor.x+=2;now+=30;frames.add(escapeVipWalkFrame(actor,actor.x,actor.y,true,now));}return frames.size===4&&escapeVipWalkFrame(actor,actor.x,actor.y,true,now+150)===1&&escapeVipWalkFrame(actor,actor.x,actor.y,false,now+200)===1;})()`),true);
});
test('VIP rendering samples aligned atlas cells without allocating canvases or changing gameplay geometry',()=>{
 const h=createGameEngine(root);assert.equal(h.run(`(()=>{CHARACTER_ART.escapeVip={complete:true,naturalWidth:768,naturalHeight:192};let created=0,calls=[],angles=[];const create=document.createElement;document.createElement=(...args)=>{created++;return create(...args)};g=new Proxy({drawImage(...a){calls.push(a)},rotate(a){angles.push(a)}},{get(o,k){return o[k]||(()=>{})},set(o,k,v){o[k]=v;return true}});const actor={x:100,y:100,r:8};let now=1000;performance.now=()=>now;for(let i=0;i<80;i++){actor.x+=2;now+=30;drawEscapeVipArtwork(actor.x,actor.y,1.2,true,actor);}return created===0&&calls.length===80&&calls.every(a=>a[1]%192===0&&a[2]===0&&a[3]===192&&a[4]===192&&a[5]===-40*112/192&&a[6]===-20&&a[7]===40&&a[8]===40)&&angles.every(a=>a===1.2)&&actor.r===8;})()`),true);
});
