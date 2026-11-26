<template>
  <div class="page">
    <div class="data-card">
      <!-- 工具栏 -->
      <div class="toolbar">
        <div class="toolbar__left">
          <el-input
            v-model="filters.keyword"
            placeholder="搜索企业名称 / 信用代码 / 联系人"
            clearable
            style="width: 280px"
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
            style="width: 180px"
            @change="handleSearch"
          >
            <el-option
              v-for="college in colleges"
              :key="college.college_id"
              :label="college.college_name"
              :value="college.college_id"
            />
          </el-select>
          <el-button @click="handleSearch">查询</el-button>
          <el-button text @click="handleReset">重置</el-button>
        </div>
        <div class="toolbar__right">
          <el-button type="primary" @click="openCreate">
            <el-icon><Plus /></el-icon>新增企业
          </el-button>
        </div>
      </div>

      <!-- 概览条 -->
      <div class="summary-strip">
        <span>共 <b>{{ formatInt(total) }}</b> 家企业</span>
        <span v-if="filters.keyword" class="summary-strip__filter">
          关键词：<b>{{ filters.keyword }}</b>
        </span>
        <span v-if="auth.isAdmin && activeCollegeName" class="summary-strip__filter">
          责任学院：<b>{{ activeCollegeName }}</b>
        </span>
        <span class="summary-strip__hint muted">
          <el-icon><School /></el-icon>
          {{ auth.isAdmin ? '管理员可查看和维护全部企业档案' : `仅展示「${auth.collegeName || '未绑定学院'}」负责的企业，新增自动归属本学院` }}
        </span>
      </div>

      <!-- 企业档案卡片网格 -->
      <div v-loading="loading" class="ent-grid-wrap">
        <div v-if="list.length" class="ent-grid">
          <article
            v-for="(row, index) in list"
            :key="row.enterprise_id"
            class="ent-card"
            @click="openDetail(row)"
          >
            <header class="ent-card__head">
              <span class="ent-card__avatar" :class="`ent-card__avatar--${index % 5}`">
                {{ (row.name || '?').slice(0, 1) }}
              </span>
              <div class="ent-card__titles">
                <h3 :title="row.name">{{ row.name || '未命名企业' }}</h3>
                <span class="ent-card__code num">{{ row.credit_code || '暂无统一社会信用代码' }}</span>
              </div>
              <el-tag v-if="auth.isAdmin" size="small" :type="row.college_name ? 'info' : 'warning'">
                {{ row.college_name || '未归属学院' }}
              </el-tag>
            </header>

            <dl class="ent-meta">
              <div class="ent-meta__row">
                <dt><el-icon><User /></el-icon></dt>
                <dd :class="{ 'is-empty': !row.contact_person }">{{ row.contact_person || '未填写联系人' }}</dd>
              </div>
              <div class="ent-meta__row">
                <dt><el-icon><Phone /></el-icon></dt>
                <dd class="num" :class="{ 'is-empty': !row.contact_phone }">{{ row.contact_phone || '未填写联系电话' }}</dd>
              </div>
              <div class="ent-meta__row">
                <dt><el-icon><Location /></el-icon></dt>
                <dd :title="addressOf(row)" :class="{ 'is-empty': !addressOf(row) }">{{ addressOf(row) }}</dd>
              </div>
            </dl>

            <div class="ent-card__files">
              <span class="file-chip" :class="{ 'is-empty': !row.business_license }" :title="row.business_license || '未登记营业执照'">
                <el-icon><Document /></el-icon>
                <span>{{ row.business_license || '营业执照未登记' }}</span>
              </span>
              <span class="file-chip" :class="{ 'is-empty': !row.credit_report }" :title="row.credit_report || '未登记信用报告'">
                <el-icon><Tickets /></el-icon>
                <span>{{ row.credit_report || '信用报告未登记' }}</span>
              </span>
            </div>

            <footer class="ent-card__actions">
              <button class="link-btn" type="button" @click.stop="openDetail(row)">
                <el-icon><View /></el-icon>详情
              </button>
              <button class="link-btn" type="button" @click.stop="openEdit(row)">
                <el-icon><Edit /></el-icon>编辑
              </button>
              <button class="link-btn link-btn--danger" type="button" @click.stop="handleDelete(row)">
                <el-icon><Delete /></el-icon>删除
              </button>
            </footer>
          </article>
        </div>

        <div v-else-if="!loading" class="ent-empty">
          <EmptyState
            :icon="hasFilters ? 'Search' : 'OfficeBuilding'"
            :title="hasFilters ? '没有匹配的企业' : '还没有企业档案'"
            :description="
              hasFilters
                ? '尝试更换关键词或责任学院筛选，也可以重置后重新查询。'
                : '点击右上角“新增企业”录入第一份合作企业档案。'
            "
          >
            <template #action>
              <el-button v-if="hasFilters" @click="handleReset">
                <el-icon><Refresh /></el-icon>重置筛选
              </el-button>
              <el-button v-else type="primary" @click="openCreate">
                <el-icon><Plus /></el-icon>新增企业
              </el-button>
            </template>
          </EmptyState>
        </div>
      </div>

      <!-- 分页 -->
      <div v-if="total > 0" class="pagination-bar">
        <span class="muted">共 {{ formatInt(total) }} 条</span>
        <el-pagination
          v-model:current-page="page"
          v-model:page-size="pageSize"
          :total="total"
          :page-sizes="[8, 12, 24, 48]"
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
      :title="editingId ? '编辑企业档案' : '新增企业'"
      width="720px"
      destroy-on-close
      @closed="handleDialogClosed"
    >
      <p v-if="!auth.isAdmin && !editingId" class="form-tip">
        二级学院账号新增的企业将自动归属到「{{ auth.collegeName || '本学院' }}」名下。
      </p>
      <el-form ref="formRef" :model="form" :rules="rules" label-width="112px">
        <div class="form-grid">
          <el-form-item label="企业名称" prop="name" class="span-2">
            <el-input v-model="form.name" maxlength="100" show-word-limit placeholder="请输入企业全称" />
          </el-form-item>

          <el-form-item label="信用代码" prop="credit_code">
            <el-input v-model="form.credit_code" maxlength="20" show-word-limit placeholder="统一社会信用代码（≤20 字符）" />
          </el-form-item>

          <el-form-item v-if="auth.isAdmin" label="责任学院" prop="responsible_college">
            <el-select v-model="form.responsible_college" placeholder="请选择责任学院" filterable style="width: 100%">
              <el-option
                v-for="college in colleges"
                :key="college.college_id"
                :label="college.college_name"
                :value="college.college_id"
              />
            </el-select>
          </el-form-item>

          <el-form-item label="企业联系人" prop="contact_person">
            <el-input v-model="form.contact_person" maxlength="50" show-word-limit placeholder="联系人姓名" />
          </el-form-item>

          <el-form-item label="企业电话" prop="contact_phone">
            <el-input v-model="form.contact_phone" maxlength="20" show-word-limit placeholder="固话或手机号" />
          </el-form-item>

          <el-form-item label="地址—省" prop="province">
            <el-select v-model="form.province" placeholder="请选择省份" filterable clearable style="width: 100%">
              <el-option v-for="province in provinceOptions" :key="province" :label="province" :value="province" />
            </el-select>
          </el-form-item>

          <el-form-item label="地址—市" prop="city">
            <el-input v-model="form.city" maxlength="20" placeholder="如：南京市" />
          </el-form-item>

          <el-form-item label="详细地址" prop="detail_address" class="span-2">
            <el-input
              v-model="form.detail_address"
              type="textarea"
              :rows="2"
              maxlength="200"
              show-word-limit
              placeholder="街道、楼栋、门牌号等详细地址"
            />
          </el-form-item>

          <el-form-item label="营业执照" prop="business_license">
            <el-input v-model="form.business_license" maxlength="100" show-word-limit placeholder="营业执照文件名 / 编号" />
          </el-form-item>

          <el-form-item label="信用报告" prop="credit_report">
            <el-input v-model="form.credit_report" maxlength="100" show-word-limit placeholder="信用报告文件名 / 编号" />
          </el-form-item>
        </div>
      </el-form>
      <template #footer>
        <el-button @click="dialogVisible = false">取消</el-button>
        <el-button type="primary" :loading="saving" @click="submit">
          {{ editingId ? '保存修改' : '创建企业' }}
        </el-button>
      </template>
    </el-dialog>

    <!-- 企业档案详情抽屉 -->
    <el-drawer v-model="detailVisible" title="企业档案详情" size="520px" destroy-on-close>
      <div v-loading="detailLoading" class="detail">
        <template v-if="detail">
          <div class="detail__hero">
            <span class="detail__avatar">{{ (detail.name || '?').slice(0, 1) }}</span>
            <div class="detail__titles">
              <h3>{{ detail.name || '未命名企业' }}</h3>
              <p class="num muted">{{ detail.credit_code || '暂无统一社会信用代码' }}</p>
            </div>
            <el-tag v-if="auth.isAdmin" size="small" type="info">
              {{ detail.college_name || '未归属学院' }}
            </el-tag>
          </div>

          <el-descriptions :column="1" border size="small" class="detail__desc">
            <el-descriptions-item label="企业联系人">{{ detail.contact_person || '—' }}</el-descriptions-item>
            <el-descriptions-item label="企业电话">
              <span class="num">{{ detail.contact_phone || '—' }}</span>
            </el-descriptions-item>
            <el-descriptions-item label="所在地区">
              {{ [detail.province, detail.city].filter(Boolean).join(' / ') || '—' }}
            </el-descriptions-item>
            <el-descriptions-item label="详细地址">{{ detail.detail_address || '—' }}</el-descriptions-item>
            <el-descriptions-item v-if="auth.isAdmin" label="责任学院">{{ detail.college_name || '—' }}</el-descriptions-item>
            <el-descriptions-item label="营业执照">{{ detail.business_license || '未登记' }}</el-descriptions-item>
            <el-descriptions-item label="信用报告">{{ detail.credit_report || '未登记' }}</el-descriptions-item>
          </el-descriptions>

          <div class="detail__note muted">
            <el-icon><InfoFilled /></el-icon>
            营业执照与信用报告在本系统中以登记文本形式保存，如需更新请在编辑弹窗中维护。
          </div>
        </template>
        <EmptyState v-else-if="!detailLoading" icon="OfficeBuilding" title="未找到企业档案" />
      </div>
      <template #footer>
        <el-button @click="detailVisible = false">关闭</el-button>
        <el-button v-if="detail" type="primary" @click="editFromDetail">
          <el-icon><Edit /></el-icon>编辑档案
        </el-button>
      </template>
    </el-drawer>
  </div>
</template>

<script setup>
import { computed, nextTick, onMounted, reactive, ref } from 'vue';
import { ElMessage, ElMessageBox } from 'element-plus';
import { collegeApi, enterpriseApi } from '../api';
import { useAuthStore } from '../store/auth';
import { formatInt } from '../utils/format';
import EmptyState from '../components/EmptyState.vue';

const auth = useAuthStore();

const PROVINCES = [
  '北京市', '天津市', '河北省', '山西省', '内蒙古自治区',
  '辽宁省', '吉林省', '黑龙江省', '上海市', '江苏省',
  '浙江省', '安徽省', '福建省', '江西省', '山东省',
  '河南省', '湖北省', '湖南省', '广东省', '广西壮族自治区',
  '海南省', '重庆市', '四川省', '贵州省', '云南省',
  '西藏自治区', '陕西省', '甘肃省', '青海省', '宁夏回族自治区',
  '新疆维吾尔自治区', '香港特别行政区', '澳门特别行政区', '台湾省'
];

const loading = ref(false);
const list = ref([]);
const total = ref(0);
const page = ref(1);
const pageSize = ref(12);

const filters = reactive({ keyword: '', college_id: '' });
const colleges = ref([]);

const dialogVisible = ref(false);
const saving = ref(false);
const editingId = ref(null);
const formRef = ref(null);
const form = reactive(emptyForm());

const detailVisible = ref(false);
const detailLoading = ref(false);
const detail = ref(null);

const hasFilters = computed(() => Boolean(filters.keyword.trim()) || Boolean(auth.isAdmin && filters.college_id));
const activeCollegeName = computed(
  () => colleges.value.find((item) => item.college_id === filters.college_id)?.college_name || ''
);
const provinceOptions = computed(() =>
  form.province && !PROVINCES.includes(form.province) ? [form.province, ...PROVINCES] : PROVINCES
);

const baseRules = {
  name: [
    { required: true, message: '请输入企业名称', trigger: 'blur' },
    { max: 100, message: '企业名称不能超过 100 个字符', trigger: 'blur' }
  ],
  credit_code: [{ max: 20, message: '统一社会信用代码不能超过 20 个字符', trigger: 'blur' }],
  business_license: [{ max: 100, message: '营业执照不能超过 100 个字符', trigger: 'blur' }],
  credit_report: [{ max: 100, message: '信用报告不能超过 100 个字符', trigger: 'blur' }],
  contact_person: [{ max: 50, message: '企业联系人不能超过 50 个字符', trigger: 'blur' }],
  contact_phone: [{ max: 20, message: '企业电话不能超过 20 个字符', trigger: 'blur' }],
  province: [{ max: 20, message: '省份不能超过 20 个字符', trigger: 'change' }],
  city: [{ max: 20, message: '城市不能超过 20 个字符', trigger: 'blur' }],
  detail_address: [{ max: 200, message: '详细地址不能超过 200 个字符', trigger: 'blur' }]
};

const rules = computed(() =>
  auth.isAdmin
    ? {
        ...baseRules,
        responsible_college: [{ required: true, message: '请选择责任学院', trigger: 'change' }]
      }
    : baseRules
);

function emptyForm() {
  return {
    name: '',
    credit_code: '',
    business_license: '',
    credit_report: '',
    contact_person: '',
    contact_phone: '',
    province: '',
    city: '',
    detail_address: '',
    responsible_college: ''
  };
}

function addressOf(row) {
  if (!row) return '';
  const text = `${row.province || ''}${row.city || ''}${row.detail_address || ''}`;
  return text || '';
}

async function loadColleges() {
  if (!auth.isAdmin) return;
  try {
    const data = await collegeApi.list();
    colleges.value = Array.isArray(data) ? data : [];
  } catch (_) {
    colleges.value = [];
  }
}

async function load() {
  loading.value = true;
  try {
    const params = { page: page.value, pageSize: pageSize.value };
    if (filters.keyword.trim()) params.keyword = filters.keyword.trim();
    if (auth.isAdmin && filters.college_id) params.college_id = filters.college_id;
    const data = await enterpriseApi.list(params);
    list.value = data?.list || [];
    total.value = Number(data?.total) || 0;
    if (!list.value.length && total.value > 0 && page.value > 1) {
      page.value = 1;
      loading.value = false;
      return load();
    }
  } catch (_) {
    list.value = [];
    total.value = 0;
  } finally {
    loading.value = false;
  }
}

function handleSearch() {
  page.value = 1;
  load();
}

function handleReset() {
  filters.keyword = '';
  filters.college_id = '';
  page.value = 1;
  load();
}

function openCreate() {
  editingId.value = null;
  Object.assign(form, emptyForm());
  dialogVisible.value = true;
  nextTick(() => formRef.value?.clearValidate());
}

function openEdit(row) {
  if (!row) return;
  editingId.value = row.enterprise_id;
  Object.assign(form, emptyForm(), {
    name: row.name || '',
    credit_code: row.credit_code || '',
    business_license: row.business_license || '',
    credit_report: row.credit_report || '',
    contact_person: row.contact_person || '',
    contact_phone: row.contact_phone || '',
    province: row.province || '',
    city: row.city || '',
    detail_address: row.detail_address || '',
    responsible_college: row.responsible_college || ''
  });
  dialogVisible.value = true;
  nextTick(() => formRef.value?.clearValidate());
}

function handleDialogClosed() {
  formRef.value?.resetFields();
}

async function submit() {
  if (!formRef.value) return;
  try {
    await formRef.value.validate();
  } catch (_) {
    return;
  }
  const payload = {
    name: form.name.trim(),
    credit_code: form.credit_code.trim(),
    business_license: form.business_license.trim(),
    credit_report: form.credit_report.trim(),
    contact_person: form.contact_person.trim(),
    contact_phone: form.contact_phone.trim(),
    province: form.province || '',
    city: form.city.trim(),
    detail_address: form.detail_address.trim()
  };
  // 二级学院不传责任学院，由后端强制归属本学院
  if (auth.isAdmin) payload.responsible_college = form.responsible_college;

  saving.value = true;
  try {
    if (editingId.value) {
      await enterpriseApi.update(editingId.value, payload);
      ElMessage.success('企业档案已更新');
    } else {
      await enterpriseApi.create(payload);
      ElMessage.success('企业创建成功');
    }
    dialogVisible.value = false;
    await load();
  } catch (_) {
    /* 请求拦截器已统一提示 */
  } finally {
    saving.value = false;
  }
}

async function handleDelete(row) {
  try {
    await ElMessageBox.confirm(
      `确定删除「${row.name || '该企业'}」吗？删除后不可恢复；若该企业已被业务数据引用，关联关系会自动解除。`,
      '删除企业确认',
      { type: 'warning', confirmButtonText: '删除', cancelButtonText: '取消' }
    );
  } catch (_) {
    return;
  }
  try {
    await enterpriseApi.remove(row.enterprise_id);
    ElMessage.success('企业已删除');
    if (list.value.length === 1 && page.value > 1) page.value -= 1;
    if (detailVisible.value && detail.value?.enterprise_id === row.enterprise_id) detailVisible.value = false;
    await load();
  } catch (_) {
    /* 请求拦截器已统一提示 */
  }
}

async function openDetail(row) {
  if (!row) return;
  detail.value = row;
  detailVisible.value = true;
  detailLoading.value = true;
  try {
    detail.value = await enterpriseApi.detail(row.enterprise_id);
  } catch (_) {
    /* 保留列表数据兜底展示 */
  } finally {
    detailLoading.value = false;
  }
}

function editFromDetail() {
  const row = detail.value;
  detailVisible.value = false;
  openEdit(row);
}

onMounted(async () => {
  await loadColleges();
  await load();
});
</script>

<style scoped>
/* --------------------------------- 概览条 --------------------------------- */
.summary-strip__filter b {
  color: var(--pc-accent-deep);
}

.summary-strip__hint {
  margin-left: auto;
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font-size: 12px;
}

/* --------------------------------- 卡片网格 --------------------------------- */
.ent-grid-wrap {
  min-height: 220px;
  padding: 18px;
}

.ent-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(330px, 1fr));
  gap: 16px;
}

.ent-card {
  display: flex;
  flex-direction: column;
  gap: 14px;
  padding: 18px;
  border: 1px solid var(--pc-line);
  border-radius: var(--pc-radius);
  background: var(--pc-card);
  box-shadow: var(--pc-shadow-xs);
  cursor: pointer;
  transition: transform 0.22s ease, box-shadow 0.22s ease, border-color 0.22s ease;
}

.ent-card:hover {
  transform: translateY(-2px);
  border-color: #cfe3e8;
  box-shadow: var(--pc-shadow);
}

.ent-card__head {
  display: flex;
  align-items: flex-start;
  gap: 11px;
}

.ent-card__avatar {
  flex: none;
  width: 42px;
  height: 42px;
  border-radius: 12px;
  display: grid;
  place-items: center;
  font-size: 19px;
  font-weight: 700;
  color: #fff;
  background: linear-gradient(135deg, #16c4b0, #0b8f86);
  box-shadow: 0 8px 16px -10px rgba(11, 143, 134, 0.9);
}

.ent-card__avatar--1 {
  background: linear-gradient(135deg, #5b9bfb, #2563eb);
  box-shadow: 0 8px 16px -10px rgba(37, 99, 235, 0.9);
}
.ent-card__avatar--2 {
  background: linear-gradient(135deg, #f5bb5c, #d98c1f);
  box-shadow: 0 8px 16px -10px rgba(217, 140, 31, 0.9);
}
.ent-card__avatar--3 {
  background: linear-gradient(135deg, #9a8bf9, #6753e8);
  box-shadow: 0 8px 16px -10px rgba(103, 83, 232, 0.9);
}
.ent-card__avatar--4 {
  background: linear-gradient(135deg, #55c0e8, #2a8db8);
  box-shadow: 0 8px 16px -10px rgba(42, 141, 184, 0.9);
}

.ent-card__titles {
  flex: 1;
  min-width: 0;
}

.ent-card__titles h3 {
  font-size: 14.5px;
  font-weight: 650;
  color: var(--pc-ink-900);
  line-height: 1.45;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

.ent-card__code {
  display: block;
  margin-top: 3px;
  font-size: 11.5px;
  color: var(--pc-faint);
  letter-spacing: 0.2px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.ent-meta {
  display: flex;
  flex-direction: column;
  gap: 7px;
  margin: 0;
  padding: 12px 14px;
  border-radius: var(--pc-radius-sm);
  background: var(--pc-card-sub);
  border: 1px solid var(--pc-line-soft);
}

.ent-meta__row {
  display: flex;
  align-items: flex-start;
  gap: 9px;
  font-size: 12.5px;
  line-height: 1.5;
}

.ent-meta__row dt {
  flex: none;
  margin-top: 1px;
  width: 16px;
  color: var(--pc-faint);
  font-size: 14px;
  display: grid;
  place-items: center;
}

.ent-meta__row dd {
  margin: 0;
  min-width: 0;
  color: var(--pc-text-2);
  overflow: hidden;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
}

.ent-meta__row dd.is-empty {
  color: var(--pc-faint);
}

.ent-card__files {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.file-chip {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  max-width: 100%;
  padding: 5px 10px;
  border-radius: var(--pc-radius-pill);
  background: var(--pc-accent-soft);
  color: var(--pc-accent-deep);
  font-size: 11.5px;
  font-weight: 550;
}

.file-chip > span {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.file-chip.is-empty {
  background: #f2f6f8;
  color: var(--pc-faint);
  font-weight: 500;
}

.ent-card__actions {
  display: flex;
  align-items: center;
  gap: 18px;
  margin-top: auto;
  padding-top: 12px;
  border-top: 1px dashed var(--pc-line);
}

.ent-empty {
  padding: 12px 0;
}

/* --------------------------------- 详情抽屉 --------------------------------- */
.detail {
  min-height: 220px;
}

.detail__hero {
  display: flex;
  align-items: center;
  gap: 13px;
  padding: 16px;
  margin-bottom: 18px;
  border-radius: var(--pc-radius);
  background: linear-gradient(135deg, rgba(18, 184, 166, 0.1), rgba(18, 184, 166, 0.02));
  border: 1px solid rgba(18, 184, 166, 0.16);
}

.detail__avatar {
  flex: none;
  width: 46px;
  height: 46px;
  border-radius: 13px;
  display: grid;
  place-items: center;
  font-size: 21px;
  font-weight: 700;
  color: #fff;
  background: linear-gradient(135deg, #16c4b0, #0b8f86);
}

.detail__titles {
  flex: 1;
  min-width: 0;
}

.detail__titles h3 {
  font-size: 16px;
  font-weight: 700;
  color: var(--pc-ink-900);
  line-height: 1.4;
}

.detail__titles p {
  margin-top: 2px;
  font-size: 12px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.detail__desc {
  margin-bottom: 16px;
}

.detail__note {
  display: flex;
  align-items: flex-start;
  gap: 7px;
  padding: 11px 13px;
  border-radius: var(--pc-radius-sm);
  background: var(--pc-card-sub);
  border: 1px dashed var(--pc-line);
  font-size: 12px;
  line-height: 1.6;
}

/* --------------------------------- 响应式 --------------------------------- */
@media (max-width: 900px) {
  .ent-grid {
    grid-template-columns: minmax(0, 1fr);
  }
  .ent-grid-wrap {
    padding: 14px;
  }
  .summary-strip__hint {
    margin-left: 0;
    width: 100%;
  }
}
</style>
