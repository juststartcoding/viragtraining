# Virag Training Solutions – Website (MERN)

Dynamic website for **ViragTrainingSolutions.com** with a full admin panel.
Courses, software products, services, portfolio, testimonials, enquiries and site settings are all managed from `/admin`, so no code changes are needed.

## Features

**Website:** Home · Courses (+ detail page with syllabus) · Ready-made Software (+ detail) · Services · Portfolio · Testimonials · About · Contact · WhatsApp button · Enquiry forms everywhere · SEO-friendly URLs · Mobile responsive

**Admin panel (`/admin`):**
- Dashboard with counts and the latest enquiries
- Add, edit and delete for Courses, Software Products, Services, Portfolio and Testimonials
- Image upload, publish/hide toggle, "featured on home page" toggle and sort order
- Enquiries inbox with status (new / contacted / converted / closed), notes, a WhatsApp link and CSV export
- Site settings: phone, WhatsApp, email, address, Google map, hero text, stats, about/mission/vision and social links
- Change password

## LMS, webinars & live batches

| Feature | Public URL | Admin |
|---|---|---|
| Online (recorded) courses with a sales landing page | `/learn`, `/learn/:slug` | Online Courses (curriculum builder) |
| Course player with progress tracking | `/learn/:slug/watch` | – |
| Certificate (printable, public verification link) | `/certificate/:id` | auto on 100% completion |
| Live batches with a landing page | `/batches`, `/batches/:slug` | Live Batches → **Manage** (classes, students, attendance) |
| Webinars with a landing page and registration | `/webinars`, `/webinars/:slug` | Webinars → **Registrations** (status, CSV, WhatsApp reminder) |
| Student login and dashboard | `/login`, `/register`, `/dashboard` | Students (manual enroll, reset password) |
| Payments | – | Orders (approve manual payments) |

**Payments:** enter your Razorpay Key ID, Key Secret and webhook secret in **Admin → Payment Gateway**. They are stored encrypted, can be tested with one click and can be paused without deleting them. `RAZORPAY_*` values in `server/.env` still work as a fallback. Without the keys, paid orders are saved as *pending*. The student sees your payment instructions (Admin → Site Settings), and you give access from **Admin → Orders → Approve**.
For reliable confirmation, also add a webhook in the Razorpay Dashboard: URL `https://yourdomain.com/api/checkout/webhook`, events `payment.captured` and `order.paid`. Put its secret in `RAZORPAY_WEBHOOK_SECRET`.

**Videos:** paste YouTube (unlisted), Vimeo, Google Drive or direct `.mp4` links in lessons. Only enrolled students receive non-preview lesson links from the API. Unlisted YouTube links can still be shared by a student, so use Vimeo (domain-restricted), Bunny Stream or similar for stronger protection.

**Live classes:** the student "Join Class" button opens 30 minutes before the start time. It checks enrollment, marks attendance automatically and only then reveals the Zoom/Meet link.

## Free live batches (join without an account)

- **Admin → Site Settings → Live batches → "Free enrollment for live batches"** (on by default): batch prices are shown as Free and no payment is asked.
- A visitor clicks **Join Batch**, enters name, email and mobile – they are enrolled immediately, an account is created with a generated password (shown once on screen and emailed in the thank-you email) and they are logged in.
- If the email already has an account, they are enrolled into it and asked to log in with their own password (no password is exposed).
- Turn the setting off to charge the batch price again (Razorpay / UPI); the price saved on each batch is kept.

## Reviews & followers

- **Site Settings → Reviews & followers**: paste the Google review link (Google Business Profile → "Ask for reviews"). Students are emailed a "Rate us on Google ⭐" request automatically when they finish an online course, get a released certificate, or their classroom admission is marked completed – each student only once.
- **Ask for Google reviews** buttons: live batch page, classroom batch page (whole batch, skips students already asked) and student detail (one student, can ask again).
- Students see a "Rate us on Google" + Follow us card in their dashboard; every email has Follow us buttons (from Site Settings → Social links).
- **Admin → Social Post Maker**: Instagram/Facebook poster (square, 4:5, story) + caption with hashtags for any batch, webinar or course. Download, copy caption, or share straight to Instagram/Facebook from a phone.

## Enrollment emails & WhatsApp groups

- **Admin → Email (SMTP)**: enter the SMTP account (Gmail App Password, CyberPanel mailbox, Zoho…), send a test, see the recent email log. The password is stored encrypted.
- Students get an email with their **username + password** and the **WhatsApp group link** when they are enrolled in an online course / live batch (purchase, UPI approval, or manual enrollment), register for a webinar, or when a classroom admission is **confirmed**.
- Passwords generated by the admin are kept encrypted only until the student first logs in or changes it, so later emails say "use your current password".
- Add a WhatsApp group link on an online course, live batch, webinar, classroom course or classroom batch (batch link overrides the course link). It is never sent to the public – only to enrolled students (dashboard button + email).
- Email failures never block an enrollment; use **Resend email** in Students / Admissions.
- **Payment reminders**: if someone reaches the payment step (Razorpay or UPI QR) and doesn't pay, they get a "Complete payment" email after 30 minutes and once more after 24 hours. Skipped if they paid, already submitted the UTR, or got access another way. Turn off in Admin → Email.

## SEO

- `/robots.txt` and `/sitemap.xml` are generated from the database. New courses, batches and webinars appear in the sitemap automatically.
- Each page's HTML is rendered on the server with its own title, description, canonical URL, Open Graph/Twitter tags (WhatsApp/Facebook previews) and schema.org data: EducationalOrganization, Course, Event (webinars), BreadcrumbList and FAQPage. Unknown pages return a real 404, and private pages are `noindex`.
- **Admin → Site Settings → SEO & Analytics:** Google Search Console and Bing verification codes, Google Analytics 4, Microsoft Clarity, Meta Pixel and a default share image. No code changes are needed.
- After going live, verify the site in Google Search Console (HTML tag method) and submit `https://viragtrainingsolutions.com/sitemap.xml`.

## Training certificates

- **Admin → Certificate Designer:** drag text, logo/signature images, student photo, lines and a QR code onto an A4 page (landscape or portrait). Set font, size, colour and alignment for each item. Use a built-in frame or upload a background designed in Canva. You can keep several designs; one is the default.
- Placeholders such as `{{studentName}}`, `{{courseName}}`, `{{admissionDate}}`, `{{startDate}}`, `{{endDate}}`, `{{issueDate}}`, `{{grade}}`, `{{certificateNo}}` and any custom extra field (`{{marks}}`) are filled in for each student. Text inside `[[ ]]` disappears when one of its values is empty.
- **Admin → Training Certificates:** issue one certificate (existing or new student, with live preview) or **bulk issue** a whole batch by pasting `Name, Email, Phone, Father's name, Enrollment no., Grade` lines. Missing student accounts are created automatically and their logins can be downloaded as a CSV. Certificates stay as **draft** until released, and can be **revoked**.
- Certificate numbers are automatic (`VTS/2026/0001`; the prefix is set in Site Settings) or can be typed manually.
- **Students:** Dashboard → Certificates → download as PDF or image. PDFs are generated in the browser, so the server needs no extra software.
- **Verification:** the QR code opens `/verify/<code>`. Anyone can also check a certificate number at `/verify`.

## Folder structure

```
server/   Express + MongoDB API (port 5000)
  src/models/index.js      all Mongoose models
  src/routes/index.js      API routes (one line per content type)
  src/utils/crudRouter.js  generic CRUD router
  src/seed.js              starter data
  uploads/                 uploaded images
client/   React (Vite) + Tailwind CSS
  src/pages/               public pages
  src/admin/resources.js   admin form/table config for each content type
```

## Setup (local)

Requirements: Node.js 18+ and MongoDB (local, or a free cloud database from MongoDB Atlas).

```bash
npm run install:all
cp server/.env.example server/.env    # then edit MONGO_URI, JWT_SECRET, ADMIN_EMAIL, ADMIN_PASSWORD
npm run seed                          # adds starter courses/services/products (only into empty collections)
npm run dev:server                    # terminal 1 → http://localhost:5000
npm run dev:client                    # terminal 2 → http://localhost:5173
```

Admin login: http://localhost:5173/admin/login, using the `ADMIN_EMAIL` / `ADMIN_PASSWORD` values from `.env`. The admin account is created automatically on the first server start. **Change the password after the first login.**

> ⚠️ The seed testimonials, portfolio items, stats, phone and address are **placeholders**. Replace them with real data from the admin panel before going live.

## Production deployment (VPS / Hostinger VPS / Render / Railway)

**CyberPanel / OpenLiteSpeed (viragtrainingsolutions.com):** follow [deploy/CYBERPANEL.md](deploy/CYBERPANEL.md).

```bash
npm run install:all
npm run build          # builds client/dist
NODE_ENV=production npm start
```

The Express server serves the API **and** the built React site on one port. Put it behind Nginx with SSL (Let's Encrypt) for `viragtrainingsolutions.com`, and use `pm2` to keep it running:

```bash
npm i -g pm2
cd server && NODE_ENV=production pm2 start src/index.js --name virag && pm2 save
```

Back up the `server/uploads/` folder: it holds all uploaded images.
If you host the frontend separately (e.g. Netlify/Vercel), set `VITE_API_URL=https://api.yourdomain.com/api` and `VITE_ASSET_URL=https://api.yourdomain.com` in `client/.env`, and add the frontend URL to `CLIENT_URL` in `server/.env`.

## Adding a new content type (e.g. Blog, Team, FAQ)

1. `server/src/models/index.js`: add a schema and `schema.plugin(contentPlugin)` (+ `slugPlugin` if it needs its own URL).
2. `server/src/routes/index.js`: `router.use('/blogs', crudRouter(Blog));`
3. `client/src/admin/resources.js`: add a `blogs` entry with `fields` and `columns`.
4. Add a menu item in `client/src/admin/AdminPages.jsx` (`MENU`), and a public page if needed.

The admin list, form and image upload work automatically.

## API summary

| Method | Endpoint | Access |
|---|---|---|
| GET | `/api/{courses,products,services,portfolio,testimonials}` (`?featured=true&category=&search=&limit=`) | public |
| GET | `/api/{resource}/:slugOrId` | public |
| GET | `/api/{resource}/admin/all` | admin |
| POST / PUT / DELETE | `/api/{resource}` / `/:id` | admin |
| POST | `/api/enquiries` | public (rate limited) |
| GET / PATCH / DELETE | `/api/enquiries` | admin |
| GET / PUT | `/api/settings` | public / admin |
| POST | `/api/upload` (field `image`) | admin |
| POST | `/api/auth/login` · GET `/api/auth/me` · PUT `/api/auth/password` | — |
