<template>
  <div class="donut">
    <div class="donut__chart" :style="{ width: `${size}px`, height: `${size}px` }">
      <svg :viewBox="`0 0 ${size} ${size}`" :width="size" :height="size">
        <circle :cx="center" :cy="center" :r="radius" :stroke="trackColor" :stroke-width="thickness" fill="none" />
        <circle
          v-for="item in segments"
          :key="item.label"
          :cx="center"
          :cy="center"
          :r="radius"
          :stroke="item.color"
          :stroke-width="thickness"
          fill="none"
          stroke-linecap="round"
          :stroke-dasharray="`${item.length} ${circumference - item.length}`"
          :stroke-dashoffset="-item.offset"
          :transform="`rotate(-90 ${center} ${center})`"
          class="donut__seg"
        >
          <title>{{ item.label }}：{{ formatter(item.value) }}（{{ item.percent }}%）</title>
        </circle>
      </svg>
      <div class="donut__center">
        <strong>{{ centerValue }}</strong>
        <span>{{ centerLabel }}</span>
      </div>
    </div>
    <ul v-if="showLegend" class="donut__legend">
      <li v-for="item in segments" :key="item.label">
        <i :style="{ background: item.color }" />
        <span class="donut__label" :title="item.label">{{ item.label }}</span>
        <span class="donut__value">{{ formatter(item.value) }}</span>
        <span class="donut__percent">{{ item.percent }}%</span>
      </li>
    </ul>
  </div>
</template>

<script setup>
import { computed } from 'vue';
import { formatInt } from '../utils/format';

const props = defineProps({
  data: { type: Array, default: () => [] },
  size: { type: Number, default: 168 },
  thickness: { type: Number, default: 20 },
  centerLabel: { type: String, default: '' },
  centerValue: { type: [String, Number], default: '' },
  formatter: { type: Function, default: formatInt },
  showLegend: { type: Boolean, default: true },
  trackColor: { type: String, default: '#eef4f7' }
});

const PALETTE = ['#12b8a6', '#3b82f6', '#f0a93a', '#7c6cf5', '#ef7c8e', '#35b0d6', '#8fbf4d'];

const center = computed(() => props.size / 2);
const radius = computed(() => (props.size - props.thickness) / 2 - 2);
const circumference = computed(() => 2 * Math.PI * radius.value);
const total = computed(() => props.data.reduce((sum, item) => sum + (Number(item.value) || 0), 0));

const segments = computed(() => {
  let offset = 0;
  return props.data.map((item, index) => {
    const value = Number(item.value) || 0;
    const ratio = total.value ? value / total.value : 0;
    const length = ratio * circumference.value;
    const segment = {
      label: item.label,
      value,
      color: item.color || PALETTE[index % PALETTE.length],
      length,
      offset,
      percent: (ratio * 100).toFixed(1)
    };
    offset += length;
    return segment;
  });
});
</script>

<style scoped>
.donut {
  display: flex;
  align-items: center;
  gap: 24px;
  flex-wrap: wrap;
  justify-content: center;
}

.donut__chart {
  position: relative;
  flex: none;
}

.donut__chart svg {
  display: block;
}

.donut__seg {
  transition: opacity 0.2s ease;
  animation: donut-in 0.7s cubic-bezier(0.22, 1, 0.36, 1) both;
}

.donut__chart:hover .donut__seg {
  opacity: 0.72;
}

.donut__seg:hover {
  opacity: 1 !important;
}

.donut__center {
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  pointer-events: none;
}

.donut__center strong {
  font-family: var(--pc-font-mono);
  font-size: 23px;
  font-weight: 700;
  color: var(--pc-ink-900);
  letter-spacing: -0.8px;
  line-height: 1.1;
}

.donut__center span {
  font-size: 11px;
  color: var(--pc-faint);
  margin-top: 2px;
}

.donut__legend {
  flex: 1;
  min-width: 170px;
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.donut__legend li {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 12.5px;
  color: var(--pc-text-2);
}

.donut__legend i {
  width: 8px;
  height: 8px;
  border-radius: 2px;
  flex: none;
}

.donut__label {
  flex: 1;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.donut__value {
  font-family: var(--pc-font-mono);
  font-weight: 600;
  color: var(--pc-ink-900);
}

.donut__percent {
  width: 46px;
  text-align: right;
  font-family: var(--pc-font-mono);
  font-size: 11.5px;
  color: var(--pc-faint);
}

@keyframes donut-in {
  from {
    opacity: 0;
    stroke-dashoffset: 0;
  }
  to {
    opacity: 1;
  }
}
</style>
