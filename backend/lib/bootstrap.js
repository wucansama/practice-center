'use strict';

/**
 * 数据库自检与初始化（后端启动、start.sh、scripts/init.js 共用）。
 *
 * 判断依据不是“表数量”，而是《数据库表结构设计说明书》要求的六张表是否齐全
 * （user / task_name / task_operation / college / data / enterprise）。
 * 旧版本遗留的 users / departments / records 等表不算数，否则会出现
 * “表数量够 → 跳过初始化 → 登录查 `user` 报数据表不存在”的问题。
 */

const fs = require('fs');
const path = require('path');
const mysql = require('mysql2/promise');
const config = require('../config');

const REQUIRED_TABLES = ['user', 'task_name', 'task_operation', 'college', 'data', 'enterprise'];

function schemaSql() {
  const file = path.join(__dirname, '..', 'schema.sql');
  return fs.readFileSync(file, 'utf8').replace(/__DB__/g, config.db.database);
}

async function openConnection(multipleStatements = true) {
  return mysql.createConnection({
    host: config.db.host,
    port: config.db.port,
    user: config.db.user,
    password: config.db.password,
    multipleStatements,
    charset: 'utf8mb4'
  });
}

/** 当前库中已存在的表名 */
async function existingTables(conn) {
  const [rows] = await conn.query(
    'SELECT TABLE_NAME AS name FROM information_schema.tables WHERE table_schema = ?',
    [config.db.database]
  );
  return rows.map((row) => row.name);
}

/** 六张业务表是否齐全；返回 { ready, tables, missing } */
async function checkSchema() {
  const conn = await openConnection(false);
  try {
    const tables = await existingTables(conn);
    const missing = REQUIRED_TABLES.filter((name) => !tables.includes(name));
    return { ready: missing.length === 0, tables, missing };
  } finally {
    await conn.end();
  }
}

/**
 * 确保六张业务表可用；缺失则按 schema.sql 重建并灌入演示数据。
 * @param {{ seed?: boolean, force?: boolean, quiet?: boolean }} options
 *   force=true 时无论表是否齐全都按 schema.sql 重建（scripts/init.js 的“重置”语义）
 * @returns {Promise<{ initialized: boolean, tables: string[], missing: string[] }>}
 */
/**
 * 清理会阻碍重建的旧版遗留表：
 * 旧项目（users / attachments / records / departments ...）的外键仍指向新版六表，
 * 当新版以不同列类型（旧版为 INT UNSIGNED）重建 college 时，InnoDB 会校验这条
 * 残留外键并报 ER_FK_INCOMPATIBLE_COLUMNS。因此重建前先删掉“引用了新版六表”的旧表。
 * @returns {Promise<string[]>} 被清理的表名
 */
async function dropLegacyConflicts(conn) {
  const placeholders = REQUIRED_TABLES.map(() => '?').join(', ');
  const [rows] = await conn.query(
    `SELECT DISTINCT k.TABLE_NAME AS name
       FROM information_schema.KEY_COLUMN_USAGE k
       JOIN information_schema.TABLE_CONSTRAINTS c
         ON c.CONSTRAINT_SCHEMA = k.CONSTRAINT_SCHEMA
        AND c.CONSTRAINT_NAME = k.CONSTRAINT_NAME
        AND c.TABLE_NAME = k.TABLE_NAME
      WHERE k.TABLE_SCHEMA = ?
        AND k.REFERENCED_TABLE_SCHEMA = ?
        AND c.CONSTRAINT_TYPE = 'FOREIGN KEY'
        AND k.TABLE_NAME NOT IN (${placeholders})`,
    [config.db.database, config.db.database, ...REQUIRED_TABLES]
  );

  const dropped = [];
  for (const row of rows) {
    const name = row.name || row.NAME;
    if (!name) continue;
    // 表名来自 information_schema，且只允许普通标识符
    if (!/^[A-Za-z0-9_$]+$/.test(name)) continue;
    await conn.query(`DROP TABLE IF EXISTS \`${config.db.database}\`.\`${name}\``);
    dropped.push(name);
  }
  return dropped;
}

async function ensureInitialized(options = {}) {
  const { seed = true, force = false, quiet = false } = options;
  const before = await checkSchema();
  if (before.ready && !force) {
    return { initialized: false, tables: before.tables, missing: [] };
  }

  if (!quiet) {
    if (force) console.log('[bootstrap] 按 --reset 语义重建六张业务表…');
    else console.log(`[bootstrap] 检测到业务表缺失：${before.missing.join(', ') || '（无）'}，开始初始化…`);
  }

  const conn = await openConnection(true);
  try {
    await conn.query('SET FOREIGN_KEY_CHECKS = 0');
    const dropped = await dropLegacyConflicts(conn);
    if (dropped.length && !quiet) {
      console.log(`[bootstrap] 已清理与新表结构不兼容的旧版遗留表：${dropped.join(', ')}`);
    }
    await conn.query(schemaSql());
    await conn.query('SET FOREIGN_KEY_CHECKS = 1');
  } finally {
    await conn.end();
  }

  if (seed) {
    const { run } = require('../seed');
    await run();
  }

  const after = await checkSchema();
  if (!after.ready) {
    throw new Error(`初始化后仍缺少业务表：${after.missing.join(', ')}`);
  }
  if (!quiet) {
    console.log(`[bootstrap] 初始化完成，六张业务表：${after.tables.filter((name) => REQUIRED_TABLES.includes(name)).join(', ')}`);
    const legacy = after.tables.filter((name) => !REQUIRED_TABLES.includes(name));
    if (legacy.length) {
      console.log(`[bootstrap] 提示：库中还存在其他非本系统的表（不影响使用）：${legacy.join(', ')}`);
    }
  }
  return { initialized: true, tables: after.tables, missing: after.missing };
}

module.exports = { REQUIRED_TABLES, checkSchema, ensureInitialized, dropLegacyConflicts };
