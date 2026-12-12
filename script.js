/* Local storage backend: tasks, plans and photos are saved in this browser (localStorage). */
function localDB(){
  const KEY="elevate-tracker-v1",subs={};
  let data={};try{data=JSON.parse(localStorage.getItem(KEY)||"{}")}catch(e){}
  const persist=()=>{try{localStorage.setItem(KEY,JSON.stringify(data))}catch(e){note("Browser storage is full or blocked.")}};
  const snap=c=>({docs:Object.entries(data[c]||{}).map(([id,v])=>({id,data:()=>v})),metadata:{fromCache:false}});
  const fire=c=>(subs[c]||[]).forEach(f=>f(snap(c)));
  const col=c=>(data[c]=data[c]||{});
  return{
    collection:c=>({
      add:async o=>{col(c)["t"+Date.now().toString(36)+Math.random().toString(36).slice(2,6)]=o;persist();fire(c)},
      onSnapshot:ok=>{(subs[c]=subs[c]||[]).push(ok);setTimeout(()=>ok(snap(c)),0)}}),
    doc:path=>{const [c,id]=path.split("/");return{
      set:async o=>{col(c)[id]=o;persist();fire(c)},
      update:async o=>{col(c)[id]=Object.assign({},col(c)[id],o);persist();fire(c)},
      delete:async()=>{delete col(c)[id];persist();fire(c)}}},
    export:()=>JSON.stringify(data),
    import:j=>{data=JSON.parse(j);persist();Object.keys(subs).forEach(fire)}}}

const STAGES=["Ideas","In progress","In review","Client approval","Scheduled","Done"];
const SC={"Ideas":"#9b98b8","In progress":"#5b3df5","In review":"#d98a00","Client approval":"#ff5d8f","Scheduled":"#0aa5c0","Done":"#1f9d55"};
const TYPES={"Reel":"🎬","Post":"🖼️","Carousel":"🗂️","Story":"📱","Shoot":"📸","Ad campaign":"📣","Design":"🎨","Report":"📊","Client call":"📞","Other":"📌"};
const PLATS=["Instagram","Facebook","YouTube","Google","LinkedIn","Website","Other"];
const CLIENTS=["Cafe Buddys Espresso","Saanj Cafe","Cafe Hob"];
const TEAM=["Om","Yash","Shravan"];
let tasks=[],db=null,loaded=false,tab="Founders",who="All",q="",editing=null,armed=false;
const $=id=>document.getElementById(id);
function el(tag,cls,text){const e=document.createElement(tag);if(cls)e.className=cls;if(text!=null)e.textContent=text;return e}
const iso=d=>d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0");
const TODAY=iso(new Date());
const addDays=n=>{const d=new Date();d.setDate(d.getDate()+n);return iso(d)};
const stage=t=>STAGES.includes(t.status)?t.status:"Ideas";
const isLate=t=>t.due&&t.due<TODAY&&stage(t)!=="Done";
function rel(d){const a=new Date(d+"T00:00:00"),b=new Date(TODAY+"T00:00:00"),n=Math.round((a-b)/864e5);
  if(n===0)return"Today";if(n===1)return"Tomorrow";if(n===-1)return"Yesterday";
  return a.toLocaleDateString(undefined,{day:"numeric",month:"short"})}
function avatar(n,size){
  const s=el("span","av"),ph=photos[pk(n)];
  if(ph&&/^data:image\/(jpeg|png|webp);base64,/.test(ph)){s.style.backgroundImage="url("+ph+")";s.style.backgroundSize="cover";s.style.backgroundPosition="center"}
  else{s.textContent=(n||"?").trim().charAt(0).toUpperCase();let h=0;for(const c of n||"")h=(h*31+c.charCodeAt(0))%360;s.style.background="hsl("+h+" 55% 45%)"}
  if(size){s.style.width=s.style.height=size+"px";s.style.fontSize=Math.round(size/2.4)+"px"}
  return s}
function note(t){const n=$("note");n.textContent=t||"";n.hidden=!t}

async function save(id,patch){
  if(db){try{await db.doc("tasks/"+id).update(patch)}catch(e){note("Couldn’t save that change. Check your access and try again.")}}
  else{const t=tasks.find(x=>x.id===id);if(t)Object.assign(t,patch);render()}
}
async function create(t){
  if(db){try{await db.collection("tasks").add(t)}catch(e){note("Couldn’t add the task. Check your access and try again.")}}
  else{t.id="l"+Date.now();tasks.push(t);render()}
}
async function remove(id){
  if(db){try{await db.doc("tasks/"+id).delete()}catch(e){note("Couldn’t delete that task.")}}
  else{tasks=tasks.filter(x=>x.id!==id);render()}
}

function visible(){const s=q.toLowerCase();
  return tasks.filter(t=>(who==="All"||t.who===who)&&(!s||[t.title,t.client,t.notes,t.type,t.platform].join(" ").toLowerCase().includes(s)))}

function card(t){
  const st=stage(t),c=el("div","card");c.style.setProperty("--c",SC[st]);
  c.onclick=()=>openDlg(t);
  const b=el("div","badges");
  b.append(el("span","tag",(TYPES[t.type]||"📌")+" "+(t.type||"Task")));
  if(t.platform)b.append(el("span","tag",t.platform));
  if(t.client)b.append(el("span","tag client",t.client));
  c.append(b,el("div","t",t.title||"Untitled"));
  const f=el("div","foot");
  f.append(avatar(t.who));
  if(t.due){const d=el("span","due"+(isLate(t)?" late":(t.due<=addDays(2)&&st!=="Done"?" soon":"")),"📅 "+rel(t.due));f.append(d)}
  if(t.pri==="High")f.append(el("span","due late","● High"));
  if(t.link)f.append(el("span",null,"🔗"));
  f.append(el("span","sp"));
  const i=STAGES.indexOf(st);
  [[-1,"‹","Move back"],[1,"›","Move forward"]].forEach(([d,s,l])=>{
    const m=el("button","mv",s);m.type="button";m.setAttribute("aria-label",l);m.disabled=!STAGES[i+d];
    m.onclick=e=>{e.stopPropagation();save(t.id,{status:STAGES[i+d]})};f.append(m)});
  c.append(f);return c;
}

function board(list){
  const b=el("div","board");
  STAGES.forEach(s=>{
    const items=list.filter(t=>stage(t)===s).sort((a,c)=>(a.due||"9999").localeCompare(c.due||"9999"));
    const col=el("div","col"),h=el("h2",null,s);h.append(el("i",null,String(items.length)));col.append(h);
    if(!items.length)col.append(el("div","empty","Nothing here"));
    items.forEach(t=>col.append(card(t)));b.append(col)});
  return b;
}

function seg(items){const s=el("div","seg");
  STAGES.forEach(st=>{const n=items.filter(t=>stage(t)===st).length;if(n){const i=el("i");i.style.flex=n;i.style.background=SC[st];i.title=st+": "+n;s.append(i)}});
  return s}
function summary(items){
  const open=items.filter(t=>stage(t)!=="Done"),k=el("div","kv");
  [["Open",open.length],["Overdue",open.filter(isLate).length],["Due this week",open.filter(t=>t.due&&t.due>=TODAY&&t.due<=addDays(7)).length],["Awaiting client",items.filter(t=>stage(t)==="Client approval").length],["Done",items.length-open.length]]
   .forEach(([a,n])=>{const x=el("span",null,a+" ");x.append(el("b",null,String(n)));k.append(x)});
  return k}

function groups(list,key,defaults,icon){
  const names=[...new Set([...defaults,...list.map(t=>t[key]).filter(Boolean)])];
  const g=el("div","grid");
  names.forEach(n=>{
    const items=list.filter(t=>t[key]===n),p=el("div","panel"),h=el("h3");
    if(icon)h.append(avatar(n));h.append(el("span",null,n));p.append(h,seg(items),summary(items));
    const next=items.filter(t=>stage(t)!=="Done"&&t.due).sort((a,c)=>a.due.localeCompare(c.due))[0];
    if(next){const x=el("div","kv");x.style.marginTop="10px";x.append(document.createTextNode("Next: "),el("b",null,next.title+" · "+rel(next.due)));p.append(x)}
    g.append(p)});
  const lg=el("div","kv");lg.style.margin="12px 2px 0";
  STAGES.forEach(s=>{const x=el("span",null,"● "+s);x.style.color=SC[s];lg.append(x)});
  const w=el("div");w.append(g,lg);return w}

function render(){
  $("date").textContent=new Date().toLocaleDateString(undefined,{weekday:"long",day:"numeric",month:"long"});
  const list=visible(),open=tasks.filter(t=>stage(t)!=="Done");
  renderToday();
  const S=$("stats");S.replaceChildren();
  [["Open tasks",open.length,""],["Due this week",open.filter(t=>t.due&&t.due>=TODAY&&t.due<=addDays(7)).length,"warn"],["Overdue",open.filter(isLate).length,"bad"],["With client",tasks.filter(t=>stage(t)==="Client approval").length,""],["Scheduled",tasks.filter(t=>stage(t)==="Scheduled").length,""],["Done",tasks.length-open.length,"good"]]
   .forEach(([l,n,c])=>{const d=el("div","stat "+c);d.append(el("b",null,loaded||!db?String(n):"–"),el("span",null,l));S.append(d)});
  const T=$("tabs");T.replaceChildren();
  ["Founders","Board","Calendar","Team","Clients"].forEach(n=>{const b=el("button","tab"+(n===tab?" on":""),n);b.onclick=()=>{tab=n;render()};T.append(b)});
  const people=[...new Set([...TEAM,...tasks.map(t=>t.who).filter(Boolean)])];
  if(who!=="All"&&!people.includes(who))who="All";
  const C=$("chips");C.replaceChildren();
  ["All",...people].forEach(p=>{const b=el("button","chip"+(p===who?" on":"")+(p==="All"?" all":""));
    if(p!=="All")b.append(avatar(p));b.append(document.createTextNode(p));b.onclick=()=>{who=p;render()};C.append(b)});
  const V=$("view");V.replaceChildren();
  V.append(tab==="Founders"?founders():tab==="Board"?board(list):tab==="Calendar"?calendar(list):tab==="Team"?groups(list,"who",TEAM,true):groups(list,"client",CLIENTS,false));
  const fill=(id,vals)=>{const d=$(id);d.replaceChildren();[...new Set(vals)].forEach(v=>{const o=el("option");o.value=v;d.append(o)})};
  fill("cl",[...CLIENTS,...tasks.map(t=>t.client).filter(Boolean)]);fill("tm",people);
}

function fillSel(id,vals){const s=$(id);s.replaceChildren();vals.forEach(v=>s.append(el("option",null,v)))}
fillSel("type",Object.keys(TYPES));fillSel("plat",PLATS);fillSel("stage",STAGES);
function openDlg(t,pre){
  editing=t||null;armed=false;$("del").textContent="Delete";$("del").hidden=!t;
  $("dh").textContent=t?"Edit task":"New task";
  $("title").value=t?t.title||"":"";$("client").value=t?t.client||"":"";$("who").value=t?t.who||"":(who!=="All"?who:"");
  $("type").value=t&&TYPES[t.type]?t.type:"Post";$("plat").value=t&&PLATS.includes(t.platform)?t.platform:"Instagram";
  $("due").value=t?t.due||"":"";$("pri").value=t?t.pri||"Medium":"Medium";$("stage").value=t?stage(t):"Ideas";
  $("link").value=t?t.link||"":"";$("notes").value=t?t.notes||"":"";
  if(pre){if(pre.due)$("due").value=pre.due;if(pre.client)$("client").value=pre.client;if(pre.who)$("who").value=pre.who}
  $("dlg").showModal();
}
$("add").onclick=()=>openDlg(null);
$("cancel").onclick=()=>$("dlg").close();
$("del").onclick=()=>{if(!armed){armed=true;$("del").textContent="Tap again to delete";return}$("dlg").close();remove(editing.id)};
$("q").oninput=e=>{q=e.target.value.trim();render()};
$("f").addEventListener("submit",e=>{
  e.preventDefault();
  const link=$("link").value.trim();
  const t={title:$("title").value.trim(),client:$("client").value.trim(),who:$("who").value.trim(),type:$("type").value,platform:$("plat").value,due:$("due").value,pri:$("pri").value,status:$("stage").value,link:/^https?:\/\//i.test(link)?link:"",notes:$("notes").value.trim()};
  if(!t.title||!t.who)return;
  $("dlg").close();
  if(editing)save(editing.id,t);else{t.created=Date.now();create(t)}
});

let calClient="All",calMonth=TODAY.slice(0,7),plans={},prules=[];
const DOW=[["Mon",1],["Tue",2],["Wed",3],["Thu",4],["Fri",5],["Sat",6],["Sun",0]];
const slug=s=>(s||"").toLowerCase().replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"");
function monthShift(n){const [y,m]=calMonth.split("-").map(Number);const d=new Date(y,m-1+n,1);calMonth=d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0");render()}

function calendar(list){
  const w=el("div"),bar=el("div","calbar");
  const mk=(t,f)=>{const b=el("button","btn",t);b.type="button";b.onclick=f;return b};
  const [y,m]=calMonth.split("-").map(Number);
  const h=el("h3",null,new Date(y,m-1,1).toLocaleDateString(undefined,{month:"long",year:"numeric"}));
  const sel=el("select");sel.setAttribute("aria-label","Client");
  [...new Set(["All",...CLIENTS,...tasks.map(t=>t.client).filter(Boolean)])].forEach(c=>{const o=el("option",null,c==="All"?"All clients":c);o.value=c;if(c===calClient)o.selected=true;sel.append(o)});
  sel.onchange=()=>{calClient=sel.value;render()};
  bar.append(mk("‹",()=>monthShift(-1)),h,mk("›",()=>monthShift(1)),mk("Today",()=>{calMonth=TODAY.slice(0,7);render()}),sel);
  const wrap=el("div","cal"),g=el("div","calg");
  DOW.forEach(([n])=>g.append(el("div","dh",n)));
  const lead=(new Date(y,m-1,1).getDay()+6)%7,days=new Date(y,m,0).getDate();
  for(let i=0;i<lead;i++)g.append(el("div","day o"));
  for(let d=1;d<=days;d++){
    const ds=calMonth+"-"+String(d).padStart(2,"0");
    const items=list.filter(t=>t.due===ds&&(calClient==="All"||t.client===calClient));
    const c=el("div","day"+(ds===TODAY?" td":""));c.append(el("div","dn",String(d)));
    items.slice(0,3).forEach(t=>{
      const x=el("div","ch",(TYPES[t.type]||"📌")+" "+(t.title||""));
      x.style.setProperty("--c",SC[stage(t)]);x.title=(t.client?t.client+" · ":"")+(t.who||"")+" · "+stage(t);
      if(stage(t)==="Done")x.style.opacity=".55";
      x.onclick=e=>{e.stopPropagation();openDlg(t)};c.append(x)});
    if(items.length>3)c.append(el("div","more","+"+(items.length-3)+" more"));
    c.onclick=()=>openDlg(null,{due:ds,client:calClient==="All"?"":calClient});
    g.append(c)}
  wrap.append(g);w.append(bar,wrap);return w}

function renderToday(){
  const box=$("today");box.replaceChildren();
  const mine=tasks.filter(t=>who==="All"||t.who===who);
  const td=mine.filter(t=>t.due===TODAY).sort((a,b)=>(stage(a)==="Done")-(stage(b)==="Done"));
  const late=mine.filter(isLate).length;
  const h=el("h2",null,"Today · "+new Date().toLocaleDateString(undefined,{weekday:"long",day:"numeric",month:"short"}));
  h.append(el("span","pill",td.filter(t=>stage(t)!=="Done").length+" to do"));
  if(late)h.append(el("span","pill bad",late+" overdue"));
  box.append(h);
  if(!td.length){box.append(el("div","empty","Nothing due today. Use “Plan month” to fill a client’s calendar automatically."));return}
  [...new Set(td.map(t=>t.client||"No client"))].forEach(n=>{
    box.append(el("div","cg",n));
    td.filter(t=>(t.client||"No client")===n).forEach(t=>{
      const done=stage(t)==="Done",r=el("div","trow");r.onclick=()=>openDlg(t);
      const ck=el("button","mv",done?"✓":"");ck.type="button";ck.setAttribute("aria-label","Toggle done");
      ck.onclick=e=>{e.stopPropagation();save(t.id,{status:done?"In progress":"Done"})};
      const tt=el("div","tt"),title=el("span",null,(TYPES[t.type]||"📌")+" "+(t.title||"Untitled"));
      if(done)title.style.textDecoration="line-through";
      tt.append(title,el("small",null,[t.platform,stage(t)].filter(Boolean).join(" · ")));
      r.append(ck,tt,avatar(t.who));box.append(r)})})}

const pdlg=$("pdlg");
function genPlan(){
  const m=$("pmonth").value,c=$("pclient").value.trim();if(!m||!c)return[];
  const [y,mo]=m.split("-").map(Number),n=new Date(y,mo,0).getDate(),out=[];
  for(let d=1;d<=n;d++){
    const ds=m+"-"+String(d).padStart(2,"0"),dw=new Date(y,mo-1,d).getDay();
    if($("pskip").checked&&ds<TODAY)continue;
    prules.forEach(r=>{
      if(r.days.includes(dw)&&!tasks.some(x=>x.planned&&x.client===c&&x.due===ds&&x.type===r.type&&x.platform===r.plat)&&!out.some(o=>o.due===ds&&o.type===r.type&&o.platform===r.plat))
        out.push({due:ds,type:r.type,platform:r.plat})})}
  return out}
function rulesUI(){
  const R=$("rules");R.replaceChildren();
  prules.forEach((r,i)=>{
    const row=el("div","rule");
    const ty=el("select");Object.keys(TYPES).forEach(k=>{const o=el("option",null,k);if(k===r.type)o.selected=true;ty.append(o)});
    ty.onchange=()=>{r.type=ty.value;rulesUI()};
    const pl=el("select");PLATS.forEach(k=>{const o=el("option",null,k);if(k===r.plat)o.selected=true;pl.append(o)});
    pl.onchange=()=>{r.plat=pl.value;rulesUI()};
    row.append(ty,pl);
    DOW.forEach(([n,v])=>{const b=el("button","dy"+(r.days.includes(v)?" on":""),n);b.type="button";
      b.onclick=()=>{r.days=r.days.includes(v)?r.days.filter(x=>x!==v):[...r.days,v];rulesUI()};row.append(b)});
    const x=el("button","mv","✕");x.type="button";x.setAttribute("aria-label","Remove rule");x.onclick=()=>{prules.splice(i,1);rulesUI()};
    row.append(x);R.append(row)});
  $("ppreview").textContent="Will create "+genPlan().length+" new tasks";
}
function loadPlan(){const p=plans[slug($("pclient").value)];
  if(p){prules=(p.rules||[]).map(r=>({type:r.type,plat:r.plat,days:[...(r.days||[])]}));if(p.who)$("pwho").value=p.who}}
function openPlan(){
  $("pclient").value=calClient!=="All"?calClient:"";$("pmonth").value=calMonth;$("pwho").value=who!=="All"?who:"";
  prules=[{type:"Reel",plat:"Instagram",days:[1,4]},{type:"Post",plat:"Instagram",days:[2,5]}];
  loadPlan();rulesUI();pdlg.showModal()}
$("plan").onclick=openPlan;
$("pcancel").onclick=()=>pdlg.close();
$("addrule").onclick=()=>{prules.push({type:"Post",plat:"Instagram",days:[3]});rulesUI()};
$("pclient").addEventListener("change",()=>{loadPlan();rulesUI()});
["pmonth","pskip"].forEach(id=>$(id).addEventListener("change",rulesUI));
$("pf").addEventListener("submit",async e=>{
  e.preventDefault();
  const c=$("pclient").value.trim(),wh=$("pwho").value.trim();if(!c||!wh)return;
  const list=genPlan(),now=Date.now(),mk=(p,i)=>({title:p.type+" · "+c,client:c,who:wh,type:p.type,platform:p.platform,due:p.due,pri:"Medium",status:"Ideas",link:"",notes:"",planned:true,created:now+i});
  const plan={client:c,who:wh,rules:prules.map(r=>({type:r.type,plat:r.plat,days:r.days}))};
  pdlg.close();
  if(db){try{await Promise.all([db.doc("plans/"+slug(c)).set(plan),...list.map((p,i)=>db.collection("tasks").add(mk(p,i)))])}catch(err){note("Couldn’t create the calendar. Check your access and try again.")}}
  else{plans[slug(c)]=plan;list.forEach((p,i)=>tasks.push(Object.assign(mk(p,i),{id:"l"+now+i})))}
  calClient=c;calMonth=$("pmonth").value;tab="Calendar";render();
});

let photos={};
const pk=n=>(n||"").trim().split(/\s+/)[0].toLowerCase();
const FOUNDERS=[{k:"Om",name:"Om Kautuke",role:"Client Strategy Director"},{k:"Yash",name:"Yash Bhosale",role:"Content Production Director"},{k:"Shravan",name:"Shravan Kute",role:"Creative Design Director"}];

function founders(){
  const s=q.toLowerCase(),all=tasks.filter(t=>!s||[t.title,t.client,t.notes,t.type,t.platform].join(" ").toLowerCase().includes(s));
  const mine=(t,f)=>pk(t.who)===f.k.toLowerCase();
  const cols=FOUNDERS.map(f=>Object.assign({},f,{items:all.filter(t=>mine(t,f))}));
  const rest=all.filter(t=>!FOUNDERS.some(f=>mine(t,f)));
  if(rest.length)cols.push({k:"",name:"Team & others",role:"Other assignees",items:rest});
  const b=el("div","board");b.style.gridTemplateColumns="repeat("+cols.length+",minmax(270px,1fr))";
  cols.forEach(f=>{
    const col=el("div","col"),head=el("div","fhead");
    if(f.k){const a=avatar(f.k,64);a.classList.add("up");a.title="Tap to change photo";a.onclick=()=>pickPhoto(f.k);head.append(a)}
    const info=el("div");info.append(el("div","fname",f.name),el("div","frole",f.role));head.append(info);col.append(head);
    const open=f.items.filter(t=>stage(t)!=="Done"),k=el("div","kv");
    [["Open",open.length],["Today",open.filter(t=>t.due===TODAY).length],["Overdue",open.filter(isLate).length],["Done",f.items.length-open.length]]
     .forEach(([a,n])=>{const x=el("span",null,a+" ");x.append(el("b",null,String(n)));k.append(x)});
    k.style.margin="8px 2px 4px";col.append(k);
    if(f.k){const ad=el("button","btn","+ Task for "+f.k);ad.type="button";ad.style.cssText="width:100%;margin:6px 0 4px";ad.onclick=()=>openDlg(null,{who:f.k});col.append(ad)}
    if(!open.length)col.append(el("div","empty","No open tasks"));
    STAGES.filter(st=>st!=="Done").forEach(st=>{
      const it=open.filter(t=>stage(t)===st).sort((a,c)=>(a.due||"9999").localeCompare(c.due||"9999"));
      if(!it.length)return;
      const h=el("div","cg",st+" · "+it.length);h.style.color=SC[st];col.append(h);
      it.forEach(t=>col.append(card(t)))});
    b.append(col)});
  return b}

function pickPhoto(k){
  const inp=document.createElement("input");inp.type="file";inp.accept="image/*";
  inp.onchange=()=>{
    const f=inp.files[0];if(!f)return;
    const img=new Image(),url=URL.createObjectURL(f);
    img.onload=async()=>{
      const c=document.createElement("canvas");c.width=c.height=200;
      const m=Math.min(img.width,img.height);
      c.getContext("2d").drawImage(img,(img.width-m)/2,(img.height-m)/2,m,m,0,0,200,200);
      URL.revokeObjectURL(url);
      const data=c.toDataURL("image/jpeg",0.82),id=k.toLowerCase();
      if(db){try{await db.doc("people/"+id).set({photo:data})}catch(e){note("Couldn’t save the photo. Check your access and try again.")}}
      else{photos[id]=data;render()}};
    img.onerror=()=>note("That file couldn’t be read as an image.");
    img.src=url};
  inp.click()}

(async function(){
  render();
  db=localDB();
  $("bk").onclick=()=>{const a=document.createElement("a");a.href=URL.createObjectURL(new Blob([db.export()],{type:"application/json"}));a.download="elevate-tracker-backup-"+TODAY+".json";a.click()};
  $("rs").onclick=()=>{const i=document.createElement("input");i.type="file";i.accept=".json";i.onchange=async()=>{try{db.import(await i.files[0].text())}catch(e){note("That backup file couldn’t be read.")}};i.click()};
  if(!db){note("Shared storage isn’t available in this view, so tasks here won’t be saved or shared. Open the published link while signed in to claude.ai.");return}
  db.collection("people").onSnapshot(sn=>{photos={};sn.docs.forEach(d=>{photos[d.id]=(d.data()||{}).photo});render()},()=>{});
  db.collection("plans").onSnapshot(sn=>{plans={};sn.docs.forEach(d=>{plans[d.id]=d.data()})},()=>{});
  const timer=setTimeout(()=>note("Still trying to reach shared data… what you see may be out of date."),10000);
  db.collection("tasks").onSnapshot(snap=>{
    tasks=snap.docs.map(d=>Object.assign({},d.data(),{id:d.id}));
    if(!snap.metadata||!snap.metadata.fromCache){clearTimeout(timer);note("")}
    loaded=true;render();
  },()=>{clearTimeout(timer);loaded=true;note("Couldn’t load shared tasks right now.");render()});
})();
