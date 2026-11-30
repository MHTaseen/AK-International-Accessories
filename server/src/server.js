import 'dotenv/config';
import express from 'express';
import compression from 'compression';
import { connectDB } from './config/db.js';
import { applySecurityMiddleware, noSqlSanitizer } from './middleware/security.js';
import { seedSingleAdmin } from './services/userStore.js';
import authRouter from './routes/auth.js';
import categoriesRouter from './routes/categories.js';
import productsRouter from './routes/products.js';
import uploadsRouter from './routes/uploads.js';
import featureBoxesRouter from './routes/featureBoxes.js';
import footerRouter from './routes/footer.js';
import siteConfigRouter from './routes/siteConfig.js';
import cartRouter from './routes/cart.js';

const app = express();
const PORT = Number(process.env.PORT) || 5000;

// Security headers, CORS, rate-limiting, HPP
applySecurityMiddleware(app);

// Fast response compression
app.use(compression());

// Strict payload size limits to prevent DoS (feature-boxes uses its own 256kb parser for icon uploads)
app.use((req, res, next) => {
  if (req.path.startsWith('/api/feature-boxes')) {
    return next();
  }
  return express.json({ limit: '16kb' })(req, res, next);
});
app.use(express.urlencoded({ extended: false, limit: '16kb' }));

// Sanitize inputs against NoSQL injection & prototype pollution
app.use(noSqlSanitizer);

// Minimal health endpoint
app.get('/api/health', (_req, res) => {
  res.status(200).json({ status: 'ok' });
});

// Authentication & account routes
app.use('/api/auth', authRouter);

// Category navigation routes
app.use('/api/categories', categoriesRouter);

// Public all-products & admin product CRUD routes
app.use('/api/products', productsRouter);

// Hardened media/file upload & serving routes
app.use('/api/uploads', uploadsRouter);

// Editable feature highlight boxes routes
app.use('/api/feature-boxes', featureBoxesRouter);

// Editable footer sections routes
app.use('/api/footer', footerRouter);

// Site config (Home layout order, image train, 3-glass showcase links, Google Maps location)
app.use('/api/site-config', siteConfigRouter);

// Cart & admin client booking tracker routes
app.use('/api/cart', cartRouter);

// 404 handler (no stack trace or internal path leakage)
app.use((_req, res) => {
  res.status(404).json({ error: 'Resource not found' });
});

// Centralized error handler (never expose internals in production)
app.use((err, _req, res, _next) => {
  const isProd = process.env.NODE_ENV === 'production';
  const status = err.status || 500;
  res.status(status).json({
    error: isProd ? 'Internal server error' : err.message,
  });
});

async function start() {
  await connectDB();
  await seedSingleAdmin();
  app.listen(PORT, () => {
    console.info(`[Server] Running securely on port ${PORT}`);
  });
}

start();
