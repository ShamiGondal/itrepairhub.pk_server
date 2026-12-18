import mysql from 'mysql2/promise';
import { config as loadEnv } from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
loadEnv({ path: path.resolve(__dirname, '../../.env') });

let pool;

function stripQuotes(value) {
  return String(value ?? '')
    .trim()
    .replace(/^['"]+|['"]+$/g, '');
}

function parseHostPort(rawHost, rawPort) {
  let host = stripQuotes(rawHost || 'localhost').replace(/^mysql:\/\//i, '');
  let port = rawPort ? Number(stripQuotes(rawPort)) : NaN;

  const hostPort = host.match(/^(.+):(\d+)$/);
  if (hostPort) {
    host = hostPort[1];
    if (!Number.isFinite(port)) port = Number(hostPort[2]);
  }

  const isTidb = host.includes('tidbcloud.com');
  if (!Number.isFinite(port) || port <= 0) {
    port = isTidb ? 4000 : 3306;
  }

  return { host, port, isTidb };
}

function requiredDbEnv() {
  const keys = ['DB_HOST', 'DB_USER', 'DB_PASSWORD', 'DB_NAME'];
  return keys.filter((key) => !stripQuotes(process.env[key]));
}

export function initDb() {
  if (pool) return pool;

  const missing = requiredDbEnv();
  const onVercel = Boolean(process.env.VERCEL);
  if (missing.length && (onVercel || process.env.NODE_ENV === 'production')) {
    console.error(`[db] Missing env: ${missing.join(', ')}. Set these in Vercel → Project → Settings → Environment Variables (Production + Preview).`);
    throw new Error(`Database env missing: ${missing.join(', ')}`);
  }

  const { host, port, isTidb } = parseHostPort(process.env.DB_HOST, process.env.DB_PORT);
  const isServerless = onVercel || Boolean(process.env.AWS_LAMBDA_FUNCTION_NAME);

  const shouldUseSsl =
    stripQuotes(process.env.DB_SSL).toLowerCase() === 'true' || isTidb;

  const dbConfig = {
    host,
    port,
    user: stripQuotes(process.env.DB_USER || 'root'),
    password: stripQuotes(process.env.DB_PASSWORD),
    database: stripQuotes(process.env.DB_NAME || 'itrepairhub'),
    waitForConnections: true,
    connectionLimit: isServerless ? 1 : Number(process.env.DB_POOL_LIMIT || 10),
    queueLimit: 0,
    connectTimeout: 10000,
    enableKeepAlive: !isServerless,
    keepAliveInitialDelay: isServerless ? 0 : 10000,
    // Vercel DNS often prefers IPv6; TiDB gateways are IPv4.
    family: 4,
  };

  if (shouldUseSsl) {
    dbConfig.ssl = {
      minVersion: 'TLSv1.2',
      rejectUnauthorized: stripQuotes(process.env.DB_SSL_REJECT_UNAUTHORIZED).toLowerCase() !== 'false',
    };
  }

  console.log(`[db] Connecting host=${host} port=${port} ssl=${Boolean(dbConfig.ssl)} serverless=${isServerless}`);

  pool = mysql.createPool(dbConfig);
  return pool;
}

export function getDb() {
  if (!pool) {
    pool = initDb();
  }
  return pool;
}

export function logDbError(context, err) {
  console.error(`[db] ${context}:`, {
    code: err?.code,
    errno: err?.errno,
    sqlState: err?.sqlState,
    message: err?.message,
  });
}
