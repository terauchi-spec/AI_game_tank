const {test}=require('node:test'),assert=require('node:assert/strict'),path=require('node:path');
const {createGameEngine}=require('./helpers/game-engine.cjs');
const root=path.join(__dirname,'..');
test('VIP gait is continuous and follows actual travel, stopping when blocked or standing',()=>{
 const h=createGameEngine(root);assert.equal(h.run(`(()=>{const actor={x:100,y:100},steps=[];let now=1000;characterGait(actor,100,100,true,now,false);for(let i=0;i<80;i++){actor.x+=2;now+=30;steps.push(characterGait(actor,actor.x,actor.y,true,now,false));}return new Set(steps).size>70&&steps.some(s=>s<-.9)&&steps.some(s=>s>.9)&&characterGait(actor,actor.x,actor.y,true,now+150,false)===0&&characterGait(actor,actor.x,actor.y,false,now+200,false)===0;})()`),true);
});
test('VIP shoes and trousers alternate forward and behind torso with fixed source regions',()=>{
 const h=createGameEngine(root);const poses=JSON.parse(h.run(`(()=>{const im={naturalWidth:1280,naturalHeight:256};let calls=[];g={drawImage(...a){calls.push(a.slice(1))}};const poses=[];for(const stride of [-1,0,1]){calls=[];drawEscapeVipParts(im,stride);poses.push(calls)}return JSON.stringify(poses)})()`));
 for(const pose of poses){assert.equal(pose.length,7);assert.deepEqual(pose.map(a=>a[0]),[768,256,1024,512,0,0,0]);}
 // At full extension the forward toe passes the nose; opposite heel and slacks
 // reach the exposed rear shoulder edge. No discrete pose/frame selection.
 for(const [i,front,back] of [[0,0,2],[2,2,0]]){const p=poses[i];assert.ok(p[front][4]+p[front][6]>12);assert.ok(p[back][4]<-17);assert.ok(p[back+1][4]<-15);assert.ok(p[back+1][4]>p[back][4]);}
 assert.ok(poses[1][0][4]>poses[2][0][4]);assert.ok(poses[1][2][4]<poses[2][2][4]);
});
