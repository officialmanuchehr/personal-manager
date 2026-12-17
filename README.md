# Sogd web app (MVP)

A Claude-style chat for business owners. Users sign up, pick a plan (Starter $20, Business $49, Pro $99), connect Gmail and Google Calendar, then ask by text or voice: "How many emails did I get today?", "How many calls are booked today?".

Stack: Next.js 16 (App Router) + TypeScript + Tailwind 4, Postgres (Supabase), Claude API with tool use, Google OAuth (read-only Gmail and Calendar), browser speech recognition for voice.

## What works

| Part | Status |
|---|---|
| Landing page with pricing | Done |
| Sign up, log in, log out (email + password, bcrypt, signed session cookie) | Done |
| Choose plan (3 plans, monthly message limits enforced) | Done. **No payment yet**: choosing a plan activates it. Stripe goes in `choosePlan` in `app/actions.ts`. |
| Chat with history, voice input (mic), voice replies, EN/RU speech | Done |
| Connect Google (Gmail + Calendar, read-only, tokens encrypted with AES-256-GCM) | Done |
| AI tools: count emails, list emails, list calendar events (calls) | Done |
| WhatsApp, Telegram, Instagram, Facebook Ads | Shown as "Coming soon" |

## Demo mode (no keys needed)

Run it with no keys and everything still works for a preview:
- no `DATABASE_URL` -> data is kept in `.data/db.json`
- no `GOOGLE_CLIENT_ID` -> Connections shows "Connect (demo data)" with a sample inbox and calendar
- no `ANTHROPIC_API_KEY` -> chat answers email and call questions with simple keyword matching

```bash
npm install
npm run dev        # http://localhost:3000
```

## Going live

1. **Database.** In Supabase: SQL Editor -> run `migrations/001_web.sql`. Copy the connection string (Session pooler) into `DATABASE_URL`.
2. **Claude.** Put your key from console.anthropic.com into `ANTHROPIC_API_KEY`. Default model: `claude-opus-5-5` (change with `ANTHROPIC_MODEL`).
3. **Google.** In Google Cloud Console: create a project, enable the Gmail API and Google Calendar API, set up the OAuth consent screen (scopes `gmail.readonly`, `calendar.readonly`), create an OAuth client of type "Web application" with redirect URI `https://YOUR-DOMAIN/api/connect/google/callback`. Put the client ID and secret into the env. While the app is in "Testing", add your users as test users. For public launch, Google requires app verification for Gmail scopes (a security assessment for restricted scopes), so plan for that.
4. **Secrets.** `AUTH_SECRET` = `openssl rand -base64 48`. `APP_URL` = your public URL.
5. **Deploy.** Vercel works out of the box: import the folder, add the env vars from `.env.example`, deploy.

## Layout

```
app/
  page.tsx                 landing
  login, signup            auth pages
  plans                    plan picker
  app/                     the product (sidebar + chat)
    c/[id]                 a saved conversation
    connections            connect Google
  api/chat                 chat endpoint (plan limit, history, Claude)
  api/connect/google       OAuth start + callback
  actions.ts               server actions (auth, plans, connections)
lib/
  agent.ts                 Claude tool-use loop + system prompt + demo responder
  tools.ts                 Gmail / Calendar tools
  google.ts                OAuth and token refresh
  db.ts                    Postgres store + local JSON store
  plans.ts                 plan names, prices, limits
  brand.ts                 product name
migrations/001_web.sql     database tables
```

## Relation to the Telegram bot (phase 0)

The phase 0 `sogd-agent` (Telegram owner bot, CRM, reminders) stays as it is. This web app is the product for many customers. Later the two can share the same Supabase project and the same tools.

## Admin panel

Open `/admin` while logged in with an email listed in `ADMIN_EMAILS` (comma separated). It shows users, plans, usage this month and the status of each integration. Everyone else gets a 404.

## Channels (inbox)

Incoming messages from every channel land in `inbox_items` (migration `002_inbox.sql`).

- **Website forms**: Connections > Connect website gives a secret `/api/forms/<token>` URL. Any form can POST to it (JSON, urlencoded or multipart).
- **Telegram Business**: create a bot with @BotFather, turn on Business Mode for it, put its token in `TELEGRAM_BOT_TOKEN`, deploy, then press **Connect webhook** in `/admin`. Each user presses Connect Telegram, taps Start in the bot, and adds the bot under Telegram Settings > Telegram Business > Chatbots (needs Telegram Premium). The webhook is `/api/telegram/webhook`; its secret is derived from `AUTH_SECRET`.
- **Telegram, own bot**: a user can instead paste their own BotFather token in Connections. The app checks it, sets that bot's webhook to `/api/telegram/bot/<hook>` and stores the token encrypted. Messages clients send to the bot (and business chats, if the user adds the bot under Telegram Business) land in the inbox. Works without `TELEGRAM_BOT_TOKEN`.

## Deploys

`main` is connected to the Vercel project `sogd-web`: every push to `main` deploys to production.
