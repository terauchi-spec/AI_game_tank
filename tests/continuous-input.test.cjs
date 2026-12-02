const {test}=require('node:test'),assert=require('node:assert/strict');
const {touchInputHarness}=require('./helpers/touch-input.cjs');
test('retired slide surface stays inactive even with legacy URL',()=>{const h=touchInputHarness({continuousTouch:true});assert.equal(h.run('continuousTouchMode'),false);assert.equal(h.nodes.continuousSurface.events.size,0);h.start(h.nodes.aBtn,1);assert.equal(h.c.interact,true);h.end(1);assert.equal(h.c.keys.KeyA,false);});
