<template>
  <div class="chart-bar">
    <div v-if="showLegend" class="chart-bar__legend">
      <span v-for="item in series" :key="item.name" class="legend-item">
        <i :style="{ background: item.color }" />{{ item.name }}
      </span>
    </div>
    <div class="chart-bar__body" :style="{ height: `${height}px` }">
      <div class="chart-bar__grid">
        <span v-for="tick in 4" :key="tick" class="grid-line" />
      </div>
      <div class="chart-bar__groups">
        <div v-for="(group, groupIndex) in data" :key="group.label + groupIndex" class="bar-group">
          <div class="bar-group__bars">
            <div
              v-for="(bar, barIndex) in group.values"
              :key="barIndex"
              class="bar"
              :class="{ 'bar--hoverable': true }"
              :style="{ height: `${barHeight(bar)}%`, background: series[barIndex]?.color }"
              :title="`${group.label} · ${series[barIndex]?.name || ''}：${formatValue(bar)}`"
            >
              <span class="bar__tooltip">{{ formatValue(bar) }}</span>
            </div>
          </div>
          <div class="bar-group__label" :title="group.label">{{ group.label }}</div>
        </div>
      </div>
      <div class="chart-bar__axis">
        <span v-for="tick in 4" :key="tick" class="axis-label">{{ formatValue(maxValue - (maxValue / 3) * (tick - 1)) }}</span>
      </div>
    </div>
  </div>
</template>

<script setup>
import { computed } from 'vue';
import { formatInt } from '../utils/format';

const props = defineProps({
  data: { type: Array, default: () => [] },
  series: { type: Array, default: () => [{ name: '数值', color: '#12b8a6' }] },
  height: { type: Number, default: 240 },
  showLegend: { type: Boolean, default: true }
});

const maxValue = computed(() => {
  const all = props.data.flatMap((item) => (item.values || []).map((value) => Number(value) || 0));
  const max = Math.max(1, ...all);
  return Math.ceil(max / 5) * 5;
});

function barHeight(value) {
  const num = Number(value) || 0;
  return Math.max(num > 0 ? 3 : 0, (num / maxValue.value) * 100);
}

function formatValue(value) {
  return formatInt(value);
}
</script>

<style scoped>
.chart-bar {
  width: 100%;
}

.chart-bar__legend {
  display: flex;
  gap: 18px;
  margin-bottom: 14px;
  padding-left: 2px;
}

.legend-item {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 12px;
  color: var(--pc-text-2);
}

.legend-item i {
  width: 8px;
  height: 8px;
  border-radius: 2px;
}

.chart-bar__body {
  position: relative;
  padding: 6px 0 26px 38px;
}

.chart-bar__grid {
  position: absolute;
  inset: 6px 0 26px 38px;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  pointer-events: none;
}

.grid-line {
  height: 1px;
  background: var(--pc-line-soft);
}

.chart-bar__groups {
  position: relative;
  height: 100%;
  display: flex;
  align-items: stretch;
  gap: 6px;
}

.bar-group {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  justify-content: flex-end;
  position: relative;
}

.bar-group__bars {
  flex: 1;
  display: flex;
  align-items: flex-end;
  justify-content: center;
  gap: 4px;
  min-height: 0;
}

.bar {
  width: 42%;
  max-width: 22px;
  min-height: 0;
  border-radius: 4px 4px 2px 2px;
  position: relative;
  transition: filter 0.2s ease, transform 0.2s ease;
  animation: grow 0.6s cubic-bezier(0.22, 1, 0.36, 1) both;
  animation-delay: var(--delay, 0ms);
  transform-origin: bottom;
}

.bar:hover {
  filter: brightness(1.08);
}

.bar__tooltip {
  position: absolute;
  bottom: calc(100% + 6px);
  left: 50%;
  transform: translateX(-50%) translateY(4px);
  padding: 3px 7px;
  border-radius: 6px;
  background: var(--pc-ink-900);
  color: #fff;
  font-size: 11px;
  font-family: var(--pc-font-mono);
  white-space: nowrap;
  opacity: 0;
  pointer-events: none;
  transition: opacity 0.18s ease, transform 0.18s ease;
  z-index: 2;
}

.bar:hover .bar__tooltip {
  opacity: 1;
  transform: translateX(-50%) translateY(0);
}

.bar-group__label {
  position: absolute;
  bottom: -24px;
  left: 0;
  right: 0;
  text-align: center;
  font-size: 11px;
  color: var(--pc-muted);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.chart-bar__axis {
  position: absolute;
  inset: 6px auto 26px 0;
  width: 32px;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  align-items: flex-end;
  pointer-events: none;
}

.axis-label {
  font-size: 10px;
  color: var(--pc-faint);
  font-family: var(--pc-font-mono);
  transform: translateY(-4px);
}

@keyframes grow {
  from {
    transform: scaleY(0.02);
    opacity: 0.4;
  }
  to {
    transform: scaleY(1);
    opacity: 1;
  }
}
</style>
