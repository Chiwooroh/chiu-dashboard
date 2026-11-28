# Chiu Research Desk

Projects, papers, collaborators and personal schedule in one dashboard.
Data lives in Notion (hub "Chiu Daily Bot"); the calendar is read from the Google Calendar private iCal feed.

- `api/auth.js` — first-run setup (one-time setup code), login, password change, calendar feed
- `api/data.js` — reads Projects, Papers, Milestones, People, Deadlines, WorkBlocks + calendar events
- `public/` — static UI (no build step)

Env on Vercel: `NOTION_TOKEN` (required). Optional `SESSION_SECRET`, `SETUP_CODE`; otherwise both derive from `NOTION_TOKEN`.
Settings (password hash, calendar URL) are stored AES-GCM encrypted in a Notion page.
Legacy dashboard: branch `legacy-v1`.
