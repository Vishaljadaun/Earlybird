"""Private job assistant. Run on the applicant's computer or personal worker."""
import argparse
import concurrent.futures
from datetime import datetime, timedelta, timezone
from email.message import EmailMessage
import hashlib
import json
import os
from pathlib import Path
import re
import smtplib
import sqlite3
import ssl
import time
from portal import collect
from pypdf import PdfReader

SKILLS=['.net','asp.net','c#','sql server','dapper','blazor','azure','javascript','react','angular','python','java','golang','docker','postgresql','kubernetes','typescript','node.js','aws','salesforce','figma','excel','accounting','recruitment']
def skills(content):
    return {s for s in SKILLS if re.search(r'(?<!\w)'+re.escape(s)+r'(?!\w)',content,re.I)}

def contact(description):
    # Only an address explicitly identified as a destination for applications.
    match=re.search(r'(?:apply (?:by email |via email )?(?:at|to)|(?:send|email) (?:your |a )?(?:resume|résumé|cv|application) to)\s*[:\-]?\s*([\w.+-]+@[\w.-]+\.[a-z]{2,})',description,re.I)
    return match[1].rstrip('.') if match else None

def database():
    db=sqlite3.connect('applications.sqlite',timeout=20)
    db.execute('create table if not exists history (id text primary key, role text, company text, url text, recipient text, state text, stamp text)')
    return db

def deliver(job,recipient,matched,profile,pdf):
    identity=hashlib.sha256((profile['email']+'|'+job['url']).encode()).hexdigest()
    msg=EmailMessage();msg['From']=profile['email'];msg['To']=recipient
    msg['Subject']='Application for '+job['title']
    msg.set_content(f"Hello {job['company']} hiring team,\n\nI would like to apply for {job['title']}. My resume includes experience with {', '.join(sorted(matched))}. I have attached it for your consideration.\n\n{profile['name']}")
    msg.add_attachment(pdf,maintype='application',subtype='pdf',filename='Resume.pdf')
    with database() as db:
        row=db.execute('insert or ignore into history values(?,?,?,?,?,?,?)',(identity,job['title'],job['company'],job['url'],recipient,'Sending',datetime.now(timezone.utc).isoformat()))
        if not row.rowcount:return
    state='Failed before send'
    try:
        with smtplib.SMTP_SSL(os.environ['SMTP_HOST'],int(os.getenv('SMTP_PORT','465')),context=ssl.create_default_context(),timeout=30) as smtp:
            smtp.login(os.environ['SMTP_USER'],os.environ['SMTP_PASSWORD'])
            state='Delivery uncertain'
            if not smtp.send_message(msg):state='Applied by email'
    finally:
        with database() as db:db.execute('update history set state=? where id=?',(state,identity))

def run(profile,send):
    path=Path(profile['resume']);pdf=path.read_bytes()
    mine=skills(' '.join(page.extract_text() or '' for page in PdfReader(path).pages))
    if not mine:raise ValueError('No recognized resume skills. Use a text-based PDF or extend SKILLS.')
    data=collect()
    print(f"Checked {len(data['jobs'])} listings.")
    if data['errors']: print('Unavailable boards:', ', '.join(data['errors']))
    match_count=0
    tasks=[]
    with concurrent.futures.ThreadPoolExecutor(3) as pool:
        for j in data['jobs']:
            try: posted=datetime.fromisoformat(j['date'].replace('Z','+00:00')).replace(tzinfo=None)
            except ValueError:continue
            if posted<datetime.now(timezone.utc).replace(tzinfo=None)-timedelta(days=3):continue
            if not any(x.lower() in j['title'].lower() for x in profile['roles']):continue
            if not any(x.lower() in j['location'].lower() for x in profile['locations']):continue
            matched=mine & skills(j['title']+' '+j['description'])
            if len(matched)<profile.get('min_skills',2):continue
            match_count+=1
            recipient=contact(j['description'])
            print(j['title'],j['url'],sorted(matched),recipient or 'Employer form required')
            if send and recipient:tasks.append(pool.submit(deliver,j,recipient,matched,profile,pdf))
        for task in tasks:
            try:task.result()
            except Exception as exc:print('Submission error:',type(exc).__name__)

    print(f'{match_count} matching jobs from the last 3 days.')
    if not send: print('Search only. No emails sent.')

if __name__=='__main__':
    cli=argparse.ArgumentParser();cli.add_argument('--profile',default='profile.json');cli.add_argument('--send',action='store_true');cli.add_argument('--watch',action='store_true');cli.add_argument('--history',action='store_true')
    args=cli.parse_args()
    if args.history:
        with database() as db:print(json.dumps([dict(zip(['role','company','url','recipient','state','time'],r)) for r in db.execute('select role,company,url,recipient,state,stamp from history order by stamp desc')],indent=2))
    else:
        while True:
            run(json.loads(Path(args.profile).read_text()),args.send)
            if not args.watch:break
            time.sleep(21600)
