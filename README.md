# VOXACT — Voice to Action

Voice-controlled assistance and automation for hospitals, industries,
construction sites, parental control, and personal accessibility.
Speak an instruction, and VOXACT turns it into a real digital action.

---

## What this app does

| Module | What you can demo |
|---|---|
| Hospital Assistance | A user raises an emergency ("Help me" or the SOS button); the admin sees it instantly and can acknowledge/resolve it. |
| Industrial Safety | Workers report machine failures and equipment issues (voice or form); admin sees the reports live. |
| Construction Safety | Workers report workplace hazards and accidents; admin triages them (investigate / resolve). |
| Parental Control | Child sends permission requests; parent approves or denies them and sees device status. No hidden device actions. |
| Personal Accessibility | "Volume up" / "Volume down" voice commands reach a Windows laptop running the VOXACT Python agent, which changes the system volume. |

## Demo roles (one-click login)

- **Admin** — Dr. Sarah Admin: stats, task assignment, live alerts, reports, activity feed
- **User** — Alex Worker: tasks, SOS button, issue reports, voice control
- **Parent** — Priya Parent: child device status, request approvals
- **Child** — Sam Child: activities, permission requests

## Technology notes (read this for the demo Q&A)

This project runs on a browser-based platform, so a few requested technologies
were swapped for the simplest working equivalent:

| Requested | Used instead | Why |
|---|---|---|
| Node.js + Express + SQLite | Supabase (managed Postgres) + Supabase Edge Functions | There is no place to host a custom Node server here. Supabase gives the same REST + database behavior with zero setup. |
| Socket.IO | Supabase Realtime | Same live-push behavior (admin dashboards update the instant an alert is created). |

Everything else is exactly as requested: React + TypeScript + Tailwind,
Web Speech API voice recognition with a text fallback, and a real Python
agent on Windows for volume control.

---

## Run the web app

Nothing to install — the app runs in the preview panel. For voice input, use
**Chrome or Edge** and allow microphone access when the browser asks.

## Connect the Windows laptop (volume control demo)

**Laptop A** runs the VOXACT web app. **Laptop B** (the one whose volume will
change) runs the Python agent.

### On Laptop B (the "device"):

1. Install Python 3.10+ from https://python.org — tick **"Add Python to PATH"**.
2. Open Command Prompt and run:
   ```
   pip install requests pycaw comtypes
   ```
3. Open the file `python-agent/agent.py` in Notepad and set two things at the top:
   - `DEVICE_ID` and `DEVICE_KEY` — keep the demo values, or replace them with
     your own (they must match the backend — see below).
   - `API_URL` — replace `YOUR_PROJECT_REF` with this project's Supabase
     project ref. You can find the full URL in the project's `.env` file under
     `SUPABASE_URL` — it looks like `https://abcd1234.supabase.co`, and the
     agent URL should end with `/functions/v1/device-agent`.
4. Run it:
   ```
   python agent.py
   ```
5. You should see `Polling for commands...` and the current system volume.
   Keep this window open during the demo.

### On Laptop A (the web app):

1. Log in as **User**.
2. Open **Voice Control**.
3. Say (or type) **"volume up"** — within ~3 seconds, Laptop B's volume
   increases by 5% and the agent prints `Volume changed to XX%`.
4. The User dashboard's Device Volume buttons do the same thing with one click.

### Changing the demo device credentials

The demo credentials appear in exactly two places — keep them in sync:

- `supabase/functions/device-agent/index.ts` → `DEVICE_CREDENTIALS` map
- `python-agent/agent.py` → `DEVICE_ID` / `DEVICE_KEY`

After changing the edge function, redeploy it before testing.

## Security model (worth mentioning to judges)

- The device API accepts **only** `VOLUME_UP` and `VOLUME_DOWN` — enforced in
  the database itself (a check constraint) and in the edge function. Arbitrary
  or shell commands are impossible.
- Every device request must carry valid `X-Device-Id` / `X-Device-Key` headers.
- Commands expire after **2 minutes** if not picked up, and a device can have
  only **one pending command of each type** (duplicate protection).
- The agent acknowledges every command as `completed` or `failed`, and the
  status is stored so the dashboards can show it.
- Task assignment never triggers device actions — tasks and device commands
  are completely separate systems.
- Parental control only approves *requests*; no hidden or unauthorized device
  actions exist anywhere in the app.

## Two-laptop demo script (5 minutes)

1. **Laptop A**: log in as Admin. Leave the Overview tab open.
2. **Laptop A (new tab)**: log in as User. Say "Help me" — watch the admin's
   alert stat and Emergency Alerts list update instantly.
3. On the User's Task tab: nothing assigned yet. On the Admin tab: create a
   task ("Inspect assembly line 2", assign to Alex Worker) — it appears on the
   User's tab in real time. Mark it done as the User; the admin sees it complete.
4. As the User, report a machine failure by voice ("Report machine failure") —
   it lands in the admin's Issue Reports.
5. **Laptop B**: run the agent. As the User, say "Volume up" — Laptop B's
   volume rises and the command status is stored.
6. As the Child, request extra screen time. As the Parent, approve it.
