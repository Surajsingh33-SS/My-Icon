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
function appendSequenceAction(actions,type,startTime,duration,options={}){
  const allowed=new Set(["draw","spin","recoil","pulse","alarm-ring","coin-flip"]);if(!allowed.has(type))throw new TypeError("Unsupported sequence action: "+type);
  const list=Array.isArray(actions)?actions.slice():[],lastEnd=list.reduce((end,item)=>Math.max(end,Number(item.startTime||0)+Math.max(.01,Number(item.duration)||1)),0);
  const start=Math.max(Number(startTime)||0,lastEnd),d=Math.max(.05,Math.min(60,Number(duration)||1));
  list.push({type,startTime:start,duration:d,easing:options.easing||"ease-in-out",amount:clamp(options.amount??12,0,100)});return list;
}
function evaluateActionSequence(actions,time){
  const state={rotation:0,translateX:0,translateY:0,scale:1,scaleX:1,scaleY:1,drawProgress:null};if(!Array.isArray(actions))return state;
  for(const action of actions){if(!action||typeof action!=="object")continue;const start=Number(action.startTime)||0,duration=Math.max(.01,Number(action.duration)||1),raw=(Number(time)-start)/duration;
    if(raw<0){if(action.type==="draw"&&state.drawProgress===null)state.drawProgress=0;continue;}const p=ease(clamp(raw,0,1),action.easing),amount=clamp(action.amount??12,0,100);
    if(action.type==="draw")state.drawProgress=p;
    else if(action.type==="spin")state.rotation+=360*p;
    else if(action.type==="recoil"){const kick=Math.sin(Math.PI*p)*amount;state.translateX+=kick;state.translateY-=kick*.25;}
    else if(action.type==="pulse")state.scale*=1+.12*Math.sin(Math.PI*p);
    else if(action.type==="alarm-ring")state.rotation+=amount*.45*Math.sin(p*Math.PI*8)*(1-p);
    else if(action.type==="coin-flip")state.scaleX*=Math.max(.08,Math.abs(Math.cos(Math.PI*p)));
  }return state;
}
return Object.freeze({version:2,ease,evaluateCurveEndpoints,evaluateDrawingProgress,appendSequenceAction,evaluateActionSequence});});