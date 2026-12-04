# Celebrating Kaustiki — Scrapbook V2

A farewell scrapbook built with HTML, CSS and vanilla JavaScript. The hero, memory gallery and next-chapter section use the real photographs in assets/. Watercolor artwork and botanical flourishes remain decorative.

## Run

Open index.html with VS Code Live Server, or run python -m http.server 5500 in this folder and visit http://localhost:5500.

## Files

- index.html holds the page structure and the central memory-data JSON for media and letters.
- style.css provides the base interface, motion and responsive styles.
- reference.css preserves the watercolor scrapbook layout and defines real-photo frames.
- app.js renders the hero, gallery, album, story, letters and export.
- assets/ contains the original photographs, Tiny Magiq logo, botanical SVG and watercolor sprite. Original assets are unchanged. team-indoor.jpg is a byte-for-byte copy of team.1jpg with a standard JPEG extension for reliable web serving.

Each media item in memory-data.photos has a stable id, src, caption, alt, type (image or video) and placement (hero-work, hero-chennai, hero-team, hero-future, gallery, farewell or upload). fit, focal and shape can refine a frame. Filenames with spaces work as JSON strings. Add an MP4 or WebM file under assets/ and an entry with type set to video to display a real clip with a thumbnail and player controls. No video files are currently present in assets/.

The Chennai start date is 15 March 2026. The photos are not individually dated by the site.

## Personal memories

Personalise lets visitors add up to 10 photos or clips locally in IndexedDB. Existing saved additions and older browser letters are retained; legacy browser notes remain readable and read-only. New notes use the shared Supabase feature below. The downloadable HTML book embeds the photos, artwork, CSS, JavaScript and currently loaded letters. Uploaded media stays in that browser and its downloaded copy; it does not update a hosted site.

Google Fonts are optional; local fallback fonts are available.

## Shared notes with Supabase

Visitors can read, create, and edit any note in the shared `farewell_notes` table without signing in. There is no delete action. This intentionally allows anyone who can reach the website to edit any shared note. Dharani's built-in letter and older IndexedDB notes remain readable and read-only; local notes are not uploaded automatically.

### 1. Configure Supabase

1. In Supabase, open **SQL Editor → New query** and run [`supabase/anonymous-shared-notes.sql`](supabase/anonymous-shared-notes.sql). It creates or migrates `farewell_notes`, makes `author_id` nullable, configures public read/insert/update RLS, and adds the table to Realtime. The migration is safe to rerun.
2. Open **Project Settings → API Keys** and copy the **Project URL** and the **publishable key**. Do not use a secret or `service_role` key.
3. Paste those values into `config.js`:

   ```js
   window.SUPABASE_CONFIG = {
     url: "https://YOUR_PROJECT.supabase.co",
     publishableKey: "sb_publishable_..."
   };
   ```

The publishable key is designed to be visible in a static frontend. Row Level Security is configured for this explicitly anonymous note feature.

### 2. Deploy on Vercel

Commit and push `config.js` with the project URL and publishable key to GitHub. In Vercel, use the repository's project root as the **Root Directory**, **Framework Preset: Other**, no build command, and the project root (`.`) as the output directory. Then redeploy the project. No backend or Vercel environment variables are needed for this static setup.

### 3. Legacy notes and export

Existing local browser notes remain readable in that browser but are not copied to Supabase. The downloadable memory book includes the notes loaded when it is exported; edits in that downloaded file do not sync back to the hosted site.
