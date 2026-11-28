# MOV check app — PENRO Cagayan (Next.js + Neon)

The MOV check page you tested, now saving everything it learns to Neon:

| What you do in the app | Saved in Neon table |
|---|---|
| Upload the month's physical report CSV | `report_periods`, `accomplishments` |
| Confirm a code for a wording (or pick a suggestion) | `indicator_aliases` (action = code) |
| Mark "No folder yet" / "Ignore this row" | `indicator_aliases` (action = no_folder / ignore) |
| Paste a Drive link and remarks | `mov_links` (+ the confirmed code in `indicator_aliases`) |
| Add or remove a rule (left-out rows, PENR Office-only codes) | `app_rules` |

The Drive index (`drive_files`, `indicators`) is read straight from Neon, filled by the n8n workflow.
The Neon password stays in `.env.local` on the computer running the app — never in the browser.

## First-time setup (Windows, same PC as n8n)

1. **Install Node.js 20 or newer** from nodejs.org (LTS). Check: `node -v`
2. **Update the database** — in psql connected to Neon:
   ```
   \i C:/mov-monitor/db/03_app_memory.sql
   ```
   It adds the app tables, the rules and the 137 wordings already confirmed in the old page. Safe to run twice.
3. **Put your connection string in a settings file**: copy `.env.example` to `.env.local` and set
   ```
   DATABASE_URL=postgresql://neondb_owner:YOUR_PASSWORD@ep-...-pooler....neon.tech/neondb?sslmode=require
   ```
4. **Install and start** (in the `app` folder):
   ```
   cd C:\mov-monitor\app
   npm install
   npm run dev
   ```
   Open http://localhost:3000
5. **Bring over what the old page remembered**: in the old page click *Download remembered codes and links*,
   then in the new app go to **Memory → Import mov_learned.json**.

## Monthly use
1. Make sure the n8n *MOV Drive Indexer* has run (the "Drive index" card shows when it last ran).
2. Export the CAG sheet of the physical report as CSV and upload it in **2. Physical report**.
3. Work through **To check**: confirm codes, paste links, add remarks. Everything saves at once.
4. **Download the check list (CSV)** for the No MOV report.

## Running it all the time (later, on the 24/7 server)
```
npm run build
npm start          # serves on port 3000
```
Keep it running with a service manager such as `pm2` (`npm i -g pm2`, `pm2 start npm --name mov -- start`).

## Login and users

Everyone signs in with email and password. There are two user types:

| User type | Sees | Can also |
|---|---|---|
| **PENRO admin** | every office | upload/download the physical report, Memory, Users page |
| **CENRO / office user** | only their own office (PCAG, CALC, CAPA, CSOL, CSMI or STUG) in Dashboard, Tabulation and MOV check | save links and confirm codes for their own office's rows |

The filtering happens on the server, so a CENRO user cannot get another office's rows even by calling the API.

**First time:**
1. Add `AUTH_SECRET` to `.env.local` (see `.env.example`).
2. Optional: run `\i C:/path/to/db/04_users.sql` in psql. The app also creates the `users` table by itself.
3. Open the app. While there is no account yet, the login page asks you to create the first **PENRO admin**.
4. Go to **Users → Add user** and add one account per CENRO, choosing its office.

Forgotten password: the admin opens **Users → Edit** and types a new one. Everyone can change their own password under **My account** (click your name in the sidebar).
Turning an account off, or changing its password, type or office, signs that person out right away.
