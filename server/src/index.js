import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import compression from 'compression';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { connectDB } from './config/db.js';
import routes from './routes/index.js';
import { UPLOAD_DIR } from './routes/upload.js';
import { errorHandler } from './middleware/error.js';
import { Admin } from './models/index.js';
import { seoRouter, renderPage } from './seo.js';
import { loadPaymentSettings } from './utils/payments.js';
import { loadMailSettings } from './utils/mailer.js';
import { startPaymentReminders } from './utils/reminders.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();

app.set('trust proxy', 1);
app.use(helmet({ contentSecurityPolicy: false, crossOriginResourcePolicy: { policy: 'cross-origin' } }));
app.use(compression());
app.use(cors({ origin: process.env.CLIENT_URL ? process.env.CLIENT_URL.split(',').map((s) => s.trim()) : true }));
// keep the raw body for Razorpay webhook signature verification
app.use(express.json({ limit: '2mb', verify: (req, _res, buf) => { req.rawBody = buf; } }));

fs.mkdirSync(UPLOAD_DIR, { recursive: true });
app.use('/uploads', express.static(UPLOAD_DIR, { maxAge: '30d' }));

app.use('/api', routes);
app.use('/api', (_req, res) => res.status(404).json({ message: 'API route not found' }));

// robots.txt + sitemap.xml (database driven)
app.use(seoRouter());

// Serve the built React app in production (single deployment).
// Pages are sent with page-specific SEO tags rendered on the server.
const clientDist = path.join(__dirname, '../../client/dist');
if (fs.existsSync(clientDist)) {
  app.use(express.static(clientDist, { index: false, maxAge: '7d' }));
  app.use((req, res, next) => (['GET', 'HEAD'].includes(req.method) ? renderPage(req, res, clientDist).catch(next) : next()));
}

app.use(errorHandler);

async function ensureAdmin() {
  if (await Admin.exists({})) return;
  const { ADMIN_EMAIL, ADMIN_PASSWORD, ADMIN_NAME } = process.env;
  if (!ADMIN_EMAIL || !ADMIN_PASSWORD) return console.warn('No admin exists. Set ADMIN_EMAIL/ADMIN_PASSWORD in .env');
  await Admin.create({ name: ADMIN_NAME || 'Admin', email: ADMIN_EMAIL, password: ADMIN_PASSWORD });
  console.log(`Admin account created: ${ADMIN_EMAIL}`);
}

const PORT = process.env.PORT || 5000;
if (!process.env.JWT_SECRET) {
  console.error('JWT_SECRET is not set. Copy server/.env.example to server/.env');
  process.exit(1);
}
connectDB()
  .then(ensureAdmin)
  .then(loadPaymentSettings) // Razorpay keys saved in Admin → Payment Gateway
  .then(loadMailSettings) // SMTP account saved in Admin → Email
  .then(startPaymentReminders) // "payment pending" emails for unfinished checkouts
  // In production set HOST=127.0.0.1 so the app is reachable only through the web server (OpenLiteSpeed/Nginx) proxy
  .then(() => app.listen(PORT, process.env.HOST || '0.0.0.0', () => console.log(`Server running on http://${process.env.HOST || 'localhost'}:${PORT}`)))
  .catch((err) => {
    console.error('Startup failed:', err.message);
    process.exit(1);
  });
