<template>
  <div class="empty">
    <div class="empty__icon">
      <el-icon><component :is="icon" /></el-icon>
    </div>
    <h4>{{ title }}</h4>
    <p v-if="description">{{ description }}</p>
    <div v-if="$slots.action" class="empty__action">
      <slot name="action" />
    </div>
  </div>
</template>

<script setup>
defineProps({
  icon: { type: String, default: 'Files' },
  title: { type: String, default: '暂无数据' },
  description: { type: String, default: '' }
});
</script>

<style scoped>
.empty {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  padding: 44px 20px;
  text-align: center;
}

.empty__icon {
  width: 54px;
  height: 54px;
  border-radius: 16px;
  display: grid;
  place-items: center;
  background: var(--pc-accent-soft);
  color: var(--pc-accent-strong);
  font-size: 24px;
  margin-bottom: 14px;
}

.empty h4 {
  font-size: 14.5px;
  font-weight: 600;
  color: var(--pc-ink-900);
}

.empty p {
  margin-top: 5px;
  font-size: 12.5px;
  color: var(--pc-muted);
  max-width: 420px;
  line-height: 1.6;
}

.empty__action {
  margin-top: 14px;
}
</style>
