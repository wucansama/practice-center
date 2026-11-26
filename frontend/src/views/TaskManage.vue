<template>
  <div class="page">
    <div class="data-card">
      <div class="toolbar">
        <div class="toolbar__left">
          <el-input
            v-model="keyword"
            placeholder="搜索任务名称"
            clearable
            style="width: 240px"
            @keyup.enter="load"
            @clear="load"
          >
            <template #prefix><el-icon><Search /></el-icon></template>
          </el-input>
          <el-button @click="load">查询</el-button>
          <el-button text @click="resetFilters">重置</el-button>
        </div>
        <div class="toolbar__right">
          <el-button type="primary" @click="openCreate">
            <el-icon><Plus /></el-icon>新增任务
          </el-button>
        </div>
      </div>

      <div class="summary-strip">
        <span>共 <b>{{ list.length }}</b> 个任务名称</span>
        <span class="divider-dot" />
        <span>关联运营计划 <b>{{ totalOperations }}</b> 个</span>
        <span class="divider-dot" />
        <span>关联业务数据 <b>{{ totalRecords }}</b> 条</span>
        <span class="summary-strip__tip">任务名称是任务运营与业务数据的基础引用（文档 §4.2）</span>
      </div>

      <el-table :data="list" v-loading="loading" stripe style="width: 100%">
        <el-table-column prop="task_id" label="任务ID" width="100">
          <template #default="{ row }"><span class="num muted">#{{ row.task_id }}</span></template>
        </el-table-column>
        <el-table-column prop="task_name" label="任务名称" min-width="240" show-overflow-tooltip>
          <template #default="{ row }">
            <div class="task-cell">
              <span class="task-cell__dot" />
              <span class="strong">{{ row.task_name }}</span>
            </div>
          </template>
        </el-table-column>
        <el-table-column prop="operation_count" label="运营计划数" width="130" align="right">
          <template #default="{ row }">
            <span class="num">{{ formatInt(row.operation_count) }}</span>
          </template>
        </el-table-column>
        <el-table-column prop="data_count" label="业务数据数" width="130" align="right">
          <template #default="{ row }">
            <span class="num">{{ formatInt(row.data_count) }}</span>
          </template>
        </el-table-column>
        <el-table-column label="操作" width="170" fixed="right">
          <template #default="{ row }">
            <button class="link-btn" @click="openEdit(row)"><el-icon><Edit /></el-icon>编辑</button>
            <button class="link-btn link-btn--danger" @click="handleDelete(row)"><el-icon><Delete /></el-icon>删除</button>
          </template>
        </el-table-column>
        <template #empty>
          <EmptyState icon="CollectionTag" title="还没有任务名称" description="任务名称是任务运营计划与业务数据的基础，先创建任务名称。" />
        </template>
      </el-table>
    </div>

    <el-dialog v-model="dialogVisible" :title="editing ? '编辑任务名称' : '新增任务名称'" width="520px" destroy-on-close>
      <el-form ref="formRef" :model="form" :rules="rules" label-width="92px" @submit.prevent>
        <el-form-item label="任务名称" prop="task_name">
          <el-input v-model="form.task_name" placeholder="例如：岗位实习" maxlength="100" show-word-limit @keyup.enter="submit" />
        </el-form-item>
        <p class="form-tip">文档 §4.2：任务名称管理表仅包含 task_name 字段，项目名称属于业务数据（data）字段。</p>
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
import { taskApi } from '../api';
import { formatInt } from '../utils/format';
import EmptyState from '../components/EmptyState.vue';

const loading = ref(false);
const saving = ref(false);
const list = ref([]);
const keyword = ref('');

const dialogVisible = ref(false);
const editing = ref(null);
const formRef = ref(null);
const form = reactive({ task_name: '' });

const rules = {
  task_name: [
    { required: true, message: '请输入任务名称', trigger: 'blur' },
    { max: 100, message: '任务名称不能超过 100 个字符', trigger: 'blur' }
  ]
};

const totalOperations = computed(() => list.value.reduce((sum, item) => sum + Number(item.operation_count || 0), 0));
const totalRecords = computed(() => list.value.reduce((sum, item) => sum + Number(item.data_count || 0), 0));

async function load() {
  loading.value = true;
  try {
    list.value = await taskApi.list(keyword.value ? { keyword: keyword.value } : {});
  } catch (_) {
    list.value = [];
  } finally {
    loading.value = false;
  }
}

function resetFilters() {
  keyword.value = '';
  load();
}

function openCreate() {
  editing.value = null;
  form.task_name = '';
  dialogVisible.value = true;
}

function openEdit(row) {
  editing.value = row;
  form.task_name = row.task_name;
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
      await taskApi.update(editing.value.task_id, { task_name: form.task_name });
      ElMessage.success('任务名称已更新');
    } else {
      await taskApi.create({ task_name: form.task_name });
      ElMessage.success('任务名称创建成功');
    }
    dialogVisible.value = false;
    await load();
  } catch (_) {
    /* 错误提示由拦截器统一处理 */
  } finally {
    saving.value = false;
  }
}

async function handleDelete(row) {
  try {
    await ElMessageBox.confirm(
      `确定删除任务「${row.task_name}」吗？若该任务下仍有运营计划将无法删除。`,
      '删除确认',
      { confirmButtonText: '删除', cancelButtonText: '取消', type: 'warning' }
    );
  } catch (_) {
    return;
  }
  try {
    await taskApi.remove(row.task_id);
    ElMessage.success('任务名称已删除');
    await load();
  } catch (_) {
    /* 拦截器已提示 */
  }
}

onMounted(load);
</script>

<style scoped>
.task-cell {
  display: flex;
  align-items: center;
  gap: 9px;
}

.task-cell__dot {
  width: 8px;
  height: 8px;
  border-radius: 3px;
  background: linear-gradient(135deg, #16c4b0, #0b8f86);
  flex: none;
}

.summary-strip__tip {
  margin-left: auto;
  color: var(--pc-faint);
  font-size: 12px;
}
</style>
