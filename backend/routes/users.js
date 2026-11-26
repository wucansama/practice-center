'use strict';

// 用户管理（docs/api-contract.md §5，管理员专属）。
// 全部接口先 authenticate，再由 requireAdmin 拦截非管理员（403）。
const express = require('express');
const bcrypt = require('bcryptjs');
const { query, queryOne } = require('../db');
const { ok, created, wrap, pagination, paged } = require('../lib/http');
const {
  requiredText,
  optionalText,
  requiredId,
  oneOf,
  flag,
  isEmpty,
  BAD,
  NOT_FOUND,
  FORBIDDEN,
  CONFLICT
} = require('../lib/validate');
const { authenticate, requireAdmin } = require('../middleware/auth');

const router = express.Router();
router.use(authenticate, requireAdmin);

const PERMISSIONS = ['管理员', '二级学院'];

const LIST_SELECT = `SELECT u.user_id, u.user_name, u.permission, u.status, u.college_id, c.college_name
                       FROM \`user\` u
                       LEFT JOIN college c ON c.college_id = u.college_id`;

/** 状态过滤参数：仅接受 0 / 1 / 空 */
function statusQuery(value) {
  if (isEmpty(value)) return null;
  const text = String(value).trim();
  if (text !== '0' && text !== '1') throw BAD('状态只能是 0 或 1');
  return Number(text);
}

/** 校验学院存在（二级学院账号必须绑定真实学院） */
async function assertCollegeExists(collegeId) {
  const row = await queryOne('SELECT college_id FROM college WHERE college_id = ?', [collegeId]);
  if (!row) throw BAD('所属学院不存在');
}

/** 当前启用的管理员数量（用于“最后一个启用管理员”保护） */
async function countEnabledAdmins() {
  const row = await queryOne("SELECT COUNT(*) AS total FROM `user` WHERE permission = '管理员' AND status = 1");
  return Number(row?.total) || 0;
}

/** 把数据库行整理成契约要求的返回结构 */
function toPublic(row) {
  return {
    user_id: row.user_id,
    user_name: row.user_name,
    permission: row.permission,
    status: Number(row.status),
    college_id: row.college_id == null ? null : Number(row.college_id),
    college_name: row.college_name || null
  };
}

/** GET /api/users —— 分页查询，支持 keyword / permission / status */
router.get(
  '/',
  wrap(async (req, res) => {
    const { page, pageSize, offset } = pagination(req.query);
    const keyword = optionalText(req.query.keyword, '关键字', 50);
    const permission = isEmpty(req.query.permission) ? null : oneOf(req.query.permission, PERMISSIONS, '权限');
    const status = statusQuery(req.query.status);

    const where = [];
    const params = [];
    if (keyword) {
      where.push('u.user_name LIKE ?');
      params.push(`%${keyword}%`);
    }
    if (permission) {
      where.push('u.permission = ?');
      params.push(permission);
    }
    if (status !== null) {
      where.push('u.status = ?');
      params.push(status);
    }
    const whereSql = where.length ? ` WHERE ${where.join(' AND ')}` : '';

    const totalRow = await queryOne(`SELECT COUNT(*) AS total FROM \`user\` u${whereSql}`, params);
    const rows = await query(`${LIST_SELECT}${whereSql} ORDER BY u.user_id LIMIT ? OFFSET ?`, [
      ...params,
      pageSize,
      offset
    ]);

    ok(res, paged(rows.map(toPublic), totalRow?.total, page, pageSize));
  })
);

/** POST /api/users —— 新增用户（管理员 college_id 强制 null；二级学院必须绑定学院） */
router.post(
  '/',
  wrap(async (req, res) => {
    const body = req.body || {};
    const user_name = requiredText(body.user_name, '用户名', 50);
    const permission = oneOf(body.permission, PERMISSIONS, '权限');
    const password = requiredText(body.password, '密码', 100);
    if (password.length < 6) throw BAD('密码至少 6 位');
    const status = isEmpty(body.status) ? 1 : flag(body.status, '状态');

    let college_id = null;
    if (permission === '二级学院') {
      college_id = requiredId(body.college_id, '所属学院');
      await assertCollegeExists(college_id);
    }

    const duplicated = await queryOne('SELECT user_id FROM `user` WHERE user_name = ?', [user_name]);
    if (duplicated) throw CONFLICT('用户名已存在');

    const hash = await bcrypt.hash(password, 10);
    const result = await query(
      'INSERT INTO `user` (user_name, permission, password, status, college_id) VALUES (?, ?, ?, ?, ?)',
      [user_name, permission, hash, status, college_id]
    );

    created(res, { user_id: result.insertId }, '用户创建成功');
  })
);

/** PUT /api/users/:id —— 编辑用户（密码不在此接口修改） */
router.put(
  '/:id',
  wrap(async (req, res) => {
    const id = requiredId(req.params.id, '用户ID');
    const body = req.body || {};
    const target = await queryOne(
      'SELECT user_id, user_name, permission, status, college_id FROM `user` WHERE user_id = ?',
      [id]
    );
    if (!target) throw NOT_FOUND('用户不存在');

    const updates = [];
    const params = [];

    if (body.user_name !== undefined) {
      const user_name = requiredText(body.user_name, '用户名', 50);
      if (user_name !== target.user_name) {
        const duplicated = await queryOne('SELECT user_id FROM `user` WHERE user_name = ? AND user_id <> ?', [
          user_name,
          id
        ]);
        if (duplicated) throw CONFLICT('用户名已存在');
        updates.push('user_name = ?');
        params.push(user_name);
      }
    }

    let permission = target.permission;
    if (body.permission !== undefined) {
      const nextPermission = oneOf(body.permission, PERMISSIONS, '权限');
      if (id === req.user.user_id && nextPermission !== target.permission) {
        throw FORBIDDEN('不能修改自己的权限');
      }
      permission = nextPermission;
    }

    let status = Number(target.status);
    if (body.status !== undefined) {
      const nextStatus = flag(body.status, '状态');
      if (id === req.user.user_id && nextStatus === 0) throw FORBIDDEN('不能停用当前登录账号');
      status = nextStatus;
    }

    // 保护最后一个启用的管理员：不允许降级或停用
    const targetIsEnabledAdmin = target.permission === '管理员' && Number(target.status) === 1;
    if (targetIsEnabledAdmin && (permission !== '管理员' || status === 0)) {
      if ((await countEnabledAdmins()) <= 1) {
        throw BAD(permission !== '管理员' ? '不能降级最后一个启用的管理员' : '不能停用最后一个启用的管理员');
      }
    }

    // 学院归属：管理员强制 null；二级学院必须有学院
    const currentCollegeId = target.college_id == null ? null : Number(target.college_id);
    let nextCollegeId = currentCollegeId;
    if (permission === '管理员') {
      nextCollegeId = null;
    } else {
      if (!isEmpty(body.college_id)) {
        nextCollegeId = requiredId(body.college_id, '所属学院');
        await assertCollegeExists(nextCollegeId);
      }
      if (nextCollegeId == null) throw BAD('二级学院用户必须选择所属学院');
    }

    if (permission !== target.permission) {
      updates.push('permission = ?');
      params.push(permission);
    }
    if (status !== Number(target.status)) {
      updates.push('status = ?');
      params.push(status);
    }
    if (nextCollegeId !== currentCollegeId) {
      updates.push('college_id = ?');
      params.push(nextCollegeId);
    }

    if (!updates.length) return ok(res, null, '没有需要修改的内容');
    await query(`UPDATE \`user\` SET ${updates.join(', ')} WHERE user_id = ?`, [...params, id]);
    ok(res, null, '用户更新成功');
  })
);

/** PATCH /api/users/:id/status —— 启用 / 停用 */
router.patch(
  '/:id/status',
  wrap(async (req, res) => {
    const id = requiredId(req.params.id, '用户ID');
    const status = flag(req.body?.status, '状态');
    const target = await queryOne('SELECT user_id, permission, status FROM `user` WHERE user_id = ?', [id]);
    if (!target) throw NOT_FOUND('用户不存在');

    if (id === req.user.user_id && status === 0) throw FORBIDDEN('不能停用当前登录账号');
    if (target.permission === '管理员' && Number(target.status) === 1 && status === 0) {
      if ((await countEnabledAdmins()) <= 1) throw BAD('不能停用最后一个启用的管理员');
    }

    if (Number(target.status) === status) return ok(res, null, '状态未变化');
    await query('UPDATE `user` SET status = ? WHERE user_id = ?', [status, id]);
    ok(res, null, status === 1 ? '账号已启用' : '账号已停用');
  })
);

/** POST /api/users/:id/reset-password —— 重置密码（不传则 123456） */
router.post(
  '/:id/reset-password',
  wrap(async (req, res) => {
    const id = requiredId(req.params.id, '用户ID');
    const target = await queryOne('SELECT user_id FROM `user` WHERE user_id = ?', [id]);
    if (!target) throw NOT_FOUND('用户不存在');

    const raw = req.body?.password;
    const password = isEmpty(raw) ? '123456' : requiredText(raw, '密码', 100);
    if (password.length < 6) throw BAD('密码至少 6 位');

    const hash = await bcrypt.hash(password, 10);
    await query('UPDATE `user` SET password = ? WHERE user_id = ?', [hash, id]);
    ok(res, null, '密码已重置');
  })
);

/** DELETE /api/users/:id —— 删除用户 */
router.delete(
  '/:id',
  wrap(async (req, res) => {
    const id = requiredId(req.params.id, '用户ID');
    const target = await queryOne('SELECT user_id, permission, status FROM `user` WHERE user_id = ?', [id]);
    if (!target) throw NOT_FOUND('用户不存在');

    if (id === req.user.user_id) throw FORBIDDEN('不能删除当前登录账号');
    if (target.permission === '管理员' && Number(target.status) === 1) {
      if ((await countEnabledAdmins()) <= 1) throw BAD('不能删除最后一个启用的管理员');
    }

    await query('DELETE FROM `user` WHERE user_id = ?', [id]);
    ok(res, null, '用户删除成功');
  })
);

module.exports = router;
