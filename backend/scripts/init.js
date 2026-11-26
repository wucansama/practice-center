'use strict';

/**
 * 首次部署 / 手动重置：
 *   node scripts/init.js
 * 1. 按 schema.sql 重建六张业务表（force）
 * 2. 写入演示数据
 * 3. 校验六张表是否齐全
 *
 * 注意：后端 server.js 启动时也会自动做“缺表补建”，
 * 正常启动无需手动执行本脚本。
 */

const { ensureInitialized } = require('../lib/bootstrap');
const { pool } = require('../db');
const config = require('../config');

async function main() {
  const result = await ensureInitialized({ force: true, seed: true });
  console.log(`[init] 数据库 ${config.db.database} 初始化完成（${result.tables.length} 张表）`);
  await pool.end();
}

main().catch(async (error) => {
  console.error('[init] 初始化失败:', error.message);
  if (error.code === 'ER_ACCESS_DENIED_ERROR') {
    console.error('[init] 请先创建数据库账号（见 README 快速开始，或运行 start.sh / start.ps1）。');
  } else if (error.code === 'ECONNREFUSED') {
    console.error('[init] 无法连接 MySQL，请确认 MySQL 已启动。');
  }
  try {
    await pool.end();
  } catch (_) {
    /* ignore */
  }
  process.exit(1);
});
