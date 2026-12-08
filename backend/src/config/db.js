/**
 * Backwards-compatible re-export of canonical MySQL configuration.
 * All database pool management lives in backend/config/database.js.
 */
export {
  initializeDatabase,
  isDbConnected,
  pingDatabase,
  getDatabaseStatus,
  executeQuery,
  getTransactionConnection,
  closeDatabase,
  mysqlPool,
} from '../../config/database.js';
