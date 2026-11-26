'use strict';

const config = require('../config');
const jwt = require('jsonwebtoken');
const { queryOne } = require('../db');

/**
 * 认证与数据权限。
 * 角色只有两种：管理员（permission='管理员'）与二级学院（permission='二级学院'）。
 * 二级学院账号通过 user.college_id 绑定到 college，数据范围按 college_name 过滤。
 */

async function authenticate(req, res, next) {
  try {
    const header = req.headers.authorization || '';
    const token = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
    if (!token) return res.status(401).json({ code: 401, msg: '未登录或登录已过期' });

    let payload;
    try {
      payload = jwt.verify(token, config.jwt.secret);
    } catch (_) {
      return res.status(401).json({ code: 401, msg: '登录状态已失效，请重新登录' });
    }

    const user = await queryOne(
      `SELECT u.user_id, u.user_name, u.permission, u.status, u.college_id, c.college_name
         FROM \`user\` u
         LEFT JOIN college c ON c.college_id = u.college_id
        WHERE u.user_id = ?`,
      [payload.uid]
    );
    if (!user) return res.status(401).json({ code: 401, msg: '账号不存在，请重新登录' });
    if (Number(user.status) !== 1) return res.status(403).json({ code: 403, msg: '账号已停用，请联系管理员' });

    req.user = {
      ...user,
      status: Number(user.status),
      isAdmin: user.permission === '管理员'
    };
    next();
  } catch (error) {
    next(error);
  }
}

function requireAdmin(req, res, next) {
  if (!req.user || !req.user.isAdmin) {
    return res.status(403).json({ code: 403, msg: '仅管理员可执行该操作' });
  }
  next();
}

/** 二级学院账号必须已绑定学院才能操作业务数据 */
function requireCollegeBound(req, res, next) {
  if (!req.user.isAdmin && !req.user.college_name) {
    return res.status(403).json({ code: 403, msg: '当前账号未绑定二级学院，无法操作业务数据' });
  }
  next();
}

/** 当前登录用户可见范围描述 */
function viewerOf(req) {
  return {
    userId: req.user.user_id,
    userName: req.user.user_name,
    permission: req.user.permission,
    isAdmin: req.user.isAdmin,
    collegeId: req.user.college_id || null,
    collegeName: req.user.college_name || null
  };
}

function publicUser(user) {
  return {
    user_id: user.user_id,
    user_name: user.user_name,
    permission: user.permission,
    status: Number(user.status),
    college_id: user.college_id || null,
    college_name: user.college_name || null
  };
}

module.exports = { authenticate, requireAdmin, requireCollegeBound, viewerOf, publicUser };
