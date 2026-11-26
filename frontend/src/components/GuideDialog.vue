<template>
  <el-dialog
    :model-value="modelValue"
    width="720px"
    top="7vh"
    class="guide-dialog"
    append-to-body
    :show-close="true"
    @update:model-value="(value) => emit('update:modelValue', value)"
  >
    <template #header>
      <div class="dlg-head">
        <span class="dlg-head__icon"><el-icon><Reading /></el-icon></span>
        <div class="dlg-head__text">
          <h3>使用引导</h3>
          <p>按顺序完成下面的操作即可开始使用，全部功能都围绕“基础数据 → 业务数据 → 统计”展开</p>
        </div>
      </div>
    </template>

    <div class="guide-body">
      <div class="role-switch">
        <button
          v-for="item in roleNames"
          :key="item"
          type="button"
          class="role-btn"
          :class="{ 'is-active': currentRole === item }"
          @click="currentRole = item"
        >
          <el-icon><component :is="item === '管理员' ? 'UserFilled' : 'School'" /></el-icon>
          {{ item }}
        </button>
        <span class="role-hint">{{ currentGuide.headline }}</span>
      </div>

      <ol class="steps">
        <li v-for="(step, index) in currentGuide.steps" :key="step.key" class="step">
          <span class="step__index">{{ index + 1 }}</span>
          <div class="step__body">
            <div class="step__title">
              <el-icon><component :is="step.icon" /></el-icon>
              <strong>{{ step.title }}</strong>
              <div class="step__actions">
                <button
                  v-for="action in step.actions"
                  :key="action.to"
                  type="button"
                  class="mini-link"
                  @click="go(action.to)"
                >
                  {{ action.label }}
                  <el-icon><ArrowRight /></el-icon>
                </button>
              </div>
            </div>
            <p class="step__summary">{{ step.summary }}</p>
            <ul class="step__details">
              <li v-for="detail in step.details" :key="detail">{{ detail }}</li>
            </ul>
          </div>
        </li>
      </ol>

      <div class="guide-foot">
        <button type="button" class="full-link" @click="openFullGuide">
          <el-icon><Document /></el-icon>
          查看完整使用手册（字段说明与常见问题）
        </button>
      </div>
    </div>

    <template #footer>
      <div class="dlg-footer">
        <el-checkbox v-if="showDismiss" v-model="dismiss">下次登录不再自动提示</el-checkbox>
        <div class="dlg-footer__right">
          <el-button @click="close">稍后再说</el-button>
          <el-button type="primary" @click="start">开始使用</el-button>
        </div>
      </div>
    </template>
  </el-dialog>
</template>

<script setup>
import { computed, ref, watch } from 'vue';
import { useRouter } from 'vue-router';
import { useAuthStore } from '../store/auth';
import { ROLE_GUIDES } from '../utils/guide';

const props = defineProps({
  modelValue: { type: Boolean, default: false },
  role: { type: String, default: '' },
  showDismiss: { type: Boolean, default: false }
});

const emit = defineEmits(['update:modelValue', 'dismiss']);

const router = useRouter();
const auth = useAuthStore();
const roleNames = ['管理员', '二级学院'];
const currentRole = ref('管理员');
const dismiss = ref(true);

watch(
  () => props.modelValue,
  (visible) => {
    if (!visible) return;
    const fallback = props.role || auth.roleLabel || '管理员';
    currentRole.value = ROLE_GUIDES[fallback] ? fallback : '管理员';
    dismiss.value = true;
  }
);

const currentGuide = computed(() => ROLE_GUIDES[currentRole.value] || ROLE_GUIDES['管理员']);

function close() {
  emit('update:modelValue', false);
}

function start() {
  if (props.showDismiss && dismiss.value) emit('dismiss');
  close();
}

function go(path) {
  close();
  if (router.currentRoute.value.path === path) return;
  router.push(path);
}

function openFullGuide() {
  close();
  router.push('/guide');
}
</script>

<style scoped>
.guide-dialog :deep(.el-dialog__header) {
  padding: 22px 26px 16px;
}

.guide-dialog :deep(.el-dialog__body) {
  padding: 4px 26px 8px;
  max-height: 64vh;
}

.guide-dialog :deep(.el-dialog__footer) {
  padding: 14px 26px 18px;
}

.dlg-head {
  display: flex;
  gap: 13px;
}

.dlg-head__icon {
  width: 40px;
  height: 40px;
  flex: none;
  border-radius: 12px;
  display: grid;
  place-items: center;
  font-size: 19px;
  color: var(--pc-accent-deep);
  background: var(--pc-accent-soft);
}

.dlg-head__text h3 {
  font-size: 17px;
  font-weight: 700;
  color: var(--pc-ink-900);
}

.dlg-head__text p {
  margin-top: 4px;
  font-size: 12.5px;
  color: var(--pc-muted);
  line-height: 1.6;
}

.role-switch {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  padding: 12px 0 16px;
  border-bottom: 1px dashed var(--pc-line);
}

.role-btn {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 32px;
  padding: 0 13px;
  border-radius: 9px;
  border: 1px solid var(--pc-line);
  background: #fff;
  color: var(--pc-text-2);
  font-size: 12.5px;
  font-weight: 500;
  cursor: pointer;
  transition: all 0.2s ease;
}

.role-btn:hover {
  border-color: var(--pc-accent);
  color: var(--pc-accent-strong);
}

.role-btn.is-active {
  background: var(--pc-accent-soft);
  border-color: rgba(18, 184, 166, 0.45);
  color: var(--pc-accent-deep);
  font-weight: 600;
}

.role-hint {
  margin-left: auto;
  font-size: 11.5px;
  color: var(--pc-faint);
}

.steps {
  display: flex;
  flex-direction: column;
  padding: 6px 0 2px;
}

.step {
  position: relative;
  display: flex;
  gap: 14px;
  padding: 16px 0 16px;
  border-bottom: 1px solid var(--pc-line-soft);
}

.step:last-child {
  border-bottom: none;
}

.step__index {
  flex: none;
  width: 26px;
  height: 26px;
  border-radius: 8px;
  display: grid;
  place-items: center;
  font-family: var(--pc-font-mono);
  font-size: 12px;
  font-weight: 700;
  color: #fff;
  background: linear-gradient(135deg, #16c4b0, #0b8f86);
  margin-top: 2px;
}

.step__body {
  flex: 1;
  min-width: 0;
}

.step__title {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.step__title strong {
  font-size: 14px;
  font-weight: 650;
  color: var(--pc-ink-900);
}

.step__title > .el-icon {
  color: var(--pc-accent-strong);
  font-size: 15px;
}

.step__actions {
  display: flex;
  gap: 6px;
  margin-left: auto;
  flex-wrap: wrap;
}

.mini-link {
  display: inline-flex;
  align-items: center;
  gap: 2px;
  border: none;
  background: none;
  padding: 2px 4px;
  font-size: 11.5px;
  color: var(--pc-accent-strong);
  cursor: pointer;
  border-radius: 5px;
  transition: background 0.2s ease;
}

.mini-link:hover {
  background: var(--pc-accent-soft);
}

.step__summary {
  margin-top: 5px;
  font-size: 12.5px;
  color: var(--pc-text-2);
  line-height: 1.65;
}

.step__details {
  display: flex;
  flex-direction: column;
  gap: 4px;
  margin-top: 7px;
}

.step__details li {
  position: relative;
  padding-left: 13px;
  font-size: 12px;
  color: var(--pc-muted);
  line-height: 1.6;
}

.step__details li::before {
  content: '';
  position: absolute;
  left: 0;
  top: 8px;
  width: 4px;
  height: 4px;
  border-radius: 50%;
  background: #b9cbd4;
}

.guide-foot {
  padding: 14px 0 6px;
}

.full-link {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  border: none;
  background: none;
  padding: 0;
  font-size: 12px;
  font-weight: 550;
  color: var(--pc-text-2);
  cursor: pointer;
  transition: color 0.2s ease;
}

.full-link:hover {
  color: var(--pc-accent-strong);
}

.dlg-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.dlg-footer__right {
  display: flex;
  gap: 10px;
  margin-left: auto;
}

@media (max-width: 640px) {
  .guide-dialog :deep(.el-dialog) {
    width: 94vw;
  }

  .step__actions {
    margin-left: 0;
  }

  .dlg-footer {
    flex-direction: column-reverse;
    align-items: stretch;
  }
}
</style>
