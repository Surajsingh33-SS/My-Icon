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
    $("apply-elastic-arc").textContent=active?"Remove handle track":"Add handle track";
  }
  function applySequenceTrack(el,time){
    const actions=readTrackData(el,"sequenceActions");if(!Array.isArray(actions)||!actions.length)return;
    const state=window.LiveIconAnimation?.evaluateActionSequence(actions,time);if(!state)return;
    const base=el.dataset.sequenceBaseTransform||"";let box={x:0,y:0,width:0,height:0};try{box=el.getBBox();}catch{}
    const cx=box.x+box.width/2,cy=box.y+box.height/2;
    const transform="translate("+fmt(state.translateX)+" "+fmt(state.translateY)+") translate("+fmt(cx)+" "+fmt(cy)+") rotate("+fmt(state.rotation)+") scale("+fmt(state.scale)+") translate("+fmt(-cx)+" "+fmt(-cy)+")";
    el.setAttribute("transform",[base,transform].filter(Boolean).join(" "));
    if(state.drawProgress!==null&&typeof el.getTotalLength==="function"){
      let length=0;try{length=el.getTotalLength();}catch{}
      if(Number.isFinite(length)&&length>0){el.setAttribute("stroke-dasharray",String(length));el.setAttribute("stroke-dashoffset",String(length*(1-state.drawProgress)));const fill=el.getAttribute("fill");if(fill&&fill!=="none")el.setAttribute("fill-opacity",String((Number(el.dataset.sequenceBaseFillOpacity)||1)*state.drawProgress));}
    }
  }
  function applyMotionTracks(el,time){
    if(el?.dataset?.motionEnabled!=="true")return;
    const engine=window.LiveIconAnimation,path=readTrackData(el,"motionPath"),speed=readTrackData(el,"motionSpeed");
    if(!engine||!path||!speed)return;
    const geometry=engine.evaluateCurveEndpoints(path,speed,time);if(geometry)updateGeometryPath(el,geometry);
  }
  function syncOutputs(){$("stroke-width-value").textContent=controls.strokeWidth.value;$("duration-value").textContent=Number(controls.duration.value).toFixed(2).replace(/0+$/,"").replace(/\.$/,"")+"s";$("delay-value").textContent=Number(controls.delay.value)+"s";$("intensity-value").textContent=controls.intensity.value;}
  function selectShapes(elements,primary=elements[0]||null){
    selectedShapes=[...new Set(elements)].filter(el=>shapes.includes(el));
    const nextSelected=selectedShapes.includes(primary)?primary:(selectedShapes[0]||null);
    if(nextSelected!==selected)activeCornerIndex=null;
    selected=nextSelected;
    layer.querySelectorAll("[data-shape]").forEach(el=>el.classList.toggle("selected",selectedShapes.includes(el)));
    drawSelectionHandles();$("selection-empty").hidden=!selected;$("selection-details").hidden=!selected;
    if(selected){
      const tag=selected.tagName.toLowerCase(),box=(()=>{try{return selected.getBBox();}catch{return {width:100,height:100};}})();
      const name=selected.dataset.name||tag;
      $("selected-name").textContent=selectedShapes.length>1?selectedShapes.length+" objects selected · "+name:name;
      const single=selectedShapes.length===1;
      const showRect=single&&tag==="rect",showPolygon=single&&tag==="polygon";
      const showCircle=single&&tag==="circle",showEllipse=single&&tag==="ellipse";
      const showLine=single&&tag==="line";
      $("inspector-sides-row").hidden=!showPolygon;
      $("inspector-width-row").hidden=!(showRect||showPolygon);
      $("inspector-height-row").hidden=!(showRect||showPolygon);
      $("inspector-radius-row").hidden=!showCircle;
      $("inspector-rx-row").hidden=!showEllipse;
      $("inspector-ry-row").hidden=!showEllipse;
      $("inspector-line-length-row").hidden=!showLine;
      $("inspector-line-angle-row").hidden=!showLine;
      inspector.sides.disabled=!showPolygon;
      inspector.sides.value=selected.dataset.sides||polygonVertices(selected).length||5;
      inspector.width.value=Math.max(2,Math.round(box.width||100));
      inspector.height.value=Math.max(2,Math.round(box.height||100));
      if(showCircle)inspector.radius.value=Number(selected.getAttribute("r"))||50;
      if(showEllipse){inspector.rx.value=Number(selected.getAttribute("rx"))||60;inspector.ry.value=Number(selected.getAttribute("ry"))||36;}
      if(showLine){
        const x1=Number(selected.getAttribute("x1")),y1=Number(selected.getAttribute("y1"));
        const x2=Number(selected.getAttribute("x2")),y2=Number(selected.getAttribute("y2"));
        inspector.lineLength.value=fmt(Math.hypot(x2-x1,y2-y1));
        inspector.lineAngle.value=fmt(Math.atan2(y2-y1,x2-x1)*180/Math.PI);
      }
      const angleField=$("polygon-corner-angle"),angleRow=$("polygon-corner-angle-row");
      const showAngle=showPolygon&&activeCornerIndex!==null&&polygonVertices(selected).length>activeCornerIndex;
      if(angleRow)angleRow.hidden=!showAngle;
      if(angleField)angleField.hidden=!showAngle;
      if(showAngle&&angleField)angleField.value=String(Math.round(polygonCornerAngle(polygonVertices(selected),activeCornerIndex)*10)/10);
      setValue(controls.fill,selected.getAttribute("fill")==="none"?"#ffffff":selected.getAttribute("fill")||"#ffffff");
      setValue(controls.stroke,selected.getAttribute("stroke")==="none"?"#ffffff":selected.getAttribute("stroke")||"#ffffff");
      controls.strokeWidth.value=selected.getAttribute("stroke-width")||3;
      ["animation","duration","delay","intensity","easing","repeat","direction"].forEach(k=>{if(selected.dataset[k]!==undefined)controls[k].value=selected.dataset[k];});
      if(selected.dataset.animation===undefined)controls.animation.value="none";
      $("object-name").value=selected.dataset.name||"";syncOutputs();
    }else $("selected-name").textContent="Shape selected";
    syncCurveMotionControls();syncSequenceActionControls();renderTracks();renderTimeline();
  }
  function syncSequenceActionControls(){
    const panel=$("sequence-action-controls"),list=$("sequence-action-list");if(!panel||!list)return;
    const show=!!selected&&selectedShapes.length===1;panel.hidden=!show;if(!show)return;
    const actions=readTrackData(selected,"sequenceActions")||[];list.replaceChildren();
    if(!actions.length){list.textContent="No actions added.";return;}
    actions.forEach((action,index)=>{const row=document.createElement("div");row.className="sequence-action-item";const name=document.createElement("strong"),meta=document.createElement("span");name.textContent=(index+1)+". "+action.type[0].toUpperCase()+action.type.slice(1);meta.textContent=Number(action.duration).toFixed(1)+"s · "+Number(action.startTime).toFixed(1)+"s start";row.append(name,meta);list.append(row);});
  }
  function selectShape(el){selectShapes(el?[el]:[],el);}
  function toggleShapeSelection(el){const next=selectedShapes.includes(el)?selectedShapes.filter(item=>item!==el):[...selectedShapes,el];selectShapes(next,el);return next.includes(el);}
  function applyAnimation(el){["pulse","float","rotate","bounce","shake","fade","swing","draw"].forEach(a=>el.classList.remove("anim-"+a));const a=el.dataset.animation||"none";el.style.animation="none";if(a==="none"||a==="draw")return;el.classList.add("anim-"+a);el.style.animationName="live-"+a;el.style.animationDuration=(el.dataset.duration||2)+"s";el.style.animationDelay=(el.dataset.delay||0)+"s";el.style.animationTimingFunction=el.dataset.easing||"ease-in-out";el.style.animationIterationCount=el.dataset.repeat||"infinite";el.style.animationDirection=el.dataset.direction||"normal";el.style.animationPlayState=previewing?"running":"paused";el.style.setProperty("--anim-distance",(el.dataset.intensity||12)+"px");el.style.setProperty("--anim-distance-negative","-"+(el.dataset.intensity||12)+"px");el.style.setProperty("--anim-angle",(el.dataset.intensity||12)+"deg");el.style.setProperty("--anim-angle-negative","-"+(el.dataset.intensity||12)+"deg");if(a==="draw"){try{el.style.setProperty("--draw-length",String(el.getTotalLength()));}catch{el.style.setProperty("--draw-length","1000");}}}
  function applyProperties(changedControl){
    if(!selected)return;
    const targets=selectedShapes.length?selectedShapes:[selected];
    const animationControls=["animation","duration","delay","intensity","easing","repeat","direction"];
    targets.forEach(el=>{
      const tag=el.tagName.toLowerCase();
      if(changedControl===controls.fill)el.setAttribute("fill",tag==="line"?"none":controls.fill.value);
      if(changedControl===controls.stroke)el.setAttribute("stroke",controls.stroke.value);
      if(changedControl===controls.strokeWidth)el.setAttribute("stroke-width",controls.strokeWidth.value);
      if(animationControls.some(k=>controls[k]===changedControl)){
        animationControls.forEach(k=>el.dataset[k]=controls[k].value);
        if(changedControl===controls.animation)el.dataset.drawingEnabled=controls.animation.value==="draw"?"true":"false";
        if(controls.animation.value==="draw")configureDrawingReveal(el);
        if(el.dataset.motionEnabled==="true"&&["duration","delay"].some(k=>controls[k]===changedControl)){
          const path=readTrackData(el,"motionPath"),speed=readTrackData(el,"motionSpeed");
          if(path&&speed){if(controls.duration===changedControl)speed.duration=Math.max(.05,Number(controls.duration.value)||2);if(controls.delay===changedControl)path.startTime=timelineTime+Math.max(0,Number(controls.delay.value)||0);el.dataset.motionPath=JSON.stringify(path);el.dataset.motionSpeed=JSON.stringify(speed);}
        }
        applyAnimation(el);
      }
    });
    selected.dataset.name=$("object-name").value.trim()||selected.dataset.name;
    $("selected-name").textContent=selectedShapes.length>1?selectedShapes.length+" objects selected · "+selected.dataset.name:selected.dataset.name;
    recordKeyframe(selected);syncCurveMotionControls();renderTracks();$("editor-status").textContent="Unsaved changes";
  }
  function readKeyframes(el){try{const v=JSON.parse(el.getAttribute("data-keyframes")||"[]");return Array.isArray(v)?v.sort((a,b)=>a.time-b.time):[];}catch{return[];}}
  function recordKeyframe(el){
    if(!el||!shapes.includes(el))return;
    const attrs={};[...el.attributes].forEach(a=>{if(a.name!=="data-keyframes"&&a.name!=="class"&&a.name!=="data-timeline-hidden")attrs[a.name]=a.value;});
    const fs=readKeyframes(el),frame={time:Math.round(timelineTime*10)/10,attrs},i=fs.findIndex(k=>Math.abs(k.time-timelineTime)<.001);
    if(i>=0)fs[i]=frame;else fs.push(frame);fs.sort((a,b)=>a.time-b.time);el.setAttribute("data-keyframes",JSON.stringify(fs));renderTimeline();
  }
  function interpolateValue(a,b,t){
    if(a===b)return a;const re=/-?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/gi,x=a.match(re),y=b.match(re);
    if(!x||!y||x.length!==y.length)return t<1?a:b;let i=0;
    return a.replace(re,()=>String(Math.round((+x[i]+(+y[i]-+x[i])*t)*10000)/10000)+(i++,""));
  }
  function interpolateAngle(a,b,t){return a+Math.atan2(Math.sin(b-a),Math.cos(b-a))*t;}
  function interpolateGeometry(a,b,t){
    if(!validLiveGeometry(a)||!validLiveGeometry(b)||a.kind!==b.kind)return null;
    const g=JSON.parse(JSON.stringify(a));
    if(a.kind==="curve"||a.kind==="ellipse-arc"){
      ["cx","cy"].forEach(k=>g[k]=a[k]+(b[k]-a[k])*t);
      if(a.kind==="curve")g.radius=a.radius+(b.radius-a.radius)*t;
      else{g.rx=a.rx+(b.rx-a.rx)*t;g.ry=a.ry+(b.ry-a.ry)*t;g.rotation=(a.rotation||0)+((b.rotation||0)-(a.rotation||0))*t;}
      g.startAngle=interpolateAngle(a.startAngle,b.startAngle,t);
      const spanA=normalizedArcDelta(a.startAngle,a.endAngle,a.sweep??1),spanB=normalizedArcDelta(b.startAngle,b.endAngle,b.sweep??1);
      g.endAngle=g.startAngle+spanA+(spanB-spanA)*t;g.sweep=t<.5?(a.sweep??1):(b.sweep??1);
    }else if(a.kind==="bezier"){
      ["p0","c1","c2","p3"].forEach(k=>{g[k]={x:a[k].x+(b[k].x-a[k].x)*t,y:a[k].y+(b[k].y-a[k].y)*t};});
    }else if(a.kind==="points"){
      if(a.points.length!==b.points.length)return t<1?a:b;
      g.points=a.points.map((p,i)=>({x:p.x+(b.points[i].x-p.x)*t,y:p.y+(b.points[i].y-p.y)*t}));
    }
    return g;
  }
  function applyKeyframesToElement(el,time){
    const fs=readKeyframes(el);if(!fs.length)return;let before=fs[0],after=fs[fs.length-1];
    for(const k of fs){if(k.time<=time)before=k;if(k.time>=time){after=k;break;}}
    if(time<=fs[0].time)before=after=fs[0];if(time>=fs[fs.length-1].time)before=after=fs[fs.length-1];
    const t=before===after?0:(time-before.time)/Math.max(.001,after.time-before.time);
    const ga=(()=>{try{return JSON.parse(before.attrs["data-live-geometry"]||"null");}catch{return null;}})();
    const gb=(()=>{try{return JSON.parse(after.attrs["data-live-geometry"]||"null");}catch{return null;}})();
    const geometry=interpolateGeometry(ga,gb,t),attrs={};
    new Set([...Object.keys(before.attrs),...Object.keys(after.attrs)]).forEach(k=>{
      if(geometry&&["d","data-live-geometry"].includes(k))return;
      const x=before.attrs[k],y=after.attrs[k];attrs[k]=x===undefined?y:y===undefined?x:interpolateValue(x,y,t);
    });
    Object.entries(attrs).forEach(([k,v])=>{if(v!==undefined)el.setAttribute(k,v);});if(geometry)updateGeometryPath(el,geometry);
  }
  function renderTimelineAt(time){
    shapes.forEach(el=>{applyKeyframesToElement(el,time);applyMotionTracks(el,time);applyDrawingTrack(el,time);applySequenceTrack(el,time);const createdAt=Number(el.dataset.timelineCreatedAt)||0;if(time+0.001<createdAt)el.setAttribute("data-timeline-hidden","true");else el.removeAttribute("data-timeline-hidden");});
    timelinePreviewLayer.replaceChildren();
    timelineArchives.forEach(record=>{
      if(shapes.some(el=>el.dataset.timelineId===record.id))return;
      if(time+0.001<record.createdAt||time+0.001>=record.deletedAt)return;
      const clone=record.element.cloneNode(true);clone.classList.remove("selected");clone.removeAttribute("data-timeline-hidden");clone.style.pointerEvents="none";
      applyKeyframesToElement(clone,time);applyMotionTracks(clone,time);applyDrawingTrack(clone,time);applySequenceTrack(clone,time);timelinePreviewLayer.append(clone);
    });
    if(selected)selectShape(selected);drawSelectionHandles();
  }
  function renderTimeline(){
    const scrub=$("timeline-scrubber"),input=$("timeline-time-input"),duration=$("timeline-duration"),root=$("timeline-keyframes"),ruler=document.querySelector(".timeline-ruler");
    if(!scrub)return;scrub.max=timelineDuration;scrub.value=timelineTime;input.max=timelineDuration;input.value=timelineTime.toFixed(1);duration.value=timelineDuration;
    if(ruler){ruler.replaceChildren();for(let i=0;i<=5;i++){const value=timelineDuration*i/5,span=document.createElement("span");span.textContent=(Math.abs(value-Math.round(value))<.001?Math.round(value):Number(value.toFixed(1)))+"s";if(i===5)span.id="timeline-end-label";ruler.append(span);}}
    root.replaceChildren();const fs=selected?readKeyframes(selected):[];
    if(!fs.length){root.textContent="Select a shape and edit it at a timestamp to create a keyframe.";return;}
    fs.forEach(k=>{const mark=document.createElement("button");mark.type="button";mark.className="keyframe-marker";mark.style.left=(k.time/timelineDuration*100)+"%";mark.title=k.time.toFixed(1)+"s";mark.addEventListener("click",()=>setTimelineTime(k.time));root.append(mark);});
  }
  function setTimelineTime(value){timelineTime=Math.max(0,Math.min(timelineDuration,Math.round(Number(value)*10)/10));renderTimelineAt(timelineTime);renderTimeline();}
  function updateCount(){$("shape-count").textContent=shapes.length+" object"+(shapes.length===1?"":"s");}
  function renderTracks(){
    const list=$("animation-list");list.replaceChildren();
    const addRow=(nameText,infoText,handler,history=false)=>{
      const row=document.createElement("button");row.type="button";row.className="animation-track"+(history?" is-history":"");
      row.setAttribute("aria-label",nameText+" — "+infoText);
      const name=document.createElement("strong"),info=document.createElement("span");
      name.textContent=nameText;info.textContent=infoText;row.append(name,info);row.addEventListener("click",handler);list.append(row);
    };
    shapes.forEach(el=>{
      const count=readKeyframes(el).length,sequence=readTrackData(el,"sequenceActions")||[],animation=sequence.length?sequence.length+" ACTIONS":(el.dataset.animation&&el.dataset.animation!=="none"?el.dataset.animation.toUpperCase():"OBJECT");
      const created=Number(el.dataset.timelineCreatedAt)||0;
      addRow(el.dataset.name||el.tagName.toLowerCase(),animation+" · "+count+" key"+(count===1?"":"s"),()=>{selectShape(el);if(timelineTime<created)setTimelineTime(created);});
    });
    timelineArchives.forEach(record=>{
      const name=record.element.dataset.name||"Deleted object",created=record.createdAt,deleted=record.deletedAt;
      addRow(name,"HISTORY · deleted "+deleted.toFixed(1)+"s",()=>{
        selectShape(null);const before=Math.max(created,deleted-Math.min(.1,Math.max(.01,(deleted-created)/2)));setTimelineTime(before);
      },true);
    });
    if(!shapes.length&&!timelineArchives.length){const p=document.createElement("p");p.textContent="No objects yet. Add a shape to create its timeline track.";list.append(p);}
  }
  function register(el,name){el.dataset.shape="true";el.dataset.name=name||("Object "+(++sequence));el.dataset.timelineId="shape-"+(++timelineObjectSequence);el.dataset.timelineCreatedAt=String(Math.round(timelineTime*10)/10);shapes.push(el);}
  function polygonPoints(cx,cy,rx,ry,sides){const n=Math.max(3,Math.min(24,Math.round(Number(sides)||5)));return Array.from({length:n},(_,i)=>{const a=-Math.PI/2+i*Math.PI*2/n;return (cx+Math.cos(a)*rx).toFixed(2)+","+(cy+Math.sin(a)*ry).toFixed(2);}).join(" ");}
  function createDroppedShape(type,p){
    const cx=Math.max(30,Math.min(450,p.x)),cy=Math.max(30,Math.min(450,p.y)),w=type==="line"?110:100,h=type==="line"?0:100;
    const common=strokeAttrs();
    let el;
    if(type==="rect")el=make("rect",{...common,x:cx-w/2,y:cy-h/2,width:w,height:h,rx:5});
    else if(type==="circle")el=make("circle",{...common,cx,cy,r:50});
    else if(type==="ellipse")el=make("ellipse",{...common,cx,cy,rx:60,ry:36});
    else if(type==="polygon")el=make("polygon",{...common,points:polygonPoints(cx,cy,50,50,4)}),el.dataset.sides="4";
    else if(type==="line")el=make("line",{...common,x1:cx-55,y1:cy+35,x2:cx+55,y2:cy-35});
    else if(type==="curve"){el=make("path",common);updateGeometryPath(el,{kind:"curve",cx,cy,radius:60,startAngle:Math.PI,endAngle:0,sweep:1});}
    else if(type==="bezier"){el=make("path",common);updateGeometryPath(el,{kind:"bezier",p0:{x:cx-60,y:cy+25},c1:{x:cx-30,y:cy-55},c2:{x:cx+30,y:cy-55},p3:{x:cx+60,y:cy+25}});}
    else if(type==="ellipse-arc"){el=make("path",common);updateGeometryPath(el,{kind:"ellipse-arc",cx,cy,rx:65,ry:38,rotation:0,startAngle:Math.PI,endAngle:0,sweep:1});}
    else if(type==="path"){el=make("path",common);updateGeometryPath(el,{kind:"points",points:[{x:cx-55,y:cy+30},{x:cx-20,y:cy-30},{x:cx+15,y:cy+25},{x:cx+55,y:cy-35}]});}
    else return;
    snapshot();layer.append(el);register(el,type[0].toUpperCase()+type.slice(1)+" "+(++sequence));recordKeyframe(el);selectShape(el);updateCount();renderTracks();$("editor-status").textContent="Shape placed";
  }
  function updateGeometry(){
    if(!selected||selectedShapes.length!==1)return;
    const tag=selected.tagName.toLowerCase();
    if(!["polygon","rect","circle","ellipse","line"].includes(tag))return;
    snapshot();
    if(tag==="polygon"||tag==="rect"){
      const w=Math.max(2,Math.min(480,Number(inspector.width.value)||2));
      const h=Math.max(2,Math.min(480,Number(inspector.height.value)||2));
      if(tag==="polygon"){
        const b=selected.getBBox(),cx=b.x+b.width/2,cy=b.y+b.height/2;
        selected.dataset.sides=String(Math.max(3,Math.min(24,Math.round(Number(inspector.sides.value)||4))));
        selected.setAttribute("points",polygonPoints(cx,cy,w/2,h/2,selected.dataset.sides));
      }else{
        const b=selected.getBBox();
        selected.setAttribute("x",b.x);selected.setAttribute("y",b.y);
        selected.setAttribute("width",w);selected.setAttribute("height",h);
      }
    }else if(tag==="circle"){
      selected.setAttribute("r",Math.max(1,Math.min(240,Number(inspector.radius.value)||1)));
    }else if(tag==="ellipse"){
      selected.setAttribute("rx",Math.max(1,Math.min(240,Number(inspector.rx.value)||1)));
      selected.setAttribute("ry",Math.max(1,Math.min(240,Number(inspector.ry.value)||1)));
    }else if(tag==="line"){
      const x1=Number(selected.getAttribute("x1")),y1=Number(selected.getAttribute("y1"));
      const x2=Number(selected.getAttribute("x2")),y2=Number(selected.getAttribute("y2"));
      const cx=(x1+x2)/2,cy=(y1+y2)/2;
      const length=Math.max(1,Math.min(480,Number(inspector.lineLength.value)||1));
      const angle=(Number(inspector.lineAngle.value)||0)*Math.PI/180;
      const dx=Math.cos(angle)*length/2,dy=Math.sin(angle)*length/2;
      selected.setAttribute("x1",fmt(cx-dx));selected.setAttribute("y1",fmt(cy-dy));
      selected.setAttribute("x2",fmt(cx+dx));selected.setAttribute("y2",fmt(cy+dy));
    }
    recordKeyframe(selected);selectShape(selected);$("editor-status").textContent="Shape geometry updated";
  }
  function restore(state){
    const markup=typeof state==="string"?state:(state?.markup||"");layer.innerHTML=markup;shapes.length=0;
    [...layer.children].forEach(el=>{if(el.hasAttribute("data-shape"))shapes.push(el);});timelineArchives.length=0;
    if(state&&typeof state==="object"&&Array.isArray(state.archives))state.archives.forEach(record=>timelineArchives.push({...record,element:record.element.cloneNode(true)}));
    selectedShapes=[];selected=null;selectShape(null);updateCount();renderTracks();renderTimelineAt(timelineTime);drawSelectionHandles();updateHistoryButtons();
  }
  function drawPointPath(points){return "M"+points.map(p=>p.x.toFixed(2)+" "+p.y.toFixed(2)).join(" L");}
  let suppressToolClickAfterDrag=false;
  document.querySelectorAll(".tool").forEach(b=>{
    b.addEventListener("click",e=>{
      if(suppressToolClickAfterDrag){suppressToolClickAfterDrag=false;e.preventDefault();e.stopPropagation();return;}
      setTool(b.dataset.tool);
    });
    if(b.draggable){
      b.addEventListener("dragstart",e=>{e.dataTransfer.effectAllowed="copy";e.dataTransfer.setData("text/plain",b.dataset.tool);suppressToolClickAfterDrag=false;setTool(b.dataset.tool);});
      b.addEventListener("dragend",()=>{setTool("none");suppressToolClickAfterDrag=true;window.setTimeout(()=>{suppressToolClickAfterDrag=false;},0);});
    }
  });
  const canvasFrame=document.querySelector(".canvas-frame");
  canvas.addEventListener("dragover",e=>{if(e.dataTransfer.types.includes("text/plain")){e.preventDefault();e.dataTransfer.dropEffect="copy";canvasFrame.classList.add("drag-over");}});
  canvas.addEventListener("dragleave",e=>{if(!canvas.contains(e.relatedTarget))canvasFrame.classList.remove("drag-over");});
  canvas.addEventListener("drop",e=>{e.preventDefault();canvasFrame.classList.remove("drag-over");const type=e.dataTransfer.getData("text/plain");if(["rect","circle","ellipse","polygon","line","curve","bezier","ellipse-arc","path"].includes(type)){createDroppedShape(type,point(e));setTool("none");}});
  [inspector.sides,inspector.width,inspector.height,inspector.radius,inspector.rx,inspector.ry,inspector.lineLength,inspector.lineAngle].forEach(input=>input.addEventListener("change",updateGeometry));
  $("polygon-corner-angle")?.addEventListener("change",()=>{
    if(!selected||selected.tagName.toLowerCase()!=="polygon"||activeCornerIndex===null)return;
    const value=Number($("polygon-corner-angle").value);
    if(!Number.isFinite(value))return;
    snapshot();
    if(setPolygonCornerAngle(selected,activeCornerIndex,value)){
      $("polygon-corner-angle").value=String(Math.round(polygonCornerAngle(polygonVertices(selected),activeCornerIndex)*10)/10);
      recordKeyframe(selected);drawSelectionHandles();$("editor-status").textContent="Corner angle updated";
    }
  });

  Object.values(controls).forEach(input=>{input.addEventListener("input",()=>{beginPropertyEdit();syncOutputs();applyProperties(input);});input.addEventListener("change",commitPropertyEdit);});
  $("object-name").addEventListener("change",()=>{if(selected){selected.dataset.name=$("object-name").value.trim()||selected.dataset.name;$("selected-name").textContent=selected.dataset.name;renderTracks();}});
  function getShapeBounds(el){
    try{
      const box=el.getBBox(),matrix=el.getScreenCTM(),inverse=canvas.getScreenCTM()?.inverse();
      if(!matrix||!inverse)return{left:box.x,top:box.y,right:box.x+box.width,bottom:box.y+box.height};
      const corners=[[box.x,box.y],[box.x+box.width,box.y],[box.x+box.width,box.y+box.height],[box.x,box.y+box.height]];
      const pts=corners.map(([x,y])=>{const pt=canvas.createSVGPoint();pt.x=x;pt.y=y;return pt.matrixTransform(matrix).matrixTransform(inverse);});
      return{left:Math.min(...pts.map(p=>p.x)),top:Math.min(...pts.map(p=>p.y)),right:Math.max(...pts.map(p=>p.x)),bottom:Math.max(...pts.map(p=>p.y))};
    }catch{return null;}
  }
  function snapshotShape(el){return{el,attrs:Object.fromEntries([...el.attributes].map(attr=>[attr.name,attr.value])),geometry:cloneGeometry(readLiveGeometry(el))};}
  function applyTranslatedSnapshot(item,dx,dy){
    const el=item.el,a=item.attrs,n=k=>Number(a[k]||0),g=cloneGeometry(item.geometry);
    if(g){
      if(g.kind==="curve"||g.kind==="ellipse-arc"){g.cx+=dx;g.cy+=dy;}
      else if(g.kind==="bezier")["p0","c1","c2","p3"].forEach(k=>{g[k].x+=dx;g[k].y+=dy;});
      else if(g.kind==="points")g.points.forEach(pt=>{pt.x+=dx;pt.y+=dy;});
      updateGeometryPath(el,g);return;
    }
    const tag=el.tagName.toLowerCase();
    if(tag==="line"){
      el.setAttribute("x1",n("x1")+dx);el.setAttribute("y1",n("y1")+dy);
      el.setAttribute("x2",n("x2")+dx);el.setAttribute("y2",n("y2")+dy);
    }else if(tag==="circle"||tag==="ellipse"){
      el.setAttribute("cx",n("cx")+dx);el.setAttribute("cy",n("cy")+dy);
    }else if(tag==="rect"){
      el.setAttribute("x",n("x")+dx);el.setAttribute("y",n("y")+dy);
    }else if(tag==="polygon"||tag==="polyline"){
      const nums=(a.points||"").match(/-?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/gi)?.map(Number)||[],shifted=[];
      for(let i=0;i+1<nums.length;i+=2)shifted.push((nums[i]+dx)+","+(nums[i+1]+dy));
      el.setAttribute("points",shifted.join(" "));
    }else{
      const sequence=readTrackData(el,"sequenceActions"),hasSequence=Array.isArray(sequence)&&sequence.length>0;
      const baseTransform=hasSequence?(el.dataset.sequenceBaseTransform||""):(a.transform||"");
      const movedTransform=("translate("+dx+" "+dy+") "+baseTransform).trim();
      if(hasSequence){el.dataset.sequenceBaseTransform=movedTransform;el.setAttribute("transform",movedTransform);applySequenceTrack(el,timelineTime);}
      else el.setAttribute("transform",movedTransform);
    }
  }
  function updateMarquee(p){
    if(!marqueeDrag)return;
    const x=Math.min(marqueeDrag.origin.x,p.x),y=Math.min(marqueeDrag.origin.y,p.y),w=Math.abs(p.x-marqueeDrag.origin.x),h=Math.abs(p.y-marqueeDrag.origin.y);
    marqueeBox.setAttribute("x",x);marqueeBox.setAttribute("y",y);marqueeBox.setAttribute("width",w);marqueeBox.setAttribute("height",h);
    const area={left:x,top:y,right:x+w,bottom:y+h};
    const intersected=shapes.filter(el=>{const b=getShapeBounds(el);return b&&!(b.right<area.left||b.left>area.right||b.bottom<area.top||b.top>area.bottom);});
    const next=marqueeDrag.shiftKey?[...new Set([...marqueeDrag.initialSelection,...intersected])]:intersected;
    selectShapes(next,next[0]||null);
  }
  function deleteSelectedShapes(){
    const targets=selectedShapes.length?[...selectedShapes]:(selected?[selected]:[]);
    if(!targets.length)return;snapshot();
    targets.forEach(el=>{archiveTimelineShape(el);const i=shapes.indexOf(el);if(i>=0)shapes.splice(i,1);el.remove();});
    selectShape(null);updateCount();renderTracks();renderTimelineAt(timelineTime);$("editor-status").textContent=targets.length>1?targets.length+" objects deleted":"Object deleted";
  }
  function copySelectedShapes(){
    const targets=selectedShapes.length?[...selectedShapes]:(selected?[selected]:[]);
    if(!targets.length)return;copiedShapes=targets.map(el=>el.cloneNode(true));
    $("editor-status").textContent=targets.length+" object"+(targets.length===1?"":"s")+" copied";
  }
  function pasteCopiedShapes(){
    if(!copiedShapes.length)return;snapshot();
    const pasted=copiedShapes.map(source=>{
      const clone=source.cloneNode(true);clone.classList.remove("selected");clone.removeAttribute("data-keyframes");clone.removeAttribute("data-timeline-hidden");
      const drawingPath=readTrackData(clone,"drawingPath"),motionPath=readTrackData(clone,"motionPath");
      if(drawingPath){drawingPath.startTime=timelineTime+(Number(clone.dataset.delay)||0);clone.dataset.drawingPath=JSON.stringify(drawingPath);}
      if(motionPath){motionPath.startTime=timelineTime+(Number(clone.dataset.delay)||0);clone.dataset.motionPath=JSON.stringify(motionPath);}
      const sequenceActions=readTrackData(clone,"sequenceActions");if(sequenceActions?.length){const shift=timelineTime-Number(sequenceActions[0].startTime||0);sequenceActions.forEach(action=>action.startTime=Number(action.startTime||0)+shift);clone.dataset.sequenceActions=JSON.stringify(sequenceActions);}
      register(clone,(source.dataset.name||"Object")+" copy "+(++sequence));layer.append(clone);
      applyTranslatedSnapshot(snapshotShape(clone),UNIT_SCALE,UNIT_SCALE);recordKeyframe(clone);return clone;
    });
    selectShapes(pasted,pasted[0]);updateCount();$("editor-status").textContent=pasted.length+" object"+(pasted.length===1?"":"s")+" pasted";
  }
  function duplicateSelectedShapes(){copySelectedShapes();pasteCopiedShapes();}
  function nudgeSelectedShapes(dx,dy){
    const targets=selectedShapes.length?[...selectedShapes]:(selected?[selected]:[]);
    if(!targets.length)return;snapshot();targets.forEach(el=>applyTranslatedSnapshot(snapshotShape(el),dx,dy));
    targets.forEach(recordKeyframe);drawSelectionHandles();$("editor-status").textContent="Selection moved";
  }
  function updateViewBox(){
    const size=480/zoomLevel,maxOffset=480-size;
    viewX=Math.max(0,Math.min(maxOffset,viewX));viewY=Math.max(0,Math.min(maxOffset,viewY));
    canvas.setAttribute("viewBox",viewX+" "+viewY+" "+size+" "+size);
    const label=$("zoom-label");if(label)label.textContent=Math.round(zoomLevel*100)+"%";
    const half=$("canvas-half-grid"),quarter=$("canvas-quarter-grid");
    if(half)half.style.display=zoomLevel>=2?"block":"none";if(quarter)quarter.style.display=zoomLevel>=3.25?"block":"none";
  }
  function zoomTo(nextZoom,anchor=null){
    const next=Math.max(1,Math.min(4.8,nextZoom)),oldSize=480/zoomLevel,newSize=480/next;
    if(anchor){const rx=(anchor.x-viewX)/oldSize,ry=(anchor.y-viewY)/oldSize;viewX=anchor.x-rx*newSize;viewY=anchor.y-ry*newSize;}
    else{viewX+=oldSize/2-newSize/2;viewY+=oldSize/2-newSize/2;}
    zoomLevel=next;updateViewBox();
  }
  function resetView(){zoomLevel=1;viewX=0;viewY=0;updateViewBox();}
  function beginMarquee(e,p){
    marqueeDrag={origin:p,shiftKey:e.shiftKey,initialSelection:e.shiftKey?[...selectedShapes]:[]};
    marqueeBox.setAttribute("x",p.x);marqueeBox.setAttribute("y",p.y);marqueeBox.setAttribute("width",0);marqueeBox.setAttribute("height",0);
    marqueeLayer.style.display="block";if(!e.shiftKey)selectShape(null);
  }
  canvas.addEventListener("pointerdown",e=>{
    lastPointerClientX=e.clientX;lastPointerClientY=e.clientY;
    const p=point(e);
    if(e.button===1||(spaceDown&&e.button===0)){
      e.preventDefault();panDrag={clientX:e.clientX,clientY:e.clientY,viewX,viewY};canvas.setPointerCapture(e.pointerId);return;
    }
    const handle=e.target.closest?.("[data-handle-action]");
    if(handle&&selected&&selectedShapes.length===1){
      e.preventDefault();e.stopPropagation();
      const kind=handle.dataset.handleKind,action=handle.dataset.handleAction,geometry=cloneGeometry(readLiveGeometry(selected));
      handleDrag={kind,action,origin:p,handleX:Number(handle.getAttribute("cx")),handleY:Number(handle.getAttribute("cy")),geometry,attrs:Object.fromEntries([...selected.attributes].map(attr=>[attr.name,attr.value])),box:selected.getBBox()};
      handleDrag.didMove=false;handleDrag.snapshotTaken=false;
      if(kind==="curve"&&geometry){
        let pivot=null;if(action==="rotate-a")pivot=curvePoint(geometry,geometry.startAngle);else if(action==="rotate-b")pivot=curvePoint(geometry,geometry.endAngle);
        handleDrag.pivot=pivot;handleDrag.initialCursorAngle=pivot?Math.atan2(p.y-pivot.y,p.x-pivot.x):null;
        handleDrag.startRadius=geometry.radius;handleDrag.startCx=geometry.cx;handleDrag.startCy=geometry.cy;handleDrag.startAngle=geometry.startAngle;handleDrag.endAngle=geometry.endAngle;
      }
      canvas.setPointerCapture(e.pointerId);return;
    }
    const now=performance.now();
    if(lastEmptyTap&&now-lastEmptyTap.time<450&&Math.hypot(e.clientX-lastEmptyTap.clientX,e.clientY-lastEmptyTap.clientY)<22){
      const accidentalShape=lastEmptyTap.shape;
      lastEmptyTap=null;
      if(accidentalShape&&accidentalShape.isConnected){
        snapshot();archiveTimelineShape(accidentalShape);const index=shapes.indexOf(accidentalShape);if(index>=0)shapes.splice(index,1);
        accidentalShape.remove();updateCount();renderTracks();renderTimelineAt(timelineTime);
      }
      e.preventDefault();beginMarquee(e,p);canvas.setPointerCapture(e.pointerId);return;
    }
    const hit=topShape(e.target);
    if(hit){
      if(e.shiftKey){if(!toggleShapeSelection(hit))return;}
      else if(!selectedShapes.includes(hit))selectShape(hit);
      const targets=selectedShapes.includes(hit)?[...selectedShapes]:[hit];
      e.preventDefault();snapshot();bodyDrag={origin:p,items:targets.map(snapshotShape)};canvas.setPointerCapture(e.pointerId);return;
    }
    if(tool==="none"||e.shiftKey){lastEmptyTap=null;e.preventDefault();beginMarquee(e,p);canvas.setPointerCapture(e.pointerId);return;}
    lastEmptyTap=null;
    e.preventDefault();snapshot();start=p;canvas.setPointerCapture(e.pointerId);
    if(tool==="pen"||tool==="path"){
      drawing=make("path",{...strokeAttrs(),d:"M"+start.x+" "+start.y});drawing._points=[{x:start.x,y:start.y}];
    }else{
      const attrs=strokeAttrs();drawing=make(tool==="circle"?"circle":tool==="ellipse"?"ellipse":tool==="polygon"?"polygon":tool==="line"?"line":tool==="rect"?"rect":"path",attrs);
    }
    layer.append(drawing);
  });
  let lastPointerClientX=0,lastPointerClientY=0;
  canvas.addEventListener("pointermove",e=>{
    lastPointerClientX=e.clientX;lastPointerClientY=e.clientY;
    const p=point(e);
    if(handleDrag&&selected){
      const d=handleDrag,dx=p.x-d.origin.x,dy=p.y-d.origin.y,a=d.attrs,g=cloneGeometry(d.geometry);
      if(!d.didMove&&Math.hypot(dx,dy)<2)return;
      if(!d.didMove){d.didMove=true;if(!d.snapshotTaken){snapshot();d.snapshotTaken=true;}}
      const n=k=>Number(a[k]||0);
      if(d.kind==="line"){
        const suffix=d.action==="start"?"1":"2";
        selected.setAttribute("x"+suffix,p.x);
        selected.setAttribute("y"+suffix,p.y);
      }else if(d.kind==="basic"||d.kind==="polygon-corner"||d.kind==="polygon-side"){
        if(d.tag==="circle"||selected.tagName.toLowerCase()==="circle"){
          selected.setAttribute("r",Math.max(.2*UNIT_SCALE,Math.hypot(p.x-n("cx"),p.y-n("cy"))));
        }else if(selected.tagName.toLowerCase()==="ellipse"){
          if(d.action==="rx")selected.setAttribute("rx",Math.max(.2*UNIT_SCALE,Math.abs(p.x-n("cx"))));
          if(d.action==="ry")selected.setAttribute("ry",Math.max(.2*UNIT_SCALE,Math.abs(p.y-n("cy"))));
        }else if(selected.tagName.toLowerCase()==="polygon"){
          const raw=(d.attrs.points||"").trim().split(/[\s,]+/).map(Number),vertices=[];
          for(let i=0;i+1<raw.length;i+=2)vertices.push({x:raw[i],y:raw[i+1]});
          if(vertices.length>=3){
            const index=Number(d.action.split("-")[1]);
            if(d.kind==="polygon-corner"&&Number.isInteger(index)&&vertices[index]){
              vertices[index].x+=dx;vertices[index].y+=dy;
            }else if(d.kind==="polygon-side"&&Number.isInteger(index)&&vertices[index]){
              const next=(index+1)%vertices.length,a=vertices[index],b=vertices[next],length=Math.hypot(b.x-a.x,b.y-a.y)||1;
              const nx=-(b.y-a.y)/length,ny=(b.x-a.x)/length,amount=dx*nx+dy*ny;
              a.x+=nx*amount;a.y+=ny*amount;b.x+=nx*amount;b.y+=ny*amount;
            }
            selected.setAttribute("points",vertices.map(v=>fmt(v.x)+","+fmt(v.y)).join(" "));
          }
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
    if(panDrag){
      const rect=canvas.getBoundingClientRect(),size=480/zoomLevel;
      const dx=(e.clientX-panDrag.clientX)*size/Math.max(1,rect.width),dy=(e.clientY-panDrag.clientY)*size/Math.max(1,rect.height);
      viewX=panDrag.viewX-dx;viewY=panDrag.viewY-dy;updateViewBox();return;
    }
    if(marqueeDrag){updateMarquee(p);return;}
    if(bodyDrag){
      const dx=p.x-bodyDrag.origin.x,dy=p.y-bodyDrag.origin.y;
      bodyDrag.items.forEach(item=>applyTranslatedSnapshot(item,dx,dy));drawSelectionHandles();return;
    }
    if(!drawing||!start)return;
    if(tool==="pen"||tool==="path"){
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
    if(panDrag){panDrag=null;return;}
    if(marqueeDrag){const count=selectedShapes.length;marqueeDrag=null;marqueeLayer.style.display="none";drawSelectionHandles();$("editor-status").textContent=count?count+" objects selected":"Selection cleared";return;}
    if(handleDrag){
      const completed=handleDrag;handleDrag=null;
      if(!completed.didMove&&completed.kind==="polygon-corner"&&selected?.tagName.toLowerCase()==="polygon"){
        activeCornerIndex=Number(completed.action.split("-")[1]);
        const angleRow=$("polygon-corner-angle-row"),angleField=$("polygon-corner-angle");
        if(angleRow)angleRow.hidden=false;
        if(angleField){angleField.hidden=false;angleField.value=String(Math.round(polygonCornerAngle(polygonVertices(selected),activeCornerIndex)*10)/10);}
        $("editor-status").textContent="Corner selected";
      }else if(completed.didMove){
        recordKeyframe(selected);drawSelectionHandles();$("editor-status").textContent="Shape edited";
      }
      return;
    }
    if(bodyDrag){bodyDrag=null;selectedShapes.forEach(recordKeyframe);drawSelectionHandles();$("editor-status").textContent=selectedShapes.length>1?selectedShapes.length+" objects moved":"Shape moved";return;}
    if(!drawing)return;
    const el=drawing;drawing=null;start=null;
    if(el._liveGeometry)writeLiveGeometry(el,el._liveGeometry);
    else if(el._points?.length)writeLiveGeometry(el,{kind:"points",points:el._points.map(pt=>({x:pt.x,y:pt.y}))});
    delete el._points;delete el._liveGeometry;
    let box;try{box=el.getBBox();}catch{box={width:0,height:0};}
    if(box.width<2&&box.height<2){el.remove();setTool("none");return;}
    register(el,tool==="bezier"?"Bezier Curve "+(++sequence):tool==="ellipse-arc"?"Ellipse Arc "+(++sequence):tool[0].toUpperCase()+tool.slice(1)+" "+(++sequence));
    lastEmptyTap={time:performance.now(),clientX:lastPointerClientX,clientY:lastPointerClientY,shape:el};
    selectShape(el);recordKeyframe(el);updateCount();setTool("none");$("editor-status").textContent="Unsaved changes";
  }
  canvas.addEventListener("pointerup",finish);canvas.addEventListener("pointercancel",finish);
  ["safe-area-toggle","guidelines-toggle","grid-point-toggle"].forEach(id=>$(id).addEventListener("change",drawGuides));drawGuides();
  $("delete-button").addEventListener("click",deleteSelectedShapes);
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
  $("sequence-action-add")?.addEventListener("click",()=>{
    if(!selected||selectedShapes.length!==1)return;
    const type=$("sequence-action-type").value,duration=Number($("sequence-action-duration").value)||1;
    if(type==="draw"&&typeof selected.getTotalLength!=="function"){$("editor-status").textContent="Draw on is unavailable for this object";return;}
    snapshot();if(selected.dataset.sequenceBaseTransform===undefined)selected.dataset.sequenceBaseTransform=selected.getAttribute("transform")||"";
    if(selected.dataset.sequenceBaseFillOpacity===undefined)selected.dataset.sequenceBaseFillOpacity=selected.getAttribute("fill-opacity")||"1";
    if(selected.dataset.sequenceBaseDasharray===undefined)selected.dataset.sequenceBaseDasharray=selected.getAttribute("stroke-dasharray")||"";
    if(selected.dataset.sequenceBaseDashoffset===undefined)selected.dataset.sequenceBaseDashoffset=selected.getAttribute("stroke-dashoffset")||"";
    const actions=window.LiveIconAnimation.appendSequenceAction(readTrackData(selected,"sequenceActions")||[],type,timelineTime,duration,{easing:"ease-in-out",amount:12});
    selected.dataset.sequenceActions=JSON.stringify(actions);const last=actions[actions.length-1];timelineDuration=Math.min(120,Math.max(timelineDuration,Math.ceil((last.startTime+last.duration)*10)/10));applySequenceTrack(selected,timelineTime);recordKeyframe(selected);syncSequenceActionControls();renderTracks();renderTimelineAt(timelineTime);renderTimeline();$("editor-status").textContent="Sequence action added";
  });
  $("sequence-action-clear")?.addEventListener("click",()=>{
    if(!selected||!selected.dataset.sequenceActions)return;snapshot();
    const base=selected.dataset.sequenceBaseTransform||"";if(base)selected.setAttribute("transform",base);else selected.removeAttribute("transform");
    const baseDasharray=selected.dataset.sequenceBaseDasharray||"",baseDashoffset=selected.dataset.sequenceBaseDashoffset||"";
    if(baseDasharray)selected.setAttribute("stroke-dasharray",baseDasharray);else selected.removeAttribute("stroke-dasharray");
    if(baseDashoffset)selected.setAttribute("stroke-dashoffset",baseDashoffset);else selected.removeAttribute("stroke-dashoffset");
    ["sequenceActions","sequenceBaseTransform","sequenceBaseFillOpacity","sequenceBaseDasharray","sequenceBaseDashoffset"].forEach(k=>delete selected.dataset[k]);
    applyAnimation(selected);recordKeyframe(selected);syncSequenceActionControls();renderTracks();renderTimelineAt(timelineTime);$("editor-status").textContent="Sequence cleared";
  });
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
  $("export-button").addEventListener("click",()=>{const out=make("svg",{xmlns:NS,viewBox:canvas.getAttribute("viewBox")||"0 0 480 480",width:480,height:480});const style=make("style");style.textContent="@keyframes live-pulse{50%{transform:scale(1.12)}}@keyframes live-float{50%{transform:translateY(-12px)}}@keyframes live-rotate{to{transform:rotate(360deg)}}@keyframes live-bounce{0%,100%{transform:translateY(0)}45%{transform:translateY(var(--anim-distance-negative,-12px))}}@keyframes live-shake{0%,100%{transform:translateX(0)}20%,60%{transform:translateX(var(--anim-distance-negative,-12px))}40%,80%{transform:translateX(var(--anim-distance,12px))}}@keyframes live-fade{0%,100%{opacity:1}50%{opacity:.12}}@keyframes live-swing{0%,100%{transform:rotate(0)}25%{transform:rotate(var(--anim-angle-negative,-12deg))}75%{transform:rotate(var(--anim-angle,12deg))}}@keyframes live-draw{to{stroke-dashoffset:0}}.anim-pulse,.anim-float,.anim-rotate,.anim-bounce,.anim-shake,.anim-swing{transform-box:fill-box;transform-origin:center}.anim-swing{transform-origin:top center}.anim-pulse{animation-name:live-pulse}.anim-float{animation-name:live-float}.anim-rotate{animation-name:live-rotate}.anim-bounce{animation-name:live-bounce}.anim-shake{animation-name:live-shake}.anim-fade{animation-name:live-fade}.anim-swing{animation-name:live-swing}.anim-draw{animation-name:live-draw}";out.append(style);shapes.forEach(s=>{const clone=s.cloneNode(true);clone.classList.remove("selected");clone.removeAttribute("data-live-geometry");clone.removeAttribute("data-timeline-hidden");if(clone.dataset.animation&&clone.dataset.animation!=="none"){const d=clone.dataset;clone.style.animationName="live-"+d.animation;clone.style.animationDuration=(d.duration||2)+"s";clone.style.animationDelay=(d.delay||0)+"s";clone.style.animationTimingFunction=d.easing||"ease-in-out";clone.style.animationIterationCount=d.repeat||"infinite";clone.style.animationDirection=d.direction||"normal";clone.style.setProperty("--anim-distance",(d.intensity||12)+"px");clone.style.setProperty("--anim-distance-negative","-"+(d.intensity||12)+"px");clone.style.setProperty("--anim-angle",(d.intensity||12)+"deg");clone.style.setProperty("--anim-angle-negative","-"+(d.intensity||12)+"deg");if(d.animation==="draw"){try{clone.style.setProperty("--draw-length",String(clone.getTotalLength()));clone.style.strokeDasharray="var(--draw-length)";clone.style.strokeDashoffset="var(--draw-length)";}catch{}}}const sequenceActions=(()=>{try{return JSON.parse(clone.dataset.sequenceActions||"[]");}catch{return[];}})();clone.removeAttribute("data-sequence-actions");clone.removeAttribute("data-sequence-base-transform");clone.removeAttribute("data-sequence-base-fill-opacity");clone.removeAttribute("data-sequence-base-dasharray");clone.removeAttribute("data-sequence-base-dashoffset");sequenceActions.forEach(action=>{const begin=Math.max(0,Number(action.startTime)||0)+"s",dur=Math.max(.05,Number(action.duration)||1)+"s";let animation=null;if(action.type==="draw"){let length=0;try{length=clone.getTotalLength();}catch{}if(length>0){clone.setAttribute("stroke-dasharray",String(length));clone.setAttribute("stroke-dashoffset",String(length));animation=make("animate",{attributeName:"stroke-dashoffset",from:length,to:0,begin,dur,fill:"freeze"});}}else if(action.type==="spin"){let box={x:0,y:0,width:0,height:0};try{box=clone.getBBox();}catch{}animation=make("animateTransform",{attributeName:"transform",type:"rotate",from:"0 "+(box.x+box.width/2)+" "+(box.y+box.height/2),to:"360 "+(box.x+box.width/2)+" "+(box.y+box.height/2),begin,dur,fill:"freeze",additive:"sum"});}else if(action.type==="recoil"){const amount=Math.max(0,Math.min(100,Number(action.amount)||12));animation=make("animateTransform",{attributeName:"transform",type:"translate",values:"0 0;"+amount+" "+(-amount*.25)+";0 0",keyTimes:"0;.5;1",begin,dur,fill:"remove",additive:"sum"});}else if(action.type==="pulse"){animation=make("animateTransform",{attributeName:"transform",type:"scale",values:"1;1.12;1",keyTimes:"0;.5;1",begin,dur,fill:"remove",additive:"sum"});}else if(action.type==="alarm-ring"){const amount=Math.max(0,Math.min(100,Number(action.amount)||12));let box={x:0,y:0,width:0,height:0};try{box=clone.getBBox();}catch{}const cx=box.x+box.width/2,cy=box.y+box.height/2;animation=make("animateTransform",{attributeName:"transform",type:"rotate",values:"0 "+cx+" "+cy+";"+(amount*.45)+" "+cx+" "+cy+";"+(amount*-.45)+" "+cx+" "+cy+";"+(amount*.35)+" "+cx+" "+cy+";"+(amount*-.35)+" "+cx+" "+cy+";0 "+cx+" "+cy,keyTimes:"0;.2;.4;.6;.8;1",begin,dur,fill:"remove",additive:"sum"});}else if(action.type==="coin-flip"){animation=make("animateTransform",{attributeName:"transform",type:"scale",values:"1 1;.08 1;1 1",keyTimes:"0;.5;1",begin,dur,fill:"remove",additive:"sum"});}if(animation)clone.append(animation);});out.append(clone);});const blob=new Blob([new XMLSerializer().serializeToString(out)],{type:"image/svg+xml"}),url=URL.createObjectURL(blob),a=document.createElement("a");a.href=url;a.download="live-icon.svg";a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);$("editor-status").textContent="Animated SVG exported";});
  updateCount();renderTracks();syncOutputs();setTool("none");updateViewBox();updateHistoryButtons();renderTimeline();
})();