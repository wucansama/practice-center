'use strict';

/**
 * 数据库结构自检（start.sh / start.ps1 调用，可重复执行）：
 *   node scripts/ensure-db.js
 *
 * - 六张业务表（user / task_name / task_operation / college / data / enterprise）齐全 → 直接返回
 * - 缺表（含“库里只有旧版表”的情况）→ 自动按 schema.sql 建表并灌入演示数据
 * - 缺表不依赖“表数量”判断，避免旧版 users/departments 等表造成误判
 */

const { ensureInitialized } = require('../lib/bootstrap');
const { pool } = require('../db');

async function main() {
  const result = await ensureInitialized();
  if (result.initialized) {
    console.log('[start] 已自动初始化六张业务表并写入演示数据');
  } else {
    console.log('[start] 六张业务表已就绪');
  }
  await pool.end();
  process.exit(0);
}

main().catch(async (error) => {
  console.error(`[start] 数据库自检失败：${error.code || ''} ${error.message}`);
  try {
    await pool.end();
  } catch (_) {
    /* ignore */
  }
  process.exit(1);
});
