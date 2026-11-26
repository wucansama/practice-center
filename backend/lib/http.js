'use strict';

/**
 * 统一响应体：{ code: 0, msg, data }
 * 失败时 code 为 HTTP 状态码，便于前端统一拦截。
 */

function ok(res, data = null, msg = 'ok') {
  return res.json({ code: 0, msg, data });
}

function created(res, data = null, msg = '创建成功') {
  return res.status(201).json({ code: 0, msg, data });
}

function fail(res, status, msg) {
  return res.status(status).json({ code: status, msg });
}

/** 包裹异步路由，异常交给全局错误处理 */
function wrap(handler) {
  return (req, res, next) => Promise.resolve(handler(req, res, next)).catch(next);
}

/** 解析分页参数 */
function pagination(query, defaultPageSize = 10, maxPageSize = 100) {
  const page = Math.max(1, Number.parseInt(query.page, 10) || 1);
  const pageSize = Math.min(maxPageSize, Math.max(1, Number.parseInt(query.pageSize, 10) || defaultPageSize));
  return { page, pageSize, offset: (page - 1) * pageSize };
}

/** 分页返回体 */
function paged(list, total, page, pageSize) {
  return { list, total: Number(total) || 0, page, pageSize };
}

module.exports = { ok, created, fail, wrap, pagination, paged };
