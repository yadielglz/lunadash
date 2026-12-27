# LunaDash

LunaDash is a realtime store dashboard built with React, TypeScript, Vite, Zustand, Tailwind CSS, and Supabase. It combines daily performance, team scheduling, announcements, weather, device lookup, and display-mode slides into one shared workspace.

## Features

- Customizable home dashboard with performance widgets
- Weekly and monthly scheduling with employee management
- Shift copy and reusable local schedule templates
- Store-scoped Performance Snapshot with Today and MTD Source metrics
- Store announcements for dashboard and display mode
- Weather and time display preferences
- Store-scoped Supabase data sync with realtime updates
- PIN-protected devices area
- Presentation-friendly display mode

## Tech Stack

- React 18 + TypeScript
- Vite
- Zustand
- Supabase
- Tailwind CSS
- Framer Motion
- date-fns
- lucide-react
- react-grid-layout

## Getting Started

Install dependencies:

```bash
npm install
```

Start the local dev server:

```bash
npm run dev
```

Create a production build:

```bash
npm run build
```

Preview the production build:

```bash
npm run preview
```

Run linting:

```bash
npm run lint
```

## Supabase Setup

The app expects the tables defined in `schema.sql`. Run that file in the Supabase SQL editor for a fresh project.

The current Supabase client is configured in `src/lib/supabase.ts` with a publishable key. If you move the app to a different Supabase project, update that file or refactor the values into Vite environment variables.

### Sign-in and access rules

The browser never decides who someone is. Each browser gets a Supabase anonymous user, `luna_sign_in` checks the login and PIN in the database, and row level security limits every table to that login's role and stores. PINs are stored with bcrypt and never leave the database. Five wrong PINs lock a login for 5 minutes, doubling up to an hour.

For an existing project, roll it out in this order:

1. In Supabase, open Authentication, then Sign In / Providers, and turn on anonymous sign-ins. Raise the anonymous rate limit (30 an hour per IP by default) if many stores share one internet connection.
2. Apply `supabase/migrations/20261227181907_device_sessions.sql`. It only adds things, so the current app keeps working.
3. Deploy the app. Everyone signs in again, with the same PINs.
4. Deploy the four Edge Functions. Until this is done, tracker updates from the new app are refused.
5. Sign in to the new app as an admin.
6. Run `supabase/rollout/lock_down_access.sql`. Until this step the tables are still open to anyone. It stops by itself if step 5 was skipped.

For a fresh project, run `schema.sql`, add the first admin to `store_access_codes` in the SQL editor, then follow the same steps. Do not re-run `schema.sql` or the older setup files afterwards: they add the open policies back.

`supabase/tests/run.sh` checks the rules against a throwaway local Postgres.

The Google Sheets the app reads are separate. Anyone with a sheet's link can open it while it is shared by link.

Data is scoped by the Store Data ID saved in Settings. Every device that should share one store workspace must use the same Store Data ID.

### Schedule import from a photo

Managers can photograph the printed weekly schedule and import it from the Schedule page. The `read-schedule-photo` function sends the photo to the Claude API and returns the shifts for review; it never writes to the database, and nothing is saved until the manager confirms.

1. Create an API key at [platform.claude.com](https://platform.claude.com) and add it as the `ANTHROPIC_API_KEY` Edge Function secret in Supabase.
2. Deploy the function: `supabase functions deploy read-schedule-photo`.

Photos contain staff names. LunaDash does not store them; Anthropic may keep API data for up to 30 days.

## Deployment

The project includes `netlify.toml` and `public/_redirects` for Netlify SPA routing. A normal Netlify build can use:

```bash
npm run build
```

with `dist` as the publish directory.

## Notes

- Schedule templates are stored locally in the browser under `luna-schedule-templates`.
- Widget layouts are stored locally in the browser under `luna-widget-layouts`.
- Supabase handles shared schedules, performance snapshots, announcements, and display settings.
