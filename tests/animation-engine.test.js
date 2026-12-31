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
