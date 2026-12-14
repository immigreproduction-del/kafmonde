const test = require("node:test");
const assert = require("node:assert/strict");
const { restore, target, place } = require("./placement");
const display = (id,x,y,width,height) => ({id,workArea:{x,y,width,height},bounds:{x,y,width,height}});
const laptop = display(1,0,0,1366,728);
const left = display(2,-1920,-180,1920,1040);
const top = display(3,0,-1080,1920,1080);
const displays = [laptop,top,left];
const saved = {x:-1750,y:-30,width:1280,height:720};
test("Conserve les coordonnées négatives d’un écran encore branché",()=>{
  assert.deepEqual(restore(saved,displays,laptop),saved);
});
test("Recentre après débranchement ou état invalide",()=>{
  for (const b of [saved,null,{x:null,y:8,width:1248,height:702}, {...saved,width:Infinity}]) {
    assert.deepEqual(restore(b,[laptop],laptop),{x:43,y:4,width:1280,height:720});
  }
});
test("Rentre entièrement dans la zone utile après réduction de résolution",()=>{
  const b=restore({x:125,y:230,width:1920,height:1080},[laptop],laptop);
  assert.equal(b.height,728);
  assert.equal(b.y,0);
  assert.equal(b.x+b.width,1366);
});
test("Respecte la barre des tâches et le minimum de la fenêtre",()=>{
  assert.deepEqual(place({x:-2,y:0,width:420,height:280},{x:0,y:32,width:1080,height:680}),{x:0,y:32,width:960,height:540});
});
test("Change de moniteur dans un ordre stable, y compris en hauteur",()=>{
  assert.equal(target([laptop],1),null);
  assert.equal(target(displays,999),null);
  assert.equal(target(displays,1),left);
  assert.equal(target(displays,2),top);
  assert.equal(target(displays,3),laptop);
});
