"""Public feed builder. Never reads applicant profiles."""
import concurrent.futures
import html
import json
import os
import urllib.parse
import re
import urllib.request
from datetime import datetime, timezone
from pathlib import Path

def read(url):
    req = urllib.request.Request(url, headers={"User-Agent": "Earlybird-Job-Radar/1.0", "Accept":"application/json"})
    with urllib.request.urlopen(req, timeout=25) as res:
        return json.load(res)

def text(value):
    return ' '.join(html.unescape(re.sub('<[^>]+>', ' ', value or '')).split())

def remotive():
    return [dict(title=j['title'], company=j['company_name'], location=j['candidate_required_location'] or 'Worldwide', url=j['url'], date=j['publication_date'], description=text(j['description']), remote=True, source='Remotive') for j in read('https://remotive.com/api/remote-jobs')['jobs']]

def himalayas():
    return [dict(title=j['title'], company=j['companyName'], location=', '.join(j.get('locationRestrictions') or ['Worldwide']), url=j['applicationLink'], date=datetime.fromtimestamp(int(j['pubDate']), timezone.utc).isoformat(), description=text(j.get('description')), remote=True, source='Himalayas') for j in read('https://himalayas.app/jobs/api?limit=20')['jobs']]

def lever(company):
    return [dict(title=j['text'], company=company, location=j['categories'].get('location',''), url=j['applyUrl'], date=datetime.fromtimestamp(j['createdAt']/1000, timezone.utc).isoformat() if j.get('createdAt') else '', description=text(j.get('descriptionPlain','')+' '+j.get('additionalPlain','')), remote=j.get('workplaceType')=='remote', source='Lever') for j in read('https://api.lever.co/v0/postings/'+company+'?mode=json')]

def adzuna():
    query=urllib.parse.urlencode(dict(app_id=os.environ['ADZUNA_APP_ID'],app_key=os.environ['ADZUNA_APP_KEY'],sort_by='date',results_per_page=50))
    rows=read('https://api.adzuna.com/v1/api/jobs/in/search/1?'+query)['results']
    return [dict(title=j['title'],company=j['company']['display_name'],location=j['location']['display_name'],url=j['redirect_url'],date=j['created'],description=text(j['description']),remote='remote' in j['title'].lower(),source='Adzuna') for j in rows]

def collect():
    providers={'Remotive':remotive,'Himalayas':himalayas}
    if os.getenv('ADZUNA_APP_ID') and os.getenv('ADZUNA_APP_KEY'): providers['Adzuna India']=adzuna
    for c in ['atlassian','plaid','spotify','dreamsports','meesho']:
        providers['Lever/'+c]=lambda c=c:lever(c)
    jobs=[]; errors=[]
    with concurrent.futures.ThreadPoolExecutor(5) as pool:
        for name, future in [(k,pool.submit(f)) for k,f in providers.items()]:
            try: jobs.extend(future.result())
            except Exception as exc: errors.append(f'{name}: {type(exc).__name__}')
    return dict(jobs=jobs,errors=errors,checked=datetime.now(timezone.utc).isoformat())

if __name__=='__main__':
    data=collect()
    if not data['jobs']: raise SystemExit(str(data['errors']))
    Path('dist/feed.json').write_text(json.dumps(data))
