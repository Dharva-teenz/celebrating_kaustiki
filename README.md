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

Personalise lets visitors add up to 10 photos or clips locally in IndexedDB. Existing saved additions and older browser letters are retained; older letters are read-only. New notes are stored in the same browser. The downloadable HTML book embeds the photos, artwork, CSS, JavaScript and currently loaded letters. Uploaded media stays in that browser and its downloaded copy; it does not update a hosted site.

Google Fonts are optional; local fallback fonts are available.

## Notes and local editing

Notes created on this site are stored in the browser's existing IndexedDB database. A random browser profile ID is kept in localStorage under celebrating-kaustiki-local-owner-id; it is used only to show the edit control in that same browser profile. This is local ownership, not secure account authentication, and notes do not sync to other browsers or devices. Legacy letters without an owner ID remain readable and read-only.

The downloadable memory book contains a snapshot of all notes currently loaded in the browser, including the latest saved edits. Changes made inside that downloaded file do not sync back to the original website.
