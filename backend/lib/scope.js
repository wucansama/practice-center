'use strict';

const { FORBIDDEN, requiredId } = require('./validate');

/**
 * 数据权限辅助：
 *  - 管理员：不限制
 *  - 二级学院：数据表按 responsible_college（VARCHAR，学院名称）过滤；
 *              企业表按 responsible_college（INT，学院 ID）过滤。
 */

function collegeNameOf(req) {
  if (!req.user || !req.user.college_name) {
    throw FORBIDDEN('当前账号未绑定二级学院，无法操作本学院数据');
  }
  return req.user.college_name;
}

function collegeIdOf(req) {
  if (!req.user || !req.user.college_id) {
    throw FORBIDDEN('当前账号未绑定二级学院，无法操作本学院数据');
  }
  return req.user.college_id;
}

/** 数据表过滤子句：返回 { where, params }，where 为空串表示不限制 */
function dataScope(req, alias = 'd') {
  if (req.user.isAdmin) return { where: '', params: [] };
  return { where: `${alias}.responsible_college = ?`, params: [collegeNameOf(req)] };
}

/** 企业表过滤子句 */
function enterpriseScope(req, alias = 'e') {
  if (req.user.isAdmin) return { where: '', params: [] };
  return { where: `${alias}.responsible_college = ?`, params: [collegeIdOf(req)] };
}

/** 新增/修改时解析记录归属学院：管理员取入参，二级学院强制为本学院 */
function resolveCollege(req, requested) {
  if (!req.user.isAdmin) return { college_id: collegeIdOf(req), college_name: collegeNameOf(req) };
  return { college_id: requiredId(requested, '责任学院'), college_name: null };
}

module.exports = { collegeNameOf, collegeIdOf, dataScope, enterpriseScope, resolveCollege };
