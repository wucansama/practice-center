'use strict';

// 二级学院管理（docs/api-contract.md §6）。
// 读取对所有登录用户开放；新增 / 改名 / 删除仅管理员。
// 注意：data.responsible_college 是对 college_name 的逻辑引用，改名必须在事务内同步。
const express = require('express');
const { query, queryOne, withTransaction } = require('../db');
const { ok, created, wrap } = require('../lib/http');
const {
  requiredText,
  optionalText,
  requiredId,
  NOT_FOUND,
  CONFLICT
} = require('../lib/validate');
const { authenticate, requireAdmin } = require('../middleware/auth');

const router = express.Router();
router.use(authenticate);

const LIST_SELECT = `SELECT c.college_id,
                            c.college_name,
                            (SELECT COUNT(*) FROM \`user\` u WHERE u.college_id = c.college_id) AS user_count,
                            (SELECT COUNT(*) FROM enterprise e WHERE e.responsible_college = c.college_id) AS enterprise_count,
                            (SELECT COUNT(*) FROM \`data\` d WHERE d.responsible_college = c.college_name) AS data_count
                       FROM college c`;

function toPublic(row) {
  return {
    college_id: row.college_id,
    college_name: row.college_name,
    user_count: Number(row.user_count) || 0,
    enterprise_count: Number(row.enterprise_count) || 0,
    data_count: Number(row.data_count) || 0
  };
}

/** GET /api/colleges —— 数组（不分页），带 user_count / enterprise_count / data_count */
router.get(
  '/',
  wrap(async (req, res) => {
    const keyword = optionalText(req.query.keyword, '关键字', 50);
    const params = [];
    let whereSql = '';
    if (keyword) {
      whereSql = ' WHERE c.college_name LIKE ?';
      params.push(`%${keyword}%`);
    }
    const rows = await query(`${LIST_SELECT}${whereSql} ORDER BY c.college_id`, params);
    ok(res, rows.map(toPublic));
  })
);

/** POST /api/colleges —— 新增学院 */
router.post(
  '/',
  requireAdmin,
  wrap(async (req, res) => {
    const college_name = requiredText(req.body?.college_name, '学院名称', 50);
    const duplicated = await queryOne('SELECT college_id FROM college WHERE college_name = ?', [college_name]);
    if (duplicated) throw CONFLICT('学院名称已存在');

    const result = await query('INSERT INTO college (college_name) VALUES (?)', [college_name]);
    created(res, { college_id: result.insertId }, '学院创建成功');
  })
);

/** PUT /api/colleges/:id —— 改名（事务内同步 data.responsible_college 逻辑引用） */
router.put(
  '/:id',
  requireAdmin,
  wrap(async (req, res) => {
    const id = requiredId(req.params.id, '学院ID');
    const target = await queryOne('SELECT college_id, college_name FROM college WHERE college_id = ?', [id]);
    if (!target) throw NOT_FOUND('学院不存在');

    const college_name = requiredText(req.body?.college_name, '学院名称', 50);
    if (college_name === target.college_name) return ok(res, null, '学院名称未变化');

    const duplicated = await queryOne('SELECT college_id FROM college WHERE college_name = ? AND college_id <> ?', [
      college_name,
      id
    ]);
    if (duplicated) throw CONFLICT('学院名称已存在');

    const synced = await withTransaction(async (conn) => {
      await conn.query('UPDATE college SET college_name = ? WHERE college_id = ?', [college_name, id]);
      const [result] = await conn.query('UPDATE `data` SET responsible_college = ? WHERE responsible_college = ?', [
        college_name,
        target.college_name
      ]);
      return result.affectedRows;
    });

    ok(res, { synced_data_count: Number(synced) || 0 }, '学院更新成功');
  })
);

/** DELETE /api/colleges/:id —— 被用户/企业/业务数据引用时拒绝 */
router.delete(
  '/:id',
  requireAdmin,
  wrap(async (req, res) => {
    const id = requiredId(req.params.id, '学院ID');
    const target = await queryOne('SELECT college_id, college_name FROM college WHERE college_id = ?', [id]);
    if (!target) throw NOT_FOUND('学院不存在');

    const userRow = await queryOne('SELECT COUNT(*) AS total FROM `user` WHERE college_id = ?', [id]);
    const enterpriseRow = await queryOne('SELECT COUNT(*) AS total FROM enterprise WHERE responsible_college = ?', [id]);
    if (Number(userRow?.total) > 0 || Number(enterpriseRow?.total) > 0) {
      throw CONFLICT('该学院仍有关联账号或企业，无法删除');
    }

    const dataRow = await queryOne('SELECT COUNT(*) AS total FROM `data` WHERE responsible_college = ?', [
      target.college_name
    ]);
    if (Number(dataRow?.total) > 0) throw CONFLICT('该学院仍有关联业务数据，无法删除');

    await query('DELETE FROM college WHERE college_id = ?', [id]);
    ok(res, null, '学院删除成功');
  })
);

module.exports = router;
