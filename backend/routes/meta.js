'use strict';

const express = require('express');
const { query } = require('../db');
const { ok, wrap } = require('../lib/http');
const { authenticate } = require('../middleware/auth');

const router = express.Router();
router.use(authenticate);

/**
 * 《数据库表结构设计说明书》的机器可读版本。
 * 前端“数据模型”页面直接渲染此数据，保证界面与文档逐字段一致。
 * docField = true 表示文档 §4 中明确列出的字段；false 表示 §5 功能点所需的扩展字段。
 */
const SCHEMA = {
  title: '数据库表结构设计说明书',
  version: '按文档 §4 严格实现',
  tables: [
    {
      key: 'college',
      name: 'college',
      title: '二级学院表',
      doc: '§4.4',
      summary: '维护二级学院基础信息，作为责任学院的引用来源。',
      fields: [
        { name: 'college_id', type: 'INT', constraint: '主键', description: '二级学院ID', doc: true },
        { name: 'college_name', type: 'VARCHAR(50)', constraint: '非空', description: '二级学院名称', doc: true }
      ]
    },
    {
      key: 'user',
      name: 'user',
      title: '用户表',
      doc: '§4.1',
      summary: '存储系统用户及其权限信息。',
      fields: [
        { name: 'user_id', type: 'INT', constraint: '主键', description: '用户ID', doc: true },
        { name: 'user_name', type: 'VARCHAR(50)', constraint: '非空', description: '名字', doc: true },
        { name: 'permission', type: 'VARCHAR(20)', constraint: '非空', description: '权限（管理员／二级学院）', doc: true },
        { name: 'password', type: 'VARCHAR(100)', constraint: '非空（扩展）', description: '登录口令（bcrypt 哈希）', doc: false },
        { name: 'status', type: 'TINYINT', constraint: '非空，默认 1（扩展）', description: '1 启用 / 0 停用', doc: false },
        { name: 'college_id', type: 'INT', constraint: '外键→college.college_id（扩展）', description: '二级学院账号所属学院', doc: false }
      ]
    },
    {
      key: 'task_name',
      name: 'task_name',
      title: '任务名称管理表',
      doc: '§4.2',
      summary: '维护任务名称与项目名称，作为任务运营的引用基准。',
      fields: [
        { name: 'task_id', type: 'INT', constraint: '主键', description: '任务ID', doc: true },
        { name: 'task_name', type: 'VARCHAR(100)', constraint: '非空', description: '任务名称', doc: true }
      ]
    },
    {
      key: 'task_operation',
      name: 'task_operation',
      title: '任务运营表',
      doc: '§4.3',
      summary: '记录任务运营计划，并通过 task_id 关联任务名称管理表。',
      fields: [
        { name: 'operation_id', type: 'INT', constraint: '主键', description: '任务运营计划ID', doc: true },
        { name: 'operation_name', type: 'VARCHAR(100)', constraint: '非空', description: '任务运营计划名称', doc: true },
        { name: 'task_id', type: 'INT', constraint: '外键→task_name.task_id', description: '任务ID', doc: true }
      ]
    },
    {
      key: 'enterprise',
      name: 'enterprise',
      title: '企业表',
      doc: '§4.6',
      summary: '记录企业信息，责任学院字段引用二级学院表。',
      fields: [
        { name: 'enterprise_id', type: 'INT', constraint: '主键', description: '企业ID', doc: true },
        { name: 'name', type: 'VARCHAR(100)', constraint: '非空', description: '企业名称', doc: true },
        { name: 'credit_code', type: 'VARCHAR(20)', constraint: '—', description: '统一社会信用代码', doc: true },
        { name: 'business_license', type: 'VARCHAR(100)', constraint: '—', description: '营业执照', doc: true },
        { name: 'credit_report', type: 'VARCHAR(100)', constraint: '—', description: '信用报告', doc: true },
        { name: 'contact_person', type: 'VARCHAR(50)', constraint: '—', description: '企业联系人', doc: true },
        { name: 'contact_phone', type: 'VARCHAR(20)', constraint: '—', description: '企业电话', doc: true },
        { name: 'province', type: 'VARCHAR(20)', constraint: '—', description: '地址—省', doc: true },
        { name: 'city', type: 'VARCHAR(20)', constraint: '—', description: '地址—市', doc: true },
        { name: 'detail_address', type: 'VARCHAR(200)', constraint: '—', description: '地址—详细地址', doc: true },
        { name: 'responsible_college', type: 'INT', constraint: '外键→college.college_id', description: '责任学院', doc: true }
      ]
    },
    {
      key: 'data',
      name: 'data',
      title: '数据表',
      doc: '§4.5',
      summary: '业务运营数据主表，记录各项任务的计划与完成指标。',
      fields: [
        { name: 'data_id', type: 'INT', constraint: '主键', description: '数据ID', doc: true },
        { name: 'operation_id', type: 'INT', constraint: '外键→task_operation.operation_id', description: '任务运营计划ID', doc: true },
        { name: 'project_name', type: 'VARCHAR(100)', constraint: '—', description: '项目名称', doc: true },
        { name: 'enterprise_id', type: 'INT', constraint: '外键→enterprise.enterprise_id', description: '企业ID', doc: true },
        { name: 'responsible_college', type: 'VARCHAR(50)', constraint: '—', description: '责任学院（对应二级学院表）', doc: true },
        { name: 'responsible_person', type: 'VARCHAR(50)', constraint: '—', description: '责任人', doc: true },
        { name: 'plan_people', type: 'INT', constraint: '—', description: '计划人数', doc: true },
        { name: 'plan_hours', type: 'DECIMAL(6,1)', constraint: '—', description: '计划学时', doc: true },
        { name: 'expected_income', type: 'DECIMAL(12,2)', constraint: '—', description: '预期收入（元）', doc: true },
        { name: 'completed_people', type: 'INT', constraint: '—', description: '已完成计划人数', doc: true },
        { name: 'completed_hours', type: 'DECIMAL(6,1)', constraint: '—', description: '已完成计划学时', doc: true },
        { name: 'actual_income', type: 'DECIMAL(12,2)', constraint: '—', description: '实际收入（元）', doc: true },
        { name: 'start_time', type: 'DATETIME', constraint: '—', description: '起始时间', doc: true },
        { name: 'end_time', type: 'DATETIME', constraint: '—', description: '结束时间', doc: true },
        { name: 'oa_report_no', type: 'VARCHAR(50)', constraint: '—', description: 'OA报告号', doc: true },
        { name: 'attachment', type: 'VARCHAR(255)', constraint: '—', description: '附件（只上传压缩包）', doc: true },
        { name: 'remark', type: 'VARCHAR(255)', constraint: '—', description: '备注', doc: true }
      ]
    }
  ],
  relations: [
    { from: 'task_operation.task_id', type: 'N : 1', to: 'task_name.task_id', description: '任务运营计划归属于某个任务', kind: 'foreign' },
    { from: 'enterprise.responsible_college', type: 'N : 1', to: 'college.college_id', description: '企业的责任学院引用二级学院', kind: 'foreign' },
    { from: 'data.task_name', type: '逻辑引用', to: 'task_name.task_name', description: '运营数据关联任务名称', kind: 'logical' },
    { from: 'data.operation_plan', type: '逻辑引用', to: 'task_operation.operation_name', description: '运营数据关联运营计划', kind: 'logical' },
    { from: 'data.responsible_college', type: '逻辑引用', to: 'college.college_id', description: '运营数据的责任学院', kind: 'logical' },
    { from: 'data.responsible_person', type: '逻辑引用', to: 'user.user_id', description: '运营数据的责任人', kind: 'logical' }
  ],
  physicalRelations: [
    { from: 'task_operation', fromField: 'task_id', to: 'task_name', toField: 'task_id', onDelete: 'RESTRICT' },
    { from: 'enterprise', fromField: 'responsible_college', to: 'college', toField: 'college_id', onDelete: 'RESTRICT' },
    { from: 'user', fromField: 'college_id', to: 'college', toField: 'college_id', onDelete: 'SET NULL（扩展字段）' },
    { from: 'data', fromField: 'operation_id', to: 'task_operation', toField: 'operation_id', onDelete: 'RESTRICT' },
    { from: 'data', fromField: 'enterprise_id', to: 'enterprise', toField: 'enterprise_id', onDelete: 'SET NULL' }
  ],
  permissions: [
    { value: '管理员', description: '系统级管理角色：用户、任务、运营、学院、企业、业务数据全量管理' },
    { value: '二级学院', description: '责任学院角色：本学院数据填报与企业维护，数据范围自动隔离' }
  ],
  extensions: [
    'user.password / user.status / user.college_id：文档 §4.1 未定义，为实现 §5.2「创建、编辑、停用用户账号」「账号维护与重置」与 §5.3「本学院责任范围」所必需的扩展字段。',
    'data.attachment：文档 §4.5 表格中该行字段名与类型留空，本系统实现为 VARCHAR(255)，存放 backend/uploads 下的 ZIP 文件名。',
    '所有主键均为 INT AUTO_INCREMENT，满足增删改查管理需要，数据类型与约束保持与文档一致。'
  ]
};

/** GET /api/meta/schema —— 文档表结构（用于“数据模型”页面） */
router.get('/schema', (req, res) => ok(res, SCHEMA));

/** GET /api/meta/options —— 各表单下拉选项 */
router.get(
  '/options',
  wrap(async (req, res) => {
    const isAdmin = req.user.isAdmin;
    const collegeId = req.user.college_id;
    const colleges = isAdmin
      ? await query('SELECT college_id, college_name FROM college ORDER BY college_name')
      : await query('SELECT college_id, college_name FROM college WHERE college_id = ?', [collegeId || 0]);

    const tasks = await query('SELECT task_id, task_name FROM task_name ORDER BY task_id');
    const operations = await query(
      `SELECT o.operation_id, o.operation_name, o.task_id, t.task_name
         FROM task_operation o JOIN task_name t ON t.task_id = o.task_id
        ORDER BY o.task_id, o.operation_id`
    );
    const users = isAdmin
      ? await query('SELECT user_id, user_name, permission, college_id FROM `user` ORDER BY user_id')
      : await query('SELECT user_id, user_name, permission, college_id FROM `user` WHERE college_id = ? ORDER BY user_id', [collegeId || 0]);

    ok(res, {
      colleges,
      tasks,
      operations,
      users,
      permissions: ['管理员', '二级学院'],
      statuses: [
        { value: 1, label: '启用' },
        { value: 0, label: '停用' }
      ]
    });
  })
);

module.exports = router;
