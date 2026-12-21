/* Site tab: the project's ground as a 2D map and a 3D topo, with every mapped due-diligence item on it.
   Data comes from data/starter-valley-site.js (built by tools/make-site-data.py). Grid units are game metres
   (x east, z south); everything shown to people is in real survey feet. Clicking a feature lists the hub findings
   and conflicts behind it; clicking one of those opens it in the details drawer (handled by app.js through data-f).
   Fictional project. Not for construction or professional use. */
(function(){
"use strict";
var st={view:"map",shade:"elev",flood:"bfe100",exag:2,layers:{contours:1,flood:1,water:1,easement:1,boring:1,tree:1,esa:1,utility:1,conflict:1}};
var sel=null, three=null, ctxApp=null, SITE=null, focusId=null;
var KINDS=[["contours","Contours"],["flood","Floodplain"],["water","Water and wetlands"],["easement","Easements"],["boring","Borings"],["tree","Protected trees"],["esa","Phase I ESA items"],["utility","Utilities"],["conflict","Conflicts"]];

/* ---------- units ---------- */
function cv(){return SITE.convert;}
function ftOf(m){return m*cv().realScale*cv().ftPerM;}
function elevFt(y){return cv().elevBaseFt+ftOf(y);}
function northing(z){return cv().north0-ftOf(z);}
function easting(x){return cv().east0+ftOf(x);}
function n2(v){return v.toLocaleString("en-US",{minimumFractionDigits:2,maximumFractionDigits:2});}

/* ---------- grid lookups ---------- */
function gi(x,z){var g=SITE.grid;return {i:Math.round((x-g.originX)/g.cell),j:Math.round((z-g.originZ)/g.cell)};}
function cellAt(x,z){var g=SITE.grid,c=gi(x,z);if(c.i<0||c.j<0||c.i>=g.cols||c.j>=g.rows)return null;
  return {y:SITE.elev[c.j][c.i],w:SITE.water[c.j][c.i],s:SITE.soilCodes[+SITE.soils[c.j][c.i]]};}
var WATER_NAME={R:"River channel",P:"Isolated pond",W:"Wetland fringe","1":"100-year floodplain","5":"500-year floodplain only",".":"Outside the floodplain"};

/* ---------- colours (all from the CSS variables in styles.css) ---------- */
function css(n){return getComputedStyle(document.documentElement).getPropertyValue(n).trim();}
function rgb(c){var d=document.createElement("canvas").getContext("2d");d.fillStyle=c;var h=d.fillStyle;
  if(h[0]==="#")return [parseInt(h.slice(1,3),16),parseInt(h.slice(3,5),16),parseInt(h.slice(5,7),16)];
  var m=h.match(/[\d.]+/g);return m?[+m[0],+m[1],+m[2]]:[128,128,128];}
function mix(a,b,t){return [a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,a[2]+(b[2]-a[2])*t];}
function palette(){return {t:[rgb(css("--terrain1")),rgb(css("--terrain2")),rgb(css("--terrain3")),rgb(css("--terrain4"))],
  water:rgb(css("--water")),ok:rgb(css("--ok")),red:rgb(css("--red")),amber:rgb(css("--amber")),text:css("--text"),muted:css("--muted"),
  soil:[rgb(css("--soil1")),rgb(css("--soil2")),rgb(css("--soil3")),rgb(css("--soil4")),rgb(css("--soil5"))],
  kind:{easement:css("--amber"),boring:css("--steel2"),tree:css("--ok"),esa:css("--red"),utility:css("--water"),corner:css("--text")}};}

function ramp(P,t){t=Math.max(0,Math.min(1,t));var k=t*3,i=Math.min(2,Math.floor(k));return mix(P.t[i],P.t[i+1],k-i);}
/* colour of one grid cell for the chosen shading, before hillshade */
function cellColour(P,j,i){
  var y=SITE.elev[j][i],w=SITE.water[j][i],lo=-5,hi=16;
  if(st.shade==="soils") return P.soil[+SITE.soils[j][i]%P.soil.length];
  if(st.shade==="flood"){if(w==="R"||w==="P")return P.water;if(w==="W")return P.ok;if(w==="1")return mix(P.water,[255,255,255],.45);if(w==="5")return mix(P.water,[255,255,255],.75);return mix(P.t[2],[255,255,255],.3);}
  var c=ramp(P,(y-lo)/(hi-lo));
  if(st.layers.water&&(w==="R"||w==="P"))c=mix(c,P.water,.75);
  else if(st.layers.water&&w==="W")c=mix(c,P.ok,.55);
  return c;
}
function shadeAt(j,i){var g=SITE.grid,E=SITE.elev,a=E[j][Math.max(0,i-1)],b=E[j][Math.min(g.cols-1,i+1)],c=E[Math.max(0,j-1)][i],d=E[Math.min(g.rows-1,j+1)][i];
  var dx=(b-a)/(2*g.cell),dz=(d-c)/(2*g.cell);return Math.max(.55,Math.min(1.15,1-(dx*.9+dz*.6)*1.6));}

/* ---------- panel ---------- */
function featById(id){return SITE.features.find(function(f){return f.id===id;});}
function confsFor(f){var S=ctxApp.S;return S.conflicts.filter(function(c){return f.findings.indexOf(c.a)>=0||f.findings.indexOf(c.b)>=0||SITE.conflictPins.some(function(p){return p.conflict===c.id&&p.at===f.id;});});}
function panelHTML(){
  var esc=ctxApp.esc,pip=ctxApp.pip,F=ctxApp.F;
  if(!sel) return '<h3>Pick something on the map</h3><p class="hint">Click a boring, tree, easement, ESA item, utility or red conflict pin to see what the reports say about it and which findings it backs. Hover the map for coordinates, elevation, flood zone and soil.</p>'+legendHTML();
  if(sel.pin){var c=ctxApp.S.conflicts.find(function(x){return x.id===sel.pin;});var f0=featById(SITE.conflictPins.find(function(p){return p.conflict===sel.pin;}).at);
    return '<span class="id">'+esc(c.id)+'</span><h3>'+esc(c.title)+'</h3><p>'+esc(c.note)+'</p><p>'+pip(c.sev)+' '+pip(c.st)+'</p><p class="hint">Pinned at '+esc(f0.label)+'.</p>'+
      '<div class="links">'+[c.a,c.b].map(function(id){var f=F(id);return f?'<div><a data-f="'+f.id+'">'+f.id+'</a> '+esc(f.text)+'</div>':'';}).join("")+'</div><p><a class="ref" data-gotab="conflicts">Open the Conflicts tab</a></p>';}
  var f=sel,cl=cellAt(f.x,f.z),cs=confsFor(f);
  var h='<span class="id">'+esc(f.id)+'</span><h3>'+esc(f.label)+'</h3><p>'+esc(f.detail)+'</p>';
  if(cl&&!f.line) h+='<dl class="kv"><dt>Northing</dt><dd class="lcdfont">'+n2(northing(f.z))+' ft</dd><dt>Easting</dt><dd class="lcdfont">'+n2(easting(f.x))+' ft</dd><dt>Ground</dt><dd class="lcdfont">'+n2(elevFt(cl.y))+' ft</dd><dt>Flood zone</dt><dd>'+esc(WATER_NAME[cl.w]||"")+'</dd></dl>';
  h+='<h4>Findings</h4>'+(f.findings.length?'<div class="links">'+f.findings.map(function(id){var x=F(id);return x?'<div>'+pip(x.st)+' <a data-f="'+x.id+'">'+x.id+'</a> '+esc(x.text)+'</div>':'';}).join("")+'</div>':'<p class="hint">No hub finding cites this item yet.</p>');
  if(cs.length) h+='<h4>Conflicts</h4><div class="links">'+cs.map(function(c){return '<div>'+pip(c.st)+' <a data-gotab="conflicts">'+c.id+' '+esc(c.title)+'</a></div>';}).join("")+'</div>';
  return h;
}
function legendHTML(){
  var P=palette(),sw=function(c,l){return '<span class="lg"><i style="background:rgb('+c.map(Math.round).join(",")+')"></i>'+l+'</span>';};
  if(st.shade==="soils") return '<h4>Soils</h4><div class="legend">'+SITE.soilCodes.map(function(code,k){var u=SITE.soilUnits.find(function(x){return x.symbol===code;});return sw(P.soil[k%P.soil.length],code+(u?" ("+u.name.split(",")[0]+", HSG "+u.hsg+")":""));}).join("")+'</div>';
  if(st.shade==="flood") return '<h4>Flood zones</h4><div class="legend">'+sw(P.water,"River and pond")+sw(P.ok,"Wetland fringe")+sw(mix(P.water,[255,255,255],.45),"100-year floodplain ("+SITE.areas.floodplain100+" ac)")+sw(mix(P.water,[255,255,255],.75),"500-year only")+'</div>';
  return '<h4>Ground elevation</h4><div class="legend">'+[0,1/3,2/3,1].map(function(t){return sw(ramp(P,t),n2(elevFt(-5+21*t)).replace(/\.\d+$/,"")+" ft");}).join("")+'</div><p class="hint">Contours every 2 ft, heavier every 10 ft.</p>';
}
function refreshPanel(){var p=document.getElementById("sitePanel");if(p)p.innerHTML=panelHTML();}

/* ---------- 2D map ---------- */
function drawMap(){
  var cvs=document.getElementById("siteMap");if(!cvs)return;
  var P=palette(),g=SITE.grid,W=cvs.clientWidth,dpr=window.devicePixelRatio||1;cvs.width=W*dpr;cvs.height=W*dpr;
  var c=cvs.getContext("2d");c.setTransform(dpr,0,0,dpr,0,0);
  var span=(g.cols-1)*g.cell,pad=36,sc=(W-2*pad)/span,X=function(x){return pad+(x-g.originX)*sc;},Z=function(z){return pad+(z-g.originZ)*sc;};
  // base raster: one pixel per grid point, smoothed up to size
  var img=document.createElement("canvas");img.width=g.cols;img.height=g.rows;var ix=img.getContext("2d"),id=ix.createImageData(g.cols,g.rows);
  for(var j=0;j<g.rows;j++)for(var i=0;i<g.cols;i++){var col=cellColour(P,j,i),s=st.shade==="elev"?shadeAt(j,i):1,k=(j*g.cols+i)*4;id.data[k]=col[0]*s;id.data[k+1]=col[1]*s;id.data[k+2]=col[2]*s;id.data[k+3]=255;}
  ix.putImageData(id,0,0);c.imageSmoothingEnabled=true;c.drawImage(img,X(g.originX)-sc*g.cell/2,Z(g.originZ)-sc*g.cell/2,g.cols*g.cell*sc,g.rows*g.cell*sc);
  // floodplain outline: edge of cells in the 100-year floodplain
  if(st.layers.flood){c.strokeStyle=css("--water");c.lineWidth=2;c.setLineDash([6,4]);contour(c,X,Z,function(j,i){var w=SITE.water[j][i];return w==="."||w==="5"?0:1;},[.5]);c.setLineDash([]);}
  // contours, 2 ft apart (in game metres), heavier every 10 ft
  if(st.layers.contours){var lv=[],lvB=[];for(var f=Math.ceil((elevFt(-5))/2)*2;f<elevFt(17);f+=2){var yy=(f-cv().elevBaseFt)/(cv().realScale*cv().ftPerM);(f%10===0?lvB:lv).push(yy);}
    c.strokeStyle="rgba(0,0,0,.28)";c.lineWidth=.7;contour(c,X,Z,function(j,i){return SITE.elev[j][i];},lv);
    c.strokeStyle="rgba(0,0,0,.55)";c.lineWidth=1.3;contour(c,X,Z,function(j,i){return SITE.elev[j][i];},lvB);}
  // boundary
  c.strokeStyle=P.text;c.lineWidth=2.5;c.setLineDash([18,4,4,4]);c.strokeRect(X(-80),Z(-80),160*sc,160*sc);c.setLineDash([]);
  // easements and lines
  c.save();c.beginPath();c.rect(X(-80),Z(-80),160*sc,160*sc);c.clip(); // easements stop at the property line
  SITE.features.forEach(function(f){if(!f.line||!on(f)||f.kind!=="easement")return;c.strokeStyle=P.kind[f.kind]||P.text;c.globalAlpha=f.width?.35:1;c.lineWidth=f.width?Math.max(3,f.width*sc):3;c.beginPath();c.moveTo(X(f.line[0][0]),Z(f.line[0][1]));f.line.slice(1).forEach(function(p){c.lineTo(X(p[0]),Z(p[1]));});c.stroke();c.globalAlpha=1;
    if(f.width){c.lineWidth=1;c.setLineDash([5,3]);c.stroke();c.setLineDash([]);}});
  c.restore();
  SITE.features.forEach(function(f){if(!f.line||!on(f)||f.kind==="easement")return;c.strokeStyle=P.kind[f.kind]||P.text;c.lineWidth=3;c.beginPath();c.moveTo(X(f.line[0][0]),Z(f.line[0][1]));f.line.slice(1).forEach(function(p){c.lineTo(X(p[0]),Z(p[1]));});c.stroke();});
  // point features
  SITE.features.forEach(function(f){if(f.line||!on(f))return;var x=X(f.x),z=Z(f.z),r=f.kind==="tree"?(f.status==="heritage"?7:4.5):5.5;
    c.fillStyle=P.kind[f.kind]||P.text;c.strokeStyle="#000";c.lineWidth=1;c.beginPath();
    if(f.kind==="boring"){c.arc(x,z,r,0,7);c.fill();c.stroke();c.beginPath();c.moveTo(x-r,z);c.lineTo(x+r,z);c.moveTo(x,z-r);c.lineTo(x,z+r);c.stroke();}
    else if(f.kind==="esa"){c.moveTo(x,z-r-1);c.lineTo(x+r+1,z+r);c.lineTo(x-r-1,z+r);c.closePath();c.fill();c.stroke();}
    else if(f.kind==="corner"){c.rect(x-3.5,z-3.5,7,7);c.fill();}
    else {c.arc(x,z,r,0,7);c.fill();c.stroke();}
    if(sel&&sel.id===f.id){c.strokeStyle=P.text;c.lineWidth=2.5;c.beginPath();c.arc(x,z,r+5,0,7);c.stroke();}
    if(f.kind!=="tree"||f.status==="heritage"){c.fillStyle=P.text;c.font="600 11px 'Chakra Petch',sans-serif";c.fillText(f.label.split(" ")[0],x+r+3,z-r);}});
  // conflict pins
  if(st.layers.conflict){var seen={};SITE.conflictPins.forEach(function(p){var key=p.x+","+p.z,n=seen[key]=(seen[key]||0)+1,x=X(p.x)+(n-1)*16,z=Math.max(10,Z(p.z)-16);
    var cf=ctxApp.S.conflicts.find(function(q){return q.id===p.conflict;}),open=cf&&cf.st!=="resolved";
    c.fillStyle=open?css("--red"):css("--ok");c.beginPath();c.arc(x,z,8,0,7);c.fill();c.fillStyle="#fff";c.font="700 9px 'Share Tech Mono',monospace";c.textAlign="center";c.fillText(p.conflict.slice(1),x,z+3);c.textAlign="start";
    if(sel&&sel.pin===p.conflict){c.strokeStyle=P.text;c.lineWidth=2;c.beginPath();c.arc(x,z,11,0,7);c.stroke();}
    p._px=[x,z];});}
  // north arrow and scale
  c.fillStyle=P.text;c.font="700 12px 'Chakra Petch',sans-serif";c.fillText("N",W-pad-4,pad+12);c.beginPath();c.moveTo(W-pad,pad+16);c.lineTo(W-pad-5,pad+30);c.lineTo(W-pad+5,pad+30);c.fill();
  var ft100=100/(cv().realScale*cv().ftPerM)*sc;c.fillRect(pad,W-pad+8,ft100,3);c.font="11px 'Chakra Petch',sans-serif";c.fillText("100 ft",pad+ft100+6,W-pad+13);
  cvs._map={X:X,Z:Z,sc:sc,pad:pad};
}
function on(f){return st.layers[f.kind]!==0&&(f.kind==="corner"||st.layers[f.kind]);}
/* marching squares: draws the level lines of field v over the grid */
function contour(c,X,Z,v,levels){var g=SITE.grid;c.beginPath();
  levels.forEach(function(L){for(var j=0;j<g.rows-1;j++)for(var i=0;i<g.cols-1;i++){
    var a=v(j,i),b=v(j,i+1),d=v(j+1,i),e=v(j+1,i+1),pts=[];
    var x0=g.originX+i*g.cell,z0=g.originZ+j*g.cell,s=g.cell;
    if((a<L)!==(b<L))pts.push([x0+s*(L-a)/(b-a),z0]);
    if((b<L)!==(e<L))pts.push([x0+s,z0+s*(L-b)/(e-b)]);
    if((d<L)!==(e<L))pts.push([x0+s*(L-d)/(e-d),z0+s]);
    if((a<L)!==(d<L))pts.push([x0,z0+s*(L-a)/(d-a)]);
    if(pts.length>=2){c.moveTo(X(pts[0][0]),Z(pts[0][1]));c.lineTo(X(pts[1][0]),Z(pts[1][1]));}
    if(pts.length===4){c.moveTo(X(pts[2][0]),Z(pts[2][1]));c.lineTo(X(pts[3][0]),Z(pts[3][1]));}}});
  c.stroke();}
function mapHit(ev){var cvs=ev.currentTarget,m=cvs._map,r=cvs.getBoundingClientRect(),px=ev.clientX-r.left,pz=ev.clientY-r.top,g=SITE.grid;
  var best=null,bd=14;
  if(st.layers.conflict)SITE.conflictPins.forEach(function(p){if(!p._px)return;var d=Math.hypot(p._px[0]-px,p._px[1]-pz);if(d<bd){bd=d;best={pin:p.conflict};}});
  SITE.features.forEach(function(f){if(!on(f))return;var d;
    if(f.line){var a=f.line[0],b=f.line[f.line.length-1],ax=m.X(a[0]),az=m.Z(a[1]),bx=m.X(b[0]),bz=m.Z(b[1]),L=Math.hypot(bx-ax,bz-az)||1,t=Math.max(0,Math.min(1,((px-ax)*(bx-ax)+(pz-az)*(bz-az))/(L*L)));d=Math.hypot(ax+t*(bx-ax)-px,az+t*(bz-az)-pz)+4;}
    else d=Math.hypot(m.X(f.x)-px,m.Z(f.z)-pz);
    if(d<bd){bd=d;best=f;}});
  return {hit:best,x:g.originX+(px-m.pad)/m.sc,z:g.originZ+(pz-m.pad)/m.sc};}

/* ---------- 3D topo (three.js, loaded on first use) ---------- */
function loadScript(src){return new Promise(function(ok,no){var s=document.createElement("script");s.src=src;s.onload=ok;s.onerror=no;document.head.appendChild(s);});}
function ensureThree(){if(window.THREE&&window.THREE.OrbitControls)return Promise.resolve();
  return loadScript("https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js").then(function(){return loadScript("https://cdn.jsdelivr.net/npm/three@0.128.0/examples/js/controls/OrbitControls.js");});}
function dispose3D(){if(!three)return;three.ro.disconnect();three.controls.dispose();three.renderer.dispose();three.scene.traverse(function(o){if(o.geometry)o.geometry.dispose();if(o.material)o.material.dispose();});three=null;}
function build3D(){
  var host=document.getElementById("site3d");if(!host)return;
  host.innerHTML='<p class="hint" style="padding:12px">Loading the 3D view…</p>';
  ensureThree().then(function(){
    if(!document.getElementById("site3d"))return;
    var T=window.THREE,P=palette(),g=SITE.grid,cam0=three&&three.camState;dispose3D();host.innerHTML="";
    var W=host.clientWidth,H=Math.max(320,Math.round(W*.7));
    var renderer=new T.WebGLRenderer({antialias:true});renderer.setPixelRatio(Math.min(2,window.devicePixelRatio||1));renderer.setSize(W,H);host.appendChild(renderer.domElement);
    var scene=new T.Scene();scene.background=new T.Color(css("--well")||"#141517");
    var camera=new T.PerspectiveCamera(40,W/H,1,2000);camera.position.set(cam0?cam0[0]:125,cam0?cam0[1]:130,cam0?cam0[2]:170);
    var controls=new T.OrbitControls(camera,renderer.domElement);controls.target.set(0,0,0);controls.maxPolarAngle=Math.PI*.49;
    scene.add(new T.HemisphereLight(0xffffff,0x444444,.75));var sun=new T.DirectionalLight(0xffffff,.65);sun.position.set(-120,200,-80);scene.add(sun);
    // terrain: one vertex per grid point, coloured like the map
    var geo=new T.PlaneGeometry((g.cols-1)*g.cell,(g.rows-1)*g.cell,g.cols-1,g.rows-1);geo.rotateX(-Math.PI/2);
    var pos=geo.attributes.position,cols=new Float32Array(pos.count*3);
    for(var k=0;k<pos.count;k++){var i=k%g.cols,j=Math.floor(k/g.cols);pos.setY(k,SITE.elev[j][i]*st.exag);var cl=cellColour(P,j,i);cols[k*3]=cl[0]/255;cols[k*3+1]=cl[1]/255;cols[k*3+2]=cl[2]/255;}
    geo.setAttribute("color",new T.BufferAttribute(cols,3));geo.computeVertexNormals();
    var ground=new T.Mesh(geo,new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide}));scene.add(ground);
    // the water level the person picked, as a sheet: whatever sits under it would flood
    if(st.flood!=="off"){
      // water sheet only over the cells the floodplain study puts under that level (not every low spot on the site)
      var lvl=SITE.levels[st.flood]*st.exag,codes={normal:"RP",bfe100:"RPW1",wse500:"RPW15"}[st.flood],v=[],h=g.cell/2;
      for(var j=0;j<g.rows;j++)for(var i=0;i<g.cols;i++){if(codes.indexOf(SITE.water[j][i])<0)continue;
        var x=g.originX+i*g.cell,z=g.originZ+j*g.cell;v.push(x-h,lvl,z-h, x-h,lvl,z+h, x+h,lvl,z+h, x-h,lvl,z-h, x+h,lvl,z+h, x+h,lvl,z-h);}
      var wg=new T.BufferGeometry();wg.setAttribute("position",new T.Float32BufferAttribute(v,3));wg.computeVertexNormals();
      scene.add(new T.Mesh(wg,new T.MeshLambertMaterial({color:new T.Color(css("--water")),transparent:true,opacity:.55,depthWrite:false,side:T.DoubleSide})));}
    // pins for features and conflicts
    var pickables=[],pinH=10;
    function pin(x,z,color,data,h,r){var y=(cellAt(x,z)||{y:0}).y*st.exag;var m=new T.Mesh(new T.CylinderGeometry(.25,.25,h,6),new T.MeshBasicMaterial({color:color}));m.position.set(x,y+h/2,z);scene.add(m);
      var b=new T.Mesh(new T.SphereGeometry(r,14,10),new T.MeshLambertMaterial({color:color}));b.position.set(x,y+h,z);b.userData=data;scene.add(b);pickables.push(b);}
    SITE.features.forEach(function(f){if(!on(f)||f.kind==="corner")return;
      if(f.line){var a=f.line[0],b=f.line[f.line.length-1],pts=[];for(var t=0;t<=20;t++){var x=a[0]+(b[0]-a[0])*t/20,z=a[1]+(b[1]-a[1])*t/20;pts.push(new T.Vector3(x,((cellAt(x,z)||{y:0}).y)*st.exag+.6,z));}
        var ln=new T.Line(new T.BufferGeometry().setFromPoints(pts),new T.LineBasicMaterial({color:new T.Color(P.kind[f.kind]||P.text)}));scene.add(ln);
        var mid=pts[10];pin(mid.x,mid.z,new T.Color(P.kind[f.kind]||P.text),{f:f.id},pinH*.6,1.4);return;}
      pin(f.x,f.z,new T.Color(P.kind[f.kind]||P.text),{f:f.id},f.kind==="tree"?6:pinH,f.kind==="tree"&&f.status!=="heritage"?1:1.7);});
    if(st.layers.conflict)SITE.conflictPins.forEach(function(p,n){pin(p.x+(n%2)*2,p.z,new T.Color(css("--red")),{pin:p.conflict},pinH*1.8,2.2);});
    // boundary
    var bp=[[-80,-80],[80,-80],[80,80],[-80,80],[-80,-80]],bpts=[];bp.forEach(function(p,ix){if(!ix)return;var q=bp[ix-1];for(var t=0;t<=16;t++){var x=q[0]+(p[0]-q[0])*t/16,z=q[1]+(p[1]-q[1])*t/16;bpts.push(new T.Vector3(x,((cellAt(x,z)||{y:0}).y)*st.exag+.4,z));}});
    scene.add(new T.Line(new T.BufferGeometry().setFromPoints(bpts),new T.LineBasicMaterial({color:new T.Color(P.text)})));
    var draw=function(){renderer.render(scene,camera);};controls.addEventListener("change",function(){three&&(three.camState=[camera.position.x,camera.position.y,camera.position.z]);draw();});
    var ray=new T.Raycaster(),mouse=new T.Vector2(),down=null;
    renderer.domElement.addEventListener("pointerdown",function(e){down=[e.clientX,e.clientY];});
    renderer.domElement.addEventListener("pointerup",function(e){if(!down||Math.hypot(e.clientX-down[0],e.clientY-down[1])>4)return;var r=renderer.domElement.getBoundingClientRect();
      mouse.set((e.clientX-r.left)/r.width*2-1,-(e.clientY-r.top)/r.height*2+1);ray.setFromCamera(mouse,camera);var hit=ray.intersectObjects(pickables)[0];
      if(hit){var d=hit.object.userData;sel=d.pin?{pin:d.pin}:featById(d.f);refreshPanel();}});
    var ro=new ResizeObserver(function(){var w=host.clientWidth;if(!w)return;var h=Math.max(320,Math.round(w*.7));renderer.setSize(w,h);camera.aspect=w/h;camera.updateProjectionMatrix();draw();});ro.observe(host);
    three={renderer:renderer,scene:scene,controls:controls,ro:ro,camState:cam0||[camera.position.x,camera.position.y,camera.position.z]};draw();
  }).catch(function(){var h=document.getElementById("site3d");if(h)h.innerHTML='<p class="hint" style="padding:12px">The 3D view needs the three.js library from the internet, and it could not load. The 2D map still works.</p>';});
}

/* ---------- tab ---------- */
function html(ctx){
  ctxApp=ctx;SITE=ctx.site;
  if(focusId){sel=featById(focusId)||sel;focusId=null;st.view="map";}
  var esc=ctx.esc,h='<div class="toolbar" style="justify-content:space-between"><div><h2 style="margin:0">Site</h2><p class="lead" style="margin:2px 0 0">The ground from the survey with every mapped due-diligence item on it. Click anything to see the findings behind it.</p></div>'+
    '<div class="seg" role="group" aria-label="View"><button data-sv="map" aria-pressed="'+(st.view==="map")+'">Map</button><button data-sv="3d" aria-pressed="'+(st.view==="3d")+'">3D topo</button></div></div>';
  h+='<div class="toolbar sitebar"><label>Colour by <select id="siteShade"><option value="elev"'+(st.shade==="elev"?" selected":"")+'>Elevation</option><option value="flood"'+(st.shade==="flood"?" selected":"")+'>Flood zones</option><option value="soils"'+(st.shade==="soils"?" selected":"")+'>Soils</option></select></label>'+
    (st.view==="3d"?'<label>Water at <select id="siteFlood"><option value="off">Off</option><option value="normal"'+(st.flood==="normal"?" selected":"")+'>Normal pool</option><option value="bfe100"'+(st.flood==="bfe100"?" selected":"")+'>100-year flood</option><option value="wse500"'+(st.flood==="wse500"?" selected":"")+'>500-year flood</option></select></label>'+
      '<label>Height x<select id="siteExag">'+[1,2,3,4].map(function(n){return '<option'+(st.exag===n?" selected":"")+'>'+n+'</option>';}).join("")+'</select></label>':'')+
    '<span class="layers">'+KINDS.filter(function(k){return st.view==="map"||(k[0]!=="contours"&&k[0]!=="flood");}).map(function(k){return '<label class="chk"><input type="checkbox" data-layer="'+k[0]+'"'+(st.layers[k[0]]?" checked":"")+'> '+k[1]+'</label>';}).join("")+'</span></div>';
  h+='<div class="sitegrid"><div>'+(st.view==="map"?'<canvas id="siteMap" class="sitemap" aria-label="Site map"></canvas><div class="hint" id="siteRead">Hover the map for coordinates.</div>':'<div id="site3d" class="site3d"></div><div class="hint">Drag to orbit, scroll to zoom, right-drag to pan. Click a pin for details.</div>')+
    '</div><aside class="sitepanel" id="sitePanel">'+panelHTML()+'</aside></div>';
  h+='<p class="disc">Demonstration tool with a fictional project. The map is built from the dummy survey grid. Not for construction or professional use.</p>';
  return h;
}
function mount(ctx){
  ctxApp=ctx;SITE=ctx.site;
  if(st.view==="map"){dispose3D();drawMap();var cvs=document.getElementById("siteMap");if(!cvs)return;
    if(!cvs._ro){cvs._ro=new ResizeObserver(drawMap);cvs._ro.observe(cvs);}
    cvs.addEventListener("mousemove",function(e){var r=mapHit(e),c=cellAt(r.x,r.z),o=document.getElementById("siteRead");if(!o)return;
      o.textContent=c?"N "+n2(northing(r.z))+" ft · E "+n2(easting(r.x))+" ft · ground "+n2(elevFt(c.y))+" ft · "+(WATER_NAME[c.w]||"")+" · soil "+c.s+(r.hit?" · "+(r.hit.pin||r.hit.label):""):"Outside the tract";
      cvs.style.cursor=r.hit?"pointer":"crosshair";});
    cvs.addEventListener("click",function(e){var r=mapHit(e);sel=r.hit;refreshPanel();drawMap();});
  } else build3D();
}
function onEvent(t,ctx){ // returns true when the Site tab handled the event and needs a re-render
  var v=t.closest&&t.closest("[data-sv]");if(v){st.view=v.getAttribute("data-sv");return true;}
  if(t.id==="siteShade"){st.shade=t.value;return true;}
  if(t.id==="siteFlood"){st.flood=t.value;return true;}
  if(t.id==="siteExag"){st.exag=+t.value;return true;}
  if(t.hasAttribute&&t.hasAttribute("data-layer")){st.layers[t.getAttribute("data-layer")]=t.checked?1:0;if(sel&&sel.kind&&!on(sel))sel=null;return true;}
  return false;
}
window.HUB_SITE_VIEW={html:html,mount:mount,onEvent:onEvent,leave:dispose3D,focus:function(id){focusId=id;}};
})();
