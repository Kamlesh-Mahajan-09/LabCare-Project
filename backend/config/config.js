// ============================================================
// LabCare - Central configuration loader
// Reads environment variables (.env) and exposes typed config.
// ============================================================
require('dotenv').config();
const path = require('path');

const config = {
  env: process.env.NODE_ENV || 'development',

  // When HOST=0.0.0.0 the server is reachable from other LAN PCs.
  host: process.env.HOST || '0.0.0.0',
  port: parseInt(process.env.PORT || '8080', 10),

  jwt: {
    secret: process.env.JWT_SECRET || 'dev_insecure_secret_change_me',
    expiresIn: process.env.JWT_EXPIRES_IN || '8h'
  },

  db: {
    file: path.resolve(__dirname, '..', process.env.DB_FILE || './database/labcare.db'),
    backupsDir: path.resolve(__dirname, '..', 'database', 'backups')
  },

  defaultAdmin: {
    username: process.env.DEFAULT_ADMIN_USERNAME || 'superadmin',
    password: process.env.DEFAULT_ADMIN_PASSWORD || 'Admin@123',
    fullName: process.env.DEFAULT_ADMIN_NAME || 'LabCare Super Admin'
  },

  agent: {
    latestVersion: process.env.LATEST_AGENT_VERSION || '1.0.0'
  },

  // Primary / backup deployment roles (Part 20):
  // SERVER_ROLE=PRIMARY on the main server, SECONDARY on the backup.
  // PEER_SERVER_URL points at the other instance (informational).
  serverRole: process.env.SERVER_ROLE || 'PRIMARY',
  peerServerUrl: process.env.PEER_SERVER_URL || null,

  // Public base URL used inside QR codes (set on Render/Vercel deploys).
  publicBaseUrl: process.env.PUBLIC_BASE_URL || null
};

module.exports = config;
