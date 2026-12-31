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
  let handleDrag=null;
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
  function drawSelectionHandles(){
    selectionUI.replaceChildren();
    if(!selected)return;
    let b;try{b=selected.getBBox()}catch{return}
    const tag=selected.tagName.toLowerCase();
    const pad=tag==="line"?0:2,x=b.x-pad,y=b.y-pad,w=Math.max(1,b.width+pad*2),h=Math.max(1,b.height+pad*2);
    const addHandle=(cx,cy,name,color="#10131a")=>{
      const hover=make("circle",{cx,cy,r:11,fill:"#64748b","pointer-events":"none",opacity:0});
      const hit=make("circle",{cx,cy,r:18,fill:"transparent",stroke:"transparent","stroke-width":2,"pointer-events":"all","data-handle":name});
      const visible=make("circle",{cx,cy,r:6.2,fill:color,stroke:"#ffffff","stroke-width":1.8,"pointer-events":"none"});
      hit.addEventListener("pointerenter",()=>hover.setAttribute("opacity","0.55"));
      hit.addEventListener("pointerleave",()=>hover.setAttribute("opacity","0"));
      selectionUI.append(hover,visible,hit);
    };
    if(tag==="line"){
      addHandle(Number(selected.getAttribute("x1")),Number(selected.getAttribute("y1")),"line-start","#818CF8");
      addHandle(Number(selected.getAttribute("x2")),Number(selected.getAttribute("y2")),"line-end","#818CF8");
      return;
    }
    if(tag==="circle"){
      addHandle(Number(selected.getAttribute("cx"))+Number(selected.getAttribute("r")),Number(selected.getAttribute("cy")),"circle-radius","#10B981");
      return;
    }
    if(tag==="ellipse"){
      addHandle(Number(selected.getAttribute("cx"))+Number(selected.getAttribute("rx")),Number(selected.getAttribute("cy")),"ellipse-rx","#10B981");
      addHandle(Number(selected.getAttribute("cx")),Number(selected.getAttribute("cy"))+Number(selected.getAttribute("ry")),"ellipse-ry","#10B981");
      return;
    }
    selectionUI.append(make("rect",{x,y,width:w,height:h,fill:"none",stroke:"#64748b","stroke-width":1.1,"stroke-dasharray":"5 4","pointer-events":"none"}));
    const pts={nw:[x,y],n:[x+w/2,y],ne:[x+w,y],e:[x+w,y+h/2],se:[x+w,y+h],s:[x+w/2,y+h],sw:[x,y+h],w:[x,y+h/2]};
    for(const name of handleNames)addHandle(...pts[name],name);
    if(tag==="path"){
      const len=(()=>{try{return selected.getTotalLength()}catch{return 0}})();
      if(len>0){
        const p=selected.getPointAtLength(0),q=selected.getPointAtLength(len);
        addHandle(p.x,p.y,"path-start","#818CF8");addHandle(q.x,q.y,"path-end","#818CF8");
      }
    }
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
    else if(type==="curve")el=make("path",{...common,d:`M ${cx-60} ${cy} A 60 60 0 0 1 ${cx+60} ${cy}`});
    else if(type==="bezier")el=make("path",{...common,d:`M ${cx-60} ${cy+25} C ${cx-30} ${cy-55} ${cx+30} ${cy-55} ${cx+60} ${cy+25}`});
    else if(type==="ellipse-arc")el=make("path",{...common,d:`M ${cx-65} ${cy} A 65 38 0 0 1 ${cx+65} ${cy}`});
    else if(type==="path")el=make("path",{...common,d:`M ${cx-55} ${cy+30} L ${cx-20} ${cy-30} L ${cx+15} ${cy+25} L ${cx+55} ${cy-35}`});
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
    const handle=e.target.closest?.("[data-handle]");
    if(handle&&selected){e.preventDefault();e.stopPropagation();const b=selected.getBBox(),p=point(e);handleDrag={name:handle.dataset.handle,origin:p,box:b,tag:selected.tagName.toLowerCase(),attrs:[...selected.attributes].map(a=>[a.name,a.value])};snapshot();canvas.setPointerCapture(e.pointerId);return;}
    const hit=topShape(e.target);if(hit){selectShape(hit);return;}e.preventDefault();snapshot();start=point(e);canvas.setPointerCapture(e.pointerId);if(tool==="pen"||tool==="path"||tool==="cutout"){drawing=make("path",{...strokeAttrs(),d:"M"+start.x+" "+start.y});drawing._points=[start];}else{const attrs=strokeAttrs();drawing=make(tool==="circle"?"circle":tool==="ellipse"?"ellipse":tool==="polygon"?"polygon":tool==="line"?"line":tool==="rect"?"rect":"path",attrs);}layer.append(drawing);});
  canvas.addEventListener("pointermove",e=>{
    if(handleDrag&&selected){const p=point(e),d=handleDrag,dx=p.x-d.origin.x,dy=p.y-d.origin.y,tag=d.tag;
      if(d.name==="line-start"||d.name==="line-end"){
        const suffix=d.name==="line-start"?"1":"2";
        selected.setAttribute("x"+suffix,Number(selected.getAttribute("x"+suffix))+dx);
        selected.setAttribute("y"+suffix,Number(selected.getAttribute("y"+suffix))+dy);
      }else if(d.name==="circle-radius"){
        const cx=Number(selected.getAttribute("cx")),cy=Number(selected.getAttribute("cy"));
        selected.setAttribute("r",Math.max(2,Math.hypot(p.x-cx,p.y-cy)));
      }else if(d.name==="ellipse-rx"){
        selected.setAttribute("rx",Math.max(2,Math.abs(p.x-Number(selected.getAttribute("cx")))));
      }else if(d.name==="ellipse-ry"){
        selected.setAttribute("ry",Math.max(2,Math.abs(p.y-Number(selected.getAttribute("cy")))));
      }else if(d.name==="path-start"||d.name==="path-end"){
        const total=(()=>{try{return selected.getTotalLength()}catch{return 0}})();
        if(total>0){
          const length=d.name==="path-start"?0:total,pt=selected.getPointAtLength(length);
          const oldD=selected.getAttribute("d"),sx=dx,sy=dy;
          selected.setAttribute("transform",`translate(${sx} ${sy})`);
          if(!oldD)selected.removeAttribute("transform");
        }
      }else{
        let x=d.box.x,y=d.box.y,w=d.box.width,h=d.box.height;
        if(d.name.includes("w")){x+=dx;w-=dx;}if(d.name.includes("e"))w+=dx;if(d.name.includes("n")){y+=dy;h-=dy;}if(d.name.includes("s"))h+=dy;
        w=Math.max(4,w);h=Math.max(4,h);
        if(tag==="rect"){selected.setAttribute("x",x);selected.setAttribute("y",y);selected.setAttribute("width",w);selected.setAttribute("height",h);}
        else if(tag==="polygon"){selected.setAttribute("points",polygonPoints(x+w/2,y+h/2,w/2,h/2,selected.dataset.sides||5));}
        else {const ox=d.box.x,oy=d.box.y,sx=w/Math.max(1,d.box.width),sy=h/Math.max(1,d.box.height);selected.setAttribute("transform",`translate(${x-ox} ${y-oy}) scale(${sx} ${sy}) translate(${-ox} ${-oy})`);}
      }
      drawSelectionHandles();return;
    }
    if(!drawing||!start)return;const p=point(e);if(tool==="pen"||tool==="path"||tool==="cutout"){drawing._points.push(p);drawing.setAttribute("d",drawPointPath(drawing._points));return;}const x=Math.min(start.x,p.x),y=Math.min(start.y,p.y),w=Math.abs(start.x-p.x),h=Math.abs(start.y-p.y);if(tool==="rect"){drawing.setAttribute("x",x);drawing.setAttribute("y",y);drawing.setAttribute("width",w);drawing.setAttribute("height",h);}else if(tool==="circle"){drawing.setAttribute("cx",(start.x+p.x)/2);drawing.setAttribute("cy",(start.y+p.y)/2);drawing.setAttribute("r",Math.min(w,h)/2);}else if(tool==="ellipse"){drawing.setAttribute("cx",(start.x+p.x)/2);drawing.setAttribute("cy",(start.y+p.y)/2);drawing.setAttribute("rx",w/2);drawing.setAttribute("ry",h/2);}else if(tool==="polygon"){drawing.setAttribute("points",polygonPoints((start.x+p.x)/2,(start.y+p.y)/2,w/2,h/2,Number(inspector.sides.value)||5));drawing.dataset.sides=String(Number(inspector.sides.value)||5);}else if(tool==="line"){drawing.setAttribute("x1",start.x);drawing.setAttribute("y1",start.y);drawing.setAttribute("x2",p.x);drawing.setAttribute("y2",p.y);}else if(tool==="curve"){const radius=Math.max(1,Math.min(w,h)/2),cx=(start.x+p.x)/2,cy=(start.y+p.y)/2;drawing.setAttribute("d",`M ${cx-radius} ${cy} A ${radius} ${radius} 0 0 1 ${cx+radius} ${cy}`);}else if(tool==="ellipse-arc"){const rx=Math.max(1,w/2),ry=Math.max(1,h/2),cy=(start.y+p.y)/2;drawing.setAttribute("d",`M ${start.x} ${cy} A ${rx} ${ry} 0 0 1 ${p.x} ${cy}`);}else if(tool==="bezier"){drawing.setAttribute("d",`M ${start.x} ${start.y} C ${start.x} ${p.y} ${p.x} ${start.y} ${p.x} ${p.y}`);}else{drawing._points=[start,p];drawing.setAttribute("d",drawPointPath(drawing._points));}});
  function finish(){if(handleDrag){handleDrag=null;drawSelectionHandles();$("editor-status").textContent="Shape resized";return;}if(!drawing)return;const el=drawing;drawing=null;start=null;delete el._points;let box;try{box=el.getBBox();}catch{box={width:0,height:0};}if(box.width<2&&box.height<2){el.remove();return;}register(el,tool==="bezier"?"Bezier Curve "+(++sequence):tool==="ellipse-arc"?"Ellipse Arc "+(++sequence):tool[0].toUpperCase()+tool.slice(1)+" "+(++sequence));selectShape(el);updateCount();$("editor-status").textContent="Unsaved changes";}
  canvas.addEventListener("pointerup",finish);canvas.addEventListener("pointercancel",finish);
  ["safe-area-toggle","guidelines-toggle","grid-point-toggle"].forEach(id=>$(id).addEventListener("change",drawGuides));drawGuides();
  $("delete-button").addEventListener("click",()=>{if(!selected)return;snapshot();const i=shapes.indexOf(selected);if(i>=0)shapes.splice(i,1);selected.remove();selectShape(null);updateCount();$("editor-status").textContent="Object deleted";});
  $("clear-button").addEventListener("click",()=>{snapshot();shapes.splice(0).forEach(s=>s.remove());selectShape(null);updateCount();$("editor-status").textContent="Canvas cleared";});
  $("fit-button").addEventListener("click",()=>{canvas.setAttribute("viewBox","0 0 480 480");$("editor-status").textContent="View reset";});
  $("preview-button").addEventListener("click",()=>{previewing=!previewing;shapes.forEach(el=>el.style.animationPlayState=previewing?"running":"paused");$("preview-button").textContent=previewing?"Ⅱ Pause":"▶ Preview";});
  $("svg-import").addEventListener("change",async e=>{const file=e.target.files&&e.target.files[0];if(!file)return;try{const source=await file.text();if(source.length>2_000_000)throw new Error("SVG is larger than the 2 MB import limit.");const doc=new DOMParser().parseFromString(source,"image/svg+xml");if(doc.querySelector("parsererror"))throw new Error("The file is not valid SVG.");const root=doc.documentElement;if(root.localName!=="svg")throw new Error("The file does not contain an SVG root.");const clean=node=>{if(node.nodeType!==1)return null;const tag=node.localName.toLowerCase();if(!allowed.has(tag))return null;const out=make(tag);for(const attr of [...node.attributes]){const n=attr.name.toLowerCase(),v=attr.value;if(n.startsWith("on")||n==="style"&&/url\s*\(/i.test(v)||/javascript:|https?:\/\//i.test(v)&&/(href|url|src)/i.test(n))continue;if(["id","class","d","x","y","x1","x2","y1","y2","cx","cy","r","rx","ry","width","height","points","fill","fill-rule","stroke","stroke-width","stroke-linecap","stroke-linejoin","stroke-dasharray","stroke-dashoffset","opacity","transform","viewBox","preserveAspectRatio","xmlns"].includes(n)||n.startsWith("data-"))out.setAttribute(attr.name,v);}for(const child of [...node.children]){const copied=clean(child);if(copied)out.append(copied);}return out;};const imported=[...root.children].map(clean).filter(Boolean);if(!imported.length)throw new Error("No supported SVG vector elements were found.");snapshot();imported.forEach((el,i)=>{register(el,"Imported "+(i+1));layer.append(el);});updateCount();selectShape(imported[0]);$("editor-status").textContent="SVG imported";}catch(err){$("editor-status").textContent=err.message||"SVG import failed";}finally{e.target.value="";}});
  $("export-button").addEventListener("click",()=>{const out=make("svg",{xmlns:NS,viewBox:canvas.getAttribute("viewBox")||"0 0 480 480",width:480,height:480});const style=make("style");style.textContent="@keyframes live-pulse{50%{transform:scale(1.12)}}@keyframes live-float{50%{transform:translateY(-12px)}}@keyframes live-rotate{to{transform:rotate(360deg)}}@keyframes live-bounce{0%,100%{transform:translateY(0)}45%{transform:translateY(calc(var(--anim-distance,12px)*-1))}}@keyframes live-shake{0%,100%{transform:translateX(0)}20%,60%{transform:translateX(calc(var(--anim-distance,12px)*-1))}40%,80%{transform:translateX(var(--anim-distance,12px))}}@keyframes live-fade{0%,100%{opacity:1}50%{opacity:.12}}@keyframes live-swing{0%,100%{transform:rotate(0)}25%{transform:rotate(calc(var(--anim-angle,12deg)*-1))}75%{transform:rotate(var(--anim-angle,12deg))}}@keyframes live-draw{to{stroke-dashoffset:0}}.anim-pulse,.anim-float,.anim-rotate,.anim-bounce,.anim-shake,.anim-swing{transform-box:fill-box;transform-origin:center}.anim-pulse{animation-name:live-pulse}.anim-float{animation-name:live-float}.anim-rotate{animation-name:live-rotate}.anim-bounce{animation-name:live-bounce}.anim-shake{animation-name:live-shake}.anim-fade{animation-name:live-fade}.anim-swing{animation-name:live-swing}.anim-draw{animation-name:live-draw}";out.append(style);shapes.forEach(s=>{const clone=s.cloneNode(true);clone.classList.remove("selected");if(clone.dataset.animation&&clone.dataset.animation!=="none"){const d=clone.dataset;clone.style.animationName="live-"+d.animation;clone.style.animationDuration=(d.duration||2)+"s";clone.style.animationDelay=(d.delay||0)+"s";clone.style.animationTimingFunction=d.easing||"ease-in-out";clone.style.animationIterationCount=d.repeat||"infinite";clone.style.animationDirection=d.direction||"normal";clone.style.setProperty("--anim-distance",(d.intensity||12)+"px");clone.style.setProperty("--anim-angle",(d.intensity||12)+"deg");if(d.animation==="draw"){try{clone.style.setProperty("--draw-length",String(clone.getTotalLength()));clone.style.strokeDasharray="var(--draw-length)";clone.style.strokeDashoffset="var(--draw-length)";}catch{}}}out.append(clone);});const blob=new Blob([new XMLSerializer().serializeToString(out)],{type:"image/svg+xml"}),url=URL.createObjectURL(blob),a=document.createElement("a");a.href=url;a.download="live-icon.svg";a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);$("editor-status").textContent="Animated SVG exported";});
  updateCount();renderTracks();syncOutputs();setTool("polygon");
})();