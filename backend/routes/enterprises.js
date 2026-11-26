'use strict';

const express = require('express');
const { query, queryOne } = require('../db');
const { ok, created, wrap, pagination, paged } = require('../lib/http');
const { requiredText, optionalText, requiredId, optionalInt, NOT_FOUND } = require('../lib/validate');
const { authenticate, requireCollegeBound } = require('../middleware/auth');
const { enterpriseScope, resolveCollege } = require('../lib/scope');

const router = express.Router();
router.use(authenticate);

const EDITABLE_FIELDS = [
  'name',
  'credit_code',
  'business_license',
  'credit_report',
  'contact_person',
  'contact_phone',
  'province',
  'city',
  'detail_address'
];

function normalize(body) {
  return {
    name: requiredText(body.name, '企业名称', 100),
    credit_code: optionalText(body.credit_code, '统一社会信用代码', 20),
    business_license: optionalText(body.business_license, '营业执照', 100),
    credit_report: optionalText(body.credit_report, '信用报告', 100),
    contact_person: optionalText(body.contact_person, '企业联系人', 50),
    contact_phone: optionalText(body.contact_phone, '企业电话', 20),
    province: optionalText(body.province, '地址—省', 20),
    city: optionalText(body.city, '地址—市', 20),
    detail_address: optionalText(body.detail_address, '地址—详细地址', 200)
  };
}

/** GET /api/enterprises 分页查询（二级学院自动只看本学院） */
router.get(
  '/',
  wrap(async (req, res) => {
    const { page, pageSize, offset } = pagination(req.query);
    const conditions = [];
    const params = [];
    const scope = enterpriseScope(req, 'e');
    if (scope.where) {
      conditions.push(scope.where);
      params.push(...scope.params);
    }
    if (req.user.isAdmin && req.query.college_id) {
      conditions.push('e.responsible_college = ?');
      params.push(requiredId(req.query.college_id, '责任学院'));
    }
    const keyword = String(req.query.keyword || '').trim();
    if (keyword) {
      conditions.push('(e.name LIKE ? OR e.credit_code LIKE ? OR e.contact_person LIKE ?)');
      params.push(`%${keyword}%`, `%${keyword}%`, `%${keyword}%`);
    }
    const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';

    const totalRow = await queryOne(`SELECT COUNT(*) AS total FROM enterprise e ${where}`, params);
    const list = await query(
      `SELECT e.*, c.college_name
         FROM enterprise e
         LEFT JOIN college c ON c.college_id = e.responsible_college
         ${where}
        ORDER BY e.enterprise_id DESC
        LIMIT ? OFFSET ?`,
      [...params, pageSize, offset]
    );
    ok(res, paged(list, totalRow.total, page, pageSize));
  })
);

/** GET /api/enterprises/:id 详情（越权 404） */
router.get(
  '/:id',
  wrap(async (req, res) => {
    const id = requiredId(req.params.id, '企业ID');
    const scope = enterpriseScope(req, 'e');
    const row = await queryOne(
      `SELECT e.*, c.college_name
         FROM enterprise e
         LEFT JOIN college c ON c.college_id = e.responsible_college
        WHERE e.enterprise_id = ? ${scope.where ? `AND ${scope.where}` : ''}`,
      [id, ...scope.params]
    );
    if (!row) throw NOT_FOUND('企业不存在或无权查看');
    ok(res, row);
  })
);

/** POST /api/enterprises —— 管理员指定责任学院；二级学院自动归属本学院 */
router.post(
  '/',
  requireCollegeBound,
  wrap(async (req, res) => {
    const body = req.body || {};
    const fields = normalize(body);
    const college = resolveCollege(req, body.responsible_college);

    const result = await query(
      `INSERT INTO enterprise (name, credit_code, business_license, credit_report, contact_person,
          contact_phone, province, city, detail_address, responsible_college)
       VALUES (?,?,?,?,?,?,?,?,?,?)`,
      [...EDITABLE_FIELDS.map((field) => fields[field]), college.college_id]
    );
    created(res, { enterprise_id: result.insertId }, '企业创建成功');
  })
);

/** PUT /api/enterprises/:id */
router.put(
  '/:id',
  requireCollegeBound,
  wrap(async (req, res) => {
    const id = requiredId(req.params.id, '企业ID');
    const body = req.body || {};
    const fields = normalize(body);
    const scope = enterpriseScope(req, 'e');

    const sets = EDITABLE_FIELDS.map((field) => `${field} = ?`);
    const values = EDITABLE_FIELDS.map((field) => fields[field]);
    if (req.user.isAdmin && body.responsible_college !== undefined && body.responsible_college !== null && body.responsible_college !== '') {
      sets.push('responsible_college = ?');
      values.push(requiredId(body.responsible_college, '责任学院'));
    }

    const result = await query(
      `UPDATE enterprise e SET ${sets.join(', ')} WHERE e.enterprise_id = ? ${scope.where ? `AND ${scope.where}` : ''}`,
      [...values, id, ...scope.params]
    );
    if (!result.affectedRows) throw NOT_FOUND('企业不存在或无权修改');
    ok(res, null, '企业更新成功');
  })
);

/** DELETE /api/enterprises/:id —— 被业务数据引用时外键为 SET NULL */
router.delete(
  '/:id',
  wrap(async (req, res) => {
    const id = requiredId(req.params.id, '企业ID');
    const scope = enterpriseScope(req, 'e');
    const result = await query(
      `DELETE e FROM enterprise e WHERE e.enterprise_id = ? ${scope.where ? `AND ${scope.where}` : ''}`,
      [id, ...scope.params]
    );
    if (!result.affectedRows) throw NOT_FOUND('企业不存在或无权删除');
    ok(res, null, '企业删除成功');
  })
);

module.exports = router;
void optionalInt;
