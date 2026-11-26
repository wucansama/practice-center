/**
 * 系统使用引导内容（登录页、首次登录弹窗、使用引导页共用）。
 * 文案原则：这是内部业务系统，说明“怎么用”，不写宣传语。
 */

export const ROLE_GUIDES = {
  '管理员': {
    role: '管理员',
    headline: '管理员负责维护基础数据、审核业务数据与账号权限',
    steps: [
      {
        key: 'base',
        icon: 'CollectionTag',
        title: '建立基础数据',
        summary: '先维护任务名称、任务运营计划与二级学院，它们是业务数据的引用来源。',
        details: [
          '任务管理：新增/修改/删除任务名称（如岗位实习、企业实践）',
          '运营管理：为任务添加运营计划，并关联所属任务',
          '学院管理：维护二级学院清单，学院名称改动会同步到业务数据的责任学院'
        ],
        actions: [
          { label: '任务管理', to: '/tasks' },
          { label: '运营管理', to: '/operations' },
          { label: '学院管理', to: '/colleges' }
        ]
      },
      {
        key: 'enterprise',
        icon: 'OfficeBuilding',
        title: '维护企业档案',
        summary: '录入合作企业信息，并为每家企业指定责任学院。',
        details: ['企业名称、统一社会信用代码、营业执照、信用报告', '联系人、联系电话、省/市/详细地址', '责任学院（外键关联二级学院）'],
        actions: [{ label: '企业信息', to: '/enterprises' }]
      },
      {
        key: 'data',
        icon: 'Tickets',
        title: '审核与录入业务数据',
        summary: '在业务数据中维护计划与完成指标，可查看全部学院数据。',
        details: [
          '计划人数 / 计划学时 / 预期收入',
          '已完成人数 / 已完成学时 / 实际收入',
          '起止时间、OA 报告号、备注；附件仅支持 ZIP 压缩包'
        ],
        actions: [{ label: '业务数据', to: '/data' }]
      },
      {
        key: 'account',
        icon: 'UserFilled',
        title: '管理账号',
        summary: '创建管理员或二级学院账号，可停用、重置密码、调整权限。',
        details: ['二级学院账号必须绑定所属学院，登录后数据范围自动锁定本学院', '不能停用/删除自己，也不会移除最后一个启用的管理员'],
        actions: [{ label: '用户管理', to: '/users' }]
      },
      {
        key: 'stats',
        icon: 'DataBoard',
        title: '查看统计与趋势',
        summary: '数据总览按学院、任务、月份汇总人数、学时与收入指标。',
        details: ['学院维度：计划人数 / 完成人数对比', '任务分布：按实际收入占比', '近 12 个月预期与实际收入趋势'],
        actions: [{ label: '数据总览', to: '/dashboard' }]
      },
      {
        key: 'transfer',
        icon: 'Download',
        title: '导入导出与备份',
        summary: '需要汇总、备份或批量维护数据时，使用「数据导入导出」。',
        details: [
          'Excel 导出：业务数据 + 企业信息 + 用户信息 + 基础表 + 汇总，共 8 个工作表',
          'Excel 导入：填写模板后批量导入企业信息与业务数据，逐行返回失败原因',
          'SQL 导出：整库备份（建表语句 + 全部数据）；SQL 恢复前会自动备份当前库'
        ],
        actions: [{ label: '数据导入导出', to: '/transfer' }]
      }
    ]
  },
  '二级学院': {
    role: '二级学院',
    headline: '学院账号只能查看和填报本学院责任范围内的数据',
    steps: [
      {
        key: 'scope',
        icon: 'Compass',
        title: '确认责任范围',
        summary: '在「责任任务与运营计划」查看本学院涉及的任务与运营计划。',
        details: ['这里只展示本学院业务数据关联到的任务和运营计划', '列表按任务分组，可看到每条计划的数据量与完成率'],
        actions: [{ label: '责任任务与运营计划', to: '/my-scope' }]
      },
      {
        key: 'data',
        icon: 'Tickets',
        title: '填报业务数据',
        summary: '在「业务数据」新增本学院的任务执行数据，责任学院自动为本学院。',
        details: [
          '选择运营计划、填写项目名称、合作企业、责任人',
          '填写计划与完成人数、学时、预期与实际收入',
          '附件仅支持 ZIP 压缩包，单个文件不超过 50MB'
        ],
        actions: [{ label: '业务数据', to: '/data' }]
      },
      {
        key: 'enterprise',
        icon: 'OfficeBuilding',
        title: '维护本学院企业',
        summary: '新增企业自动归属本学院，只能查看和修改本学院企业。',
        details: ['企业名称、信用代码、营业执照、信用报告', '联系人、联系电话、省/市/详细地址'],
        actions: [{ label: '企业信息', to: '/enterprises' }]
      },
      {
        key: 'stats',
        icon: 'DataBoard',
        title: '查看学院汇总',
        summary: '数据总览自动按本学院过滤，可查看人数、学时与收入完成情况。',
        details: ['统计口径只包含本学院责任数据', '图表与最近数据均按本学院范围展示'],
        actions: [{ label: '数据总览', to: '/dashboard' }]
      }
    ]
  }
};

export const FIELD_NOTES = [
  {
    table: 'data · 数据表',
    title: '业务数据字段说明',
    fields: [
      { name: 'operation_id', label: '任务运营计划', note: '必填，关联「运营管理」中的计划' },
      { name: 'project_name', label: '项目名称', note: '本次运营的具体项目名称' },
      { name: 'enterprise_id', label: '合作企业', note: '关联「企业信息」，可不填' },
      { name: 'responsible_college', label: '责任学院', note: '管理员必填；学院账号自动为本学院' },
      { name: 'responsible_person', label: '责任人', note: '从系统用户中选择，保存为姓名' },
      { name: 'plan_people / plan_hours', label: '计划人数 / 学时', note: '本期计划完成的规模' },
      { name: 'expected_income', label: '预期收入', note: '单位：元，最多两位小数' },
      { name: 'completed_people / completed_hours', label: '完成人数 / 学时', note: '实际完成规模，用于计算完成率' },
      { name: 'actual_income', label: '实际收入', note: '单位：元，用于收入达成率与统计' },
      { name: 'start_time / end_time', label: '起止时间', note: '运营周期，结束时间不能早于开始时间' },
      { name: 'oa_report_no', label: 'OA 报告号', note: '内部 OA 审批单号，便于追溯' },
      { name: 'attachment', label: '附件', note: '仅支持 ZIP 压缩包，最大 50MB' }
    ]
  },
  {
    table: 'enterprise · 企业表',
    title: '企业档案字段说明',
    fields: [
      { name: 'name', label: '企业名称', note: '必填，最长 100 字' },
      { name: 'credit_code', label: '统一社会信用代码', note: '用于企业唯一识别与检索' },
      { name: 'business_license / credit_report', label: '营业执照 / 信用报告', note: '文本记录资质文件名或说明' },
      { name: 'contact_person / contact_phone', label: '联系人 / 电话', note: '企业对接人信息' },
      { name: 'province / city / detail_address', label: '省 / 市 / 详细地址', note: '企业地址分三级记录' },
      { name: 'responsible_college', label: '责任学院', note: '管理员指定；学院账号自动归属本学院' }
    ]
  }
];

export const FAQS = [
  {
    q: '为什么有些菜单我看不到？',
    a: '系统按角色控制菜单与接口：管理员可使用全部功能；二级学院只能使用数据总览、业务数据、企业信息、责任任务与运营计划。直接输入地址访问无权限页面会被拦截回数据总览。'
  },
  {
    q: '为什么我看不到其他学院的数据？',
    a: '二级学院账号的数据范围锁定为本学院：业务数据按责任学院过滤，企业按责任学院过滤，统计也只统计本学院。这是权限设计，不是数据缺失。'
  },
  {
    q: '删除任务/运营计划/学院时提示被引用怎么办？',
    a: '被下级数据引用时无法删除。例如任务下还有运营计划、运营计划下还有业务数据、学院下还有账号或企业。请先处理下级数据，或联系管理员确认。'
  },
  {
    q: '修改学院名称会影响已有业务数据吗？',
    a: '会。业务数据的责任学院按学院名称逻辑关联，管理员在「学院管理」重命名时，后端会在同一事务中同步更新业务数据中的学院名称。'
  },
  {
    q: '附件支持什么格式？',
    a: '只支持 ZIP 压缩包，单个文件不超过 50MB。上传时会校验扩展名、MIME 类型与 ZIP 文件头，非压缩包会被拒绝。'
  },
  {
    q: '忘记密码了怎么办？',
    a: '联系管理员在「用户管理」中重置密码（默认重置为 123456）；登录后请立即到「个人中心」修改为自己常用的密码。'
  },
  {
    q: '登录提示「数据库连接失败」怎么办？',
    a: '说明后端连接不上 MySQL。请在服务器上运行项目根目录的 start.ps1（Windows）或 start.sh（Linux）启动数据库与后端，然后重试。'
  },
  {
    q: '数据导出/导入在哪里？',
    a: '管理员登录后进入「数据导入导出」页面：Excel 导出可一次导出业务数据、企业信息、用户信息、二级学院、任务名称、任务运营、汇总统计与导出说明共 8 个工作表（人数/学时/收入均为计划与完成、预期与实际两列，并带出企业、责任人等关联数据）；SQL 导出为整库备份（含六张表建表语句与数据）。导入支持 Excel（企业信息 + 业务数据）与 SQL 整库恢复，SQL 恢复前会自动备份当前库。'
  }
];
