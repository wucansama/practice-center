'use strict';

const express = require('express');
const { query, queryOne } = require('../db');
const { ok, wrap } = require('../lib/http');
const { authenticate } = require('../middleware/auth');
const { dataScope } = require('../lib/scope');

const router = express.Router();
router.use(authenticate);

const SUM_FIELDS = `
  COUNT(*) AS data_count,
  COALESCE(SUM(d.plan_people), 0) AS plan_people,
  COALESCE(SUM(d.completed_people), 0) AS completed_people,
  COALESCE(SUM(d.plan_hours), 0) AS plan_hours,
  COALESCE(SUM(d.completed_hours), 0) AS completed_hours,
  COALESCE(SUM(d.expected_income), 0) AS expected_income,
  COALESCE(SUM(d.actual_income), 0) AS actual_income,
  COUNT(DISTINCT d.operation_id) AS operation_count`;

function num(value) {
  return Number(value) || 0;
}

function normalizeRow(row) {
  return {
    ...row,
    data_count: num(row.data_count),
    plan_people: num(row.plan_people),
    completed_people: num(row.completed_people),
    plan_hours: Number(row.plan_hours) || 0,
    completed_hours: Number(row.completed_hours) || 0,
    expected_income: Number(row.expected_income) || 0,
    actual_income: Number(row.actual_income) || 0,
    operation_count: num(row.operation_count)
  };
}

/** GET /api/stats/overview —— 管理员全量；二级学院仅本学院业务数据 */
router.get(
  '/overview',
  wrap(async (req, res) => {
    const scope = dataScope(req, 'd');
    const where = scope.where ? `WHERE ${scope.where}` : '';
    const params = scope.params;

    // 基础数量（user/college 为系统级数量，其余按数据范围统计）
    const [userRow, collegeRow] = await Promise.all([
      queryOne('SELECT COUNT(*) AS total FROM `user`'),
      queryOne('SELECT COUNT(*) AS total FROM college')
    ]);

    const totalsRow = await queryOne(
      `SELECT COALESCE(SUM(d.plan_people), 0) AS plan_people,
              COALESCE(SUM(d.completed_people), 0) AS completed_people,
              COALESCE(SUM(d.plan_hours), 0) AS plan_hours,
              COALESCE(SUM(d.completed_hours), 0) AS completed_hours,
              COALESCE(SUM(d.expected_income), 0) AS expected_income,
              COALESCE(SUM(d.actual_income), 0) AS actual_income,
              COUNT(DISTINCT d.operation_id) AS operation_count,
              COUNT(*) AS data_count
         FROM \`data\` d ${where}`,
      params
    );

    const [taskCountRow] = await query(
      `SELECT COUNT(DISTINCT o.task_id) AS total
         FROM \`data\` d JOIN task_operation o ON o.operation_id = d.operation_id ${where}`,
      params
    );
    const enterpriseScopeWhere = req.user.isAdmin ? '' : 'WHERE e.responsible_college = ?';
    const enterpriseCountRow = await queryOne(
      `SELECT COUNT(*) AS total FROM enterprise e ${enterpriseScopeWhere}`,
      req.user.isAdmin ? [] : [req.user.college_id]
    );
    const operationCountRow = await queryOne(
      `SELECT COUNT(DISTINCT d.operation_id) AS total FROM \`data\` d ${where}`,
      params
    );

    const byCollege = await query(
      `SELECT COALESCE(NULLIF(d.responsible_college, ''), '未指定学院') AS college_name, ${SUM_FIELDS}
         FROM \`data\` d ${where}
        GROUP BY d.responsible_college
        ORDER BY actual_income DESC`,
      params
    );

    const byTask = await query(
      `SELECT t.task_id, COALESCE(t.task_name, '未关联任务') AS task_name, ${SUM_FIELDS}
         FROM \`data\` d
         LEFT JOIN task_operation o ON o.operation_id = d.operation_id
         LEFT JOIN task_name t ON t.task_id = o.task_id
         ${where}
        GROUP BY t.task_id, t.task_name
        ORDER BY actual_income DESC`,
      params
    );

    const byOperation = await query(
      `SELECT d.operation_id, COALESCE(o.operation_name, '未关联运营计划') AS operation_name,
              COALESCE(t.task_name, '') AS task_name, ${SUM_FIELDS}
         FROM \`data\` d
         LEFT JOIN task_operation o ON o.operation_id = d.operation_id
         LEFT JOIN task_name t ON t.task_id = o.task_id
         ${where}
        GROUP BY d.operation_id, o.operation_name, t.task_name
        ORDER BY actual_income DESC`,
      params
    );

    const monthWhere = where
      ? `${where} AND d.start_time IS NOT NULL AND d.start_time >= DATE_SUB(CURDATE(), INTERVAL 12 MONTH)`
      : `WHERE d.start_time IS NOT NULL AND d.start_time >= DATE_SUB(CURDATE(), INTERVAL 12 MONTH)`;
    const monthly = await query(
      `SELECT DATE_FORMAT(d.start_time, '%Y-%m') AS month, ${SUM_FIELDS}
         FROM \`data\` d ${monthWhere}
        GROUP BY DATE_FORMAT(d.start_time, '%Y-%m')
        ORDER BY month`,
      params
    );

    const recentWhere = where ? `${where} ` : '';
    const recent = await query(
      `SELECT d.data_id, d.project_name, d.responsible_college AS college_name,
              d.responsible_person, d.plan_people, d.completed_people,
              d.expected_income, d.actual_income, d.start_time, d.end_time,
              o.operation_name, t.task_name
         FROM \`data\` d
         LEFT JOIN task_operation o ON o.operation_id = d.operation_id
         LEFT JOIN task_name t ON t.task_id = o.task_id
         ${recentWhere}
        ORDER BY d.data_id DESC
        LIMIT 5`,
      params
    );

    ok(res, {
      scope: req.user.isAdmin ? 'all' : 'college',
      college_name: req.user.college_name || null,
      counts: {
        user: num(userRow.total),
        college: num(collegeRow.total),
        task: req.user.isAdmin ? num((await queryOne('SELECT COUNT(*) AS total FROM task_name')).total) : num(taskCountRow.total),
        operation: req.user.isAdmin ? num((await queryOne('SELECT COUNT(*) AS total FROM task_operation')).total) : num(operationCountRow.total),
        enterprise: num(enterpriseCountRow.total),
        data: num(totalsRow.data_count)
      },
      totals: normalizeRow({ data_count: totalsRow.data_count, ...totalsRow }),
      by_college: byCollege.map(normalizeRow),
      by_task: byTask.map(normalizeRow),
      by_operation: byOperation.map(normalizeRow),
      monthly: monthly.map((row) => ({ ...normalizeRow(row), month: row.month })),
      recent
    });
  })
);

module.exports = router;
