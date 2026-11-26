'use strict';

const express = require('express');
const fs = require('fs');
const path = require('path');
const multer = require('multer');
const config = require('../config');
const { query, queryOne } = require('../db');
const { ok, created, wrap, pagination, paged } = require('../lib/http');
const {
  requiredText,
  optionalText,
  requiredId,
  optionalInt,
  optionalDecimal,
  optionalDateTime,
  HttpError,
  BAD,
  NOT_FOUND,
  CONFLICT
} = require('../lib/validate');
const { authenticate, requireCollegeBound } = require('../middleware/auth');
const { dataScope, collegeNameOf } = require('../lib/scope');

const router = express.Router();
router.use(authenticate);

fs.mkdirSync(config.upload.dir, { recursive: true });

const DATA_COLUMNS = [
  'operation_id',
  'project_name',
  'enterprise_id',
  'responsible_college',
  'responsible_person',
  'plan_people',
  'plan_hours',
  'expected_income',
  'completed_people',
  'completed_hours',
  'actual_income',
  'start_time',
  'end_time',
  'oa_report_no',
  'remark'
];

const SELECT_WITH_JOIN = `
  SELECT d.*, o.operation_name, o.task_id, t.task_name,
         e.name AS enterprise_name
    FROM \`data\` d
    LEFT JOIN task_operation o ON o.operation_id = d.operation_id
    LEFT JOIN task_name t ON t.task_id = o.task_id
    LEFT JOIN enterprise e ON e.enterprise_id = d.enterprise_id`;

async function assertCollegeExistsByName(name) {
  const row = await queryOne('SELECT college_id FROM college WHERE college_name = ?', [name]);
  if (!row) throw BAD(`责任学院「${name}」不存在，请先在学院管理中添加`);
}

async function assertOperationExists(operationId) {
  const row = await queryOne('SELECT operation_id FROM task_operation WHERE operation_id = ?', [operationId]);
  if (!row) throw BAD('任务运营计划不存在，请先选择有效的运营计划');
}

async function assertUserExistsByName(userName) {
  const row = await queryOne('SELECT user_id FROM `user` WHERE user_name = ?', [userName]);
  if (!row) throw BAD(`责任人「${userName}」不存在，请从用户中选择`);
}

async function assertEnterpriseExists(enterpriseId) {
  const row = await queryOne('SELECT enterprise_id FROM enterprise WHERE enterprise_id = ?', [enterpriseId]);
  if (!row) throw BAD('企业不存在，请先在企业信息中维护');
}

function normalizeDates(startTime, endTime, current = {}) {
  const start = startTime === undefined ? current.start_time : optionalDateTime(startTime, '起始时间');
  const end = endTime === undefined ? current.end_time : optionalDateTime(endTime, '结束时间');
  if (start && end && start > end) throw BAD('起始时间不能晚于结束时间');
  return { start, end };
}

/** 校验并归一化业务数据字段 */
async function buildPayload(req, body, current = {}) {
  const isCreate = !current.data_id;
  const pick = (field) => (body[field] === undefined ? current[field] : body[field]);

  const operationId = isCreate ? requiredId(body.operation_id, '任务运营计划') : body.operation_id === undefined ? current.operation_id : requiredId(body.operation_id, '任务运营计划');
  await assertOperationExists(operationId);

  const enterpriseRaw = pick('enterprise_id');
  const enterpriseId = enterpriseRaw === null || enterpriseRaw === undefined || enterpriseRaw === '' ? null : requiredId(enterpriseRaw, '企业');
  if (enterpriseId) await assertEnterpriseExists(enterpriseId);

  // 责任学院：二级学院强制本学院；管理员必须给出已存在的学院名称
  let responsibleCollege;
  if (req.user.isAdmin) {
    const raw = isCreate ? body.responsible_college : pick('responsible_college');
    responsibleCollege = requiredText(raw, '责任学院', 50);
    await assertCollegeExistsByName(responsibleCollege);
  } else {
    responsibleCollege = collegeNameOf(req);
  }

  const responsiblePersonRaw = pick('responsible_person');
  const responsiblePerson = responsiblePersonRaw === null || responsiblePersonRaw === undefined || responsiblePersonRaw === ''
    ? null
    : optionalText(responsiblePersonRaw, '责任人', 50);
  if (responsiblePerson) await assertUserExistsByName(responsiblePerson);

  const dates = normalizeDates(body.start_time, body.end_time, current);

  return {
    operation_id: operationId,
    project_name: isCreate ? optionalText(body.project_name, '项目名称', 100) : optionalText(pick('project_name'), '项目名称', 100),
    enterprise_id: enterpriseId,
    responsible_college: responsibleCollege,
    responsible_person: responsiblePerson,
    plan_people: isCreate ? optionalInt(body.plan_people, '计划人数', { min: 0, max: 100000 }) : optionalInt(pick('plan_people'), '计划人数', { min: 0, max: 100000 }),
    plan_hours: isCreate ? optionalDecimal(body.plan_hours, '计划学时', { min: 0, max: 99999.9, scale: 1 }) : optionalDecimal(pick('plan_hours'), '计划学时', { min: 0, max: 99999.9, scale: 1 }),
    expected_income: isCreate ? optionalDecimal(body.expected_income, '预期收入', { min: 0, max: 9999999999.99, scale: 2 }) : optionalDecimal(pick('expected_income'), '预期收入', { min: 0, max: 9999999999.99, scale: 2 }),
    completed_people: isCreate ? optionalInt(body.completed_people, '已完成计划人数', { min: 0, max: 100000 }) : optionalInt(pick('completed_people'), '已完成计划人数', { min: 0, max: 100000 }),
    completed_hours: isCreate ? optionalDecimal(body.completed_hours, '已完成计划学时', { min: 0, max: 99999.9, scale: 1 }) : optionalDecimal(pick('completed_hours'), '已完成计划学时', { min: 0, max: 99999.9, scale: 1 }),
    actual_income: isCreate ? optionalDecimal(body.actual_income, '实际收入', { min: 0, max: 9999999999.99, scale: 2 }) : optionalDecimal(pick('actual_income'), '实际收入', { min: 0, max: 9999999999.99, scale: 2 }),
    start_time: dates.start,
    end_time: dates.end,
    oa_report_no: isCreate ? optionalText(body.oa_report_no, 'OA报告号', 50) : optionalText(pick('oa_report_no'), 'OA报告号', 50),
    remark: isCreate ? optionalText(body.remark, '备注', 255) : optionalText(pick('remark'), '备注', 255)
  };
}

/** 查询单条并按数据范围校验（越权按 404 处理） */
async function findRecord(req, id) {
  const scope = dataScope(req, 'd');
  const row = await queryOne(
    `${SELECT_WITH_JOIN} WHERE d.data_id = ? ${scope.where ? `AND ${scope.where}` : ''}`,
    [id, ...scope.params]
  );
  if (!row) throw NOT_FOUND('业务数据不存在或无权访问');
  return row;
}

function removeFileQuietly(fileName) {
  if (!fileName) return;
  const target = path.join(config.upload.dir, path.basename(fileName));
  fs.promises.unlink(target).catch(() => {});
}

// ------------------------------ 列表 ------------------------------
router.get(
  '/',
  wrap(async (req, res) => {
    const { page, pageSize, offset } = pagination(req.query, 10, 200);
    const conditions = [];
    const params = [];
    const scope = dataScope(req, 'd');
    if (scope.where) {
      conditions.push(scope.where);
      params.push(...scope.params);
    }

    const raw = req.query;
    const keyword = String(raw.keyword || '').trim();
    if (keyword) {
      conditions.push('(d.project_name LIKE ? OR d.oa_report_no LIKE ? OR d.responsible_person LIKE ? OR e.name LIKE ?)');
      const like = `%${keyword}%`;
      params.push(like, like, like, like);
    }
    if (raw.operation_id) {
      conditions.push('d.operation_id = ?');
      params.push(requiredId(raw.operation_id, '任务运营计划'));
    }
    if (raw.task_id) {
      conditions.push('o.task_id = ?');
      params.push(requiredId(raw.task_id, '任务'));
    }
    if (raw.college_id) {
      conditions.push('d.responsible_college = (SELECT college_name FROM college WHERE college_id = ?)');
      params.push(requiredId(raw.college_id, '责任学院'));
    }
    if (raw.start) {
      const start = optionalDateTime(raw.start, '起始时间');
      conditions.push('d.start_time >= ?');
      params.push(start);
    }
    if (raw.end) {
      const end = optionalDateTime(raw.end, '结束时间');
      conditions.push('d.start_time <= ?');
      params.push(end);
    }

    const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
    const totalRow = await queryOne(
      `SELECT COUNT(*) AS total FROM \`data\` d
         LEFT JOIN task_operation o ON o.operation_id = d.operation_id
         LEFT JOIN enterprise e ON e.enterprise_id = d.enterprise_id ${where}`,
      params
    );
    const list = await query(
      `${SELECT_WITH_JOIN} ${where} ORDER BY d.data_id DESC LIMIT ? OFFSET ?`,
      [...params, pageSize, offset]
    );
    ok(res, paged(list, totalRow.total, page, pageSize));
  })
);

// ------------------------------ 详情 ------------------------------
router.get(
  '/:id',
  wrap(async (req, res) => {
    const id = requiredId(req.params.id, '业务数据ID');
    ok(res, await findRecord(req, id));
  })
);

// ------------------------------ 新增 ------------------------------
router.post(
  '/',
  requireCollegeBound,
  wrap(async (req, res) => {
    const payload = await buildPayload(req, req.body || {});
    const result = await query(
      `INSERT INTO \`data\` (${DATA_COLUMNS.map((c) => `\`${c}\``).join(', ')})
       VALUES (${DATA_COLUMNS.map(() => '?').join(', ')})`,
      DATA_COLUMNS.map((column) => payload[column])
    );
    created(res, { data_id: result.insertId }, '业务数据创建成功');
  })
);

// ------------------------------ 修改 ------------------------------
router.put(
  '/:id',
  requireCollegeBound,
  wrap(async (req, res) => {
    const id = requiredId(req.params.id, '业务数据ID');
    const current = await findRecord(req, id);
    const payload = await buildPayload(req, req.body || {}, current);
    const sets = DATA_COLUMNS.map((column) => `\`${column}\` = ?`);
    await query(`UPDATE \`data\` SET ${sets.join(', ')} WHERE data_id = ?`, [
      ...DATA_COLUMNS.map((column) => payload[column]),
      id
    ]);
    if (payload.responsible_college !== current.responsible_college) {
      // 学院名称变化（仅管理员可改）后同步责任学院，保证逻辑引用一致
      await query('UPDATE `data` SET responsible_college = ? WHERE data_id = ?', [payload.responsible_college, id]);
    }
    ok(res, null, '业务数据更新成功');
  })
);

// ------------------------------ 删除（单条 / 批量） ------------------------------
router.post(
  '/batch-delete',
  requireCollegeBound,
  wrap(async (req, res) => {
    const ids = Array.isArray(req.body?.ids) ? req.body.ids : [];
    const cleanIds = [...new Set(ids.map((id) => requiredId(id, '业务数据ID')))];
    if (!cleanIds.length) throw BAD('请选择要删除的业务数据');
    const scope = dataScope(req, 'd');
    const rows = await query(
      `SELECT data_id, attachment FROM \`data\` d WHERE d.data_id IN (?) ${scope.where ? `AND ${scope.where}` : ''}`,
      [cleanIds, ...scope.params]
    );
    if (!rows.length) throw NOT_FOUND('所选业务数据不存在或无权删除');
    await query(
      `DELETE FROM \`data\` d WHERE d.data_id IN (?) ${scope.where ? `AND ${scope.where}` : ''}`,
      [cleanIds, ...scope.params]
    );
    rows.forEach((row) => removeFileQuietly(row.attachment));
    ok(res, { deleted: rows.length }, `已删除 ${rows.length} 条业务数据`);
  })
);

router.delete(
  '/:id',
  requireCollegeBound,
  wrap(async (req, res) => {
    const id = requiredId(req.params.id, '业务数据ID');
    const record = await findRecord(req, id);
    await query('DELETE FROM `data` WHERE data_id = ?', [id]);
    removeFileQuietly(record.attachment);
    ok(res, null, '业务数据删除成功');
  })
);

// ------------------------------ 附件（只允许 ZIP） ------------------------------
const ALLOWED_ZIP_MIME = new Set([
  'application/zip',
  'application/x-zip-compressed',
  'application/x-zip',
  'multipart/x-zip',
  'application/octet-stream'
]);

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, config.upload.dir),
  filename: (req, file, cb) => {
    const id = Number(req.params.id) || 0;
    cb(null, `data-${id}-${Date.now()}.zip`);
  }
});

const upload = multer({
  storage,
  limits: { fileSize: config.upload.maxSize, files: 1 },
  fileFilter: (req, file, cb) => {
    const original = Buffer.from(file.originalname || '', 'latin1').toString('utf8');
    file.originalname = original;
    const isZipName = /\.zip$/i.test(original);
    if (!isZipName || !ALLOWED_ZIP_MIME.has(file.mimetype)) {
      return cb(new HttpError(400, '附件只允许上传 ZIP 压缩包（.zip）'));
    }
    cb(null, true);
  }
});

/** 校验 ZIP 文件头（PK\x03\x04 或空压缩包 PK\x05\x06） */
async function assertZipMagic(filePath) {
  const handle = await fs.promises.open(filePath, 'r');
  try {
    const buffer = Buffer.alloc(4);
    await handle.read(buffer, 0, 4, 0);
    const signature = buffer.toString('hex');
    if (signature !== '504b0304' && signature !== '504b0506' && signature !== '504b0708') {
      throw BAD('附件内容不是有效的 ZIP 压缩包');
    }
  } finally {
    await handle.close();
  }
}

router.post(
  '/:id/attachment',
  requireCollegeBound,
  wrap(async (req, res, next) => {
    const id = requiredId(req.params.id, '业务数据ID');
    req.dataRecord = await findRecord(req, id);
    next();
  }),
  upload.single('file'),
  wrap(async (req, res) => {
    if (!req.file) throw BAD('请选择要上传的 ZIP 压缩包');
    try {
      await assertZipMagic(req.file.path);
    } catch (error) {
      await fs.promises.unlink(req.file.path).catch(() => {});
      throw error;
    }
    const oldAttachment = req.dataRecord.attachment;
    await query('UPDATE `data` SET attachment = ? WHERE data_id = ?', [req.file.filename, req.dataRecord.data_id]);
    if (oldAttachment && oldAttachment !== req.file.filename) removeFileQuietly(oldAttachment);
    ok(res, { attachment: req.file.filename, size: req.file.size }, '附件上传成功');
  })
);

router.get(
  '/:id/attachment',
  wrap(async (req, res) => {
    const id = requiredId(req.params.id, '业务数据ID');
    const record = await findRecord(req, id);
    if (!record.attachment) throw NOT_FOUND('该业务数据尚未上传附件');
    const filePath = path.join(config.upload.dir, path.basename(record.attachment));
    if (!fs.existsSync(filePath)) throw CONFLICT('附件文件已丢失，请重新上传');
    res.download(filePath, `业务数据附件-${id}.zip`);
  })
);

router.delete(
  '/:id/attachment',
  requireCollegeBound,
  wrap(async (req, res) => {
    const id = requiredId(req.params.id, '业务数据ID');
    const record = await findRecord(req, id);
    if (!record.attachment) throw NOT_FOUND('该业务数据尚未上传附件');
    await query('UPDATE `data` SET attachment = NULL WHERE data_id = ?', [id]);
    removeFileQuietly(record.attachment);
    ok(res, null, '附件已删除');
  })
);

module.exports = router;
