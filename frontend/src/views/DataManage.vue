<template>
  <div class="page data-manage">
    <div class="data-card">
      <!-- 工具栏 -->
      <div class="toolbar">
        <div class="toolbar__left">
          <el-input
            v-model="filters.keyword"
            placeholder="搜索项目 / OA 号 / 责任人 / 企业"
            clearable
            style="width: 240px"
            @keyup.enter="handleSearch"
            @clear="handleSearch"
          >
            <template #prefix><el-icon><Search /></el-icon></template>
          </el-input>

          <el-select
            v-if="auth.isAdmin"
            v-model="filters.college_id"
            placeholder="责任学院"
            clearable
            filterable
            style="width: 150px"
            @change="handleSearch"
          >
            <el-option
              v-for="college in collegeOptions"
              :key="college.college_id"
              :label="college.college_name"
              :value="college.college_id"
            />
          </el-select>

          <el-select
            v-model="filters.operation_id"
            placeholder="运营计划"
            clearable
            filterable
            style="width: 210px"
            @change="handleOperationFilterChange"
          >
            <el-option
              v-for="operation in filterOperationOptions"
              :key="operation.operation_id"
              :label="operationLabel(operation)"
              :value="operation.operation_id"
            />
          </el-select>

          <el-select
            v-model="filters.task_id"
            placeholder="所属任务"
            clearable
            filterable
            style="width: 140px"
            @change="handleTaskFilterChange"
          >
            <el-option v-for="task in options.tasks" :key="task.task_id" :label="task.task_name" :value="task.task_id" />
          </el-select>

          <el-date-picker
            v-model="filters.dateRange"
            type="daterange"
            unlink-panels
            range-separator="至"
            start-placeholder="起始日期从"
            end-placeholder="至"
            value-format="YYYY-MM-DD"
            style="width: 250px"
            title="按起始时间筛选（含当天）"
            @change="handleSearch"
          />

          <el-button @click="handleSearch">查询</el-button>
          <el-button text @click="handleReset">重置</el-button>
        </div>

        <div class="toolbar__right">
          <el-button type="primary" @click="openCreate">
            <el-icon><Plus /></el-icon>新增业务数据
          </el-button>
          <el-button plain type="danger" :disabled="!selection.length" @click="handleBatchDelete">
            <el-icon><Delete /></el-icon>批量删除{{ selection.length ? `（${selection.length}）` : '' }}
          </el-button>
        </div>
      </div>

      <!-- 汇总条 -->
      <div class="summary-strip">
        <span>共 <b>{{ formatInt(total) }}</b> 条业务数据</span>
        <span>计划人数 <b>{{ formatInt(summary.plan_people) }}</b></span>
        <span>完成人数 <b>{{ formatInt(summary.completed_people) }}</b></span>
        <span>计划学时 <b>{{ formatHours(summary.plan_hours) }}</b></span>
        <span>完成学时 <b>{{ formatHours(summary.completed_hours) }}</b></span>
        <span>预期收入 <b>{{ formatMoney(summary.expected_income, { cents: false }) }}</b></span>
        <span>实际收入 <b>{{ formatMoney(summary.actual_income, { cents: false }) }}</b></span>
        <span v-if="selection.length" class="summary-strip__selected">已选 <b>{{ selection.length }}</b> 条</span>
        <span class="summary-strip__hint">汇总口径：当前筛选结果本页 {{ list.length }} 条</span>
      </div>

      <!-- 表格 -->
      <el-table
        ref="tableRef"
        :data="list"
        v-loading="loading"
        row-key="data_id"
        stripe
        style="width: 100%"
        @selection-change="handleSelectionChange"
        @row-dblclick="openDetail"
      >
        <el-table-column type="selection" width="46" />

        <el-table-column label="项目名称" min-width="210" fixed="left" show-overflow-tooltip>
          <template #default="{ row }">
            <div class="project-cell">
              <span class="strong">{{ row.project_name || '未命名项目' }}</span>
              <span class="project-cell__meta">
                {{ row.enterprise_name || '未关联企业' }}
                <span class="divider-dot" />
                {{ row.oa_report_no || '无 OA 号' }}
              </span>
            </div>
          </template>
        </el-table-column>

        <el-table-column prop="responsible_college" label="责任学院" min-width="130" show-overflow-tooltip />

        <el-table-column label="所属任务" min-width="110" show-overflow-tooltip>
          <template #default="{ row }">
            <el-tag size="small" type="primary">{{ row.task_name || '未关联' }}</el-tag>
          </template>
        </el-table-column>

        <el-table-column prop="operation_name" label="运营计划" min-width="190" show-overflow-tooltip>
          <template #default="{ row }">
            <span>{{ row.operation_name || '—' }}</span>
          </template>
        </el-table-column>

        <el-table-column prop="responsible_person" label="责任人" min-width="110" show-overflow-tooltip>
          <template #default="{ row }">
            <span>{{ row.responsible_person || '—' }}</span>
          </template>
        </el-table-column>

        <el-table-column label="人数（计划 / 完成）" min-width="136" align="right">
          <template #default="{ row }">
            <div class="dual">
              <span class="num strong">{{ formatInt(row.plan_people) }}</span>
              <span class="num muted">{{ formatInt(row.completed_people) }}</span>
            </div>
          </template>
        </el-table-column>

        <el-table-column label="学时（计划 / 完成）" min-width="136" align="right">
          <template #default="{ row }">
            <div class="dual">
              <span class="num strong">{{ formatHours(row.plan_hours) }}</span>
              <span class="num muted">{{ formatHours(row.completed_hours) }}</span>
            </div>
          </template>
        </el-table-column>

        <el-table-column label="收入（预期 / 实际）" min-width="180" align="right">
          <template #default="{ row }">
            <div class="dual">
              <span class="money muted">{{ formatMoney(row.expected_income) }}</span>
              <span class="money strong">{{ formatMoney(row.actual_income) }}</span>
            </div>
          </template>
        </el-table-column>

        <el-table-column label="运营周期" min-width="178">
          <template #default="{ row }">
            <div class="dual dual--left">
              <span class="num">{{ formatDate(row.start_time) }}</span>
              <span class="num muted">至 {{ formatDate(row.end_time) }}</span>
            </div>
          </template>
        </el-table-column>

        <el-table-column prop="oa_report_no" label="OA 报告号" min-width="128" show-overflow-tooltip>
          <template #default="{ row }">
            <span class="num">{{ row.oa_report_no || '—' }}</span>
          </template>
        </el-table-column>

        <el-table-column label="附件" width="90" align="center">
          <template #default="{ row }">
            <button v-if="row.attachment" class="link-btn" @click.stop="downloadAttachment(row)">
              <el-icon><Download /></el-icon>下载
            </button>
            <span v-else class="muted">—</span>
          </template>
        </el-table-column>

        <el-table-column label="操作" width="208" fixed="right">
          <template #default="{ row }">
            <div class="row-actions">
              <button class="link-btn" @click="openDetail(row)"><el-icon><View /></el-icon>详情</button>
              <button class="link-btn" @click="openEdit(row)"><el-icon><Edit /></el-icon>编辑</button>
              <button class="link-btn link-btn--danger" @click="handleDelete(row)"><el-icon><Delete /></el-icon>删除</button>
            </div>
          </template>
        </el-table-column>

        <template #empty>
          <EmptyState
            icon="Tickets"
            title="暂无业务数据"
            description="当前筛选条件下没有匹配的业务数据，调整筛选条件或新增第一条记录。"
          >
            <template #action>
              <el-button type="primary" @click="openCreate">
                <el-icon><Plus /></el-icon>新增业务数据
              </el-button>
            </template>
          </EmptyState>
        </template>
      </el-table>

      <!-- 分页 -->
      <div class="pagination-bar">
        <span class="muted">共 {{ formatInt(total) }} 条</span>
        <el-pagination
          v-model:current-page="page"
          v-model:page-size="pageSize"
          :total="total"
          :page-sizes="[10, 20, 50]"
          layout="sizes, prev, pager, next"
          background
          @current-change="load"
          @size-change="handleSearch"
        />
      </div>
    </div>

    <!-- 新增 / 编辑弹窗 -->
    <el-dialog
      v-model="dialogVisible"
      :title="editing ? '编辑业务数据' : '新增业务数据'"
      width="720px"
      append-to-body
      destroy-on-close
      :close-on-click-modal="false"
    >
      <el-form ref="formRef" :model="form" :rules="rules" label-width="100px">
        <div class="form-grid">
          <el-form-item label="运营计划" prop="operation_id" class="span-2">
            <el-select v-model="form.operation_id" placeholder="请选择任务运营计划" filterable style="width: 100%">
              <el-option
                v-for="operation in options.operations"
                :key="operation.operation_id"
                :label="operationLabel(operation)"
                :value="operation.operation_id"
              />
            </el-select>
          </el-form-item>

          <el-form-item label="项目名称" prop="project_name" class="span-2">
            <el-input v-model="form.project_name" maxlength="100" show-word-limit placeholder="例如：短视频运营岗位实习" />
          </el-form-item>

          <el-form-item label="合作企业" prop="enterprise_id" :class="{ 'span-2': !auth.isAdmin }">
            <el-select
              v-model="form.enterprise_id"
              placeholder="搜索并选择合作企业"
              filterable
              remote
              reserve-keyword
              clearable
              :remote-method="handleEnterpriseSearch"
              :loading="enterpriseLoading"
              style="width: 100%"
            >
              <el-option
                v-for="enterprise in enterprises"
                :key="enterprise.enterprise_id"
                :label="enterprise.name"
                :value="enterprise.enterprise_id"
              />
            </el-select>
          </el-form-item>

          <el-form-item v-if="auth.isAdmin" label="责任学院" prop="responsible_college">
            <el-select v-model="form.responsible_college" placeholder="请选择责任学院" filterable style="width: 100%">
              <el-option
                v-for="college in collegeOptions"
                :key="college.college_id"
                :label="college.college_name"
                :value="college.college_name"
              />
            </el-select>
          </el-form-item>

          <el-form-item label="责任人" prop="responsible_person">
            <el-select v-model="form.responsible_person" placeholder="请选择责任人" filterable clearable style="width: 100%">
              <el-option v-for="person in personOptions" :key="person.value" :label="person.label" :value="person.value" />
            </el-select>
          </el-form-item>

          <el-form-item label="OA 报告号" prop="oa_report_no">
            <el-input v-model="form.oa_report_no" maxlength="50" placeholder="例如：OA-2025-0312" />
          </el-form-item>

          <el-form-item label="计划人数" prop="plan_people">
            <el-input-number
              v-model="form.plan_people"
              :min="0"
              :max="100000"
              :precision="0"
              controls-position="right"
              class="w-full"
            />
          </el-form-item>

          <el-form-item label="计划学时" prop="plan_hours">
            <el-input-number
              v-model="form.plan_hours"
              :min="0"
              :max="99999.9"
              :precision="1"
              :step="1"
              controls-position="right"
              class="w-full"
            />
          </el-form-item>

          <el-form-item label="已完成人数" prop="completed_people">
            <el-input-number
              v-model="form.completed_people"
              :min="0"
              :max="100000"
              :precision="0"
              controls-position="right"
              class="w-full"
            />
          </el-form-item>

          <el-form-item label="已完成学时" prop="completed_hours">
            <el-input-number
              v-model="form.completed_hours"
              :min="0"
              :max="99999.9"
              :precision="1"
              :step="1"
              controls-position="right"
              class="w-full"
            />
          </el-form-item>

          <el-form-item label="预期收入" prop="expected_income">
            <el-input-number
              v-model="form.expected_income"
              :min="0"
              :max="9999999999.99"
              :precision="2"
              :step="1000"
              controls-position="right"
              class="w-full"
            />
          </el-form-item>

          <el-form-item label="实际收入" prop="actual_income">
            <el-input-number
              v-model="form.actual_income"
              :min="0"
              :max="9999999999.99"
              :precision="2"
              :step="1000"
              controls-position="right"
              class="w-full"
            />
          </el-form-item>

          <el-form-item label="起始时间" prop="start_time">
            <el-date-picker
              v-model="form.start_time"
              type="datetime"
              placeholder="选择起始时间"
              format="YYYY-MM-DD HH:mm"
              value-format="YYYY-MM-DD HH:mm:ss"
              style="width: 100%"
            />
          </el-form-item>

          <el-form-item label="结束时间" prop="end_time">
            <el-date-picker
              v-model="form.end_time"
              type="datetime"
              placeholder="选择结束时间"
              format="YYYY-MM-DD HH:mm"
              value-format="YYYY-MM-DD HH:mm:ss"
              style="width: 100%"
            />
          </el-form-item>

          <el-form-item label="备注" prop="remark" class="span-2">
            <el-input
              v-model="form.remark"
              type="textarea"
              :rows="3"
              maxlength="255"
              show-word-limit
              placeholder="补充说明（选填）"
            />
          </el-form-item>
        </div>
      </el-form>

      <template #footer>
        <el-button @click="dialogVisible = false">取消</el-button>
        <el-button type="primary" :loading="saving" @click="submit">保存</el-button>
      </template>
    </el-dialog>

    <!-- 详情抽屉 -->
    <el-drawer
      v-model="detailVisible"
      title="业务数据详情"
      size="620px"
      append-to-body
      destroy-on-close
      @closed="handleDrawerClosed"
    >
      <div v-loading="detailLoading" class="detail">
        <template v-if="detail">
          <header class="detail-hero">
            <div class="detail-hero__main">
              <p class="detail-hero__eyebrow">业务数据 #{{ detail.data_id }}</p>
              <h2>{{ detail.project_name || '未命名项目' }}</h2>
              <div class="detail-hero__tags">
                <el-tag size="small" type="info">{{ detail.task_name || '未关联任务' }}</el-tag>
                <el-tag size="small" type="success">{{ detail.responsible_college || '未填写学院' }}</el-tag>
                <span class="muted num">{{ detail.oa_report_no || '无 OA 报告号' }}</span>
              </div>
            </div>
            <div class="detail-hero__income">
              <span>实际收入</span>
              <strong class="money">{{ formatMoney(detail.actual_income) }}</strong>
            </div>
          </header>

          <section class="detail-metrics">
            <div class="detail-metric">
              <span>计划人数</span>
              <strong class="num">{{ formatInt(detail.plan_people) }}</strong>
            </div>
            <div class="detail-metric">
              <span>完成人数</span>
              <strong class="num">{{ formatInt(detail.completed_people) }}</strong>
              <small>完成率 {{ formatRate(detail.completed_people, detail.plan_people) }}</small>
            </div>
            <div class="detail-metric">
              <span>计划学时</span>
              <strong class="num">{{ formatHours(detail.plan_hours) }}</strong>
            </div>
            <div class="detail-metric">
              <span>完成学时</span>
              <strong class="num">{{ formatHours(detail.completed_hours) }}</strong>
              <small>完成率 {{ formatRate(detail.completed_hours, detail.plan_hours) }}</small>
            </div>
          </section>

          <section class="detail-section">
            <h3 class="detail-section__title">基础信息</h3>
            <div class="detail-grid">
              <div class="detail-item">
                <span>所属任务</span>
                <b>{{ detail.task_name || '—' }}</b>
              </div>
              <div class="detail-item">
                <span>运营计划</span>
                <b>{{ detail.operation_name || '—' }}</b>
              </div>
              <div class="detail-item">
                <span>合作企业</span>
                <b>{{ detail.enterprise_name || '—' }}</b>
              </div>
              <div class="detail-item">
                <span>责任人</span>
                <b>{{ detail.responsible_person || '—' }}</b>
              </div>
              <div class="detail-item">
                <span>责任学院</span>
                <b>{{ detail.responsible_college || '—' }}</b>
              </div>
              <div class="detail-item">
                <span>运营周期</span>
                <b class="num">{{ formatDate(detail.start_time) }} ~ {{ formatDate(detail.end_time) }}</b>
              </div>
              <div class="detail-item">
                <span>预期收入</span>
                <b class="money">{{ formatMoney(detail.expected_income) }}</b>
              </div>
              <div class="detail-item">
                <span>收入达成率</span>
                <b>{{ formatRate(detail.actual_income, detail.expected_income) }}</b>
              </div>
              <div class="detail-item span-2">
                <span>备注</span>
                <b>{{ detail.remark || '—' }}</b>
              </div>
            </div>
          </section>

          <section class="detail-section">
            <h3 class="detail-section__title">
              ZIP 附件
              <small v-if="detail.attachment" class="muted">已上传</small>
            </h3>

            <div v-if="detail.attachment" class="attachment-card">
              <div class="attachment-card__main">
                <span class="attachment-card__icon"><el-icon><FolderOpened /></el-icon></span>
                <div class="attachment-card__meta">
                  <b>业务数据附件.zip</b>
                  <small class="muted">{{ detail.attachment }}</small>
                </div>
              </div>
              <div class="attachment-card__actions">
                <el-button size="small" type="primary" plain @click="downloadCurrentAttachment">
                  <el-icon><Download /></el-icon>下载
                </el-button>
                <el-button size="small" type="danger" plain :loading="attachmentRemoving" @click="handleRemoveAttachment">
                  <el-icon><Delete /></el-icon>删除
                </el-button>
              </div>
            </div>

            <el-upload
              class="zip-uploader"
              drag
              accept=".zip,application/zip,application/x-zip-compressed"
              :show-file-list="false"
              :disabled="uploading"
              :before-upload="beforeAttachmentUpload"
              :http-request="handleAttachmentUpload"
            >
              <el-icon class="zip-uploader__icon"><UploadFilled /></el-icon>
              <div class="zip-uploader__text">将 ZIP 压缩包拖到此处，或<em>点击选择</em></div>
              <div class="zip-uploader__tip">
                仅支持 .zip 文件，单个文件不超过 50MB{{ detail.attachment ? '，上传后将覆盖当前附件' : '' }}
              </div>
            </el-upload>

            <div v-if="uploading" class="zip-progress">
              <el-progress :percentage="uploadPercent" :stroke-width="6" :show-text="false" />
              <span class="muted">正在上传 {{ uploadPercent }}%</span>
            </div>
          </section>
        </template>

        <EmptyState
          v-else-if="!detailLoading"
          icon="Document"
          title="暂无详情"
          description="该条业务数据可能已被删除，请刷新列表后重试。"
        />
      </div>

      <template #footer>
        <el-button @click="detailVisible = false">关闭</el-button>
        <el-button v-if="detail" type="primary" @click="editFromDetail">
          <el-icon><Edit /></el-icon>编辑该数据
        </el-button>
      </template>
    </el-drawer>
  </div>
</template>

<script setup>
import { computed, nextTick, onMounted, reactive, ref } from 'vue';
import { ElMessage, ElMessageBox } from 'element-plus';
import { collegeApi, dataApi, enterpriseApi, metaApi } from '../api';
import { useAuthStore } from '../store/auth';
import { formatDate, formatHours, formatInt, formatMoney, formatRate } from '../utils/format';
import EmptyState from '../components/EmptyState.vue';

const MAX_ATTACHMENT_SIZE = 50 * 1024 * 1024;

const auth = useAuthStore();

/* ------------------------------ 列表状态 ------------------------------ */
const loading = ref(true);
const list = ref([]);
const total = ref(0);
const page = ref(1);
const pageSize = ref(10);
const selection = ref([]);
const tableRef = ref(null);

const filters = reactive({
  keyword: '',
  college_id: null,
  task_id: null,
  operation_id: null,
  dateRange: []
});

const summary = computed(() =>
  list.value.reduce(
    (acc, row) => {
      acc.plan_people += Number(row.plan_people) || 0;
      acc.completed_people += Number(row.completed_people) || 0;
      acc.plan_hours += Number(row.plan_hours) || 0;
      acc.completed_hours += Number(row.completed_hours) || 0;
      acc.expected_income += Number(row.expected_income) || 0;
      acc.actual_income += Number(row.actual_income) || 0;
      return acc;
    },
    { plan_people: 0, completed_people: 0, plan_hours: 0, completed_hours: 0, expected_income: 0, actual_income: 0 }
  )
);

/* ------------------------------ 下拉选项 ------------------------------ */
const options = reactive({ colleges: [], tasks: [], operations: [], users: [] });
const optionsLoaded = ref(false);
const collegeOptions = ref([]);

const filterOperationOptions = computed(() => {
  const all = options.operations || [];
  if (!filters.task_id) return all;
  return all.filter((operation) => Number(operation.task_id) === Number(filters.task_id));
});

const personOptions = computed(() => {
  const rows = (options.users || []).map((user) => ({
    value: user.user_name,
    label: user.permission === '管理员' ? `${user.user_name}（管理员）` : user.user_name
  }));
  // 二级学院账号在 /meta/options 中可能拿不到本学院用户，兜底提供本账号
  if (!auth.isAdmin && auth.displayName && !rows.some((item) => item.value === auth.displayName)) {
    rows.unshift({ value: auth.displayName, label: `${auth.displayName}（本账号）` });
  }
  if (form.responsible_person && !rows.some((item) => item.value === form.responsible_person)) {
    rows.push({ value: form.responsible_person, label: form.responsible_person });
  }
  return rows;
});

function operationLabel(operation) {
  if (!operation) return '';
  return operation.task_name ? `${operation.operation_name}（${operation.task_name}）` : operation.operation_name;
}

async function loadOptions() {
  if (optionsLoaded.value) return;
  try {
    const data = await metaApi.options();
    options.colleges = data?.colleges || [];
    options.tasks = data?.tasks || [];
    options.operations = data?.operations || [];
    options.users = data?.users || [];
    optionsLoaded.value = true;
  } catch (_) {
    /* 错误已由拦截器提示 */
  }
}

async function loadColleges() {
  try {
    const data = await collegeApi.list();
    collegeOptions.value = Array.isArray(data) ? data : [];
  } catch (_) {
    collegeOptions.value = [];
  }
}

/* ------------------------------ 企业下拉（可搜索） ------------------------------ */
const enterprises = ref([]);
const enterpriseLoading = ref(false);
const selectedEnterpriseFallback = ref(null);

function mergeEnterpriseOption(option) {
  if (!option?.enterprise_id) return;
  if (enterprises.value.some((item) => Number(item.enterprise_id) === Number(option.enterprise_id))) return;
  enterprises.value = [option, ...enterprises.value];
}

async function searchEnterprises(keyword) {
  enterpriseLoading.value = true;
  try {
    const data = await enterpriseApi.list({ page: 1, pageSize: 100, keyword: keyword || undefined });
    enterprises.value = data?.list || [];
  } catch (_) {
    enterprises.value = [];
  } finally {
    enterpriseLoading.value = false;
    mergeEnterpriseOption(selectedEnterpriseFallback.value);
  }
}

function handleEnterpriseSearch(keyword) {
  searchEnterprises(keyword);
}

/* ------------------------------ 列表查询 ------------------------------ */
async function load() {
  loading.value = true;
  try {
    const params = { page: page.value, pageSize: pageSize.value };
    const keyword = filters.keyword.trim();
    if (keyword) params.keyword = keyword;
    if (auth.isAdmin && filters.college_id) params.college_id = filters.college_id;
    if (filters.task_id) params.task_id = filters.task_id;
    if (filters.operation_id) params.operation_id = filters.operation_id;
    if (Array.isArray(filters.dateRange) && filters.dateRange.length === 2) {
      params.start = filters.dateRange[0];
      params.end = `${filters.dateRange[1]} 23:59:59`;
    }
    const data = await dataApi.list(params);
    list.value = data?.list || [];
    total.value = Number(data?.total) || 0;
  } catch (_) {
    list.value = [];
    total.value = 0;
  } finally {
    loading.value = false;
  }
  // 删除后页码越界时回退一页
  if (!list.value.length && total.value > 0 && page.value > 1) {
    page.value -= 1;
    await load();
  }
}

function handleSearch() {
  page.value = 1;
  load();
}

function handleReset() {
  Object.assign(filters, { keyword: '', college_id: null, task_id: null, operation_id: null, dateRange: [] });
  page.value = 1;
  tableRef.value?.clearSelection();
  selection.value = [];
  load();
}

function handleTaskFilterChange() {
  if (
    filters.operation_id &&
    !filterOperationOptions.value.some((operation) => Number(operation.operation_id) === Number(filters.operation_id))
  ) {
    filters.operation_id = null;
  }
  handleSearch();
}

function handleOperationFilterChange() {
  handleSearch();
}

function handleSelectionChange(rows) {
  selection.value = rows;
}

/* ------------------------------ 新增 / 编辑 ------------------------------ */
const dialogVisible = ref(false);
const editing = ref(null);
const saving = ref(false);
const formRef = ref(null);

function emptyForm() {
  return {
    operation_id: null,
    project_name: '',
    enterprise_id: null,
    responsible_college: '',
    responsible_person: '',
    plan_people: null,
    plan_hours: null,
    expected_income: null,
    completed_people: null,
    completed_hours: null,
    actual_income: null,
    start_time: '',
    end_time: '',
    oa_report_no: '',
    remark: ''
  };
}

const form = reactive(emptyForm());

function toNumberOrNull(value) {
  if (value === null || value === undefined || value === '') return null;
  const num = Number(value);
  return Number.isFinite(num) ? num : null;
}

function nonNegativeValidator(label) {
  return (rule, value, callback) => {
    if (value === null || value === undefined || value === '') return callback();
    const num = Number(value);
    if (!Number.isFinite(num) || num < 0) return callback(new Error(`${label}不能为负数`));
    callback();
  };
}

function validateResponsibleCollege(rule, value, callback) {
  if (!auth.isAdmin) return callback();
  if (!value) return callback(new Error('请选择责任学院'));
  callback();
}

function validateEndTime(rule, value, callback) {
  if (form.start_time && value && value < form.start_time) {
    return callback(new Error('结束时间不能早于起始时间'));
  }
  callback();
}

const rules = {
  operation_id: [{ required: true, message: '请选择任务运营计划', trigger: 'change' }],
  project_name: [
    { required: true, message: '请输入项目名称', trigger: 'blur' },
    { max: 100, message: '项目名称不能超过 100 个字符', trigger: 'blur' }
  ],
  responsible_college: [{ validator: validateResponsibleCollege, trigger: 'change' }],
  plan_people: [{ validator: nonNegativeValidator('计划人数'), trigger: 'blur' }],
  plan_hours: [{ validator: nonNegativeValidator('计划学时'), trigger: 'blur' }],
  expected_income: [{ validator: nonNegativeValidator('预期收入'), trigger: 'blur' }],
  completed_people: [{ validator: nonNegativeValidator('已完成人数'), trigger: 'blur' }],
  completed_hours: [{ validator: nonNegativeValidator('已完成学时'), trigger: 'blur' }],
  actual_income: [{ validator: nonNegativeValidator('实际收入'), trigger: 'blur' }],
  end_time: [{ validator: validateEndTime, trigger: 'change' }]
};

function openCreate() {
  editing.value = null;
  selectedEnterpriseFallback.value = null;
  Object.assign(form, emptyForm());
  dialogVisible.value = true;
  loadOptions();
  searchEnterprises('');
  nextTick(() => formRef.value?.clearValidate());
}

function openEdit(row) {
  editing.value = row;
  selectedEnterpriseFallback.value = row.enterprise_id
    ? { enterprise_id: row.enterprise_id, name: row.enterprise_name || `企业 #${row.enterprise_id}` }
    : null;
  Object.assign(form, emptyForm(), {
    operation_id: row.operation_id ?? null,
    project_name: row.project_name || '',
    enterprise_id: row.enterprise_id ?? null,
    responsible_college: row.responsible_college || '',
    responsible_person: row.responsible_person || '',
    plan_people: row.plan_people ?? null,
    plan_hours: row.plan_hours ?? null,
    expected_income: row.expected_income ?? null,
    completed_people: row.completed_people ?? null,
    completed_hours: row.completed_hours ?? null,
    actual_income: row.actual_income ?? null,
    start_time: row.start_time || '',
    end_time: row.end_time || '',
    oa_report_no: row.oa_report_no || '',
    remark: row.remark || ''
  });
  dialogVisible.value = true;
  loadOptions();
  searchEnterprises('');
  nextTick(() => formRef.value?.clearValidate());
}

async function submit() {
  if (!formRef.value) return;
  try {
    await formRef.value.validate();
  } catch (_) {
    return;
  }

  const payload = {
    operation_id: form.operation_id,
    project_name: form.project_name.trim(),
    enterprise_id: form.enterprise_id || null,
    responsible_person: form.responsible_person || null,
    plan_people: toNumberOrNull(form.plan_people),
    plan_hours: toNumberOrNull(form.plan_hours),
    expected_income: toNumberOrNull(form.expected_income),
    completed_people: toNumberOrNull(form.completed_people),
    completed_hours: toNumberOrNull(form.completed_hours),
    actual_income: toNumberOrNull(form.actual_income),
    start_time: form.start_time || null,
    end_time: form.end_time || null,
    oa_report_no: form.oa_report_no.trim() || null,
    remark: form.remark.trim() || null
  };
  // 二级学院身份不提交责任学院，后端强制为本学院
  if (auth.isAdmin) payload.responsible_college = form.responsible_college || null;

  saving.value = true;
  try {
    if (editing.value) {
      await dataApi.update(editing.value.data_id, payload);
      ElMessage.success('业务数据已更新');
    } else {
      await dataApi.create(payload);
      ElMessage.success('业务数据创建成功');
      page.value = 1;
    }
    dialogVisible.value = false;
    load();
  } catch (_) {
    /* 错误已由拦截器提示 */
  } finally {
    saving.value = false;
  }
}

/* ------------------------------ 删除 ------------------------------ */
async function handleDelete(row) {
  try {
    await ElMessageBox.confirm(
      `确定删除「${row.project_name || '该条业务数据'}」吗？附件会一并删除且不可恢复。`,
      '删除确认',
      { type: 'warning', confirmButtonText: '确认删除', cancelButtonText: '取消' }
    );
  } catch (_) {
    return;
  }
  try {
    await dataApi.remove(row.data_id);
    ElMessage.success('业务数据已删除');
    if (detailVisible.value && detail.value?.data_id === row.data_id) detailVisible.value = false;
    if (list.value.length === 1 && page.value > 1) page.value -= 1;
    load();
  } catch (_) {
    /* 错误已由拦截器提示 */
  }
}

async function handleBatchDelete() {
  const rows = selection.value;
  if (!rows.length) {
    ElMessage.warning('请先勾选要删除的业务数据');
    return;
  }
  try {
    await ElMessageBox.confirm(
      `确定删除选中的 ${rows.length} 条业务数据吗？附件会一并删除且不可恢复。`,
      '批量删除确认',
      { type: 'warning', confirmButtonText: '确认删除', cancelButtonText: '取消' }
    );
  } catch (_) {
    return;
  }
  const ids = rows.map((row) => row.data_id);
  const clearingPage = ids.length >= list.value.length;
  try {
    await dataApi.batchRemove(ids);
    ElMessage.success(`已删除 ${ids.length} 条业务数据`);
    selection.value = [];
    tableRef.value?.clearSelection();
    if (clearingPage && page.value > 1) page.value -= 1;
    load();
  } catch (_) {
    /* 错误已由拦截器提示 */
  }
}

/* ------------------------------ 详情 / 附件 ------------------------------ */
const detailVisible = ref(false);
const detailLoading = ref(false);
const detail = ref(null);
const uploading = ref(false);
const uploadPercent = ref(0);
const attachmentRemoving = ref(false);

async function openDetail(row) {
  detailVisible.value = true;
  detail.value = null;
  detailLoading.value = true;
  try {
    detail.value = await dataApi.detail(row.data_id);
  } catch (_) {
    detail.value = null;
  } finally {
    detailLoading.value = false;
  }
}

async function refreshDetail() {
  if (!detail.value) return;
  try {
    detail.value = await dataApi.detail(detail.value.data_id);
  } catch (_) {
    /* 错误已由拦截器提示 */
  }
}

function handleDrawerClosed() {
  detail.value = null;
  uploadPercent.value = 0;
  uploading.value = false;
}

function editFromDetail() {
  const row = detail.value;
  if (!row) return;
  detailVisible.value = false;
  openEdit(row);
}

async function downloadAttachment(row) {
  try {
    await dataApi.downloadAttachment(row.data_id, `${row.project_name || '业务数据'}-附件.zip`);
  } catch (_) {
    /* 错误已由拦截器提示 */
  }
}

function downloadCurrentAttachment() {
  if (detail.value) downloadAttachment(detail.value);
}

function beforeAttachmentUpload(file) {
  if (!/\.zip$/i.test(file.name || '')) {
    ElMessage.error('附件只允许上传 ZIP 压缩包（.zip）');
    return false;
  }
  if (file.size > MAX_ATTACHMENT_SIZE) {
    ElMessage.error('附件大小不能超过 50MB');
    return false;
  }
  return true;
}

async function handleAttachmentUpload(uploadOptions) {
  const dataId = detail.value?.data_id;
  if (!dataId) return;
  uploading.value = true;
  uploadPercent.value = 0;
  try {
    await dataApi.uploadAttachment(dataId, uploadOptions.file, (event) => {
      if (event?.total) {
        uploadPercent.value = Math.min(99, Math.round((event.loaded / event.total) * 100));
      }
    });
    uploadPercent.value = 100;
    ElMessage.success('附件上传成功');
    await refreshDetail();
    load();
    uploadOptions.onSuccess?.({ attachment: detail.value?.attachment });
  } catch (error) {
    uploadOptions.onError?.(error);
  } finally {
    uploading.value = false;
    setTimeout(() => {
      uploadPercent.value = 0;
    }, 600);
  }
}

async function handleRemoveAttachment() {
  if (!detail.value?.data_id) return;
  try {
    await ElMessageBox.confirm('确定删除该业务数据的 ZIP 附件吗？删除后不可恢复。', '删除附件', {
      type: 'warning',
      confirmButtonText: '确认删除',
      cancelButtonText: '取消'
    });
  } catch (_) {
    return;
  }
  attachmentRemoving.value = true;
  try {
    await dataApi.removeAttachment(detail.value.data_id);
    ElMessage.success('附件已删除');
    await refreshDetail();
    load();
  } catch (_) {
    /* 错误已由拦截器提示 */
  } finally {
    attachmentRemoving.value = false;
  }
}

/* ------------------------------ 初始化 ------------------------------ */
onMounted(() => {
  load();
  loadOptions();
  if (auth.isAdmin) loadColleges();
});
</script>

<style scoped>
.data-manage {
  display: flex;
  flex-direction: column;
  gap: 18px;
}

/* --------------------------------- 汇总条 --------------------------------- */
.summary-strip__selected {
  color: var(--pc-accent-deep);
  font-weight: 600;
}

.summary-strip__hint {
  margin-left: auto;
  font-size: 12px;
  color: var(--pc-faint);
}

/* --------------------------------- 表格 --------------------------------- */
.project-cell {
  display: flex;
  flex-direction: column;
  gap: 1px;
  line-height: 1.45;
}

.project-cell__meta {
  font-size: 11.5px;
  color: var(--pc-faint);
  display: inline-flex;
  align-items: center;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.dual {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 1px;
  line-height: 1.45;
}

.dual--left {
  align-items: flex-start;
}

.row-actions {
  display: flex;
  align-items: center;
  gap: 12px;
  white-space: nowrap;
}

/* --------------------------------- 表单 --------------------------------- */
.w-full {
  width: 100%;
}

/* --------------------------------- 详情抽屉 --------------------------------- */
.detail {
  min-height: 260px;
  padding-bottom: 8px;
}

.detail-hero {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 18px;
  padding: 18px 20px;
  border-radius: var(--pc-radius);
  background: linear-gradient(120deg, rgba(18, 184, 166, 0.1), rgba(18, 184, 166, 0.02));
  border: 1px solid var(--pc-line-soft);
}

.detail-hero__main {
  min-width: 0;
}

.detail-hero__eyebrow {
  font-size: 11.5px;
  font-weight: 600;
  letter-spacing: 1.2px;
  color: var(--pc-accent-strong);
  margin-bottom: 6px;
}

.detail-hero h2 {
  font-size: 18px;
  font-weight: 700;
  line-height: 1.4;
  color: var(--pc-ink-900);
  letter-spacing: -0.3px;
}

.detail-hero__tags {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
  margin-top: 10px;
  font-size: 12px;
}

.detail-hero__income {
  flex: none;
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 2px;
}

.detail-hero__income span {
  font-size: 11px;
  color: var(--pc-muted);
}

.detail-hero__income strong {
  font-size: 18px;
  font-weight: 700;
  color: var(--pc-accent-deep);
}

.detail-metrics {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 10px;
  margin: 14px 0 4px;
}

.detail-metric {
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding: 12px 14px;
  border: 1px solid var(--pc-line-soft);
  border-radius: var(--pc-radius-sm);
  background: var(--pc-card-sub);
}

.detail-metric span {
  font-size: 11.5px;
  color: var(--pc-muted);
}

.detail-metric strong {
  font-size: 18px;
  font-weight: 700;
  color: var(--pc-ink-900);
  letter-spacing: -0.4px;
}

.detail-metric small {
  font-size: 11px;
  color: var(--pc-faint);
}

.detail-section {
  margin-top: 22px;
}

.detail-section__title {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 13.5px;
  font-weight: 650;
  color: var(--pc-ink-900);
  margin-bottom: 10px;
}

.detail-section__title::before {
  content: '';
  width: 3px;
  height: 13px;
  border-radius: 3px;
  background: linear-gradient(180deg, var(--pc-accent), var(--pc-accent-deep));
}

.detail-section__title small {
  font-weight: 500;
  font-size: 11.5px;
}

.detail-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px 18px;
  padding: 14px 16px;
  border: 1px solid var(--pc-line-soft);
  border-radius: var(--pc-radius-sm);
}

.detail-item {
  display: flex;
  flex-direction: column;
  gap: 1px;
  min-width: 0;
}

.detail-item span {
  font-size: 11.5px;
  color: var(--pc-muted);
}

.detail-item b {
  font-size: 13px;
  font-weight: 550;
  color: var(--pc-ink-900);
  overflow-wrap: anywhere;
}

.detail-item.span-2 {
  grid-column: span 2;
}

/* --------------------------------- 附件 --------------------------------- */
.attachment-card {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 14px;
  flex-wrap: wrap;
  padding: 12px 14px;
  border: 1px solid var(--pc-line-soft);
  border-radius: var(--pc-radius-sm);
  background: var(--pc-card-sub);
  margin-bottom: 12px;
}

.attachment-card__main {
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
}

.attachment-card__icon {
  flex: none;
  width: 36px;
  height: 36px;
  display: grid;
  place-items: center;
  border-radius: 10px;
  background: var(--pc-accent-soft);
  color: var(--pc-accent-strong);
  font-size: 17px;
}

.attachment-card__meta {
  display: flex;
  flex-direction: column;
  gap: 1px;
  min-width: 0;
}

.attachment-card__meta b {
  font-size: 13px;
  color: var(--pc-ink-900);
}

.attachment-card__meta small {
  font-size: 11px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.attachment-card__actions {
  display: flex;
  align-items: center;
  gap: 8px;
}

.zip-uploader {
  width: 100%;
}

.zip-uploader :deep(.el-upload) {
  width: 100%;
}

.zip-uploader :deep(.el-upload-dragger) {
  width: 100%;
  padding: 20px 16px;
  border-radius: var(--pc-radius-sm);
  border: 1px dashed var(--pc-line);
  background: var(--pc-card-sub);
  transition: border-color 0.2s ease, background 0.2s ease;
}

.zip-uploader :deep(.el-upload-dragger:hover) {
  border-color: var(--pc-accent);
  background: var(--pc-accent-soft);
}

.zip-uploader__icon {
  font-size: 26px;
  color: var(--pc-accent-strong);
}

.zip-uploader__text {
  font-size: 13px;
  color: var(--pc-text-2);
  margin-top: 6px;
}

.zip-uploader__text em {
  font-style: normal;
  color: var(--pc-accent-strong);
  font-weight: 600;
}

.zip-uploader__tip {
  font-size: 11.5px;
  color: var(--pc-faint);
  margin-top: 4px;
}

.zip-progress {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-top: 10px;
}

.zip-progress :deep(.el-progress) {
  flex: 1;
}

.zip-progress span {
  font-size: 11.5px;
  white-space: nowrap;
}

/* --------------------------------- 响应式 --------------------------------- */
@media (max-width: 900px) {
  .summary-strip__hint {
    margin-left: 0;
  }

  .detail-metrics {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .detail-grid {
    grid-template-columns: minmax(0, 1fr);
  }

  .detail-item.span-2 {
    grid-column: span 1;
  }
}
</style>
