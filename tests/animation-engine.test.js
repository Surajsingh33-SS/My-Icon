"use strict";
const test=require("node:test");
const assert=require("node:assert/strict");
const {normalizeRecipe,appendStep,compileRecipe}=require("../animation-engine.js");

test("recipes append ordered steps without absolute timestamps",()=>{
  const steps=appendStep(appendStep(appendStep([],"draw",1,{easing:"linear"}),"spin",2),"recoil",.5,{amount:10});
  assert.deepEqual(steps.map(step=>step.type),["draw","spin","recoil"]);
  assert.equal(steps.some(step=>"startTime" in step),false);
});

test("compiler derives consecutive offsets from durations",()=>{
  const compiled=compileRecipe({steps:[
    {type:"draw",duration:1},
    {type:"spin",duration:2},
    {type:"recoil",duration:.5}
  ]});
  assert.deepEqual(compiled.steps.map(step=>[step.startMs,step.endMs]),[[0,1000],[1000,3000],[3000,3500]]);
  assert.equal(compiled.totalMs,3500);
});

test("repeat values are normalized and bounded",()=>{
  assert.equal(normalizeRecipe({repeat:"infinite"}).repeat,"infinite");
  assert.equal(normalizeRecipe({repeat:"99"}).repeat,"20");
  assert.equal(normalizeRecipe({repeat:"0"}).repeat,"1");
});

test("step easing is retained through recipe compilation",()=>{
  const compiled=compileRecipe({steps:[
    {type:"spin",duration:1,easing:"ease-in"},
    {type:"pulse",duration:2,easing:"ease-out"}
  ]});
  assert.deepEqual(compiled.steps.map(step=>step.easing),["ease-in","ease-out"]);
});

test("unknown effects are ignored when loading a recipe",()=>{
  const recipe=normalizeRecipe({steps:[{type:"spin",duration:1},{type:"unknown",duration:3}]});
  assert.deepEqual(recipe.steps.map(step=>step.type),["spin"]);
});

test("unknown effects cannot be appended",()=>{
  assert.throws(()=>appendStep([],"unknown",1),/Unsupported motion effect/);
});

test("duration and amount are clamped",()=>{
  const recipe=normalizeRecipe({steps:[
    {type:"pulse",duration:0,amount:500},
    {type:"spin",duration:100}
  ]});
  assert.equal(recipe.steps[0].duration,.05);
  assert.equal(recipe.steps[0].amount,100);
  assert.equal(recipe.steps[1].duration,60);
});

test("compiler accepts an array of steps",()=>{
  const compiled=compileRecipe([{type:"pulse",duration:1},{type:"coin-flip",duration:1}]);
  assert.equal(compiled.totalMs,2000);
  assert.equal(compiled.steps[1].startMs,1000);
});

test("disabled steps are retained in the recipe but skipped during playback compilation",()=>{
  const recipe=normalizeRecipe({steps:[
    {type:"spin",duration:1},
    {type:"pulse",duration:2,enabled:false},
    {type:"recoil",duration:.5}
  ]});
  assert.equal(recipe.steps.length,3);
  const compiled=compileRecipe(recipe);
  assert.deepEqual(compiled.steps.map(step=>step.type),["spin","recoil"]);
  assert.deepEqual(compiled.steps.map(step=>[step.startMs,step.endMs]),[[0,1000],[1000,1500]]);
});

test("reordering preserves step settings and enabled state",()=>{
  const source=[
    {type:"spin",duration:1,easing:"linear"},
    {type:"pulse",duration:2,enabled:false},
    {type:"recoil",duration:.5,amount:22}
  ];
  const moved=require("../animation-engine.js").moveStep(source,2,0);
  assert.deepEqual(moved.map(step=>step.type),["recoil","spin","pulse"]);
  assert.equal(moved[0].amount,22);
  assert.equal(moved[2].enabled,false);
  assert.deepEqual(source.map(step=>step.type),["spin","pulse","recoil"]);
});

test("duplicating a step inserts an independent copy after the source",()=>{
  const source=[{type:"alarm-ring",duration:1,easing:"ease-out",amount:30}];
  const duplicated=require("../animation-engine.js").duplicateStep(source,0);
  assert.equal(duplicated.length,2);
  assert.deepEqual(duplicated[0],duplicated[1]);
  duplicated[1].duration=2;
  assert.equal(duplicated[0].duration,1);
});

test("invalid step reorder and duplicate indices are safe no-ops",()=>{
  const source=[{type:"spin",duration:1}];
  assert.deepEqual(require("../animation-engine.js").moveStep(source,-1,0),normalizeRecipe({steps:source}).steps);
  assert.deepEqual(require("../animation-engine.js").duplicateStep(source,8),normalizeRecipe({steps:source}).steps);
});

test("one-step preview ignores the saved repeat count and runs once",()=>{
  const api=require("../animation-engine.js");
  let animationCalls=0,repeatCount=null;
  const element={
    style:{strokeDasharray:"",strokeDashoffset:""},
    getAttribute(){return "";},
    animate(frames,timing){animationCalls++;repeatCount=timing.iterations;return{play(){},pause(){},cancel(){}};}
  };
  api.previewStep(element,{repeat:"infinite",steps:[
    {type:"pulse",duration:.5},
    {type:"spin",duration:1,enabled:false}
  ]},1);
  assert.equal(animationCalls,1);
  assert.equal(repeatCount,1);
});

test("resuming after a one-step preview restores the full recipe",()=>{
  const api=require("../animation-engine.js");
  let animationCalls=0,lastDuration=0;
  const element={
    style:{strokeDasharray:"",strokeDashoffset:""},
    getAttribute(){return "";},
    animate(frames,timing){animationCalls++;lastDuration=timing.duration;return{play(){},pause(){},cancel(){}};}
  };
  const recipe={repeat:"infinite",steps:[
    {type:"pulse",duration:.4},
    {type:"spin",duration:1.1}
  ]};
  api.previewStep(element,recipe,0);
  assert.equal(lastDuration,400);
  api.resume(element,recipe);
  assert.equal(animationCalls,2);
  assert.equal(lastDuration,1500);
});
