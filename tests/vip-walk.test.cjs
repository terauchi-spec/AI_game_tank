const {test}=require('node:test'),assert=require('node:assert/strict'),path=require('node:path');
const {createGameEngine}=require('./helpers/game-engine.cjs');
const root=path.join(__dirname,'..');
test('VIP shoes face forward, alternate their lead foot, and have a neutral standing pose',()=>{
 const h=createGameEngine(root);
 const result=h.run(`(()=>{const im={naturalWidth:192,naturalHeight:174},poses=[];let a=1,tx=0,ty=0,stack=[],feet=[];g={save(){stack.push([a,tx,ty])},restore(){[a,tx,ty]=stack.pop()},translate(x,y){tx+=a*x;ty+=y},scale(x){a*=x},transform(){},drawImage(...args){if(args.length===9&&Math.abs(args[3]-192*.26)<1e-8&&Math.abs(args[4]-174*.26)<1e-8){const x1=tx+a*args[5],x2=tx+a*(args[5]+args[7]);feet.push({lo:Math.min(x1,x2),tip:Math.max(x1,x2),flipped:a<0,y:ty});}}};for(const stride of [-1,0,1]){feet=[];composeEscapeVipCutout(im,32,29,stride);poses.push(feet);}return JSON.stringify(poses);})()`);
 const poses=JSON.parse(result);for(const feet of poses){assert.equal(feet.length,2);assert.ok(feet.every(f=>f.flipped&&f.lo>0));assert.ok(feet[0].y<0&&feet[1].y>0);}
 assert.ok(poses[0][0].tip>poses[0][1].tip);assert.ok(poses[2][0].tip<poses[2][1].tip);assert.equal(poses[1][0].tip,poses[1][1].tip);
});
test('VIP body extraction is reused and walking pose cache stays at nine frames',()=>{
 const h=createGameEngine(root);
 assert.equal(h.run(`(()=>{const im={naturalWidth:192,naturalHeight:174};CHARACTER_ART.escapeVip=im;let created=0;const create=document.createElement;document.createElement=(...args)=>{created++;return create(...args)};for(let i=0;i<100;i++)drawOverheadCutout(im,32,29,Math.sin(i));return created===10&&CHARACTER_POSES.get(im).size===9&&!!CHARACTER_LAYERS.get(im).vipCore;})()`),true);
});
test('VIP foot motion follows actual travel and stops when blocked or standing',()=>{
 const h=createGameEngine(root);assert.equal(h.run(`(()=>{const actor={x:100,y:100};characterGait(actor,100,100,true,1000,false);actor.x+=4;const step=characterGait(actor,actor.x,actor.y,true,1100,false);if(step===0)return false;const still=characterGait(actor,actor.x,actor.y,true,1250,false);const stopped=characterGait(actor,actor.x,actor.y,false,1300,false);return still===0&&stopped===0;})()`),true);
});
