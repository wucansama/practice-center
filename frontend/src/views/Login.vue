<template>
  <div class="login">
    <!-- 左侧品牌区：内部系统，仅保留必要信息 -->
    <section class="brand">
      <div class="brand__grid" />
      <div class="brand__glow" />

      <header class="brand__top">
        <div class="brand__logo">
          <svg viewBox="0 0 40 40" aria-hidden="true">
            <defs>
              <linearGradient id="brandMark" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0" stop-color="#2bdcc6" />
                <stop offset="1" stop-color="#0a7d78" />
              </linearGradient>
            </defs>
            <rect x="1" y="1" width="38" height="38" rx="11" fill="url(#brandMark)" />
            <path d="M11.5 27.5V17l8.5-4.8 8.5 4.8v10.5" fill="none" stroke="#eafffb" stroke-width="2.6" stroke-linejoin="round" />
            <path d="M16.6 27.5v-7.2h6.8v7.2" fill="none" stroke="#eafffb" stroke-width="2.6" stroke-linejoin="round" />
          </svg>
          <span>实践中心 · 运营数据管理平台</span>
        </div>
        <span class="brand__ver">内部系统 · v2.0</span>
      </header>

      <div class="brand__body">
        <h1>运营数据管理平台</h1>
        <p class="brand__sub">任务计划、企业档案与运营指标，统一在一个系统内维护。</p>

        <ul class="brand__points">
          <li v-for="item in points" :key="item.title">
            <span class="point__icon"><el-icon><component :is="item.icon" /></el-icon></span>
            <span class="point__text">
              <strong>{{ item.title }}</strong>
              <small>{{ item.desc }}</small>
            </span>
          </li>
        </ul>

        <div class="brand__panel">
          <div class="panel__head">
            <span>数据模型</span>
            <span class="panel__tag">《数据库表结构设计说明书》</span>
          </div>
          <div class="panel__tables">
            <span v-for="table in tables" :key="table">{{ table }}</span>
          </div>
        </div>
      </div>

      <footer class="brand__foot">
        <button type="button" class="guide-link" @click="guideVisible = true">
          <el-icon><Reading /></el-icon>
          使用引导
        </button>
        <span class="brand__copy">雷浩牛逼！雷浩牛逼！雷浩牛逼！</span>
      </footer>
    </section>

    <!-- 右侧登录区 -->
    <section class="panel">
      <div class="card">
        <div class="card__head">
          <h2>账号登录</h2>
          <p>使用管理员分配的账号登录系统</p>
        </div>

        <el-alert
          v-if="serviceDown"
          class="service-alert"
          type="error"
          :closable="false"
          show-icon
          title="后端或数据库未就绪"
        >
          <template #default>
            <span class="alert-text">
              当前无法连接数据库，请先在服务器运行 <code>start.ps1</code>（Linux：<code>bash start.sh</code>）启动 MySQL 与后端，然后
              <button type="button" class="retry" @click="checkService">重新检测</button>
            </span>
            <span v-if="lastError" class="alert-detail">最近一次失败：{{ lastError }}</span>
          </template>
        </el-alert>

        <el-alert
          v-if="!serviceDown && schemaMissing.length"
          class="service-alert"
          type="warning"
          :closable="false"
          show-icon
          title="数据库缺少业务表"
        >
          <template #default>
            <span class="alert-text">
              缺少表：<code>{{ schemaMissing.join(', ') }}</code>。请在服务器执行
              <code>cd backend &amp;&amp; node scripts/ensure-db.js</code>（或直接重新运行 <code>bash start.sh</code>）自动建表，然后
              <button type="button" class="retry" @click="checkService">重新检测</button>
            </span>
          </template>
        </el-alert>

        <el-form ref="formRef" :model="form" :rules="rules" class="form" @submit.prevent>
          <el-form-item prop="user_name">
            <el-input
              v-model="form.user_name"
              size="large"
              placeholder="用户名"
              :prefix-icon="User"
              autocomplete="username"
              @keyup.enter="submit"
            />
          </el-form-item>
          <el-form-item prop="password">
            <el-input
              v-model="form.password"
              size="large"
              type="password"
              show-password
              placeholder="密码"
              :prefix-icon="Lock"
              autocomplete="current-password"
              @keyup.enter="submit"
            />
          </el-form-item>
          <el-button class="submit" type="primary" size="large" :loading="loading" @click="submit">
            {{ loading ? '登录中…' : '登 录' }}
          </el-button>
        </el-form>

        <div class="card__foot">
          <button type="button" class="guide-link guide-link--dark" @click="guideVisible = true">
            <el-icon><Reading /></el-icon>
            首次使用？查看使用引导
          </button>
          <div class="demo" v-if="showDemo">
            <span>演示账号</span>
            <button type="button" @click="fill('admin', 'admin123')">管理员 admin / admin123</button>
            <button type="button" @click="fill('****学院', '123456')">学院 ****学院 / 123456</button>
          </div>
        </div>
      </div>

      <p class="copyright">© {{ year }} 实践中心 · 内部运营数据管理平台</p>
      <p v-if="serviceInfo" class="instance-line">
        <span class="dot" :class="serviceInfo.db === 'ok' && !schemaMissing.length ? 'is-ok' : 'is-bad'" />
        后端实例 #{{ serviceInfo.pid }} · 数据库{{ serviceInfo.db === 'ok' ? '正常' : '异常' }}
        <template v-if="serviceInfo.schemaReady !== undefined">
          · 业务表 {{ serviceInfo.tables || 0 }}/6
        </template>
        · 启动于 {{ startedText }}
      </p>
    </section>

    <GuideDialog v-model="guideVisible" role="管理员" />
  </div>
</template>

<script setup>
import { computed, onMounted, reactive, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { ElMessage } from 'element-plus';
import { Lock, User } from '@element-plus/icons-vue';
import { useAuthStore } from '../store/auth';
import { healthApi } from '../api';
import GuideDialog from '../components/GuideDialog.vue';

const router = useRouter();
const route = useRoute();
const auth = useAuthStore();

const formRef = ref(null);
const loading = ref(false);
const guideVisible = ref(false);
const serviceDown = ref(false);
const serviceInfo = ref(null);
const lastError = ref('');
const showDemo = ref(true);
const year = new Date().getFullYear();

const form = reactive({ user_name: '', password: '' });

const rules = {
  user_name: [{ required: true, message: '请输入用户名', trigger: 'blur' }],
  password: [{ required: true, message: '请输入密码', trigger: 'blur' }]
};

const points = [
  { icon: 'Tickets', title: '业务数据', desc: '计划与完成人数、学时、收入指标填报' },
  { icon: 'OfficeBuilding', title: '企业档案', desc: '合作企业、资质与责任学院归属' },
  { icon: 'DataBoard', title: '统计看板', desc: '学院、任务、月度维度汇总与趋势' }
];

const tables = ['user', 'task_name', 'task_operation', 'college', 'data', 'enterprise'];

const schemaMissing = computed(() => {
  if (serviceDown.value) return [];
  return serviceInfo.value?.missingTables || [];
});

const startedText = computed(() => {
  const iso = serviceInfo.value?.startedAt;
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleString('zh-CN', { hour12: false });
});

async function checkService() {
  try {
    const data = await healthApi.check();
    serviceInfo.value = data;
    serviceDown.value = data?.db === 'down';
  } catch (_) {
    serviceDown.value = true;
    serviceInfo.value = null;
  }
}

function fill(userName, password) {
  form.user_name = userName;
  form.password = password;
}

async function submit() {
  if (loading.value) return;
  try {
    await formRef.value.validate();
  } catch (_) {
    return;
  }
  loading.value = true;
  try {
    const user = await auth.login({ user_name: form.user_name.trim(), password: form.password });
    ElMessage.success(`欢迎回来，${user.user_name}`);
    const redirect = typeof route.query.redirect === 'string' ? route.query.redirect : '/dashboard';
    router.replace(redirect.startsWith('/') ? redirect : '/dashboard');
  } catch (error) {
    const code = error?.code || 0;
    lastError.value = `HTTP ${code || '—'}${serviceInfo.value?.pid ? ` · 实例 #${serviceInfo.value.pid}` : ''}`;
    if (code === 503 || code >= 500) serviceDown.value = true;
    checkService();
    ElMessage.error(error?.message || '登录失败');
  } finally {
    loading.value = false;
  }
}

onMounted(checkService);
</script>

<style scoped>
.login {
  min-height: 100vh;
  display: grid;
  grid-template-columns: minmax(420px, 1.05fr) minmax(420px, 0.95fr);
  background: #f6f9fa;
}

/* ------------------------------- 品牌区 ------------------------------- */
.brand {
  position: relative;
  display: flex;
  flex-direction: column;
  padding: 34px 56px 30px;
  color: #d8ecf3;
  background: radial-gradient(120% 110% at 6% 0%, #123f52 0%, #0a2533 48%, #05141d 100%);
  overflow: hidden;
}

.brand__grid {
  position: absolute;
  inset: 0;
  background-image: linear-gradient(rgba(255, 255, 255, 0.032) 1px, transparent 1px),
    linear-gradient(90deg, rgba(255, 255, 255, 0.032) 1px, transparent 1px);
  background-size: 46px 46px;
  mask-image: radial-gradient(72% 64% at 36% 24%, #000 12%, transparent 82%);
}

.brand__glow {
  position: absolute;
  width: 620px;
  height: 620px;
  right: -260px;
  top: -240px;
  border-radius: 50%;
  background: radial-gradient(circle, rgba(18, 184, 166, 0.26), transparent 62%);
  filter: blur(6px);
}

.brand__top {
  position: relative;
  z-index: 1;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
}

.brand__logo {
  display: flex;
  align-items: center;
  gap: 11px;
  font-size: 13px;
  letter-spacing: 0.8px;
  color: #b7d5e1;
}

.brand__logo svg {
  width: 34px;
  height: 34px;
}

.brand__ver {
  font-size: 11px;
  color: #6c94a5;
  letter-spacing: 0.5px;
  padding: 4px 10px;
  border-radius: 999px;
  border: 1px solid rgba(255, 255, 255, 0.12);
}

.brand__body {
  position: relative;
  z-index: 1;
  margin: auto 0;
  max-width: 520px;
  padding: 36px 0;
}

.brand__body h1 {
  font-size: clamp(26px, 2.4vw, 34px);
  font-weight: 650;
  letter-spacing: -0.6px;
  color: #f3fbfd;
}

.brand__sub {
  margin-top: 12px;
  font-size: 13.5px;
  line-height: 1.8;
  color: #96bac9;
}

.brand__points {
  display: flex;
  flex-direction: column;
  gap: 14px;
  margin-top: 34px;
}

.brand__points li {
  display: flex;
  gap: 12px;
  align-items: flex-start;
}

.point__icon {
  width: 34px;
  height: 34px;
  flex: none;
  border-radius: 10px;
  display: grid;
  place-items: center;
  font-size: 16px;
  color: #43e2cc;
  background: rgba(18, 184, 166, 0.12);
  border: 1px solid rgba(18, 184, 166, 0.22);
}

.point__text {
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding-top: 1px;
}

.point__text strong {
  font-size: 13.5px;
  font-weight: 600;
  color: #e6f5f9;
}

.point__text small {
  font-size: 12px;
  color: #7fa4b4;
  line-height: 1.6;
}

.brand__panel {
  margin-top: 34px;
  padding: 14px 16px;
  border-radius: 14px;
  background: rgba(255, 255, 255, 0.035);
  border: 1px solid rgba(255, 255, 255, 0.08);
}

.panel__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  font-size: 11.5px;
  color: #7fa4b4;
}

.panel__tag {
  font-size: 10.5px;
  color: #5d8899;
}

.panel__tables {
  display: flex;
  flex-wrap: wrap;
  gap: 7px;
  margin-top: 10px;
}

.panel__tables span {
  font-family: var(--pc-font-mono);
  font-size: 11px;
  padding: 3px 9px;
  border-radius: 6px;
  color: #8fc7d3;
  background: rgba(18, 184, 166, 0.1);
  border: 1px solid rgba(18, 184, 166, 0.16);
}

.brand__foot {
  position: relative;
  z-index: 1;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  font-size: 11.5px;
  color: #5a7f90;
}

.guide-link {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 0;
  border: none;
  background: none;
  font-size: 12px;
  font-weight: 500;
  color: #4fd6c5;
  cursor: pointer;
  transition: color 0.2s ease;
}

.guide-link:hover {
  color: #8ff0e2;
}

.guide-link--dark {
  color: var(--pc-accent-strong);
}

.guide-link--dark:hover {
  color: var(--pc-accent-deep);
}

.brand__copy {
  letter-spacing: 0.3px;
}

/* ------------------------------- 登录区 ------------------------------- */
.panel {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 20px;
  padding: 40px 36px;
  background:
    radial-gradient(90% 60% at 100% 0%, rgba(18, 184, 166, 0.07), transparent 60%),
    linear-gradient(180deg, #f8fbfc, #eef5f7);
}

.card {
  width: 100%;
  max-width: 396px;
  padding: 36px 34px 26px;
  background: #fff;
  border: 1px solid var(--pc-line);
  border-radius: 20px;
  box-shadow: 0 24px 60px -40px rgba(9, 40, 52, 0.45), 0 1px 3px rgba(9, 40, 52, 0.04);
  animation: pc-fade-up 0.45s cubic-bezier(0.22, 1, 0.36, 1) both;
}

.card__head h2 {
  font-size: 22px;
  font-weight: 700;
  letter-spacing: -0.4px;
  color: var(--pc-ink-900);
}

.card__head p {
  margin-top: 7px;
  font-size: 12.5px;
  color: var(--pc-muted);
}

.service-alert {
  margin-top: 18px;
  border-radius: 10px;
}

.alert-text {
  font-size: 12px;
  line-height: 1.6;
}

.alert-text code {
  font-family: var(--pc-font-mono);
  font-size: 11.5px;
  padding: 1px 5px;
  border-radius: 4px;
  background: rgba(229, 72, 77, 0.1);
}

.retry {
  border: none;
  background: none;
  padding: 0;
  font-size: 12px;
  font-weight: 600;
  color: var(--pc-danger);
  text-decoration: underline;
  cursor: pointer;
}

.form {
  margin-top: 22px;
}

.form :deep(.el-form-item) {
  margin-bottom: 16px;
}

.form :deep(.el-input__wrapper) {
  padding: 5px 14px;
  border-radius: 11px;
}

.form :deep(.el-input__inner) {
  height: 38px;
}

.submit {
  width: 100%;
  height: 45px;
  margin-top: 6px;
  font-size: 14px;
  letter-spacing: 3px;
  border-radius: 11px;
}

.card__foot {
  margin-top: 22px;
  padding-top: 16px;
  border-top: 1px dashed var(--pc-line);
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.demo {
  display: flex;
  flex-direction: column;
  gap: 5px;
  font-size: 11.5px;
  color: var(--pc-faint);
}

.demo button {
  border: none;
  background: none;
  padding: 0;
  text-align: left;
  font-size: 11.5px;
  font-family: var(--pc-font-mono);
  color: var(--pc-muted);
  cursor: pointer;
  transition: color 0.2s ease;
}

.demo button:hover {
  color: var(--pc-accent-strong);
}

.copyright {
  font-size: 11px;
  color: var(--pc-faint);
  letter-spacing: 0.3px;
}

.alert-detail {
  display: block;
  margin-top: 6px;
  font-family: var(--pc-font-mono);
  font-size: 11px;
  color: var(--pc-danger);
  opacity: 0.85;
}

.instance-line {
  display: flex;
  align-items: center;
  gap: 6px;
  margin-top: 6px;
  font-size: 10.5px;
  color: #9fb2be;
  font-family: var(--pc-font-mono);
  letter-spacing: -0.1px;
}

.instance-line .dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  flex: none;
}

.instance-line .dot.is-ok {
  background: #12b8a6;
  box-shadow: 0 0 6px rgba(18, 184, 166, 0.7);
}

.instance-line .dot.is-bad {
  background: #e5484d;
  box-shadow: 0 0 6px rgba(229, 72, 77, 0.7);
}

/* ------------------------------- 响应式 ------------------------------- */
@media (max-width: 1024px) {
  .login {
    grid-template-columns: minmax(0, 1fr);
  }

  .brand {
    display: none;
  }

  .panel {
    min-height: 100vh;
    background: radial-gradient(120% 90% at 50% 0%, #123f52 0%, #0b2431 55%, #05161f 100%);
  }

  .card {
    box-shadow: 0 24px 70px -28px rgba(0, 0, 0, 0.55);
  }

  .copyright {
    color: #5f8496;
  }
}
</style>
