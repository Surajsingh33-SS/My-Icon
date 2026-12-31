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


test("sequential actions are scheduled after the previous action",()=>{
  const {appendSequenceAction}=require("../animation-engine.js");
  const first=appendSequenceAction([],"draw",0,1,{easing:"linear"});
  const second=appendSequenceAction(first,"spin",0,2,{easing:"linear"});
  const third=appendSequenceAction(second,"recoil",0,1,{easing:"linear",amount:10});
  assert.deepEqual(third.map(a=>a.startTime),[0,1,3]);
});
test("sequence evaluator holds completed drawing and spin while recoil returns to rest",()=>{
  const {evaluateActionSequence}=require("../animation-engine.js");
  const actions=[
    {type:"draw",startTime:0,duration:1,easing:"linear"},
    {type:"spin",startTime:1,duration:2,easing:"linear"},
    {type:"recoil",startTime:3,duration:1,easing:"linear",amount:10}
  ];
  const duringSpin=evaluateActionSequence(actions,2);
  assert.equal(duringSpin.drawProgress,1);assert.equal(duringSpin.rotation,180);assert.equal(duringSpin.translateX,0);
  const duringRecoil=evaluateActionSequence(actions,3.5);
  assert.equal(duringRecoil.rotation,360);assert.ok(Math.abs(duringRecoil.translateX-10)<1e-8);
  const after=evaluateActionSequence(actions,4.5);
  assert.equal(after.rotation,360);assert.ok(Math.abs(after.translateX)<1e-8);assert.equal(after.scale,1);
});
test("pulse action returns to neutral scale at both ends",()=>{
  const {evaluateActionSequence}=require("../animation-engine.js");
  const actions=[{type:"pulse",startTime:2,duration:1,easing:"linear"}];
  assert.equal(evaluateActionSequence(actions,2).scale,1);
  assert.ok(evaluateActionSequence(actions,2.5).scale>1);
  assert.ok(Math.abs(evaluateActionSequence(actions,3).scale-1)<1e-8);
});
test("unsupported sequence actions are rejected",()=>{
  const {appendSequenceAction}=require("../animation-engine.js");
  assert.throws(()=>appendSequenceAction([],"mystery",0,1),/Unsupported sequence action/);
});

test("alarm ring oscillates and returns to neutral rotation",()=>{
  const {evaluateActionSequence}=require("../animation-engine.js");
  const actions=[{type:"alarm-ring",startTime:0,duration:1,easing:"linear",amount:12}];
  const moving=evaluateActionSequence(actions,.0625);
  const end=evaluateActionSequence(actions,1);
  assert.notEqual(moving.rotation,0);assert.equal(end.rotation,0);
});
test("coin flip narrows horizontally then returns to its original scale",()=>{
  const {evaluateActionSequence}=require("../animation-engine.js");
  const actions=[{type:"coin-flip",startTime:0,duration:1,easing:"linear"}];
  const middle=evaluateActionSequence(actions,.5);
  const end=evaluateActionSequence(actions,1);
  assert.equal(middle.scaleX,.08);assert.equal(middle.scaleY,1);assert.equal(end.scaleX,1);
});
