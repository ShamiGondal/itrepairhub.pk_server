import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import compression from 'compression';
import morgan from 'morgan';
import passport from 'passport';
import { config as loadEnv } from 'dotenv';
import { createApiErrorHandler } from './utils/errorHandler.js';
import { initDb, logDbError } from './config/db.config.js';
import apiRouter from './routes/index.js';
import authRoutes from './routes/auth.routes.js';
import { configurePassport } from './config/passport.config.js';
import { initUploadThing } from './utils/uploadthing.js';

// Load environment variables early
loadEnv();

const app = express();

// Search rate limiter keys on req.ip. The Next.js /api/search proxy forwards
// the browser's X-Forwarded-For; this setting makes Express trust that header.
app.set('trust proxy', 1);

// Configure passport strategies (Google, etc.)
configurePassport();

// Initialize UploadThing (non-blocking, will warn if config missing)
initUploadThing();

// Core middlewares tuned for API performance & SEO-friendly SSR consumers
// Configure Helmet with CORS-friendly settings
app.use(helmet({
  crossOriginResourcePolicy: { policy: "cross-origin" },
  crossOriginEmbedderPolicy: false,
}));

// CORS configuration - Accept requests from multiple origins
// Support for comma-separated CORS_ORIGIN or wildcard '*'
const corsOriginHandler = (origin, callback) => {
  // If no CORS_ORIGIN env var or set to '*', allow all origins
  if (!process.env.CORS_ORIGIN || process.env.CORS_ORIGIN === '*') {
    return callback(null, true);
  }

  // Parse comma-separated origins (also fixes accidental ".https://" glue in env strings)
  const normalized = process.env.CORS_ORIGIN.replace(/\.(https?:\/\/)/g, ',$1');
  const allowedOrigins = normalized.split(',').map((o) => o.trim()).filter(Boolean);

  // Allow if origin is in the list or if request has no origin (e.g., Postman, server-to-server)
  if (!origin || allowedOrigins.includes(origin)) {
    return callback(null, true);
  }

  // Reject origin not in allowed list
  return callback(new Error('Not allowed by CORS'));
};

app.use(cors({
  origin: corsOriginHandler,
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With', 'Accept'],
  exposedHeaders: ['Content-Range', 'X-Content-Range'],
  optionsSuccessStatus: 200,
}));
app.use(compression());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
if (process.env.NODE_ENV !== 'production') {
  app.use(morgan('dev'));
}

app.use(passport.initialize());

// Healthcheck (for uptime monitoring and SSR pre-flight checks)
app.get('/api/health', async (req, res) => {
  try {
    await initDb().query('SELECT 1');
    res.status(200).json({ status: 'ok', db: 'connected' });
  } catch (err) {
    logDbError('health', err);
    res.status(500).json({ status: 'error', db: 'disconnected' });
  }
});

// Main API router (Module 1: auth & user, plus future modules)
app.use('/v1', apiRouter);
// Legacy path used by older admin builds: /api/auth/* → same handlers as /v1/auth/*
app.use('/api/auth', authRoutes);

// Centralized error handler
app.use(createApiErrorHandler());

export default app;


