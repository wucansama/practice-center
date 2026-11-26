# 实践中心 · 运营数据管理平台

面向「开放型区域产教融合实践中心」的运营数据管理系统。**本项目已按 `Z:\下载\数据库表结构设计说明书.docx` 推翻重制**：后端数据模型严格对应文档第 4 节六张业务表，功能点对应文档第 5 节管理员 / 二级学院两类角色；前端全部页面重新设计实现（全新视觉语言、导航、图表与交互）。

- 后端：Node.js + Express + MySQL 8 + JWT + bcryptjs
- 前端：Vue 3 + Vite + Element Plus + Pinia + Vue Router + 自研 SVG 图表（无额外图表依赖）
- 数据模型：`user` / `task_name` / `task_operation` / `college` / `data` / `enterprise` 六张业务表


---

## 一、快速开始

### 1. Windows（当前部署环境）

**首次使用或服务未启动时，双击项目根目录的 `启动系统.cmd` 即可**（会自动启动 MySQL → 检查库表 → 构建前端 → 启动后端，并打开浏览器）。

命令行方式：

```powershell
# 在项目根目录（Z:\CODE\practice-center）
powershell -ExecutionPolicy Bypass -File .\start.ps1
```

`start.ps1` 会依次完成：检查/启动本机 MySQL 8（便携版路径 `%LOCALAPPDATA%\practice-center-db`）→ 创建数据库账号 → **按“六张业务表是否齐全”自检并自动补建**（不会因为库里有旧版 `users`/`records` 表而误判跳过）→ 构建前端（如 `frontend/dist` 不存在）→ 启动后端。启动后访问 **http://127.0.0.1:3001**。

> 后端 `server.js` 启动时也会做同样的结构自检：**缺表自动建表并灌入演示数据**，因此升级后重启后端即可自动修复“登录报数据表不存在”。
>
> 若库里残留旧版表（`users` / `attachments` / `records` / `departments`），自检会先清理**引用了新版六表、且列类型不兼容**的旧表（避免旧外键 `fk_user_college` 与新 `college` 列类型冲突），再重建六张业务表。旧版演示数据会被清空，请知悉。

> 系统是内部业务系统：MySQL 与后端是常驻进程，电脑重启后需要重新执行一次 `启动系统.cmd`（或 `start.ps1`）。登录页如果提示「后端或数据库未就绪」，也是这个原因。

手动分步启动：

```powershell
# 1) 初始化数据库（首次或需要重置演示数据时）
cd backend
node scripts\init.js

# 2) 启动后端（同时托管 frontend/dist 前端）
node server.js

# 3) 前端开发模式（可选，热更新，端口 5173，/api 代理到 3001）
cd ..\frontend
node node_modules\vite\bin\vite.js
```

### 2. Linux / 服务器

```bash
# 1) 确认 MySQL 8 已启动，并创建账号（只需一次）
sudo mysql -e "CREATE DATABASE IF NOT EXISTS practice_center DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci; \
CREATE USER IF NOT EXISTS 'pc_admin'@'localhost' IDENTIFIED BY 'change-me'; \
GRANT ALL PRIVILEGES ON practice_center.* TO 'pc_admin'@'localhost'; FLUSH PRIVILEGES;

> 请把 `change-me` 换成你自己的数据库密码；本机也可把真实密码放在 `backend/config.local.js`（已忽略）。"

# 2) 初始化表结构与演示数据
cd backend && npm install && node scripts/init.js

# 3) 构建前端并启动
cd ../frontend && npm install && npm run build
cd ../backend && PORT=3001 node server.js
```

> 也可直接执行根目录 `bash start.sh`（自动检测 MySQL、创建账号、**六表结构自检/自动补建**、构建、后台启动）。
>
> 如果数据库里还残留旧版表（`users` / `departments` / `records`），`bash start.sh` 会自动补建新版六张业务表；也可以单独执行 `cd backend && node scripts/ensure-db.js`。

### 3. 默认账号

| 角色 | 用户名 | 密码 | 说明 |
| --- | --- | --- | --- |
| 管理员 | `admin` | `admin123` | 全系统配置与数据监管 |
| 二级学院（6 个） | `****学院` / `***2学院` / `*学院` / `*****学院` / `***3学院` / `**中心` | `123456` | 数据范围自动锁定本学院 |

> 二级学院账号的用户名即学院名称（`user.user_name`），与 `data.responsible_college`、`data.responsible_person` 的逻辑引用一致。首次登录后请到「个人中心」修改密码。

---

## 二、与《数据库表结构设计说明书》的对应关系

### 2.1 六张业务表（文档 §4）

| 文档章节 | 表名 | 中文名 | 主要字段 |
| --- | --- | --- | --- |
| §4.1 | `user` | 用户表 | `user_id` 主键、`user_name` 非空、`permission` 非空（管理员／二级学院） |
| §4.2 | `task_name` | 任务名称管理表 | `task_id` 主键、`task_name` 非空 |
| §4.3 | `task_operation` | 任务运营表 | `operation_id` 主键、`operation_name` 非空、`task_id` 外键 |
| §4.4 | `college` | 二级学院表 | `college_id` 主键、`college_name` 非空 |
| §4.5 | `data` | 数据表 | 17 个字段，含计划/完成人数、学时、预期/实际收入、起止时间、OA 报告号、附件、备注 |
| §4.6 | `enterprise` | 企业表 | 11 个字段，含信用代码、营业执照、信用报告、联系人、省市区地址、责任学院外键 |

DDL 见 `backend/schema.sql`，字段名、数据类型、非空/主键/外键约束逐条对应文档第 4 节表格。

### 2.2 表间关系（文档表 1）

| 源表 · 字段 | 关系 | 目标表 · 字段 | 实现方式 |
| --- | --- | --- | --- |
| `task_operation.task_id` | N : 1 | `task_name.task_id` | 物理外键 `fk_operation_task`（ON DELETE RESTRICT） |
| `enterprise.responsible_college` | N : 1 | `college.college_id` | 物理外键 `fk_enterprise_college`（ON DELETE RESTRICT） |
| `data.task_name` | 逻辑引用 | `task_name.task_name` | 通过 `data.operation_id → task_operation.task_id` 关联（文档该行无对应物理字段） |
| `data.operation_plan` | 逻辑引用 | `task_operation.operation_name` | 物理外键 `fk_data_operation`（`data.operation_id`） |
| `data.responsible_college` | 逻辑引用 | `college.college_id` | 按学院名称字符串引用，学院改名时后端事务内同步更新 |
| `data.responsible_person` | 逻辑引用 | `user.user_id` | 按用户名引用，保存前校验用户存在 |
| `data.enterprise_id` | 外键 | `enterprise.enterprise_id` | 物理外键 `fk_data_enterprise`（ON DELETE SET NULL） |

### 2.3 功能点（文档 §5）

| 角色 | 文档功能点 | 前端页面 | 后端接口 |
| --- | --- | --- | --- |
| 管理员 | 用户管理：创建、编辑、停用、权限调整、重置密码 | 用户管理 | `/api/users/**` |
| 管理员 | 任务管理：任务名称增删改查 | 任务管理 | `/api/tasks/**` |
| 管理员 | 运营管理：任务运营计划增删改查并关联任务 | 运营管理 | `/api/operations/**` |
| 管理员 | 学院管理：二级学院增删改查 | 学院管理 | `/api/colleges/**` |
| 管理员 | 业务数据管理：查看/审核、统计计划与完成指标（人数、学时、收入、运营任务数） | 数据总览 / 业务数据 | `/api/stats/overview`、`/api/data/**` |
| 管理员 | 企业信息管理：企业档案 + 指定责任学院 | 企业信息 | `/api/enterprises/**` |
| 管理员 | 数据导入导出（2026-11 新增）：Excel 全量导出/导入、SQL 整库备份/恢复 | 数据导入导出 | `/api/transfer/**` |
| 二级学院 | 学院信息维护：查看本学院数据汇总 | 数据总览（本学院视角） | `/api/stats/overview`（自动隔离） |
| 二级学院 | 责任任务与运营计划：查看本学院责任范围 | 责任任务与运营计划 | `/api/operations/my-scope` |
| 二级学院 | 运营数据填报：计划人数/学时/预期收入、完成情况/实际收入，增删改查 | 业务数据 | `/api/data/**`（自动隔离） |
| 二级学院 | 企业信息管理：新增企业自动归属本学院，维护本学院企业 | 企业信息 | `/api/enterprises/**`（自动归属+越权 404） |

### 2.4 与文档的差异说明（必要的工程扩展）

文档第 4 节的表结构相对第 5 节功能点是不完整的，以下扩展字段/约定**不改变文档已定义字段的任何语义**，仅补齐功能点必需能力：

1. `user.password`、`user.status`、`user.college_id`
   - 文档 §4.1 仅有 `user_id / user_name / permission`，但 §5.2 要求「创建、编辑、停用用户账号」「账号维护与重置」，§5.3 要求二级学院只能操作「本学院」数据 —— 没有登录口令、启用状态与学院归属无法实现。
   - `user_name` 增加唯一索引（登录名唯一）；`college_id` 外键 → `college.college_id`（ON DELETE SET NULL）。
2. `data.attachment`
   - 文档 §4.5 表格中「附件（只上传压缩包）」一行的字段名与类型留空，本系统实现为 `VARCHAR(255)`，保存 `backend/uploads/` 下的 ZIP 文件名；上传接口校验扩展名、MIME 与 ZIP 文件头，超过 50MB 拒绝。
3. 主键统一 `INT AUTO_INCREMENT`（文档标注为 INT 主键），满足增删改查的自动编号需要。
4. `enterprise.responsible_college` 设为 `NOT NULL`：文档 §5「管理员指定企业责任学院」「二级学院新增企业自动归属本学院」都要求企业必须有归属学院。
5. 旧版系统中文档未要求的字段（`legacy_*`、`plan_items`、`plan_days`、审核状态等）已在重制时移除，以保持六表模型与文档严格一致；旧版 Excel/SQL 导入导出也已移除，2026-11 按新的需求以独立模块重新实现（见「九、数据导入导出」）。

---

## 三、目录结构

```
practice-center/
├── start.ps1                     # Windows 一键启动
├── start.sh                      # Linux 一键启动
├── 启动系统.cmd                   # Windows 双击启动（内部用户日常使用）
├── backend/
│   ├── schema.sql                # 六张业务表 DDL（严格对应文档 §4）
│   ├── seed.js                   # 演示数据（7 用户/6 学院/5 任务/13 运营计划/10 企业/24 条数据）
│   ├── scripts/init.js           # 建库建表 + 演示数据（首次部署）
│   ├── config.js / db.js         # 配置与连接池
│   ├── server.js                 # Express 入口（托管前端 dist + API + 运行日志）
│   ├── middleware/auth.js        # JWT 鉴权 / 角色校验 / 数据范围
│   ├── lib/{http,validate,scope}.js
│   ├── routes/                   # auth / users / colleges / tasks / operations / enterprises / data / stats / meta
│   │                             # + transfer.js（Excel / SQL 导入导出，管理员）
│   ├── logs/server.log           # 运行日志（启动、数据库异常、未捕获错误）
│   └── uploads/                  # 附件（ZIP）；uploads/backups/ 为 SQL 导入前自动备份
├── frontend/
│   ├── vite.config.js            # 开发代理 / SMB 网络盘轮询监听
│   └── src/
│       ├── layouts/AppLayout.vue # 侧边栏 + 顶栏
│       ├── views/                # Login / Dashboard / Guide(使用引导) / GuideDialog /
│       │                         # DataManage / EnterpriseManage / MyScope /
│       │                         # TaskManage / OperationManage / CollegeManage / UserManage /
│       │                         # Transfer(数据导入导出) / SchemaModel / Profile / NotFound
│       ├── components/           # StatCard / Sparkline / ChartBar / ChartLine / ChartDonut / EmptyState
│       ├── api/ store/ router/ styles/ utils/
└── docs/
    ├── api-contract.md           # 前后端接口契约
    ├── frontend-ui.md            # 前端设计系统与开发约定
```

---

## 四、本地 MySQL（Windows 便携版）

本项目在 Windows 上使用便携版 MySQL 8.0.28，不写入系统服务：

| 项目 | 路径 |
| --- | --- |
| 程序目录 | `%LOCALAPPDATA%\practice-center-db\mysql\mysql-8.0.28-winx64` |
| 数据目录 | `%LOCALAPPDATA%\practice-center-db\data` |
| 配置文件 | `%LOCALAPPDATA%\practice-center-db\my.ini` |
| 日志 | `%LOCALAPPDATA%\practice-center-db\logs\mysqld.err` |

连接信息（可用环境变量覆盖，见 `backend/config.js`）：

| 变量 | 默认值 |
| --- | --- |
| `PORT` | `3001` |
| `DB_HOST` / `DB_PORT` | `127.0.0.1` / `3306` |
| `DB_USER` / `DB_PASSWORD` | `pc_admin` / `change-me` |
| `DB_NAME` | `practice_center` |
| `JWT_SECRET` | 内置默认值（生产环境务必覆盖） |

```powershell
# 手动启动便携版 MySQL
& "$env:LOCALAPPDATA\practice-center-db\mysql\mysql-8.0.28-winx64\bin\mysqld.exe" --defaults-file="$env:LOCALAPPDATA\practice-center-db\my.ini"
```

---

## 五、常用命令

```powershell
# 重置表结构 + 演示数据（会清空六张业务表后重建）
cd backend; node scripts\init.js

# 仅重新灌演示数据（表结构不变）
cd backend; node seed.js

# 前端开发模式（热更新，http://127.0.0.1:5173）
cd frontend; node node_modules\vite\bin\vite.js

# 前端生产构建
cd frontend; node node_modules\vite\bin\vite.js build

# 后端接口健康检查
Invoke-RestMethod http://127.0.0.1:3001/api/health
```

---

## 六、权限与数据隔离规则

- 管理员：全部六张表读写，可维护用户/学院/任务/运营计划/企业/业务数据。
- 二级学院：只读用户/学院/任务/运营计划（写入返回 403）；
  - 业务数据按 `data.responsible_college = 本学院名称` 过滤，新增时责任学院强制为本学院；
  - 企业按 `enterprise.responsible_college = 本学院 ID` 过滤，新增时自动归属本学院，越权修改/删除返回 404；
  - 「责任任务与运营计划」页只展示本学院业务数据涉及到的运营计划。
- 用户安全：密码 bcrypt 哈希存储；不允许停用/删除自己；不允许移除最后一个启用的管理员账号。

## 七、常见问题

| 现象 | 处理 |
| --- | --- |
| 登录提示「数据表不存在，请先执行初始化」 | 数据库连上了，但六张业务表缺失（常见于库里只有旧版 `users`/`records` 表）。执行 `cd backend && node scripts/ensure-db.js` 自动补建，或重新运行 `bash start.sh` / `启动系统.cmd`；重启后端也会自动补建 |
| 初始化报 `ER_FK_INCOMPATIBLE_COLUMNS` | 库里旧版 `users`/`attachments` 的外键指向 `college`，与新版 INT 列类型不兼容。新版已自动清理这类旧表后重建：重新执行 `bash start.sh` 即可；也可手动 `DROP TABLE users, attachments;` 后重试 |
| 登录接口返回 503 / 提示数据库连接失败 | 同上；若 MySQL 已启动，检查 `backend/config.js` 中的数据库账号密码与端口 |
| 启动报 `ECONNREFUSED 3306` | MySQL 未启动，执行 `启动系统.cmd` 或手动启动便携版 MySQL |
| 登录提示「用户名或密码错误」 | 确认使用了上表默认账号；如已改密请用新密码；可通过 `node scripts/init.js` 重置演示数据 |
| 忘记密码 | 联系管理员在「用户管理」重置为 123456，登录后到「个人中心」修改 |
| 前端 404 / 白屏 | 未构建 `frontend/dist`，执行 `启动系统.cmd` 或 `node node_modules\vite\bin\vite.js build` |
| 打开「数据导入导出」报 `Request failed with status code 404` | 页面已更新但后端进程仍是旧版（没有 `/api/transfer` 接口）。在服务器执行 `cd ~/CODE/practice-center && kill $(cat .run/backend.pid) 2>/dev/null; bash start.sh`（Windows 双击 `启动系统.cmd`），刷新页面即可 |
| 导入后样式丢失 / 模板是纯文本 | 需要 `xlsx-js-style` 依赖：确认 `backend/node_modules/xlsx-js-style` 存在（随项目提供），或执行 `cd backend && npm install` |
| 开发模式下修改文件不生效 | 项目位于 SMB 网络盘，`vite.config.js` 已开启轮询监听（`server.watch.usePolling`） |
| `@rollup/rollup-win32-x64-msvc` 缺失 | `node_modules` 由其他平台安装导致，删除 `frontend/node_modules` 后重新安装 |

---

## 八、界面预览


| 页面 | 截图 |
| --- | --- |

### 使用引导（2026-11 新增）

系统是内部业务工具，不在登录页堆介绍文案，改为把“怎么用”放在使用引导里：

1. **首次登录自动弹出**：按角色展示 4~5 步操作流程，每步可直接跳转到对应页面；勾选“下次登录不再自动提示”后不再弹。
2. **顶栏「使用引导」按钮**：随时重新打开速览弹窗。
3. **「使用引导」页面**（系统 → 使用引导）：操作流程（管理员 / 二级学院双角色）、业务数据与企业字段填写说明、8 条常见问题。
4. **数据总览「常用操作」条**：把当前角色最常用的 4 个入口放在首屏。

### 验证记录

- 后端 API 全量回归：**87 项断言全部通过**（认证、403 越权、400 校验、409 引用冲突、分页过滤、六表 CRUD、ZIP 附件上传/下载/删除、统计口径、数据范围隔离）。
- 数据库不可用时登录接口返回 **503 + 明确中文提示**（此前会误报 500「服务器内部错误」），登录页同时显示“后端或数据库未就绪”指引。
- **旧库自动修复实测**：在一个只有旧版 `users` 表的数据库上启动后端，自动建齐六张业务表并灌入演示数据（7/6/5/13/10/24），`/api/health` 返回 `schemaReady: true`，登录成功；重复执行幂等。
- **旧版外键冲突修复实测**：模拟旧版 `INT UNSIGNED` + `users→college` / `attachments→data` 外键的数据库，自检会先清理这类不兼容旧表（输出“已清理…旧版遗留表：attachments, users”），再重建六表并登录成功；无关旧表（如 `departments`）保留不动。
- 前端生产构建：`vite build` 成功（dist ≈ 1.8 MB），登录 / 使用引导 / 各业务页面在 Edge 无头浏览器实测 **0 控制台错误**、无横向溢出；首次登录引导弹窗、登录跳转、引导记忆与重新打开均已实测。
- 登录页底部会显示 `后端实例 #PID · 数据库正常 · 业务表 6/6 · 启动于 …`，排查时可直接对照 `backend/logs/server.log`。
- **Excel / SQL 导入导出实测（42 项断言全部通过）**：Excel 导出 8 个工作表、24 条业务数据、人数/学时/收入均为独立两列、关联企业/责任人/学院/任务均带出；Excel 导入（成功 1 行 + 失败 1 行）返回逐行原因并可查询到入库数据；SQL 导出含 6 张表建表语句与全部数据；SQL 回灌导入成功且自动备份当前库；二级学院调用导出/导入接口均 403。
- **样式/条件导出实测（32 项断言全部通过）**：导出文件含标题行、筛选说明、4 个分类色带、深色表头、边框、`#,##0` / `0.0` / `#,##0.00` 数字格式、合计行、6 个合并区域与自动筛选（styles.xml 实测 20 个 border、23 个 font、18 个 fill、63 处 thin border）；按责任学院条件导出时业务数据 4 条、企业 2 条、用户 1 条且全部属于该学院；模板含 4 个填写说明分节；带标题/分类/合计行的文件可直接回导（自动定位表头、跳过合计行）。
- 导入导出页面在 Edge 无头浏览器实测：筛选条实时预览（全部 24 条 → 选学院后 4 条）、按条件导出文件名与内容正确、模板下载带样式、SQL 备份下载（6 张建表 + 66 条 INSERT）、二级学院访问 `/transfer` 被守卫跳转且菜单不可见，控制台 0 错误。

---

## 九、数据导入导出（2026-11 新增，管理员专属）

入口：管理员登录 → 左侧「系统 → 数据导入导出」（`/transfer`）。

导出/模板均为**带样式的 Excel**：标题行、筛选说明、分类色带（如「基础信息 / 计划指标 / 完成指标」）、深色表头、边框、数字格式（千分位 / 两位小数）、合计行与自动筛选。

仓库内附示例文件（可直接打开查看格式）：`docs/samples/实践中心数据导出-示例.xlsx`、`docs/samples/实践中心数据导出-示例-****学院.xlsx`（条件导出示例）、`docs/samples/实践中心数据导入模板.xlsx`。（整库 SQL 备份示例因含演示数据，未包含在公开仓库。）

### 9.1 Excel 导出（一个工作簿 8 个工作表）

| 工作表 | 内容 |
| --- | --- |
| 业务数据 | 全部运营数据；带出任务名称、运营计划名称、企业名称/信用代码、责任学院、责任人 |
| 企业信息 | 企业档案 + 责任学院 |
| 用户信息 | 用户 ID、用户名、权限、状态、所属学院（不含密码） |
| 二级学院 / 任务名称 / 任务运营 | 三张基础表全量数据 |
| 汇总统计 | 按责任学院汇总人数、学时、收入 |
| 导出说明 | 导出时间、数据口径、字段拆分说明与导入提示 |

**关键字段拆分**（导出后就是两列，可直接做透视）：

- 人数：`计划人数`、`完成人数`
- 学时：`计划学时`、`完成学时`
- 收入：`预期收入`、`实际收入`

**条件导出**：导出卡片顶部提供筛选条 —— 责任学院 / 任务 / 运营计划 / 起止时间（按数据起始时间），并实时显示「将导出：业务数据 N 条 · 企业 N 家 · 账号 N 个」。

- 业务数据按条件过滤；选择学院时，企业信息、用户信息、二级学院、汇总统计也同步限定为该学院；
- 选择任务/运营计划时，任务与任务运营表同步过滤；
- 筛选条件会写入每个 sheet 的副标题与「导出说明」工作表，便于事后核对口径；
- 不设条件即导出全部数据。

### 9.2 Excel 导入

- 支持「企业信息」「业务数据」两张表；可先「下载导入模板」按示例填写（模板同样带标题、分类色带与「填写说明」分节）。
- 自动定位表头行：导出的文件即使带标题行、分类色带、合计行，也可以直接修改后回导（合计行与空行会被跳过）。
- 关联字段按名称匹配：运营计划（可配合任务名称消歧）、企业名称/信用代码、责任学院、责任人（系统用户名）。
- 导入策略：跳过重复（默认，按运营计划+项目名称+责任学院+起始时间判重）、仅新增、更新企业信息。
- 返回逐行失败原因（工作表 + 行号 + 原因），数值支持 `1,234`、`12.5万` 等写法，时间支持 Excel 日期与 `YYYY-MM-DD HH:mm:ss`。
- 用户账号不支持 Excel 导入（密码无法导出），迁移请使用 SQL 整库。

### 9.3 SQL 备份 / 恢复

- **导出**：六张表的 `DROP/CREATE` + 全部 `INSERT`，UTF-8，含用户密码哈希，可在其他 MySQL 实例完整恢复。
- **导入**：上传 `.sql` 后需二次确认；系统先自动把当前库导出到 `backend/uploads/backups/before-import-<时间>.sql`，再关闭外键检查执行导入，导入完成后校验六表齐全并返回各表行数。
- 接口（均需管理员 token）：`GET /api/transfer/excel/export`、`GET /api/transfer/excel/template`、`POST /api/transfer/excel/import`、`GET /api/transfer/sql/export`、`POST /api/transfer/sql/import`。

---

## 许可证

MIT，见 [LICENSE](LICENSE)。

## 配置与密钥

本机真实数据库密码、JWT secret、种子账号密码放在 `backend/config.local.js`（已被 `.gitignore` 忽略），
也可以使用环境变量（见 `backend/.env.example`）。请勿把真实凭据提交到仓库。

> 为避免泄露演示数据，公开仓库不包含页面截图。
