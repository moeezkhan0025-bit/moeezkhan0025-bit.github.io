/* Phases tab: the development run as phases, checked against the plan as first agreed.
   - Phase strip: 0 due diligence to 5 closeout, with the current phase marked.
   - Gate checks for the phase on screen, worked out live from the hub (reports in, findings checked, conflicts decided).
   - Approvals in that phase, from the permit tracker, with a status anyone can move forward.
   - Baseline vs current: the concept plan's numbers and what they are now; a row drifts only through an approved change.
   - Change log: who asked for a change, why (a conflict or finding), who approved or rejected it and when. Nothing is
     deleted; every step is added to the entry's history, so the trail stays complete.
   - Ownership register: who does each workstream, who signs it off, who is consulted, which agency approves.
   State lives in the app's saved state (S.phases), seeded from data/starter-valley-phases.js.
   Fictional project. Not for construction or professional use. */
(function(){
"use strict";
var A=null, X=null, view=null, form=false;
var APPR_ST=["Not started","Submitted","Comments back","Approved","Not needed"];

function today(){var d=new Date();return d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0");}
function state(){var S=A.S;if(!S.phases){S.phases={current:X.current,approvals:{},changes:JSON.parse(JSON.stringify(X.changes)),gateLog:[],goNoGo:null};}
  // Bring in change requests added or decided in the data since this browser saved its state. A request this
  // browser has already acted on (more than its first history entry) is left as it is.
  if(!S.phases._merged||S.phases._merged!==X.changes.length+":"+X.changes.map(function(c){return c.status;}).join()){
    X.changes.forEach(function(d){var i=S.phases.changes.findIndex(function(c){return c.id===d.id;}),c=i<0?null:S.phases.changes[i];
      if(!c)S.phases.changes.push(JSON.parse(JSON.stringify(d)));
      else if(c.status==="proposed"&&c.history.length<=1&&d.status!=="proposed")S.phases.changes[i]=JSON.parse(JSON.stringify(d));});
    S.phases.changes.sort(function(a,b){return a.id<b.id?-1:a.id>b.id?1:0;});
    S.phases._merged=X.changes.length+":"+X.changes.map(function(c){return c.status;}).join();}
  return S.phases;}
function base(id){return X.baseline.find(function(b){return b.id===id;});}
function approverFor(b){return (X.authority.find(function(a){return a.type===b.type;})||{}).approver;}
function currentValue(b){var ch=state().changes.filter(function(c){return c.item===b.id&&c.status==="approved";});return ch.length?ch[ch.length-1]:null;}

/* gate checks: each returns [done, detail] */
function gate(key,ph){var S=A.S,P=state();
  if(key==="reports-received"){var n=S.docs.filter(function(d){return d.status==="requested";}).length;return [n===0,n?n+" still requested":"all in"];}
  if(key==="findings-verified"){var u=S.findings.filter(function(f){return f.st==="unverified";}).length;return [u===0,u?u+" unverified":"all checked"];}
  if(key==="high-conflicts-decided"){var o=S.conflicts.filter(function(c){return c.sev==="high"&&c.st!=="resolved";}).length;return [o===0,o?o+" high conflicts open":"all decided"];}
  if(key==="reviews-closed"){var r=(A.lib?A.lib.reports.filter(function(x){return x.received;}):[]),c=r.filter(function(x){return (S.reviews||{})[x.doc]==="Closed";}).length;return [r.length&&c===r.length,c+" of "+r.length+" closed"];}
  if(key==="go-no-go"){return [!!P.goNoGo,P.goNoGo?P.goNoGo.answer+" by "+P.goNoGo.who+", "+A.fmtDate(P.goNoGo.date):"not recorded"];}
  if(key==="approvals-done"){var list=ph.approvals,d=list.filter(function(id){var s=apprStatus(id);return s==="Approved"||s==="Not needed";}).length;return [d===list.length,list.length?d+" of "+list.length+" done":"none in this phase"];}
  return [false,""];}
function apprStatus(id){var a=X.approvals.find(function(x){return x.id===id;});return state().approvals[id]||(a&&a.status)||"Not started";}

function html(ctx){
  A=ctx;X=ctx.phases;var P=state(),esc=A.esc,pip=A.pip,role=A.role(),cur=X.phases.findIndex(function(p){return p.id===P.current;});
  var ph=X.phases.find(function(p){return p.id===(view||P.current);})||X.phases[0],idx=X.phases.indexOf(ph);
  var h='<h2>Phases</h2><p class="lead">The development, one phase at a time. Each phase has to pass its gate before the next one opens. The baseline is the plan as first agreed; anything that moves away from it goes through the change log with a reason and an approval.</p>';
  h+='<ol class="phstrip">'+X.phases.map(function(p,i){var s=i<cur?"done":i===cur?"now":"later";return '<li class="ph-'+s+(p===ph?" sel":"")+'"><button data-ph="'+p.id+'"><span class="n">'+i+'</span><span class="t">'+esc(p.name)+'</span><span class="s">'+(s==="done"?"Closed":s==="now"?"Current":"Upcoming")+'</span></button></li>';}).join("")+'</ol>';
  // phase card
  var checks=ph.gate.map(function(k){return [k].concat(gate(k,ph));}),ready=checks.every(function(c){return c[1];});
  h+='<section class="phcard"><h3>Phase '+idx+': '+esc(ph.name)+(idx===cur?' <span class="pip p-progress">Current</span>':idx<cur?' <span class="pip p-done">Closed</span>':'')+'</h3><p>'+esc(ph.goal)+'</p>';
  h+='<div class="phcols"><div><h4>Gate to close this phase</h4><ul class="gates">'+checks.map(function(c){return '<li class="'+(c[1]?"ok":"no")+'"><span class="mk" aria-hidden="true">'+(c[1]?"✓":"•")+'</span>'+esc(X.gates[c[0]])+' <span class="hint">('+esc(c[2])+')</span></li>';}).join("")+'</ul>';
  if(idx===cur&&ph.gate.indexOf("go-no-go")>=0) h+='<div class="dls" style="margin:6px 0 10px">'+(P.goNoGo?'<span class="hint">Recorded. </span><button class="btn" data-gng="">Clear</button>':'<button class="btn go" data-gng="Go"'+(role.k==="pm"?'':' disabled')+'>Record: Go</button><button class="btn no" data-gng="No-go"'+(role.k==="pm"?'':' disabled')+'>Record: No-go</button>'+(role.k==="pm"?'':'<span class="hint">Project manager records the go/no-go.</span>'))+'</div>';
  if(idx===cur&&cur<X.phases.length-1) h+='<button class="btn go" data-closeph="1"'+(ready&&role.k==="pm"?'':' disabled')+' title="'+(ready?(role.k==="pm"?"":"Switch to Project manager"):"Every gate check has to pass first")+'">Close phase '+idx+' and open phase '+(idx+1)+'</button>';
  if(P.gateLog.length) h+='<h4>Gate log</h4><ul class="gates">'+P.gateLog.map(function(g){return '<li class="ok"><span class="mk">✓</span>Phase '+esc(g.phase)+' closed by '+esc(g.who)+', '+A.fmtDate(g.date)+'</li>';}).join("")+'</ul>';
  h+='</div><div><h4>Approvals in this phase</h4>'+(ph.approvals.length?'<table class="lib"><thead><tr><th>ID</th><th>Approval</th><th>Agency</th><th>Status</th></tr></thead><tbody>'+ph.approvals.map(function(id){var a=X.approvals.find(function(x){return x.id===id;}),s=apprStatus(id);
    return '<tr><td class="id">'+esc(a.id)+'</td><td>'+esc(a.approval)+(a.applies_to_starter_valley!=="Yes"?' <span class="hint">('+esc(a.applies_to_starter_valley.toLowerCase())+')</span>':'')+'<div class="hint">'+esc(a.notes)+(a.depends_on?' · after '+esc(a.depends_on.replace(/;/g,", ")):'')+'</div></td><td>'+esc(a.agency)+'</td><td><select data-appr="'+a.id+'" aria-label="Status of '+esc(a.approval)+'">'+APPR_ST.map(function(x){return '<option'+(x===s?" selected":"")+'>'+x+'</option>';}).join("")+'</select></td></tr>';}).join("")+'</tbody></table>':'<p class="hint">No agency approvals in this phase. Inspections and field changes go through the change log.</p>')+'</div></div></section>';
  // baseline vs current
  h+='<h3 class="libh">Baseline vs current</h3><p class="lead">The concept plan (Rev A) and the criteria it was drawn to. A row changes only when a change is approved, so every drift has a reason and an approver.</p><div class="scroll"><table class="lib"><thead><tr><th>ID</th><th>Item</th><th>Baseline</th><th>Current</th><th>Approves</th><th>Source</th></tr></thead><tbody>';
  X.baseline.forEach(function(b){var c=currentValue(b),pend=P.changes.filter(function(x){return x.item===b.id&&x.status==="proposed";}).length;
    h+='<tr class="'+(c?"drift":"")+'"><td class="id">'+b.id+'</td><td>'+esc(b.name)+(b.where?' <a class="ref" data-sitefeat="'+esc(b.where)+'">map</a>':'')+'</td><td>'+esc(b.value)+' '+esc(b.unit)+'</td><td>'+(c?'<b>'+esc(c.to)+'</b><div class="hint">'+esc(c.id)+', approved by '+esc(lastBy(c,"approved"))+'</div>':'<span class="hint">As baseline</span>')+(pend?' <span class="stale">'+pend+' proposed</span>':'')+'</td><td>'+esc(approverFor(b))+'</td><td>'+(b.finding?'<a class="ref" data-f="'+b.finding+'">'+b.finding+'</a>':'')+'<div class="hint">'+esc(b.source)+'</div></td></tr>';});
  h+='</tbody></table></div>';
  // change log
  h+='<h3 class="libh">Change log <span class="ct">'+P.changes.length+'</span></h3><p class="lead">Every proposed change to the baseline: what, where, why, who asked, and who approved or rejected it. Approval follows the authority table below; entries are never deleted.</p>';
  h+=form?formHTML():'<div class="toolbar"><button class="btn" data-crnew="1">Propose a change</button></div>';
  P.changes.slice().reverse().forEach(function(c){var b=base(c.item),who=approverFor(b),can=role.n===who&&c.status==="proposed";
    var why=A.S.conflicts.find(function(x){return x.id===c.why;});
    h+='<article class="conf cr cr-'+c.status+'"><header><b>'+esc(c.id)+'. '+esc(b.name)+': '+esc(b.value)+' '+esc(b.unit)+' → '+esc(c.to)+'</b><span>'+pip(c.status==="proposed"?"proposed":c.status==="approved"?"done":"rejected")+'</span></header>'+
      '<div style="padding:10px 14px"><p style="margin:0 0 6px">'+esc(c.reason)+'</p><p class="hint" style="margin:0">Why: '+(why?'<a class="ref" data-gotab="conflicts">'+esc(why.id)+' '+esc(why.title)+'</a>':'<a class="ref" data-f="'+esc(c.why)+'">'+esc(c.why)+'</a>')+(b.where?' · Where: <a class="ref" data-sitefeat="'+esc(b.where)+'">'+esc(b.where)+' on the map</a>':'')+' · Approves: '+esc(who)+'</p>'+
      '<ol class="crh">'+c.history.map(function(e){return '<li><span class="td">'+A.fmtDate(e.date)+'</span> '+esc(e.who)+' <b>'+esc(e.action)+'</b>'+(e.note?': '+esc(e.note):'')+'</li>';}).join("")+'</ol></div>'+
      (c.status==="proposed"?'<footer><input type="text" id="crn-'+c.id+'" placeholder="Note for the record (optional)" aria-label="Approval note" style="flex:1;min-width:200px"><button class="btn go" data-crok="'+c.id+'"'+(can?'':' disabled')+'>Approve</button><button class="btn no" data-crno="'+c.id+'"'+(can?'':' disabled')+'>Reject</button>'+(can?'':'<span class="hint">Only the '+esc(who)+' can approve this.</span>')+'</footer>':'')+'</article>';});
  // authority + owners
  h+='<h3 class="libh">Who approves what</h3><div class="scroll"><table class="lib"><thead><tr><th>Change to</th><th>Approver in the hub</th><th>Real-world party</th></tr></thead><tbody>'+X.authority.map(function(a){return '<tr><td>'+esc(a.type)+'</td><td>'+esc(a.approver)+'</td><td>'+esc(a.party)+'</td></tr>';}).join("")+'</tbody></table></div>';
  h+='<h3 class="libh">Ownership register</h3><p class="lead">Who does each piece of work, who signs it off, who is consulted, and which agency approves it.</p><div class="scroll"><table class="lib"><thead><tr><th>Workstream</th><th>Responsible</th><th>Accountable</th><th>Consulted</th><th>Agency</th><th>Phases</th></tr></thead><tbody>'+
    X.owners.map(function(o){return '<tr><td>'+esc(o.workstream)+'</td><td>'+esc(o.responsible)+'</td><td>'+esc(o.accountable)+'</td><td>'+esc(o.consulted)+'</td><td>'+esc(o.agency)+'</td><td class="id">'+esc(o.phases)+'</td></tr>';}).join("")+'</tbody></table></div>';
  return h+'<p class="disc" style="margin-top:16px">Demonstration tool with a fictional project. Not for construction or professional use.</p>';
}
function lastBy(c,action){var e=c.history.filter(function(x){return x.action===action;}).pop();return e?e.who+", "+A.fmtDate(e.date):"";}
function formHTML(){var esc=A.esc;
  return '<div class="crform"><label>Baseline item<select id="crItem">'+X.baseline.map(function(b){return '<option value="'+b.id+'">'+b.id+' '+esc(b.name)+' ('+esc(b.value)+' '+esc(b.unit)+')</option>';}).join("")+'</select></label>'+
    '<label>Change it to<input type="text" id="crTo" placeholder="New value or arrangement"></label>'+
    '<label>Because of<select id="crWhy">'+A.S.conflicts.map(function(c){return '<option value="'+c.id+'">'+c.id+' '+esc(c.title)+'</option>';}).join("")+A.S.findings.map(function(f){return '<option value="'+f.id+'">'+f.id+' '+esc(f.text)+'</option>';}).join("")+'</select></label>'+
    '<label>Reason<textarea id="crReason" placeholder="What changed and why it matters"></textarea></label>'+
    '<div class="dls"><button class="btn go" data-crsave="1">Log the proposal</button><button class="btn" data-crcancel="1">Cancel</button></div></div>';}

/* returns true when it handled the click/change and the app should re-render */
function onEvent(t,ctx){A=ctx;X=ctx.phases;var P=state(),S=A.S,who=A.role().n,el;
  if((el=t.closest("[data-ph]"))){view=el.getAttribute("data-ph");return true;}
  if(t.hasAttribute&&t.hasAttribute("data-appr")){P.approvals[t.getAttribute("data-appr")]=t.value;return true;}
  if((el=t.closest("[data-gng]"))){var v=el.getAttribute("data-gng");P.goNoGo=v?{answer:v,who:who,date:today()}:null;return true;}
  if(t.closest("[data-closeph]")){var i=X.phases.findIndex(function(p){return p.id===P.current;});P.gateLog.push({phase:i+" "+X.phases[i].name,who:who,date:today()});P.current=X.phases[i+1].id;view=null;return true;}
  if(t.closest("[data-crnew]")){form=true;return true;}
  if(t.closest("[data-crcancel]")){form=false;return true;}
  if(t.closest("[data-crsave]")){var to=document.getElementById("crTo").value.trim(),rs=document.getElementById("crReason").value.trim();if(!to){document.getElementById("crTo").focus();return false;}
    var id="CR-"+String(P.changes.length+1).padStart(2,"0");P.changes.push({id:id,item:document.getElementById("crItem").value,to:to,why:document.getElementById("crWhy").value,reason:rs,by:who,date:today(),status:"proposed",history:[{date:today(),who:who,action:"proposed",note:rs}]});form=false;return true;}
  if((el=t.closest("[data-crok]"))||(el=t.closest("[data-crno]"))){var ok=el.hasAttribute("data-crok"),cid=el.getAttribute(ok?"data-crok":"data-crno"),c=P.changes.find(function(x){return x.id===cid;}),note=(document.getElementById("crn-"+cid)||{}).value||"";
    if(!c||approverFor(base(c.item))!==who)return false;c.status=ok?"approved":"rejected";c.history.push({date:today(),who:who,action:ok?"approved":"rejected",note:note.trim()});return true;}
  return false;}
window.HUB_PHASES_VIEW={html:html,onEvent:onEvent};
})();
