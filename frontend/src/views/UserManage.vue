<template>
  <div class="page">
    <div class="data-card">
      <!-- 工具栏 -->
      <div class="toolbar">
        <div class="toolbar__left">
          <el-input
            v-model="filters.keyword"
            placeholder="搜索用户名"
            clearable
            style="width: 220px"
            @keyup.enter="handleSearch"
            @clear="handleSearch"
          >
            <template #prefix>
              <el-icon><Search /></el-icon>
            </template>
          </el-input>
          <el-select
            v-model="filters.permission"
            placeholder="权限"
            clearable
            style="width: 140px"
            @change="handleSearch"
          >
            <el-option v-for="item in PERMISSIONS" :key="item" :label="item" :value="item" />
          </el-select>
          <el-select
            v-model="filters.status"
            placeholder="状态"
            clearable
            style="width: 130px"
            @change="handleSearch"
          >
            <el-option label="启用" :value="1" />
            <el-option label="停用" :value="0" />
          </el-select>
          <el-button @click="handleSearch">查询</el-button>
          <el-button text @click="handleReset">重置</el-button>
        </div>
        <div class="toolbar__right">
          <el-button type="primary" @click="openCreate">
            <el-icon><Plus /></el-icon>新增用户
          </el-button>
        </div>
      </div>

      <!-- 用户表格 -->
      <el-table v-loading="loading" :data="list" row-key="user_id" stripe style="width: 100%">
        <el-table-column label="用户ID" width="96">
          <template #default="{ row }">
            <span class="num muted">#{{ row.user_id }}</span>
          </template>
        </el-table-column>

        <el-table-column label="用户名" min-width="210">
          <template #default="{ row }">
            <div class="user-cell">
              <span class="user-cell__avatar" :class="{ 'is-admin': row.permission === '管理员' }">
                {{ (row.user_name || '?').slice(0, 1) }}
              </span>
              <span class="strong user-cell__name" :title="row.user_name">{{ row.user_name }}</span>
              <el-tag v-if="isSelf(row)" size="small" type="success" effect="plain">当前账号</el-tag>
            </div>
          </template>
        </el-table-column>

        <el-table-column label="权限" width="128">
          <template #default="{ row }">
            <el-tag :type="row.permission === '管理员' ? 'primary' : 'info'" size="small">
              {{ row.permission }}
            </el-tag>
          </template>
        </el-table-column>

        <el-table-column label="所属学院" min-width="170">
          <template #default="{ row }">
            <span v-if="row.permission === '管理员'" class="muted">—</span>
            <span v-else-if="row.college_name">{{ row.college_name }}</span>
            <el-tag v-else type="warning" size="small">未绑定学院</el-tag>
          </template>
        </el-table-column>

        <el-table-column label="状态" width="160">
          <template #default="{ row }">
            <div class="status-cell">
              <el-tooltip :disabled="!isSelf(row)" content="不能停用当前登录账号" placement="top">
                <el-switch
                  :model-value="Number(row.status)"
                  :active-value="1"
                  :inactive-value="0"
                  :disabled="isSelf(row)"
                  :loading="Boolean(row.statusLoading)"
                  :before-change="() => confirmStatusChange(row)"
                  @change="(val) => handleStatusChange(row, val)"
                />
              </el-tooltip>
              <span class="status-cell__text" :class="Number(row.status) === 1 ? 'text-accent' : 'muted'">
                {{ Number(row.status) === 1 ? '启用' : '停用' }}
              </span>
            </div>
          </template>
        </el-table-column>

        <el-table-column label="操作" width="248" fixed="right">
          <template #default="{ row }">
            <div class="row-actions">
              <button class="link-btn" type="button" @click="openEdit(row)">
                <el-icon><Edit /></el-icon>编辑
              </button>
              <button class="link-btn" type="button" @click="handleResetPassword(row)">
                <el-icon><Key /></el-icon>重置密码
              </button>
              <el-tooltip :disabled="!isSelf(row)" content="不能删除当前登录账号" placement="top">
                <span class="row-actions__wrap">
                  <button
                    class="link-btn link-btn--danger"
                    type="button"
                    :disabled="isSelf(row)"
                    @click="handleDelete(row)"
                  >
                    <el-icon><Delete /></el-icon>删除
                  </button>
                </span>
              </el-tooltip>
            </div>
          </template>
        </el-table-column>

        <template #empty>
          <EmptyState
            icon="UserFilled"
            title="暂无用户"
            description="调整筛选条件，或点击右上角「新增用户」创建账号。"
          />
        </template>
      </el-table>

      <!-- 分页 -->
      <div class="pagination-bar">
        <span class="muted">共 {{ total }} 条</span>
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
      :title="editing ? '编辑用户' : '新增用户'"
      width="560px"
      destroy-on-close
      @closed="resetForm"
    >
      <el-form ref="formRef" :model="form" :rules="rules" label-width="96px">
        <el-form-item label="用户名" prop="user_name">
          <el-input
            v-model="form.user_name"
            maxlength="50"
            show-word-limit
            placeholder="请输入用户名（≤50 个字符）"
          />
        </el-form-item>

        <el-form-item label="权限" prop="permission">
          <el-radio-group v-model="form.permission" :disabled="editing && editingSelf">
            <el-radio-button v-for="item in PERMISSIONS" :key="item" :value="item">{{ item }}</el-radio-button>
          </el-radio-group>
          <div v-if="editing && editingSelf" class="field-tip">不能修改自己的权限。</div>
        </el-form-item>

        <el-form-item v-if="form.permission === '二级学院'" label="所属学院" prop="college_id">
          <el-select
            v-model="form.college_id"
            placeholder="请选择所属学院"
            filterable
            clearable
            style="width: 100%"
          >
            <el-option
              v-for="item in colleges"
              :key="item.college_id"
              :label="item.college_name"
              :value="item.college_id"
            />
          </el-select>
        </el-form-item>

        <el-form-item v-if="!editing" label="密码" prop="password">
          <el-input
            v-model="form.password"
            type="password"
            show-password
            maxlength="100"
            placeholder="至少 6 位"
          />
        </el-form-item>

        <el-form-item label="状态">
          <el-radio-group v-model="form.status" :disabled="editing && editingSelf">
            <el-radio-button :value="1">启用</el-radio-button>
            <el-radio-button :value="0">停用</el-radio-button>
          </el-radio-group>
          <div v-if="editing && editingSelf" class="field-tip">不能停用当前登录账号。</div>
        </el-form-item>
      </el-form>

      <template #footer>
        <el-button @click="dialogVisible = false">取消</el-button>
        <el-button type="primary" :loading="saving" @click="submit">保存</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup>
import { computed, onMounted, reactive, ref, watch } from 'vue';
import { ElMessage, ElMessageBox } from 'element-plus';
import { collegeApi, userApi } from '../api';
import { useAuthStore } from '../store/auth';
import EmptyState from '../components/EmptyState.vue';

const PERMISSIONS = ['管理员', '二级学院'];

const auth = useAuthStore();

const loading = ref(true);
const list = ref([]);
const total = ref(0);
const page = ref(1);
const pageSize = ref(10);

const filters = reactive({
  keyword: '',
  permission: '',
  status: ''
});

const colleges = ref([]);

const dialogVisible = ref(false);
const editing = ref(false);
const editingId = ref(null);
const editingSelf = ref(false);
const saving = ref(false);
const formRef = ref(null);

const form = reactive({
  user_name: '',
  permission: '二级学院',
  college_id: null,
  password: '',
  status: 1
});

const currentUserId = computed(() => auth.user?.user_id ?? null);

function isSelf(row) {
  return currentUserId.value !== null && row.user_id === currentUserId.value;
}

const passwordValidator = (rule, value, callback) => {
  const text = String(value ?? '').trim();
  if (!text) return callback(new Error('请输入密码'));
  if (text.length < 6) return callback(new Error('密码至少 6 位'));
  if (text.length > 100) return callback(new Error('密码不能超过 100 个字符'));
  return callback();
};

const rules = {
  user_name: [
    { required: true, whitespace: true, message: '请输入用户名', trigger: 'blur' },
    { max: 50, message: '用户名不能超过 50 个字符', trigger: 'blur' }
  ],
  permission: [{ required: true, message: '请选择权限', trigger: 'change' }],
  college_id: [{ required: true, message: '请选择所属学院', trigger: 'change' }],
  password: [{ validator: passwordValidator, trigger: 'blur' }]
};

watch(
  () => form.permission,
  (permission) => {
    if (permission === '管理员') form.college_id = null;
  }
);

async function load() {
  loading.value = true;
  try {
    const data = await userApi.list({
      keyword: filters.keyword.trim() || undefined,
      permission: filters.permission || undefined,
      status: filters.status === '' || filters.status === null ? undefined : filters.status,
      page: page.value,
      pageSize: pageSize.value
    });
    list.value = Array.isArray(data?.list) ? data.list : [];
    total.value = Number(data?.total) || 0;
  } catch (_) {
    list.value = [];
    total.value = 0;
  } finally {
    loading.value = false;
  }
}

async function loadColleges() {
  try {
    const data = await collegeApi.list();
    colleges.value = Array.isArray(data) ? data : [];
  } catch (_) {
    colleges.value = [];
  }
}

function handleSearch() {
  page.value = 1;
  load();
}

function handleReset() {
  filters.keyword = '';
  filters.permission = '';
  filters.status = '';
  handleSearch();
}

function openCreate() {
  editing.value = false;
  editingId.value = null;
  editingSelf.value = false;
  form.user_name = '';
  form.permission = '二级学院';
  form.college_id = null;
  form.password = '';
  form.status = 1;
  dialogVisible.value = true;
}

function openEdit(row) {
  editing.value = true;
  editingId.value = row.user_id;
  editingSelf.value = isSelf(row);
  form.user_name = row.user_name;
  form.permission = row.permission;
  form.college_id = row.college_id ?? null;
  form.password = '';
  form.status = Number(row.status) === 0 ? 0 : 1;
  dialogVisible.value = true;
}

function resetForm() {
  formRef.value?.resetFields();
  form.user_name = '';
  form.permission = '二级学院';
  form.college_id = null;
  form.password = '';
  form.status = 1;
}

async function submit() {
  if (!formRef.value) return;
  try {
    await formRef.value.validate();
  } catch (_) {
    return;
  }

  const payload = {
    user_name: form.user_name.trim(),
    permission: form.permission,
    status: form.status
  };
  if (form.permission === '二级学院') payload.college_id = form.college_id;

  saving.value = true;
  try {
    if (editing.value) {
      await userApi.update(editingId.value, payload);
      ElMessage.success('用户信息已更新');
    } else {
      payload.password = form.password.trim();
      await userApi.create(payload);
      ElMessage.success('用户创建成功');
    }
    dialogVisible.value = false;
    await load();
  } catch (_) {
    // 错误提示由 axios 拦截器统一处理
  } finally {
    saving.value = false;
  }
}

/** el-switch before-change：二次确认，取消则开关不变化 */
function confirmStatusChange(row) {
  if (isSelf(row)) return false;
  const nextStatus = Number(row.status) === 1 ? 0 : 1;
  const action = nextStatus === 1 ? '启用' : '停用';
  return ElMessageBox.confirm(
    `确定${action}账号「${row.user_name}」吗？${nextStatus === 0 ? '停用后该账号将无法登录系统。' : '启用后该账号可重新登录系统。'}`,
    `${action}账号`,
    { type: 'warning', confirmButtonText: action, cancelButtonText: '取消' }
  )
    .then(() => true)
    .catch(() => false);
}

async function handleStatusChange(row, status) {
  row.statusLoading = true;
  try {
    await userApi.setStatus(row.user_id, status);
    row.status = status;
    ElMessage.success(status === 1 ? '账号已启用' : '账号已停用');
  } catch (_) {
    // 停用自己 / 最后一个启用管理员等场景：刷新列表回滚开关状态
    await load();
  } finally {
    row.statusLoading = false;
  }
}

async function handleResetPassword(row) {
  let password = '';
  try {
    const result = await ElMessageBox.prompt(`为账号「${row.user_name}」设置新密码：`, '重置密码', {
      confirmButtonText: '重置',
      cancelButtonText: '取消',
      inputValue: '123456',
      inputType: 'text',
      inputPlaceholder: '请输入新密码（至少 6 位）',
      inputValidator: (value) => {
        const text = String(value ?? '').trim();
        if (!text) return '请输入新密码';
        if (text.length < 6) return '密码至少 6 位';
        if (text.length > 100) return '密码不能超过 100 个字符';
        return true;
      }
    });
    password = String(result.value ?? '').trim();
  } catch (_) {
    return;
  }

  try {
    await userApi.resetPassword(row.user_id, password);
    ElMessage.success(`账号「${row.user_name}」的密码已重置`);
  } catch (_) {
    // 错误提示由 axios 拦截器统一处理
  }
}

async function handleDelete(row) {
  if (isSelf(row)) return;
  try {
    await ElMessageBox.confirm(
      `确定删除用户「${row.user_name}」吗？删除后该账号将无法登录且不可恢复；若该账号被业务数据作为责任人引用，历史记录中的姓名仍会保留。`,
      '删除确认',
      { type: 'warning', confirmButtonText: '删除', cancelButtonText: '取消' }
    );
  } catch (_) {
    return;
  }

  try {
    await userApi.remove(row.user_id);
    ElMessage.success('用户已删除');
    if (list.value.length === 1 && page.value > 1) page.value -= 1;
    await load();
  } catch (_) {
    // 错误提示由 axios 拦截器统一处理
  }
}

onMounted(() => {
  load();
  loadColleges();
});
</script>

<style scoped>
/* ---------------------------------- 用户单元格 ---------------------------------- */
.user-cell {
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
}

.user-cell__avatar {
  flex: none;
  width: 32px;
  height: 32px;
  border-radius: 10px;
  display: grid;
  place-items: center;
  font-size: 13px;
  font-weight: 700;
  color: var(--pc-accent-deep);
  background: var(--pc-accent-soft);
}

.user-cell__avatar.is-admin {
  color: #2563eb;
  background: var(--pc-blue-soft);
}

.user-cell__name {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

/* ---------------------------------- 状态 ---------------------------------- */
.status-cell {
  display: flex;
  align-items: center;
  gap: 9px;
}

.status-cell__text {
  font-size: 12.5px;
  font-weight: 550;
}

/* ---------------------------------- 行操作 ---------------------------------- */
.row-actions {
  display: flex;
  align-items: center;
  gap: 14px;
  flex-wrap: nowrap;
}

.row-actions__wrap {
  display: inline-flex;
}

.link-btn:disabled {
  opacity: 0.42;
  cursor: not-allowed;
  color: var(--pc-danger);
}

.link-btn:disabled:hover {
  color: var(--pc-danger);
}

/* ---------------------------------- 表单 ---------------------------------- */
.field-tip {
  width: 100%;
  margin-top: 6px;
  font-size: 12px;
  color: var(--pc-faint);
  line-height: 1.5;
}
</style>
