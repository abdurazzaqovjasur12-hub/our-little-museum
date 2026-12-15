# Our Little Museum — ishga tushirish va joylashtirish yo'riqnomasi

Loyiha ikki qismdan iborat:

- **Sayt** (Vue + Three.js): odamlar ko'radigan 3D muzey. `npm run build` uni `dist/` papkasiga yig'adi.
- **Server** (`server/`, Node.js): muzeylar, rasmlar, musiqa, muallif huquqlari. Ma'lumotlarni **Supabase**da (yoki sinov uchun SQLite faylda) saqlaydi.

Server bitta jarayonda saytni ham, API ni ham beradi, shuning uchun eng oddiy joylashtirish: **bitta Render xizmati + Supabase** (3-bo'lim).

---

## 1. Kompyuteringizda ishga tushirish

1. [Node.js](https://nodejs.org) **22.13 yoki yangiroq** o'rnating.
2. Loyiha papkasida terminal oching.
3. (Ixtiyoriy) o'zingizning `asta-sekin.mp3` faylingizni `public/music/` ga qo'ying. Bo'lmasa, egasi musiqani muzey ichidan o'zi tanlaydi.
4. `npm install`
5. `npm test` — testlar o'tishi kerak (Supabase testi PostgreSQL o'rnatilmagan bo'lsa o'zi o'tkazib yuboriladi).
6. Ikki terminalda:
   - `npm run server` — API http://localhost:3000
   - `npm run dev` — sayt http://localhost:5173
7. Brauzerda http://localhost:5173 ni oching → **Yangi muzey yaratish**. Telefonda sinash uchun Vite chiqargan "Network" manzilini oching (bir xil Wi-Fi).

Bu rejimda ma'lumot `./data/` papkadagi SQLite faylda turadi (Supabase sozlanmagan bo'lsa).

Ishlab chiqarish rejimini mahalliy sinash: `npm run build && npm start` → http://localhost:3000.

## 2. Supabase sozlash (bir marta)

1. https://supabase.com da hisob oching va **New project** yarating (parol va region tanlang).
2. Loyiha tayyor bo'lgach: **SQL Editor → New query**. `supabase/migrations/20261214000000_museums_and_photos.sql` faylining **butun matnini** joylab **Run** bosing. Xatosiz tugashi kerak (qayta ishga tushirish ham xavfsiz). Bu jadvallarni, RLS ni, funksiyalarni va ikkita Storage bucketni (`museum-photos`, `museum-music`) yaratadi.
3. Ikki qiymatni oling (men hech qanday kalit to'qimadim, ularni faqat siz o'z hisobingizdan olasiz):
   - **`SUPABASE_URL`**: **Project Settings → API** (yoki *Data API*) → **Project URL**.
   - **`SUPABASE_SECRET_KEY`**: **Project Settings → API Keys** → **Publishable and secret API keys** → **Secret key** (`sb_secret_` bilan boshlanadi). `sb_publishable_` bilan boshlanadigani to'g'ri kelmaydi.
4. Ularni **faqat serverga** bering (3-bo'lim yoki mahalliy `.env`: `cp .env.example .env`, so'ng `node --env-file=.env server/index.js`). Kalitni GitHub'ga, saytga yoki `VITE_` bilan boshlanadigan o'zgaruvchiga **hech qachon** qo'ymang. Maxfiy kalit RLS ni chetlab o'tadi. Agar ochilib qolsa, shu sahifada yangisini yarating.
5. Frontendga Supabase'ning anon kaliti **kerak emas**.

## 3. Tavsiya etilgan joylashtirish: Render (sayt + server bitta joyda)

Havolada GitHub username ko'rinmaydi: manzil `https://<xizmat-nomi>.onrender.com/sen-uchun-muzey-a7k92` bo'ladi (xohlasangiz o'z domeningizni ulang).

1. Loyihani GitHub repozitoriyaga yuklang (`.env` va `node_modules` yuklanmaydi, `.gitignore` shuni ta'minlaydi).
2. https://render.com → **New → Blueprint** → repozitoriyani tanlang. `render.yaml` o'zi hamma narsani sozlaydi.
3. So'ralganda `SUPABASE_URL` va `SUPABASE_SECRET_KEY` ni kiriting.
4. Deploy tugagach xizmat manzilini oching va 5-bo'limdagi tekshiruvni bajaring.

Eslatma: Render'ning bepul rejasida xizmat bir muddat ishlatilmasa uxlaydi, birinchi ochilish sekinroq bo'lishi mumkin (shartlar o'zgarishi mumkin, Render sahifasidan tekshiring). Disk vaqtinchalik, shuning uchun ma'lumot Supabase'da turishi shart.

## 4. GitHub Pages bilan joylashtirish (cheklovlar bilan)

GitHub Pages **faqat statik fayllarni** beradi, Node serverni ishga tushira olmaydi. Shuning uchun saytni Pages'da, **serverni** (Render, Fly, Railway va h.k.) alohida joyda ushlash kerak. Bilib qo'ying:

- **Username ko'rinadi.** Bepul manzil `https://<username>.github.io/<repo>/...`. Sizning "havolada username bo'lmasin" talabingiz bilan bu mos kelmaydi. Yechim: o'z domeningizni ulash (Settings → Pages → Custom domain), yoki 3-bo'limdagi Render variantini tanlash.
- **Noma'lum manzillar uchun 404.** Pages "har qanday manzilni index.html ga yubor" qoidasini bilmaydi. Build `404.html` yaratadi (`scripts/postbuild.mjs`), shuning uchun `/sen-uchun-muzey-a7k92` brauzerda ochiladi. Lekin server HTTP 404 holatini qaytaradi: brauzer ishlaydi, ammo ba'zi messenjerlarning havola ko'rinishi (preview) va qidiruv robotlari buni xato deb hisoblashi mumkin.
- **CORS kerak:** server boshqa manzilda bo'lgani uchun unga `CORS_ORIGIN` kerak.

Qadamlar:

1. Serverni Render'da 3-bo'limdagidek ishga tushiring; qo'shimcha o'zgaruvchi: `CORS_ORIGIN` = `https://<username>.github.io` (faqat manzil, `/repo` yo'lisiz; o'z domen bo'lsa shu domen).
2. GitHub repozitoriya → **Settings → Pages → Source: GitHub Actions**.
3. **Settings → Secrets and variables → Actions → Variables** bo'limida:
   - `API_URL` = Render xizmat manzili (`https://....onrender.com`) — **majburiy**;
   - `SITE_BASE` = `/` faqat o'z domeningiz bo'lsa (aks holda `/<repo-nomi>/` o'zi qo'yiladi);
   - `PUBLIC_URL` = saytning to'liq manzili (QR-kod va havolalar uchun, ixtiyoriy).
4. `main` ga push qiling. `.github/workflows/pages.yml` testlarni ishga tushiradi, saytni yig'adi va Pages'ga yuklaydi.

### Server Supabase'ning o'zida (Render kerak emas)

API'ni Supabase Edge Function sifatida joylash mumkin, sayt GitHub Pages'da qoladi:

1. `npx supabase login`, so'ng `npx supabase link --project-ref <ref>`
2. `npx supabase db push` (jadvallar, RLS, Storage)
3. `npm run build:function`, so'ng `npx supabase functions deploy api --use-api`. Kalitni hech qayerga ko'chirish shart emas.
4. `.env.pages` dagi `VITE_API_URL` ga `https://<ref>.supabase.co/functions/v1` ni yozing, `npm run build:pages` bilan yig'ib, `dist/` ichidagilarni `gh-pages` branchga yuklang.

Hozirgi sayt shu usulda ishlaydi.

### Serversiz variant: har kimning o'z muzeyi

`.env.pages` da `VITE_API_URL` o'rniga `VITE_STANDALONE=1` qo'yilsa, `npm run build:pages` serversiz saytni yig'adi. Saytni ochgan har kim bo'sh muzey oladi va surat, matn, musiqani o'zi qo'shadi. Hammasi faqat uning brauzerida (IndexedDB) saqlanadi. Sozlamalari `.env.pages` faylida.

- **Havola suratlarni olib bormaydi:** boshqa odam havolada o'zining bo'sh muzeyini ko'radi. Muzeyni yuborish uchun ✎ → "Zaxira nusxa" → "Faylga saqlash"; qabul qilgan odam "Fayldan yuklash" ni bosadi.
- **Brauzer ma'lumotlari tozalansa, muzey o'chadi.** Zaxira fayl shu uchun ham kerak.
- **Boshlang'ich nom va matnlar:** `src/data/settings.js` dagi `STANDALONE_MUSEUM` va `src/data/content.json` dagi `welcome`.
- **Yangilash:** yig'ilgan `dist/` ichidagilar `gh-pages` branchga yuklanadi.

## 5. Joylashtirgandan keyin tekshiruv

1. Saytni oching → **Yangi muzey yaratish** → nom bering. Chiqqan **tiklash kodini** saqlang (u faqat bir marta ko'rsatiladi).
2. Muzeyga kirib rasm qo'shing, matn yozing, musiqa tanlang.
3. Supabase → **Storage → museum-photos** da rasm paydo bo'lishi kerak.
4. **QR · Ulashish** → havolani nusxalang, QR ni telefon kamerasi bilan skanerlang: xuddi shu muzey ochilishi kerak.
5. Havolani boshqa brauzerda (yoki inkognito) oching: muzey ko'rinadi, tahrirlash tugmalari yo'q.
6. Ikkinchi muzey yarating: undagi rasmlar birinchisiga qo'shilmasligini ko'ring.
7. Telefonda: joystik bilan yuring, ekranni surib qarang, ikki barmoq bilan yaqinlashtiring; "Start Music" bilan musiqani yoqing.

## 6. Muallif huquqi va tiklash (qisqacha)

- Muzeyni yaratgan brauzer maxfiy tahrirlash kalitini eslab qoladi. Ochiq havolada kalit yo'q.
- Boshqa qurilmadan tahrirlash: ulashish oynasidagi maxfiy **tahrirlash havolasi** (`…#kalit=…`) yoki **tiklash kodi** bilan.
- Server faqat kalitning xeshini saqlaydi; tahrirlash huquqi serverda ham, Supabase funksiyalari ichida ham qayta tekshiriladi.

## 7. Nima sinalgan va nima sinalmagan

**Sinalgan** (53 ta avtomatik test + serverni haqiqiy jarayon sifatida ishga tushirib):
muzey yaratish, har biriga noyob kod/havola, QR kodlovchi (OpenCV bilan o'qib ko'rilgan), bir havolani bir necha kishi ochishi, muzeylar aralashmasligi, faqat muallif tahrirlashi (noto'g'ri/boshqa muzey kaliti → 403), rasmlar saqlanishi va qaytarilishi, kalitni almashtirish va tiklash kodi, o'chirilgan muzey kodi band qolishi; SQL migratsiya, RLS va barcha funksiyalar haqiqiy PostgreSQL 16 da; butun server Supabase o'rnini bosuvchi soxta shlyuz orqali.

**Sinalmagan** (bu muhitda internet va brauzer yo'q edi):
- `npm install` va `npm run build` (tarmoq yo'q). Buning o'rniga esbuild bilan barcha importlar tekshirildi; lekin Vue shablonlari kompilyatsiya qilinmagan. `package-lock.json` yaratilmagan: birinchi `npm install` uni yaratadi, uni ham repozitoriyaga qo'shing.
- Telefon va kompyuterdagi haqiqiy ishlash: 3D panda, joystik, kamera, musiqa, tezlik.
- Haqiqiy Supabase loyihasi va Render/GitHub Pages deploy.
- `supabase/config.toml`, GitHub workflow va `render.yaml`.

Birinchi `npm run build` yoki deploy xato bersa, xato matnini yuboring: tuzatib beraman.

## 8. Tez-tez uchraydigan muammolar

| Belgi | Sabab va yechim |
| --- | --- |
| Sayt ochiladi, muzey yaratilmaydi ("ulanib bo'lmadi") | `VITE_API_URL`/`API_URL` noto'g'ri yoki server uxlayapti; `CORS_ORIGIN` ni tekshiring. |
| Havola ochilganda Pages "404" sahifasini ko'rsatadi | `404.html` yo'q: `npm run build` (postbuild bilan) ishlatilganini tekshiring. |
| Rasm/musiqa chiqmaydi, konsolda CORS xatosi | Storage bucketlar migratsiya bilan yaratilganini tekshiring (ikkalasi *public* bo'lishi kerak). |
| Musiqa jim | Brauzer avtomatik ijroni to'sdi: "Start Music" tugmasini bosing; `public/music/asta-sekin.mp3` bo'sh bo'lsa, o'z musiqangizni yuklang. |
| `SUPABASE_URL va … kerak` | Ikkala o'zgaruvchi ham serverda berilishi kerak. Faqat bittasi berilsa server ishga tushmaydi (jimgina SQLite'ga o'tib, ma'lumotni yo'qotib qo'ymaslik uchun). |
