// Build a self-contained Cloudflare Worker with the public UI embedded.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
const files=Object.fromEntries(['index.html','style.css','app.js','activity.html','activity.js'].map(name=>[name,readFileSync('dist/'+name,'utf8')]));
async function handle(request, env, ctx, files){
 const path=new URL(request.url).pathname;
 if(path==='/api/portals'){
  async function get(url){const r=await fetch(url,{signal:AbortSignal.timeout(8500)});if(!r.ok)throw Error(r.status);return r.json()}
  const sources=[
   get('https://remotive.com/api/remote-jobs').then(d=>d.jobs.map(j=>({title:j.title,company:j.company_name,location:j.candidate_required_location||'Worldwide',url:j.url,date:j.publication_date,source:'Remotive',remote:true}))),
   get('https://himalayas.app/jobs/api?limit=20').then(d=>d.jobs.map(j=>({title:j.title,company:j.companyName,location:j.locationRestrictions?.join(', ')||'Worldwide',url:j.applicationLink,date:new Date(Number(j.pubDate)*1000).toISOString(),source:'Himalayas',remote:true})))
  ];
  for(const company of ['stripe','postman','razorpay']){
   sources.push(get('https://boards-api.greenhouse.io/v1/boards/'+company+'/jobs').then(data=>
    data.jobs.filter(j=>/\b(india|bengaluru|bangalore|hyderabad|pune|chennai|mumbai|delhi|noida|gurugram|gurgaon)\b/i.test(j.location?.name)).map(j=>({
     title:j.title,company,location:j.location.name,url:j.absolute_url,date:j.first_published||j.updated_at,updated:!j.first_published,source:'Greenhouse',remote:/remote/i.test(j.location.name)
    }))
   ));
  }
  for(const employer of ['Sutherland','SopraSteria1','Nagarro1']){
   sources.push((async()=>{
    const base='https://api.smartrecruiters.com/v1/companies/'+employer+'/postings';
    const list=await get(base+'?country=in&q=.NET&limit=5');
    const results=await Promise.allSettled(list.content.map(async item=>{
     const job=await get(base+'/'+encodeURIComponent(item.id));
     const description=Object.values(job.jobAd?.sections||{}).map(s=>s.text||'').join(' ').replace(/<[^>]*>/g,' ');
     return {title:job.name,company:job.company.name,location:[job.location.city,'India'].filter(Boolean).join(', '),description,url:job.postingUrl||job.applyUrl,date:job.releasedDate,source:'SmartRecruiters'};
    }));
    if(results.length&&results.every(r=>r.status==='rejected'))throw Error('Details unavailable');
    return results.filter(r=>r.status==='fulfilled').map(r=>r.value);
   })());
  }
  if(env.ADZUNA_APP_ID&&env.ADZUNA_APP_KEY){
   const params=new URLSearchParams({app_id:env.ADZUNA_APP_ID,app_key:env.ADZUNA_APP_KEY,sort_by:'date',results_per_page:'50'});
   sources.push(get('https://api.adzuna.com/v1/api/jobs/in/search/1?'+params).then(d=>d.results.map(j=>({title:j.title,company:j.company.display_name,location:j.location.display_name,url:j.redirect_url,date:j.created,source:'Adzuna',remote:/remote/i.test(j.title)}))));
  }
  const results=await Promise.allSettled(sources);
  const ok=results.filter(r=>r.status==='fulfilled');
  const res=Response.json({jobs:ok.flatMap(r=>r.value),successful:ok.length,total:sources.length},{status:ok.length?200:503,headers:{'cache-control':'public, max-age='+(ok.length===sources.length?21600:300)}});
  return res;
 }
 const name=path==='/'?'index.html':path.slice(1);
 if(!Object.hasOwn(files,name))return new Response('Page not found',{status:404});
 const types={'index.html':'text/html','style.css':'text/css','app.js':'text/javascript','activity.html':'text/html','activity.js':'text/javascript'};
 return new Response(files[name],{headers:{'content-type':types[name]+'; charset=utf-8'}});
}
mkdirSync('dist/server',{recursive:true});
writeFileSync('dist/server/index.js','const files='+JSON.stringify(files)+';\nconst handle='+handle.toString()+';\nexport default {fetch:(req,env,ctx)=>handle(req,env,ctx,files)};');
