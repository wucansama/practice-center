<template>
  <div class="page guide-page">
    <!-- 顶部：角色与快捷入口 -->
    <section class="guide-hero">
      <div class="guide-hero__main">
        <p class="guide-hero__eyebrow">SYSTEM GUIDE · 使用引导</p>
        <h2>{{ isAdmin ? '管理员操作流程' : '二级学院操作流程' }}</h2>
        <p class="guide-hero__desc">{{ currentGuide.headline }}。按下面的顺序操作即可完成日常业务。</p>
        <div class="guide-hero__actions">
          <el-button type="primary" @click="goFirstStep">
            <el-icon><Promotion /></el-icon>
            从第 1 步开始
          </el-button>
          <el-button @click="openDialog">
            <el-icon><Reading /></el-icon>
            弹窗速览
          </el-button>
          <el-button v-if="!isAdmin" text @click="currentRole = '管理员'">查看管理员流程</el-button>
          <el-button v-else text @click="currentRole = '二级学院'">查看学院流程</el-button>
        </div>
      </div>

      <div class="guide-hero__side">
        <div class="quick-card">
          <span class="quick-card__title">常用入口</span>
          <button v-for="item in quickLinks" :key="item.to" type="button" class="quick-item" @click="go(item.to)">
            <el-icon><component :is="item.icon" /></el-icon>
            <span>{{ item.label }}</span>
            <el-icon class="quick-item__arrow"><ArrowRight /></el-icon>
          </button>
        </div>
      </div>
    </section>

    <el-tabs v-model="activeTab" class="guide-tabs">
      <!-- 操作流程 -->
      <el-tab-pane label="操作流程" name="steps">
        <div class="role-bar">
          <span>当前查看：</span>
          <button
            v-for="item in roleNames"
            :key="item"
            type="button"
            class="role-chip"
            :class="{ 'is-active': currentRole === item }"
            @click="currentRole = item"
          >
            {{ item }}
          </button>
          <span class="role-bar__hint">共 {{ currentGuide.steps.length }} 步 · 每步都可以直接跳转到对应页面</span>
        </div>

        <div class="step-grid">
          <article v-for="(step, index) in currentGuide.steps" :key="step.key" class="step-card card">
            <header class="step-card__head">
              <span class="step-card__no">{{ String(index + 1).padStart(2, '0') }}</span>
              <div class="step-card__title">
                <el-icon><component :is="step.icon" /></el-icon>
                <h3>{{ step.title }}</h3>
              </div>
            </header>
            <p class="step-card__summary">{{ step.summary }}</p>
            <ul class="step-card__details">
              <li v-for="detail in step.details" :key="detail">
                <el-icon><CircleCheck /></el-icon>
                <span>{{ detail }}</span>
              </li>
            </ul>
            <footer class="step-card__foot">
              <button
                v-for="action in step.actions"
                :key="action.to"
                type="button"
                class="jump-btn"
                @click="go(action.to)"
              >
                {{ action.label }}
                <el-icon><ArrowRight /></el-icon>
              </button>
            </footer>
          </article>
        </div>
      </el-tab-pane>

      <!-- 字段说明 -->
      <el-tab-pane label="字段说明" name="fields">
        <div class="field-grid">
          <section v-for="group in FIELD_NOTES" :key="group.table" class="card field-card">
            <div class="card-title">
              <h3>{{ group.title }}</h3>
              <small>{{ group.table }}</small>
            </div>
            <div class="field-table">
              <div class="field-table__head">
                <span>字段</span><span>名称</span><span>填写说明</span>
              </div>
              <div v-for="field in group.fields" :key="field.name" class="field-row">
                <code>{{ field.name }}</code>
                <span class="field-label">{{ field.label }}</span>
                <span class="field-note">{{ field.note }}</span>
              </div>
            </div>
          </section>
        </div>
        <div class="tip-card">
          <el-icon><InfoFilled /></el-icon>
          <span>字段定义严格对应《数据库表结构设计说明书》§4；标注“必填”的字段在提交时由前后端双重校验。</span>
        </div>
      </el-tab-pane>

      <!-- 常见问题 -->
      <el-tab-pane label="常见问题" name="faq">
        <div class="card faq-card">
          <el-collapse v-model="openFaqs">
            <el-collapse-item v-for="(item, index) in FAQS" :key="index" :name="index">
              <template #title>
                <span class="faq-q">
                  <span class="faq-q__no">{{ String(index + 1).padStart(2, '0') }}</span>
                  {{ item.q }}
                </span>
              </template>
              <p class="faq-a">{{ item.a }}</p>
            </el-collapse-item>
          </el-collapse>
        </div>
      </el-tab-pane>
    </el-tabs>

    <GuideDialog v-model="dialogVisible" :role="currentRole" />
  </div>
</template>

<script setup>
import { computed, ref } from 'vue';
import { useRouter } from 'vue-router';
import { useAuthStore } from '../store/auth';
import { ROLE_GUIDES, FIELD_NOTES, FAQS } from '../utils/guide';
import GuideDialog from '../components/GuideDialog.vue';

const router = useRouter();
const auth = useAuthStore();

const isAdmin = computed(() => auth.isAdmin);
const roleNames = ['管理员', '二级学院'];
const currentRole = ref(auth.isAdmin ? '管理员' : '二级学院');
const activeTab = ref('steps');
const dialogVisible = ref(false);
const openFaqs = ref([0]);

const currentGuide = computed(() => ROLE_GUIDES[currentRole.value] || ROLE_GUIDES['管理员']);

const quickLinks = computed(() =>
  isAdmin.value
    ? [
        { label: '业务数据', icon: 'Tickets', to: '/data' },
        { label: '企业信息', icon: 'OfficeBuilding', to: '/enterprises' },
        { label: '任务管理', icon: 'CollectionTag', to: '/tasks' },
        { label: '运营管理', icon: 'SetUp', to: '/operations' },
        { label: '用户管理', icon: 'UserFilled', to: '/users' }
      ]
    : [
        { label: '业务数据', icon: 'Tickets', to: '/data' },
        { label: '企业信息', icon: 'OfficeBuilding', to: '/enterprises' },
        { label: '责任任务与运营计划', icon: 'Compass', to: '/my-scope' },
        { label: '数据总览', icon: 'DataBoard', to: '/dashboard' }
      ]
);

function go(path) {
  if (router.currentRoute.value.path === path) return;
  router.push(path);
}

function goFirstStep() {
  const first = currentGuide.value.steps[0];
  const action = first?.actions?.[0];
  if (action) go(action.to);
}

function openDialog() {
  dialogVisible.value = true;
}
</script>

<style scoped>
.guide-page {
  display: flex;
  flex-direction: column;
  gap: 18px;
}

/* ------------------------------- 顶部 ------------------------------- */
.guide-hero {
  display: flex;
  gap: 22px;
  justify-content: space-between;
  padding: 26px 30px;
  border-radius: var(--pc-radius-lg);
  background: radial-gradient(120% 150% at 0% 0%, #16495d 0%, #0d2b3a 52%, #071c26 100%);
  color: #dceff5;
  box-shadow: 0 22px 46px -34px rgba(5, 22, 31, 0.6);
  overflow: hidden;
  position: relative;
}

.guide-hero::after {
  content: '';
  position: absolute;
  width: 420px;
  height: 420px;
  right: -140px;
  top: -180px;
  border-radius: 50%;
  background: radial-gradient(circle, rgba(18, 184, 166, 0.22), transparent 64%);
  pointer-events: none;
}

.guide-hero__main {
  position: relative;
  z-index: 1;
  max-width: 680px;
}

.guide-hero__eyebrow {
  font-size: 10.5px;
  letter-spacing: 3px;
  color: #5fd9c9;
  font-family: var(--pc-font-mono);
  margin-bottom: 10px;
}

.guide-hero h2 {
  font-size: clamp(19px, 2vw, 25px);
  font-weight: 650;
  color: #f1fbfd;
  letter-spacing: -0.3px;
}

.guide-hero__desc {
  margin-top: 9px;
  font-size: 12.5px;
  line-height: 1.75;
  color: #93b7c6;
}

.guide-hero__actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-top: 18px;
}

.guide-hero__actions :deep(.el-button) {
  border-radius: 9px;
}

.guide-hero__actions :deep(.el-button.is-text) {
  color: #9fc9d6;
}

.guide-hero__side {
  position: relative;
  z-index: 1;
  flex: none;
}

.quick-card {
  width: 208px;
  padding: 14px;
  border-radius: 14px;
  background: rgba(255, 255, 255, 0.045);
  border: 1px solid rgba(255, 255, 255, 0.09);
  backdrop-filter: blur(6px);
}

.quick-card__title {
  display: block;
  font-size: 11px;
  letter-spacing: 1.4px;
  color: #7fa4b4;
  margin-bottom: 8px;
}

.quick-item {
  width: 100%;
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px 9px;
  border: none;
  border-radius: 8px;
  background: none;
  color: #c7e0e9;
  font-size: 12.5px;
  cursor: pointer;
  transition: background 0.18s ease, color 0.18s ease;
  text-align: left;
}

.quick-item:hover {
  background: rgba(18, 184, 166, 0.14);
  color: #ffffff;
}

.quick-item__arrow {
  margin-left: auto;
  font-size: 12px;
  color: #5d8899;
}

/* ------------------------------- Tabs ------------------------------- */
.guide-tabs :deep(.el-tabs__item) {
  font-size: 14px;
  font-weight: 600;
  color: var(--pc-muted);
}

.guide-tabs :deep(.el-tabs__item.is-active) {
  color: var(--pc-accent-deep);
}

.role-bar {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  margin-bottom: 14px;
  font-size: 12.5px;
  color: var(--pc-muted);
}

.role-chip {
  height: 28px;
  padding: 0 12px;
  border-radius: 999px;
  border: 1px solid var(--pc-line);
  background: #fff;
  color: var(--pc-text-2);
  font-size: 12px;
  cursor: pointer;
  transition: all 0.18s ease;
}

.role-chip:hover {
  border-color: var(--pc-accent);
  color: var(--pc-accent-strong);
}

.role-chip.is-active {
  background: var(--pc-accent-soft);
  border-color: rgba(18, 184, 166, 0.4);
  color: var(--pc-accent-deep);
  font-weight: 600;
}

.role-bar__hint {
  margin-left: auto;
  color: var(--pc-faint);
  font-size: 11.5px;
}

/* ------------------------------- 步骤卡片 ------------------------------- */
.step-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(360px, 1fr));
  gap: 16px;
}

.step-card {
  padding: 20px 22px 16px;
  display: flex;
  flex-direction: column;
  transition: transform 0.22s ease, box-shadow 0.22s ease, border-color 0.22s ease;
}

.step-card:hover {
  transform: translateY(-2px);
  box-shadow: var(--pc-shadow);
  border-color: #d3e2e9;
}

.step-card__head {
  display: flex;
  align-items: center;
  gap: 12px;
}

.step-card__no {
  font-family: var(--pc-font-mono);
  font-size: 22px;
  font-weight: 700;
  letter-spacing: -1px;
  color: #cfe0e7;
  line-height: 1;
}

.step-card__title {
  display: flex;
  align-items: center;
  gap: 8px;
}

.step-card__title .el-icon {
  color: var(--pc-accent-strong);
  font-size: 16px;
}

.step-card__title h3 {
  font-size: 14.5px;
  font-weight: 650;
  color: var(--pc-ink-900);
}

.step-card__summary {
  margin-top: 10px;
  font-size: 12.5px;
  line-height: 1.7;
  color: var(--pc-text-2);
}

.step-card__details {
  display: flex;
  flex-direction: column;
  gap: 6px;
  margin-top: 12px;
  flex: 1;
}

.step-card__details li {
  display: flex;
  gap: 7px;
  font-size: 12px;
  color: var(--pc-muted);
  line-height: 1.6;
}

.step-card__details .el-icon {
  color: var(--pc-accent);
  font-size: 13px;
  margin-top: 3px;
  flex: none;
}

.step-card__foot {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-top: 16px;
  padding-top: 13px;
  border-top: 1px dashed var(--pc-line);
}

.jump-btn {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  height: 28px;
  padding: 0 11px;
  border-radius: 7px;
  border: 1px solid var(--pc-line);
  background: var(--pc-card-sub);
  color: var(--pc-text-2);
  font-size: 12px;
  cursor: pointer;
  transition: all 0.18s ease;
}

.jump-btn:hover {
  border-color: var(--pc-accent);
  background: var(--pc-accent-soft);
  color: var(--pc-accent-deep);
}

/* ------------------------------- 字段说明 ------------------------------- */
.field-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(480px, 1fr));
  gap: 16px;
}

.field-card {
  padding: 20px 22px;
}

.field-table {
  border: 1px solid var(--pc-line-soft);
  border-radius: 10px;
  overflow: hidden;
}

.field-table__head {
  display: grid;
  grid-template-columns: 176px 132px minmax(0, 1fr);
  gap: 8px;
  padding: 8px 12px;
  background: #f7fbfc;
  border-bottom: 1px solid var(--pc-line-soft);
  font-size: 10.5px;
  font-weight: 600;
  letter-spacing: 0.4px;
  color: #526b7a;
}

.field-row {
  display: grid;
  grid-template-columns: 176px 132px minmax(0, 1fr);
  gap: 8px;
  padding: 8px 12px;
  border-bottom: 1px dashed var(--pc-line-soft);
  align-items: baseline;
}

.field-row:last-child {
  border-bottom: none;
}

.field-row code {
  font-family: var(--pc-font-mono);
  font-size: 11px;
  color: var(--pc-accent-deep);
  font-weight: 600;
}

.field-label {
  font-size: 12px;
  color: var(--pc-ink-900);
  font-weight: 500;
}

.field-note {
  font-size: 11.5px;
  color: var(--pc-muted);
  line-height: 1.55;
}

.tip-card {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-top: 14px;
  padding: 12px 16px;
  border-radius: 10px;
  background: var(--pc-accent-soft);
  color: var(--pc-accent-deep);
  font-size: 12px;
}

/* ------------------------------- FAQ ------------------------------- */
.faq-card {
  padding: 8px 22px;
}

.faq-card :deep(.el-collapse) {
  border: none;
}

.faq-card :deep(.el-collapse-item__header) {
  height: auto;
  padding: 15px 0;
  font-size: 13.5px;
  line-height: 1.6;
  border-bottom: 1px solid var(--pc-line-soft);
}

.faq-card :deep(.el-collapse-item__wrap) {
  border-bottom: 1px solid var(--pc-line-soft);
}

.faq-q {
  display: flex;
  align-items: baseline;
  gap: 10px;
  font-weight: 550;
  color: var(--pc-ink-900);
}

.faq-q__no {
  font-family: var(--pc-font-mono);
  font-size: 11px;
  color: var(--pc-accent-strong);
}

.faq-a {
  padding: 0 0 14px 26px;
  font-size: 12.5px;
  line-height: 1.8;
  color: var(--pc-text-2);
}

/* ------------------------------- 响应式 ------------------------------- */
@media (max-width: 1100px) {
  .guide-hero {
    flex-direction: column;
  }

  .quick-card {
    width: 100%;
  }

  .field-grid {
    grid-template-columns: minmax(0, 1fr);
  }
}

@media (max-width: 760px) {
  .step-grid {
    grid-template-columns: minmax(0, 1fr);
  }

  .field-table__head,
  .field-row {
    grid-template-columns: 130px minmax(0, 1fr);
  }

  .field-table__head span:nth-child(2),
  .field-label {
    display: none;
  }

  .role-bar__hint {
    margin-left: 0;
  }
}
</style>
