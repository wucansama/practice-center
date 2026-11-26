'use strict';

/**
 * 用《数据库表结构设计说明书》六张表初始化并灌入演示数据。
 *   node seed.js        —— 清空六张表后重新写入演示数据（不重建表结构）
 *   node scripts/init.js —— 建库建表 + 灌入演示数据（首次部署用）
 */

const bcrypt = require('bcryptjs');
const path = require('path');
const fs = require('fs');
const config = require('./config');
const { query, withTransaction, pool } = require('./db');

const COLLEGES = ['****学院', '***2学院', '*学院', '*****学院', '***3学院', '**中心'];

const TASKS = ['岗位实习', '企业实践', '社会培训', '技术服务', '产教融合项目'];

const OPERATIONS = [
  { task_name: '岗位实习', operation_name: '2025 年春季岗位实习' },
  { task_name: '岗位实习', operation_name: '2025 年秋季岗位实习' },
  { task_name: '企业实践', operation_name: '教师企业实践（暑期）' },
  { task_name: '企业实践', operation_name: '教师企业实践（寒假）' },
  { task_name: '社会培训', operation_name: '电商直播技能培训' },
  { task_name: '社会培训', operation_name: '数控加工技能培训' },
  { task_name: '社会培训', operation_name: '2025 年社会培训（上半年）' },
  { task_name: '社会培训', operation_name: '2025 年社会培训（下半年）' },
  { task_name: '技术服务', operation_name: '中小微企业数字化诊断' },
  { task_name: '技术服务', operation_name: '智能制造产线改造咨询' },
  { task_name: '技术服务', operation_name: '社区数字化技能培训服务' },
  { task_name: '产教融合项目', operation_name: '校企共建实训基地' },
  { task_name: '产教融合项目', operation_name: '订单班人才培养' }
];

const ENTERPRISES = [
  { name: '杭州******有限公司', credit_code: '91**************2K', contact_person: '陈**', contact_phone: '0571-88****34', province: '浙江省', city: '杭州市', detail_address: '西湖*******************', college: '****学院' },
  { name: '浙江****股份有限公司', credit_code: '91**************1B', contact_person: '周*', contact_phone: '0571-86****88', province: '浙江省', city: '杭州市', detail_address: '滨江******************', college: '***2学院' },
  { name: '宁波****有限公司', credit_code: '91**************0Q', contact_person: '林**', contact_phone: '0574-87****66', province: '浙江省', city: '宁波市', detail_address: '海曙*******************', college: '*学院' },
  { name: '上海******有限公司', credit_code: '91**************7T', contact_person: '吴**', contact_phone: '021-58****00', province: '上海市', city: '上海市', detail_address: '浦东********************', college: '*****学院' },
  { name: '苏州******有限公司', credit_code: '91**************2N', contact_person: '顾**', contact_phone: '0512-66****55', province: '江苏省', city: '苏州市', detail_address: '*****************中心', college: '***3学院' },
  { name: '**********学校', credit_code: '52**************67', contact_person: '谢*', contact_phone: '0577-88****11', province: '浙江省', city: '温州市', detail_address: '鹿城**************', college: '**中心' },
  { name: '合肥******有限公司', credit_code: '91**************8P', contact_person: '许**', contact_phone: '0551-65****88', province: '安徽省', city: '合肥市', detail_address: '蜀山*******************', college: '****学院' },
  { name: '武汉******有限公司', credit_code: '91**************6W', contact_person: '李**', contact_phone: '027-87****34', province: '湖北省', city: '武汉市', detail_address: '东湖*******************', college: '***2学院' },
  { name: '南京********有限公司', credit_code: '91**************3F', contact_person: '钱*', contact_phone: '025-83****88', province: '江苏省', city: '南京市', detail_address: '建邺********************', college: '*学院' },
  { name: '无锡******有限公司', credit_code: '91**************9H', contact_person: '沈**', contact_phone: '0510-82****00', province: '江苏省', city: '无锡市', detail_address: '滨湖******************', college: '**中心' }
];

// [学院, 运营计划, 企业索引, 项目名称, 计划人数, 计划学时, 预期收入, 完成人数, 完成学时, 实际收入, 起始, 结束, OA号, 备注]
const DATA_ROWS = [
  ['****学院', '2025 年春季岗位实习', 0, '短视频运营岗位实习', 60, 320.0, 96000, 58, 316.0, 92800, '2025-03-01 08:30:00', '2025-06-20 17:30:00', 'OA-2025-0312', '与杭州****共建短视频运营实习基地'],
  ['****学院', '校企共建实训基地', 6, '融媒体内容生产实训基地', 120, 480.0, 210000, 116, 472.0, 203400, '2025-04-10 09:00:00', '2025-11-30 17:00:00', 'OA-2025-0455', '基地已通过中期验收'],
  ['****学院', '2025 年秋季岗位实习', 6, '新媒体编辑岗位实习', 45, 260.0, 72000, 42, 246.0, 67200, '2025-09-05 08:30:00', '2025-12-25 17:30:00', 'OA-2025-0917', ''],
  ['***2学院', '2025 年春季岗位实习', 1, '嵌入式开发岗位实习', 80, 400.0, 128000, 78, 396.0, 124800, '2025-02-24 08:30:00', '2025-06-27 17:30:00', 'OA-2025-0288', '****提供 30 个实习岗位'],
  ['***2学院', '中小微企业数字化诊断', 7, '企业信息化系统诊断服务', 24, 160.0, 48000, 24, 160.0, 48000, '2025-05-06 09:00:00', '2025-07-18 17:00:00', 'OA-2025-0533', '已完成 12 家企业诊断报告'],
  ['***2学院', '订单班人才培养', 7, '软件测试订单班', 40, 600.0, 150000, 38, 588.0, 145000, '2025-03-15 09:00:00', '2026-01-15 17:00:00', 'OA-2025-0621', '订单班学员已进入项目组'],
  ['*学院', '电商直播技能培训', 2, '跨境电商直播技能培训', 90, 240.0, 84000, 87, 232.0, 80600, '2025-04-01 09:00:00', '2025-08-15 17:00:00', 'OA-2025-0402', '培训覆盖 3 个街道社区'],
  ['*学院', '2025 年秋季岗位实习', 8, '企业运营管理岗位实习', 55, 300.0, 88000, 52, 288.0, 83200, '2025-09-08 08:30:00', '2025-12-26 17:30:00', 'OA-2025-0931', ''],
  ['*学院', '校企共建实训基地', 8, '******中心', 100, 420.0, 176000, 96, 408.0, 168000, '2025-05-20 09:00:00', '2025-12-20 17:00:00', 'OA-2025-0588', ''],
  ['*****学院', '教师企业实践（暑期）', 3, '学前教育教师企业实践', 30, 360.0, 54000, 30, 360.0, 54000, '2025-07-01 08:30:00', '2025-08-25 17:30:00', 'OA-2025-0705', '26 名教师完成实践考核'],
  ['*****学院', '2025 年社会培训（上半年）', 3, '幼儿园教师资格证考前培训', 150, 180.0, 105000, 142, 176.0, 99400, '2025-03-20 09:00:00', '2025-06-10 17:00:00', 'OA-2025-0344', '通过率 91.5%'],
  ['*****学院', '教师企业实践（寒假）', 3, '教育机构运营管理实践', 18, 200.0, 36000, 18, 200.0, 36000, '2026-01-12 08:30:00', '2026-02-20 17:30:00', 'OA-2026-0108', ''],
  ['***3学院', '智能制造产线改造咨询', 4, '智能装配线技术改造咨询', 22, 176.0, 66000, 22, 176.0, 66000, '2025-06-02 09:00:00', '2025-09-12 17:00:00', 'OA-2025-0662', '形成技改方案 3 份'],
  ['***3学院', '2025 年春季岗位实习', 4, '工业机器人运维岗位实习', 70, 360.0, 112000, 69, 354.0, 110600, '2025-02-24 08:30:00', '2025-06-27 17:30:00', 'OA-2025-0296', ''],
  ['***3学院', '订单班人才培养', 4, '智能制造装备订单班', 36, 540.0, 135000, 34, 512.0, 127500, '2025-03-10 09:00:00', '2026-01-10 17:00:00', 'OA-2025-0612', ''],
  ['**中心', '数控加工技能培训', 5, '数控车床操作技能提升培训', 120, 160.0, 96000, 118, 158.0, 94400, '2025-04-14 09:00:00', '2025-07-04 17:00:00', 'OA-2025-0433', '面向社会学员开展'],
  ['**中心', '电商直播技能培训', 9, '直播电商创业孵化培训', 80, 200.0, 64000, 76, 192.0, 60800, '2025-05-12 09:00:00', '2025-09-26 17:00:00', 'OA-2025-0551', '孵化创业团队 9 个'],
  ['**中心', '2025 年秋季岗位实习', 5, '职业技能见习岗位实习', 40, 220.0, 56000, 38, 210.0, 53200, '2025-09-15 08:30:00', '2025-12-19 17:30:00', 'OA-2025-0944', ''],
  ['***2学院', '教师企业实践（暑期）', 1, '集成电路测试教师实践', 16, 240.0, 32000, 16, 240.0, 32000, '2025-07-07 08:30:00', '2025-08-29 17:30:00', 'OA-2025-0713', ''],
  ['*学院', '2025 年社会培训（上半年）', 2, '外贸单证员技能培训', 100, 120.0, 60000, 95, 116.0, 57000, '2025-06-09 09:00:00', '2025-08-01 17:00:00', 'OA-2025-0625', ''],
  ['****学院', '教师企业实践（暑期）', 0, '影视后期制作教师实践', 12, 200.0, 24000, 12, 200.0, 24000, '2025-07-14 08:30:00', '2025-08-22 17:30:00', 'OA-2025-0721', ''],
  ['***3学院', '校企共建实训基地', 4, '智能制造产教融合实训基地', 140, 520.0, 260000, 132, 496.0, 248000, '2025-05-06 09:00:00', '2026-03-31 17:00:00', 'OA-2025-0507', '建设中，预计 2026 年 3 月竣工'],
  ['*****学院', '2025 年秋季岗位实习', 3, '幼儿园托育岗位实习', 50, 280.0, 70000, 47, 264.0, 65800, '2025-09-01 08:30:00', '2025-12-31 17:30:00', 'OA-2025-0902', ''],
  ['**中心', '社区数字化技能培训服务', 9, '社区数字化技能普及服务', 60, 90.0, 30000, 60, 90.0, 30000, '2025-10-13 09:00:00', '2025-12-05 17:00:00', 'OA-2025-1021', '覆盖社区居民 600 余人次']
];

/** 生成一个空 ZIP 压缩包，作为“附件（只上传压缩包）”的演示文件 */
function ensureSampleZip(fileName) {
  const target = path.join(config.upload.dir, fileName);
  fs.mkdirSync(config.upload.dir, { recursive: true });
  if (fs.existsSync(target)) return fileName;
  const emptyZip = Buffer.from([0x50, 0x4b, 0x05, 0x06, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00]);
  // 追加一个说明文本条目，方便打开查看
  const name = '附件说明.txt';
  const data = Buffer.from('实践中心业务数据附件（演示用 ZIP 压缩包）。\r\n', 'utf8');
  const nameBuf = Buffer.from(name, 'utf8');
  const crc = crc32(data);
  const local = Buffer.alloc(30 + nameBuf.length);
  local.writeUInt32LE(0x04034b50, 0);
  local.writeUInt16LE(20, 4);
  local.writeUInt16LE(0, 6);
  local.writeUInt16LE(0, 8);
  local.writeUInt16LE(0, 10);
  local.writeUInt16LE(0, 12);
  local.writeUInt32LE(crc, 14);
  local.writeUInt32LE(data.length, 18);
  local.writeUInt32LE(data.length, 22);
  local.writeUInt16LE(nameBuf.length, 26);
  local.writeUInt16LE(0, 28);
  nameBuf.copy(local, 30);
  const central = Buffer.alloc(46 + nameBuf.length);
  central.writeUInt32LE(0x02014b50, 0);
  central.writeUInt16LE(20, 4);
  central.writeUInt16LE(20, 6);
  central.writeUInt16LE(0, 8);
  central.writeUInt16LE(0, 10);
  central.writeUInt16LE(0, 12);
  central.writeUInt16LE(0, 14);
  central.writeUInt32LE(crc, 16);
  central.writeUInt32LE(data.length, 20);
  central.writeUInt32LE(data.length, 24);
  central.writeUInt16LE(nameBuf.length, 28);
  central.writeUInt16LE(0, 30);
  central.writeUInt16LE(0, 32);
  central.writeUInt16LE(0, 34);
  central.writeUInt16LE(0, 36);
  central.writeUInt32LE(0, 38);
  central.writeUInt32LE(0, 42);
  nameBuf.copy(central, 46);
  const localOffset = 0;
  const centralOffset = local.length + data.length;
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(0, 4);
  end.writeUInt16LE(0, 6);
  end.writeUInt16LE(1, 8);
  end.writeUInt16LE(1, 10);
  end.writeUInt32LE(central.length, 12);
  end.writeUInt32LE(centralOffset, 16);
  end.writeUInt16LE(0, 20);
  void emptyZip;
  void localOffset;
  fs.writeFileSync(target, Buffer.concat([local, data, central, end]));
  return fileName;
}

function crc32(buf) {
  let table = crc32.table;
  if (!table) {
    table = crc32.table = new Int32Array(256);
    for (let i = 0; i < 256; i++) {
      let c = i;
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      table[i] = c;
    }
  }
  let crc = -1;
  for (let i = 0; i < buf.length; i++) crc = (crc >>> 8) ^ table[(crc ^ buf[i]) & 0xff];
  return (crc ^ -1) >>> 0;
}

/** 把演示数据的日期平移到「最近 12 个月」，保证总览图表始终有数据 */
function dynamicRange(index, rawStart, rawEnd) {
  const pad = (value) => String(value).padStart(2, '0');
  const format = (date) =>
    `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}:00`;
  const start0 = new Date(String(rawStart).replace(' ', 'T'));
  const end0 = new Date(String(rawEnd).replace(' ', 'T'));
  const durationDays = Math.max(1, Math.round((end0.getTime() - start0.getTime()) / 86400000));
  const now = new Date();
  const monthsAgo = index % 12;
  const start = new Date(now.getFullYear(), now.getMonth() - monthsAgo, 5, 8, 30, 0);
  const end = new Date(start.getTime() + durationDays * 86400000);
  return [format(start), format(end)];
}

async function run() {
  const sampleZip = ensureSampleZip('sample-attachment.zip');

  await withTransaction(async (conn) => {
    await conn.query('SET FOREIGN_KEY_CHECKS = 0');
    for (const table of ['data', 'enterprise', 'task_operation', 'task_name', 'college', 'user']) {
      await conn.query(`DELETE FROM \`${table}\``);
    }
    await conn.query('SET FOREIGN_KEY_CHECKS = 1');

    // 1. 二级学院
    const collegeIds = new Map();
    for (const name of COLLEGES) {
      const [r] = await conn.query('INSERT INTO college (college_name) VALUES (?)', [name]);
      collegeIds.set(name, r.insertId);
    }

    // 2. 用户（管理员 + 每学院一个二级学院账号）
    const adminHash = await bcrypt.hash(config.seed.adminPassword, 10);
    const collegeHash = await bcrypt.hash(config.seed.collegePassword, 10);
    await conn.query('INSERT INTO `user` (user_name, permission, password, status, college_id) VALUES (?,?,?,?,NULL)', [
      'admin',
      '管理员',
      adminHash,
      1
    ]);
    for (const name of COLLEGES) {
      await conn.query('INSERT INTO `user` (user_name, permission, password, status, college_id) VALUES (?,?,?,?,?)', [
        name,
        '二级学院',
        collegeHash,
        1,
        collegeIds.get(name)
      ]);
    }

    // 3. 任务名称
    const taskIds = new Map();
    for (const name of TASKS) {
      const [r] = await conn.query('INSERT INTO task_name (task_name) VALUES (?)', [name]);
      taskIds.set(name, r.insertId);
    }

    // 4. 任务运营
    const operationIds = new Map();
    for (const item of OPERATIONS) {
      const [r] = await conn.query('INSERT INTO task_operation (operation_name, task_id) VALUES (?,?)', [
        item.operation_name,
        taskIds.get(item.task_name)
      ]);
      operationIds.set(item.operation_name, r.insertId);
    }

    // 5. 企业
    const enterpriseIds = [];
    for (const e of ENTERPRISES) {
      const [r] = await conn.query(
        `INSERT INTO enterprise (name, credit_code, business_license, credit_report, contact_person, contact_phone, province, city, detail_address, responsible_college)
         VALUES (?,?,?,?,?,?,?,?,?,?)`,
        [
          e.name,
          e.credit_code,
          `${e.name}-营业执照.pdf`,
          `${e.name}-信用报告.pdf`,
          e.contact_person,
          e.contact_phone,
          e.province,
          e.city,
          e.detail_address,
          collegeIds.get(e.college)
        ]
      );
      enterpriseIds.push(r.insertId);
    }

    // 6. 运营数据
    for (const [index, row] of DATA_ROWS.entries()) {
      const [college, operation, enterpriseIndex, projectName, planPeople, planHours, expectedIncome, completedPeople, completedHours, actualIncome, , , oaNo, remark] = row;
      const [startTime, endTime] = dynamicRange(index, row[10], row[11]);
      if (!operationIds.has(operation)) {
        throw new Error(`演示数据引用了不存在的任务运营计划：${operation}`);
      }
      const responsiblePerson = await conn.query('SELECT user_id, user_name FROM `user` WHERE college_id = ? LIMIT 1', [collegeIds.get(college)]);
      const personName = responsiblePerson[0][0]?.user_name || 'admin';
      await conn.query(
        `INSERT INTO \`data\` (operation_id, project_name, enterprise_id, responsible_college, responsible_person,
            plan_people, plan_hours, expected_income, completed_people, completed_hours, actual_income,
            start_time, end_time, oa_report_no, attachment, remark)
         VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
        [
          operationIds.get(operation),
          projectName,
          enterpriseIds[enterpriseIndex],
          college,
          personName,
          planPeople,
          planHours,
          expectedIncome,
          completedPeople,
          completedHours,
          actualIncome,
          startTime,
          endTime,
          oaNo,
          row === DATA_ROWS[0] ? sampleZip : null,
          remark
        ]
      );
    }
  });

  const counts = {};
  for (const table of ['user', 'college', 'task_name', 'task_operation', 'enterprise', 'data']) {
    const rows = await query(`SELECT COUNT(*) AS total FROM \`${table}\``);
    counts[table] = rows[0].total;
  }
  console.log('[seed] 演示数据写入完成:', JSON.stringify(counts));
  return counts;
}

if (require.main === module) {
  run()
    .then(() => pool.end())
    .then(() => process.exit(0))
    .catch(async (error) => {
      console.error('[seed] 失败:', error.message);
      try {
        await pool.end();
      } catch (_) {
        /* ignore */
      }
      process.exit(1);
    });
}

module.exports = { run, COLLEGES, TASKS, OPERATIONS };
