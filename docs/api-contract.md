# 实践中心运营数据管理平台 —— 前后端接口契约（v2.0）

> 本文件是前后端并行开发的唯一契约。所有接口、字段名、返回结构必须与此处一致。
> 数据模型严格对应《数据库表结构设计说明书》（`backend/schema.sql`）。

## 1. 通用约定

- 基础路径：`/api`，请求/响应均为 JSON（附件上传为 `multipart/form-data`）。
- 认证：除 `POST /api/auth/login` 外，所有接口都需要请求头 `Authorization: Bearer <token>`。
- 成功响应：`{ "code": 0, "msg": "ok", "data": ... }`；创建类接口（`POST /users`、`/colleges`、`/tasks`、`/operations`、`/enterprises`、`/data`）返回 **HTTP 201**，其余成功返回 200。
- 失败响应：HTTP 状态码 = `code`，`{ "code": 400, "msg": "任务名称不能为空" }`
- 分页参数：`page`（默认 1）、`pageSize`（默认 10，最大 100）；分页响应统一为
  `{ "list": [...], "total": 24, "page": 1, "pageSize": 10 }`。
- 日期时间格式：`YYYY-MM-DD HH:mm:ss`（MySQL DATETIME 直接字符串）。
- 空字符串/`null` 均可表示未填写；数字字段用 number。
- 角色只有两种：`管理员`、`二级学院`（字段 `permission`）。

### 健康检查

`GET /api/health`（无需认证）→
```json
{ "code": 0, "msg": "ok", "data": { "service": "practice-center", "db": "ok", "time": "2026-11-14T02:40:43.437Z" } }
```
`data.db` 为 `ok` / `down`：为 `down` 时登录页会显示「后端或数据库未就绪」提示；此时业务接口统一返回 **503** 与可操作的中文提示（而不是 500）。

## 2. 权限与数据范围

| 角色 | 数据范围 |
| --- | --- |
| 管理员 | 全部数据，可维护用户/学院/任务/运营/企业/业务数据 |
| 二级学院 | 仅 `data.responsible_college = 本学院名称` 的业务数据；仅 `enterprise.responsible_college = 本学院ID` 的企业；学院账号新增数据时责任学院强制为本学院，新增企业自动归属本学院 |

二级学院**不可**维护：用户、学院、任务、任务运营（只读）。

## 3. 认证

### POST /api/auth/login
请求：`{ "user_name": "admin", "password": "admin123" }`
响应 data：`{ "token": "eyJ...", "user": { "user_id": 1, "user_name": "admin", "permission": "管理员", "status": 1, "college_id": null, "college_name": null } }`

### GET /api/auth/me
data：`{ "user": {...} }`

### PUT /api/auth/password
请求：`{ "old_password": "admin123", "new_password": "123456" }` → `data: null`

## 4. 元数据

### GET /api/meta/schema
data：`{ tables: [{ key, name, title, doc, summary, fields: [{ name, type, constraint, description, doc }] }], relations: [...], physicalRelations: [...], permissions: [...], extensions: [...] }`
（已实现，前端“数据模型”页直接渲染）

### GET /api/meta/options
data：`{ colleges: [{college_id, college_name}], tasks: [{task_id, task_name}], operations: [{operation_id, operation_name, task_id, task_name}], users: [{user_id, user_name, permission, college_id}], permissions: ["管理员","二级学院"], statuses: [{value:1,label:"启用"},{value:0,label:"停用"}] }`

## 5. 用户管理（管理员）

### GET /api/users
参数：`keyword`（匹配 user_name）、`permission`、`status`、`page`、`pageSize`
data：分页；list 项：
```json
{ "user_id": 2, "user_name": "****学院", "permission": "二级学院", "status": 1, "college_id": 1, "college_name": "****学院" }
```

### POST /api/users
请求：`{ "user_name": "x", "permission": "二级学院", "password": "123456", "college_id": 1, "status": 1 }`
- `permission` 必须是 `管理员`/`二级学院`；`user_name` 必填、唯一、≤50 字符；`password` 必填、≥6 位。
- `二级学院` 必须提供 `college_id`；`管理员` 的 `college_id` 强制为 null。
- 密码使用 bcrypt 哈希存储（`bcrypt.hash(password, 10)`）。
data：`{ "user_id": 8 }`

### PUT /api/users/:id
请求：`{ "user_name", "permission", "status", "college_id" }`（均可选，`password` 不在此接口修改）
- 不允许把最后一个启用的管理员改成其他角色或停用。
- 不允许修改自己的权限（避免把自己锁死）。
data：null

### PATCH /api/users/:id/status
请求：`{ "status": 0 }`；不允许停用自己或最后一个启用的管理员。

### POST /api/users/:id/reset-password
请求：`{ "password": "123456" }`（不传则重置为 `123456`）→ data: null

### DELETE /api/users/:id
- 不允许删除自己；不允许删除最后一个启用的管理员。
- 若该用户是某些数据的责任人（`data.responsible_person = user_name`），仍可删除（逻辑引用），但需在前端提示。

## 6. 二级学院（college）

### GET /api/colleges
参数：`keyword`；data 为数组（不分页）：
```json
[{ "college_id": 1, "college_name": "****学院", "user_count": 1, "enterprise_count": 3, "data_count": 4 }]
```
### POST /api/colleges  `{ "college_name": "..." }` → `{ "college_id": 7 }`
### PUT /api/colleges/:id `{ "college_name": "新名称" }`
- **重要**：`data.responsible_college` 是学院名称的逻辑引用，改名时必须同步更新
  `UPDATE data SET responsible_college = ? WHERE responsible_college = ?`（事务内）。
### DELETE /api/colleges/:id
- 若存在关联用户或企业 → 409「该学院仍有关联账号或企业，无法删除」。
- 若存在关联业务数据（按名称）→ 409「该学院仍有关联业务数据，无法删除」。

## 7. 任务管理（task_name，管理员）

### GET /api/tasks
data 为数组：`[{ "task_id": 1, "task_name": "岗位实习", "operation_count": 2, "data_count": 6 }]`
（参数 `keyword` 可选）

### POST /api/tasks `{ "task_name": "..." }` → `{ "task_id": 6 }`
### PUT /api/tasks/:id `{ "task_name": "..." }` —— 改名不影响其他表（外键按 ID）
### DELETE /api/tasks/:id —— 有关联运营计划时 409「该任务仍有关联运营计划，无法删除」

## 8. 任务运营（task_operation，管理员）

### GET /api/operations
参数：`task_id`、`keyword`；data 为数组：
`[{ "operation_id": 1, "operation_name": "2025 年春季岗位实习", "task_id": 1, "task_name": "岗位实习", "data_count": 6 }]`
### GET /api/operations/my-scope （二级学院）
data：本学院业务数据涉及到的运营计划（含 `task_name`、`data_count`），供“责任任务与运营计划”页面展示；
管理员调用等价于 `GET /api/operations`。
### POST /api/operations `{ "operation_name": "...", "task_id": 1 }` → `{ "operation_id": 11 }`
### PUT /api/operations/:id `{ "operation_name", "task_id" }`
### DELETE /api/operations/:id —— 已有业务数据时 409「该运营计划已有业务数据，无法删除」

## 9. 企业信息（enterprise）

字段：`enterprise_id, name, credit_code, business_license, credit_report, contact_person, contact_phone, province, city, detail_address, responsible_college(INT), college_name`

### GET /api/enterprises
参数：`keyword`（name/credit_code/contact_person）、`college_id`（管理员可用）、`page`、`pageSize`
data：分页；list 项含 `college_name`。
### GET /api/enterprises/:id → data: 单个企业对象
### POST /api/enterprises
请求：`{ "name": "...", "credit_code": "...", "business_license": "...", "credit_report": "...", "contact_person": "...", "contact_phone": "...", "province": "...", "city": "...", "detail_address": "...", "responsible_college": 1 }`
- `name` 必填；管理员必须给 `responsible_college`；二级学院忽略入参，强制为本学院 ID。
### PUT /api/enterprises/:id
- 二级学院只能改本学院企业（WHERE 带 responsible_college 条件），无权修改返回 404/403。
- 管理员可改 `responsible_college`。
### DELETE /api/enterprises/:id
- 若被 `data.enterprise_id` 引用，外键为 `SET NULL`，允许删除。

## 10. 业务数据（data，核心）

字段（严格对应文档 §4.5）：
`data_id, operation_id, project_name, enterprise_id, responsible_college(VARCHAR 学院名称), responsible_person(VARCHAR 姓名), plan_people, plan_hours, expected_income, completed_people, completed_hours, actual_income, start_time, end_time, oa_report_no, attachment, remark`
附加只读联表字段：`operation_name, task_id, task_name, enterprise_name, college_id`

### GET /api/data
参数：`keyword`（project_name / oa_report_no / responsible_person / enterprise_name）、`college_id`（管理员）、`operation_id`、`task_id`、`start`、`end`（按 start_time 过滤，`YYYY-MM-DD`）、`page`、`pageSize`
data：分页；list 项为上述字段 + 联表字段。
- 二级学院自动追加 `responsible_college = 本学院名称`。

### GET /api/data/:id → data: 单条（越权返回 404）
### POST /api/data
请求示例：
```json
{
  "operation_id": 1, "project_name": "短视频运营岗位实习", "enterprise_id": 1,
  "responsible_college": "****学院", "responsible_person": "****学院",
  "plan_people": 60, "plan_hours": 320.0, "expected_income": 96000.00,
  "completed_people": 58, "completed_hours": 316.0, "actual_income": 92800.00,
  "start_time": "2025-03-01 08:30:00", "end_time": "2025-06-20 17:30:00",
  "oa_report_no": "OA-2025-0312", "remark": "..."
}
```
- `operation_id`、`responsible_college` 必填（学院账号强制本学院）；`project_name` 建议必填。
- `responsible_person` 必须是已存在的 `user.user_name`（文档约定逻辑引用），否则 400。
- 数字校验：`plan_people/completed_people` 0~100000 整数；`plan_hours/completed_hours` 0~99999.9（1 位小数）；
  `expected_income/actual_income` 0~9999999999.99（2 位小数）。
- 日期：`start_time <= end_time`，否则 400。
data：`{ "data_id": 25 }`

### PUT /api/data/:id —— 字段同上（部分可选），学院越权 404
### DELETE /api/data/:id —— 同时删除附件文件（若存在）与记录
### POST /api/data/batch-delete —— 请求 `{ "ids": [1,2,3] }`；二级学院只能删本学院（自动过滤）
### POST /api/data/:id/attachment —— `multipart/form-data`，字段名 `file`；**只允许 .zip**（也接受 `application/zip`）
- 校验：文件扩展名 `.zip` 且 MIME 为 `application/zip`/`application/x-zip-compressed`/`application/octet-stream`；
- 保存到 `backend/uploads/`，文件名 `data-<id>-<timestamp>.zip`；写入 `data.attachment`；
- 返回 `{ "attachment": "data-25-1710000000000.zip" }`（前端展示原文件名可从下载头读取，或前端自己保存原名——**约定**：`attachment` 列只存存储文件名）。
- 同名旧附件需删除。
### GET /api/data/:id/attachment —— 下载附件（`Content-Disposition: attachment; filename="export.zip"`），无附件 404
### DELETE /api/data/:id/attachment —— 清空 `data.attachment` 并删除文件

## 11. 统计（stats）

### GET /api/stats/overview
data：
```json
{
  "counts": { "user": 7, "college": 6, "task": 5, "operation": 10, "enterprise": 10, "data": 24 },
  "totals": { "plan_people": 1500, "completed_people": 1400, "plan_hours": 6000.0,
              "completed_hours": 5800.0, "expected_income": 2400000.00,
              "actual_income": 2300000.00, "operation_count": 10 },
  "by_college": [{ "college_name": "***2学院", "data_count": 5, "plan_people": 300,
                   "completed_people": 280, "plan_hours": 1200.0,
                   "completed_hours": 1160.0, "expected_income": 500000.00,
                   "actual_income": 480000.00, "operation_count": 4 }],
  "by_task":   [{ "task_id": 1, "task_name": "岗位实习", "data_count": 6,
                  "plan_people": 400, "completed_people": 390,
                  "expected_income": 600000.00, "actual_income": 580000.00 }],
  "by_operation": [{ "operation_id": 1, "operation_name": "2025 年春季岗位实习",
                     "task_name": "岗位实习", "data_count": 3,
                     "plan_people": 210, "completed_people": 205,
                     "expected_income": 336000.00, "actual_income": 330000.00 }],
  "monthly": [{ "month": "2025-03", "plan_people": 300, "completed_people": 290,
                "expected_income": 500000.00, "actual_income": 480000.00 }],
  "recent": [ { "data_id": 24, "project_name": "...", "college_name": "...",
                "task_name": "...", "actual_income": 30000.00, "end_time": "2025-12-05 17:00:00" } ]
}
```
- 二级学院调用时所有统计仅统计本学院数据（`counts` 中的 user/college 等除外，返回全量基础数量但员工数不敏感；
  **约定**：二级学院 `counts` 中 `user`/`college` 返回全局数量，其余按本学院统计）。
- `monthly` 按 `start_time` 的月份聚合，最近 12 个月。
- `recent` 取最近 5 条（按 data_id 倒序）。

## 12. 数据导入导出（管理员专属，2026-11 新增）

> 全部接口在 `requireAdmin` 之后，二级学院调用返回 403。

### GET /api/transfer/excel/export

导出 Excel（`application/vnd.openxmlformats-officedocument.spreadsheetml.sheet`），带样式：
标题行（合并单元格 + 深色底 + 白字）、筛选条件副标题、分类色带（业务数据：基础信息 / 计划指标 / 完成指标 / 运营与备注）、深色表头、全边框、斑马纹、数字格式（`#,##0` / `0.0` / `#,##0.00`）、合计行、自动筛选。

**筛选参数**（均可选，组合生效）：

| 参数 | 说明 |
| --- | --- |
| `college_id` | 责任学院 ID；同时过滤业务数据、企业信息、用户信息、二级学院、汇总统计 |
| `task_id` | 任务 ID；过滤业务数据，并过滤任务名称/任务运营工作表 |
| `operation_id` | 运营计划 ID；过滤业务数据与任务运营工作表 |
| `start` / `end` | 按 `data.start_time` 过滤（`YYYY-MM-DD` 或 `YYYY-MM-DD HH:mm:ss`） |

工作簿包含 8 个工作表：`业务数据`、`企业信息`、`用户信息`、`二级学院`、`任务名称`、`任务运营`、`汇总统计`、`导出说明`。

- 业务数据列：数据ID、任务名称、运营计划名称、项目名称、企业名称、统一社会信用代码、责任学院、责任人、**计划人数、完成人数、计划学时、完成学时、预期收入、实际收入**、起始时间、结束时间、OA报告号、附件、备注
- 企业信息列：企业ID、企业名称、统一社会信用代码、营业执照、信用报告、联系人、联系电话、省、市、详细地址、责任学院
- 用户信息列：用户ID、用户名、权限、状态、所属学院（不含密码）
- 「导出说明」记录导出时间、筛选条件、数据统计、字段拆分与导入说明
- 数值为数值单元格，时间为 `YYYY-MM-DD HH:mm:ss` 字符串，便于再次导入

### GET /api/transfer/excel/preview

预览筛选条件下的导出规模（前端筛选条实时提示）。

参数同 export；返回：
```json
{ "filterText": "责任学院 = ****学院", "counts": { "data": 4, "enterprise": 2, "user": 1, "college": 1, "task": 5, "operation": 13 } }
```

### GET /api/transfer/excel/template

下载导入模板（带标题、分类色带、示例行与 `填写说明` 分节），结构与导出保持一致。

### POST /api/transfer/excel/import

`multipart/form-data`，字段 `file`（.xlsx/.xls，≤20MB）+ `mode`（`skip` 默认 / `insert` / `update`）。

- 自动定位表头行：跳过标题行、筛选说明、分类色带；跳过空行与底部「合计/小计」行
- 识别工作表：`企业信息`（先导入）、`业务数据`；其他工作表忽略并给出提示（用户表不支持 Excel 导入）
- 关联按名称匹配：任务名称+运营计划名称（或仅运营计划名称，同名多任务时要求填写任务名称）、企业名称/统一社会信用代码、责任学院、责任人（必须是系统用户）
- 判重键：运营计划 + 项目名称 + 责任学院 + 起始时间；`skip` 跳过，`insert` 强制插入，`update` 更新已存在企业信息
- 返回：
```json
{
  "enterprise": { "inserted": 1, "updated": 0, "skipped": 0, "failed": 0, "errors": [] },
  "data": { "inserted": 3, "skipped": 1, "failed": 1, "errors": [{ "row": 5, "reason": "责任学院「xx」不存在" }] },
  "warnings": ["已忽略「用户信息」：用户账号不支持 Excel 导入（请用 SQL 整库导入）"],
  "summary": { "inserted": 4, "updated": 0, "skipped": 1, "failed": 1 },
  "mode": "skip"
}
```

### GET /api/transfer/sql/export

导出整库 SQL（`application/sql`）：`-- PRACTICE-CENTER EXPORT v2` 标记 + 六张表 `DROP TABLE`/`CREATE TABLE` + 全部 `INSERT INTO`（含用户密码哈希），文件头关闭外键检查。可用于备份/迁移/恢复。

### POST /api/transfer/sql/import

`multipart/form-data`，字段 `file`（.sql，≤20MB）+ `confirm=IMPORT`（防误操作）。

- 执行前自动将当前库导出备份到 `backend/uploads/backups/before-import-<时间戳>.sql`
- 使用独立连接（`multipleStatements`）执行；执行前后切换 `FOREIGN_KEY_CHECKS`
- 导入后校验六张业务表齐全，返回各表行数：
```json
{ "backupFile": "before-import-20261121-170000.sql", "counts": { "college": 6, "user": 7, "task_name": 5, "task_operation": 13, "enterprise": 10, "data": 24 } }
```

## 13. 错误码约定

| HTTP | 场景 |
| --- | --- |
| 400 | 参数校验失败（中文提示，直接 toast 展示） |
| 401 | 未登录 / token 失效（前端跳转登录页） |
| 403 | 越权 / 账号停用 |
| 404 | 资源不存在（含越权访问） |
| 409 | 唯一键冲突 / 记录被引用无法删除 |
| 503 | 数据库不可用 |
