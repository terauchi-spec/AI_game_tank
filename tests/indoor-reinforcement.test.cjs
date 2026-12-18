const {test}=require('node:test'),assert=require('node:assert/strict'),path=require('node:path');
const {createGameEngine}=require('./helpers/game-engine.cjs'),root=path.join(__dirname,'..');
function setup(kind,floor=0){
 const h=createGameEngine(root,{seed:17,width:390,height:844,touch:true});
 h.run(`stageMode='indoor';indoorBeginner=${kind==='beginner'};defenseTest=${kind==='defense'};rescueAdvancedTest=${kind==='rescue'};reset(false);`);
 h.c.testFloor=floor;
 h.run(`if(defenseTest)beginDefenseInvasion();indoorWorld.currentFloor=testFloor;
 const floor=indoorWorld.floors[testFloor],fp=floor.footprint;
 const spot=parachuteLandingSpot({x:fp.x+fp.w/2,landY:fp.y+fp.h/2,indoorFloor:testFloor+1});
 if(!spot)throw Error('No test floor landing');Object.assign(p,spot);allies=[];skill='buddy';`);
 return h;
}
for(const [kind,floor] of [['beginner',0],['infiltration',1],['rescue',1],['defense',0]]){
 test(kind+' floor '+(floor+1)+': reinforcement skill descends and lands on clear ground on the current floor',()=>{
  const h=setup(kind,floor);h.run('useSkill(p.x,p.y);const a=allies[0]');
  assert.equal(h.run('allies.length'),1);assert.equal(h.run('a.chute'),3);assert.equal(h.run('a.indoorFloor'),floor+1);
  assert.equal(h.run('a.startY'),h.run('a.landY-320'));assert.equal(h.run('p.scd'),6);
  assert.equal(h.run('hitsM(a.x,a.landY,12)'),false);
  h.run('updateAlly(1.5)');assert.equal(h.run('a.chute'),1.5);assert.ok(h.run('a.y>a.startY&&a.y<a.landY'));
  h.run("const layers=[];drawInfiltrationLighting=()=>layers.push('lighting');drawAllyParachute=()=>layers.push('parachute');draw()");
  assert.equal(h.run("layers.join(',')"),'lighting,parachute');
  h.run('updateAlly(1.5)');assert.equal(h.run('a.chute'),0);assert.equal(h.run('a.y'),h.run('a.landY'));
  assert.equal(h.run('hitsM(a.x,a.y,12)'),false);
  assert.equal(h.run('const b=indoorParachuteLandingBounds(a);a.x>=b.left+12&&a.x<=b.right-12&&a.y>=b.top+12&&a.y<=b.bottom-12'),true);
 });
}
test('indoor landing retries stay on the assigned floor and never land in walls',()=>{
 const h=setup('infiltration',1);
 h.run('useSkill(p.x,p.y);const a=allies[0];const wall={x:a.x-24,y:a.landY-24,w:48,h:48,kd:1};covers.push(wall);rebuildSpatialGrid();updateAlly(3)');
 assert.equal(h.run('a.chute'),0);assert.equal(h.run('hitsM(a.x,a.y,12)'),false);
 assert.equal(h.run('a.y>=floor.footprint.y+12&&a.y<=floor.footprint.y+floor.footprint.h-12'),true);
 assert.equal(h.run('parachuteLandingSpot(a,()=>false)'),null);
});
test('indoor reinforcement cap, cooldown on rejected requests and floor-specific airborne rendering are preserved',()=>{
 const h=setup('infiltration',1);
 h.run('for(let i=0;i<5;i++)summonAlly();p.scd=1;summonAlly();');
 assert.equal(h.run('allies.length'),5);assert.equal(h.run('p.scd'),1);
 h.run("let draws=0;drawAllyParachute=()=>draws++;drawBoundsInView=()=>true;allies[0].indoorFloor=1;drawIndoorAllyParachutes(0,0)");
 assert.equal(h.run('draws'),4);
});

test('defense planning soldiers do not consume the reinforcement skill roster',()=>{
 const h=setup('defense');h.run('for(let i=0;i<12;i++)allies.push({x:p.x,y:p.y,alive:true,chute:0,defensePlaced:true,slot:i});summonAlly()');
 assert.equal(h.run('allies.length'),13);assert.equal(h.run('allies.at(-1).chute'),3);assert.equal(h.run('allies.at(-1).slot'),0);
 assert.equal(h.run('allies.at(-1).defenseHp'),h.run('allies.at(-1).frontCommander?3:1'));
 h.run('for(let i=0;i<5;i++)summonAlly()');assert.equal(h.run('allies.filter(a=>!a.defensePlaced).length'),5);
});


test('only normal green skill reinforcements in defense have one HP; placed units and commanders keep three',()=>{
 const h=setup('defense');h.run(`
  assignFrontlineAllyRole=a=>{a.frontCommander=false;return a;};
  summonAlly();const green=allies.at(-1);
  assignFrontlineAllyRole=a=>{a.frontCommander=true;return a;};
  summonAlly();const commander=allies.at(-1);
  const otherDrop=spawnParachuteAlly(p.x,p.y-320,p.y,4,false);
  let placed=null;
 `);
 h.run(`defenseState.phase='prepare';for(let y=fp.y+80;y<fp.y+fp.h-80&&!placed;y+=80)for(let x=fp.x+80;x<fp.x+fp.w-80&&!placed;x+=80)if(defensePlace('ally',x,y))placed=allies.at(-1);`);
 assert.equal(h.run('green.defenseHp'),1);assert.equal(h.run('commander.defenseHp'),3);
 assert.equal(h.run('otherDrop.defenseHp'),3);assert.equal(h.run('placed.defenseHp'),3);
 assert.equal(h.run('defenseAllySurvives(green)'),false);assert.equal(h.run('green.defenseHp'),0);
 assert.equal(h.run('defenseAllySurvives(placed)'),true);assert.equal(h.run('defenseAllySurvives(placed)'),true);assert.equal(h.run('defenseAllySurvives(placed)'),false);
});
test('normal reinforcements outside defense retain their existing health handling',()=>{
 const h=setup('infiltration');h.run('assignFrontlineAllyRole=a=>{a.frontCommander=false;return a;};summonAlly()');
 assert.equal(h.run('allies[0].defenseHp'),undefined);
});
