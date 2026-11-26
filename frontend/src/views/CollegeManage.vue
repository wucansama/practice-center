<template>
  <div class="page">
    <div class="data-card">
      <!-- 工具栏 -->
      <div class="toolbar">
        <div class="toolbar__left">
          <el-input
            v-model="keyword"
            placeholder="搜索学院名称"
            clearable
            style="width: 240px"
            @keyup.enter="handleSearch"
            @clear="handleSearch"
          >
            <template #prefix>
              <el-icon><Search /></el-icon>
            </template>
          </el-input>
          <el-button @click="handleSearch">查询</el-button>
          <el-button text @click="handleReset">重置</el-button>
        </div>
        <div class="toolbar__right">
          <el-button type="primary" @click="openCreate">
            <el-icon><Plus /></el-icon>新增学院
          </el-button>
        </div>
      </div>

      <!-- 汇总条 -->
      <div class="summary-strip">
        <span v-if="activeKeyword">筛选「{{ activeKeyword }}」共 <b>{{ list.length }}</b> 个二级学院</span>
        <span v-else>共 <b>{{ list.length }}</b> 个二级学院</span>
        <span class="divider-dot" />
        <span><b>{{ totals.user_count }}</b> 个账号</span>
        <span><b>{{ totals.enterprise_count }}</b> 家企业</span>
        <span><b>{{ totals.data_count }}</b> 条业务数据</span>
      </div>

      <!-- 学院卡片网格 -->
      <div class="college-body" v-loading="loading">
        <div v-if="!loading && !list.length" class="college-empty">
          <EmptyState
            :icon="activeKeyword ? 'Search' : 'School'"
            :title="activeKeyword ? '没有匹配的二级学院' : '暂无二级学院'"
            :description="
              activeKeyword
                ? '换个关键词试试，或点击「重置」查看全部二级学院。'
                : '点击右上角「新增学院」创建第一个二级学院。'
            "
          >
            <template v-if="!activeKeyword" #action>
              <el-button type="primary" @click="openCreate">
                <el-icon><Plus /></el-icon>新增学院
              </el-button>
            </template>
          </EmptyState>
        </div>

        <div v-else class="college-grid">
          <article
            v-for="(item, index) in list"
            :key="item.college_id"
            class="college-card"
            :class="`college-card--${TONES[index % TONES.length]}`"
          >
            <div class="college-card__head">
              <span class="college-card__mark">
                <el-icon><School /></el-icon>
              </span>
              <div class="college-card__title">
                <h4 :title="item.college_name">{{ item.college_name }}</h4>
                <span class="faint">学院 ID · {{ item.college_id }}</span>
              </div>
            </div>

            <div class="college-card__stats">
              <div class="college-stat">
                <span>账号数</span>
                <strong class="num">{{ formatInt(item.user_count) }}</strong>
              </div>
              <div class="college-stat">
                <span>企业数</span>
                <strong class="num">{{ formatInt(item.enterprise_count) }}</strong>
              </div>
              <div class="college-stat">
                <span>业务数据数</span>
                <strong class="num">{{ formatInt(item.data_count) }}</strong>
              </div>
            </div>

            <div class="college-card__foot">
              <button class="link-btn" type="button" @click="openEdit(item)">
                <el-icon><Edit /></el-icon>重命名
              </button>
              <button
                class="link-btn link-btn--danger"
                type="button"
                :disabled="deletingId === item.college_id"
                @click="handleDelete(item)"
              >
                <el-icon><Delete /></el-icon>{{ deletingId === item.college_id ? '删除中…' : '删除' }}
              </button>
            </div>
          </article>
        </div>
      </div>
    </div>

    <!-- 新增 / 重命名弹窗 -->
    <el-dialog
      v-model="dialogVisible"
      :title="editing ? '重命名学院' : '新增学院'"
      width="520px"
      destroy-on-close
      @closed="resetForm"
    >
      <el-form ref="formRef" :model="form" :rules="rules" label-width="88px" @submit.prevent>
        <el-form-item label="学院名称" prop="college_name">
          <el-input
            v-model="form.college_name"
            maxlength="50"
            show-word-limit
            placeholder="请输入学院名称（≤50 个字符）"
            @keyup.enter="submit"
          />
        </el-form-item>
      </el-form>

      <div v-if="editing && editingRow" class="rename-tip">
        <el-icon><InfoFilled /></el-icon>
        <span>
          重命名后会同步更新业务数据（data.responsible_college）中的学院名称<template
            v-if="editingRow.data_count"
          >，当前关联 <b class="num">{{ editingRow.data_count }}</b> 条业务数据</template
          >。
        </span>
      </div>
      <p v-else class="form-tip">学院名称会作为业务数据责任学院的逻辑引用，创建后仍可重命名。</p>

      <template #footer>
        <el-button @click="dialogVisible = false">取消</el-button>
        <el-button type="primary" :loading="saving" @click="submit">
          {{ editing ? '保存修改' : '创建学院' }}
        </el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup>
import { computed, onMounted, reactive, ref } from 'vue';
import { ElMessage, ElMessageBox } from 'element-plus';
import { collegeApi } from '../api';
import { formatInt } from '../utils/format';
import EmptyState from '../components/EmptyState.vue';

const TONES = ['teal', 'blue', 'gold', 'violet'];

const loading = ref(true);
const list = ref([]);
const keyword = ref('');
const activeKeyword = ref('');

const dialogVisible = ref(false);
const editing = ref(false);
const editingRow = ref(null);
const saving = ref(false);
const deletingId = ref(null);
const formRef = ref(null);

const form = reactive({ college_name: '' });

const rules = {
  college_name: [
    { required: true, whitespace: true, message: '请输入学院名称', trigger: 'blur' },
    { max: 50, message: '学院名称不能超过 50 个字符', trigger: 'blur' }
  ]
};

const totals = computed(() =>
  list.value.reduce(
    (acc, item) => {
      acc.user_count += Number(item.user_count) || 0;
      acc.enterprise_count += Number(item.enterprise_count) || 0;
      acc.data_count += Number(item.data_count) || 0;
      return acc;
    },
    { user_count: 0, enterprise_count: 0, data_count: 0 }
  )
);

async function load() {
  loading.value = true;
  activeKeyword.value = keyword.value.trim();
  try {
    const data = await collegeApi.list({ keyword: activeKeyword.value || undefined });
    list.value = Array.isArray(data) ? data : [];
  } catch (_) {
    list.value = [];
  } finally {
    loading.value = false;
  }
}

function handleSearch() {
  load();
}

function handleReset() {
  keyword.value = '';
  load();
}

function openCreate() {
  editing.value = false;
  editingRow.value = null;
  form.college_name = '';
  dialogVisible.value = true;
}

function openEdit(row) {
  editing.value = true;
  editingRow.value = row;
  form.college_name = row.college_name;
  dialogVisible.value = true;
}

function resetForm() {
  formRef.value?.resetFields();
  form.college_name = '';
}

async function submit() {
  if (!formRef.value) return;
  try {
    await formRef.value.validate();
  } catch (_) {
    return;
  }

  const name = form.college_name.trim();
  if (editing.value && editingRow.value && name === editingRow.value.college_name) {
    dialogVisible.value = false;
    ElMessage.info('学院名称未变化');
    return;
  }

  saving.value = true;
  try {
    if (editing.value && editingRow.value) {
      const result = await collegeApi.update(editingRow.value.college_id, { college_name: name });
      const synced = Number(result?.synced_data_count) || 0;
      ElMessage.success(synced > 0 ? `学院已重命名，同步更新 ${synced} 条业务数据` : '学院已重命名');
    } else {
      await collegeApi.create({ college_name: name });
      ElMessage.success('学院创建成功');
    }
    dialogVisible.value = false;
    await load();
  } catch (_) {
    // 错误提示由 axios 拦截器统一处理
  } finally {
    saving.value = false;
  }
}

async function handleDelete(row) {
  const references = [];
  if (Number(row.user_count) > 0) references.push(`${row.user_count} 个账号`);
  if (Number(row.enterprise_count) > 0) references.push(`${row.enterprise_count} 家企业`);
  if (Number(row.data_count) > 0) references.push(`${row.data_count} 条业务数据`);
  const warning = references.length
    ? `该学院当前仍关联 ${references.join('、')}，被引用时无法删除。`
    : '删除后不可恢复。';

  try {
    await ElMessageBox.confirm(`确定删除二级学院「${row.college_name}」吗？${warning}`, '删除确认', {
      type: 'warning',
      confirmButtonText: '删除',
      cancelButtonText: '取消'
    });
  } catch (_) {
    return;
  }

  deletingId.value = row.college_id;
  try {
    await collegeApi.remove(row.college_id);
    ElMessage.success('学院已删除');
    await load();
  } catch (error) {
    // 409：学院仍被账号 / 企业 / 业务数据引用，给出处理指引（拦截器已 toast 具体原因）
    if (error?.code === 409) {
      ElMessageBox.alert(
        `${error.message}。请先在「用户管理」「企业信息」「业务数据」中处理该学院的关联数据后再删除。`,
        '无法删除学院',
        { type: 'warning', confirmButtonText: '知道了' }
      ).catch(() => {});
    }
  } finally {
    deletingId.value = null;
  }
}

onMounted(load);
</script>

<style scoped>
/* ---------------------------------- 卡片网格 ---------------------------------- */
.college-body {
  min-height: 240px;
  padding: 18px;
}

.college-empty {
  display: flex;
  align-items: center;
  justify-content: center;
  min-height: 220px;
}

.college-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(286px, 1fr));
  gap: 16px;
}

.college-card {
  position: relative;
  display: flex;
  flex-direction: column;
  padding: 18px 18px 12px;
  border: 1px solid var(--pc-line);
  border-radius: var(--pc-radius);
  background: var(--pc-card);
  box-shadow: var(--pc-shadow-xs);
  overflow: hidden;
  transition: transform 0.22s ease, box-shadow 0.22s ease, border-color 0.22s ease;
}

.college-card::before {
  content: '';
  position: absolute;
  inset: 0 0 auto;
  height: 3px;
  background: linear-gradient(90deg, var(--tone), transparent 78%);
  opacity: 0.9;
}

.college-card:hover {
  transform: translateY(-2px);
  border-color: var(--tone-line);
  box-shadow: var(--pc-shadow);
}

.college-card--teal {
  --tone: var(--pc-accent);
  --tone-soft: var(--pc-accent-soft);
  --tone-ink: var(--pc-accent-deep);
  --tone-line: rgba(18, 184, 166, 0.4);
}

.college-card--blue {
  --tone: var(--pc-blue);
  --tone-soft: var(--pc-blue-soft);
  --tone-ink: #2563eb;
  --tone-line: rgba(59, 130, 246, 0.4);
}

.college-card--gold {
  --tone: var(--pc-gold);
  --tone-soft: var(--pc-gold-soft);
  --tone-ink: #9a6b12;
  --tone-line: rgba(240, 169, 58, 0.45);
}

.college-card--violet {
  --tone: var(--pc-violet);
  --tone-soft: var(--pc-violet-soft);
  --tone-ink: #6d5ce7;
  --tone-line: rgba(124, 108, 245, 0.4);
}

.college-card__head {
  display: flex;
  align-items: center;
  gap: 11px;
  min-width: 0;
}

.college-card__mark {
  flex: none;
  width: 40px;
  height: 40px;
  border-radius: 12px;
  display: grid;
  place-items: center;
  font-size: 19px;
  color: var(--tone-ink);
  background: var(--tone-soft);
}

.college-card__title {
  min-width: 0;
  display: flex;
  flex-direction: column;
  line-height: 1.35;
}

.college-card__title h4 {
  font-size: 15px;
  font-weight: 650;
  color: var(--pc-ink-900);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.college-card__title span {
  font-size: 11px;
  margin-top: 1px;
}

.college-card__stats {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 10px;
  margin: 16px 0 14px;
  padding: 12px 6px;
  border-radius: 11px;
  background: var(--pc-card-sub);
  border: 1px solid var(--pc-line-soft);
}

.college-stat {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 2px;
  text-align: center;
}

.college-stat span {
  font-size: 11px;
  color: var(--pc-muted);
  letter-spacing: 0.2px;
}

.college-stat strong {
  font-size: 19px;
  font-weight: 700;
  color: var(--pc-ink-900);
  letter-spacing: -0.4px;
  line-height: 1.25;
}

.college-card__foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-top: auto;
  padding-top: 11px;
  border-top: 1px solid var(--pc-line-soft);
}

.link-btn:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}

/* ---------------------------------- 弹窗 ---------------------------------- */
.rename-tip {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  padding: 10px 12px;
  border-radius: 9px;
  background: var(--pc-gold-soft);
  color: #8a6113;
  font-size: 12.5px;
  line-height: 1.6;
  margin-bottom: 4px;
}

.rename-tip .el-icon {
  flex: none;
  margin-top: 2px;
  font-size: 14px;
}

.rename-tip b {
  color: #7a5308;
}

/* ---------------------------------- 响应式 ---------------------------------- */
@media (max-width: 640px) {
  .college-grid {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
