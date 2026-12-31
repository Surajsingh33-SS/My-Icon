(() => {
  "use strict";
  const NS="http://www.w3.org/2000/svg", $=id=>document.getElementById(id);
  const canvas=$("icon-canvas"), layer=$("shape-layer");
  const controls={fill:$("fill-color"),stroke:$("stroke-color"),strokeWidth:$("stroke-width"),animation:$("animation"),duration:$("duration"),delay:$("delay"),intensity:$("intensity"),easing:$("easing"),repeat:$("repeat"),direction:$("direction")};
  const inspector={sides:$("polygon-sides"),width:$("shape-width"),height:$("shape-height"),radius:$("shape-radius"),rx:$("shape-rx"),ry:$("shape-ry"),lineLength:$("line-length"),lineAngle:$("line-angle")};
  const shapes=[]; let selectedShapes=[];
  let timelineTime=0,timelineDuration=3,timelineTimer=null;
  let timelineObjectSequence=0;
  const timelineArchives=[];
  let tool="none",selected=null,drawing=null,start=null,sequence=0,paintIndex=0,previewing=true,undoStack=[],redoStack=[],copiedShapes=[],pendingPropertySnapshot=null;
  let marqueeDrag=null,panDrag=null,spaceDown=false,zoomLevel=1,viewX=0,viewY=0,lastEmptyTap=null;
  const allowed=new Set(["g","path","rect","circle","ellipse","line","polyline","polygon"]);
  const make=(tag,attrs={})=>{const el=document.createElementNS(NS,tag);Object.entries(attrs).forEach(([k,v])=>el.setAttribute(k,String(v)));return el;};
  const guides=make("g",{id:"editor-guides","pointer-events":"none"});
  const marqueeLayer=make("g",{id:"marquee-selection-layer","pointer-events":"none"});
  const marqueeBox=make("rect",{x:0,y:0,width:0,height:0,fill:"rgba(99,102,241,.14)",stroke:"#818cf8","stroke-width":1.5,"stroke-dasharray":"7 5","pointer-events":"none"});
  marqueeLayer.append(marqueeBox);
  const selectionUI=make("g",{id:"selection-handles","pointer-events":"all"});
  const timelinePreviewLayer=make("g",{id:"timeline-history-preview","pointer-events":"none"});
  canvas.append(timelinePreviewLayer,guides,marqueeLayer,selectionUI);
  let handleDrag=null,bodyDrag=null,activeCornerIndex=null;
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
      for(let x=20;x<480;x+=20)for(let y=20;y<480;y+=20)dots.append(make("circle",{cx:x,cy:y,r:1.2}));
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
  function polygonVertices(el){
    const raw=(el?.getAttribute("points")||"").trim().split(/[\s,]+/).map(Number),vertices=[];
    for(let i=0;i+1<raw.length;i+=2)vertices.push({x:raw[i],y:raw[i+1]});
    return vertices;
  }
  function polygonCornerAngle(vertices,index){
    const count=vertices.length,prev=vertices[(index-1+count)%count],current=vertices[index],next=vertices[(index+1)%count];
    const ax=prev.x-current.x,ay=prev.y-current.y,bx=next.x-current.x,by=next.y-current.y;
    const denom=Math.hypot(ax,ay)*Math.hypot(bx,by);
    return denom?Math.acos(Math.max(-1,Math.min(1,(ax*bx+ay*by)/denom)))*180/Math.PI:90;
  }
  function setPolygonCornerAngle(el,index,degrees){
    const vertices=polygonVertices(el),count=vertices.length;
    if(count<3||!Number.isInteger(index)||!vertices[index])return false;
    const prev=vertices[(index-1+count)%count],current=vertices[index],next=vertices[(index+1)%count];
    const midpoint={x:(prev.x+next.x)/2,y:(prev.y+next.y)/2};
    const dx=current.x-midpoint.x,dy=current.y-midpoint.y,length=Math.hypot(dx,dy);
    const chord=Math.hypot(next.x-prev.x,next.y-prev.y);
    if(length<1e-6||chord<1e-6)return false;
    const angle=Math.max(1,Math.min(179,Number(degrees)))*Math.PI/180;
    const distance=chord/(2*Math.tan(angle/2));
    vertices[index]={x:midpoint.x+dx/length*distance,y:midpoint.y+dy/length*distance};
    el.setAttribute("points",vertices.map(v=>fmt(v.x)+","+fmt(v.y)).join(" "));
    return true;
  }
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
      const start=curvePoint(g,g.startAngle),end=curvePoint(g,g.endAngle);
      const rawSpan=Number.isFinite(g.arcSpan)?g.arcSpan:(g.endAngle-g.startAngle);
      const delta=rawSpan%(Math.PI*2),span=Math.abs(delta),sweep=delta<0?-1:1;
      el.setAttribute("d","M "+fmt(start.x)+" "+fmt(start.y)+" A "+fmt(g.radius)+" "+fmt(g.radius)+" 0 "+(span>Math.PI?1:0)+" "+sweep+" "+fmt(end.x)+" "+fmt(end.y));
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
    if(!selected||selected.getAttribute("data-timeline-hidden")==="true")return;
    if(selectedShapes.length>1){
      const boxes=selectedShapes.map(getShapeBounds).filter(Boolean);
      if(!boxes.length)return;
      const x=Math.min(...boxes.map(b=>b.left)),y=Math.min(...boxes.map(b=>b.top));
      const right=Math.max(...boxes.map(b=>b.right)),bottom=Math.max(...boxes.map(b=>b.bottom));
      selectionUI.append(make("rect",{x:x-3,y:y-3,width:Math.max(1,right-x+6),height:Math.max(1,bottom-y+6),fill:"none",stroke:"#818cf8","stroke-width":1.2,"stroke-dasharray":"6 4","pointer-events":"none"}));return;
    }
    let bounds;try{bounds=selected.getBBox()}catch{return}
    const tag=selected.tagName.toLowerCase(),geometry=readLiveGeometry(selected);
    const addHandle=(cx,cy,action,color="#10131a",visibleRadius=.32,hitRadius=.85,kind="basic")=>{
      const visualRadius=visibleRadius;
      const targetRadius=visibleRadius;
      const hoverRadius=kind==="line"?1.05:1.2;const hover=make("circle",{cx,cy,r:hoverRadius*HANDLE_SCALE,fill:"#64748B","pointer-events":"none",opacity:0});
      const visible=make("circle",{cx,cy,r:visualRadius*HANDLE_SCALE,fill:color,stroke:"#FFFFFF","stroke-width":.12*HANDLE_SCALE,"pointer-events":"none"});
      const hit=make("circle",{cx,cy,r:targetRadius*HANDLE_SCALE,fill:"transparent",stroke:"transparent","stroke-width":0,"pointer-events":"all","data-handle-action":action,"data-handle-kind":kind});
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
    // Polygon handles sit directly on the four edges and four vertices.
    if(tag==="polygon"){
      const pts=(selected.getAttribute("points")||"").trim().split(/[\s,]+/).map(Number);
      const vertices=[];for(let i=0;i+1<pts.length;i+=2)vertices.push({x:pts[i],y:pts[i+1]});
      if(vertices.length>=3){
        vertices.forEach((v,i)=>addHandle(v.x,v.y,"vertex-"+i,"#000000",.32,.9,"polygon-corner"));
        vertices.forEach((v,i)=>{const next=vertices[(i+1)%vertices.length];addHandle((v.x+next.x)/2,(v.y+next.y)/2,"side-"+i,"#94A3B8",.32,.9,"polygon-side");});
      }
      return;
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
  function captureEditorSnapshot(){
    const layerCopy=layer.cloneNode(true);
    layerCopy.querySelectorAll("[data-timeline-hidden]").forEach(el=>el.removeAttribute("data-timeline-hidden"));
    return {markup:layerCopy.innerHTML,archives:timelineArchives.map(record=>({id:record.id,createdAt:record.createdAt,deletedAt:record.deletedAt,element:record.element.cloneNode(true)}))};
  }
  function commitPropertyEdit(){if(!pendingPropertySnapshot)return;undoStack.push(pendingPropertySnapshot);pendingPropertySnapshot=null;if(undoStack.length>60)undoStack.shift();redoStack=[];updateHistoryButtons();}
  function beginPropertyEdit(){if(!pendingPropertySnapshot)pendingPropertySnapshot=captureEditorSnapshot();}
  const snapshot=()=>{commitPropertyEdit();undoStack.push(captureEditorSnapshot());if(undoStack.length>60)undoStack.shift();redoStack=[];updateHistoryButtons();};
  function updateHistoryButtons(){const undo=$("undo-button"),redo=$("redo-button");if(undo)undo.disabled=!undoStack.length;if(redo)redo.disabled=!redoStack.length;}
  function undoAction(){commitPropertyEdit();if(!undoStack.length)return;redoStack.push(captureEditorSnapshot());restore(undoStack.pop());updateHistoryButtons();$("editor-status").textContent="Undo";}
  function redoAction(){commitPropertyEdit();if(!redoStack.length)return;undoStack.push(captureEditorSnapshot());restore(redoStack.pop());updateHistoryButtons();$("editor-status").textContent="Redo";}
  function archiveTimelineShape(el){
    if(!el)return;
    const id=el.dataset.timelineId||("shape-"+(++timelineObjectSequence)),createdAt=Number(el.dataset.timelineCreatedAt)||0;
    const existing=timelineArchives.findIndex(record=>record.id===id);
    const record={id,createdAt,deletedAt:Math.round(timelineTime*10)/10,element:el.cloneNode(true)};
    record.element.classList.remove("selected");record.element.removeAttribute("data-timeline-hidden");
    if(existing>=0)timelineArchives[existing]=record;else timelineArchives.push(record);
  }
  function setTool(next){tool=next;document.querySelectorAll(".tool").forEach(b=>{const active=b.dataset.tool===tool;b.classList.toggle("active",active);b.setAttribute("aria-pressed",String(active));});canvas.style.cursor=tool==="none"?"default":"crosshair";}
  function setValue(input,value){if(!input)return;if(input.type==="color"){if(/^#[0-9a-f]{6}$/i.test(value||""))input.value=value;}else input.value=value;}
  function readTrackData(el,key){try{return JSON.parse(el?.dataset?.[key]||"null");}catch{return null;}}
  function configureDrawingReveal(el){
    if(!el||typeof el.getTotalLength!=="function"||el.tagName.toLowerCase()==="g")return false;
    const createdAt=Number(el.dataset.timelineCreatedAt)||timelineTime;
    const delay=Math.max(0,Number(el.dataset.delay)||0);
    el.dataset.drawingPath=JSON.stringify({kind:"stroke-reveal",startTime:createdAt+delay});
    el.dataset.drawingSpeed=JSON.stringify({duration:Math.max(.05,Number(el.dataset.duration)||2),easing:el.dataset.easing||"ease-in-out"});
    if(el.dataset.drawingBaseFillOpacity===undefined)el.dataset.drawingBaseFillOpacity=el.getAttribute("fill-opacity")||"1";
    return true;
  }
  function applyDrawingTrack(el,time){
    if(el?.dataset?.drawingEnabled==="false")return;
    const path=readTrackData(el,"drawingPath"),speed=readTrackData(el,"drawingSpeed");
    if(!path||!speed||typeof el.getTotalLength!=="function")return;
    const progress=window.LiveIconAnimation?.evaluateDrawingProgress(path,speed,time);
    if(progress===null||progress===undefined)return;
    let length=0;try{length=el.getTotalLength();}catch{return;}
    if(!Number.isFinite(length)||length<=0)return;
    el.setAttribute("stroke-dasharray",String(length));
    el.setAttribute("stroke-dashoffset",String(length*(1-progress)));
    const fill=el.getAttribute("fill");
    if(fill&&fill!=="none")el.setAttribute("fill-opacity",String((Number(el.dataset.drawingBaseFillOpacity)||0)*progress));
  }
  function configureHandleMotion(el){
    const geometry=readLiveGeometry(el);if(!geometry||geometry.kind!=="curve")return false;
    if(!el.dataset.motionPath)el.dataset.motionPath=JSON.stringify({kind:"circular-endpoints",cx:geometry.cx,cy:geometry.cy,radius:geometry.radius,startAngle:geometry.startAngle,endAngle:geometry.endAngle,sweep:geometry.sweep??1,startTime:timelineTime+Math.max(0,Number(controls.delay.value)||0),direction:1});
    if(!el.dataset.motionSpeed)el.dataset.motionSpeed=JSON.stringify({duration:Math.max(.05,Number(controls.duration.value)||2),leadingMultiplier:Number($("curve-leading-speed")?.value)||1.5,trailingMultiplier:Number($("curve-trailing-speed")?.value)||.55,leadingEasing:"linear",trailingEasing:"linear"});
    el.dataset.motionEnabled="true";return true;
  }
  function syncCurveMotionControls(){
    const card=$("curve-motion-controls");if(!card)return;
    const geometry=selected&&selectedShapes.length===1?readLiveGeometry(selected):null,show=geometry?.kind==="curve";
    card.hidden=!show;if(!show)return;
    const speed=readTrackData(selected,"motionSpeed")||{},leading=$("curve-leading-speed"),trailing=$("curve-trailing-speed");
    if(leading)leading.value=String(speed.leadingMultiplier??1.5);if(trailing)trailing.value=String(speed.trailingMultiplier??.55);
    $("curve-leading-speed-value").textContent=Number(leading?.value||1.5).toFixed(2)+"×";
    $("curve-trailing-speed-value").textContent=Number(trailing?.value||.55).toFixed(2)+"×";
    const active=selected.dataset.motionEnabled==="true"&&!!selected.dataset.motionPath&&!!selected.dataset.motionSpeed;
    if(leading)leading.disabled=!active;if(trailing)trailing.disabled=!active;
    $("apply-elastic-arc")?.addEventListener("click",()=>{
    if(!selected||selectedShapes.length!==1)return;snapshot();
    if(selected.dataset.motionEnabled==="true"){delete selected.dataset.motionEnabled;delete selected.dataset.motionPath;delete selected.dataset.motionSpeed;syncCurveMotionControls();renderTracks();renderTimelineAt(timelineTime);$("editor-status").textContent="Handle track removed";return;}
    if(!configureHandleMotion(selected))return;
    recordKeyframe(selected);applyMotionTracks(selected,timelineTime);syncCurveMotionControls();renderTracks();$("editor-status").textContent="Handle track added";
  });
  function updateHandleSpeed(which,value){
    if(!selected||selectedShapes.length!==1||readLiveGeometry(selected)?.kind!=="curve")return;
    if(selected.dataset.motionEnabled!=="true"&&!configureHandleMotion(selected))return;
    const speed=readTrackData(selected,"motionSpeed")||{duration:Math.max(.05,Number(controls.duration.value)||2),leadingMultiplier:1.5,trailingMultiplier:.55,leadingEasing:"linear",trailingEasing:"linear"};
    speed[which]=Math.max(.05,Math.min(6,Number(value)||.05));selected.dataset.motionSpeed=JSON.stringify(speed);
    recordKeyframe(selected);renderTimelineAt(timelineTime);syncCurveMotionControls();$("editor-status").textContent="Handle speed updated";
  }
  $("curve-leading-speed")?.addEventListener("change",e=>{snapshot();updateHandleSpeed("leadingMultiplier",e.target.value);});
  $("curve-trailing-speed")?.addEventListener("change",e=>{snapshot();updateHandleSpeed("trailingMultiplier",e.target.value);});
  $("clear-button").addEventListener("click",()=>{snapshot();shapes.splice(0).forEach(s=>{archiveTimelineShape(s);s.remove();});selectShape(null);updateCount();renderTracks();renderTimelineAt(timelineTime);$("editor-status").textContent="Canvas cleared";});
  $("fit-button").addEventListener("click",()=>{resetView();$("editor-status").textContent="View reset";});
  $("preview-button").addEventListener("click",()=>{previewing=!previewing;shapes.forEach(el=>el.style.animationPlayState=previewing?"running":"paused");$("preview-button").textContent=previewing?"Ⅱ Pause":"▶ Preview";});
  $("timeline-scrubber").addEventListener("input",e=>setTimelineTime(e.target.value));$("timeline-time-input").addEventListener("change",e=>setTimelineTime(e.target.value));$("timeline-duration").addEventListener("change",e=>{timelineDuration=Math.max(.5,Math.min(120,+e.target.value||3));setTimelineTime(timelineTime);renderTimeline();});
  $("timeline-play").addEventListener("click",()=>{if(timelineTimer){cancelAnimationFrame(timelineTimer);timelineTimer=null;$("timeline-play").textContent="▶ Play";return;}if(timelineTime>=timelineDuration)setTimelineTime(0);let last=0;$("timeline-play").textContent="Ⅱ Pause";const tick=now=>{if(!timelineTimer)return;if(!last)last=now;timelineTime+=(now-last)/1000;last=now;if(timelineTime>timelineDuration)timelineTime=0;renderTimelineAt(timelineTime);renderTimeline();timelineTimer=requestAnimationFrame(tick);};timelineTimer=requestAnimationFrame(tick);});
  $("zoom-in-button")?.addEventListener("click",()=>zoomTo(zoomLevel+.25));
  $("zoom-out-button")?.addEventListener("click",()=>zoomTo(zoomLevel-.25));
  $("zoom-reset-button")?.addEventListener("click",resetView);
  $("undo-button")?.addEventListener("click",undoAction);$("redo-button")?.addEventListener("click",redoAction);
  $("shortcuts-button")?.addEventListener("click",()=> $("shortcuts-modal").classList.add("show"));
  $("shortcuts-close")?.addEventListener("click",()=> $("shortcuts-modal").classList.remove("show"));
  $("shortcuts-modal")?.addEventListener("click",e=>{if(e.target.id==="shortcuts-modal")$("shortcuts-modal").classList.remove("show");});
  const canvasFrameForZoom=document.querySelector(".canvas-frame");
  canvasFrameForZoom?.addEventListener("wheel",e=>{
    if(e.ctrlKey||e.altKey){e.preventDefault();zoomTo(zoomLevel*Math.exp(-e.deltaY*.005),point(e));return;}
    if(zoomLevel<=1)return;
    e.preventDefault();const size=480/zoomLevel,rect=canvas.getBoundingClientRect();
    viewX+=e.deltaX*size/Math.max(1,rect.width);viewY+=e.deltaY*size/Math.max(1,rect.height);updateViewBox();
  },{passive:false});
  document.addEventListener("keydown",e=>{
    const target=e.target,typing=target instanceof HTMLElement&&(target.matches("input,textarea,select")||target.isContentEditable);
    if(typing)return;
    if(e.code==="Space"){spaceDown=true;e.preventDefault();}
    const key=e.key.toLowerCase(),ctrl=e.ctrlKey||e.metaKey;
    if(e.key==="?"&&!ctrl){e.preventDefault();$("shortcuts-modal").classList.toggle("show");return;}
    if(e.key==="Escape"){
      if(drawing){drawing.remove();drawing=null;start=null;return;}
      if(marqueeDrag){
        const previous=marqueeDrag.initialSelection||[];
        marqueeDrag=null;marqueeLayer.style.display="none";
        selectShapes(previous,previous[0]||null);return;
      }
      if($("shortcuts-modal").classList.contains("show")){$("shortcuts-modal").classList.remove("show");return;}
      selectShape(null);setTool("none");return;
    }
    if(ctrl&&key==="z"&&!e.shiftKey){e.preventDefault();undoAction();return;}
    if(ctrl&&(key==="y"||(key==="z"&&e.shiftKey))){e.preventDefault();redoAction();return;}
    if(ctrl&&key==="d"){e.preventDefault();duplicateSelectedShapes();return;}
    if(ctrl&&key==="c"){e.preventDefault();copySelectedShapes();return;}
    if(ctrl&&key==="v"){e.preventDefault();pasteCopiedShapes();return;}
    if(e.key==="Delete"||e.key==="Backspace"){if(selectedShapes.length||selected){e.preventDefault();deleteSelectedShapes();}return;}
    if(key==="v"&&!ctrl&&!e.altKey&&!e.metaKey){selectShape(null);setTool("none");return;}
    if(key==="+"||key==="="){zoomTo(zoomLevel+.25);return;}
    if(key==="-"){zoomTo(zoomLevel-.25);return;}
    if(key==="0"){resetView();return;}
    if(["arrowup","arrowdown","arrowleft","arrowright"].includes(key)&&selectedShapes.length){
      e.preventDefault();const step=e.shiftKey?2:UNIT_SCALE;
      nudgeSelectedShapes(key==="arrowleft"?-step:key==="arrowright"?step:0,key==="arrowup"?-step:key==="arrowdown"?step:0);
    }
  });
  document.addEventListener("keyup",e=>{if(e.code==="Space")spaceDown=false;});
  window.addEventListener("blur",()=>{spaceDown=false;panDrag=null;});
  $("svg-import").addEventListener("change",async e=>{const file=e.target.files&&e.target.files[0];if(!file)return;try{const source=await file.text();if(source.length>2_000_000)throw new Error("SVG is larger than the 2 MB import limit.");const doc=new DOMParser().parseFromString(source,"image/svg+xml");if(doc.querySelector("parsererror"))throw new Error("The file is not valid SVG.");const root=doc.documentElement;if(root.localName!=="svg")throw new Error("The file does not contain an SVG root.");const clean=node=>{if(node.nodeType!==1)return null;const tag=node.localName.toLowerCase();if(!allowed.has(tag))return null;const out=make(tag);for(const attr of [...node.attributes]){const n=attr.name.toLowerCase(),v=attr.value;if(n.startsWith("on")||n==="style"&&/url\s*\(/i.test(v)||/javascript:|https?:\/\//i.test(v)&&/(href|url|src)/i.test(n))continue;if(["id","class","d","x","y","x1","x2","y1","y2","cx","cy","r","rx","ry","width","height","points","fill","fill-rule","stroke","stroke-width","stroke-linecap","stroke-linejoin","stroke-dasharray","stroke-dashoffset","opacity","transform","viewBox","preserveAspectRatio","xmlns"].includes(n)||n.startsWith("data-"))out.setAttribute(attr.name,v);}for(const child of [...node.children]){const copied=clean(child);if(copied)out.append(copied);}return out;};const imported=[...root.children].map(clean).filter(Boolean);if(!imported.length)throw new Error("No supported SVG vector elements were found.");snapshot();imported.forEach((el,i)=>{register(el,"Imported "+(i+1));layer.append(el);recordKeyframe(el);});updateCount();selectShape(imported[0]);renderTracks();$("editor-status").textContent="SVG imported";}catch(err){$("editor-status").textContent=err.message||"SVG import failed";}finally{e.target.value="";}});
  $("export-button").addEventListener("click",()=>{const out=make("svg",{xmlns:NS,viewBox:canvas.getAttribute("viewBox")||"0 0 480 480",width:480,height:480});const style=make("style");style.textContent="@keyframes live-pulse{50%{transform:scale(1.12)}}@keyframes live-float{50%{transform:translateY(-12px)}}@keyframes live-rotate{to{transform:rotate(360deg)}}@keyframes live-bounce{0%,100%{transform:translateY(0)}45%{transform:translateY(var(--anim-distance-negative,-12px))}}@keyframes live-shake{0%,100%{transform:translateX(0)}20%,60%{transform:translateX(var(--anim-distance-negative,-12px))}40%,80%{transform:translateX(var(--anim-distance,12px))}}@keyframes live-fade{0%,100%{opacity:1}50%{opacity:.12}}@keyframes live-swing{0%,100%{transform:rotate(0)}25%{transform:rotate(var(--anim-angle-negative,-12deg))}75%{transform:rotate(var(--anim-angle,12deg))}}@keyframes live-draw{to{stroke-dashoffset:0}}.anim-pulse,.anim-float,.anim-rotate,.anim-bounce,.anim-shake,.anim-swing{transform-box:fill-box;transform-origin:center}.anim-swing{transform-origin:top center}.anim-pulse{animation-name:live-pulse}.anim-float{animation-name:live-float}.anim-rotate{animation-name:live-rotate}.anim-bounce{animation-name:live-bounce}.anim-shake{animation-name:live-shake}.anim-fade{animation-name:live-fade}.anim-swing{animation-name:live-swing}.anim-draw{animation-name:live-draw}";out.append(style);shapes.forEach(s=>{const clone=s.cloneNode(true);clone.classList.remove("selected");clone.removeAttribute("data-live-geometry");clone.removeAttribute("data-timeline-hidden");if(clone.dataset.animation&&clone.dataset.animation!=="none"){const d=clone.dataset;clone.style.animationName="live-"+d.animation;clone.style.animationDuration=(d.duration||2)+"s";clone.style.animationDelay=(d.delay||0)+"s";clone.style.animationTimingFunction=d.easing||"ease-in-out";clone.style.animationIterationCount=d.repeat||"infinite";clone.style.animationDirection=d.direction||"normal";clone.style.setProperty("--anim-distance",(d.intensity||12)+"px");clone.style.setProperty("--anim-distance-negative","-"+(d.intensity||12)+"px");clone.style.setProperty("--anim-angle",(d.intensity||12)+"deg");clone.style.setProperty("--anim-angle-negative","-"+(d.intensity||12)+"deg");if(d.animation==="draw"){try{clone.style.setProperty("--draw-length",String(clone.getTotalLength()));clone.style.strokeDasharray="var(--draw-length)";clone.style.strokeDashoffset="var(--draw-length)";}catch{}}}out.append(clone);});const blob=new Blob([new XMLSerializer().serializeToString(out)],{type:"image/svg+xml"}),url=URL.createObjectURL(blob),a=document.createElement("a");a.href=url;a.download="live-icon.svg";a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);$("editor-status").textContent="Animated SVG exported";});
  updateCount();renderTracks();syncOutputs();setTool("none");updateViewBox();updateHistoryButtons();renderTimeline();
})();