'use strict';

// 任务名称管理（docs/api-contract.md §7）。
// 读取对所有登录用户开放；写操作仅管理员。
const express = require('express');
const { query, queryOne } = require('../db');
const { ok, created, wrap } = require('../lib/http');
const { requiredText, optionalText, requiredId, NOT_FOUND, CONFLICT } = require('../lib/validate');
const { authenticate, requireAdmin } = require('../middleware/auth');

const router = express.Router();
router.use(authenticate);

const LIST_SELECT = `SELECT t.task_id,
                            t.task_name,
                            (SELECT COUNT(*) FROM task_operation o WHERE o.task_id = t.task_id) AS operation_count,
                            (SELECT COUNT(*) FROM \`data\` d
                               JOIN task_operation o2 ON o2.operation_id = d.operation_id
                              WHERE o2.task_id = t.task_id) AS data_count
                       FROM task_name t`;

function toPublic(row) {
  return {
    task_id: row.task_id,
    task_name: row.task_name,
    operation_count: Number(row.operation_count) || 0,
    data_count: Number(row.data_count) || 0
  };
}

/** GET /api/tasks —— 数组（不分页），带 operation_count / data_count */
router.get(
  '/',
  wrap(async (req, res) => {
    const keyword = optionalText(req.query.keyword, '关键字', 100);
    const params = [];
    let whereSql = '';
    if (keyword) {
      whereSql = ' WHERE t.task_name LIKE ?';
      params.push(`%${keyword}%`);
    }
    const rows = await query(`${LIST_SELECT}${whereSql} ORDER BY t.task_id`, params);
    ok(res, rows.map(toPublic));
  })
);

/** POST /api/tasks —— 新增任务 */
router.post(
  '/',
  requireAdmin,
  wrap(async (req, res) => {
    const task_name = requiredText(req.body?.task_name, '任务名称', 100);
    const duplicated = await queryOne('SELECT task_id FROM task_name WHERE task_name = ?', [task_name]);
    if (duplicated) throw CONFLICT('任务名称已存在');

    const result = await query('INSERT INTO task_name (task_name) VALUES (?)', [task_name]);
    created(res, { task_id: result.insertId }, '任务创建成功');
  })
);

/** PUT /api/tasks/:id —— 改名（其他表按 ID 外键引用，无需同步） */
router.put(
  '/:id',
  requireAdmin,
  wrap(async (req, res) => {
    const id = requiredId(req.params.id, '任务ID');
    const target = await queryOne('SELECT task_id, task_name FROM task_name WHERE task_id = ?', [id]);
    if (!target) throw NOT_FOUND('任务不存在');

    const task_name = requiredText(req.body?.task_name, '任务名称', 100);
    if (task_name === target.task_name) return ok(res, null, '任务名称未变化');

    const duplicated = await queryOne('SELECT task_id FROM task_name WHERE task_name = ? AND task_id <> ?', [
      task_name,
      id
    ]);
    if (duplicated) throw CONFLICT('任务名称已存在');

    await query('UPDATE task_name SET task_name = ? WHERE task_id = ?', [task_name, id]);
    ok(res, null, '任务更新成功');
  })
);

/** DELETE /api/tasks/:id —— 仍有关联运营计划时拒绝 */
router.delete(
  '/:id',
  requireAdmin,
  wrap(async (req, res) => {
    const id = requiredId(req.params.id, '任务ID');
    const target = await queryOne('SELECT task_id FROM task_name WHERE task_id = ?', [id]);
    if (!target) throw NOT_FOUND('任务不存在');

    const refRow = await queryOne('SELECT COUNT(*) AS total FROM task_operation WHERE task_id = ?', [id]);
    if (Number(refRow?.total) > 0) throw CONFLICT('该任务仍有关联运营计划，无法删除');

    await query('DELETE FROM task_name WHERE task_id = ?', [id]);
    ok(res, null, '任务删除成功');
  })
);

module.exports = router;
