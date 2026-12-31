(function(root,factory){const api=factory();if(typeof module==="object"&&module.exports)module.exports=api;if(root)root.LiveIconAnimation=api;})(typeof globalThis!=="undefined"?globalThis:null,function(){
"use strict";const TAU=Math.PI*2,clamp=(v,min,max)=>Math.max(min,Math.min(max,Number(v)||0));
function ease(p,name){const t=clamp(p,0,1);if(name==="ease-in")return t*t;if(name==="ease-out")return 1-(1-t)*(1-t);if(name==="ease-in-out")return t<.5?2*t*t:1-Math.pow(-2*t+2,2)/2;return t;}
function cycleTurns(elapsed,duration,multiplier,easing){const d=Math.max(.01,Number(duration)||1),safe=Math.max(0,elapsed),completed=Math.floor(safe/d),progress=(safe-completed*d)/d;return completed*multiplier+ease(progress,easing)*multiplier;}
function signedArcSpan(start,end,sweep){let span=Number(end)-Number(start);if(Number(sweep)===-1){while(span>0)span-=TAU;while(span<=-TAU)span+=TAU;}else{while(span<0)span+=TAU;while(span>=TAU)span-=TAU;}return span;}
function evaluateCurveEndpoints(path,speed,time){
  if(!path||path.kind!=="circular-endpoints"||!speed)return null;
  const elapsed=Math.max(0,Number(time)-Number(path.startTime||0)),duration=Math.max(.01,Number(speed.duration)||1),direction=Number(path.direction)<0?-1:1;
  const leading=clamp(speed.leadingMultiplier,.05,6),trailing=clamp(speed.trailingMultiplier,.05,6);
  const leadingTurns=cycleTurns(elapsed,duration,leading,speed.leadingEasing),trailingTurns=cycleTurns(elapsed,duration,trailing,speed.trailingEasing);
  const startAngle=Number(path.startAngle)+direction*TAU*leadingTurns;
  const initialSpan=signedArcSpan(path.startAngle,path.endAngle,path.sweep);
  const span=initialSpan+direction*TAU*(trailingTurns-leadingTurns);
  return{kind:"curve",cx:Number(path.cx),cy:Number(path.cy),radius:Number(path.radius),startAngle,endAngle:startAngle+span,sweep:span<0?-1:1,arcSpan:span};
}
function evaluateDrawingProgress(path,speed,time){if(!path||path.kind!=="stroke-reveal"||!speed)return null;const start=Number(path.startTime)||0,duration=Math.max(.01,Number(speed.duration)||1),progress=(Number(time)-start)/duration;return ease(progress,speed.easing);}
return Object.freeze({version:1,ease,evaluateCurveEndpoints,evaluateDrawingProgress});});