'use strict';

const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const config = require('../config');
const { query, queryOne } = require('../db');
const { ok, wrap } = require('../lib/http');
const { requiredText, BAD, HttpError } = require('../lib/validate');
const { authenticate, publicUser } = require('../middleware/auth');

const router = express.Router();

/** POST /api/auth/login —— 用户名 + 密码登录，返回 JWT */
router.post(
  '/login',
  wrap(async (req, res) => {
    const user_name = requiredText(req.body?.user_name, '用户名', 50);
    const password = requiredText(req.body?.password, '密码', 100);

    const user = await queryOne(
      `SELECT u.*, c.college_name
         FROM \`user\` u
         LEFT JOIN college c ON c.college_id = u.college_id
        WHERE u.user_name = ?`,
      [user_name]
    );
    if (!user) throw BAD('用户名或密码错误');
    if (Number(user.status) !== 1) throw new HttpError(403, '账号已停用，请联系管理员');

    const matched = await bcrypt.compare(password, user.password || '');
    if (!matched) throw BAD('用户名或密码错误');

    const token = jwt.sign({ uid: user.user_id }, config.jwt.secret, { expiresIn: config.jwt.expiresIn });
    ok(res, { token, user: publicUser(user) }, '登录成功');
  })
);

/** GET /api/auth/me —— 当前登录用户 */
router.get(
  '/me',
  authenticate,
  wrap(async (req, res) => {
    ok(res, { user: publicUser(req.user) });
  })
);

/** PUT /api/auth/password —— 修改本人密码 */
router.put(
  '/password',
  authenticate,
  wrap(async (req, res) => {
    const old_password = requiredText(req.body?.old_password, '原密码', 100);
    const new_password = requiredText(req.body?.new_password, '新密码', 100);
    if (new_password.length < 6) throw BAD('新密码至少 6 位');

    const row = await queryOne('SELECT password FROM `user` WHERE user_id = ?', [req.user.user_id]);
    const matched = await bcrypt.compare(old_password, row?.password || '');
    if (!matched) throw BAD('原密码不正确');

    const hash = await bcrypt.hash(new_password, 10);
    await query('UPDATE `user` SET password = ? WHERE user_id = ?', [hash, req.user.user_id]);
    ok(res, null, '密码修改成功');
  })
);

module.exports = router;
