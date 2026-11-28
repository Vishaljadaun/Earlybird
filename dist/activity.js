const endpoint='https://api.github.com/repos/Vishaljadaun/Earlybird/issues/1/comments?per_page=100';
const byId=id=>document.getElementById(id);
const reports=new Map();
let previous=0;
function element(tag,value){const node=document.createElement(tag);node.textContent=value;return node}
async function page(number){
 const response=await fetch(endpoint+'&page='+number,{signal:AbortSignal.timeout(15000)});
 if(!response.ok)throw Error('GitHub returned '+response.status);
 return {comments:await response.json(),links:response.headers.get('Link')||''};
}
function ingest(comments){
 for(const item of comments){
  if(item.user?.login?.toLowerCase()!=='vishaljadaun')continue;
  try{
   const r=JSON.parse(item.body);
   if(r.version!==1||!Number.isFinite(Date.parse(r.run))||!['completed','partial','failed'].includes(r.status)||!Array.isArray(r.applied))continue;
   const prior=reports.get(r.run);
   if(!prior||prior.id<item.id)reports.set(r.run,{...r,id:item.id});
  }catch{}
 }
}
function render(){
 const runs=byId('runs'),applied=byId('applied');runs.replaceChildren();applied.replaceChildren();
 const urls=new Set();
 for(const r of [...reports.values()].sort((a,b)=>Date.parse(b.run)-Date.parse(a.run))){
  const when=new Date(r.run).toLocaleString();
  const row=element('article','');row.append(element('strong',when+' · '+r.status),element('p',(r.checked??'Unknown')+' checked · '+(r.matched??'Unknown')+' matched · '+r.applied.length+' sent'));runs.append(row);
  for(const j of r.applied){
   if(!j||typeof j.url!=='string'||!/^https:\/\//i.test(j.url)||urls.has(j.url))continue;
   urls.add(j.url);const card=element('article',''),link=element('a','View job posting');link.href=j.url;link.target='_blank';link.rel='noopener noreferrer';
   card.append(element('h3',j.role),element('p',j.company+' · '+when),link);applied.append(card);
  }
 }
 if(!runs.children.length)runs.append(element('p','Waiting for the first cloud scan report.'));
 if(!applied.children.length)applied.append(element('p','No confirmed applications in the loaded scan history.'));
 byId('older').hidden=!previous;
}
async function load(older=false){
 const refresh=byId('refresh');if(refresh.disabled)return;refresh.disabled=true;byId('older').disabled=true;
 try{
  let n=older?previous:1;let result=await page(n);
  if(!older){
   const last=result.links.match(/<([^>]+)>; rel="last"/);
   if(last){n=Number(new URL(last[1]).searchParams.get('page'));result=await page(n)}
   reports.clear();
  }
  ingest(result.comments);previous=Math.max(0,n-1);render();byId('status').textContent='Activity checked at '+new Date().toLocaleTimeString();
 }catch(e){byId('status').textContent='Could not refresh activity. Use the activity log below or try again.'}
 finally{refresh.disabled=false;byId('older').disabled=false}
}
byId('refresh').onclick=()=>load();byId('older').onclick=()=>load(true);load();
