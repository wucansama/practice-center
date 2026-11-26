<template>
  <div class="page transfer-page">
    <!-- 顶部提示 -->
    <section class="notice">
      <div class="notice__main">
        <span class="notice__icon"><el-icon><Download /></el-icon></span>
        <div>
          <h2>数据导入导出</h2>
          <p>
            Excel 导出包含六张业务表与汇总（业务数据已带出企业、责任人、学院、任务等关联信息）；SQL 为整库备份。
            导入会写入数据库，操作前建议先导出一份备份。
          </p>
        </div>
      </div>
      <div class="notice__tags">
        <span><el-icon><Lock /></el-icon>仅管理员可用</span>
        <span><el-icon><Files /></el-icon>人数 / 学时 / 收入均为独立两列</span>
      </div>
    </section>

    <!-- 后端版本过旧提示 -->
    <el-alert
      v-if="backendOutdated"
      type="warning"
      :closable="false"
      show-icon
      title="当前后端未加载导入导出接口（HTTP 404）"
      class="outdated-alert"
    >
      <template #default>
        <span class="outdated-text">
          页面已是最新版，但服务器上的后端进程还是旧版本。请在服务器执行
          <code>cd ~/CODE/practice-center && kill $(cat .run/backend.pid) 2>/dev/null; bash start.sh</code>
          （Windows 双击 <code>启动系统.cmd</code>）后刷新本页。
        </span>
      </template>
    </el-alert>

    <div class="grid">
      <!-- Excel 导出 -->
      <section class="card action-card">
        <header class="action-card__head">
          <span class="action-card__icon action-card__icon--excel"><el-icon><Document /></el-icon></span>
          <div>
            <h3>Excel 导出</h3>
            <p>带标题、分类色带、表头样式与合计行；可按条件筛选后导出，共 8 个工作表。</p>
          </div>
        </header>

        <div class="filter-panel">
          <div class="filter-row">
            <el-select v-model="filters.college_id" placeholder="全部责任学院" clearable size="small" style="width: 150px" @change="handleFilterChange">
              <el-option v-for="item in collegeOptions" :key="item.college_id" :label="item.college_name" :value="item.college_id" />
            </el-select>
            <el-select v-model="filters.task_id" placeholder="全部任务" clearable size="small" style="width: 130px" @change="handleTaskChange">
              <el-option v-for="item in taskOptions" :key="item.task_id" :label="item.task_name" :value="item.task_id" />
            </el-select>
            <el-select v-model="filters.operation_id" placeholder="全部运营计划" clearable size="small" style="width: 168px" @change="handleFilterChange">
              <el-option v-for="item in operationOptions" :key="item.operation_id" :label="item.operation_name" :value="item.operation_id" />
            </el-select>
            <el-date-picker
              v-model="dateRange"
              type="daterange"
              size="small"
              value-format="YYYY-MM-DD"
              start-placeholder="起始日期"
              end-placeholder="结束日期"
              range-separator="至"
              style="width: 240px"
              @change="handleDateChange"
            />
            <el-button text size="small" @click="resetFilters">重置</el-button>
          </div>
          <div class="filter-preview">
            <el-icon><Filter /></el-icon>
            <span class="filter-preview__text">{{ previewText }}</span>
            <span v-if="preview" class="filter-preview__counts">
              将导出：业务数据 <b>{{ preview.counts.data }}</b> 条 · 企业 <b>{{ preview.counts.enterprise }}</b> 家 · 账号 <b>{{ preview.counts.user }}</b> 个
            </span>
          </div>
        </div>

        <ul class="sheet-list">
          <li v-for="item in excelSheets" :key="item.name">
            <span class="sheet-list__name">{{ item.name }}</span>
            <span class="sheet-list__desc">{{ item.desc }}</span>
          </li>
        </ul>
        <div v-if="stats" class="metric-row">
          <span>全库：<b>{{ stats.data }}</b> 条业务数据</span>
          <span><b>{{ stats.enterprise }}</b> 家企业</span>
          <span><b>{{ stats.user }}</b> 个账号</span>
          <span><b>{{ stats.college }}</b> 个学院</span>
        </div>
        <div class="action-card__foot">
          <el-button type="primary" :loading="exportingExcel" @click="handleExportExcel">
            <el-icon><Download /></el-icon>
            {{ hasFilters ? '按条件导出（.xlsx）' : '导出全部数据（.xlsx）' }}
          </el-button>
          <span class="foot-hint">筛选条件与数据口径会写入「导出说明」工作表</span>
        </div>
      </section>

      <!-- Excel 导入 -->
      <section class="card action-card">
        <header class="action-card__head">
          <span class="action-card__icon action-card__icon--import"><el-icon><UploadFilled /></el-icon></span>
          <div>
            <h3>Excel 导入</h3>
            <p>支持「企业信息」「业务数据」两张表；关联字段按名称匹配，逐行返回失败原因。</p>
          </div>
        </header>

        <div class="import-toolbar">
          <el-button plain @click="handleDownloadTemplate">
            <el-icon><DocumentCopy /></el-icon>
            下载导入模板
          </el-button>
          <el-radio-group v-model="importMode" size="small">
            <el-radio-button label="skip">跳过重复</el-radio-button>
            <el-radio-button label="insert">仅新增</el-radio-button>
            <el-radio-button label="update">更新企业信息</el-radio-button>
          </el-radio-group>
        </div>

        <div class="dropzone" :class="{ 'is-loading': importingExcel }" @click="pickExcel">
          <el-icon class="dropzone__icon"><UploadFilled /></el-icon>
          <p class="dropzone__title">{{ importingExcel ? '正在导入，请稍候…' : '点击选择 Excel 文件（.xlsx / .xls）' }}</p>
          <p class="dropzone__hint">建议先用「下载导入模板」填写；空行自动忽略，示例行请删除</p>
          <input ref="excelInput" type="file" accept=".xlsx,.xls" class="hidden-input" @change="handleExcelSelected" />
        </div>

        <div v-if="excelResult" class="result">
          <div class="result__summary">
            <span class="sum-item sum-item--ok">新增 {{ excelResult.summary.inserted }}</span>
            <span class="sum-item">更新 {{ excelResult.summary.updated }}</span>
            <span class="sum-item">跳过 {{ excelResult.summary.skipped }}</span>
            <span class="sum-item" :class="{ 'sum-item--bad': excelResult.summary.failed }">失败 {{ excelResult.summary.failed }}</span>
          </div>
          <el-alert
            v-for="warning in excelResult.warnings"
            :key="warning"
            type="warning"
            :closable="false"
            show-icon
            :title="warning"
            class="result__alert"
          />
          <div v-if="excelErrors.length" class="result__errors">
            <h4>失败明细</h4>
            <el-table :data="excelErrors" size="small" max-height="220">
              <el-table-column prop="sheet" label="工作表" width="110" />
              <el-table-column prop="row" label="行号" width="80" />
              <el-table-column prop="reason" label="原因" min-width="260" show-overflow-tooltip />
            </el-table>
          </div>
        </div>
      </section>

      <!-- SQL 导出 -->
      <section class="card action-card">
        <header class="action-card__head">
          <span class="action-card__icon action-card__icon--sql"><el-icon><Coin /></el-icon></span>
          <div>
            <h3>SQL 整库备份</h3>
            <p>导出六张表的建表语句与全部数据，可用于备份、迁移或恢复到其他 MySQL 实例。</p>
          </div>
        </header>
        <ul class="feature-list">
          <li><el-icon><CircleCheck /></el-icon>包含 college / user / task_name / task_operation / enterprise / data 六张表</li>
          <li><el-icon><CircleCheck /></el-icon>含建表语句与 INSERT 数据，可直接用 mysql 客户端导入</li>
          <li><el-icon><CircleCheck /></el-icon>用户密码哈希一并备份，可在其他环境完整恢复账号</li>
        </ul>
        <div class="action-card__foot">
          <el-button type="primary" plain :loading="exportingSql" @click="handleExportSql">
            <el-icon><Download /></el-icon>
            导出整库 SQL（.sql）
          </el-button>
        </div>
      </section>

      <!-- SQL 导入 -->
      <section class="card action-card action-card--danger">
        <header class="action-card__head">
          <span class="action-card__icon action-card__icon--danger"><el-icon><WarningFilled /></el-icon></span>
          <div>
            <h3>SQL 恢复导入</h3>
            <p>上传 .sql 文件覆盖当前数据库；执行前系统会自动把当前库导出备份到服务器。</p>
          </div>
        </header>

        <el-alert type="error" :closable="false" show-icon title="危险操作" class="danger-alert">
          <template #default>
            <span class="danger-text">导入会覆盖现有数据（表结构与记录）。请确认文件来源可靠，并已提前导出备份。</span>
          </template>
        </el-alert>

        <div class="dropzone dropzone--danger" :class="{ 'is-loading': importingSql }" @click="pickSql">
          <el-icon class="dropzone__icon"><UploadFilled /></el-icon>
          <p class="dropzone__title">{{ importingSql ? '正在执行 SQL，请稍候…' : '点击选择 .sql 备份文件' }}</p>
          <p class="dropzone__hint">仅接受由本系统导出的 SQL；执行前会自动备份当前库</p>
          <input ref="sqlInput" type="file" accept=".sql" class="hidden-input" @change="handleSqlSelected" />
        </div>

        <div v-if="sqlResult" class="result">
          <el-alert type="success" :closable="false" show-icon :title="`SQL 导入完成，导入前备份：${sqlResult.backupFile}`" class="result__alert" />
          <div class="counts">
            <span v-for="(value, table) in sqlResult.counts" :key="table">
              <code>{{ table }}</code>
              <b>{{ value }}</b>
            </span>
          </div>
        </div>
      </section>
    </div>
  </div>
</template>

<script setup>
import { computed, onMounted, reactive, ref, watch } from 'vue';
import { ElMessage, ElMessageBox } from 'element-plus';
import { collegeApi, operationApi, statsApi, taskApi, transferApi, saveBlob } from '../api';

const exportingExcel = ref(false);
const exportingSql = ref(false);
const importingExcel = ref(false);
const importingSql = ref(false);
const importMode = ref('skip');
const excelInput = ref(null);
const sqlInput = ref(null);
const excelResult = ref(null);
const sqlResult = ref(null);
const stats = ref(null);
const backendOutdated = ref(false);

const filters = reactive({ college_id: null, task_id: null, operation_id: null });
const dateRange = ref(null);
const collegeOptions = ref([]);
const taskOptions = ref([]);
const operationOptions = ref([]);
const preview = ref(null);

const hasFilters = computed(
  () => Boolean(filters.college_id || filters.task_id || filters.operation_id || (dateRange.value && dateRange.value.length === 2))
);

const previewText = computed(() => {
  if (preview.value?.filterText) return preview.value.filterText;
  return '未设置筛选条件：将导出全部数据';
});

function buildParams() {
  const params = {};
  if (filters.college_id) params.college_id = filters.college_id;
  if (filters.task_id) params.task_id = filters.task_id;
  if (filters.operation_id) params.operation_id = filters.operation_id;
  if (dateRange.value && dateRange.value.length === 2) {
    params.start = dateRange.value[0];
    params.end = dateRange.value[1];
  }
  return params;
}

let previewTimer = null;
async function refreshPreview() {
  clearTimeout(previewTimer);
  previewTimer = setTimeout(async () => {
    try {
      preview.value = await transferApi.preview(buildParams());
    } catch (error) {
      handleApiError(error);
    }
  }, 180);
}

function handleApiError(error) {
  if (error?.code === 404) backendOutdated.value = true;
}

async function loadOptions() {
  try {
    const [colleges, tasks] = await Promise.all([collegeApi.list(), taskApi.list()]);
    collegeOptions.value = colleges || [];
    taskOptions.value = tasks || [];
    await loadOperations();
  } catch (error) {
    handleApiError(error);
  }
}

async function loadOperations() {
  try {
    const operations = await operationApi.list(filters.task_id ? { task_id: filters.task_id } : {});
    operationOptions.value = operations || [];
    if (filters.operation_id && !operationOptions.value.some((item) => item.operation_id === filters.operation_id)) {
      filters.operation_id = null;
    }
  } catch (error) {
    handleApiError(error);
  }
}

function handleFilterChange() {
  refreshPreview();
}

async function handleTaskChange() {
  filters.operation_id = null;
  await loadOperations();
  refreshPreview();
}

function handleDateChange() {
  refreshPreview();
}

function resetFilters() {
  filters.college_id = null;
  filters.task_id = null;
  filters.operation_id = null;
  dateRange.value = null;
  loadOperations();
  refreshPreview();
}

watch(
  () => filters.operation_id,
  () => refreshPreview()
);

const excelSheets = [
  { name: '业务数据', desc: '全部运营数据 + 任务/运营计划/企业/学院/责任人' },
  { name: '企业信息', desc: '企业档案 + 责任学院' },
  { name: '用户信息', desc: '账号、权限、状态、所属学院（不含密码）' },
  { name: '二级学院', desc: '学院清单' },
  { name: '任务名称', desc: '任务清单' },
  { name: '任务运营', desc: '运营计划 + 所属任务' },
  { name: '汇总统计', desc: '按责任学院汇总人数/学时/收入' },
  { name: '导出说明', desc: '导出时间、口径、字段拆分与导入说明' }
];

const excelErrors = computed(() => {
  if (!excelResult.value) return [];
  const list = [];
  for (const [sheet, section] of [
    ['企业信息', excelResult.value.enterprise],
    ['业务数据', excelResult.value.data]
  ]) {
    for (const error of section?.errors || []) {
      list.push({ sheet, row: error.row, reason: error.reason });
    }
  }
  return list;
});

function todayText() {
  const now = new Date();
  const pad = (value) => String(value).padStart(2, '0');
  return `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}-${pad(now.getHours())}${pad(now.getMinutes())}`;
}

async function handleExportExcel() {
  if (exportingExcel.value) return;
  exportingExcel.value = true;
  try {
    const blob = await transferApi.exportExcel(buildParams());
    const suffix = hasFilters.value ? '筛选数据' : '全部数据';
    saveBlob(blob, `实践中心数据导出-${suffix}-${todayText()}.xlsx`);
    ElMessage.success('Excel 已导出');
  } catch (error) {
    handleApiError(error);
  } finally {
    exportingExcel.value = false;
  }
}

async function handleDownloadTemplate() {
  try {
    const blob = await transferApi.downloadTemplate();
    saveBlob(blob, '实践中心数据导入模板.xlsx');
    ElMessage.success('模板已下载');
  } catch (error) {
    handleApiError(error);
  }
}

function pickExcel() {
  if (importingExcel.value) return;
  excelInput.value?.click();
}

async function handleExcelSelected(event) {
  const file = event.target.files?.[0];
  event.target.value = '';
  if (!file) return;
  importingExcel.value = true;
  excelResult.value = null;
  try {
    const result = await transferApi.importExcel(file, importMode.value);
    excelResult.value = result;
    ElMessage.success(`导入完成：新增 ${result.summary.inserted}，跳过 ${result.summary.skipped}，失败 ${result.summary.failed}`);
    refreshPreview();
  } catch (error) {
    handleApiError(error);
  } finally {
    importingExcel.value = false;
  }
}

async function handleExportSql() {
  if (exportingSql.value) return;
  exportingSql.value = true;
  try {
    const blob = await transferApi.exportSql();
    saveBlob(blob, `实践中心整库备份-${todayText()}.sql`);
    ElMessage.success('整库 SQL 已导出');
  } catch (error) {
    handleApiError(error);
  } finally {
    exportingSql.value = false;
  }
}

function pickSql() {
  if (importingSql.value) return;
  sqlInput.value?.click();
}

async function handleSqlSelected(event) {
  const file = event.target.files?.[0];
  event.target.value = '';
  if (!file) return;

  try {
    await ElMessageBox.confirm(
      `即将用「${file.name}」覆盖当前数据库的全部业务数据。\n系统会在执行前自动备份当前库，但仍请确认文件来源可靠。`,
      '确认恢复数据库',
      {
        confirmButtonText: '确认覆盖恢复',
        cancelButtonText: '取消',
        type: 'warning',
        confirmButtonClass: 'el-button--danger'
      }
    );
  } catch (_) {
    return;
  }

  importingSql.value = true;
  sqlResult.value = null;
  try {
    const result = await transferApi.importSql(file);
    sqlResult.value = result;
    ElMessage.success('数据库恢复完成');
    refreshPreview();
    const overview = await statsApi.overview();
    stats.value = overview.counts;
  } catch (error) {
    handleApiError(error);
  } finally {
    importingSql.value = false;
  }
}

onMounted(async () => {
  try {
    const overview = await statsApi.overview();
    stats.value = overview.counts;
  } catch (error) {
    stats.value = null;
    handleApiError(error);
  }
  await loadOptions();
  refreshPreview();
});
</script>

<style scoped>
.transfer-page {
  display: flex;
  flex-direction: column;
  gap: 18px;
}

/* ------------------------------- 顶部提示 ------------------------------- */
.notice {
  display: flex;
  justify-content: space-between;
  gap: 24px;
  padding: 22px 26px;
  border-radius: var(--pc-radius-lg);
  background: linear-gradient(120deg, #0d2b3a, #123f52 58%, #0b2431);
  color: #d8ecf3;
  box-shadow: var(--pc-shadow);
}

.notice__main {
  display: flex;
  gap: 14px;
  max-width: 760px;
}

.notice__icon {
  width: 42px;
  height: 42px;
  flex: none;
  border-radius: 12px;
  display: grid;
  place-items: center;
  font-size: 20px;
  color: #43e2cc;
  background: rgba(18, 184, 166, 0.14);
  border: 1px solid rgba(18, 184, 166, 0.26);
}

.notice h2 {
  font-size: 19px;
  font-weight: 650;
  color: #f1fbfd;
}

.notice p {
  margin-top: 6px;
  font-size: 12.5px;
  line-height: 1.75;
  color: #9dc2d0;
}

.notice__tags {
  display: flex;
  flex-direction: column;
  gap: 8px;
  align-items: flex-end;
  flex: none;
}

.notice__tags span {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 11.5px;
  color: #9fc9d6;
  background: rgba(255, 255, 255, 0.06);
  border: 1px solid rgba(255, 255, 255, 0.1);
  border-radius: 999px;
  padding: 5px 12px;
}

/* ------------------------------- 后端版本提示 ------------------------------- */
.outdated-alert {
  border-radius: 12px;
}

.outdated-text {
  font-size: 12px;
  line-height: 1.7;
}

.outdated-text code {
  font-family: var(--pc-font-mono);
  font-size: 11px;
  padding: 1px 6px;
  border-radius: 4px;
  background: rgba(0, 0, 0, 0.06);
  word-break: break-all;
}

/* ------------------------------- 导出筛选 ------------------------------- */
.filter-panel {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 12px 14px;
  border-radius: 11px;
  background: var(--pc-card-sub);
  border: 1px solid var(--pc-line-soft);
}

.filter-row {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.filter-preview {
  display: flex;
  align-items: center;
  gap: 7px;
  flex-wrap: wrap;
  font-size: 11.5px;
  color: var(--pc-muted);
  padding-top: 2px;
}

.filter-preview .el-icon {
  color: var(--pc-accent-strong);
  font-size: 13px;
}

.filter-preview__text {
  color: var(--pc-text-2);
  font-weight: 550;
}

.filter-preview__counts {
  margin-left: auto;
  font-family: var(--pc-font-mono);
  font-size: 11px;
  color: var(--pc-faint);
}

.filter-preview__counts b {
  color: var(--pc-accent-deep);
}

/* ------------------------------- 卡片网格 ------------------------------- */
.grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  align-items: start;
  gap: 18px;
}

.action-card {
  padding: 22px 24px;
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.action-card--danger {
  border-color: rgba(229, 72, 77, 0.28);
  background: linear-gradient(180deg, #fffafa, #ffffff 42%);
}

.action-card__head {
  display: flex;
  gap: 12px;
  align-items: flex-start;
}

.action-card__icon {
  width: 38px;
  height: 38px;
  flex: none;
  border-radius: 11px;
  display: grid;
  place-items: center;
  font-size: 18px;
}

.action-card__icon--excel {
  color: #0f7b4f;
  background: #e6f6ee;
}
.action-card__icon--import {
  color: #2563eb;
  background: #eaf1fe;
}
.action-card__icon--sql {
  color: #6d28d9;
  background: #f1ecfe;
}
.action-card__icon--danger {
  color: #b4222a;
  background: #fdeced;
}

.action-card__head h3 {
  font-size: 15.5px;
  font-weight: 700;
  color: var(--pc-ink-900);
}

.action-card__head p {
  margin-top: 4px;
  font-size: 12.5px;
  line-height: 1.65;
  color: var(--pc-muted);
}

.sheet-list {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 12px 14px;
  border-radius: 11px;
  background: var(--pc-card-sub);
  border: 1px solid var(--pc-line-soft);
}

.metric-row {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.metric-row span {
  font-size: 11.5px;
  color: var(--pc-muted);
  padding: 4px 10px;
  border-radius: 999px;
  background: var(--pc-card-sub);
  border: 1px solid var(--pc-line-soft);
}

.metric-row b {
  font-family: var(--pc-font-mono);
  color: var(--pc-ink-900);
  font-size: 12.5px;
}

.sheet-list li {
  display: flex;
  gap: 10px;
  font-size: 12px;
  line-height: 1.6;
}

.sheet-list__name {
  flex: none;
  width: 66px;
  font-weight: 600;
  color: var(--pc-ink-900);
}

.sheet-list__desc {
  color: var(--pc-muted);
}

.feature-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.feature-list li {
  display: flex;
  gap: 8px;
  align-items: flex-start;
  font-size: 12.5px;
  color: var(--pc-text-2);
  line-height: 1.6;
}

.feature-list .el-icon {
  color: var(--pc-accent);
  margin-top: 3px;
  flex: none;
}

.action-card__foot {
  margin-top: auto;
  display: flex;
  align-items: center;
  gap: 12px;
  flex-wrap: wrap;
}

.foot-hint {
  font-size: 11.5px;
  color: var(--pc-faint);
}

/* ------------------------------- 导入 ------------------------------- */
.import-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
}

.dropzone {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 4px;
  padding: 26px 18px;
  border: 1.5px dashed #c9dce4;
  border-radius: 13px;
  background: linear-gradient(180deg, #fbfdfe, #f5fafb);
  cursor: pointer;
  transition: all 0.2s ease;
  text-align: center;
}

.dropzone:hover {
  border-color: var(--pc-accent);
  background: var(--pc-accent-soft);
}

.dropzone.is-loading {
  pointer-events: none;
  opacity: 0.75;
}

.dropzone--danger {
  border-color: #f0c2c4;
  background: linear-gradient(180deg, #fffbfb, #fff5f5);
}

.dropzone--danger:hover {
  border-color: var(--pc-danger);
  background: #fdeced;
}

.dropzone__icon {
  font-size: 24px;
  color: var(--pc-accent-strong);
  margin-bottom: 2px;
}

.dropzone--danger .dropzone__icon {
  color: var(--pc-danger);
}

.dropzone__title {
  font-size: 13px;
  font-weight: 600;
  color: var(--pc-ink-900);
}

.dropzone__hint {
  font-size: 11.5px;
  color: var(--pc-faint);
}

.hidden-input {
  display: none;
}

/* ------------------------------- 结果 ------------------------------- */
.result {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 14px;
  border-radius: 12px;
  background: var(--pc-card-sub);
  border: 1px solid var(--pc-line-soft);
}

.result__summary {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
}

.sum-item {
  font-size: 12px;
  padding: 4px 10px;
  border-radius: 999px;
  background: #fff;
  border: 1px solid var(--pc-line);
  color: var(--pc-text-2);
  font-family: var(--pc-font-mono);
}

.sum-item--ok {
  background: var(--pc-accent-soft);
  border-color: rgba(18, 184, 166, 0.3);
  color: var(--pc-accent-deep);
  font-weight: 600;
}

.sum-item--bad {
  background: var(--pc-danger-soft);
  border-color: rgba(229, 72, 77, 0.3);
  color: #b4222a;
  font-weight: 600;
}

.result__alert {
  border-radius: 10px;
}

.result__errors h4 {
  font-size: 12.5px;
  font-weight: 650;
  color: var(--pc-ink-900);
  margin-bottom: 8px;
}

.danger-alert {
  border-radius: 10px;
}

.danger-text {
  font-size: 12px;
  line-height: 1.6;
}

.counts {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.counts span {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 12px;
  padding: 4px 10px;
  border-radius: 8px;
  background: #fff;
  border: 1px solid var(--pc-line);
}

.counts code {
  font-family: var(--pc-font-mono);
  color: var(--pc-accent-deep);
}

.counts b {
  font-family: var(--pc-font-mono);
  color: var(--pc-ink-900);
}

/* ------------------------------- 响应式 ------------------------------- */
@media (max-width: 1100px) {
  .grid {
    grid-template-columns: minmax(0, 1fr);
  }
  .notice {
    flex-direction: column;
  }
  .notice__tags {
    flex-direction: row;
    align-items: flex-start;
    flex-wrap: wrap;
  }
}
</style>
