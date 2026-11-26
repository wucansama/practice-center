'use strict';

/**
 * 管理员数据导入导出（Excel / SQL）
 *
 * Excel 导出：带标题、筛选条件、分类色带、表头样式、数字格式、合计行与自动筛选；
 *            一个工作簿包含 6 张表 + 汇总 + 说明；支持按责任学院/任务/运营计划/起止时间条件导出。
 *            人数 / 学时 / 收入拆分为「计划/完成」「计划/完成」「预期/实际」两列。
 * Excel 导入：支持「企业信息」「业务数据」两张表（先企业后业务数据），
 *            自动识别标题/分类行之后的表头，跳过合计行，逐行返回失败原因。
 * SQL 导出：整库六张表（建表语句 + 全部数据）。
 * SQL 导入：上传 .sql，执行前自动备份当前库。
 */

const express = require('express');
const fs = require('fs');
const path = require('path');
const XLSX = require('xlsx'); // 读取（导入）
const XLSX_STYLE = require('xlsx-js-style'); // 写入（带样式）
const multer = require('multer');
const config = require('../config');
const { pool, query, queryOne } = require('../db');
const { ok, wrap } = require('../lib/http');
const { authenticate, requireAdmin } = require('../middleware/auth');
const { BAD, CONFLICT } = require('../lib/validate');

const router = express.Router();
router.use(authenticate, requireAdmin);

const BACKUP_DIR = path.join(config.upload.dir, 'backups');
fs.mkdirSync(BACKUP_DIR, { recursive: true });

const TABLES = ['college', 'user', 'task_name', 'task_operation', 'enterprise', 'data'];
const EXPORT_MARKER = '-- PRACTICE-CENTER EXPORT v2';

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 20 * 1024 * 1024, files: 1 }
});

/* =========================================================================
 * 通用工具
 * ====================================================================== */

function timestamp(date = new Date()) {
  const pad = (v) => String(v).padStart(2, '0');
  return `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}-${pad(date.getHours())}${pad(date.getMinutes())}${pad(date.getSeconds())}`;
}

function formatDateTime(date) {
  const pad = (v) => String(v).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
}

function sendFile(res, buffer, filename, contentType) {
  res.setHeader('Content-Type', contentType);
  res.setHeader(
    'Content-Disposition',
    `attachment; filename="practice-center"; filename*=UTF-8''${encodeURIComponent(filename)}`
  );
  res.setHeader('Content-Length', buffer.length);
  res.send(buffer);
}

/** 表头标准化：去空格、去括号内容、统一大小写与全角括号 */
function normalizeHeader(value) {
  return String(value === undefined || value === null ? '' : value)
    .replace(/[\s\u3000]/g, '')
    .replace(/[（(][^）)]*[）)]/g, '')
    .replace(/：|:/g, '')
    .toUpperCase();
}

/** 数字解析：支持 1,234 / ¥1,234.5 / 12.5万 / 1.2亿 */
function parseNumber(value, label) {
  if (value === undefined || value === null || String(value).trim() === '') return null;
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) throw new Error(`${label}不是有效数字`);
    return value;
  }
  let text = String(value).trim().replace(/[,，\s]/g, '').replace(/[¥￥元]/g, '');
  let multiplier = 1;
  if (/万$/.test(text)) {
    multiplier = 10000;
    text = text.replace(/万$/, '');
  } else if (/亿$/.test(text)) {
    multiplier = 100000000;
    text = text.replace(/亿$/, '');
  }
  const num = Number(text);
  if (!Number.isFinite(num)) throw new Error(`${label}「${value}」不是有效数字`);
  return num * multiplier;
}

function parseIntValue(value, label, { min = 0, max = 100000 } = {}) {
  const num = parseNumber(value, label);
  if (num === null) return null;
  const int = Math.round(num);
  if (int < min || int > max) throw new Error(`${label}超出范围（${min}~${max}）`);
  return int;
}

function parseDecimalValue(value, label, { min = 0, max = 9999999999.99, scale = 2 } = {}) {
  const num = parseNumber(value, label);
  if (num === null) return null;
  if (num < min || num > max) throw new Error(`${label}超出范围（${min}~${max}）`);
  return Number(num.toFixed(scale));
}

const pad2 = (value) => String(value).padStart(2, '0');

/** 日期解析：Excel 序列号 / Date 对象 / 多种字符串格式 → 'YYYY-MM-DD HH:mm:ss' */
function parseDateTime(value, label) {
  if (value === undefined || value === null || String(value).trim() === '') return null;

  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    return formatDateTime(value);
  }

  if (typeof value === 'number' && Number.isFinite(value)) {
    const ms = Math.round((value - 25569) * 86400 * 1000);
    const date = new Date(ms);
    if (Number.isNaN(date.getTime())) throw new Error(`${label}不是有效日期`);
    return `${date.getUTCFullYear()}-${pad2(date.getUTCMonth() + 1)}-${pad2(date.getUTCDate())} ${pad2(date.getUTCHours())}:${pad2(date.getUTCMinutes())}:${pad2(date.getUTCSeconds())}`;
  }

  const text = String(value).trim().replace('T', ' ').replace(/\.\d+Z?$/, '').replace(/Z$/, '');
  const matched = text.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(?:[ ]+(\d{1,2}):(\d{1,2})(?::(\d{1,2}))?)?$/);
  if (!matched) throw new Error(`${label}格式不正确（应为 YYYY-MM-DD 或 YYYY-MM-DD HH:mm:ss）`);
  const [, y, m, d, hh = '00', mm = '00', ss = '00'] = matched;
  const date = new Date(Number(y), Number(m) - 1, Number(d), Number(hh), Number(mm), Number(ss));
  if (Number.isNaN(date.getTime())) throw new Error(`${label}不是有效日期`);
  return formatDateTime(date);
}

/* =========================================================================
 * Excel 样式工具
 * ====================================================================== */

const BORDER_COLOR = 'D9E5EC';
const thinBorder = () => ({ style: 'thin', color: { rgb: BORDER_COLOR } });
const allBorders = () => ({ top: thinBorder(), bottom: thinBorder(), left: thinBorder(), right: thinBorder() });

const STYLE = {
  title: () => ({
    font: { name: '微软雅黑', sz: 15, bold: true, color: { rgb: 'FFFFFFFF' } },
    fill: { patternType: 'solid', fgColor: { rgb: 'FF0B2431' } },
    alignment: { horizontal: 'left', vertical: 'center', indent: 1 }
  }),
  subtitle: () => ({
    font: { name: '微软雅黑', sz: 9.5, color: { rgb: 'FF526B7A' } },
    fill: { patternType: 'solid', fgColor: { rgb: 'FFF2F7F9' } },
    alignment: { horizontal: 'left', vertical: 'center', indent: 1 }
  }),
  category: () => ({
    font: { name: '微软雅黑', sz: 10, bold: true, color: { rgb: 'FF0B8F86' } },
    fill: { patternType: 'solid', fgColor: { rgb: 'FFE4F8F4' } },
    alignment: { horizontal: 'center', vertical: 'center' },
    border: allBorders()
  }),
  header: () => ({
    font: { name: '微软雅黑', sz: 10, bold: true, color: { rgb: 'FF0B2431' } },
    fill: { patternType: 'solid', fgColor: { rgb: 'FFD7EDF0' } },
    alignment: { horizontal: 'center', vertical: 'center', wrapText: true },
    border: allBorders()
  }),
  cell: (zebra) => ({
    font: { name: '微软雅黑', sz: 9.5, color: { rgb: 'FF2B3F4C' } },
    fill: zebra ? { patternType: 'solid', fgColor: { rgb: 'FFF8FBFC' } } : undefined,
    alignment: { vertical: 'center' },
    border: allBorders()
  }),
  number: (zebra) => ({
    font: { name: '微软雅黑', sz: 9.5, color: { rgb: 'FF2B3F4C' } },
    fill: zebra ? { patternType: 'solid', fgColor: { rgb: 'FFF8FBFC' } } : undefined,
    alignment: { horizontal: 'right', vertical: 'center' },
    border: allBorders()
  }),
  total: () => ({
    font: { name: '微软雅黑', sz: 10, bold: true, color: { rgb: 'FF0B8F86' } },
    fill: { patternType: 'solid', fgColor: { rgb: 'FFE4F8F4' } },
    alignment: { vertical: 'center' },
    border: { top: { style: 'medium', color: { rgb: 'FF12B8A6' } }, bottom: thinBorder(), left: thinBorder(), right: thinBorder() }
  }),
  totalNumber: () => ({
    font: { name: '微软雅黑', sz: 10, bold: true, color: { rgb: 'FF0B8F86' } },
    fill: { patternType: 'solid', fgColor: { rgb: 'FFE4F8F4' } },
    alignment: { horizontal: 'right', vertical: 'center' },
    border: { top: { style: 'medium', color: { rgb: 'FF12B8A6' } }, bottom: thinBorder(), left: thinBorder(), right: thinBorder() }
  }),
  section: () => ({
    font: { name: '微软雅黑', sz: 11, bold: true, color: { rgb: 'FFFFFFFF' } },
    fill: { patternType: 'solid', fgColor: { rgb: 'FF12B8A6' } },
    alignment: { horizontal: 'left', vertical: 'center', indent: 1 }
  }),
  noteLabel: () => ({
    font: { name: '微软雅黑', sz: 9.5, bold: true, color: { rgb: 'FF0B2431' } },
    fill: { patternType: 'solid', fgColor: { rgb: 'FFF2F7F9' } },
    alignment: { vertical: 'center', wrapText: true },
    border: allBorders()
  }),
  noteValue: () => ({
    font: { name: '微软雅黑', sz: 9.5, color: { rgb: 'FF2B3F4C' } },
    alignment: { vertical: 'center', wrapText: true },
    border: allBorders()
  })
};

function colLetter(index) {
  let letter = '';
  let current = index;
  while (current >= 0) {
    letter = String.fromCharCode((current % 26) + 65) + letter;
    current = Math.floor(current / 26) - 1;
  }
  return letter;
}

/**
 * 生成带标题 / 筛选说明 / 分类色带 / 表头样式 / 合计行的数据工作表
 */
function buildStyledSheet(options) {
  const { title, subtitle, groups, headers, rows, widths, formats = {}, totals = null } = options;
  const columnCount = headers.length;
  const matrix = [];

  matrix.push([title, ...new Array(columnCount - 1).fill(null)]); // 0 标题
  matrix.push([subtitle, ...new Array(columnCount - 1).fill(null)]); // 1 副标题/筛选条件
  matrix.push(new Array(columnCount).fill(null)); // 2 空行（紧凑）
  matrix.push(groups.flatMap((group) => [group.name, ...new Array(group.span - 1).fill(null)])); // 3 分类
  matrix.push(headers.slice()); // 4 表头
  const headerRowIndex = 4;
  const dataStartIndex = 5;
  for (const row of rows) matrix.push(row.map((value) => (value === undefined ? null : value)));
  let totalRowIndex = -1;
  if (totals) {
    totalRowIndex = matrix.length;
    matrix.push(totals);
  }

  const sheet = XLSX_STYLE.utils.aoa_to_sheet(matrix);
  const merges = [];
  merges.push({ s: { r: 0, c: 0 }, e: { r: 0, c: columnCount - 1 } });
  merges.push({ s: { r: 1, c: 0 }, e: { r: 1, c: columnCount - 1 } });
  let groupCol = 0;
  for (const group of groups) {
    merges.push({ s: { r: 3, c: groupCol }, e: { r: 3, c: groupCol + group.span - 1 } });
    groupCol += group.span;
  }
  sheet['!merges'] = merges;
  sheet['!cols'] = widths.map((width) => ({ wch: width }));
  sheet['!rows'] = [{ hpt: 28 }, { hpt: 18 }, { hpt: 6 }, { hpt: 20 }, { hpt: 30 }];

  const setStyle = (row, col, style) => {
    const address = `${colLetter(col)}${row + 1}`;
    if (!sheet[address]) sheet[address] = { t: 's', v: null };
    sheet[address].s = style;
  };

  for (let col = 0; col < columnCount; col++) {
    setStyle(0, col, STYLE.title());
    setStyle(1, col, STYLE.subtitle());
    setStyle(3, col, STYLE.category());
    setStyle(4, col, STYLE.header());
  }

  for (let rowIndex = 0; rowIndex < rows.length; rowIndex++) {
    const sheetRow = dataStartIndex + rowIndex;
    const zebra = rowIndex % 2 === 1;
    for (let col = 0; col < columnCount; col++) {
      const style = formats[col] === 'text' ? STYLE.cell(zebra) : STYLE.number(zebra);
      setStyle(sheetRow, col, style);
      const address = `${colLetter(col)}${sheetRow + 1}`;
      if (formats[col] && formats[col] !== 'text' && typeof matrix[sheetRow][col] === 'number') {
        sheet[address].z = formats[col];
      }
    }
  }

  if (totals) {
    for (let col = 0; col < columnCount; col++) {
      setStyle(totalRowIndex, col, formats[col] && formats[col] !== 'text' ? STYLE.totalNumber() : STYLE.total());
      const address = `${colLetter(col)}${totalRowIndex + 1}`;
      if (formats[col] && typeof matrix[totalRowIndex][col] === 'number') sheet[address].z = formats[col];
    }
  }

  // 自动筛选（表头 + 数据行，不含标题/分类/合计）
  const filterLastRow = (totalRowIndex > 0 ? totalRowIndex : matrix.length) - 1 + 1;
  sheet['!autofilter'] = {
    ref: `A${headerRowIndex + 1}:${colLetter(columnCount - 1)}${Math.max(headerRowIndex + 1, filterLastRow - 1 + 1)}`
  };

  return sheet;
}

/** 生成“导出说明 / 填写说明”这类纯说明工作表（带分节色带） */
function buildNoteSheet(sections, widths = [22, 110]) {
  const matrix = [];
  const stylePlan = []; // {r, c, style}
  matrix.push(['实践中心 · 数据说明', null]);
  stylePlan.push({ r: 0, c: 0, style: STYLE.title() }, { r: 0, c: 1, style: STYLE.title() });
  matrix.push(['本表由系统自动生成，用于说明导出/导入口径，不参与导入', null]);
  stylePlan.push({ r: 1, c: 0, style: STYLE.subtitle() }, { r: 1, c: 1, style: STYLE.subtitle() });
  matrix.push([null, null]);
  for (const section of sections) {
    const sectionRow = matrix.length;
    matrix.push([section.title, null]);
    stylePlan.push({ r: sectionRow, c: 0, style: STYLE.section() }, { r: sectionRow, c: 1, style: STYLE.section() });
    for (const item of section.items) {
      matrix.push([item.label, item.value]);
      const r = matrix.length - 1;
      stylePlan.push({ r, c: 0, style: STYLE.noteLabel() }, { r, c: 1, style: STYLE.noteValue() });
    }
    matrix.push([null, null]);
  }

  const sheet = XLSX_STYLE.utils.aoa_to_sheet(matrix);
  sheet['!cols'] = widths.map((wch) => ({ wch }));
  sheet['!merges'] = sections.reduce((acc, section) => acc, []);
  // 合并说明表的分节标题、标题行
  const allMerges = [{ s: { r: 0, c: 0 }, e: { r: 0, c: 1 } }, { s: { r: 1, c: 0 }, e: { r: 1, c: 1 } }];
  let rowCursor = 3;
  for (const section of sections) {
    allMerges.push({ s: { r: rowCursor, c: 0 }, e: { r: rowCursor, c: 1 } });
    rowCursor += 1 + section.items.length + 1;
  }
  sheet['!merges'] = allMerges;
  for (const plan of stylePlan) {
    const address = `${colLetter(plan.c)}${plan.r + 1}`;
    if (!sheet[address]) sheet[address] = { t: 's', v: null };
    sheet[address].s = plan.style;
  }
  return sheet;
}

/* =========================================================================
 * 导出数据（支持筛选条件）
 * ====================================================================== */

const DATA_COLUMNS = [
  '数据ID',
  '任务名称',
  '运营计划名称',
  '项目名称',
  '企业名称',
  '统一社会信用代码',
  '责任学院',
  '责任人',
  '计划人数',
  '完成人数',
  '计划学时',
  '完成学时',
  '预期收入',
  '实际收入',
  '起始时间',
  '结束时间',
  'OA报告号',
  '附件',
  '备注'
];

const DATA_GROUPS = [
  { name: '基础信息', span: 8 },
  { name: '计划指标', span: 3 },
  { name: '完成指标', span: 3 },
  { name: '运营与备注', span: 5 }
];

const ENTERPRISE_COLUMNS = ['企业ID', '企业名称', '统一社会信用代码', '营业执照', '信用报告', '联系人', '联系电话', '省', '市', '详细地址', '责任学院'];
const ENTERPRISE_GROUPS = [
  { name: '企业标识', span: 3 },
  { name: '资质材料', span: 2 },
  { name: '联系方式', span: 2 },
  { name: '地址', span: 3 },
  { name: '归属', span: 1 }
];

const USER_COLUMNS = ['用户ID', '用户名', '权限', '状态', '所属学院'];
const USER_GROUPS = [{ name: '账号信息', span: 3 }, { name: '归属与状态', span: 2 }];

const COLLEGE_COLUMNS = ['学院ID', '学院名称'];
const COLLEGE_GROUPS = [{ name: '二级学院', span: 2 }];

const TASK_COLUMNS = ['任务ID', '任务名称'];
const TASK_GROUPS = [{ name: '任务名称管理表', span: 2 }];

const OPERATION_COLUMNS = ['运营计划ID', '运营计划名称', '所属任务'];
const OPERATION_GROUPS = [{ name: '任务运营表', span: 3 }];

function parseFilters(raw = {}) {
  const filters = {
    collegeId: raw.college_id ? Number(raw.college_id) : null,
    taskId: raw.task_id ? Number(raw.task_id) : null,
    operationId: raw.operation_id ? Number(raw.operation_id) : null,
    start: raw.start ? parseDateTime(raw.start, '起始时间') : null,
    end: raw.end ? parseDateTime(raw.end, '结束时间') : null
  };
  for (const [key, value] of Object.entries(filters)) {
    if (value !== null && (key.endsWith('Id') && (!Number.isInteger(value) || value <= 0))) {
      throw BAD('导出筛选条件无效');
    }
  }
  return filters;
}

async function buildFilterContext(filters) {
  const college = filters.collegeId
    ? await queryOne('SELECT college_id, college_name FROM college WHERE college_id = ?', [filters.collegeId])
    : null;
  if (filters.collegeId && !college) throw BAD('筛选的责任学院不存在');
  const task = filters.taskId ? await queryOne('SELECT task_id, task_name FROM task_name WHERE task_id = ?', [filters.taskId]) : null;
  if (filters.taskId && !task) throw BAD('筛选的任务不存在');
  const operation = filters.operationId
    ? await queryOne(
        `SELECT o.operation_id, o.operation_name, o.task_id, t.task_name
           FROM task_operation o LEFT JOIN task_name t ON t.task_id = o.task_id WHERE o.operation_id = ?`,
        [filters.operationId]
      )
    : null;
  if (filters.operationId && !operation) throw BAD('筛选的运营计划不存在');
  return { college, task, operation };
}

function buildDataWhere(filters) {
  const conditions = [];
  const params = [];
  if (filters.collegeId) {
    conditions.push('d.responsible_college = (SELECT college_name FROM college WHERE college_id = ?)');
    params.push(filters.collegeId);
  }
  if (filters.taskId) {
    conditions.push('o.task_id = ?');
    params.push(filters.taskId);
  }
  if (filters.operationId) {
    conditions.push('d.operation_id = ?');
    params.push(filters.operationId);
  }
  if (filters.start) {
    conditions.push('d.start_time >= ?');
    params.push(filters.start);
  }
  if (filters.end) {
    conditions.push('d.start_time <= ?');
    params.push(filters.end);
  }
  return { where: conditions.length ? `WHERE ${conditions.join(' AND ')}` : '', params };
}

function describeFilters(filters, context) {
  const parts = [];
  if (context.college) parts.push(`责任学院 = ${context.college.college_name}`);
  if (context.task) parts.push(`任务 = ${context.task.task_name}`);
  if (context.operation) parts.push(`运营计划 = ${context.operation.operation_name}`);
  if (filters.start) parts.push(`起始时间 ≥ ${filters.start.slice(0, 10)}`);
  if (filters.end) parts.push(`起始时间 ≤ ${filters.end.slice(0, 10)}`);
  return parts.length ? parts.join(' · ') : '全部数据（未设置筛选条件）';
}

async function buildExportRows(filters, context) {
  const dataScope = buildDataWhere(filters);
  const dataRows = await query(
    `SELECT d.*, t.task_name, o.operation_name, e.name AS enterprise_name, e.credit_code
       FROM \`data\` d
       LEFT JOIN task_operation o ON o.operation_id = d.operation_id
       LEFT JOIN task_name t ON t.task_id = o.task_id
       LEFT JOIN enterprise e ON e.enterprise_id = d.enterprise_id
       ${dataScope.where}
      ORDER BY d.data_id`,
    dataScope.params
  );

  const enterpriseRows = filters.collegeId
    ? await query(
        `SELECT e.*, c.college_name FROM enterprise e
           LEFT JOIN college c ON c.college_id = e.responsible_college
          WHERE e.responsible_college = ? ORDER BY e.enterprise_id`,
        [filters.collegeId]
      )
    : await query(
        `SELECT e.*, c.college_name FROM enterprise e
           LEFT JOIN college c ON c.college_id = e.responsible_college
          ORDER BY e.enterprise_id`
      );

  const userRows = filters.collegeId
    ? await query(
        `SELECT u.user_id, u.user_name, u.permission, u.status, c.college_name
           FROM \`user\` u LEFT JOIN college c ON c.college_id = u.college_id
          WHERE u.college_id = ? ORDER BY u.user_id`,
        [filters.collegeId]
      )
    : await query(
        `SELECT u.user_id, u.user_name, u.permission, u.status, c.college_name
           FROM \`user\` u LEFT JOIN college c ON c.college_id = u.college_id
          ORDER BY u.user_id`
      );

  const collegeRows = filters.collegeId
    ? await query('SELECT college_id, college_name FROM college WHERE college_id = ? ORDER BY college_id', [filters.collegeId])
    : await query('SELECT college_id, college_name FROM college ORDER BY college_id');

  const taskRows = filters.taskId
    ? await query('SELECT task_id, task_name FROM task_name WHERE task_id = ? ORDER BY task_id', [filters.taskId])
    : await query('SELECT task_id, task_name FROM task_name ORDER BY task_id');

  let operationRows;
  if (filters.operationId) {
    operationRows = [context.operation];
  } else if (filters.taskId) {
    operationRows = await query(
      `SELECT o.operation_id, o.operation_name, t.task_name
         FROM task_operation o LEFT JOIN task_name t ON t.task_id = o.task_id
        WHERE o.task_id = ? ORDER BY o.operation_id`,
      [filters.taskId]
    );
  } else {
    operationRows = await query(
      `SELECT o.operation_id, o.operation_name, t.task_name
         FROM task_operation o LEFT JOIN task_name t ON t.task_id = o.task_id
        ORDER BY o.operation_id`
    );
  }

  const summaryRows = await query(
    `SELECT COALESCE(NULLIF(d.responsible_college, ''), '未指定学院') AS college_name,
            COUNT(*) AS data_count,
            COALESCE(SUM(d.plan_people), 0) AS plan_people,
            COALESCE(SUM(d.completed_people), 0) AS completed_people,
            COALESCE(SUM(d.plan_hours), 0) AS plan_hours,
            COALESCE(SUM(d.completed_hours), 0) AS completed_hours,
            COALESCE(SUM(d.expected_income), 0) AS expected_income,
            COALESCE(SUM(d.actual_income), 0) AS actual_income
       FROM \`data\` d
       LEFT JOIN task_operation o ON o.operation_id = d.operation_id
       ${dataScope.where}
      GROUP BY d.responsible_college
      ORDER BY actual_income DESC`,
    dataScope.params
  );

  return { dataRows, enterpriseRows, userRows, collegeRows, taskRows, operationRows, summaryRows };
}

const numberFormats = {
  int: '#,##0',
  hours: '0.0',
  money: '#,##0.00'
};

async function buildWorkbook(filters) {
  const context = await buildFilterContext(filters);
  const rows = await buildExportRows(filters, context);
  const filterText = describeFilters(filters, context);
  const exportedAt = formatDateTime(new Date());
  const subtitle = `导出时间：${exportedAt} ｜ 筛选条件：${filterText} ｜ 数据来源：实践中心运营数据管理平台`;

  const workbook = XLSX_STYLE.utils.book_new();

  // 1) 业务数据
  const dataMatrix = rows.dataRows.map((row) => [
    row.data_id,
    row.task_name || '',
    row.operation_name || '',
    row.project_name || '',
    row.enterprise_name || '',
    row.credit_code || '',
    row.responsible_college || '',
    row.responsible_person || '',
    row.plan_people === null ? null : Number(row.plan_people),
    row.completed_people === null ? null : Number(row.completed_people),
    row.plan_hours === null ? null : Number(row.plan_hours),
    row.completed_hours === null ? null : Number(row.completed_hours),
    row.expected_income === null ? null : Number(row.expected_income),
    row.actual_income === null ? null : Number(row.actual_income),
    row.start_time || '',
    row.end_time || '',
    row.oa_report_no || '',
    row.attachment || '',
    row.remark || ''
  ]);
  const dataTotals = [
    '合计',
    `共 ${rows.dataRows.length} 条`,
    '',
    '',
    '',
    '',
    '',
    '',
    sumOf(rows.dataRows, 'plan_people'),
    sumOf(rows.dataRows, 'completed_people'),
    round1(sumOf(rows.dataRows, 'plan_hours')),
    round1(sumOf(rows.dataRows, 'completed_hours')),
    round2(sumOf(rows.dataRows, 'expected_income')),
    round2(sumOf(rows.dataRows, 'actual_income')),
    '',
    '',
    '',
    '',
    ''
  ];
  XLSX_STYLE.utils.book_append_sheet(
    workbook,
    buildStyledSheet({
      title: '实践中心 · 业务数据导出',
      subtitle,
      groups: DATA_GROUPS,
      headers: DATA_COLUMNS,
      rows: dataMatrix,
      widths: [8, 14, 26, 26, 24, 22, 16, 14, 10, 10, 10, 10, 13, 13, 20, 20, 16, 24, 30],
      formats: { 8: numberFormats.int, 9: numberFormats.int, 10: numberFormats.hours, 11: numberFormats.hours, 12: numberFormats.money, 13: numberFormats.money },
      totals: dataTotals
    }),
    '业务数据'
  );

  // 2) 企业信息
  const enterpriseMatrix = rows.enterpriseRows.map((row) => [
    row.enterprise_id,
    row.name,
    row.credit_code || '',
    row.business_license || '',
    row.credit_report || '',
    row.contact_person || '',
    row.contact_phone || '',
    row.province || '',
    row.city || '',
    row.detail_address || '',
    row.college_name || ''
  ]);
  XLSX_STYLE.utils.book_append_sheet(
    workbook,
    buildStyledSheet({
      title: '实践中心 · 企业信息导出',
      subtitle,
      groups: ENTERPRISE_GROUPS,
      headers: ENTERPRISE_COLUMNS,
      rows: enterpriseMatrix,
      widths: [8, 30, 22, 24, 24, 12, 16, 10, 10, 34, 16],
      formats: { 0: numberFormats.int },
      totals: ['合计', `共 ${rows.enterpriseRows.length} 家企业`, '', '', '', '', '', '', '', '', '']
    }),
    '企业信息'
  );

  // 3) 用户信息（不含密码）
  const userMatrix = rows.userRows.map((row) => [
    row.user_id,
    row.user_name,
    row.permission,
    Number(row.status) === 1 ? '启用' : '停用',
    row.college_name || ''
  ]);
  XLSX_STYLE.utils.book_append_sheet(
    workbook,
    buildStyledSheet({
      title: '实践中心 · 用户信息导出',
      subtitle,
      groups: USER_GROUPS,
      headers: USER_COLUMNS,
      rows: userMatrix,
      widths: [8, 20, 12, 10, 20],
      formats: { 0: numberFormats.int },
      totals: ['合计', `共 ${rows.userRows.length} 个账号`, '', '', '']
    }),
    '用户信息'
  );

  // 4) 基础表
  XLSX_STYLE.utils.book_append_sheet(
    workbook,
    buildStyledSheet({
      title: '实践中心 · 二级学院',
      subtitle,
      groups: COLLEGE_GROUPS,
      headers: COLLEGE_COLUMNS,
      rows: rows.collegeRows.map((row) => [row.college_id, row.college_name]),
      widths: [10, 26],
      formats: { 0: numberFormats.int },
      totals: ['合计', `共 ${rows.collegeRows.length} 个学院`]
    }),
    '二级学院'
  );

  XLSX_STYLE.utils.book_append_sheet(
    workbook,
    buildStyledSheet({
      title: '实践中心 · 任务名称',
      subtitle,
      groups: TASK_GROUPS,
      headers: TASK_COLUMNS,
      rows: rows.taskRows.map((row) => [row.task_id, row.task_name]),
      widths: [10, 26],
      formats: { 0: numberFormats.int },
      totals: ['合计', `共 ${rows.taskRows.length} 个任务`]
    }),
    '任务名称'
  );

  XLSX_STYLE.utils.book_append_sheet(
    workbook,
    buildStyledSheet({
      title: '实践中心 · 任务运营计划',
      subtitle,
      groups: OPERATION_GROUPS,
      headers: OPERATION_COLUMNS,
      rows: rows.operationRows.map((row) => [row.operation_id, row.operation_name, row.task_name || '']),
      widths: [12, 30, 20],
      formats: { 0: numberFormats.int },
      totals: ['合计', `共 ${rows.operationRows.length} 个运营计划`, '']
    }),
    '任务运营'
  );

  // 5) 汇总统计
  const summaryMatrix = rows.summaryRows.map((row) => [
    row.college_name,
    Number(row.data_count),
    Number(row.plan_people),
    Number(row.completed_people),
    Number(row.plan_hours),
    Number(row.completed_hours),
    Number(row.expected_income),
    Number(row.actual_income)
  ]);
  const summaryTotals = [
    '合计',
    rows.summaryRows.reduce((sum, row) => sum + Number(row.data_count), 0),
    sumOf(rows.summaryRows, 'plan_people'),
    sumOf(rows.summaryRows, 'completed_people'),
    round1(sumOf(rows.summaryRows, 'plan_hours')),
    round1(sumOf(rows.summaryRows, 'completed_hours')),
    round2(sumOf(rows.summaryRows, 'expected_income')),
    round2(sumOf(rows.summaryRows, 'actual_income'))
  ];
  XLSX_STYLE.utils.book_append_sheet(
    workbook,
    buildStyledSheet({
      title: '实践中心 · 汇总统计（按责任学院）',
      subtitle,
      groups: [
        { name: '学院', span: 1 },
        { name: '规模', span: 1 },
        { name: '计划指标', span: 2 },
        { name: '计划学时', span: 1 },
        { name: '完成学时', span: 1 },
        { name: '收入', span: 2 }
      ],
      headers: ['责任学院', '业务数据条数', '计划人数', '完成人数', '计划学时', '完成学时', '预期收入', '实际收入'],
      rows: summaryMatrix,
      widths: [20, 13, 11, 11, 11, 11, 14, 14],
      formats: { 1: numberFormats.int, 2: numberFormats.int, 3: numberFormats.int, 4: numberFormats.hours, 5: numberFormats.hours, 6: numberFormats.money, 7: numberFormats.money },
      totals: summaryTotals
    }),
    '汇总统计'
  );

  // 6) 导出说明
  const noteSheet = buildNoteSheet([
    {
      title: '一、导出信息',
      items: [
        { label: '导出时间', value: exportedAt },
        { label: '筛选条件', value: filterText },
        { label: '数据来源', value: `实践中心运营数据管理平台（数据库 ${config.db.database}）` },
        { label: '工作表清单', value: '业务数据、企业信息、用户信息、二级学院、任务名称、任务运营、汇总统计、导出说明' }
      ]
    },
    {
      title: '二、数据统计',
      items: [
        { label: '业务数据条数', value: String(rows.dataRows.length) },
        { label: '企业条数', value: String(rows.enterpriseRows.length) },
        { label: '用户条数', value: String(rows.userRows.length) },
        { label: '计划人数合计', value: String(sumOf(rows.dataRows, 'plan_people')) },
        { label: '完成人数合计', value: String(sumOf(rows.dataRows, 'completed_people')) },
        { label: '计划学时合计', value: String(round1(sumOf(rows.dataRows, 'plan_hours'))) },
        { label: '完成学时合计', value: String(round1(sumOf(rows.dataRows, 'completed_hours'))) },
        { label: '预期收入合计', value: String(round2(sumOf(rows.dataRows, 'expected_income'))) },
        { label: '实际收入合计', value: String(round2(sumOf(rows.dataRows, 'actual_income'))) }
      ]
    },
    {
      title: '三、字段拆分说明',
      items: [
        { label: '人数', value: '拆分为「计划人数」「完成人数」两列' },
        { label: '学时', value: '拆分为「计划学时」「完成学时」两列' },
        { label: '收入', value: '拆分为「预期收入」「实际收入」两列（单位：元）' },
        { label: '关联数据', value: '业务数据带出任务、运营计划、企业名称/信用代码、责任学院、责任人；企业信息带出责任学院' }
      ]
    },
    {
      title: '四、导入说明',
      items: [
        { label: '可编辑工作表', value: '「企业信息」「业务数据」可修改后通过「数据导入导出 → Excel 导入」写回系统' },
        { label: '表头识别', value: '导入时会自动定位表头行（标题/分类行会被跳过），底部「合计」行不会被导入' },
        { label: '用户表', value: '用户账号不参与 Excel 导入（密码无法导出），如需迁移请使用 SQL 整库导入' }
      ]
    }
  ]);
  XLSX_STYLE.utils.book_append_sheet(workbook, noteSheet, '导出说明');

  return { workbook, rows, filterText };
}

function sumOf(list, field) {
  return list.reduce((sum, row) => sum + Number(row[field] || 0), 0);
}
function round1(value) {
  return Number(Number(value).toFixed(1));
}
function round2(value) {
  return Number(Number(value).toFixed(2));
}

/** 导出预览：返回筛选条件下的记录条数，供前端提示 */
async function buildExportPreview(filters) {
  const context = await buildFilterContext(filters);
  const scope = buildDataWhere(filters);
  const dataRow = await queryOne(
    `SELECT COUNT(*) AS total FROM \`data\` d
       LEFT JOIN task_operation o ON o.operation_id = d.operation_id
       ${scope.where}`,
    scope.params
  );
  const enterpriseRow = filters.collegeId
    ? await queryOne('SELECT COUNT(*) AS total FROM enterprise WHERE responsible_college = ?', [filters.collegeId])
    : await queryOne('SELECT COUNT(*) AS total FROM enterprise');
  const userRow = filters.collegeId
    ? await queryOne('SELECT COUNT(*) AS total FROM `user` WHERE college_id = ?', [filters.collegeId])
    : await queryOne('SELECT COUNT(*) AS total FROM `user`');
  const collegeCount = filters.collegeId ? 1 : (await queryOne('SELECT COUNT(*) AS total FROM college')).total;
  const taskCount = filters.taskId ? 1 : (await queryOne('SELECT COUNT(*) AS total FROM task_name')).total;
  const operationCount = filters.operationId
    ? 1
    : filters.taskId
      ? (await queryOne('SELECT COUNT(*) AS total FROM task_operation WHERE task_id = ?', [filters.taskId])).total
      : (await queryOne('SELECT COUNT(*) AS total FROM task_operation')).total;

  return {
    filterText: describeFilters(filters, context),
    counts: {
      data: Number(dataRow.total) || 0,
      enterprise: Number(enterpriseRow.total) || 0,
      user: Number(userRow.total) || 0,
      college: Number(collegeRowTotal(collegeCount)),
      task: Number(collegeRowTotal(taskCount)),
      operation: Number(operationCount) || 0
    }
  };
}

function collegeRowTotal(value) {
  return Number(value) || 0;
}

/* =========================================================================
 * Excel 导入
 * ====================================================================== */

const DATA_FIELD_ALIASES = {
  task_name: ['任务名称', '任务'],
  operation_name: ['运营计划名称', '任务运营计划名称', '运营计划'],
  project_name: ['项目名称', '项目'],
  enterprise_name: ['企业名称', '合作企业', '企业'],
  credit_code: ['统一社会信用代码', '信用代码'],
  responsible_college: ['责任学院', '学院'],
  responsible_person: ['责任人', '负责人'],
  plan_people: ['计划人数'],
  completed_people: ['完成人数', '已完成计划人数', '已完成人数'],
  plan_hours: ['计划学时'],
  completed_hours: ['完成学时', '已完成计划学时', '已完成学时'],
  expected_income: ['预期收入'],
  actual_income: ['实际收入'],
  start_time: ['起始时间', '开始时间'],
  end_time: ['结束时间'],
  oa_report_no: ['OA报告号', 'OA号'],
  remark: ['备注'],
  attachment: ['附件']
};

const ENTERPRISE_FIELD_ALIASES = {
  name: ['企业名称', '企业', '合作企业'],
  credit_code: ['统一社会信用代码', '信用代码'],
  business_license: ['营业执照'],
  credit_report: ['信用报告'],
  contact_person: ['联系人', '企业联系人'],
  contact_phone: ['联系电话', '企业电话', '电话'],
  province: ['省', '地址省', '省/直辖市'],
  city: ['市', '地址市'],
  detail_address: ['详细地址', '地址详细地址', '地址'],
  responsible_college: ['责任学院', '学院']
};

/** 根据表头行构建 字段 -> 列索引 映射 */
function buildHeaderMap(headerRow, aliases) {
  const dictionary = aliases || DATA_FIELD_ALIASES;
  const map = {};
  (headerRow || []).forEach((header, index) => {
    const normalized = normalizeHeader(header);
    if (!normalized) return;
    for (const [field, fieldAliases] of Object.entries(dictionary)) {
      if (map[field] !== undefined) continue;
      if (fieldAliases.some((alias) => normalizeHeader(alias) === normalized)) {
        map[field] = index;
        break;
      }
    }
  });
  return map;
}

/**
 * 从工作表中提取数据行：
 * - 自动定位表头行（跳过标题、筛选说明、分类色带）
 * - 跳过空行与底部「合计/小计」行
 */
function extractSheetTable(sheet, kind) {
  const matrix = XLSX.utils.sheet_to_json(sheet, { header: 1, raw: true, defval: null, blankrows: false });
  const aliases = kind === 'enterprise' ? ENTERPRISE_FIELD_ALIASES : DATA_FIELD_ALIASES;
  let headerIndex = -1;
  let headerMap = null;

  for (let index = 0; index < Math.min(matrix.length, 12); index++) {
    const map = buildHeaderMap(matrix[index] || [], aliases);
    const matched = Object.keys(map).length;
    if (matchHeaders(kind, map) && matched >= 2) {
      headerIndex = index;
      headerMap = map;
      break;
    }
  }
  if (headerIndex < 0) {
    throw BAD(
      kind === 'enterprise'
        ? '未找到「企业信息」表头（需要包含「企业名称」「责任学院」列）'
        : '未找到「业务数据」表头（需要包含「运营计划名称」「责任学院」列）'
    );
  }

  const rows = matrix.slice(headerIndex + 1).filter((row) => {
    const cells = (row || []).map((value) => String(value === null || value === undefined ? '' : value).trim());
    if (!cells.join('')) return false; // 空行
    const first = cells[0] || '';
    if (first.includes('合计') || first.includes('小计') || first.includes('共 ')) return false; // 合计行
    return true;
  });

  return { headerRow: matrix[headerIndex] || [], headerMap, rows, headerIndex };
}

function matchHeaders(kind, map) {
  if (kind === 'enterprise') return map.name !== undefined && map.responsible_college !== undefined;
  return map.operation_name !== undefined && map.responsible_college !== undefined;
}

function pick(row, headerMap, field) {
  const index = headerMap[field];
  if (index === undefined) return undefined;
  const value = row[index];
  if (value === undefined || value === null) return undefined;
  const text = String(value).trim();
  return text === '' ? undefined : value;
}

function textOf(row, headerMap, field, maxLength) {
  const value = pick(row, headerMap, field);
  if (value === undefined) return null;
  const text = String(value).trim();
  if (!text) return null;
  if (maxLength && text.length > maxLength) {
    throw new Error(`${field} 长度超过 ${maxLength} 个字符`);
  }
  return text;
}

function findBySheetName(workbook, keywords) {
  const name = workbook.SheetNames.find((sheetName) => keywords.some((keyword) => sheetName.includes(keyword)));
  return name ? workbook.Sheets[name] : null;
}

async function loadLookups() {
  const colleges = await query('SELECT college_id, college_name FROM college');
  const operations = await query(
    `SELECT o.operation_id, o.operation_name, o.task_id, t.task_name
       FROM task_operation o LEFT JOIN task_name t ON t.task_id = o.task_id`
  );
  const enterprises = await query('SELECT enterprise_id, name, credit_code, responsible_college FROM enterprise');
  const users = await query('SELECT user_id, user_name FROM `user`');

  const collegeByName = new Map(colleges.map((row) => [row.college_name, row]));
  const enterpriseByName = new Map(enterprises.map((row) => [row.name, row]));
  const enterpriseByCredit = new Map(enterprises.filter((row) => row.credit_code).map((row) => [row.credit_code, row]));
  const userByName = new Set(users.map((row) => row.user_name));
  const operationByKey = new Map();
  const operationsByName = new Map();
  for (const row of operations) {
    operationByKey.set(`${row.task_name || ''}||${row.operation_name}`, row);
    if (!operationsByName.has(row.operation_name)) operationsByName.set(row.operation_name, []);
    operationsByName.get(row.operation_name).push(row);
  }
  return { collegeByName, enterpriseByName, enterpriseByCredit, userByName, operationByKey, operationsByName };
}

async function importEnterprises(rows, headerMap, mode) {
  const result = { inserted: 0, updated: 0, skipped: 0, failed: 0, errors: [] };
  const lookups = await loadLookups();

  for (let index = 0; index < rows.length; index++) {
    const row = rows[index];
    const rowNumber = index + 1;
    try {
      const name = textOf(row, headerMap, 'name', 100);
      const collegeName = textOf(row, headerMap, 'responsible_college', 50);
      if (!name) throw new Error('企业名称必填');
      if (!collegeName) throw new Error('责任学院必填');
      const college = lookups.collegeByName.get(collegeName);
      if (!college) throw new Error(`责任学院「${collegeName}」不存在`);

      const payload = {
        credit_code: textOf(row, headerMap, 'credit_code', 20),
        business_license: textOf(row, headerMap, 'business_license', 100),
        credit_report: textOf(row, headerMap, 'credit_report', 100),
        contact_person: textOf(row, headerMap, 'contact_person', 50),
        contact_phone: textOf(row, headerMap, 'contact_phone', 20),
        province: textOf(row, headerMap, 'province', 20),
        city: textOf(row, headerMap, 'city', 20),
        detail_address: textOf(row, headerMap, 'detail_address', 200),
        responsible_college: college.college_id
      };

      const existing = lookups.enterpriseByName.get(name);
      if (existing) {
        if (mode === 'update') {
          await query(
            `UPDATE enterprise SET credit_code=?, business_license=?, credit_report=?, contact_person=?, contact_phone=?,
                province=?, city=?, detail_address=?, responsible_college=? WHERE enterprise_id=?`,
            [
              payload.credit_code,
              payload.business_license,
              payload.credit_report,
              payload.contact_person,
              payload.contact_phone,
              payload.province,
              payload.city,
              payload.detail_address,
              payload.responsible_college,
              existing.enterprise_id
            ]
          );
          result.updated += 1;
        } else {
          result.skipped += 1;
        }
        continue;
      }

      const inserted = await query(
        `INSERT INTO enterprise (name, credit_code, business_license, credit_report, contact_person, contact_phone,
            province, city, detail_address, responsible_college) VALUES (?,?,?,?,?,?,?,?,?,?)`,
        [
          name,
          payload.credit_code,
          payload.business_license,
          payload.credit_report,
          payload.contact_person,
          payload.contact_phone,
          payload.province,
          payload.city,
          payload.detail_address,
          payload.responsible_college
        ]
      );
      lookups.enterpriseByName.set(name, { enterprise_id: inserted.insertId, name, credit_code: payload.credit_code });
      result.inserted += 1;
    } catch (error) {
      result.failed += 1;
      if (result.errors.length < 200) result.errors.push({ row: rowNumber, reason: error.message });
    }
  }
  return result;
}

async function importData(rows, headerMap, mode) {
  const result = { inserted: 0, skipped: 0, failed: 0, errors: [] };
  const lookups = await loadLookups();

  const existing = await query('SELECT operation_id, project_name, responsible_college, start_time FROM `data`');
  const existingKeys = new Set(
    existing.map((row) => `${row.operation_id || ''}|${row.project_name || ''}|${row.responsible_college || ''}|${row.start_time || ''}`)
  );

  for (let index = 0; index < rows.length; index++) {
    const row = rows[index];
    const rowNumber = index + 1;
    try {
      const taskName = textOf(row, headerMap, 'task_name', 100);
      const operationName = textOf(row, headerMap, 'operation_name', 100);
      if (!operationName) throw new Error('运营计划名称必填');

      let operation = null;
      if (taskName) {
        operation = lookups.operationByKey.get(`${taskName}||${operationName}`) || null;
        if (!operation) throw new Error(`未找到任务「${taskName}」下的运营计划「${operationName}」`);
      } else {
        const matched = lookups.operationsByName.get(operationName) || [];
        if (!matched.length) throw new Error(`运营计划「${operationName}」不存在`);
        if (matched.length > 1) throw new Error(`运营计划「${operationName}」在多个任务下存在，请补充「任务名称」列`);
        operation = matched[0];
      }

      const collegeName = textOf(row, headerMap, 'responsible_college', 50);
      if (!collegeName) throw new Error('责任学院必填');
      if (!lookups.collegeByName.has(collegeName)) throw new Error(`责任学院「${collegeName}」不存在`);

      const enterpriseName = textOf(row, headerMap, 'enterprise_name', 100);
      const creditCode = textOf(row, headerMap, 'credit_code', 20);
      let enterprise = null;
      if (enterpriseName) {
        enterprise = lookups.enterpriseByName.get(enterpriseName) || null;
        if (!enterprise) throw new Error(`企业「${enterpriseName}」不存在，请先导入企业信息`);
      } else if (creditCode) {
        enterprise = lookups.enterpriseByCredit.get(creditCode) || null;
        if (!enterprise) throw new Error(`信用代码「${creditCode}」对应的企业不存在`);
      }

      const personName = textOf(row, headerMap, 'responsible_person', 50);
      if (personName && !lookups.userByName.has(personName)) {
        throw new Error(`责任人「${personName}」不是系统用户`);
      }

      const projectName = textOf(row, headerMap, 'project_name', 100);
      const startTime = parseDateTime(pick(row, headerMap, 'start_time'), '起始时间');
      const endTime = parseDateTime(pick(row, headerMap, 'end_time'), '结束时间');
      if (startTime && endTime && startTime > endTime) throw new Error('起始时间不能晚于结束时间');

      const payload = {
        operation_id: operation.operation_id,
        project_name: projectName,
        enterprise_id: enterprise ? enterprise.enterprise_id : null,
        responsible_college: collegeName,
        responsible_person: personName,
        plan_people: parseIntValue(pick(row, headerMap, 'plan_people'), '计划人数'),
        plan_hours: parseDecimalValue(pick(row, headerMap, 'plan_hours'), '计划学时', { max: 99999.9, scale: 1 }),
        expected_income: parseDecimalValue(pick(row, headerMap, 'expected_income'), '预期收入'),
        completed_people: parseIntValue(pick(row, headerMap, 'completed_people'), '完成人数'),
        completed_hours: parseDecimalValue(pick(row, headerMap, 'completed_hours'), '完成学时', { max: 99999.9, scale: 1 }),
        actual_income: parseDecimalValue(pick(row, headerMap, 'actual_income'), '实际收入'),
        start_time: startTime,
        end_time: endTime,
        oa_report_no: textOf(row, headerMap, 'oa_report_no', 50),
        attachment: textOf(row, headerMap, 'attachment', 255),
        remark: textOf(row, headerMap, 'remark', 255)
      };

      const key = `${payload.operation_id}|${payload.project_name || ''}|${payload.responsible_college}|${payload.start_time || ''}`;
      if (mode !== 'insert' && existingKeys.has(key)) {
        result.skipped += 1;
        continue;
      }

      await query(
        `INSERT INTO \`data\` (operation_id, project_name, enterprise_id, responsible_college, responsible_person,
            plan_people, plan_hours, expected_income, completed_people, completed_hours, actual_income,
            start_time, end_time, oa_report_no, attachment, remark)
         VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
        [
          payload.operation_id,
          payload.project_name,
          payload.enterprise_id,
          payload.responsible_college,
          payload.responsible_person,
          payload.plan_people,
          payload.plan_hours,
          payload.expected_income,
          payload.completed_people,
          payload.completed_hours,
          payload.actual_income,
          payload.start_time,
          payload.end_time,
          payload.oa_report_no,
          payload.attachment,
          payload.remark
        ]
      );
      existingKeys.add(key);
      result.inserted += 1;
    } catch (error) {
      result.failed += 1;
      if (result.errors.length < 200) result.errors.push({ row: rowNumber, reason: error.message });
    }
  }
  return result;
}

async function buildTemplate() {
  const college = await queryOne('SELECT college_name FROM college ORDER BY college_id LIMIT 1');
  const operation = await queryOne(
    `SELECT o.operation_name, t.task_name FROM task_operation o LEFT JOIN task_name t ON t.task_id = o.task_id ORDER BY o.operation_id LIMIT 1`
  );
  const enterprise = await queryOne('SELECT name, credit_code FROM enterprise ORDER BY enterprise_id LIMIT 1');
  const user = await queryOne('SELECT user_name FROM `user` WHERE permission = ? ORDER BY user_id LIMIT 1', ['二级学院']);

  const workbook = XLSX_STYLE.utils.book_new();
  const subtitle = '填写说明：先删除示例行再填写真实数据；空行自动忽略；必填列见「填写说明」工作表';

  const dataHeaders = DATA_COLUMNS.slice(1); // 模板不需要「数据ID」列
  const dataGroups = [
    { name: '基础信息', span: 7 },
    { name: '计划指标', span: 3 },
    { name: '完成指标', span: 3 },
    { name: '运营与备注', span: 5 }
  ];
  const exampleRow = [
    operation?.task_name || '岗位实习',
    operation?.operation_name || '2025 年春季岗位实习',
    '示例项目（请删除本行）',
    enterprise?.name || '示例企业',
    enterprise?.credit_code || '',
    college?.college_name || '****学院',
    user?.user_name || '****学院',
    60,
    58,
    320,
    316,
    96000,
    92800,
    '2026-03-01 08:30:00',
    '2026-06-20 17:30:00',
    'OA-2026-0001',
    '',
    '示例数据'
  ];

  XLSX_STYLE.utils.book_append_sheet(
    workbook,
    buildStyledSheet({
      title: '实践中心 · 业务数据导入模板',
      subtitle,
      groups: dataGroups,
      headers: dataHeaders,
      rows: [exampleRow],
      widths: [14, 26, 26, 24, 22, 16, 14, 10, 10, 10, 10, 13, 13, 20, 20, 16, 24, 30],
      formats: { 7: numberFormats.int, 8: numberFormats.int, 9: numberFormats.hours, 10: numberFormats.hours, 11: numberFormats.money, 12: numberFormats.money }
    }),
    '业务数据'
  );

  XLSX_STYLE.utils.book_append_sheet(
    workbook,
    buildStyledSheet({
      title: '实践中心 · 企业信息导入模板',
      subtitle,
      groups: ENTERPRISE_GROUPS.slice(0, 5),
      headers: ENTERPRISE_COLUMNS.slice(1),
      rows: [
        [
          enterprise?.name || '示例企业',
          enterprise?.credit_code || '91**************2K',
          '营业执照.pdf',
          '信用报告.pdf',
          '张三',
          '0571-88888888',
          '浙江省',
          '杭州市',
          '示例详细地址',
          college?.college_name || '****学院'
        ]
      ],
      widths: [30, 22, 24, 24, 12, 16, 10, 10, 34, 16]
    }),
    '企业信息'
  );

  XLSX_STYLE.utils.book_append_sheet(
    workbook,
    buildNoteSheet([
      {
        title: '一、填写步骤',
        items: [
          { label: '第 1 步', value: '在「企业信息」表填写企业档案（企业名称、责任学院必填）；已存在的企业默认跳过' },
          { label: '第 2 步', value: '在「业务数据」表填写运营数据；运营计划名称、责任学院必填' },
          { label: '第 3 步', value: '删除示例行 → 保存为 .xlsx → 在「数据导入导出 → Excel 导入」上传' },
          { label: '第 4 步', value: '查看导入结果与失败明细，按提示修正后重新导入失败行' }
        ]
      },
      {
        title: '二、必填与关联字段',
        items: [
          { label: '运营计划名称', value: '必填。需与系统中已有运营计划名称一致；同名计划分属多个任务时，需要同时填写「任务名称」' },
          { label: '责任学院', value: '必填。必须与「学院管理」中的学院名称完全一致' },
          { label: '企业名称', value: '选填。填写时必须是系统已存在的企业（可先在「企业信息」表导入）' },
          { label: '责任人', value: '选填。必须是系统用户姓名（用户管理中的用户名）' }
        ]
      },
      {
        title: '三、数值与时间格式',
        items: [
          { label: '人数', value: '计划人数 / 完成人数，整数' },
          { label: '学时', value: '计划学时 / 完成学时，支持一位小数' },
          { label: '收入', value: '预期收入 / 实际收入，单位：元，支持两位小数；可写 1,234 或 12.5万' },
          { label: '时间', value: '支持 Excel 日期格式，或 YYYY-MM-DD / YYYY-MM-DD HH:mm:ss' }
        ]
      },
      {
        title: '四、导入策略与限制',
        items: [
          { label: '跳过重复', value: '默认策略：运营计划 + 项目名称 + 责任学院 + 起始时间相同视为重复，自动跳过' },
          { label: '仅新增', value: '不判重，全部插入（可能产生重复数据，请谨慎使用）' },
          { label: '更新企业信息', value: '已存在的企业按企业名称更新其档案字段' },
          { label: '用户表', value: '用户账号不支持 Excel 导入（密码无法导出），迁移请使用 SQL 整库导入' }
        ]
      }
    ])
    ,
    '填写说明'
  );

  return workbook;
}

/* =========================================================================
 * SQL 导出 / 导入
 * ====================================================================== */

async function buildSqlDump() {
  const schemaPath = path.join(__dirname, '..', 'schema.sql');
  const schema = fs.readFileSync(schemaPath, 'utf8');
  const createStatements = schema.match(/CREATE TABLE[\s\S]*?;\s*(?=\n|$)/g) || [];
  if (!createStatements.length) throw new Error('无法从 schema.sql 读取建表语句');

  const columnsMap = {};
  for (const table of TABLES) {
    const rows = await query(
      'SELECT COLUMN_NAME AS name FROM information_schema.columns WHERE table_schema = ? AND table_name = ? ORDER BY ORDINAL_POSITION',
      [config.db.database, table]
    );
    columnsMap[table] = rows.map((row) => row.name);
  }

  const statements = [];
  const escape = (value) => pool.escape(value);

  statements.push(`${EXPORT_MARKER}`);
  statements.push(`-- database: ${config.db.database}`);
  statements.push(`-- exported at: ${formatDateTime(new Date())}`);
  statements.push(`-- tables: ${TABLES.join(', ')}`);
  statements.push('');
  statements.push('SET NAMES utf8mb4;');
  statements.push('SET FOREIGN_KEY_CHECKS = 0;');
  statements.push('');

  for (const table of ['data', 'enterprise', 'task_operation', 'task_name', 'user', 'college']) {
    statements.push(`DROP TABLE IF EXISTS \`${table}\`;`);
  }
  statements.push('');
  for (const statement of createStatements) {
    statements.push(`${statement.trim()}`);
    statements.push('');
  }

  for (const table of TABLES) {
    const rows = await query(`SELECT * FROM \`${table}\``);
    const columns = columnsMap[table];
    if (!rows.length) {
      statements.push(`-- ${table}: 无数据`);
      continue;
    }
    statements.push(`-- ${table}: ${rows.length} 行`);
    for (const row of rows) {
      const values = columns.map((column) => escape(row[column]));
      statements.push(
        `INSERT INTO \`${table}\` (${columns.map((column) => `\`${column}\``).join(', ')}) VALUES (${values.join(', ')});`
      );
    }
    statements.push('');
  }

  statements.push('SET FOREIGN_KEY_CHECKS = 1;');
  statements.push(`${EXPORT_MARKER} END`);
  statements.push('');
  return statements.join('\n');
}

/* =========================================================================
 * 路由
 * ====================================================================== */

/** GET /api/transfer/excel/preview —— 导出预览（筛选条件下的记录数） */
router.get(
  '/excel/preview',
  wrap(async (req, res) => {
    const filters = parseFilters(req.query);
    const preview = await buildExportPreview(filters);
    ok(res, preview);
  })
);

/** GET /api/transfer/excel/export —— 导出 Excel（支持 college_id / task_id / operation_id / start / end 筛选） */
router.get(
  '/excel/export',
  wrap(async (req, res) => {
    const filters = parseFilters(req.query);
    const { workbook, rows, filterText } = await buildWorkbook(filters);
    const buffer = XLSX_STYLE.write(workbook, { type: 'buffer', bookType: 'xlsx' });
    const suffix = filterText === '全部数据（未设置筛选条件）' ? '全部数据' : '筛选数据';
    sendFile(
      res,
      buffer,
      `实践中心数据导出-${suffix}-${timestamp()}.xlsx`,
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    );
    void rows;
  })
);

/** GET /api/transfer/excel/template —— 导入模板（带标题/分类/样式） */
router.get(
  '/excel/template',
  wrap(async (req, res) => {
    const workbook = await buildTemplate();
    const buffer = XLSX_STYLE.write(workbook, { type: 'buffer', bookType: 'xlsx' });
    sendFile(res, buffer, '实践中心数据导入模板.xlsx', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  })
);

/** POST /api/transfer/excel/import —— 导入 Excel（企业信息 + 业务数据） */
router.post(
  '/excel/import',
  upload.single('file'),
  wrap(async (req, res) => {
    if (!req.file) throw BAD('请选择要导入的 Excel 文件（.xlsx / .xls）');
    const originalName = Buffer.from(req.file.originalname || '', 'latin1').toString('utf8');
    if (!/\.(xlsx|xls)$/i.test(originalName)) throw BAD('只支持 .xlsx / .xls 文件');

    let workbook;
    try {
      workbook = XLSX.read(req.file.buffer, { type: 'buffer', cellDates: true });
    } catch (error) {
      throw BAD('Excel 文件解析失败，请确认文件未损坏');
    }

    const mode = String(req.body?.mode || 'skip') === 'insert' ? 'insert' : String(req.body?.mode || 'skip') === 'update' ? 'update' : 'skip';
    const warnings = [];
    const result = { enterprise: null, data: null, warnings, mode };

    const enterpriseSheet = findBySheetName(workbook, ['企业信息', '企业']);
    if (enterpriseSheet) {
      const { headerMap, rows } = extractSheetTable(enterpriseSheet, 'enterprise');
      result.enterprise = await importEnterprises(rows, headerMap, mode === 'insert' ? 'insert' : mode);
    } else {
      warnings.push('未找到「企业信息」工作表，跳过企业导入');
    }

    const dataSheet = findBySheetName(workbook, ['业务数据', '数据']);
    if (dataSheet) {
      const { headerMap, rows } = extractSheetTable(dataSheet, 'data');
      result.data = await importData(rows, headerMap, mode === 'insert' ? 'insert' : mode);
    } else {
      warnings.push('未找到「业务数据」工作表，跳过业务数据导入');
    }

    for (const sheetName of workbook.SheetNames) {
      if (sheetName.includes('企业') || sheetName.includes('业务数据') || sheetName.includes('说明')) continue;
      if (sheetName.includes('用户')) warnings.push(`已忽略「${sheetName}」：用户账号不支持 Excel 导入（请用 SQL 整库导入）`);
    }

    if (!result.enterprise && !result.data) throw BAD('未找到可导入的工作表（需要「企业信息」或「业务数据」）');

    result.summary = {
      inserted: (result.enterprise?.inserted || 0) + (result.data?.inserted || 0),
      updated: result.enterprise?.updated || 0,
      skipped: (result.enterprise?.skipped || 0) + (result.data?.skipped || 0),
      failed: (result.enterprise?.failed || 0) + (result.data?.failed || 0)
    };

    ok(res, result, `导入完成：新增 ${result.summary.inserted} 条，跳过 ${result.summary.skipped} 条，失败 ${result.summary.failed} 条`);
  })
);

/** GET /api/transfer/sql/export —— 导出整库 SQL */
router.get(
  '/sql/export',
  wrap(async (req, res) => {
    const sqlText = await buildSqlDump();
    const buffer = Buffer.from(sqlText, 'utf8');
    sendFile(res, buffer, `实践中心整库备份-${timestamp()}.sql`, 'application/sql; charset=utf-8');
  })
);

/** POST /api/transfer/sql/import —— 导入整库 SQL（执行前自动备份） */
router.post(
  '/sql/import',
  upload.single('file'),
  wrap(async (req, res) => {
    if (!req.file) throw BAD('请选择要导入的 .sql 文件');
    const originalName = Buffer.from(req.file.originalname || '', 'latin1').toString('utf8');
    if (!/\.sql$/i.test(originalName)) throw BAD('只支持 .sql 文件');
    if (String(req.body?.confirm || '') !== 'IMPORT') throw BAD('请先确认覆盖导入（confirm=IMPORT）');

    const sqlText = req.file.buffer.toString('utf8');
    if (!sqlText.trim()) throw BAD('SQL 文件为空');
    if (!/CREATE TABLE|INSERT INTO/i.test(sqlText)) throw BAD('SQL 文件内容不包含建表或插入语句，已拒绝执行');

    const backupText = await buildSqlDump();
    const backupName = `before-import-${timestamp()}.sql`;
    const backupPath = path.join(BACKUP_DIR, backupName);
    fs.writeFileSync(backupPath, backupText, 'utf8');

    const mysql = require('mysql2/promise');
    const connection = await mysql.createConnection({
      host: config.db.host,
      port: config.db.port,
      user: config.db.user,
      password: config.db.password,
      database: config.db.database,
      multipleStatements: true,
      charset: 'utf8mb4'
    });
    try {
      await connection.query('SET FOREIGN_KEY_CHECKS = 0');
      await connection.query(sqlText);
    } finally {
      try {
        await connection.query('SET FOREIGN_KEY_CHECKS = 1');
      } catch (_) {
        /* ignore */
      }
      await connection.end();
    }

    const counts = {};
    for (const table of TABLES) {
      const row = await queryOne(`SELECT COUNT(*) AS total FROM \`${table}\``);
      counts[table] = Number(row.total) || 0;
    }

    const { checkSchema } = require('../lib/bootstrap');
    const schemaStatus = await checkSchema();
    if (!schemaStatus.ready) throw CONFLICT(`导入后缺少业务表：${schemaStatus.missing.join(', ')}`);

    ok(res, { backupFile: backupName, counts, warnings: [] }, `SQL 导入完成，导入前备份已保存为 ${backupName}`);
  })
);

module.exports = router;
