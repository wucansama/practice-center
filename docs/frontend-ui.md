# 前端开发约定（推翻重制版 UI）

> 所有前端页面必须遵守本文件的视觉与代码约定，保证 11 个页面像同一套设计系统。
> 技术栈：Vue 3 `<script setup>` + Vue Router + Pinia + Element Plus + 自研 SVG 图表组件（不引入任何新依赖）。

## 1. 目录与共享文件（只读，禁止修改）

```
frontend/src/
├── api/index.js          # 所有接口封装（已按 docs/api-contract.md 写好，直接 import 使用）
├── api/request.js        # axios 实例：自动带 token、统一错误 toast、401 跳登录
├── store/auth.js         # useAuthStore：isAdmin / displayName / collegeName / roleLabel
├── router/index.js       # 路由表（已注册全部页面，页面组件按路径懒加载）
├── styles/tokens.css     # 设计令牌（颜色/圆角/阴影/字体）
├── styles/base.css       # 通用版式类 + Element Plus 组件定制
├── utils/format.js       # formatInt / formatMoney / formatMoneyShort / formatHours / formatRate / formatDate / formatDateTime / fromNow
├── utils/guide.js        # 使用引导内容（角色流程、字段说明、常见问题）
├── layouts/AppLayout.vue # 侧边栏 + 顶栏 + 内容区 + 首次登录引导弹窗
└── components/           # StatCard / Sparkline / ChartBar / ChartLine / ChartDonut / EmptyState / GuideDialog
```

**只能新增/修改分配给你的 `views/*.vue` 文件**。不要改 api、router、store、styles、layouts、components、backend 任何文件。
如果发现共享文件需要改动（例如重复 key、样式缺陷），发消息给 lead。

## 2. 视觉规范速查

- 背景 `var(--pc-bg)`；卡片白底 + `1px solid var(--pc-line)` + `border-radius: var(--pc-radius)`，直接使用 `.card` / `.data-card`。
- 页面根元素固定写法：`<div class="page"> ... </div>`（已包含最大宽度、内边距、入场动画），页面内不要再加外层 padding。
- 顶栏已展示页面标题与副标题（router meta），**页面内不要再重复 h1 标题**；页面内容直接从工具栏/指标卡开始。
- 主色：`var(--pc-accent)` 青绿；辅助 `--pc-blue` `--pc-gold` `--pc-violet`；金额/数字统一 `.money` / `.num`（等宽数字）；次要文字 `.muted`，强调 `.strong`。
- 工具类：`.toolbar` `.toolbar__left` `.toolbar__right` `.pagination-bar` `.summary-strip` `.form-grid` `.form-grid--3` `.span-2` `.span-3` `.divider-dot` `.link-btn` `.empty-box`。
- 图标：Element Plus 图标已全局注册，直接 `<el-icon><Search /></el-icon>`；组件名用 PascalCase（Search、Plus、Refresh、Delete、Edit、Download…）。
- 响应式：宽度 <900px 时工具栏自动换行、`.form-grid` 单列；表格加 `min-width` 列宽避免挤压。

## 3. 通用页面骨架（CRUD 列表页，直接照抄改造）

```vue
<template>
  <div class="page">
    <div class="data-card">
      <!-- 工具栏 -->
      <div class="toolbar">
        <div class="toolbar__left">
          <el-input v-model="filters.keyword" placeholder="搜索…" clearable style="width: 240px"
                    @keyup.enter="handleSearch" @clear="handleSearch">
            <template #prefix><el-icon><Search /></el-icon></template>
          </el-input>
          <el-select v-model="filters.status" placeholder="状态" clearable style="width: 140px" @change="handleSearch">
            <el-option label="启用" :value="1" />
          </el-select>
          <el-button @click="handleSearch">查询</el-button>
          <el-button text @click="handleReset">重置</el-button>
        </div>
        <div class="toolbar__right">
          <el-button type="primary" @click="openCreate">
            <el-icon><Plus /></el-icon>新增
          </el-button>
        </div>
      </div>

      <!-- 表格 -->
      <el-table :data="list" v-loading="loading" stripe style="width: 100%">
        <el-table-column prop="xxx" label="列名" min-width="150" show-overflow-tooltip />
        <el-table-column label="操作" width="160" fixed="right">
          <template #default="{ row }">
            <button class="link-btn" @click="openEdit(row)"><el-icon><Edit /></el-icon>编辑</button>
            <button class="link-btn link-btn--danger" @click="handleDelete(row)"><el-icon><Delete /></el-icon>删除</button>
          </template>
        </el-table-column>
        <template #empty>
          <EmptyState icon="Files" title="暂无数据" description="点击右上角新增按钮创建第一条记录。" />
        </template>
      </el-table>

      <!-- 分页（数组接口可省略） -->
      <div class="pagination-bar">
        <span class="muted">共 {{ total }} 条</span>
        <el-pagination
          v-model:current-page="page" v-model:page-size="pageSize" :total="total"
          :page-sizes="[10, 20, 50]" layout="sizes, prev, pager, next" background
          @current-change="load" @size-change="handleSearch" />
      </div>
    </div>

    <!-- 新增/编辑弹窗 -->
    <el-dialog v-model="dialogVisible" :title="editing ? '编辑' : '新增'" width="560px" destroy-on-close>
      <el-form ref="formRef" :model="form" :rules="rules" label-width="96px">
        <el-form-item label="名称" prop="name"><el-input v-model="form.name" maxlength="100" show-word-limit /></el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="dialogVisible = false">取消</el-button>
        <el-button type="primary" :loading="saving" @click="submit">保存</el-button>
      </template>
    </el-dialog>
  </div>
</template>
```

脚本约定：`ref` 管状态，`onMounted(load)`；错误已由拦截器 toast，无需重复 try/catch 弹错（可 catch 后仅结束 loading）；成功后 `ElMessage.success('...')`；
删除前用 `ElMessageBox.confirm('确定删除「xx」吗？删除后不可恢复。', '删除确认', { type: 'warning' })`。

## 4. 组件 API

| 组件 | props |
| --- | --- |
| `<StatCard>` | label, value, unit, hint, icon(String), tone(`teal|blue|gold|violet|danger`), trend(Number，可空), spark(Number[]) |
| `<ChartBar>` | data: `[{label, values:[..]}]`, series: `[{name, color}]`, height(240), showLegend |
| `<ChartLine>` | labels: String[], series: `[{name, color, values:[]}]`, height(248), area(默认 true), formatter(函数) |
| `<ChartDonut>` | data: `[{label, value, color?}]`, size(168), thickness, centerValue, centerLabel, formatter, showLegend |
| `<EmptyState>` | icon, title, description；`#action` 插槽放按钮 |

图表用法示例（Dashboard.vue 有完整实现，可参考）：

```vue
<ChartBar :data="[{label:'****学院', values:[60,58]}]"
          :series="[{name:'计划人数',color:'#12b8a6'},{name:'完成人数',color:'#3b82f6'}]" :height="220" />
```

## 5. 权限与数据范围（页面必须遵守）

- `useAuthStore()`：`isAdmin`（permission === '管理员'）、`collegeName`、`displayName`。
- 二级学院账号：只能看到本学院数据（后端已过滤）；新增业务数据/企业时**不出现责任学院选择项**，表单提交时也不要传（后端强制本学院）。
- 管理员：任务/运营/学院/用户管理页面仅管理员可见（路由已限制，页面无需再判断，但按钮可用 `auth.isAdmin` 兜底隐藏）。
- 任务/运营/学院/用户页面：二级学院即使直接输入 URL 也会被路由守卫拦截。

## 6. 各页面数据接口（详见 ../docs/api-contract.md）

| 页面 | 接口 |
| --- | --- |
| DataManage.vue | `dataApi.list/detail/create/update/remove/batchRemove/uploadAttachment/downloadAttachment/removeAttachment`，`metaApi.options`，`collegeApi.list`（管理员筛选） |
| EnterpriseManage.vue | `enterpriseApi.list/create/update/remove`，`collegeApi.list` |
| MyScope.vue | `operationApi.myScope`，`statsApi.overview`（本学院汇总） |
| UserManage.vue | `userApi.list/create/update/setStatus/resetPassword/remove`，`collegeApi.list` |
| CollegeManage.vue | `collegeApi.list/create/update/remove` |
| TaskManage.vue | `taskApi.list/create/update/remove` |
| OperationManage.vue | `operationApi.list/create/update/remove`，`taskApi.list` |
| SchemaModel.vue | `metaApi.schema` |
| Guide.vue | 使用引导页：操作流程（双角色）、字段说明、常见问题；内容来自 `utils/guide.js` |
| Transfer.vue | 数据导入导出（管理员）：`transferApi.exportExcel/downloadTemplate/importExcel/exportSql/importSql`，`statsApi.overview` |
| Profile.vue | `authApi.changePassword`，`useAuthStore` |

## 7. 验收方式

- 开发服务器由 Lead 统一启动：`http://127.0.0.1:5173`（Vite HMR，改文件即生效；后端 3001 代理）。
- **不要执行 `npm run build`、不要启动自己的 dev server、不要重装依赖**（node_modules 已就绪，没有全局 npm）。
- 自测：打开页面时控制台不能有 Vue 编译错误；列表/表单/删除/空态/加载态都要覆盖；管理员与二级学院两种身份都要看（二级学院账号：****学院 / 123456）。
- 完成后向 lead 报告：文件清单、页面功能点、已知问题（不要谎报）。
