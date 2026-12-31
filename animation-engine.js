(function(root,factory){const api=factory();if(typeof module==="object"&&module.exports)module.exports=api;if(root)root.LiveIconAnimation=api;})(typeof globalThis!=="undefined"?globalThis:null,function(){
"use strict";
const ALLOWED=new Set(["draw","spin","recoil","pulse","alarm-ring","coin-flip"]),EASINGS=new Set(["linear","ease-in","ease-out","ease-in-out"]),active=new Map();
const clamp=(v,min,max)=>Math.max(min,Math.min(max,Number(v)||0));
function normalizeRecipe(value){
 const source=Array.isArray(value)?{steps:value}:value&&typeof value==="object"?value:{};
 const steps=(Array.isArray(source.steps)?source.steps:[]).filter(s=>s&&ALLOWED.has(s.type)).map(s=>({type:s.type,duration:clamp(s.duration,.05,60)||1,easing:EASINGS.has(s.easing)?s.easing:"ease-in-out",amount:clamp(s.amount??12,0,100),enabled:s.enabled!==false}));
 const repeat=source.repeat==="infinite"?"infinite":String(Math.max(1,Math.min(20,Math.round(Number(source.repeat)||1))));
 return{version:1,repeat,steps};
}
function appendStep(steps,type,duration,options={}){
 if(!ALLOWED.has(type))throw new TypeError("Unsupported motion effect: "+type);
 const next=normalizeRecipe({steps}).steps;next.push({type,duration:clamp(duration,.05,60)||1,easing:EASINGS.has(options.easing)?options.easing:"ease-in-out",amount:clamp(options.amount??12,0,100),enabled:true});return next;
}
function compileRecipe(value){
 const recipe=normalizeRecipe(value);let cursor=0;
 const steps=recipe.steps.filter(step=>step.enabled).map(step=>{const startMs=cursor,durationMs=Math.max(50,step.duration*1000);cursor+=durationMs;return{...step,startMs,endMs:cursor,durationMs};});
 return{version:1,repeat:recipe.repeat,iterations:recipe.repeat==="infinite"?Infinity:Number(recipe.repeat),steps,totalMs:cursor};
}
function transformValue(base,state){const prefix=base&&base!=="none"?base+" ":"";return prefix+"translate("+state.x+"px,"+state.y+"px) rotate("+state.rotation+"deg) scale("+state.scaleX+","+state.scaleY+")";}
function uniqueFrames(frames){
 frames.sort((a,b)=>a.offset-b.offset);const result=[];
 for(const frame of frames){const previous=result[result.length-1];if(previous&&Math.abs(previous.offset-frame.offset)<1e-8)result[result.length-1]=frame;else result.push(frame);}
 if(result.length===1)result.push({...result[0],offset:1});return result;
}
function buildTransformFrames(compiled,base){
 const state={x:0,y:0,rotation:0,scaleX:1,scaleY:1},frames=[{transform:transformValue(base,state),offset:0}];
 const add=(time,next,easing)=>{const frame={transform:transformValue(base,next),offset:compiled.totalMs?clamp(time/compiled.totalMs,0,1):0};if(easing)frame.easing=easing;frames.push(frame);};
 for(const step of compiled.steps){
  const start=step.startMs,end=step.endMs,d=step.durationMs;add(start,state,step.easing);
  if(step.type==="spin"){state.rotation+=360;add(end,state);}
  else if(step.type==="recoil"){add(start+d*.5,{...state,x:state.x+step.amount,y:state.y-step.amount*.25},step.easing);add(end,state,step.easing);}
  else if(step.type==="pulse"){add(start+d*.5,{...state,scaleX:state.scaleX*1.12,scaleY:state.scaleY*1.12},step.easing);add(end,state,step.easing);}
  else if(step.type==="alarm-ring"){[0,.2,.4,.6,.8,1].forEach((p,i)=>add(start+d*p,{...state,rotation:state.rotation+[0,step.amount*.45,-step.amount*.45,step.amount*.35,-step.amount*.35,0][i]},step.easing));}
  else if(step.type==="coin-flip"){add(start+d*.5,{...state,scaleX:state.scaleX*.08},step.easing);add(end,state,step.easing);}
  else add(end,state,step.easing);
 }
 add(compiled.totalMs,state);return uniqueFrames(frames);
}
function stop(element){
 const record=active.get(element);if(!record)return;
 record.animations.forEach(a=>{try{a.cancel();}catch{}});
 element.style.strokeDasharray=record.restore.strokeDasharray;element.style.strokeDashoffset=record.restore.strokeDashoffset;active.delete(element);
}
function play(element,value){
 if(!element||typeof element.animate!=="function")return null;
 const compiled=compileRecipe(value);stop(element);if(!compiled.steps.length||!compiled.totalMs)return null;
 const animations=[],base=element.getAttribute("transform")||"";
 if(compiled.steps.some(s=>s.type!=="draw")){element.style.transformBox="fill-box";element.style.transformOrigin="center";animations.push(element.animate(buildTransformFrames(compiled,base),{duration:compiled.totalMs,iterations:compiled.iterations,easing:"linear",fill:"both"}));}
 const draw=compiled.steps.find(s=>s.type==="draw"),restore={strokeDasharray:element.style.strokeDasharray,strokeDashoffset:element.style.strokeDashoffset};
 if(draw&&typeof element.getTotalLength==="function"){
  try{const length=element.getTotalLength();if(Number.isFinite(length)&&length>0){element.style.strokeDasharray=String(length);const start=draw.startMs/compiled.totalMs,end=draw.endMs/compiled.totalMs;const frames=uniqueFrames([{strokeDashoffset:length,offset:0},{strokeDashoffset:length,offset:start,easing:draw.easing},{strokeDashoffset:0,offset:end,easing:draw.easing},{strokeDashoffset:0,offset:1}]);animations.push(element.animate(frames,{duration:compiled.totalMs,iterations:compiled.iterations,easing:"linear",fill:"both"}));}}catch{}
 }
 const record={animations,restore,stepPreview:false};active.set(element,record);animations.forEach(a=>a.play());return record;
}
function moveStep(steps,from,to){
 const next=normalizeRecipe({steps}).steps;
 if(!Number.isInteger(from)||!Number.isInteger(to)||from<0||from>=next.length||to<0||to>=next.length)return next;
 const [step]=next.splice(from,1);next.splice(to,0,step);return next;
}
function duplicateStep(steps,index){
 const next=normalizeRecipe({steps}).steps;
 if(!Number.isInteger(index)||index<0||index>=next.length)return next;
 next.splice(index+1,0,{...next[index]});return next;
}
function previewStep(element,value,index){
 const recipe=normalizeRecipe(value),step=recipe.steps[index];
 if(!step)return null;
 const record=play(element,{version:1,repeat:"1",steps:[{...step,enabled:true}]});
 if(record)record.stepPreview=true;
 return record;
}
function pauseAll(){active.forEach(r=>r.animations.forEach(a=>{try{a.pause();}catch{}}));}
function resume(element,value){
 const record=active.get(element);
 if(record&&record.stepPreview)return value?play(element,value):null;
 if(record){record.animations.forEach(a=>{try{a.play();}catch{}});return record;}
 return value?play(element,value):null;
}
function resumeAll(){active.forEach(r=>r.animations.forEach(a=>{try{a.play();}catch{}}));}
function appendSvgAnimations(element,value){
 const c=compileRecipe(value);if(!element||!c.steps.length||!c.totalMs)return;
 const ns="http://www.w3.org/2000/svg",repeat=c.repeat==="infinite"?"indefinite":c.repeat,dur=(c.totalMs/1000)+"s";
 const add=(tag,attrs)=>{const node=document.createElementNS(ns,tag);Object.entries(attrs).forEach(([k,v])=>node.setAttribute(k,String(v)));element.append(node);};
 const box=(()=>{try{return element.getBBox();}catch{return{x:0,y:0,width:0,height:0};}})(),cx=box.x+box.width/2,cy=box.y+box.height/2;
 for(const s of c.steps){
  const start=s.startMs/c.totalMs,end=s.endMs/c.totalMs,mid=(start+end)/2,a=s.amount;
  const spline=s.easing==="ease-in"?"0.42 0 1 1":s.easing==="ease-out"?"0 0 0.58 1":s.easing==="ease-in-out"?"0.42 0 0.58 1":"0 0 1 1";
  const common={attributeName:"transform",begin:"0s",dur,repeatCount:repeat,fill:"freeze",additive:"sum",calcMode:"spline"};
  if(s.type==="spin")add("animateTransform",{...common,type:"rotate",values:"0 "+cx+" "+cy+";0 "+cx+" "+cy+";360 "+cx+" "+cy+";360 "+cx+" "+cy,keyTimes:"0;"+start+";"+end+";1",keySplines:"0 0 1 1;"+spline+";0 0 1 1"});
  else if(s.type==="recoil")add("animateTransform",{...common,type:"translate",values:"0 0;0 0;"+a+" "+(-a*.25)+";0 0;0 0",keyTimes:"0;"+start+";"+mid+";"+end+";1",keySplines:"0 0 1 1;"+spline+";"+spline+";0 0 1 1"});
  else if(s.type==="pulse")add("animateTransform",{...common,type:"scale",values:"1;1;1.12;1;1",keyTimes:"0;"+start+";"+mid+";"+end+";1",keySplines:"0 0 1 1;"+spline+";"+spline+";0 0 1 1"});
  else if(s.type==="alarm-ring"){
   const points=[0,.2,.4,.6,.8,1],angles=[0,a*.45,-a*.45,a*.35,-a*.35,0],keys=[0,start,...points.slice(1,-1).map(p=>start+(end-start)*p),end,1],values=[angles[0],...angles,angles[angles.length-1]].map(v=>v+" "+cx+" "+cy);
   add("animateTransform",{...common,type:"rotate",values:values.join(";"),keyTimes:keys.join(";"),keySplines:["0 0 1 1",spline,spline,spline,spline,spline,"0 0 1 1"].join(";")});
  }else if(s.type==="coin-flip")add("animateTransform",{...common,type:"scale",values:"1 1;1 1;.08 1;1 1;1 1",keyTimes:"0;"+start+";"+mid+";"+end+";1",keySplines:"0 0 1 1;"+spline+";"+spline+";0 0 1 1"});
  else if(s.type==="draw"&&typeof element.getTotalLength==="function"){try{const length=element.getTotalLength();if(Number.isFinite(length)&&length>0){element.setAttribute("stroke-dasharray",String(length));element.setAttribute("stroke-dashoffset",String(length));add("animate",{attributeName:"stroke-dashoffset",begin:"0s",dur,values:length+";"+length+";0;0",keyTimes:"0;"+start+";"+end+";1",keySplines:"0 0 1 1;"+spline+";0 0 1 1",calcMode:"spline",repeatCount:repeat,fill:"freeze"});}}catch{}}
 }
}
return Object.freeze({version:4,normalizeRecipe,appendStep,moveStep,duplicateStep,previewStep,compileRecipe,play,stop,pauseAll,resume,resumeAll,appendSvgAnimations});
});