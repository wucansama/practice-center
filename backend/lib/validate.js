'use strict';

/**
 * HTTP 业务异常与入参校验工具。
 * 所有校验失败统一抛 HttpError(400)，由 server.js 统一转成 { code, msg }。
 */

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.name = 'HttpError';
    this.status = status;
  }
}

const BAD = (msg) => new HttpError(400, msg);
const NOT_FOUND = (msg) => new HttpError(404, msg);
const FORBIDDEN = (msg) => new HttpError(403, msg);
const CONFLICT = (msg) => new HttpError(409, msg);

function isEmpty(value) {
  return value === undefined || value === null || String(value).trim() === '';
}

/** 必填文本，返回去空格后的字符串 */
function requiredText(value, label, maxLength = 255) {
  if (isEmpty(value)) throw BAD(`${label}不能为空`);
  const text = String(value).trim();
  if (text.length > maxLength) throw BAD(`${label}长度不能超过 ${maxLength} 个字符`);
  return text;
}

/** 选填文本：空值返回 null */
function optionalText(value, label, maxLength = 255) {
  if (isEmpty(value)) return null;
  const text = String(value).trim();
  if (text.length > maxLength) throw BAD(`${label}长度不能超过 ${maxLength} 个字符`);
  return text;
}

/** 正整数 ID */
function requiredId(value, label) {
  const num = Number(value);
  if (!Number.isInteger(num) || num <= 0) throw BAD(`${label}无效`);
  return num;
}

/** 选填整数：空值返回 null */
function optionalInt(value, label, { min = -Infinity, max = Infinity } = {}) {
  if (isEmpty(value)) return null;
  const num = Number(value);
  if (!Number.isInteger(num) || num < min || num > max) throw BAD(`${label}必须是 ${min} ~ ${max} 之间的整数`);
  return num;
}

/** 选填小数：空值返回 null */
function optionalDecimal(value, label, { min = 0, max = 99999999.99, scale = 2 } = {}) {
  if (isEmpty(value)) return null;
  const num = Number(value);
  if (!Number.isFinite(num) || num < min || num > max) throw BAD(`${label}必须是 ${min} ~ ${max} 之间的数字`);
  return Number(num.toFixed(scale));
}

/** 选填日期时间：接受 YYYY-MM-DD / YYYY-MM-DD HH:mm(:ss) / ISO 字符串，统一返回 MySQL DATETIME */
function optionalDateTime(value, label) {
  if (isEmpty(value)) return null;
  const text = String(value).trim().replace('T', ' ').replace(/\.\d+Z?$/, '').replace(/Z$/, '');
  const match = text.match(/^(\d{4})-(\d{2})-(\d{2})(?:[ ](\d{2}):(\d{2})(?::(\d{2}))?)?$/);
  if (!match) throw BAD(`${label}格式不正确（应为 YYYY-MM-DD 或 YYYY-MM-DD HH:mm:ss）`);
  const [, y, m, d, hh = '00', mm = '00', ss = '00'] = match;
  const date = new Date(Number(y), Number(m) - 1, Number(d), Number(hh), Number(mm), Number(ss));
  if (Number.isNaN(date.getTime())) throw BAD(`${label}格式不正确`);
  return `${y}-${m}-${d} ${hh}:${mm}:${ss}`;
}

/** 枚举校验 */
function oneOf(value, allowed, label) {
  const text = requiredText(value, label, 50);
  if (!allowed.includes(text)) throw BAD(`${label}只能是 ${allowed.join(' / ')}`);
  return text;
}

/** 布尔/开关（1/0） */
function flag(value, label) {
  if (value === true || value === 1 || value === '1') return 1;
  if (value === false || value === 0 || value === '0') return 0;
  throw BAD(`${label}取值无效`);
}

module.exports = {
  HttpError,
  BAD,
  NOT_FOUND,
  FORBIDDEN,
  CONFLICT,
  isEmpty,
  requiredText,
  optionalText,
  requiredId,
  optionalInt,
  optionalDecimal,
  optionalDateTime,
  oneOf,
  flag
};
