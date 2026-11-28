"""Launch via streamlit run dashboard.py --server.address 127.0.0.1."""
import contextlib
import io
import os
from pathlib import Path
import tempfile
import streamlit as st
from assistant import database, run

st.set_page_config(page_title='Earlybird applicant desk')
st.title('Earlybird applicant desk')
search, applied, attempts=st.tabs(['Resume matches','Applied','Other attempts'])
with search:
    st.write('Find recent openings using the skills in your PDF and your preferred titles and locations.')
    with st.form('profile'):
        resume=st.file_uploader('Resume',type=['pdf'])
        name=st.text_input('Full name')
        email=st.text_input('Sender email (your configured SMTP mailbox)')
        roles=st.text_input('Role keywords, comma separated','developer,engineer')
        locations=st.text_input('Locations, comma separated','India,Bengaluru,Worldwide')
        minimum=st.number_input('Minimum matching skills',1,20,2)
        send=st.checkbox('Automatically email my resume to matching jobs that explicitly invite applications by email')
        submit=st.form_submit_button('Run job search')
    if submit:
        if not all([resume,name.strip(),email.strip(),roles.strip(),locations.strip()]):st.error('Complete the profile and attach a PDF.')
        elif send and not all(os.getenv(k) for k in ['SMTP_HOST','SMTP_USER','SMTP_PASSWORD']):st.error('Configure the SMTP environment variables to enable sending.')
        else:
            with tempfile.TemporaryDirectory() as temp:
                path=Path(temp)/'resume.pdf';path.write_bytes(resume.getvalue())
                profile=dict(name=name,email=email,resume=str(path),roles=[x.strip() for x in roles.split(',') if x.strip()],locations=[x.strip() for x in locations.split(',') if x.strip()],min_skills=minimum)
                output=io.StringIO()
                try:
                    with st.spinner('Checking portals and matching your resume'),contextlib.redirect_stdout(output):run(profile,send)
                except Exception as exc:st.error(str(exc))
                st.text(output.getvalue() or 'No recent matches.')
with database() as db:
    records=[dict(Role=r[0],Company=r[1],Posting=r[2],Recipient=r[3],Status=r[4],Time=r[5]) for r in db.execute('select role,company,url,recipient,state,stamp from history order by stamp desc')]
for tab,successful in [(applied,True),(attempts,False)]:
    with tab:
        rows=[r for r in records if (r['Status']=='Applied by email')==successful]
        if rows:st.dataframe(rows,hide_index=True)
        else:st.write('No applications here yet.')
