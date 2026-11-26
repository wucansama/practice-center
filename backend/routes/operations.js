'use strict';

// 任务运营管理（docs/api-contract.md §8）。
// 读取对所有登录用户开放；写操作仅管理员。
// GET /my-scope 供二级学院查看“本学院业务数据涉及的运营计划”，必须定义在 /:id 之前。
const express = require('express');
const { query, queryOne } = require('../db');
const { ok, created, wrap } = require('../lib/http');
const {
  requiredText,
  optionalText,
  requiredId,
  isEmpty,
  BAD,
  NOT_FOUND,
  FORBIDDEN,
  CONFLICT
} = require('../lib/validate');
const { authenticate, requireAdmin } = require('../middleware/auth');

const router = express.Router();
router.use(authenticate);

const LIST_SELECT = `SELECT o.operation_id,
                            o.operation_name,
                            o.task_id,
                            t.task_name,
                            (SELECT COUNT(*) FROM \`data\` d WHERE d.operation_id = o.operation_id) AS data_count
                       FROM task_operation o
                       JOIN task_name t ON t.task_id = o.task_id`;

function toPublic(row) {
  return {
    operation_id: row.operation_id,
    operation_name: row.operation_name,
    task_id: row.task_id,
    task_name: row.task_name,
    data_count: Number(row.data_count) || 0
  };
}

/** 通用列表查询（管理员全量 / 支持 task_id + keyword 过滤） */
async function listOperations({ taskId = null, keyword = null } = {}) {
  const where = [];
  const params = [];
  if (taskId !== null) {
    where.push('o.task_id = ?');
    params.push(taskId);
  }
  if (keyword) {
    where.push('(o.operation_name LIKE ? OR t.task_name LIKE ?)');
    params.push(`%${keyword}%`, `%${keyword}%`);
  }
  const whereSql = where.length ? ` WHERE ${where.join(' AND ')}` : '';
  return query(`${LIST_SELECT}${whereSql} ORDER BY o.task_id, o.operation_id`, params);
}

/** GET /api/operations —— 数组（不分页），支持 task_id / keyword */
router.get(
  '/',
  wrap(async (req, res) => {
    const taskId = isEmpty(req.query.task_id) ? null : requiredId(req.query.task_id, '任务ID');
    const keyword = optionalText(req.query.keyword, '关键字', 100);
    const rows = await listOperations({ taskId, keyword });
    ok(res, rows.map(toPublic));
  })
);

/** GET /api/operations/my-scope —— 二级学院：本学院业务数据涉及的运营计划；管理员等价全量 */
router.get(
  '/my-scope',
  wrap(async (req, res) => {
    if (req.user.isAdmin) {
      const rows = await listOperations();
      return ok(res, rows.map(toPublic));
    }
    if (!req.user.college_name) throw FORBIDDEN('当前账号未绑定二级学院，无法查看责任范围');

    const rows = await query(
      `SELECT o.operation_id,
              o.operation_name,
              o.task_id,
              t.task_name,
              COUNT(d.data_id) AS data_count
         FROM task_operation o
         JOIN task_name t ON t.task_id = o.task_id
         JOIN \`data\` d ON d.operation_id = o.operation_id
        WHERE d.responsible_college = ?
        GROUP BY o.operation_id, o.operation_name, o.task_id, t.task_name
        ORDER BY o.task_id, o.operation_id`,
      [req.user.college_name]
    );
    ok(res, rows.map(toPublic));
  })
);

/** POST /api/operations —— 新增运营计划 */
router.post(
  '/',
  requireAdmin,
  wrap(async (req, res) => {
    const body = req.body || {};
    const operation_name = requiredText(body.operation_name, '运营计划名称', 100);
    const task_id = requiredId(body.task_id, '所属任务');

    const task = await queryOne('SELECT task_id FROM task_name WHERE task_id = ?', [task_id]);
    if (!task) throw BAD('所属任务不存在');

    const duplicated = await queryOne(
      'SELECT operation_id FROM task_operation WHERE task_id = ? AND operation_name = ?',
      [task_id, operation_name]
    );
    if (duplicated) throw CONFLICT('该任务下已存在同名运营计划');

    const result = await query(
      'INSERT INTO task_operation (operation_name, task_id) VALUES (?, ?)',
      [operation_name, task_id]
    );
    created(res, { operation_id: result.insertId }, '运营计划创建成功');
  })
);

/** PUT /api/operations/:id —— 编辑运营计划 */
router.put(
  '/:id',
  requireAdmin,
  wrap(async (req, res) => {
    const id = requiredId(req.params.id, '运营计划ID');
    const body = req.body || {};
    const target = await queryOne(
      'SELECT operation_id, operation_name, task_id FROM task_operation WHERE operation_id = ?',
      [id]
    );
    if (!target) throw NOT_FOUND('运营计划不存在');

    let operation_name = target.operation_name;
    if (body.operation_name !== undefined) {
      operation_name = requiredText(body.operation_name, '运营计划名称', 100);
    }

    let task_id = Number(target.task_id);
    if (body.task_id !== undefined) {
      task_id = requiredId(body.task_id, '所属任务');
      const task = await queryOne('SELECT task_id FROM task_name WHERE task_id = ?', [task_id]);
      if (!task) throw BAD('所属任务不存在');
    }

    if (operation_name === target.operation_name && task_id === Number(target.task_id)) {
      return ok(res, null, '没有需要修改的内容');
    }

    const duplicated = await queryOne(
      'SELECT operation_id FROM task_operation WHERE task_id = ? AND operation_name = ? AND operation_id <> ?',
      [task_id, operation_name, id]
    );
    if (duplicated) throw CONFLICT('该任务下已存在同名运营计划');

    await query('UPDATE task_operation SET operation_name = ?, task_id = ? WHERE operation_id = ?', [
      operation_name,
      task_id,
      id
    ]);
    ok(res, null, '运营计划更新成功');
  })
);

/** DELETE /api/operations/:id —— 已有业务数据时拒绝 */
router.delete(
  '/:id',
  requireAdmin,
  wrap(async (req, res) => {
    const id = requiredId(req.params.id, '运营计划ID');
    const target = await queryOne('SELECT operation_id FROM task_operation WHERE operation_id = ?', [id]);
    if (!target) throw NOT_FOUND('运营计划不存在');

    const refRow = await queryOne('SELECT COUNT(*) AS total FROM `data` WHERE operation_id = ?', [id]);
    if (Number(refRow?.total) > 0) throw CONFLICT('该运营计划已有业务数据，无法删除');

    await query('DELETE FROM task_operation WHERE operation_id = ?', [id]);
    ok(res, null, '运营计划删除成功');
  })
);

module.exports = router;
