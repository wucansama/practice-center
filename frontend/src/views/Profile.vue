<template>
  <div class="page profile-page">
    <div class="profile-grid">
      <!-- 账号信息 -->
      <section class="card card--pad identity">
        <div class="identity__top">
          <div class="identity__avatar">{{ auth.initials }}</div>
          <div class="identity__meta">
            <h3>{{ auth.displayName }}</h3>
            <div class="identity__tags">
              <el-tag :type="auth.isAdmin ? 'primary' : 'success'" size="small">{{ auth.roleLabel }}</el-tag>
              <el-tag v-if="auth.collegeName" type="info" size="small">{{ auth.collegeName }}</el-tag>
            </div>
          </div>
        </div>

        <el-descriptions :column="1" border class="identity__desc">
          <el-descriptions-item label="用户 ID">{{ auth.user?.user_id }}</el-descriptions-item>
          <el-descriptions-item label="用户名">{{ auth.user?.user_name }}</el-descriptions-item>
          <el-descriptions-item label="权限">{{ auth.roleLabel }}</el-descriptions-item>
          <el-descriptions-item label="所属学院">{{ auth.collegeName || '—（管理员不归属学院）' }}</el-descriptions-item>
          <el-descriptions-item label="账号状态">
            <el-tag :type="auth.user?.status === 1 ? 'success' : 'danger'" size="small">
              {{ auth.user?.status === 1 ? '启用' : '停用' }}
            </el-tag>
          </el-descriptions-item>
        </el-descriptions>

        <div class="identity__note">
          <el-icon><InfoFilled /></el-icon>
          <span>
            {{
              auth.isAdmin
                ? '管理员可维护全部业务数据、账号与基础配置。'
                : `当前账号数据范围锁定为「${auth.collegeName}」，只能查看与填报本学院责任数据。`
            }}
          </span>
        </div>
      </section>

      <!-- 修改密码 -->
      <section class="card card--pad">
        <div class="card-title">
          <h3>修改登录密码</h3>
          <small>修改后当前登录状态仍然有效</small>
        </div>
        <el-form ref="formRef" :model="form" :rules="rules" label-width="96px" class="pwd-form">
          <el-form-item label="原密码" prop="old_password">
            <el-input v-model="form.old_password" type="password" show-password placeholder="请输入当前密码" />
          </el-form-item>
          <el-form-item label="新密码" prop="new_password">
            <el-input v-model="form.new_password" type="password" show-password placeholder="至少 6 位" />
          </el-form-item>
          <el-form-item label="确认密码" prop="confirm_password">
            <el-input v-model="form.confirm_password" type="password" show-password placeholder="再次输入新密码" @keyup.enter="submit" />
          </el-form-item>
          <el-form-item>
            <el-button type="primary" :loading="saving" @click="submit">保存新密码</el-button>
            <el-button @click="reset">重置表单</el-button>
          </el-form-item>
        </el-form>

        <div class="pwd-tips">
          <h4>安全提示</h4>
          <ul>
            <li>密码至少 6 位，建议包含字母与数字组合。</li>
            <li>演示环境默认密码为 admin123 / 123456，正式使用前请务必修改。</li>
            <li>如忘记密码，管理员可在「用户管理」中重置账号密码。</li>
          </ul>
        </div>
      </section>
    </div>
  </div>
</template>

<script setup>
import { reactive, ref } from 'vue';
import { ElMessage } from 'element-plus';
import { authApi } from '../api';
import { useAuthStore } from '../store/auth';

const auth = useAuthStore();
const formRef = ref(null);
const saving = ref(false);

const form = reactive({
  old_password: '',
  new_password: '',
  confirm_password: ''
});

const validateConfirm = (rule, value, callback) => {
  if (value !== form.new_password) callback(new Error('两次输入的新密码不一致'));
  else callback();
};

const rules = {
  old_password: [{ required: true, message: '请输入原密码', trigger: 'blur' }],
  new_password: [
    { required: true, message: '请输入新密码', trigger: 'blur' },
    { min: 6, message: '新密码至少 6 位', trigger: 'blur' }
  ],
  confirm_password: [
    { required: true, message: '请再次输入新密码', trigger: 'blur' },
    { validator: validateConfirm, trigger: 'blur' }
  ]
};

function reset() {
  form.old_password = '';
  form.new_password = '';
  form.confirm_password = '';
  formRef.value?.clearValidate();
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
    await authApi.changePassword({ old_password: form.old_password, new_password: form.new_password });
    ElMessage.success('密码修改成功，请牢记新密码');
    reset();
  } catch (_) {
    /* 拦截器统一提示 */
  } finally {
    saving.value = false;
  }
}
</script>

<style scoped>
.profile-grid {
  display: grid;
  grid-template-columns: minmax(0, 0.9fr) minmax(0, 1.1fr);
  gap: 18px;
  align-items: start;
}

.identity__top {
  display: flex;
  align-items: center;
  gap: 16px;
  padding-bottom: 18px;
  border-bottom: 1px dashed var(--pc-line);
}

.identity__avatar {
  width: 60px;
  height: 60px;
  border-radius: 18px;
  display: grid;
  place-items: center;
  font-size: 24px;
  font-weight: 700;
  color: #fff;
  background: linear-gradient(135deg, #16c4b0, #0b8f86);
  box-shadow: 0 10px 22px -12px rgba(11, 143, 134, 0.9);
}

.identity__meta h3 {
  font-size: 19px;
  font-weight: 700;
  color: var(--pc-ink-900);
}

.identity__tags {
  display: flex;
  gap: 7px;
  margin-top: 7px;
}

.identity__desc {
  margin-top: 18px;
}

.identity__note {
  display: flex;
  gap: 8px;
  margin-top: 18px;
  padding: 12px 14px;
  border-radius: 10px;
  background: var(--pc-accent-soft);
  color: var(--pc-accent-deep);
  font-size: 12px;
  line-height: 1.7;
}

.identity__note .el-icon {
  margin-top: 2px;
  flex: none;
}

.pwd-form {
  margin-top: 6px;
}

.pwd-tips {
  margin-top: 8px;
  padding: 16px 18px;
  border-radius: 12px;
  background: var(--pc-card-sub);
  border: 1px dashed var(--pc-line);
}

.pwd-tips h4 {
  font-size: 12.5px;
  font-weight: 650;
  color: var(--pc-ink-900);
  margin-bottom: 8px;
}

.pwd-tips ul {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.pwd-tips li {
  position: relative;
  padding-left: 14px;
  font-size: 12px;
  color: var(--pc-muted);
  line-height: 1.65;
}

.pwd-tips li::before {
  content: '';
  position: absolute;
  left: 0;
  top: 8px;
  width: 5px;
  height: 5px;
  border-radius: 50%;
  background: var(--pc-accent);
}

@media (max-width: 1000px) {
  .profile-grid {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
