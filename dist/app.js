const $=id=>document.getElementById(id);
const feeds={Greenhouse:['stripe','razorpay','postman','cloudflare','twilio'],Lever:['spotify','meesho'],Ashby:['linear','notion','deel']};
const india=/\b(india|bengaluru|bangalore|hyderabad|pune|chennai|mumbai|delhi|noida|gurugram|gurgaon|kolkata|ahmedabad|kochi)\b/i;
let jobs=[],region='India',limit=40,loading=false,summary='';
const saved=new Set(JSON.parse(localStorage.getItem('earlybird-saved')||'[]'));
function el(tag,value){const e=document.createElement(tag);e.textContent=value;return e}
function link(label,url){const a=el('a',label);a.href=url;a.target='_blank';a.rel='noopener noreferrer';return a}
async function read(source,company){
 const endpoint={Greenhouse:'https://boards-api.greenhouse.io/v1/boards/'+company+'/jobs',Lever:'https://api.lever.co/v0/postings/'+company+'?mode=json',Ashby:'https://api.ashbyhq.com/posting-api/job-board/'+company}[source];
 const res=await fetch(endpoint,{signal:AbortSignal.timeout(12000)});if(!res.ok)throw Error(res.status);
 const data=await res.json();return (data.jobs||data).map(j=>({title:j.title||j.text,company,source,description:j.descriptionPlain||j.descriptionPlainText||'',location:j.location?.name||j.categories?.location||j.location||'Location unspecified',remote:j.isRemote||j.workplaceType==='remote',url:j.absolute_url||j.applyUrl||j.hostedUrl,date:new Date(j.first_published||j.publishedAt||j.createdAt||j.updated_at||0).getTime(),updated:!j.first_published&&!j.publishedAt&&!j.createdAt})).filter(j=>typeof j.location==='string'&&/^https:\/\//i.test(j.url));
}
let matchTerms=[];
const vocabulary=['.net','asp.net','c#','sql','dapper','blazor','azure','backend','frontend','full stack','software engineer','developer','engineering manager','data engineer','analyst','marketing','design','product manager','sales','recruiter','operations','python','java','javascript','typescript','react','angular','kubernetes','security','finance','accounting','customer support','devops'];
function normalize(t){return t.toLowerCase().replace(/full[- ]?stack/g,'full stack').replace(/back-end/g,'backend').replace(/front-end/g,'frontend')}
function matched(job){const text=normalize([job.title,job.description||''].join(' '));return matchTerms.filter(t=>text.includes(t))}
$('match').onclick=()=>{const value=normalize($('resume-text').value);matchTerms=vocabulary.filter(t=>value.includes(t));$('match-status').textContent=matchTerms.length?'Ranking by '+matchTerms.join(', '):'No recognized role or skill terms. Showing all roles.';limit=40;render()};
let fileVersion=0;
$('clear-match').onclick=()=>{fileVersion++;$('resume-text').value='';$('resume-file').value='';matchTerms=[];$('match-status').textContent='Resume cleared.';render()};
$('resume-file').onchange=async event=>{
 const version=++fileVersion,file=event.target.files[0];if(!file)return;
 $('match-status').textContent='Reading PDF…';
 try{
  const base='https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/build/';
  const pdfjs=await import(base+'pdf.min.mjs');pdfjs.GlobalWorkerOptions.workerSrc=base+'pdf.worker.min.mjs';
  const pdf=await pdfjs.getDocument({data:await file.arrayBuffer(),isEvalSupported:false}).promise;
  const pages=[];try{for(let n=1;n<=pdf.numPages;n++){const page=await pdf.getPage(n);const content=await page.getTextContent();pages.push(content.items.map(i=>i.str).join(' '))}}finally{await pdf.destroy()}
  if(version!==fileVersion)return;$('resume-text').value=pages.join(' ');$('match').click();
 }catch{if(version===fileVersion)$('match-status').textContent='Could not read this PDF. Paste your resume text to match jobs.'}
};
function searchText(value){
 return normalize(value).replace(/https?:\/\/[^\s<>]+/gi,' ').replace(/\bdot[ -]?net\b/g,'.net');
}
function render(){
 const q=$('query').value.trim().toLowerCase();
 let rows=jobs.filter(j=>(region==='Saved'?saved.has(j.url):region==='India'?india.test(j.location):region==='Remote'?j.remote||/remote/i.test(j.location):!india.test(j.location)&&j.location!=='Location unspecified')&&searchText([j.company,j.title,j.location,j.description||''].join(' ')).includes(searchText(q)));
 if(matchTerms.length)rows=rows.map(j=>({...j,terms:matched(j)})).filter(j=>j.terms.length).sort((a,b)=>b.terms.length-a.terms.length||b.date-a.date);
 $('status').textContent=(loading?'Checking employer boards…':summary)+' · '+rows.length+' matching roles';
 $('results').replaceChildren();for(const j of rows.slice(0,limit)){
 const row=el('article','');const save=el('button',saved.has(j.url)?'Saved':'Save');save.onclick=()=>{saved.has(j.url)?saved.delete(j.url):saved.add(j.url);localStorage.setItem('earlybird-saved',JSON.stringify([...saved]));render()};
 if(j.terms)row.append(el('small','Resume match · '+j.terms.join(', ')));
 row.append(el('small',j.company.toUpperCase()+' · '+j.source),el('h3',j.title),el('p',j.location+' · '+(j.date?(j.updated?'Updated ':'Posted ')+new Date(j.date).toLocaleDateString():'Date unavailable')),link('Apply at employer',j.url),document.createTextNode('　'),save);$('results').append(row)}
 $('more').hidden=rows.length<=limit;
 if(!rows.length&&!loading)$('results').append(el('p',region==='Saved'?'Saved openings appear here while listed.':'No listings in '+region+' matched '+(q?'“'+q+'”':'the current filters')+(matchTerms.length?' with resume matching enabled.':'.')+' '+jobs.length+' listings loaded across all regions.'));
 const term=encodeURIComponent(q||'software developer');$('boards').replaceChildren(...Object.entries({LinkedIn:'https://www.linkedin.com/jobs/search/?keywords='+term+'&location=India&sortBy=DD',Indeed:'https://in.indeed.com/jobs?q='+term+'&sort=date',Naukri:'https://www.naukri.com/'+encodeURIComponent((q||'software developer').replace(/\s+/g,'-'))+'-jobs',Wellfound:'https://wellfound.com/jobs'}).map(([k,v])=>link(k,v)));
}
async function portals(){
 const url='/api/portals';
 const response=await fetch(url,{signal:AbortSignal.timeout(12000)});
 if(!response.ok)throw Error('Portal feed unavailable');
 const data=await response.json();
 return data.jobs.filter(j=>/^https:\/\//i.test(j.url)).map(j=>({...j,date:Date.parse(j.date)||0,updated:Boolean(j.updated)}));
}
async function refresh(){if(loading)return;loading=true;$('refresh').disabled=true;render();const tasks=Object.entries(feeds).flatMap(([s,cs])=>cs.map(c=>read(s,c)));tasks.push(portals());const all=await Promise.allSettled(tasks);const ok=all.filter(a=>a.status==='fulfilled');if(ok.length)jobs=[...new Map(ok.flatMap(a=>a.value).map(j=>[j.url,j])).values()].sort((a,b)=>b.date-a.date);summary=ok.length?'Checked '+ok.length+'/'+all.length+' feeds at '+new Date().toLocaleTimeString():'Boards unavailable'+(jobs.length?' · Showing previous results':'');loading=false;$('refresh').disabled=false;render()}
for(const name of ['India','Remote','International','Saved']){const b=el('button',name);b.setAttribute('aria-pressed',name===region);b.onclick=()=>{region=name;limit=40;for(const n of b.parentNode.children)n.setAttribute('aria-pressed',n===b);render()};document.querySelector('nav').append(b)}
$('query').oninput=()=>{limit=40;render()};$('more').onclick=()=>{limit+=40;render()};$('refresh').onclick=refresh;refresh();setInterval(()=>{if(!document.hidden)refresh()},300000);
