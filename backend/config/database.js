/**
 * ClassPulse — Canonical MySQL 8.0 Database Configuration & Pool Manager
 * Uses mysql2/promise with parameterized queries, live health verification,
 * and strict production persistence policy (never silently fakes MySQL in production).
 */

import mysql from 'mysql2/promise';
import dotenv from 'dotenv';

dotenv.config();

const poolLimit = Math.max(1, Math.min(50, parseInt(process.env.DB_POOL_LIMIT || '10', 10) || 10));
const useSsl = String(process.env.DB_SSL || '').toLowerCase() === 'true';

const dbConfig = {
  host: process.env.DB_HOST || 'localhost',
  port: parseInt(process.env.DB_PORT || '3306', 10) || 3306,
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || '',
  database: process.env.DB_NAME || 'classpulse_db',
  waitForConnections: true,
  connectionLimit: poolLimit,
  queueLimit: 0,
  connectTimeout: 4000,
  enableKeepAlive: true,
  timezone: 'Z',
  ...(useSsl ? { ssl: { rejectUnauthorized: false } } : {}),
};

let mysqlPool = null;
let isConnected = false;
let lastCheckedAt = null;

/**
 * Determines whether in-memory demo fallback is permitted.
 * Production mode requires real MySQL unless ALLOW_DEMO_FALLBACK=true is explicitly set.
 */
export function isDemoFallbackAllowed() {
  const env = String(process.env.NODE_ENV || 'development').toLowerCase();
  if (env !== 'production') {
    return true;
  }
  return String(process.env.ALLOW_DEMO_FALLBACK || '').toLowerCase() === 'true';
}

/**
 * Throws a structured 503 error if MySQL is unavailable and fallback is disallowed.
 */
export function assertPersistenceAvailable() {
  if (isDbConnected()) return;
  if (!isDemoFallbackAllowed()) {
    const err = new Error(
      'MySQL database connection is required in production mode. Configure valid cloud MySQL environment variables.'
    );
    err.status = 503;
    throw err;
  }
}

/**
 * Initialize MySQL pool and verify live connectivity via SELECT 1.
 * Only sets connected = true after a genuine successful MySQL handshake.
 */
export async function initializeDatabase() {
  try {
    if (!mysqlPool) {
      mysqlPool = mysql.createPool(dbConfig);
    }
    const connection = await mysqlPool.getConnection();
    try {
      await connection.query('SELECT 1 AS health_check');
    } finally {
      connection.release();
    }
    isConnected = true;
    lastCheckedAt = new Date().toISOString();
    console.log('[ClassPulse DB] MySQL connection pool verified and ready.');
    return true;
  } catch (err) {
    isConnected = false;
    lastCheckedAt = new Date().toISOString();
    if (!isDemoFallbackAllowed()) {
      console.error(
        `[ClassPulse DB] CRITICAL: MySQL unavailable in production mode (${err.code || 'CONNECTION_ERROR'}). In-memory fallback is disabled.`
      );
    } else {
      console.warn(
        `[ClassPulse DB] MySQL server unavailable (${err.code || 'CONNECTION_ERROR'}). Operating in explicit development demo fallback mode until MySQL is reachable.`
      );
    }
    return false;
  }
}

export function isDbConnected() {
  return isConnected && Boolean(mysqlPool);
}

/**
 * Perform a live SELECT 1 health check against the MySQL pool.
 * Never returns credentials, hostnames, ports, or internal stack traces.
 */
export async function pingDatabase() {
  lastCheckedAt = new Date().toISOString();
  if (!mysqlPool) {
    try {
      mysqlPool = mysql.createPool(dbConfig);
    } catch {
      isConnected = false;
      return { success: false, status: 'disconnected' };
    }
  }

  const start = Date.now();
  try {
    const conn = await mysqlPool.getConnection();
    try {
      await conn.query('SELECT 1 AS health_check');
    } finally {
      conn.release();
    }
    isConnected = true;
    return {
      success: true,
      status: 'connected',
      latencyMs: Date.now() - start,
    };
  } catch {
    isConnected = false;
    return {
      success: false,
      status: 'disconnected',
    };
  }
}

/**
 * Public-safe database status summary for health check and faculty diagnostics.
 * Strictly omits DB_HOST, DB_PORT, DB_USER, DB_PASSWORD, and raw error details.
 */
export function getDatabaseStatus() {
  const demoFallbackAllowed = isDemoFallbackAllowed();
  const mode = isConnected
    ? 'mysql'
    : demoFallbackAllowed
    ? 'demo_fallback'
    : 'unavailable_production';

  return {
    configuredEngine: 'MySQL 8.0 (mysql2/promise)',
    connected: isConnected,
    persistenceVerified: isConnected,
    status: isConnected ? 'connected' : 'disconnected',
    label: isConnected ? 'Connected (MySQL)' : 'Disconnected',
    mode,
    demoFallbackEnabled: !isConnected && demoFallbackAllowed,
    lastCheckedAt,
  };
}

/**
 * Execute a parameterized SQL query against the live MySQL connection pool.
 */
export async function executeQuery(sql, params = []) {
  if (!isConnected || !mysqlPool) {
    const err = new Error('MySQL database connection is not active.');
    err.status = 503;
    throw err;
  }
  const [rows] = await mysqlPool.execute(sql, params);
  return rows;
}

/**
 * Acquire a dedicated MySQL connection for multi-statement transactions.
 */
export async function getTransactionConnection() {
  if (!isConnected || !mysqlPool) {
    const err = new Error('MySQL database connection is not active.');
    err.status = 503;
    throw err;
  }
  return mysqlPool.getConnection();
}

/**
 * Gracefully close the MySQL connection pool on shutdown.
 */
export async function closeDatabase() {
  if (mysqlPool) {
    await mysqlPool.end();
    mysqlPool = null;
    isConnected = false;
  }
}

export { mysqlPool };
