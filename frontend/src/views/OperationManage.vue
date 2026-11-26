<template>
  <div class="page">
    <div class="data-card">
      <div class="toolbar">
        <div class="toolbar__left">
          <el-input v-model="filters.keyword" placeholder="搜索运营计划名称" clearable style="width: 230px" @keyup.enter="load" @clear="load">
            <template #prefix><el-icon><Search /></el-icon></template>
          </el-input>
          <el-select v-model="filters.task_id" placeholder="所属任务" clearable style="width: 170px" @change="load">
            <el-option v-for="task in tasks" :key="task.task_id" :label="task.task_name" :value="task.task_id" />
          </el-select>
          <el-button @click="load">查询</el-button>
          <el-button text @click="resetFilters">重置</el-button>
        </div>
        <div class="toolbar__right">
          <el-button type="primary" @click="openCreate">
            <el-icon><Plus /></el-icon>新增运营计划
          </el-button>
        </div>
      </div>

      <div class="summary-strip">
        <span>共 <b>{{ list.length }}</b> 个任务运营计划</span>
        <span class="divider-dot" />
        <span>覆盖任务 <b>{{ taskCount }}</b> 个</span>
        <span class="divider-dot" />
        <span>关联业务数据 <b>{{ totalRecords }}</b> 条</span>
        <span class="summary-strip__tip">任务运营表通过 task_id 外键关联任务名称管理表（文档 §4.3）</span>
      </div>

      <el-table :data="list" v-loading="loading" stripe style="width: 100%">
        <el-table-column prop="operation_id" label="计划ID" width="95">
          <template #default="{ row }"><span class="num muted">#{{ row.operation_id }}</span></template>
        </el-table-column>
        <el-table-column prop="operation_name" label="任务运营计划名称" min-width="250" show-overflow-tooltip>
          <template #default="{ row }">
            <span class="strong">{{ row.operation_name }}</span>
          </template>
        </el-table-column>
        <el-table-column prop="task_name" label="所属任务" min-width="150">
          <template #default="{ row }">
            <el-tag size="small" type="primary">{{ row.task_name }}</el-tag>
          </template>
        </el-table-column>
        <el-table-column prop="data_count" label="业务数据数" width="130" align="right">
          <template #default="{ row }"><span class="num">{{ formatInt(row.data_count) }}</span></template>
        </el-table-column>
        <el-table-column label="操作" width="170" fixed="right">
          <template #default="{ row }">
            <button class="link-btn" @click="openEdit(row)"><el-icon><Edit /></el-icon>编辑</button>
            <button class="link-btn link-btn--danger" @click="handleDelete(row)"><el-icon><Delete /></el-icon>删除</button>
          </template>
        </el-table-column>
        <template #empty>
          <EmptyState icon="SetUp" title="还没有任务运营计划" description="先创建任务名称，再为任务添加运营计划。" />
        </template>
      </el-table>
    </div>

    <el-dialog v-model="dialogVisible" :title="editing ? '编辑任务运营计划' : '新增任务运营计划'" width="560px" destroy-on-close>
      <el-form ref="formRef" :model="form" :rules="rules" label-width="110px" @submit.prevent>
        <el-form-item label="所属任务" prop="task_id">
          <el-select v-model="form.task_id" placeholder="请选择任务名称" filterable style="width: 100%">
            <el-option v-for="task in tasks" :key="task.task_id" :label="task.task_name" :value="task.task_id" />
          </el-select>
        </el-form-item>
        <el-form-item label="计划名称" prop="operation_name">
          <el-input v-model="form.operation_name" placeholder="例如：2026 年春季岗位实习" maxlength="100" show-word-limit @keyup.enter="submit" />
        </el-form-item>
        <p class="form-tip">文档 §4.3：任务运营表包含 operation_id（主键）、operation_name（非空）、task_id（外键→task_name）。</p>
      </el-form>
      <template #footer>
        <el-button @click="dialogVisible = false">取消</el-button>
        <el-button type="primary" :loading="saving" @click="submit">保存</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup>
import { computed, onMounted, reactive, ref } from 'vue';
import { ElMessage, ElMessageBox } from 'element-plus';
import { operationApi, taskApi } from '../api';
import { formatInt } from '../utils/format';
import EmptyState from '../components/EmptyState.vue';

const loading = ref(false);
const saving = ref(false);
const list = ref([]);
const tasks = ref([]);
const filters = reactive({ keyword: '', task_id: null });

const dialogVisible = ref(false);
const editing = ref(null);
const formRef = ref(null);
const form = reactive({ operation_name: '', task_id: null });

const rules = {
  task_id: [{ required: true, message: '请选择所属任务', trigger: 'change' }],
  operation_name: [
    { required: true, message: '请输入运营计划名称', trigger: 'blur' },
    { max: 100, message: '运营计划名称不能超过 100 个字符', trigger: 'blur' }
  ]
};

const taskCount = computed(() => new Set(list.value.map((item) => item.task_id)).size);
const totalRecords = computed(() => list.value.reduce((sum, item) => sum + Number(item.data_count || 0), 0));

async function load() {
  loading.value = true;
  try {
    const params = {};
    if (filters.keyword) params.keyword = filters.keyword;
    if (filters.task_id) params.task_id = filters.task_id;
    const [operations, taskList] = await Promise.all([operationApi.list(params), taskApi.list()]);
    list.value = operations;
    tasks.value = taskList;
  } catch (_) {
    list.value = [];
  } finally {
    loading.value = false;
  }
}

function resetFilters() {
  filters.keyword = '';
  filters.task_id = null;
  load();
}

function openCreate() {
  editing.value = null;
  form.operation_name = '';
  form.task_id = filters.task_id || null;
  dialogVisible.value = true;
}

function openEdit(row) {
  editing.value = row;
  form.operation_name = row.operation_name;
  form.task_id = row.task_id;
  dialogVisible.value = true;
}

async function submit() {
  if (saving.value) return;
  try {
    await formRef.value.validate();
  } catch (_) {
    return;
  }
  saving.value = true;
  try {
    if (editing.value) {
      await operationApi.update(editing.value.operation_id, { operation_name: form.operation_name, task_id: form.task_id });
      ElMessage.success('运营计划已更新');
    } else {
      await operationApi.create({ operation_name: form.operation_name, task_id: form.task_id });
      ElMessage.success('运营计划创建成功');
    }
    dialogVisible.value = false;
    await load();
  } catch (_) {
    /* 拦截器统一提示 */
  } finally {
    saving.value = false;
  }
}

async function handleDelete(row) {
  try {
    await ElMessageBox.confirm(
      `确定删除运营计划「${row.operation_name}」吗？若已有业务数据引用该计划将无法删除。`,
      '删除确认',
      { confirmButtonText: '删除', cancelButtonText: '取消', type: 'warning' }
    );
  } catch (_) {
    return;
  }
  try {
    await operationApi.remove(row.operation_id);
    ElMessage.success('运营计划已删除');
    await load();
  } catch (_) {
    /* 拦截器已提示 */
  }
}

onMounted(load);
</script>

<style scoped>
.summary-strip__tip {
  margin-left: auto;
  color: var(--pc-faint);
  font-size: 12px;
}
</style>
