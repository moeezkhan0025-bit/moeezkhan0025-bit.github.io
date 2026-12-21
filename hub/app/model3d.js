/* Model tab: the design in 3D, layer by layer, and the decisions behind every piece.
   Stages walk the site the way a development is built: existing ground, how it drains today, the earthwork for the
   pads and streets, how it drains after, the streets and buildings, then the wet and dry utilities. Every layer can
   also be switched on its own. Click any object to see its numbers, the land-plan line it comes from, the baseline
   items, conflicts, change requests and actions behind it, and the model's own checks. Click the ground for a spot
   reading (existing and proposed grade, cut or fill, drainage area, which object graded it).
   Data: data/starter-valley-model.js (tools/make-model-data.py, from the StarterValleySandbox concept design Rev C; Rev A checks for the record).
   Grid units are game metres (x east, z south); everything shown to people is in real feet.
   Fictional project. Not for construction or professional use. */
(function(){
"use strict";
var M=null, A=null, three=null, sel=null, spot=null, OBJ={};
var st={stage:"eg",exag:2,L:{}};
var LAYERS=[
 ["Existing",[["eg","Existing ground"],["river","River and pond"],["daEx","Drainage areas"],["flowEx","Flow paths and pond spill"]]],
 ["Proposed",[["pg","Proposed ground"],["cf","Cut and fill colours"],["daPr","Drainage areas"],["flowPr","Flow paths"],["pads","Lots and pads"],["bldg","Building massing"],["streets","Streets"],["det","Detention basin"]]],
 ["Utilities",[["water","Water"],["sanitary","Sanitary"],["storm","Storm"],["power","Power"],["gas","Gas"],["telecom","Telecom"]]],
 ["View",[["see","See-through ground"],["checks","Model checks"]]]];
var UTIL=["water","sanitary","storm","power","gas","telecom"];
var STAGES=[
 {k:"eg",n:"1 Existing ground",on:["eg","river"],say:"The tract as surveyed: the Valley River, the isolated west pond and the hills. Nothing built."},
 {k:"exd",n:"2 Existing drainage",on:["eg","river","daEx","flowEx"],say:"Where rain goes today. Each colour drains to one place: the river, the pond (which spills off site to the west when full) or across a property line."},
 {k:"earth",n:"3 Earthwork",on:["pg","cf","eg","pads","streets","det","checks"],say:"Rev C graded into the ground. Red is cut, blue is fill; the faint mesh is the existing ground. Pads and streets show where the dirt goes."},
 {k:"prd",n:"4 Proposed drainage",on:["pg","river","daPr","flowPr","det"],say:"Where rain goes after the build. The town's lots and streets drain by pipe to Reserve D, then to the river. Compare the colours with stage 2."},
 {k:"build",n:"5 Streets and buildings",on:["pg","river","pads","bldg","streets","det"],say:"The finished site: streets on their profiles, lots and reserves at pad grade, simple building massing."},
 {k:"util",n:"6 Utilities",on:["pg","see","streets","pads","det","water","sanitary","storm","power","gas","telecom"],say:"Wet and dry utilities under the see-through ground: water, sanitary to Valley Road, storm to Reserve D, and the joint trench for power and telecom."},
 {k:"all",n:"All",on:["pg","eg","river","pads","bldg","streets","det","water","sanitary","storm","power","gas","telecom","checks","see"],say:"Everything at once."}];
function setStage(k){st.stage=k;st.L={};STAGES.filter(function(s){return s.k===k;})[0].on.forEach(function(x){st.L[x]=1;});}
setStage("eg");

/* ---------- units ---------- */
function ftv(m){return m*M.convert.realScale*M.convert.ftPerM;}
function el(y){return M.convert.elevBaseFt+ftv(y);}
function nf(v,d){return (+v).toLocaleString("en-US",{minimumFractionDigits:d,maximumFractionDigits:d});}
function fe(y){return nf(el(y),2)+" ft";}

/* ---------- grids ---------- */
function gij(x,z){var g=M.grid;return {i:Math.max(0,Math.min(g.cols-1,Math.round((x-g.originX)/g.cell))),j:Math.max(0,Math.min(g.rows-1,Math.round((z-g.originZ)/g.cell)))};}
function bil(G,x,z){var g=M.grid,fx=Math.max(0,Math.min(g.cols-1.001,(x-g.originX)/g.cell)),fz=Math.max(0,Math.min(g.rows-1.001,(z-g.originZ)/g.cell)),i=Math.floor(fx),j=Math.floor(fz),u=fx-i,v=fz-j;
  return G[j][i]*(1-u)*(1-v)+G[j][i+1]*u*(1-v)+G[j+1][i]*(1-u)*v+G[j+1][i+1]*u*v;}
function surfG(){return st.L.pg?M.pg:M.eg;}

/* ---------- colours (all from the CSS variables in styles.css) ---------- */
function css(n){return getComputedStyle(document.documentElement).getPropertyValue(n).trim();}
function rgb(c){var d=document.createElement("canvas").getContext("2d");d.fillStyle=c||"#888";var h=d.fillStyle;
  if(h[0]==="#")return [parseInt(h.slice(1,3),16),parseInt(h.slice(3,5),16),parseInt(h.slice(5,7),16)];
  var m=h.match(/[\d.]+/g);return m?[+m[0],+m[1],+m[2]]:[128,128,128];}
function mix(a,b,t){return [a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,a[2]+(b[2]-a[2])*t];}
function hex(c){return "rgb("+c.map(Math.round).join(",")+")";}
var PAL=null;
function palette(){return {t:[1,2,3,4].map(function(n){return rgb(css("--terrain"+n));}),water:rgb(css("--water")),cut:rgb(css("--cut")),fill:rgb(css("--fill")),
  da:[1,2,3,4,5,6,7].map(function(n){return rgb(css("--da"+n));}),pave:css("--pave"),pad:css("--concc"),house:css("--limec"),roof:css("--soil4"),sel:css("--selc"),red:css("--red"),text:css("--text"),muted:css("--muted"),
  u:{water:css("--u-water"),sanitary:css("--u-sanitary"),storm:css("--u-storm"),power:css("--u-power"),gas:css("--u-gas"),telecom:css("--u-telecom")}};}
function ramp(t){var P=PAL.t;t=Math.max(0,Math.min(1,t));var k=t*3,i=Math.min(2,Math.floor(k));return mix(P[i],P[i+1],k-i);}
var DA_ORDER=["R","P1","D","N","S","E","W"];
function daColour(code){var k=DA_ORDER.indexOf(code.split("-")[1]);return PAL.da[(k<0?6:k)%PAL.da.length];}
function cellColour(j,i){
  var G=surfG(),c=ramp((G[j][i]+5)/21);
  if(st.L.pg&&st.L.cf){var d=M.cf[j][i];if(Math.abs(d)>.05)c=mix(mix(c,[235,235,235],.5),d<0?PAL.cut:PAL.fill,Math.min(1,.35+Math.abs(d)/3));else c=mix(c,[235,235,235],.45);}
  var da=st.L.pg?(st.L.daPr&&M.daPrCodes[M.daPr[j][i]]):(st.L.daEx&&M.daExCodes[M.daEx[j][i]]);
  if(da&&da!=="~")c=mix(c,daColour(da),.55);
  return c;}

/* ---------- objects, links, decisions ---------- */
function byId(id){return OBJ[id]||null;}
function centre(o){if(!o)return [0,0];if(o.rect)return [(o.rect[0]+o.rect[2])/2,(o.rect[1]+o.rect[3])/2];if(o.outerRect)return [(o.outerRect[0]+o.outerRect[2])/2,(o.outerRect[1]+o.outerRect[3])/2];
  if(o.centreline){var p=o.centreline[Math.floor(o.centreline.length/2)];return [p[0],p[1]];}
  if(o.lines){var l=o.lines[0],q=l[Math.floor(l.length/2)];return [q[0],q[1]];}
  if(o.line){var w=o.line[Math.floor(o.line.length/2)];return [w[0],w[1]];}
  if(o.bounds)return [(o.bounds[0]+o.bounds[2])/2,(o.bounds[1]+o.bounds[3])/2];return [0,0];}
function links(id){return (M.links&&M.links[id])||{baseline:[],conflicts:[],changes:[],actions:[]};}
function phState(){return (A.S.phases)||(A.phases?{changes:A.phases.changes}:{changes:[]});}
function baseItem(id){return A.phases?A.phases.baseline.find(function(b){return b.id===id;}):null;}
function crs(item){return phState().changes.filter(function(c){return c.item===item;});}
function checksFor(id){return M.checks.filter(function(c){return c.object===id;});}
function conf(id){return A.S.conflicts.find(function(c){return c.id===id;});}
function act(id){return A.S.actions.find(function(a){return a.id===id;});}
var TYPE={street:"Street",lot:"Lot",pad:"Reserve pad",detention:"Detention basin",utility:"Utility",wall:"Retaining wall",mitigation:"Floodplain mitigation"};

/* ---------- panel ---------- */
function rowsKV(list){return '<dl class="kv">'+list.filter(function(r){return r&&r[1]!=null&&r[1]!=="";}).map(function(r){return '<dt>'+r[0]+'</dt><dd>'+r[1]+'</dd>';}).join("")+'</dl>';}
function numbers(o){var esc=A.esc,ew=o.earthwork;
  var r=[];
  if(o.type==="lot"||o.type==="pad"){r.push(["Pad",nf(o.padFt,2)+" ft"],["Finished floor",nf(o.finishedFloorFt,2)+" ft"]);if(o.ffMinFt)r.push(["Flood rule",nf(o.ffMinFt,2)+" ft or higher"]);if(o.foundation)r.push(["Foundation",esc(o.foundation)]);if(o.use)r.push(["Use",esc(o.use)]);if(o.building)r.push(["Building",esc(o.building.name+", "+o.building.sizeFt[0]+" x "+o.building.sizeFt[1]+" ft, front to the "+o.building.frontFaces)]);
    r.push(["Size",nf(ftv(o.rect[2]-o.rect[0]),0)+" x "+nf(ftv(o.rect[3]-o.rect[1]),0)+" ft"]);}
  if(o.type==="street"){r.push(["Length",nf(o.lengthFt,0)+" ft"],["Right-of-way",o.section&&!o.section.rowWidthFt?"none (private)":nf(ftv(o.rowWidth),0)+" ft"],["Pavement",nf(ftv(o.pavementWidth),0)+" ft"],["Steepest grade",o.maxGradePct+"%"]);
    if(o.section)r.push(["Section",esc(o.sectionId+", "+o.section.name)],["Curb and walk",esc(o.section.curb.type+"; "+o.section.sidewalk.widthFt+" ft walk ("+o.section.sidewalk.sides+")")],["Cross slope",o.section.crossSlopePct+"%"]);
    if(o.alignment)r.push(["Alignment",o.alignment.filter(function(e){return e.type==="curve";}).length+" curves, stations 0+00.00 to "+esc(o.alignment[o.alignment.length-1].staEnd||o.alignment[o.alignment.length-1].staPT)]);
    var p=o.profile;r.push(["Grade at ends",fe(p[0][1])+" to "+fe(p[p.length-1][1])]);if(o.culDeSacRadius)r.push(["Cul-de-sac",nf(ftv(o.culDeSacRadius)*2,0)+" ft across"]);}
  if(o.type==="detention"){r.push(["Bottom",nf(o.bottomFt,2)+" ft"],["Top of bank",nf(o.topOfBankFt,2)+" ft"],["Design water",nf(o.designWaterFt,2)+" ft"],["Depth",o.depthFt+" ft"],["Side slopes",o.sideSlope],
    ["Volume",o.volumeAcft+" ac-ft"],["Required",o.requiredAcft+" ac-ft"],["Groundwater at B-5",nf(o.groundwaterAtB5Ft,2)+" ft"]);}
  if(o.type==="utility"){if(o.sizeIn)r.push(["Size",o.sizeIn+" in"]);r.push(["System",esc(o.system)+(o.pressure?" (pressure)":o.minSlopePct?" (gravity, "+o.minSlopePct+"% min)":"")]);
    if(o.coverFt)r.push(["Cover",o.coverFt+" ft"]);if(o.shallowestCoverFt!=null)r.push(["Cover range",o.shallowestCoverFt+" to "+o.deepestFt+" ft"]);
    if(o.reachesOutlet!=null)r.push(["Reaches outlet",o.reachesOutlet?"Yes":"No, needs a lift or a deeper outlet"]);r.push(["Connects to",esc(o.connectsTo)]);
    var sc={};(o.structures||[]).forEach(function(s){sc[s.kind]=(sc[s.kind]||0)+1;});var t=Object.keys(sc).map(function(k){return sc[k]+" "+k+(sc[k]>1?"s":"");}).join(", ");if(t)r.push(["Structures",t]);}
  if(o.type==="wall")r.push(["Length",nf(o.lengthFt,0)+" ft"],["Tallest",nf(o.maxHeightFt,1)+" ft"],["Holds fill off",o.water==="W-RIVER"?"the river bank (W-RIVER)":"the west pond (W-P1)"],["Serves",'<a data-mobj="'+esc(o.serves)+'">'+esc(o.serves)+'</a>']);
  if(o.type==="mitigation")r.push(["Storage replaced",o.storageAcft+" ac-ft"],["Storage lost to fill",o.lostAcft+" ac-ft"],["Area",nf(o.cells,0)+" cells of 1 m"]);
  if(ew)r.push(["Earthwork","cut "+nf(ew.cutCY,0)+" CY, fill "+nf(ew.fillCY,0)+" CY ("+(ew.netCY>=0?"net fill ":"net cut ")+nf(Math.abs(ew.netCY),0)+")"],["Graded",ew.gradedAcres+" ac"]);
  return rowsKV(r);}
function decisions(id){var esc=A.esc,pip=A.pip,L=links(id),h="";
  if(L.baseline.length&&A.phases){h+='<h4>Baseline (Rev A)</h4><div class="links">'+L.baseline.map(function(b){var it=baseItem(b);if(!it)return "";var ch=crs(b),ap=ch.filter(function(c){return c.status==="approved";}),pe=ch.filter(function(c){return c.status==="proposed";});
    var meas=M.measured&&M.measured[b],mv=meas?M.summary[meas[0]]:null;
    return '<div><a data-gotab="phases">'+b+'</a> '+esc(it.name)+': <b>'+esc(it.value)+(it.unit?" "+esc(it.unit):"")+'</b>'+(ap.length?' → now <b>'+esc(ap[ap.length-1].to)+'</b>':'')+(pe.length?' <span class="hint">('+pe.length+' change to decide)</span>':'')+
      (mv!=null?'<div class="hint">The model measures '+mv+' '+meas[1]+'.</div>':'')+'</div>';}).join("")+'</div>';}
  if(L.conflicts.length)h+='<h4>Conflicts</h4><div class="links">'+L.conflicts.map(function(c){var x=conf(c);return x?'<div>'+pip(x.st)+' <a data-gotab="conflicts">'+x.id+' '+esc(x.title)+'</a></div>':"";}).join("")+'</div>';
  var ch=[];L.changes.forEach(function(c){var x=phState().changes.find(function(y){return y.id===c;});if(x)ch.push(x);});
  if(ch.length)h+='<h4>Change requests</h4><div class="links">'+ch.map(function(x){return '<div>'+pip(x.status)+' <a data-gotab="phases">'+x.id+'</a> '+esc(x.to)+' <span class="hint">('+esc(x.by)+')</span></div>';}).join("")+'</div>';
  if(L.actions.length)h+='<h4>Actions</h4><div class="links">'+L.actions.map(function(a){var x=act(a);return x?'<div>'+pip(x.st)+' <a data-gotab="actions">'+x.id+'</a> '+esc(x.text||x.title||"")+'</div>':"";}).join("")+'</div>';
  var ck=checksFor(id);
  if(ck.length)h+='<h4>Model checks</h4><div class="links">'+ck.map(checkLine).join("")+'</div>';
  return h;}
// A check's outcome in the current revision: fixed (gone), closed with a written reason, or still open.
var CK_ST={fixed:["done","Fixed since Rev B"],resolved:["resolved","Closed since Rev B"],open:["open","Open"]};
function checkLine(c){var esc=A.esc,x=c.conflict?conf(c.conflict):null,k=CK_ST[c.status]||CK_ST.open;
  return '<div class="mchk"><span class="pip p-'+(c.status==="open"?(c.severity==="high"?"high":"medium"):k[0])+'">'+(c.status==="open"?esc(c.severity):k[1])+'</span> '+esc(c.what)+
    (c.status!=="open"&&c.resolution?'<div><b>'+(c.cr&&c.resolution.indexOf(c.cr)<0?'<a data-gotab="phases">'+esc(c.cr)+'</a>: ':'')+'</b>'+esc(c.resolution)+'</div>':'')+
    '<div class="hint">'+esc(c.severity)+' · '+esc(c.ref)+' · '+(x?'in the conflict log as <a data-gotab="conflicts">'+x.id+'</a>':'not in the conflict log yet')+(c.object!=="site"&&c.object!==(sel||"")&&byId(c.object)?' · <a data-mobj="'+c.object+'">'+c.object+'</a>':'')+'</div></div>';}
function summaryHTML(){var esc=A.esc,s=M.summary,h="";
  h+='<h3>Concept design '+esc(s.revision)+'</h3><p class="hint">'+esc((STAGES.find(function(x){return x.k===st.stage;})||{say:"Your own mix of layers."}).say)+'</p>';
  h+=rowsKV([["Lots",s.lots],["Disturbed",s.disturbedAcres+" ac"],["Cut",nf(s.cutCY,0)+" CY"],["Fill",nf(s.fillCY,0)+" CY"],["Balance",nf(Math.abs(s.netCY),0)+" CY "+s.importExport],
    ["Detention",s.detentionProvidedAcft+" of "+s.detentionRequiredAcft+" ac-ft"],["Floodplain storage",s.floodplainStorageAcft.existing+" → "+s.floodplainStorageAcft.proposed+" ac-ft"]]);
  if(A.phases){h+='<h4>Baseline vs model</h4><div class="links">'+Object.keys(M.measured).map(function(b){var it=baseItem(b),m=M.measured[b];return it?'<div><a data-gotab="phases">'+b+'</a> '+esc(it.name)+': plan <b>'+esc(it.value)+'</b>, model <b>'+M.summary[m[0]]+'</b> '+m[1]+'</div>':"";}).join("")+'</div>';}
  h+='<h4>Runoff by outlet (C x A)</h4><table class="mtab"><thead><tr><th>To</th><th>Before</th><th>After</th></tr></thead><tbody>'+M.drainage.compare.map(function(c){var up=c.proposedCA>c.existingCA*1.05&&/line/.test(c.to);
    return '<tr><td>'+esc(c.to)+'</td><td>'+c.existingCA+'</td><td'+(up?' class="warn"':'')+'>'+c.proposedCA+'</td></tr>';}).join("")+'</tbody></table>';
  var cnt=function(s){return M.checks.filter(function(c){return c.status===s;}).length;},ORD={open:0,resolved:1,fixed:2};
  h+='<h4>Model checks <span class="ct">'+M.checks.length+'</span></h4><p class="hint">Every check the baseline (Rev A) failed, and what Rev B and Rev C did about it: '+cnt("fixed")+' fixed, '+cnt("resolved")+' closed with a reason, '+cnt("open")+' open.</p><div class="links">'+
    M.checks.slice().sort(function(a,b){return (ORD[a.status]||0)-(ORD[b.status]||0)||(a.severity==="high"?0:1)-(b.severity==="high"?0:1);}).map(checkLine).join("")+'</div>';
  return h+legendHTML();}
function legendHTML(){var sw=function(c,l){return '<span class="lg"><i style="background:'+(typeof c==="string"?c:hex(c))+'"></i>'+l+'</span>';},h="";
  if(st.L.pg&&st.L.cf)h+=sw(PAL.cut,"Cut")+sw(PAL.fill,"Fill");
  var da=st.L.pg?(st.L.daPr&&M.drainage.proposed.areas):(st.L.daEx&&M.drainage.existing.areas);
  if(da)da.forEach(function(a){h+=sw(daColour(a.id),A.esc(a.id+" "+(a.name||a.drainsTo))+" ("+a.acres+" ac)");});
  UTIL.forEach(function(u){if(st.L[u])h+=sw(PAL.u[u],u[0].toUpperCase()+u.slice(1));});
  return h?'<h4>Key</h4><div class="legend">'+h+'</div>':"";}
function spotHTML(){var p=spot,esc=A.esc,g=gij(p.x,p.z),own=M.ownerCodes[M.owner[g.j][g.i]],ex=M.daExCodes[M.daEx[g.j][g.i]],pr=M.daPrCodes[M.daPr[g.j][g.i]],d=bil(M.cf,p.x,p.z);
  var exA=M.drainage.existing.areas.find(function(a){return a.id===ex;}),prA=M.drainage.proposed.areas.find(function(a){return a.id===pr;});
  return '<h3>Spot reading</h3>'+rowsKV([["Existing",fe(bil(M.eg,p.x,p.z))],["Proposed",fe(bil(M.pg,p.x,p.z))],["Cut or fill",Math.abs(d)<.03?"none":(d<0?"cut ":"fill ")+nf(Math.abs(ftv(d)),1)+" ft"],
    ["Drains today to",ex==="~"?"river water":esc(exA?exA.drainsTo:ex)],["Drains after to",pr==="~"?"river water":esc(prA?prA.drainsTo:pr)],["Graded by",own==="."?"untouched":'<a data-mobj="'+own+'">'+esc(own)+'</a>']])+
    '<p><a class="ref" data-mclear>Back to the summary</a></p>';}
function panelHTML(){var esc=A.esc;
  if(sel&&byId(sel)){var o=byId(sel);
    return '<span class="id">'+esc(o.id)+'</span> <span class="hint">'+esc(TYPE[o.type]||o.type)+'</span><h3>'+esc(o.name)+'</h3>'+numbers(o)+
      (o.basis?'<h4>Why it is here</h4><p>'+esc(o.basis)+'</p>':'')+(o.rule?'<h4>How its grade was set</h4><p class="hint">'+esc(o.rule)+'</p>':'')+(o.open?'<p class="warn">Open: '+esc(o.open)+'</p>':'')+
      decisions(o.id)+'<p><a class="ref" data-mclear>Back to the summary</a></p>';}
  if(spot)return spotHTML();
  return summaryHTML();}
function refreshPanel(){var p=document.getElementById("modelPanel");if(p)p.innerHTML=panelHTML();}

/* ---------- three.js ---------- */
function loadScript(src){return new Promise(function(ok,no){var s=document.createElement("script");s.src=src;s.onload=ok;s.onerror=no;document.head.appendChild(s);});}
function ensureThree(){if(window.THREE&&window.THREE.OrbitControls)return Promise.resolve();
  var core=window.THREE?Promise.resolve():loadScript("https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js");
  return core.then(function(){return window.THREE.OrbitControls?null:loadScript("https://cdn.jsdelivr.net/npm/three@0.128.0/examples/js/controls/OrbitControls.js");});}
function dispose(){if(!three)return;three.ro.disconnect();three.controls.dispose();three.renderer.dispose();three.scene.traverse(function(o){if(o.geometry)o.geometry.dispose();if(o.material)o.material.dispose();});three=null;}

function build(){
  var host=document.getElementById("model3d");if(!host)return;
  if(!three)host.innerHTML='<p class="hint" style="padding:12px">Loading the 3D view…</p>';
  ensureThree().then(function(){
    host=document.getElementById("model3d");if(!host)return;
    var T=window.THREE,g=M.grid,E=st.exag,cam0=three&&three.cam,tg0=three&&three.tgt;dispose();host.innerHTML="";PAL=palette();
    var W=host.clientWidth,H=Math.max(340,Math.round(W*.68));
    var renderer=new T.WebGLRenderer({antialias:true});renderer.setPixelRatio(Math.min(2,window.devicePixelRatio||1));renderer.setSize(W,H);host.appendChild(renderer.domElement);
    var scene=new T.Scene();scene.background=new T.Color(css("--well")||"#141517");
    var camera=new T.PerspectiveCamera(40,W/H,1,3000);camera.position.set(cam0?cam0[0]:92,cam0?cam0[1]:105,cam0?cam0[2]:132);
    var controls=new T.OrbitControls(camera,renderer.domElement);controls.target.set(tg0?tg0[0]:-4,tg0?tg0[1]:8,tg0?tg0[2]:0);controls.maxPolarAngle=Math.PI*.495;
    scene.add(new T.HemisphereLight(0xffffff,0x444444,.8));var sun=new T.DirectionalLight(0xffffff,.6);sun.position.set(-120,220,-80);scene.add(sun);
    var pick=[],byObj={},seeT=!!st.L.see;
    function mat(color,extra){var o={color:color};if(seeT){o.transparent=true;o.opacity=.45;o.depthWrite=false;}for(var k in extra)o[k]=extra[k];return new T.MeshLambertMaterial(o);}
    function own(m,id){m.userData.obj=id;pick.push(m);(byObj[id]=byObj[id]||[]).push(m);return m;}
    function col(c){return new T.Color(typeof c==="string"?c:hex(c));}
    var G=surfG();
    // ground
    var geo=new T.PlaneGeometry((g.cols-1)*g.cell,(g.rows-1)*g.cell,g.cols-1,g.rows-1);geo.rotateX(-Math.PI/2);
    var pos=geo.attributes.position,cols=new Float32Array(pos.count*3);
    for(var k=0;k<pos.count;k++){var i=k%g.cols,j=Math.floor(k/g.cols);pos.setY(k,G[j][i]*E);var c=cellColour(j,i);cols[k*3]=c[0]/255;cols[k*3+1]=c[1]/255;cols[k*3+2]=c[2]/255;}
    geo.setAttribute("color",new T.BufferAttribute(cols,3));geo.computeVertexNormals();
    var see=!!st.L.see,ground=new T.Mesh(geo,new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide,transparent:see,opacity:see?.28:1,depthWrite:!see}));ground.userData.ground=1;scene.add(ground);
    if(st.L.pg&&st.L.eg){var eg=new T.PlaneGeometry((g.cols-1)*g.cell,(g.rows-1)*g.cell,g.cols-1,g.rows-1);eg.rotateX(-Math.PI/2);for(var q=0;q<eg.attributes.position.count;q++)eg.attributes.position.setY(q,M.eg[Math.floor(q/g.cols)][q%g.cols]*E+.05);
      scene.add(new T.Mesh(eg,new T.MeshBasicMaterial({color:col(PAL.text),wireframe:true,transparent:true,opacity:.06})));}
    // water: the river at its sloped normal level; the west pond only before it is filled
    function sheet(test,level,color,op){var v=[],h=g.cell/2;for(var j=0;j<g.rows;j++)for(var i=0;i<g.cols;i++){if(!test(j,i))continue;var x=g.originX+i*g.cell,z=g.originZ+j*g.cell,y=level(x,z)*E+.03;
        v.push(x-h,y,z-h,x-h,y,z+h,x+h,y,z+h,x-h,y,z-h,x+h,y,z+h,x+h,y,z-h);}
      if(!v.length)return null;var wg=new T.BufferGeometry();wg.setAttribute("position",new T.Float32BufferAttribute(v,3));wg.computeVertexNormals();
      var m=new T.Mesh(wg,new T.MeshLambertMaterial({color:color,transparent:true,opacity:op,depthWrite:false,side:T.DoubleSide}));scene.add(m);return m;}
    if(st.L.river){var R=M.waterCodes.indexOf("R");sheet(function(j,i){return M.water[j][i]===R;},function(x,z){return M.riverLevels.normal-M.riverLevels.slope*z;},col(PAL.water),.7);
      if(!st.L.pg)sheet(function(j,i){var c=M.waterCodes[M.water[j][i]];return c[0]==="P";},function(){return M.riverLevels.normal;},col(PAL.water),.7);}
    // flow paths: tubes along the channels, an arrow where each one ends
    function tube(pts,r,color,id){if(pts.length<2)return null;var v=pts.map(function(p){return new T.Vector3(p[0],p[2]*E+r+.15,p[1]);});
      var curve=new T.CatmullRomCurve3(v,false,"centripetal");var m=new T.Mesh(new T.TubeGeometry(curve,Math.max(8,v.length*3),r,6,false),new T.MeshLambertMaterial({color:color}));scene.add(m);if(id)own(m,id);return m;}
    function arrow(pts,r,color){var a=pts[pts.length-2],b=pts[pts.length-1],cn=new T.Mesh(new T.ConeGeometry(r*2.6,r*6,8),new T.MeshLambertMaterial({color:color}));
      var va=new T.Vector3(a[0],a[2]*E,a[1]),vb=new T.Vector3(b[0],b[2]*E,b[1]);cn.position.copy(vb).setY(vb.y+r+.15);cn.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),vb.clone().sub(va).normalize());scene.add(cn);}
    function paths(list,surf,color){list.forEach(function(p){var pts=p.pts.map(function(q){return [q[0],q[1],surf?bil(surf,q[0],q[1]):q[2]];}),r=.25+Math.min(.55,p.cells/5000);tube(pts,r,color);arrow(pts,r,color);});}
    var flowC=col(mix(PAL.water,[255,255,255],.35));
    if(st.L.flowEx&&!st.L.pg){paths(M.drainage.existing.paths,null,flowC);M.drainage.existing.overflow.forEach(function(o){var pts=o.pts;tube(pts,.35,col(css("--amber")),"EX-P1");arrow(pts,.35,col(css("--amber")));});
      M.drainage.existing.outfalls.forEach(function(o){var m=new T.Mesh(new T.ConeGeometry(1.4,3,10),new T.MeshLambertMaterial({color:flowC}));m.position.set(o.x,o.elev*E+1.6,o.z);m.rotation.x=Math.PI;scene.add(m);});}
    if(st.L.flowPr&&st.L.pg)paths(M.drainage.proposed.paths,M.pg,flowC);
    // pads, lots and building massing
    M.objects.forEach(function(o){
      if((o.type==="lot"||o.type==="pad")&&(st.L.pads||st.L.bldg)){var r=o.padRect||o.rect,w=r[2]-r[0],d=r[3]-r[1],y=o.pad*E;
        if(st.L.pads){var slab=new T.Mesh(new T.BoxGeometry(w,Math.max(.3,(o.finishedFloor-o.pad)*E),d),mat(col(PAL.pad)));slab.position.set(r[0]+w/2,y+.15,r[1]+d/2);scene.add(slab);own(slab,o.id);}
        if(st.L.bldg){var ff=o.finishedFloor*E;
          if(o.type==="lot"){var hb=new T.Mesh(new T.BoxGeometry(Math.min(4.5,w-1.5),2.6,Math.min(4.5,d-2)),new T.MeshLambertMaterial({color:col(PAL.house)}));hb.position.set(r[0]+w/2,ff+1.3,r[1]+d/2);scene.add(hb);own(hb,o.id);
            var rf=new T.Mesh(new T.ConeGeometry(Math.min(4.5,w-1.5)*.78,1.8,4),new T.MeshLambertMaterial({color:col(PAL.roof)}));rf.position.set(r[0]+w/2,ff+3.5,r[1]+d/2);rf.rotation.y=Math.PI/4;scene.add(rf);own(rf,o.id);}
          else if(o.building){var f=o.building.footprint,fw=f[2]-f[0],fd=f[3]-f[1],tb=new T.Mesh(new T.BoxGeometry(fw,4,fd),new T.MeshLambertMaterial({color:col(PAL.house)}));tb.position.set(f[0]+fw/2,ff+2,f[1]+fd/2);scene.add(tb);own(tb,o.id);}
          else{var bw=w*(o.use==="commercial"?.6:.35),bd=d*(o.use==="commercial"?.45:.35),bh=o.use==="commercial"?4.5:3.2;var b=new T.Mesh(new T.BoxGeometry(bw,bh,bd),new T.MeshLambertMaterial({color:col(PAL.house)}));b.position.set(r[0]+w/2,ff+bh/2,r[1]+d*.4);scene.add(b);own(b,o.id);}}}
      // streets: a ribbon on the profile, with the cul-de-sac bulb
      if(o.type==="street"&&st.L.streets){var cl=o.centreline,seg=[],S=[0];for(var n=1;n<cl.length;n++)S.push(S[n-1]+Math.hypot(cl[n][0]-cl[n-1][0],cl[n][1]-cl[n-1][1]));
        var prof=o.profile,yAt=function(s){for(var q=1;q<prof.length;q++)if(s<=prof[q][0]){var t=(s-prof[q-1][0])/((prof[q][0]-prof[q-1][0])||1);return prof[q-1][1]+t*(prof[q][1]-prof[q-1][1]);}return prof[prof.length-1][1];};
        var v=[],hw=o.pavementWidth/2;for(var a=0;a<cl.length-1;a++){var L=S[a+1]-S[a],nx=-(cl[a+1][1]-cl[a][1])/L,nz=(cl[a+1][0]-cl[a][0])/L,steps=Math.max(1,Math.ceil(L/2));
          for(var s2=0;s2<steps;s2++){var t0=s2/steps,t1=(s2+1)/steps,x0=cl[a][0]+(cl[a+1][0]-cl[a][0])*t0,z0=cl[a][1]+(cl[a+1][1]-cl[a][1])*t0,x1=cl[a][0]+(cl[a+1][0]-cl[a][0])*t1,z1=cl[a][1]+(cl[a+1][1]-cl[a][1])*t1,
            y0=yAt(S[a]+L*t0)*E+.12,y1=yAt(S[a]+L*t1)*E+.12;
            v.push(x0-nx*hw,y0,z0-nz*hw, x0+nx*hw,y0,z0+nz*hw, x1+nx*hw,y1,z1+nz*hw, x0-nx*hw,y0,z0-nz*hw, x1+nx*hw,y1,z1+nz*hw, x1-nx*hw,y1,z1-nz*hw);}}
        var sg=new T.BufferGeometry();sg.setAttribute("position",new T.Float32BufferAttribute(v,3));sg.computeVertexNormals();
        var sm=new T.Mesh(sg,mat(col(PAL.pave),{side:T.DoubleSide,polygonOffset:true,polygonOffsetFactor:-2}));scene.add(sm);own(sm,o.id);
        if(o.culDeSacRadius){var e=cl[cl.length-1],cd=new T.Mesh(new T.CircleGeometry(o.culDeSacRadius-1,24),mat(col(PAL.pave),{side:T.DoubleSide}));cd.rotation.x=-Math.PI/2;cd.position.set(e[0],yAt(S[S.length-1])*E+.13,e[1]);scene.add(cd);own(cd,o.id);}}
      // retaining walls: a thin wall from the existing ground up to the finished grade along the edge it holds
      if(o.type==="wall"&&st.L.pg&&(st.L.pads||st.L.streets)){for(var w=1;w<o.line.length;w++){var a=o.line[w-1],b2=o.line[w],len=Math.hypot(b2[0]-a[0],b2[1]-a[1]);if(len<.2||len>6)continue;
          var mx=(a[0]+b2[0])/2,mz=(a[1]+b2[1])/2,top=(a[2]+b2[2])/2*E,bot=Math.min(bil(M.eg,mx,mz)*E,top-.5),wm=new T.Mesh(new T.BoxGeometry(len+.4,top-bot,.7),new T.MeshLambertMaterial({color:col(PAL.pave)}));
          wm.position.set(mx,(top+bot)/2,mz);wm.rotation.y=-Math.atan2(b2[1]-a[1],b2[0]-a[0]);scene.add(wm);own(wm,o.id);}}
      // detention: floor, rim, and the design pool
      if(o.type==="detention"&&st.L.det&&st.L.pg){var br=o.bottomRect,fl=new T.Mesh(new T.PlaneGeometry(br[2]-br[0],br[3]-br[1]),new T.MeshLambertMaterial({color:col(css("--soilc")),side:T.DoubleSide}));fl.rotation.x=-Math.PI/2;fl.position.set((br[0]+br[2])/2,o.bottom*E+.08,(br[1]+br[3])/2);scene.add(fl);own(fl,o.id);
        var D=M.ownerCodes.indexOf(o.id),pool=sheet(function(j,i){return M.owner[j][i]===D&&M.pg[j][i]<o.designWater;},function(){return o.designWater;},col(PAL.water),.35);if(pool)own(pool,o.id);
        var or=o.outerRect,rim=[[or[0],or[1]],[or[2],or[1]],[or[2],or[3]],[or[0],or[3]],[or[0],or[1]]].map(function(p){return new T.Vector3(p[0],o.topOfBank*E+.2,p[1]);});scene.add(new T.Line(new T.BufferGeometry().setFromPoints(rim),new T.LineBasicMaterial({color:col(PAL.muted)})));}
      // utilities: tubes at their real depth (drawn thicker than life so they show), with their structures
      if(o.type==="utility"&&st.L[o.system]){var uc=col(PAL.u[o.system]),rr={water:.45,sanitary:.5,storm:.75,power:.35,gas:.4,telecom:.3}[o.system];
        o.lines.forEach(function(ln){tube(ln.map(function(p){return [p[0],p[1],p[2]-(rr+.15)/E];}),rr,uc,o.id);});
        (o.structures||[]).forEach(function(s){var m;
          if(s.kind==="manhole"||s.kind==="inlet"||s.kind==="outlet structure"){var top=s.y*E,bot=(s.invert!=null?s.invert:s.y-2)*E,h=Math.max(.5,top-bot);m=new T.Mesh(s.kind==="manhole"?new T.CylinderGeometry(.7,.7,h,10):new T.BoxGeometry(1.4,h,1.4),new T.MeshLambertMaterial({color:uc}));m.position.set(s.x,bot+h/2,s.z);}
          else if(s.kind==="fire hydrant"){m=new T.Mesh(new T.CylinderGeometry(.35,.45,1.6,8),new T.MeshLambertMaterial({color:col(PAL.red)}));m.position.set(s.x,s.y*E+.8,s.z);}
          else if(s.kind==="riser pole"){m=new T.Mesh(new T.CylinderGeometry(.25,.3,9,6),new T.MeshLambertMaterial({color:uc}));m.position.set(s.x,s.y*E+4.5,s.z);}
          else{m=new T.Mesh(new T.BoxGeometry(1.2,1.1,1.2),new T.MeshLambertMaterial({color:uc}));m.position.set(s.x,s.y*E+.55,s.z);}
          scene.add(m);own(m,o.id);});}});
    // model checks: red pins on the object each one is about
    //   (open checks red, checks closed with a reason grey; fixed checks have nothing left to pin)
    if(st.L.checks){var seen={};M.checks.forEach(function(c){if(c.status==="fixed")return;var o=byId(c.object),p=o?centre(o):[0,0],n=(seen[c.object]=(seen[c.object]||0)+1),y=bil(G,p[0],p[1])*E,h=14+n*2.5,pc=col(c.status==="open"?PAL.red:PAL.muted);
      var stem=new T.Mesh(new T.CylinderGeometry(.2,.2,h,6),new T.MeshBasicMaterial({color:pc}));stem.position.set(p[0]+n,y+h/2,p[1]);scene.add(stem);
      var b=new T.Mesh(new T.SphereGeometry(1.8,14,10),new T.MeshLambertMaterial({color:pc}));b.position.set(p[0]+n,y+h,p[1]);scene.add(b);if(o)own(b,o.id);});}
    // property line
    var bp=[[-80,-80],[80,-80],[80,80],[-80,80],[-80,-80]],bpts=[];bp.forEach(function(p,ix){if(!ix)return;var q=bp[ix-1];for(var t=0;t<=16;t++){var x=q[0]+(p[0]-q[0])*t/16,z=q[1]+(p[1]-q[1])*t/16;bpts.push(new T.Vector3(x,bil(G,x,z)*E+.4,z));}});
    scene.add(new T.Line(new T.BufferGeometry().setFromPoints(bpts),new T.LineBasicMaterial({color:col(PAL.text)})));
    // selection highlight
    if(sel&&byObj[sel])byObj[sel].forEach(function(m){if(m.material&&m.material.color){m.material=m.material.clone();m.material.color=col(PAL.sel);if(m.material.emissive)m.material.emissive=col(PAL.sel).multiplyScalar(.35);}});
    var draw=function(){renderer.render(scene,camera);};
    controls.addEventListener("change",function(){if(three){three.cam=[camera.position.x,camera.position.y,camera.position.z];three.tgt=[controls.target.x,controls.target.y,controls.target.z];}draw();});
    var ray=new T.Raycaster(),mouse=new T.Vector2(),down=null;
    renderer.domElement.addEventListener("pointerdown",function(e){down=[e.clientX,e.clientY];});
    renderer.domElement.addEventListener("pointerup",function(e){if(!down||Math.hypot(e.clientX-down[0],e.clientY-down[1])>4)return;var r=renderer.domElement.getBoundingClientRect();
      mouse.set((e.clientX-r.left)/r.width*2-1,-(e.clientY-r.top)/r.height*2+1);ray.setFromCamera(mouse,camera);
      var hit=ray.intersectObjects(pick)[0];
      if(hit){sel=hit.object.userData.obj;spot=null;build();refreshPanel();return;}
      var gh=ray.intersectObject(ground)[0];if(gh){spot={x:gh.point.x,z:gh.point.z};if(sel){sel=null;build();}refreshPanel();}});
    var ro=new ResizeObserver(function(){var w=host.clientWidth;if(!w)return;var h=Math.max(340,Math.round(w*.68));renderer.setSize(w,h);camera.aspect=w/h;camera.updateProjectionMatrix();draw();});ro.observe(host);
    three={renderer:renderer,scene:scene,controls:controls,ro:ro,cam:cam0||[camera.position.x,camera.position.y,camera.position.z],tgt:tg0||[-4,8,0],draw:draw};draw();
  }).catch(function(){var h=document.getElementById("model3d");if(h)h.innerHTML='<p class="hint" style="padding:12px">The 3D view needs the three.js library from the internet, and it could not load. The summary on the right still works.</p>';});
}

/* ---------- tab ---------- */
function html(ctx){
  A=ctx;M=ctx.model;OBJ={};M.objects.forEach(function(o){OBJ[o.id]=o;});PAL=palette();
  var esc=ctx.esc,h='<div class="toolbar" style="justify-content:space-between"><div><h2 style="margin:0">Model</h2><p class="lead" style="margin:2px 0 0">The design in 3D, from the ground as it is to the finished site. Each piece is a real object with the decisions behind it. Click anything.</p></div>'+
    '<label class="hint">Height x <select id="mExag">'+[1,2,3].map(function(n){return '<option'+(st.exag===n?" selected":"")+'>'+n+'</option>';}).join("")+'</select></label></div>';
  h+='<div class="seg mstages" role="group" aria-label="Stage">'+STAGES.map(function(s){return '<button data-ms="'+s.k+'" aria-pressed="'+(st.stage===s.k)+'">'+esc(s.n)+'</button>';}).join("")+'</div>';
  h+='<div class="toolbar sitebar mlayers">'+LAYERS.map(function(grp){return '<span class="layers"><b class="hint">'+grp[0]+'</b>'+grp[1].map(function(k){return '<label class="chk"><input type="checkbox" data-ml="'+k[0]+'"'+(st.L[k[0]]?" checked":"")+'> '+k[1]+'</label>';}).join("")+'</span>';}).join("")+'</div>';
  h+='<div class="sitegrid"><div><div id="model3d" class="site3d"></div><div class="hint">Drag to orbit, scroll to zoom, right-drag to pan. Click an object for its story, or the ground for a spot reading. Heights are exaggerated x'+st.exag+'; pipes are drawn thicker than life.</div></div>'+
    '<aside class="sitepanel" id="modelPanel">'+panelHTML()+'</aside></div>';
  h+='<p class="disc">Demonstration tool with a fictional project. Concept design Rev C is generated from the dummy survey by StarterValleySandbox; numbers are concept-level. Not for construction or professional use.</p>';
  return h;}
function mount(ctx){A=ctx;M=ctx.model;build();}
function onEvent(t){ // returns true when the Model tab handled the event and needs a re-render
  var b=t.closest&&t.closest("[data-ms]");if(b){setStage(b.getAttribute("data-ms"));return true;}
  if(t.hasAttribute&&t.hasAttribute("data-ml")){st.L[t.getAttribute("data-ml")]=t.checked?1:0;st.stage="";return true;}
  if(t.id==="mExag"){st.exag=+t.value;return true;}
  var o=t.closest&&t.closest("[data-mobj]");if(o){sel=o.getAttribute("data-mobj");spot=null;return true;}
  if(t.closest&&t.closest("[data-mclear]")){sel=null;spot=null;return true;}
  return false;}
window.HUB_MODEL_VIEW={html:html,mount:mount,onEvent:onEvent,leave:dispose};
})();
