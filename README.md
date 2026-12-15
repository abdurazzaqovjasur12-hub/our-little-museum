# Our Little Museum

> **Ishga tushirish, Supabase sozlash va joylashtirish bo'yicha to'liq yo'riqnoma: [SETUP.md](SETUP.md).**

A mobile-first 3D memory museum: Vue 3, Vite and Three.js. No backend, no external assets.

## Run

1. Install [Node.js](https://nodejs.org) 22.13 or newer (the server uses its built-in SQLite).
2. Unzip the project and open a terminal in the `our-little-museum` folder.
3. Copy your `asta-sekin.mp3` into `public/music/`.
4. `npm install` (once, needs internet).

**While developing** use two terminals:

    npm run server     # API on http://localhost:3000, data in ./data
    npm run dev        # site on http://localhost:5173 (forwards /api to the server)

Open http://localhost:5173. On a phone on the same Wi-Fi, open the "Network" address Vite prints.

**In production** one process serves both the site and the API:

    npm run build
    npm start          # http://localhost:3000

Settings (environment variables): `PORT` (3000), `DATA_DIR` (`./data`: the database lives there, back it
up), `DIST_DIR` (`./dist`), `TRUST_PROXY=1` behind a reverse proxy (real client IP for the rate limit),
`CORS_ORIGIN` and, when the site is hosted apart from the API, `VITE_API_URL` at build time.
Put the server behind HTTPS (Caddy, nginx, a platform such as Render or Fly) for a public site.

Other commands: `npm test`, `npm run preview`.

## Links and many museums

Anyone can press "Yangi muzey yaratish": no sign-up, no limit. Every museum gets its own address
`/sen-uchun-muzey-<code>` (e.g. `/sen-uchun-muzey-a7k92`). The code is five letters and digits, is
chosen by the server, and is never handed out twice, not even after the museum is deleted (then its
link says the museum was deleted). Whoever opens a link sees exactly that museum, on any device.

- Each museum has its own pictures, texts, music and frame choices, stored on the server.
- **Author and edit rights.** Whoever creates a museum is its author (an optional author name is shown on the
  welcome screen). Only the author can change anything; everybody else can only look and listen. There is no
  login. Instead each museum has two secrets, made by the server when the museum is created:
  - **Edit token**: 192 random bits. It stays in the creator's browser and works as the password for every
    change. The server keeps only its SHA-256 hash and checks it on every change (pictures, texts, music,
    name, deletion, token and recovery actions) with a constant-time comparison, so the buttons being hidden
    is only a convenience. The public link and the QR code never contain it.
  - **Recovery code** (`XXXX-XXXX-XXXX-XXXX`, 80 bits): shown once after creation, never stored in the browser,
    stored on the server only as a hash.
- **Opening a museum for editing again:** the browser that created it just works. On another device, open
  "Havola va tahrirlash huquqi" in the museum and send yourself the secret edit link (`…#kalit=…`). The token
  sits after `#`, so it is never sent to the server, never reaches logs or referrers, and is removed from the
  address bar as soon as the page has read it. It is hidden in the form until you press "Ko'rsatish".
- **Lost phone or browser:** on the museum list press "Tahrirlash huquqini tiklash" (or "Muallifmisiz?" in a
  museum's share window), paste the museum link and the recovery code. The server then issues a **new** edit
  token (all old tokens and edit links die at once) and a **new** recovery code: a recovery code works once.
  Recovery attempts are limited to 8 per hour per person and museum.
- **Leaked edit link:** the author presses "Tokenni almashtirish" to invalidate every old link. Museums made
  before recovery codes existed can create one the same way ("Yangi tiklash kodi") from the edit screen.
  If both the token and the recovery code are lost, nobody can edit that museum any more (there is no login to
  fall back on); the data stays viewable and the database owner can remove it.
- Server headers: `Referrer-Policy: no-referrer`; the page cannot be put in a frame (`CSP: frame-ancestors`).
  Set the `CSP` environment variable to a stricter policy if you want one.
- **QR code:** every museum has a QR code made from its link. It is shown inside the museum ("QR · Ulashish"
  button, open to every visitor), in "Havola va tahrirlash huquqi", and on each card in the list of museums.
  The code is computed from the very same text as the link beside it, so they always match, and a new museum
  (new code) automatically gets a new QR code. It can be saved as PNG (1024 px, for printing) or SVG. The
  secret edit link is never put into a QR code. `src/utils/qr.js` is a small built-in encoder (no package).
- **Link address:** links use the address the site is opened at. Behind a different public name, set
  `VITE_PUBLIC_URL=https://muzey.uz` when building. A link to `localhost` works only on that computer, so the
  QR dialog warns that a phone cannot open it until the site is online.
- Visitors can look around, hear the music (their own volume) and read everything; they cannot change it.
- Creating museums is limited to 120 per hour per IP to stop scripts filling the disk.
- Routing: Vue Router in history mode. The Node server returns `index.html` for every address that is
  not a file or `/api`. On other hosts add a fallback: `public/_redirects` (Netlify/Cloudflare Pages)
  and `vercel.json` are included.

## Supabase (cloud storage)

The server can keep everything in [Supabase](https://supabase.com) instead of the local SQLite file:
museums and pictures in Postgres tables, picture and music files in Supabase Storage.
The browser never talks to Supabase. It talks only to this server, and only the server holds the secret key.

**1. Create the database** (once). In the Supabase Dashboard open *SQL Editor*, paste the whole file
`supabase/migrations/20261214000000_museums_and_photos.sql` and press *Run*. (Or with the
[Supabase CLI](https://supabase.com/docs/guides/cli): `supabase link --project-ref <ref>` and `supabase db push`.)
It is safe to run again. It creates the `museums` and `photos` tables (every photo has a `museum_id`),
the two Storage buckets `museum-photos` and `museum-music`, turns on RLS, and creates the functions the server calls.

**2. Get your two values from your own Supabase account.** Nothing in this project is a real key:

| Variable | Where to find it |
| --- | --- |
| `SUPABASE_URL` | Dashboard → your project → **Project Settings → API** (also called *Data API*) → **Project URL** (`https://<project-ref>.supabase.co`) |
| `SUPABASE_SECRET_KEY` | Dashboard → your project → **Project Settings → API Keys** → **Publishable and secret API keys** → the **secret** key (`sb_secret_…`) |

**3. Put them on the server only.** Copy `.env.example` to `.env`, fill the two lines, and start the server with
those variables in its environment (`node --env-file=.env server/index.js`, or the *Environment* settings of
Render, Fly, Railway and so on). Never use a `VITE_` name for them, and never commit `.env`.
If you ever pasted the service key somewhere public, create a new one in the same Dashboard page.
With both variables unset the server falls back to SQLite.

**How it is protected**

- Both tables have RLS switched on with deny policies, and direct table access is revoked from `anon` and `authenticated`.
  A visitor holding only the public key can read nothing from the tables directly.
- The only function open to the public is `public_museum(code)`: it returns one museum by its code, with no secrets.
- Every change goes through the server, which uses the secret key. The SQL functions check the author's
  key hash again inside the database, so a wrong key is refused (403) even if the server had a bug.
- Pictures and songs get unguessable paths (`<museum id>/<name>-<random>.jpg`), are replaced under a new path
  on every edit, and the old files are deleted. A deleted museum keeps its row, so its code is never reused.
- Editing rights, the secret edit link and the recovery code work exactly as described above.

**Tested here:** the SQL migration, RLS and every database function run on a real PostgreSQL 16, and the whole server
runs against it through a stand-in for Supabase's REST and Storage endpoints (`npm test`, file `tests/supabase.test.js`;
skipped automatically if PostgreSQL is not installed). **Not tested here:** a real Supabase project, and `supabase/config.toml`.
After your first deploy, create a museum and check that the pictures appear in *Storage → museum-photos*.

## Controls

| | Walk | Look | Zoom |
|---|---|---|---|
| Phone | floating joystick (touch anywhere lower-left) | drag | pinch |
| Computer | WASD / arrows | mouse drag | wheel |

## Make it yours

- **Pictures:** tap ✎ inside the museum, then "Surat qo'shish". Choose a JPG, PNG or WEBP, preview it,
  set the title, quote, frame style, wall and place. Edit, replace and delete from the same screen.
- **Storage:** pictures are resized (long side 1600px) in the browser and saved on the server.
  "Faylga saqlash" makes a backup file; "Fayldan yuklash" restores it into any museum.
- **Who can edit:** only a browser that holds the museum's secret key (see above). The server checks
  the key on every change. `ALLOW_EDITING = false` in `src/data/settings.js` hides the buttons for everyone.
- **Music:** copy your own `asta-sekin.mp3` (Sevara Nazarxon va Shohruh, "Asta-sekin") into `public/music/`.
  It is not included and is the default song of every museum. It starts on "Muzeyga kirish"; if the browser
  blocks it, a "Musiqani boshlash" button appears. The museum's owner can choose another MP3 or WAV
  (up to 25 MB); it is saved on the server and every visitor hears it. Each visitor sets their own volume.
  Publishing a site with a copyrighted song needs permission from the rights holders.

## Structure

    src/
      router.js, views/       routes: / (my museums), /sen-uchun-muzey-<code> (a museum)
      App.vue                 router outlet
      components/             MuseumHub, CreateMuseumDialog, MuseumApp (one museum: layout and input), MuseumScene, WelcomeScreen, GalleryManager, PictureForm, PictureViewer, VirtualJoystick, MusicPlayer, MemoryCard
      composables/            useMine, useGallery, useMusic, useKeyboard, useCameraGestures
      three/
        createMuseum.js       renderer, lights, game loop
        room.js, frames.js    hall, props, pictures (slots.js: wall positions)
        panda.js              panda model and animation
        merge.js, quality.js  draw-call merging, frame-rate governor
        motion.js, collision.js, config.js
        textures.js           canvas-painted textures
      data/content.json       starting texts and pictures
      data/settings.js        manager switch, intro length
      data/frameStyles.js     frame looks
      utils/                  server API, codes, my-museums list, image resizing, gallery rules
      assets/fonts/           Lora (OFL)
    server/                   index.js (API + static files + page fallback), db.js (SQLite)
    tests/
    public/

## Mobile performance

Static scenery and each panda joint are merged to cut draw calls, 120 Hz screens are halved to 60 fps, rendering
stops while a full-screen panel is open. If frames stay slow, quality steps down: resolution,
then shadow size, then shadows off (`src/three/quality.js`).

## Standart musiqa

Standart qoʻshiq faylini quyidagi joyga qoʻying:

```text
public/
└── music/
    └── asta-sekin.mp3
```

Ilova uni `/music/asta-sekin.mp3` manzilidan yuklaydi. Brauzerlar ovozni foydalanuvchi harakatidan oldin avtomatik ijro etishni bloklashi mumkin; bunday holatda muzeyga kirish tugmasi bosilganda musiqa boshlanadi.

