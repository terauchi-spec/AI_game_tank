const {test}=require('node:test'),assert=require('node:assert/strict'),path=require('node:path');
const {createGameEngine}=require('./helpers/game-engine.cjs');
function start(){const h=createGameEngine(path.join(__dirname,'..'));h.run("stageMode='beginner';reset(false);state='play';weather='clear';debugInvincible=false;water=[];mud=[];p.tank=null;p.dig=0;p.hp=3;burningAt=()=>true");return h;}
test('one continuous second ignites player; leaving earlier clears exposure',()=>{
 const h=start();h.run('updatePlayerBurn(.6);burningAt=()=>false;updatePlayerBurn(.1);burningAt=()=>true;updatePlayerBurn(.9)');assert.equal(h.run('p.playerBurnT'),0);h.run('updatePlayerBurn(.1)');assert.equal(h.run('p.playerBurnT'),5);assert.equal(h.run('p.hp'),3);
});
test('burn persists off terrain and consumes exactly one heart every five seconds until extinguished',()=>{
 const h=start();h.run('updatePlayerBurn(1);burningAt=()=>false;updatePlayerBurn(4.9)');assert.equal(h.run('p.hp'),3);h.run('updatePlayerBurn(.1)');assert.equal(h.run('p.hp'),2);h.run('p.damageGraceT=0;updatePlayerBurn(5)');assert.equal(h.run('p.hp'),1);h.run('p.damageGraceT=0;updatePlayerBurn(5)');assert.equal(h.run('p.hp'),0);assert.equal(h.run('p.playerBurnT'),0);
});
test('rain, squall, water and marsh mud extinguish before pending damage',()=>{
 for(const environment of ["weather='rain'","weather='squall'","water=[{x:p.x-20,y:p.y-20,w:40,h:40}]","mud=[{x:p.x-20,y:p.y-20,w:40,h:40}]"]){const h=start();h.run('updatePlayerBurn(1);'+environment+';updatePlayerBurn(5)');assert.equal(h.run('p.hp'),3,environment);assert.equal(h.run('p.playerBurnT'),0);assert.equal(h.run('p.fireExposure'),0);}
});
test('vehicle and digging prevent ignition; pause and invincibility keep their protections',()=>{
 const h=start();h.run("p.tank={};updatePlayerBurn(2);p.tank=null;p.dig=1;updatePlayerBurn(2)");assert.equal(h.run('p.playerBurnT'),0);h.run("p.dig=0;updatePlayerBurn(1);state='paused';updatePlayerBurn(5)");assert.equal(h.run('p.playerBurnT'),5);h.run("state='play';debugInvincible=true;updatePlayerBurn(5)");assert.equal(h.run('p.hp'),3);
});
test('burn sprites enlarge 1.5 times while direct flame sprites retain original size',()=>{
 const h=start();h.run('let sizes=[];drawStaticRaster=(im,x,y,w,h)=>sizes.push([w,h]);flameBlob(100,100,10,0);flameBlob(100,100,10,0,.68,0,false)');assert.equal(h.run('sizes[0][0]/sizes[1][0]'),1.5);assert.equal(h.run('sizes[0][1]/sizes[1][1]'),1.5);
});
