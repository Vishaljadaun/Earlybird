# Earlybird Job Radar
India-first job discovery with remote and international views, local bookmarks, direct employer applications and external search links. Serve dist with python3 -m http.server 8000 --directory dist. No dependencies or account required. Publish dist on any static host. Licensed under Apache-2.0.

The visible tab polls 11 configured employer boards every five minutes. Edit feeds in dist/app.js to add boards. Source availability and browser CORS policies affect coverage. Dates marked Updated can refer to an older vacancy. Remote eligibility varies by employer. Employer application forms handle personal data. Search links do not ingest third-party listings.

## Portal data inside the feed
The public app also merges a GitHub Actions snapshot of Remotive, Himalayas and configured Lever boards every time it refreshes. Remotive delays its public feed by 24 hours. Himalayas covers its most recent 20 results per snapshot. The scheduled snapshot runs every six hours, subject to GitHub scheduling. Add ADZUNA_APP_ID and ADZUNA_APP_KEY as Actions secrets to enable the latest 50 Adzuna India listings. Run the Refresh public portal feed workflow manually for an immediate update. The workflow needs contents write permission. Each snapshot contains source and date. Restore older snapshots from Git if needed.

## Private resume desk and email applications
Install Python 3.11+, then run:

    python -m pip install -r requirements.txt
    python -m streamlit run dashboard.py --server.address 127.0.0.1

Upload a text-based PDF, specify role/location and minimum skills, then run the search. The desk checks live portal feeds, takes postings dated within three days, matches recognized resume skills against the description and title, and lists the matches. Form-only listings need manual completion. For automatic email applications set SMTP_HOST, SMTP_PORT (default 465, implicit TLS), SMTP_USER and SMTP_PASSWORD in the process environment. Use your own sender address. Email is only sent to an address explicitly designated for applications in the job description. Applied means the outgoing mail server accepted the message. Other attempts includes uncertain delivery. The SQLite history prevents repeat sends for the same sender and posting URL. Run a separate private installation per person. Do not deploy the single-user desk as a shared public service.

For unattended polling copy profile.example.json to profile.json, change its values, and run:

    python assistant.py --profile profile.json --send --watch

The worker runs on your computer or private host, polling every six hours. Omit --send for a dry run. Configure the same Adzuna keys locally to enable its India feed in the desk. Three workers can email independent matches concurrently. Review failed or uncertain delivery before any manual retry. The public website never receives your resume or mailbox credentials.
