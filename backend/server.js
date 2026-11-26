'use strict';

const express = require('express');
const cors = require('cors');
const path = require('path');
const fs = require('fs');
const config = require('./config');

const app = express();
const STARTED_AT = new Date();

// 运行日志：同时输出到控制台与 backend/logs/server.log，便于排查“登录 500”这类问题
const LOG_DIR = path.join(__dirname, 'logs');
const LOG_FILE = path.join(LOG_DIR, 'server.log');
fs.mkdirSync(LOG_DIR, { recursive: true });

function logLine(level, message) {
  const line = `[${new Date().toISOString()}] [${level}] ${message}`;
  if (level === 'ERROR') console.error(line);
  else if (level === 'WARN') console.warn(line);
  else console.log(line);
  try {
    fs.appendFileSync(LOG_FILE, line + '\n');
  } catch (_) {
    /* 日志写入失败不影响主流程 */
  }
}

app.disable('x-powered-by');
app.use(cors());
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));

// 每个响应都带上服务实例标识，排查时可在浏览器 Network 中确认请求打到了哪个实例
app.use((req, res, next) => {
  res.setHeader('X-Server-Pid', String(process.pid));
  res.setHeader('X-Server-Started-At', STARTED_AT.toISOString());
  next();
});

// 附件目录（仅压缩包，单个文件最大 50MB）
fs.mkdirSync(config.upload.dir, { recursive: true });

// ---------------------------- 业务路由 ----------------------------
// 健康检查：同时探测数据库连通性与六张业务表是否齐全，前端登录页据此提示
app.get('/api/health', async (req, res) => {
  const { pool } = require('./db');
  let db = 'ok';
  let dbError = '';
  let schema = { ready: false, tables: [], missing: [] };
  try {
    await pool.query('SELECT 1');
    schema = await require('./lib/bootstrap').checkSchema();
  } catch (error) {
    db = 'down';
    dbError = error.code || error.message;
    logLine('WARN', `健康检查：数据库不可用 ${dbError}`);
  }
  res.json({
    code: 0,
    msg: db === 'ok' ? 'ok' : '数据库不可用',
    data: {
      service: 'practice-center',
      db,
      dbError: dbError || undefined,
      schemaReady: schema.ready,
      tables: schema.tables.length,
      missingTables: schema.missing,
      pid: process.pid,
      startedAt: STARTED_AT.toISOString(),
      uptime: Math.round(process.uptime()),
      node: process.version,
      time: new Date().toISOString()
    }
  });
});
app.use('/api/auth', require('./routes/auth'));
app.use('/api/meta', require('./routes/meta'));
app.use('/api/users', require('./routes/users'));
app.use('/api/colleges', require('./routes/colleges'));
app.use('/api/tasks', require('./routes/tasks'));
app.use('/api/operations', require('./routes/operations'));
app.use('/api/enterprises', require('./routes/enterprises'));
app.use('/api/data', require('./routes/data'));
app.use('/api/stats', require('./routes/stats'));
app.use('/api/transfer', require('./routes/transfer'));

// ---------------------------- 前端静态资源 ----------------------------
const dist = path.join(__dirname, '..', 'frontend', 'dist');
if (fs.existsSync(dist)) {
  // 带 hash 的静态资源可长缓存；index.html 必须 no-store，避免升级后浏览器拿到旧前端
  app.use(
    express.static(dist, {
      index: false,
      setHeaders: (res, filePath) => {
        if (filePath.endsWith('index.html')) res.setHeader('Cache-Control', 'no-store, must-revalidate');
        else res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
      }
    })
  );
  app.get(/^\/(?!api\/).*/, (req, res, next) => {
    if (req.method !== 'GET') return next();
    res.setHeader('Cache-Control', 'no-store, must-revalidate');
    res.sendFile(path.join(dist, 'index.html'), (err) => {
      if (err) next(err);
    });
  });
} else {
  app.get('/', (req, res) => {
    res.status(200).send('前端尚未构建：请在 frontend 目录执行 npm run build，或使用 npm run dev 启动开发服务器。');
  });
}

// ---------------------------- 404 与错误处理 ----------------------------
app.use('/api', (req, res) => {
  res.status(404).json({ code: 404, msg: `接口不存在：${req.method} ${req.originalUrl}` });
});

// 数据库不可用时的错误码：统一 503 + 可操作的中文提示
const DB_UNAVAILABLE_CODES = new Set([
  'ECONNREFUSED',
  'ECONNRESET',
  'ETIMEDOUT',
  'EHOSTUNREACH',
  'ENOTFOUND',
  'EPIPE',
  'PROTOCOL_CONNECTION_LOST',
  'PROTOCOL_SEQUENCE_TIMEOUT',
  'ER_CON_COUNT_ERROR',
  'ER_SERVER_SHUTDOWN',
  'ER_LOCK_WAIT_TIMEOUT',
  'POOL_CLOSED'
]);

const MYSQL_ERRORS = {
  ER_DUP_ENTRY: [409, '数据已存在，请勿重复提交'],
  ER_ROW_IS_REFERENCED_2: [409, '该记录已被其他数据引用，无法删除'],
  ER_ROW_IS_REFERENCED: [409, '该记录已被其他数据引用，无法删除'],
  ER_NO_REFERENCED_ROW_2: [400, '关联的数据不存在，请检查后重试'],
  ER_NO_REFERENCED_ROW: [400, '关联的数据不存在，请检查后重试'],
  ER_DATA_TOO_LONG: [400, '输入内容超出字段长度限制'],
  ER_TRUNCATED_WRONG_VALUE: [400, '数据格式不正确'],
  ER_BAD_FIELD_ERROR: [400, '请求包含无效字段'],
  ER_WRONG_VALUE_COUNT_ON_ROW: [400, '请求字段数量不匹配'],
  ER_ACCESS_DENIED_ERROR: [503, '数据库账号或密码错误，请检查 backend/config.js 配置'],
  ER_BAD_DB_ERROR: [503, '数据库不存在，请先执行初始化：node scripts/init.js'],
  ER_NO_SUCH_TABLE: [503, '数据表不存在，请先执行初始化：node scripts/init.js'],
  ER_TABLEACCESS_DENIED_ERROR: [503, '数据库账号无权访问该表，请检查授权']
};

/** 从 mysql2 的嵌套错误（AggregateError / .errors）中提取可用错误码 */
function extractErrorCode(error) {
  if (!error) return '';
  if (typeof error.code === 'string' && error.code) return error.code;
  const nested = error.errors || error.cause?.errors || (error.cause ? [error.cause] : null);
  if (Array.isArray(nested) && nested.length) {
    for (const item of nested) {
      const code = extractErrorCode(item);
      if (code) return code;
    }
  }
  return '';
}

// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  if (err && err.name === 'MulterError') {
    const msg = err.code === 'LIMIT_FILE_SIZE' ? '附件大小超出限制（最大 50MB）' : `附件上传失败：${err.message}`;
    return res.status(400).json({ code: 400, msg });
  }
  if (err && err.status) {
    return res.status(err.status).json({ code: err.status, msg: err.message });
  }

  const code = extractErrorCode(err);
  const where = `${req.method} ${req.originalUrl} pid=${process.pid}`;
  if (code && DB_UNAVAILABLE_CODES.has(code)) {
    logLine('WARN', `数据库不可用 ${code} ${where} :: ${err.message}`);
    return res.status(503).json({
      code: 503,
      msg: '数据库连接失败，系统暂不可用。请确认 MySQL 已启动，或运行项目根目录的 start.ps1 后重试。'
    });
  }
  const mapped = code ? MYSQL_ERRORS[code] : null;
  if (mapped) {
    logLine('WARN', `${code} ${where} :: ${err.message}`);
    return res.status(mapped[0]).json({ code: mapped[0], msg: mapped[1] });
  }

  logLine('ERROR', `${where} :: ${code || ''} ${err && err.stack ? err.stack : err}`);
  res.status(500).json({
    code: 500,
    msg: '服务器内部错误，请稍后重试；若持续出现，请把此提示与页面底部实例号发给管理员',
    pid: process.pid
  });
});

/**
 * 启动流程：
 *  1) 数据库自检：六张业务表缺失时自动建表并灌入演示数据
 *     （解决“库里有旧版表 → 登录查 user 报数据表不存在”的情况）
 *  2) 自检失败也继续启动，保证健康检查/日志可用，便于排查
 */
async function startServer() {
  try {
    const result = await require('./lib/bootstrap').ensureInitialized();
    if (result.initialized) {
      logLine('WARN', '检测到业务表缺失，已自动初始化六张业务表并写入演示数据');
    } else {
      logLine('INFO', `业务表检查通过（${result.tables.length} 张表）`);
    }
  } catch (error) {
    logLine('ERROR', `启动自检失败：${error.code || ''} ${error.message}`);
    logLine('WARN', '服务仍会启动：请检查 MySQL 是否运行、数据库账号权限，或手动执行 node scripts/init.js');
  }

  const server = app.listen(config.port, () => {
    logLine('INFO', `后端服务已启动: http://localhost:${config.port} pid=${process.pid} 启动时间=${STARTED_AT.toISOString()}`);
    logLine('INFO', `数据库: ${config.db.user}@${config.db.host}:${config.db.port}/${config.db.database}`);
    logLine('INFO', `日志文件: ${LOG_FILE}`);
  });

  server.on('error', (error) => {
    if (error.code === 'EADDRINUSE') {
      logLine('ERROR', `端口 ${config.port} 已被占用：可能已有一个后端实例在运行。请勿重复启动，或先结束旧进程。`);
      process.exit(1);
    }
    logLine('ERROR', `服务启动失败: ${error.stack || error.message}`);
    process.exit(1);
  });

  process.on('SIGTERM', () => server.close(() => process.exit(0)));
  process.on('SIGINT', () => server.close(() => process.exit(0)));

  return server;
}

startServer();

module.exports = app;
