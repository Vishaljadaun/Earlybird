// Build a self-contained Cloudflare Worker with the public UI embedded.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
const files=Object.fromEntries(['index.html','style.css','app.js'].map(name=>[name,readFileSync('dist/'+name,'utf8')]));
async function handle(request, env, ctx, files){
 const path=new URL(request.url).pathname;
 if(path==='/api/portals'){
  const cache=caches.default;
  const key=new Request(new URL('/api/portals',request.url));
  const cached=await cache.match(key);if(cached)return cached;
  async function get(url){const r=await fetch(url,{signal:AbortSignal.timeout(8500)});if(!r.ok)throw Error(r.status);return r.json()}
  const sources=[
   get('https://remotive.com/api/remote-jobs').then(d=>d.jobs.map(j=>({title:j.title,company:j.company_name,location:j.candidate_required_location||'Worldwide',url:j.url,date:j.publication_date,source:'Remotive',remote:true}))),
   get('https://himalayas.app/jobs/api?limit=20').then(d=>d.jobs.map(j=>({title:j.title,company:j.companyName,location:j.locationRestrictions?.join(', ')||'Worldwide',url:j.applicationLink,date:new Date(Number(j.pubDate)*1000).toISOString(),source:'Himalayas',remote:true})))
  ];
  if(env.ADZUNA_APP_ID&&env.ADZUNA_APP_KEY){
   const params=new URLSearchParams({app_id:env.ADZUNA_APP_ID,app_key:env.ADZUNA_APP_KEY,sort_by:'date',results_per_page:'50'});
   sources.push(get('https://api.adzuna.com/v1/api/jobs/in/search/1?'+params).then(d=>d.results.map(j=>({title:j.title,company:j.company.display_name,location:j.location.display_name,url:j.redirect_url,date:j.created,source:'Adzuna',remote:/remote/i.test(j.title)}))));
  }
  const results=await Promise.allSettled(sources);
  const ok=results.filter(r=>r.status==='fulfilled');
  const res=Response.json({jobs:ok.flatMap(r=>r.value),successful:ok.length,total:sources.length},{status:ok.length?200:503,headers:{'cache-control':'public, max-age='+(ok.length===sources.length?21600:300)}});
  if(ok.length)ctx.waitUntil(cache.put(key,res.clone()));return res;
 }
 const name=path==='/'?'index.html':path.slice(1);
 if(!Object.hasOwn(files,name))return new Response('Page not found',{status:404});
 const types={'index.html':'text/html','style.css':'text/css','app.js':'text/javascript'};
 return new Response(files[name],{headers:{'content-type':types[name]+'; charset=utf-8'}});
}
mkdirSync('dist/server',{recursive:true});
writeFileSync('dist/server/index.js','const files='+JSON.stringify(files)+';\nconst handle='+handle.toString()+';\nexport default {fetch:(req,env,ctx)=>handle(req,env,ctx,files)};');
