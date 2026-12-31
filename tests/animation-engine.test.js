"use strict";
const test=require("node:test");const assert=require("node:assert/strict");
const {evaluateCurveEndpoints,ease}=require("../animation-engine.js");
test("curve endpoint tracks use separate rates on the same fixed circle",()=>{const path={kind:"circular-endpoints",cx:120,cy:80,radius:42,startAngle:0,endAngle:Math.PI/2,sweep:1,startTime:0,direction:1},speed={duration:2,leadingMultiplier:1.5,trailingMultiplier:.5,leadingEasing:"linear",trailingEasing:"linear"};const start=evaluateCurveEndpoints(path,speed,0),half=evaluateCurveEndpoints(path,speed,1);assert.equal(start.cx,half.cx);assert.equal(start.cy,half.cy);assert.equal(start.radius,half.radius);assert.ok(half.startAngle-start.startAngle>half.endAngle-start.endAngle);assert.ok(half.startAngle>start.startAngle);assert.ok(half.endAngle>start.endAngle);});
test("curve endpoint tracks do not move before their start timestamp",()=>{const path={kind:"circular-endpoints",cx:10,cy:20,radius:30,startAngle:1,endAngle:2,sweep:1,startTime:1,direction:1},speed={duration:2,leadingMultiplier:1.4,trailingMultiplier:.6,leadingEasing:"linear",trailingEasing:"linear"},frame=evaluateCurveEndpoints(path,speed,.25);assert.equal(frame.startAngle,1);assert.equal(frame.endAngle,2);});
test("ease profiles have stable endpoints and distinct midpoint behaviour",()=>{assert.equal(ease(0,"ease-in-out"),0);assert.equal(ease(1,"ease-in-out"),1);assert.ok(ease(.5,"ease-in")<ease(.5,"linear"));assert.ok(ease(.5,"ease-out")>ease(.5,"linear"));});
test("drawing progress uses a separate start path and speed profile",()=>{
  const {evaluateDrawingProgress}=require("../animation-engine.js");
  const path={kind:"stroke-reveal",startTime:1.5};
  const speed={duration:2,easing:"linear"};
  assert.equal(evaluateDrawingProgress(path,speed,1),0);
  assert.equal(evaluateDrawingProgress(path,speed,2.5),.5);
  assert.equal(evaluateDrawingProgress(path,speed,4),1);
});
test("drawing speed easing changes progress without changing its start time",()=>{
  const {evaluateDrawingProgress}=require("../animation-engine.js");
  const path={kind:"stroke-reveal",startTime:0};
  const linear=evaluateDrawingProgress(path,{duration:2,easing:"linear"},.5);
  const easeIn=evaluateDrawingProgress(path,{duration:2,easing:"ease-in"},.5);
  assert.ok(easeIn<linear);
});

test("elastic arc collapses to zero at endpoint contact instead of becoming a circle",()=>{
  const path={kind:"circular-endpoints",cx:60,cy:70,radius:25,startAngle:0,endAngle:Math.PI/2,sweep:1,startTime:0,direction:1};
  const speed={duration:1,leadingMultiplier:1.5,trailingMultiplier:.5,leadingEasing:"linear",trailingEasing:"linear"};
  const contact=evaluateCurveEndpoints(path,speed,.25);
  assert.ok(Math.abs(contact.arcSpan)<1e-8);
  assert.ok(Math.abs(contact.endAngle-contact.startAngle)<1e-8);
});
test("after endpoint contact the arc grows from the other end in the opposite direction",()=>{
  const path={kind:"circular-endpoints",cx:60,cy:70,radius:25,startAngle:0,endAngle:Math.PI/2,sweep:1,startTime:0,direction:1};
  const speed={duration:1,leadingMultiplier:1.5,trailingMultiplier:.5,leadingEasing:"linear",trailingEasing:"linear"};
  const after=evaluateCurveEndpoints(path,speed,.3);
  assert.ok(after.arcSpan<0);
  assert.equal(after.sweep,-1);
  assert.ok(after.arcSpan>-.5);
  assert.ok(after.endAngle<after.startAngle);
});

test("arc span remains signed after endpoints meet and grows from the opposite end",()=>{const path={kind:"circular-endpoints",cx:60,cy:70,radius:25,startAngle:0,endAngle:Math.PI/2,sweep:1,startTime:0,direction:1};const speed={duration:1,leadingMultiplier:1.5,trailingMultiplier:.5,leadingEasing:"linear",trailingEasing:"linear"};const contact=evaluateCurveEndpoints(path,speed,.25),after=evaluateCurveEndpoints(path,speed,.3),further=evaluateCurveEndpoints(path,speed,.4);assert.ok(Math.abs(contact.arcSpan)<1e-8);assert.ok(after.arcSpan<0);assert.ok(Math.abs(further.arcSpan)>Math.abs(after.arcSpan));});
