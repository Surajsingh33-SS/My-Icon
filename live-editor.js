(() => {
  "use strict";
  const NS="http://www.w3.org/2000/svg", $=id=>document.getElementById(id);
  const canvas=$("icon-canvas"), layer=$("shape-layer");
  const controls={fill:$("fill-color"),stroke:$("stroke-color"),strokeWidth:$("stroke-width"),animation:$("animation"),duration:$("duration"),delay:$("delay"),intensity:$("intensity"),easing:$("easing"),repeat:$("repeat"),direction:$("direction")};
  const inspector={sides:$("polygon-sides"),width:$("shape-width"),height:$("shape-height")};
  const shapes=[]; let tool="line",selected=null,drawing=null,start=null,sequence=0,paintIndex=0,previewing=true,undoStack=[],redoStack=[];
  const allowed=new Set(["g","path","rect","circle","ellipse","line","polyline","polygon"]);
  const make=(tag,attrs={})=>{const el=document.createElementNS(NS,tag);Object.entries(attrs).forEach(([k,v])=>el.setAttribute(k,String(v)));return el;};
  const guides=make("g",{id:"editor-guides","pointer-events":"none"});
  const selectionUI=make("g",{id:"selection-handles","pointer-events":"all"});
  canvas.append(guides,selectionUI);
  let handleDrag=null,bodyDrag=null;
  const handleNames=["nw","n","ne","e","se","s","sw","w"];
  function drawGuides(){
    guides.replaceChildren();
    const safe=$("safe-area-toggle")?.checked!==false;
    const guide=$("guidelines-toggle")?.checked!==false;
    const points=$("grid-point-toggle")?.checked===true;
    if(safe)guides.append(make("rect",{x:40,y:40,width:400,height:400,fill:"none",stroke:"#8b8bff","stroke-width":1,"stroke-dasharray":"5 5",opacity:.65}));
    if(guide){
      guides.append(make("path",{d:"M240 0V480 M0 240H480",stroke:"#9aa6bd","stroke-width":.8,"stroke-dasharray":"4 5",opacity:.65,fill:"none"}));
    }
    if(points){
      const dots=make("g",{fill:"#aab5ca",opacity:.5});
      for(let x=24;x<480;x+=24)for(let y=24;y<480;y+=24)dots.append(make("circle",{cx:x,cy:y,r:1.2}));
      guides.append(dots);
    }
  }
  // Static Editor's artboard is 24 units; Live Editor uses 480.
  // Scaling by 20 preserves the same visual handle proportions.
  const HANDLE_SCALE=23,UNIT_SCALE=20;
  function validLiveGeometry(g){
    const finitePoint=p=>p&&Number.isFinite(p.x)&&Number.isFinite(p.y);
    if(!g||typeof g!=="object")return false;
    if(g.kind==="curve")return ["cx","cy","radius","startAngle","endAngle"].every(k=>Number.isFinite(g[k]))&&g.radius>0;
    if(g.kind==="ellipse-arc")return ["cx","cy","rx","ry","startAngle","endAngle"].every(k=>Number.isFinite(g[k]))&&g.rx>0&&g.ry>0;
    if(g.kind==="bezier")return finitePoint(g.p0)&&finitePoint(g.c1)&&finitePoint(g.c2)&&finitePoint(g.p3);
    if(g.kind==="points")return Array.isArray(g.points)&&g.points.length>1&&g.points.length<=2000&&g.points.every(finitePoint);
    return false;
  }
  function readLiveGeometry(el){
    try{
      const stored=JSON.parse(el.getAttribute("data-live-geometry")||"null");
      if(validLiveGeometry(stored))return stored;
      if(stored)el.removeAttribute("data-live-geometry");
    }catch{}
    if(el.tagName.toLowerCase()!=="path")return null;
    const d=el.getAttribute("d")||"",name=(el.dataset.name||"").toLowerCase();
    const values=d.match(/-?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/gi)?.map(Number)||[];
    const commands=(d.match(/[a-z]/gi)||[]).map(c=>c.toUpperCase());
    let inferred=null;
    if((name.includes("ellipse arc")||name.includes("ellipse-arc"))&&commands.length===2&&commands[0]==="M"&&commands[1]==="A"&&values.length===9){
      const x1=values[0],y1=values[1],x2=values[7],y2=values[8];
      inferred={kind:"ellipse-arc",cx:(x1+x2)/2,cy:(y1+y2)/2,rx:Math.abs(values[2]),ry:Math.abs(values[3]),rotation:values[4]*Math.PI/180,startAngle:x1<=x2?Math.PI:0,endAngle:x1<=x2?0:Math.PI,sweep:values[6]};
    }else if(commands.length===2&&commands[0]==="M"&&commands[1]==="A"&&values.length===9){
      const x1=values[0],y1=values[1],rx=Math.abs(values[2]),ry=Math.abs(values[3]),rotation=values[4],x2=values[7],y2=values[8];
      const cx=(x1+x2)/2,cy=(y1+y2)/2;
      const isNamedEllipseArc=name.includes("ellipse arc")||name.includes("ellipse-arc");
      const isCircularArc=Math.abs(rx-ry)<=Math.max(.01,Math.max(rx,ry)*.002);
      if(isNamedEllipseArc){
        inferred={kind:"ellipse-arc",cx,cy,rx,ry,rotation:rotation*Math.PI/180,startAngle:x1<=x2?Math.PI:0,endAngle:x1<=x2?0:Math.PI,sweep:values[6]};
      }else if(name.startsWith("curve")||isCircularArc){
        inferred={kind:"curve",cx,cy,radius:(rx+ry)/2,startAngle:Math.atan2(y1-cy,x1-cx),endAngle:Math.atan2(y2-cy,x2-cx),sweep:values[6]};
      }else{
        inferred={kind:"ellipse-arc",cx,cy,rx,ry,rotation:rotation*Math.PI/180,startAngle:x1<=x2?Math.PI:0,endAngle:x1<=x2?0:Math.PI,sweep:values[6]};
      }
    }else if(commands.length===2&&commands[0]==="M"&&commands[1]==="C"&&values.length===8){
      inferred={kind:"bezier",p0:{x:values[0],y:values[1]},c1:{x:values[2],y:values[3]},c2:{x:values[4],y:values[5]},p3:{x:values[6],y:values[7]}};
    }else if(name.startsWith("path")&&commands.length>=2&&commands.every(c=>c==="M"||c==="L"||c==="Z")&&values.length>=4&&values.length%2===0){
      const points=[];for(let i=0;i<values.length;i+=2)points.push({x:values[i],y:values[i+1]});
      inferred={kind:"points",points};
    }
    if(validLiveGeometry(inferred)){writeLiveGeometry(el,inferred);return inferred;}
    return null;
  }
  function writeLiveGeometry(el,geometry){el.setAttribute("data-live-geometry",JSON.stringify(geometry));}
  function cloneGeometry(value){return value?JSON.parse(JSON.stringify(value)):null;}
  function fmt(n){return Number(Number(n).toFixed(3));}
  function normalizedArcDelta(start,end,sweep=1){
    let delta=end-start;
    if(sweep===1){while(delta<0)delta+=Math.PI*2;while(delta>=Math.PI*2)delta-=Math.PI*2;}
    else{while(delta>0)delta-=Math.PI*2;while(delta<=-Math.PI*2)delta+=Math.PI*2;}
    return delta;
  }
  function curvePoint(g,angle){return{x:g.cx+g.radius*Math.cos(angle),y:g.cy+g.radius*Math.sin(angle)};}
  function ellipseArcPoint(g,angle){
    const rotation=g.rotation||0,lx=g.rx*Math.cos(angle),ly=g.ry*Math.sin(angle);
    return{x:g.cx+lx*Math.cos(rotation)-ly*Math.sin(rotation),y:g.cy+lx*Math.sin(rotation)+ly*Math.cos(rotation)};
  }
  function updateGeometryPath(el,g){
    if(!g)return;
    writeLiveGeometry(el,g);
    if(g.kind==="curve"){
      const start=curvePoint(g,g.startAngle),end=curvePoint(g,g.endAngle),delta=normalizedArcDelta(g.startAngle,g.endAngle,g.sweep??1);
      el.setAttribute("d","M "+fmt(start.x)+" "+fmt(start.y)+" A "+fmt(g.radius)+" "+fmt(g.radius)+" 0 "+(Math.abs(delta)>Math.PI?1:0)+" "+(g.sweep??1)+" "+fmt(end.x)+" "+fmt(end.y));
    }else if(g.kind==="ellipse-arc"){
      const start=ellipseArcPoint(g,g.startAngle),end=ellipseArcPoint(g,g.endAngle),delta=normalizedArcDelta(g.startAngle,g.endAngle,g.sweep??1);
      el.setAttribute("d","M "+fmt(start.x)+" "+fmt(start.y)+" A "+fmt(g.rx)+" "+fmt(g.ry)+" "+fmt((g.rotation||0)*180/Math.PI)+" "+(Math.abs(delta)>Math.PI?1:0)+" "+(g.sweep??1)+" "+fmt(end.x)+" "+fmt(end.y));
    }else if(g.kind==="bezier"){
      el.setAttribute("d","M "+fmt(g.p0.x)+" "+fmt(g.p0.y)+" C "+fmt(g.c1.x)+" "+fmt(g.c1.y)+" "+fmt(g.c2.x)+" "+fmt(g.c2.y)+" "+fmt(g.p3.x)+" "+fmt(g.p3.y));
    }else if(g.kind==="points"&&g.points?.length){
      el.setAttribute("d","M "+g.points.map(p=>fmt(p.x)+" "+fmt(p.y)).join(" L "));
    }
  }
  function drawSelectionHandles(){
    selectionUI.replaceChildren();
    if(!selected)return;
    let bounds;try{bounds=selected.getBBox()}catch{return}
    const tag=selected.tagName.toLowerCase(),geometry=readLiveGeometry(selected);
    const addHandle=(cx,cy,action,color="#10131a",visibleRadius=.32,hitRadius=.85,kind="basic")=>{
      const visualRadius=Math.max(visibleRadius,.4);
      const targetRadius=Math.max(hitRadius,.95);
      const hoverRadius=kind==="line"?1.05:1.2;const hover=make("circle",{cx,cy,r:hoverRadius*HANDLE_SCALE,fill:"#64748B","pointer-events":"none",opacity:0});
      const visible=make("circle",{cx,cy,r:visualRadius*HANDLE_SCALE,fill:color,stroke:"#FFFFFF","stroke-width":.12*HANDLE_SCALE,"pointer-events":"none"});
      const hit=make("circle",{cx,cy,r:targetRadius*HANDLE_SCALE,fill:"transparent",stroke:"transparent","stroke-width":.5*HANDLE_SCALE,"pointer-events":"all","data-handle-action":action,"data-handle-kind":kind});
      const cursors={"start":"grab","end":"grab","rotate-a":"grab","rotate-b":"grab","radius":"ns-resize","rx":"ew-resize","ry":"ns-resize","p0":"move","p3":"move","c1":"move","c2":"move","nw":"nwse-resize","n":"ns-resize","ne":"nesw-resize","e":"ew-resize","se":"nwse-resize","s":"ns-resize","sw":"nesw-resize","w":"ew-resize","corner-radius":"ew-resize"};
      hit.style.cursor=cursors[action]||"move";
      if(kind==="line"||kind==="curve"){
        hit.addEventListener("pointerenter",()=>{
          hover.setAttribute("opacity","1");
          if(kind==="line")visible.setAttribute("r",.46*HANDLE_SCALE);
        });
        hit.addEventListener("pointerleave",()=>{
          hover.setAttribute("opacity","0");
          if(kind==="line")visible.setAttribute("r",.4*HANDLE_SCALE);
        });
      }
      selectionUI.append(hover,visible,hit);
    };
    const addGuide=(x1,y1,x2,y2,color="#64748B")=>selectionUI.append(make("line",{x1,y1,x2,y2,stroke:color,"stroke-width":.08*HANDLE_SCALE,"stroke-dasharray":".35 .25","pointer-events":"none"}));
    // The same endpoint handles used by the Static Editor.
    if(tag==="line"){
      const x1=Number(selected.getAttribute("x1")),y1=Number(selected.getAttribute("y1")),x2=Number(selected.getAttribute("x2")),y2=Number(selected.getAttribute("y2"));
      addHandle(x1,y1,"start","#10131a",.32,.95,"line");
      addHandle(x2,y2,"end","#10131a",.32,.95,"line");
      if(handleDrag?.kind==="line"){
        const mx=(x1+x2)/2,my=(y1+y2)/2,angle=Math.atan2(y2-y1,x2-x1),length=480*1.5;
        addGuide(0,my,480,my,"#FBBF24");addGuide(mx,0,mx,480,"#FBBF24");
        addGuide(mx-Math.cos(angle)*length/2,my-Math.sin(angle)*length/2,mx+Math.cos(angle)*length/2,my+Math.sin(angle)*length/2,"#FBBF24");
        addGuide(mx-Math.cos(angle+Math.PI/2)*length/2,my-Math.sin(angle+Math.PI/2)*length/2,mx+Math.cos(angle+Math.PI/2)*length/2,my+Math.sin(angle+Math.PI/2)*length/2,"#FBBF24");
      }
      return;
    }
    if(tag==="circle"){
      const cx=Number(selected.getAttribute("cx")),cy=Number(selected.getAttribute("cy"));
      addHandle(cx+Number(selected.getAttribute("r")),cy,"radius","#10131a",.32,.85,"basic");
      if(handleDrag?.kind==="basic"){addGuide(0,cy,480,cy,"#FBBF24");addGuide(cx,0,cx,480,"#FBBF24");}
      return;
    }
    if(tag==="ellipse"){
      const cx=Number(selected.getAttribute("cx")),cy=Number(selected.getAttribute("cy"));
      addHandle(cx+Number(selected.getAttribute("rx")),cy,"rx","#10131a",.32,.85,"basic");
      addHandle(cx,cy+Number(selected.getAttribute("ry")),"ry","#10131a",.32,.85,"basic");
      if(handleDrag?.kind==="basic"){addGuide(0,cy,480,cy,"#FBBF24");addGuide(cx,0,cx,480,"#FBBF24");}
      return;
    }
    // Static Editor's five-handle circular-arc model: two endpoints,
    // two rotation controls positioned along the arc, and a radius control.
    if(geometry?.kind==="curve"){
      const delta=normalizedArcDelta(geometry.startAngle,geometry.endAngle,geometry.sweep??1);
      const start=curvePoint(geometry,geometry.startAngle),end=curvePoint(geometry,geometry.endAngle);
      const rotateB=curvePoint(geometry,geometry.startAngle+delta*.25),rotateA=curvePoint(geometry,geometry.startAngle+delta*.75);
      addHandle(start.x,start.y,"start","#60A5FA",.32,.65,"curve");
      addHandle(end.x,end.y,"end","#60A5FA",.32,.65,"curve");
      addHandle(rotateB.x,rotateB.y,"rotate-b","#FBBF24",.32,.65,"curve");
      addHandle(rotateA.x,rotateA.y,"rotate-a","#FBBF24",.32,.65,"curve");
      addHandle(geometry.cx,geometry.cy,"radius","#10B981",.36,.65,"curve");
      if(handleDrag?.kind==="curve"){
        selectionUI.insertBefore(make("circle",{cx:geometry.cx,cy:geometry.cy,r:geometry.radius,fill:"none",stroke:"#94A3B8","stroke-width":.12*HANDLE_SCALE,"stroke-dasharray":".3 .25","pointer-events":"none"}),selectionUI.firstChild);
        addGuide(geometry.cx-geometry.radius,geometry.cy,geometry.cx+geometry.radius,geometry.cy);
        addGuide(geometry.cx,geometry.cy-geometry.radius,geometry.cx,geometry.cy+geometry.radius);
        addGuide(geometry.cx,geometry.cy,start.x,start.y,"#FBBF24");addGuide(geometry.cx,geometry.cy,end.x,end.y,"#FBBF24");
      }
      return;
    }
    // Static Editor's ellipse-arc endpoints and independent RX/RY handles.
    if(geometry?.kind==="ellipse-arc"){
      const start=ellipseArcPoint(geometry,geometry.startAngle),end=ellipseArcPoint(geometry,geometry.endAngle);
      const rx=ellipseArcPoint(geometry,0),ry=ellipseArcPoint(geometry,Math.PI/2);
      addHandle(start.x,start.y,"start","#60A5FA",.32,.85,"ellipse-arc");
      addHandle(end.x,end.y,"end","#60A5FA",.32,.85,"ellipse-arc");
      addHandle(rx.x,rx.y,"rx","#10B981",.32,.85,"ellipse-arc");
      addHandle(ry.x,ry.y,"ry","#10B981",.32,.85,"ellipse-arc");
      if(handleDrag?.kind==="ellipse-arc"){
        addGuide(0,geometry.cy,480,geometry.cy,"#FBBF24");
        addGuide(geometry.cx,0,geometry.cx,480,"#FBBF24");
        addGuide(geometry.cx,geometry.cy,start.x,start.y,"#FBBF24");
        addGuide(geometry.cx,geometry.cy,end.x,end.y,"#FBBF24");
        addGuide(start.x,start.y,end.x,end.y,"#FBBF24");
      }
      return;
    }
    // Imported/created Bezier paths: anchors stay attached to their control
    // handles, just as in the Static Editor's SVG path edit mode.
    if(geometry?.kind==="bezier"){
      addGuide(geometry.p0.x,geometry.p0.y,geometry.c1.x,geometry.c1.y);
      addGuide(geometry.p3.x,geometry.p3.y,geometry.c2.x,geometry.c2.y);
      addHandle(geometry.p0.x,geometry.p0.y,"p0","#818CF8",.28,.75,"path");
      addHandle(geometry.c1.x,geometry.c1.y,"c1","#FBBF24",.22,.75,"path");
      addHandle(geometry.c2.x,geometry.c2.y,"c2","#FBBF24",.22,.75,"path");
      addHandle(geometry.p3.x,geometry.p3.y,"p3","#818CF8",.28,.75,"path");
      return;
    }
    if(geometry?.kind==="points"){
      geometry.points.forEach((pt,index)=>addHandle(pt.x,pt.y,"point-"+index,"#818CF8",.26,.75,"path"));
      return;
    }
    // Basic shapes show their centre alignment guides while a control is dragged.
    if(handleDrag?.kind==="basic"){
      let cx,cy;
      if(tag==="circle"||tag==="ellipse"){cx=Number(selected.getAttribute("cx"));cy=Number(selected.getAttribute("cy"));}
      else if(tag==="rect"){cx=Number(selected.getAttribute("x"))+Number(selected.getAttribute("width"))/2;cy=Number(selected.getAttribute("y"))+Number(selected.getAttribute("height"))/2;}
      if(Number.isFinite(cx)&&Number.isFinite(cy)){
        addGuide(0,cy,480,cy,"#FBBF24");
        addGuide(cx,0,cx,480,"#FBBF24");
      }
    }
    // Rectangle keeps its eight resize handles and rounded-corner handle.
    if(tag==="rect"){
      const x=Number(selected.getAttribute("x")),y=Number(selected.getAttribute("y")),w=Number(selected.getAttribute("width")),h=Number(selected.getAttribute("height")),rx=Number(selected.getAttribute("rx"))||0;
      const points={nw:[x,y],n:[x+w/2,y],ne:[x+w,y],e:[x+w,y+h/2],se:[x+w,y+h],s:[x+w/2,y+h],sw:[x,y+h],w:[x,y+h/2]};
      Object.entries(points).forEach(([name,pt])=>addHandle(pt[0],pt[1],name,"#10131a",.32,.85,"basic"));
      addHandle(x+rx,y,"corner-radius","#10131a",.32,.85,"basic");
      return;
    }
    // Unknown imported SVG nodes retain a regular resize frame.
    const pad=2,x=bounds.x-pad,y=bounds.y-pad,w=Math.max(1,bounds.width+pad*2),h=Math.max(1,bounds.height+pad*2);
    selectionUI.append(make("rect",{x,y,width:w,height:h,fill:"none",stroke:"#64748b","stroke-width":.12*HANDLE_SCALE,"stroke-dasharray":".35 .25","pointer-events":"none"}));
    const points={nw:[x,y],n:[x+w/2,y],ne:[x+w,y],e:[x+w,y+h/2],se:[x+w,y+h],s:[x+w/2,y+h],sw:[x,y+h],w:[x,y+h/2]};
    Object.entries(points).forEach(([name,pt])=>addHandle(pt[0],pt[1],name,"#10131a",.32,.85,"bounds"));
  }

  const neonVibgyor=[
    ["#ff1744","#ff5c8a"],["#ff7a00","#ffd000"],["#eaff00","#78ff00"],
    ["#00ff88","#00e5ff"],["#00c8ff","#2878ff"],["#5145ff","#a855f7"],["#c026ff","#ff38b8"]
  ];
  let defs=canvas.querySelector("defs");
  if(!defs){defs=make("defs");canvas.insertBefore(defs,layer);}
  function nextNeonStroke(){
    const pair=neonVibgyor[paintIndex++%neonVibgyor.length],id="live-neon-"+sequence+"-"+paintIndex;
    const gradient=make("linearGradient",{id,x1:"0%",y1:"0%",x2:"100%",y2:"100%"});
    gradient.append(make("stop",{offset:"0%","stop-color":pair[0]}),make("stop",{offset:"100%","stop-color":pair[1]}));
    defs.append(gradient);
    return "url(#"+id+")";
  }
  function strokeAttrs(){
    return {fill:"none",stroke:nextNeonStroke(),"stroke-width":controls.strokeWidth.value,"stroke-linecap":"round","stroke-linejoin":"round"};
  }
  const point=e=>{const p=canvas.createSVGPoint();p.x=e.clientX;p.y=e.clientY;const m=canvas.getScreenCTM();return m?p.matrixTransform(m.inverse()):{x:0,y:0};};
  const topShape=node=>{let n=node;while(n&&n.parentNode!==layer)n=n.parentNode;return n&&n!==layer&&n.hasAttribute("data-shape")?n:null;};
  const snapshot=()=>{undoStack.push(layer.innerHTML);if(undoStack.length>60)undoStack.shift();redoStack=[];};
  function setTool(next){tool=next;document.querySelectorAll(".tool").forEach(b=>{const active=b.dataset.tool===tool;b.classList.toggle("active",active);b.setAttribute("aria-pressed",String(active));});canvas.style.cursor=tool==="pen"?"crosshair":"crosshair";}
  function setValue(input,value){if(!input)return;if(input.type==="color"){if(/^#[0-9a-f]{6}$/i.test(value||""))input.value=value;}else input.value=value;}
  function syncOutputs(){$("stroke-width-value").textContent=controls.strokeWidth.value;$("duration-value").textContent=Number(controls.duration.value).toFixed(2).replace(/0+$/,"").replace(/\.$/,"")+"s";$("delay-value").textContent=Number(controls.delay.value)+"s";$("intensity-value").textContent=controls.intensity.value;}
  function selectShape(el){selected=el;layer.querySelectorAll("[data-shape]").forEach(s=>s.classList.toggle("selected",s===el));drawSelectionHandles();$("selection-empty").hidden=!!el;$("selection-details").hidden=!el;$("selected-name").textContent=el?(el.dataset.name||el.tagName.toLowerCase()):"Shape selected";
    if(el){
      const tag=el.tagName.toLowerCase(),box=(()=>{try{return el.getBBox();}catch{return {width:100,height:100};}})();
      inspector.sides.disabled=tag!=="polygon";inspector.sides.value=el.dataset.sides||5;
      inspector.width.value=Math.max(2,Math.round(box.width||100));inspector.height.value=Math.max(2,Math.round(box.height||100));
      setValue(controls.fill,el.getAttribute("fill")==="none"?"#ffffff":el.getAttribute("fill")||"#ffffff");setValue(controls.stroke,el.getAttribute("stroke")==="none"?"#ffffff":el.getAttribute("stroke")||"#ffffff");controls.strokeWidth.value=el.getAttribute("stroke-width")||3;["animation","duration","delay","intensity","easing","repeat","direction"].forEach(k=>{if(el.dataset[k]!==undefined)controls[k].value=el.dataset[k];});$("object-name").value=el.dataset.name||"";syncOutputs();}
    renderTracks();
  }
  function applyAnimation(el){["pulse","float","rotate","bounce","shake","fade","swing","draw"].forEach(a=>el.classList.remove("anim-"+a));const a=el.dataset.animation||"none";el.style.animation="none";if(a==="none")return;el.classList.add("anim-"+a);el.style.animationName="live-"+a;el.style.animationDuration=(el.dataset.duration||2)+"s";el.style.animationDelay=(el.dataset.delay||0)+"s";el.style.animationTimingFunction=el.dataset.easing||"ease-in-out";el.style.animationIterationCount=el.dataset.repeat||"infinite";el.style.animationDirection=el.dataset.direction||"normal";el.style.animationPlayState=previewing?"running":"paused";el.style.setProperty("--anim-distance",(el.dataset.intensity||12)+"px");el.style.setProperty("--anim-angle",(el.dataset.intensity||12)+"deg");if(a==="draw"){try{el.style.setProperty("--draw-length",String(el.getTotalLength()));}catch{el.style.setProperty("--draw-length","1000");}}}
  function applyProperties(){if(!selected)return;snapshot();selected.setAttribute("fill",selected.tagName.toLowerCase()==="line"?"none":controls.fill.value);selected.setAttribute("stroke",controls.stroke.value);selected.setAttribute("stroke-width",controls.strokeWidth.value);["animation","duration","delay","intensity","easing","repeat","direction"].forEach(k=>selected.dataset[k]=controls[k].value);selected.dataset.name=$("object-name").value.trim()||selected.dataset.name;applyAnimation(selected);$("selected-name").textContent=selected.dataset.name;renderTracks();$("editor-status").textContent="Unsaved changes";}
  function updateCount(){$("shape-count").textContent=shapes.length+" object"+(shapes.length===1?"":"s");}
  function renderTracks(){const list=$("animation-list");list.replaceChildren();const animated=shapes.filter(s=>s.dataset.animation&&s.dataset.animation!=="none");if(!animated.length){const p=document.createElement("p");p.textContent="No animated objects yet. Select an object and choose an effect.";list.append(p);return;}animated.forEach(el=>{const row=document.createElement("div");row.className="animation-track";const name=document.createElement("strong");name.textContent=el.dataset.name||el.tagName.toLowerCase();const info=document.createElement("span");info.textContent=(el.dataset.animation||"").toUpperCase()+" · "+(el.dataset.duration||2)+"s";row.append(name,info);row.addEventListener("click",()=>selectShape(el));list.append(row);});}
  function register(el,name){el.dataset.shape="true";el.dataset.name=name||("Object "+(++sequence));shapes.push(el);}
  function polygonPoints(cx,cy,rx,ry,sides){const n=Math.max(3,Math.min(24,Math.round(Number(sides)||5)));return Array.from({length:n},(_,i)=>{const a=-Math.PI/2+i*Math.PI*2/n;return (cx+Math.cos(a)*rx).toFixed(2)+","+(cy+Math.sin(a)*ry).toFixed(2);}).join(" ");}
  function createDroppedShape(type,p){
    const cx=Math.max(30,Math.min(450,p.x)),cy=Math.max(30,Math.min(450,p.y)),w=type==="line"?110:100,h=type==="line"?0:100;
    const common=strokeAttrs();
    let el;
    if(type==="rect")el=make("rect",{...common,x:cx-w/2,y:cy-h/2,width:w,height:h,rx:5});
    else if(type==="circle")el=make("circle",{...common,cx,cy,r:50});
    else if(type==="ellipse")el=make("ellipse",{...common,cx,cy,rx:60,ry:36});
    else if(type==="polygon")el=make("polygon",{...common,points:polygonPoints(cx,cy,50,50,5)}),el.dataset.sides="5";
    else if(type==="line")el=make("line",{...common,x1:cx-55,y1:cy+35,x2:cx+55,y2:cy-35});
    else if(type==="curve"){el=make("path",common);updateGeometryPath(el,{kind:"curve",cx,cy,radius:60,startAngle:Math.PI,endAngle:0,sweep:1});}
    else if(type==="bezier"){el=make("path",common);updateGeometryPath(el,{kind:"bezier",p0:{x:cx-60,y:cy+25},c1:{x:cx-30,y:cy-55},c2:{x:cx+30,y:cy-55},p3:{x:cx+60,y:cy+25}});}
    else if(type==="ellipse-arc"){el=make("path",common);updateGeometryPath(el,{kind:"ellipse-arc",cx,cy,rx:65,ry:38,rotation:0,startAngle:Math.PI,endAngle:0,sweep:1});}
    else if(type==="path"){el=make("path",common);updateGeometryPath(el,{kind:"points",points:[{x:cx-55,y:cy+30},{x:cx-20,y:cy-30},{x:cx+15,y:cy+25},{x:cx+55,y:cy-35}]});}
    else if(type==="cutout")el=make("path",{...common,d:`M ${cx-45} ${cy} A 45 45 0 1 0 ${cx+45} ${cy} A 45 45 0 1 0 ${cx-45} ${cy} M ${cx-18} ${cy} A 18 18 0 1 1 ${cx+18} ${cy} A 18 18 0 1 1 ${cx-18} ${cy}`,"fill-rule":"evenodd"});
    else return;
    snapshot();layer.append(el);register(el,type[0].toUpperCase()+type.slice(1)+" "+(++sequence));selectShape(el);updateCount();$("editor-status").textContent="Shape placed";
  }
  function updateGeometry(){
    if(!selected)return;
    const tag=selected.tagName.toLowerCase(),w=Math.max(2,Math.min(480,Number(inspector.width.value)||2)),h=Math.max(2,Math.min(480,Number(inspector.height.value)||2));
    snapshot();
    if(tag==="polygon"){const b=selected.getBBox();const cx=b.x+b.width/2,cy=b.y+b.height/2;selected.dataset.sides=String(Math.max(3,Math.min(24,Math.round(Number(inspector.sides.value)||5))));selected.setAttribute("points",polygonPoints(cx,cy,w/2,h/2,selected.dataset.sides));}
    else if(tag==="rect"){const b=selected.getBBox();selected.setAttribute("x",b.x);selected.setAttribute("y",b.y);selected.setAttribute("width",w);selected.setAttribute("height",h);}
    else if(tag==="circle"){const b=selected.getBBox();selected.setAttribute("cx",b.x+b.width/2);selected.setAttribute("cy",b.y+b.height/2);selected.setAttribute("r",Math.min(w,h)/2);}
    else if(tag==="ellipse"){const b=selected.getBBox();selected.setAttribute("cx",b.x+b.width/2);selected.setAttribute("cy",b.y+b.height/2);selected.setAttribute("rx",w/2);selected.setAttribute("ry",h/2);}
    else return;
    selectShape(selected);$("editor-status").textContent="Shape geometry updated";
  }
  function restore(markup){layer.innerHTML=markup;shapes.length=0;[...layer.children].forEach(el=>{if(el.hasAttribute("data-shape"))shapes.push(el);});selectShape(null);updateCount();renderTracks();}
  function drawPointPath(points){return "M"+points.map(p=>p.x.toFixed(2)+" "+p.y.toFixed(2)).join(" L");}
  document.querySelectorAll(".tool").forEach(b=>{
    b.addEventListener("click",()=>setTool(b.dataset.tool));
    if(b.draggable)b.addEventListener("dragstart",e=>{e.dataTransfer.effectAllowed="copy";e.dataTransfer.setData("text/plain",b.dataset.tool);setTool(b.dataset.tool);});
  });
  const canvasFrame=document.querySelector(".canvas-frame");
  canvas.addEventListener("dragover",e=>{if(e.dataTransfer.types.includes("text/plain")){e.preventDefault();e.dataTransfer.dropEffect="copy";canvasFrame.classList.add("drag-over");}});
  canvas.addEventListener("dragleave",e=>{if(!canvas.contains(e.relatedTarget))canvasFrame.classList.remove("drag-over");});
  canvas.addEventListener("drop",e=>{e.preventDefault();canvasFrame.classList.remove("drag-over");const type=e.dataTransfer.getData("text/plain");if(["rect","circle","ellipse","polygon","line","curve","bezier","ellipse-arc","path","cutout"].includes(type)){createDroppedShape(type,point(e));setTool(type);}});
  [inspector.sides,inspector.width,inspector.height].forEach(input=>input.addEventListener("change",updateGeometry));
  Object.values(controls).forEach(input=>input.addEventListener("input",()=>{syncOutputs();applyProperties();}));
  $("object-name").addEventListener("change",()=>{if(selected){selected.dataset.name=$("object-name").value.trim()||selected.dataset.name;$("selected-name").textContent=selected.dataset.name;renderTracks();}});
  canvas.addEventListener("pointerdown",e=>{
    const handle=e.target.closest?.("[data-handle-action]");
    const p=point(e);
    if(handle&&selected){
      e.preventDefault();e.stopPropagation();
      const kind=handle.dataset.handleKind,action=handle.dataset.handleAction;
      const geometry=cloneGeometry(readLiveGeometry(selected));
      const handleX=Number(handle.getAttribute("cx")),handleY=Number(handle.getAttribute("cy"));
      handleDrag={
        kind,action,origin:p,handleX,handleY,geometry,
        attrs:Object.fromEntries([...selected.attributes].map(attr=>[attr.name,attr.value])),
        box:selected.getBBox()
      };
      if(kind==="curve"&&geometry){
        const delta=normalizedArcDelta(geometry.startAngle,geometry.endAngle,geometry.sweep??1);
        let pivot=null;
        if(action==="rotate-a")pivot=curvePoint(geometry,geometry.startAngle);
        else if(action==="rotate-b")pivot=curvePoint(geometry,geometry.endAngle);
        handleDrag.pivot=pivot;
        handleDrag.initialCursorAngle=pivot?Math.atan2(p.y-pivot.y,p.x-pivot.x):null;
        handleDrag.startRadius=geometry.radius;
        handleDrag.startCx=geometry.cx;handleDrag.startCy=geometry.cy;
        handleDrag.startAngle=geometry.startAngle;handleDrag.endAngle=geometry.endAngle;
      }
      snapshot();canvas.setPointerCapture(e.pointerId);return;
    }
    const hit=topShape(e.target);
    if(hit){
      if(selected!==hit)selectShape(hit);
      e.preventDefault();snapshot();
      bodyDrag={
        shape:hit,origin:p,
        attrs:Object.fromEntries([...hit.attributes].map(attr=>[attr.name,attr.value])),
        geometry:cloneGeometry(readLiveGeometry(hit))
      };
      canvas.setPointerCapture(e.pointerId);return;
    }
    e.preventDefault();snapshot();start=p;canvas.setPointerCapture(e.pointerId);
    if(tool==="pen"||tool==="path"||tool==="cutout"){
      drawing=make("path",{...strokeAttrs(),d:"M"+start.x+" "+start.y});drawing._points=[{x:start.x,y:start.y}];
    }else{
      const attrs=strokeAttrs();
      drawing=make(tool==="circle"?"circle":tool==="ellipse"?"ellipse":tool==="polygon"?"polygon":tool==="line"?"line":tool==="rect"?"rect":"path",attrs);
    }
    layer.append(drawing);
  });
  canvas.addEventListener("pointermove",e=>{
    const p=point(e);
    if(handleDrag&&selected){
      const d=handleDrag,dx=p.x-d.origin.x,dy=p.y-d.origin.y,a=d.attrs,g=cloneGeometry(d.geometry);
      const n=k=>Number(a[k]||0);
      if(d.kind==="line"){
        const suffix=d.action==="start"?"1":"2";
        selected.setAttribute("x"+suffix,p.x);
        selected.setAttribute("y"+suffix,p.y);
      }else if(d.kind==="basic"){
        if(d.tag==="circle"||selected.tagName.toLowerCase()==="circle"){
          selected.setAttribute("r",Math.max(.2*UNIT_SCALE,Math.hypot(p.x-n("cx"),p.y-n("cy"))));
        }else if(selected.tagName.toLowerCase()==="ellipse"){
          if(d.action==="rx")selected.setAttribute("rx",Math.max(.2*UNIT_SCALE,Math.abs(p.x-n("cx"))));
          if(d.action==="ry")selected.setAttribute("ry",Math.max(.2*UNIT_SCALE,Math.abs(p.y-n("cy"))));
        }else if(selected.tagName.toLowerCase()==="rect"){
          const x=n("x"),y=n("y"),w=n("width"),h=n("height"),rectDx=p.x-d.handleX,rectDy=p.y-d.handleY;
          if(d.action==="corner-radius"){
            const rawRadius=Math.max(0,Math.min(Math.min(w,h)/2,p.x-x));const radius=Math.round(rawRadius/(.2*UNIT_SCALE))*(.2*UNIT_SCALE);
            selected.setAttribute("rx",radius);selected.setAttribute("ry",radius);
          }else{
            let nx=x,ny=y,nw=w,nh=h;
            if(d.action.includes("e"))nw=Math.max(.5*UNIT_SCALE,w+rectDx);
            if(d.action.includes("s"))nh=Math.max(.5*UNIT_SCALE,h+rectDy);
            if(d.action.includes("w")){nw=Math.max(.5*UNIT_SCALE,w-rectDx);nx=x+(w-nw);}
            if(d.action.includes("n")){nh=Math.max(.5*UNIT_SCALE,h-rectDy);ny=y+(h-nh);}
            selected.setAttribute("x",nx);selected.setAttribute("y",ny);
            selected.setAttribute("width",nw);selected.setAttribute("height",nh);
            const maxRadius=Math.min(nw,nh)/2;
            const radius=Math.min(maxRadius,Number(a.rx)||0);
            selected.setAttribute("rx",radius);selected.setAttribute("ry",radius);
          }
        }
      }else if(d.kind==="curve"&&g){
        if(d.action==="start"||d.action==="end"){
          const angle=Math.atan2(p.y-g.cy,p.x-g.cx);
          if(d.action==="start")g.startAngle=Math.round(angle/(Math.PI/180))*(Math.PI/180);
          else g.endAngle=Math.round(angle/(Math.PI/180))*(Math.PI/180);
        }else if(d.action==="rotate-a"||d.action==="rotate-b"){
          const pivot=d.pivot;
          if(pivot){
            let rotation=Math.atan2(p.y-pivot.y,p.x-pivot.x)-d.initialCursorAngle;
            rotation=Math.atan2(Math.sin(rotation),Math.cos(rotation));
            rotation=Math.round(rotation/(Math.PI/180))*(Math.PI/180);
            const ox=d.startCx-pivot.x,oy=d.startCy-pivot.y;
            g.cx=pivot.x+ox*Math.cos(rotation)-oy*Math.sin(rotation);
            g.cy=pivot.y+ox*Math.sin(rotation)+oy*Math.cos(rotation);
            g.startAngle=d.startAngle+rotation;g.endAngle=d.endAngle+rotation;
          }
        }else if(d.action==="radius"){
          const radius=d.startRadius+(d.origin.y-p.y);
          g.radius=Math.round(Math.max(.3*UNIT_SCALE,Math.min(480,radius))/(.2*UNIT_SCALE))*(.2*UNIT_SCALE);
        }
        updateGeometryPath(selected,g);
      }else if(d.kind==="ellipse-arc"&&g){
        const rotation=g.rotation||0,dxp=p.x-g.cx,dyp=p.y-g.cy;
        const localX=dxp*Math.cos(rotation)+dyp*Math.sin(rotation);
        const localY=-dxp*Math.sin(rotation)+dyp*Math.cos(rotation);
        if(d.action==="start"||d.action==="end"){
          const angle=Math.atan2(localY/Math.max(.2*UNIT_SCALE,g.ry),localX/Math.max(.2*UNIT_SCALE,g.rx));
          if(d.action==="start")g.startAngle=Math.round(angle/(Math.PI/180))*(Math.PI/180);
          else g.endAngle=Math.round(angle/(Math.PI/180))*(Math.PI/180);
        }else if(d.action==="rx")g.rx=Math.max(.2*UNIT_SCALE,Math.abs(localX));
        else if(d.action==="ry")g.ry=Math.max(.2*UNIT_SCALE,Math.abs(localY));
        updateGeometryPath(selected,g);
      }else if(d.kind==="path"&&g){
        if(g.kind==="bezier"){
          if(d.action==="p0"){g.p0.x+=dx;g.p0.y+=dy;g.c1.x+=dx;g.c1.y+=dy;}
          else if(d.action==="p3"){g.p3.x+=dx;g.p3.y+=dy;g.c2.x+=dx;g.c2.y+=dy;}
          else if(d.action==="c1"){g.c1.x+=dx;g.c1.y+=dy;}
          else if(d.action==="c2"){g.c2.x+=dx;g.c2.y+=dy;}
        }else if(g.kind==="points"){
          const index=Number(d.action.slice(6));
          if(Number.isInteger(index)&&g.points[index]){
            g.points[index].x=Math.round(p.x/(.1*UNIT_SCALE))*(.1*UNIT_SCALE);g.points[index].y=Math.round(p.y/(.1*UNIT_SCALE))*(.1*UNIT_SCALE);
          }
        }
        updateGeometryPath(selected,g);
      }else{
        let x=d.box.x,y=d.box.y,w=d.box.width,h=d.box.height;
        if(d.action.includes("w")){x+=dx;w-=dx;}if(d.action.includes("e"))w+=dx;
        if(d.action.includes("n")){y+=dy;h-=dy;}if(d.action.includes("s"))h+=dy;
        w=Math.max(4,w);h=Math.max(4,h);
        const ox=d.box.x,oy=d.box.y,sx=w/Math.max(1,d.box.width),sy=h/Math.max(1,d.box.height);
        selected.setAttribute("transform","translate("+(x-ox)+" "+(y-oy)+") scale("+sx+" "+sy+") translate("+(-ox)+" "+(-oy)+")");
      }
      drawSelectionHandles();return;
    }
    if(bodyDrag&&selected===bodyDrag.shape){
      const d=bodyDrag,dx=p.x-d.origin.x,dy=p.y-d.origin.y,g=cloneGeometry(d.geometry),a=d.attrs;
      if(g){
        if(g.kind==="curve"){g.cx=Math.max(g.radius,Math.min(480-g.radius,Math.round((g.cx+dx)/UNIT_SCALE)*UNIT_SCALE));g.cy=Math.max(g.radius,Math.min(480-g.radius,Math.round((g.cy+dy)/UNIT_SCALE)*UNIT_SCALE));}else if(g.kind==="ellipse-arc"){g.cx+=dx;g.cy+=dy;}
        else if(g.kind==="bezier"){
          ["p0","c1","c2","p3"].forEach(k=>{g[k].x+=dx;g[k].y+=dy;});
        }else if(g.kind==="points")g.points.forEach(pt=>{pt.x+=dx;pt.y+=dy;});
        updateGeometryPath(selected,g);
      }else{
        const tag=selected.tagName.toLowerCase(),n=k=>Number(a[k]||0);
        if(tag==="line"){
          selected.setAttribute("x1",n("x1")+dx);selected.setAttribute("y1",n("y1")+dy);
          selected.setAttribute("x2",n("x2")+dx);selected.setAttribute("y2",n("y2")+dy);
        }else if(tag==="circle"||tag==="ellipse"){
          selected.setAttribute("cx",n("cx")+dx);selected.setAttribute("cy",n("cy")+dy);
        }else if(tag==="rect"){
          selected.setAttribute("x",n("x")+dx);selected.setAttribute("y",n("y")+dy);
        }else{
          const existing=a.transform||"";
          selected.setAttribute("transform","translate("+dx+" "+dy+") "+existing);
        }
      }
      drawSelectionHandles();return;
    }
    if(!drawing||!start)return;
    if(tool==="pen"||tool==="path"||tool==="cutout"){
      drawing._points.push({x:p.x,y:p.y});drawing.setAttribute("d",drawPointPath(drawing._points));return;
    }
    const x=Math.min(start.x,p.x),y=Math.min(start.y,p.y),w=Math.abs(start.x-p.x),h=Math.abs(start.y-p.y);
    if(tool==="rect"){
      drawing.setAttribute("x",x);drawing.setAttribute("y",y);drawing.setAttribute("width",w);drawing.setAttribute("height",h);
    }else if(tool==="circle"){
      drawing.setAttribute("cx",(start.x+p.x)/2);drawing.setAttribute("cy",(start.y+p.y)/2);drawing.setAttribute("r",Math.min(w,h)/2);
    }else if(tool==="ellipse"){
      drawing.setAttribute("cx",(start.x+p.x)/2);drawing.setAttribute("cy",(start.y+p.y)/2);drawing.setAttribute("rx",w/2);drawing.setAttribute("ry",h/2);
    }else if(tool==="polygon"){
      drawing.setAttribute("points",polygonPoints((start.x+p.x)/2,(start.y+p.y)/2,w/2,h/2,Number(inspector.sides.value)||5));drawing.dataset.sides=String(Number(inspector.sides.value)||5);
    }else if(tool==="line"){
      drawing.setAttribute("x1",start.x);drawing.setAttribute("y1",start.y);drawing.setAttribute("x2",p.x);drawing.setAttribute("y2",p.y);
    }else if(tool==="curve"){
      const radius=Math.max(1,Math.min(w,h)/2),cx=(start.x+p.x)/2,cy=(start.y+p.y)/2;
      drawing._liveGeometry={kind:"curve",cx,cy,radius,startAngle:Math.PI,endAngle:0,sweep:1};updateGeometryPath(drawing,drawing._liveGeometry);
    }else if(tool==="ellipse-arc"){
      const rx=Math.max(1,w/2),ry=Math.max(1,h/2),cx=(start.x+p.x)/2,cy=(start.y+p.y)/2;
      const startAngle=start.x<=p.x?Math.PI:0,endAngle=start.x<=p.x?0:Math.PI;
      drawing._liveGeometry={kind:"ellipse-arc",cx,cy,rx,ry,rotation:0,startAngle,endAngle,sweep:1};updateGeometryPath(drawing,drawing._liveGeometry);
    }else if(tool==="bezier"){
      drawing._liveGeometry={kind:"bezier",p0:{x:start.x,y:start.y},c1:{x:start.x,y:p.y},c2:{x:p.x,y:start.y},p3:{x:p.x,y:p.y}};
      updateGeometryPath(drawing,drawing._liveGeometry);
    }else{
      drawing._points=[{x:start.x,y:start.y},{x:p.x,y:p.y}];drawing.setAttribute("d",drawPointPath(drawing._points));
    }
  });
  function finish(){
    if(handleDrag){handleDrag=null;drawSelectionHandles();$("editor-status").textContent="Shape edited";return;}
    if(bodyDrag){bodyDrag=null;drawSelectionHandles();$("editor-status").textContent="Shape moved";return;}
    if(!drawing)return;
    const el=drawing;drawing=null;start=null;
    if(el._liveGeometry)writeLiveGeometry(el,el._liveGeometry);
    else if(el._points?.length)writeLiveGeometry(el,{kind:"points",points:el._points.map(pt=>({x:pt.x,y:pt.y}))});
    delete el._points;delete el._liveGeometry;
    let box;try{box=el.getBBox();}catch{box={width:0,height:0};}
    if(box.width<2&&box.height<2){el.remove();return;}
    register(el,tool==="bezier"?"Bezier Curve "+(++sequence):tool==="ellipse-arc"?"Ellipse Arc "+(++sequence):tool[0].toUpperCase()+tool.slice(1)+" "+(++sequence));
    selectShape(el);updateCount();$("editor-status").textContent="Unsaved changes";
  }
  canvas.addEventListener("pointerup",finish);canvas.addEventListener("pointercancel",finish);
  ["safe-area-toggle","guidelines-toggle","grid-point-toggle"].forEach(id=>$(id).addEventListener("change",drawGuides));drawGuides();
  $("delete-button").addEventListener("click",()=>{if(!selected)return;snapshot();const i=shapes.indexOf(selected);if(i>=0)shapes.splice(i,1);selected.remove();selectShape(null);updateCount();$("editor-status").textContent="Object deleted";});
  $("clear-button").addEventListener("click",()=>{snapshot();shapes.splice(0).forEach(s=>s.remove());selectShape(null);updateCount();$("editor-status").textContent="Canvas cleared";});
  $("fit-button").addEventListener("click",()=>{canvas.setAttribute("viewBox","0 0 480 480");$("editor-status").textContent="View reset";});
  $("preview-button").addEventListener("click",()=>{previewing=!previewing;shapes.forEach(el=>el.style.animationPlayState=previewing?"running":"paused");$("preview-button").textContent=previewing?"Ⅱ Pause":"▶ Preview";});
  $("svg-import").addEventListener("change",async e=>{const file=e.target.files&&e.target.files[0];if(!file)return;try{const source=await file.text();if(source.length>2_000_000)throw new Error("SVG is larger than the 2 MB import limit.");const doc=new DOMParser().parseFromString(source,"image/svg+xml");if(doc.querySelector("parsererror"))throw new Error("The file is not valid SVG.");const root=doc.documentElement;if(root.localName!=="svg")throw new Error("The file does not contain an SVG root.");const clean=node=>{if(node.nodeType!==1)return null;const tag=node.localName.toLowerCase();if(!allowed.has(tag))return null;const out=make(tag);for(const attr of [...node.attributes]){const n=attr.name.toLowerCase(),v=attr.value;if(n.startsWith("on")||n==="style"&&/url\s*\(/i.test(v)||/javascript:|https?:\/\//i.test(v)&&/(href|url|src)/i.test(n))continue;if(["id","class","d","x","y","x1","x2","y1","y2","cx","cy","r","rx","ry","width","height","points","fill","fill-rule","stroke","stroke-width","stroke-linecap","stroke-linejoin","stroke-dasharray","stroke-dashoffset","opacity","transform","viewBox","preserveAspectRatio","xmlns"].includes(n)||n.startsWith("data-"))out.setAttribute(attr.name,v);}for(const child of [...node.children]){const copied=clean(child);if(copied)out.append(copied);}return out;};const imported=[...root.children].map(clean).filter(Boolean);if(!imported.length)throw new Error("No supported SVG vector elements were found.");snapshot();imported.forEach((el,i)=>{register(el,"Imported "+(i+1));layer.append(el);});updateCount();selectShape(imported[0]);$("editor-status").textContent="SVG imported";}catch(err){$("editor-status").textContent=err.message||"SVG import failed";}finally{e.target.value="";}});
  $("export-button").addEventListener("click",()=>{const out=make("svg",{xmlns:NS,viewBox:canvas.getAttribute("viewBox")||"0 0 480 480",width:480,height:480});const style=make("style");style.textContent="@keyframes live-pulse{50%{transform:scale(1.12)}}@keyframes live-float{50%{transform:translateY(-12px)}}@keyframes live-rotate{to{transform:rotate(360deg)}}@keyframes live-bounce{0%,100%{transform:translateY(0)}45%{transform:translateY(calc(var(--anim-distance,12px)*-1))}}@keyframes live-shake{0%,100%{transform:translateX(0)}20%,60%{transform:translateX(calc(var(--anim-distance,12px)*-1))}40%,80%{transform:translateX(var(--anim-distance,12px))}}@keyframes live-fade{0%,100%{opacity:1}50%{opacity:.12}}@keyframes live-swing{0%,100%{transform:rotate(0)}25%{transform:rotate(calc(var(--anim-angle,12deg)*-1))}75%{transform:rotate(var(--anim-angle,12deg))}}@keyframes live-draw{to{stroke-dashoffset:0}}.anim-pulse,.anim-float,.anim-rotate,.anim-bounce,.anim-shake,.anim-swing{transform-box:fill-box;transform-origin:center}.anim-pulse{animation-name:live-pulse}.anim-float{animation-name:live-float}.anim-rotate{animation-name:live-rotate}.anim-bounce{animation-name:live-bounce}.anim-shake{animation-name:live-shake}.anim-fade{animation-name:live-fade}.anim-swing{animation-name:live-swing}.anim-draw{animation-name:live-draw}";out.append(style);shapes.forEach(s=>{const clone=s.cloneNode(true);clone.classList.remove("selected");clone.removeAttribute("data-live-geometry");if(clone.dataset.animation&&clone.dataset.animation!=="none"){const d=clone.dataset;clone.style.animationName="live-"+d.animation;clone.style.animationDuration=(d.duration||2)+"s";clone.style.animationDelay=(d.delay||0)+"s";clone.style.animationTimingFunction=d.easing||"ease-in-out";clone.style.animationIterationCount=d.repeat||"infinite";clone.style.animationDirection=d.direction||"normal";clone.style.setProperty("--anim-distance",(d.intensity||12)+"px");clone.style.setProperty("--anim-angle",(d.intensity||12)+"deg");if(d.animation==="draw"){try{clone.style.setProperty("--draw-length",String(clone.getTotalLength()));clone.style.strokeDasharray="var(--draw-length)";clone.style.strokeDashoffset="var(--draw-length)";}catch{}}}out.append(clone);});const blob=new Blob([new XMLSerializer().serializeToString(out)],{type:"image/svg+xml"}),url=URL.createObjectURL(blob),a=document.createElement("a");a.href=url;a.download="live-icon.svg";a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);$("editor-status").textContent="Animated SVG exported";});
  updateCount();renderTracks();syncOutputs();setTool("polygon");
})();