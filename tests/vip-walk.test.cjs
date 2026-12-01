const {test}=require('node:test'),assert=require('node:assert/strict'),path=require('node:path');
const {createGameEngine}=require('./helpers/game-engine.cjs');
const root=path.join(__dirname,'..');
test('VIP gait is continuous and follows actual travel, stopping when blocked or standing',()=>{
 const h=createGameEngine(root);assert.equal(h.run(`(()=>{const actor={x:100,y:100},steps=[];let now=1000;characterGait(actor,100,100,true,now,false);for(let i=0;i<80;i++){actor.x+=2;now+=30;steps.push(characterGait(actor,actor.x,actor.y,true,now,false));}return new Set(steps).size>70&&steps.some(s=>s<-.9)&&steps.some(s=>s>.9)&&characterGait(actor,actor.x,actor.y,true,now+150,false)===0&&characterGait(actor,actor.x,actor.y,false,now+200,false)===0;})()`),true);
});
test('VIP fixed core occludes continuously sliding opposite arms and legs, with no frame switching or canvas allocation',()=>{
 const h=createGameEngine(root);const poses=JSON.parse(h.run(`(()=>{const im={naturalWidth:960,naturalHeight:192};let calls=[],created=0;const create=document.createElement;document.createElement=(...args)=>{created++;return create(...args)};let tx=0,ty=0,angle=0,stack=[];g={save(){stack.push([tx,ty,angle])},restore(){[tx,ty,angle]=stack.pop()},translate(x,y){tx+=x;ty+=y},rotate(a){angle+=a},drawImage(...a){const q=a.slice(1);q[4]+=tx;q[5]+=ty;q.push(angle);calls.push(q)}};const poses=[];for(const step of [-1,-.5,0,.5,1]){calls=[];drawEscapeVipParts(im,step);poses.push(calls)};if(created)throw Error('canvas allocated');return JSON.stringify(poses)})()`));
 for(const pose of poses){assert.equal(pose.length,5);assert.deepEqual(pose.map(a=>a[0]),[576,768,192,384,0]);assert.deepEqual(pose[4],poses[0][4]);assert.equal(pose[2][8],-.42);assert.equal(pose[3][8],.42);assert.ok(pose[2][5]<-10&&pose[3][5]>0);assert.ok(pose[0][4]+pose[0][6]>12);}
 for(let i=1;i<poses.length;i++){assert.ok(poses[i][0][4]<poses[i-1][0][4]);assert.ok(poses[i][1][4]>poses[i-1][1][4]);assert.ok(poses[i][2][4]>poses[i-1][2][4]);assert.ok(poses[i][3][4]<poses[i-1][3][4]);}
});
