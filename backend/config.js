'use strict';

const path = require('path');

let local = {};
try { local = require('./config.local'); } catch (_) { /* optional local overrides */ }
const ldb = local.db || {};
const ljwt = local.jwt || {};
const lseed = local.seed || {};

/**
 * 运行配置。全部可用环境变量覆盖；本机真实凭据放在 config.local.js（已忽略）。
 */
module.exports = {
  port: Number(process.env.PORT) || 3001,
  db: {
    host: process.env.DB_HOST || ldb.host || '127.0.0.1',
    port: Number(process.env.DB_PORT) || ldb.port || 3306,
    user: process.env.DB_USER || ldb.user || 'pc_admin',
    password: process.env.DB_PASSWORD || ldb.password || 'change-me',
    database: process.env.DB_NAME || ldb.database || 'practice_center',
    connectionLimit: Number(process.env.DB_POOL) || ldb.connectionLimit || 10,
    charset: 'utf8mb4_unicode_ci',
    timezone: '+08:00',
    dateStrings: true,
    decimalNumbers: true
  },
  jwt: {
    secret: process.env.JWT_SECRET || ljwt.secret || 'change-me-dev-secret',
    expiresIn: process.env.JWT_EXPIRES_IN || '12h'
  },
  upload: {
    dir: process.env.UPLOAD_DIR || path.join(__dirname, 'uploads'),
    maxSize: Number(process.env.UPLOAD_MAX_SIZE) || 50 * 1024 * 1024
  },
  seed: {
    adminPassword: process.env.SEED_ADMIN_PASSWORD || lseed.adminPassword || 'admin123',
    collegePassword: process.env.SEED_COLLEGE_PASSWORD || lseed.collegePassword || 'college123'
  }
};
