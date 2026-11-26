<template>
  <div class="chart-line">
    <div v-if="showLegend" class="chart-line__legend">
      <span v-for="item in series" :key="item.name" class="legend-item">
        <i :style="{ background: item.color }" />{{ item.name }}
      </span>
    </div>
    <div ref="wrapRef" class="chart-line__body" :style="{ height: `${height}px` }">
      <svg :viewBox="`0 0 ${viewWidth} ${height}`" preserveAspectRatio="none" class="chart-line__svg">
        <defs>
          <linearGradient v-for="(item, index) in series" :id="`line-grad-${uid}-${index}`" :key="index" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" :stop-color="item.color" stop-opacity="0.22" />
            <stop offset="100%" :stop-color="item.color" stop-opacity="0" />
          </linearGradient>
        </defs>
        <line v-for="tick in 4" :key="tick" :x1="0" :x2="viewWidth" :y1="gridY(tick)" :y2="gridY(tick)" class="grid" />
        <g v-for="(item, index) in series" :key="item.name">
          <path v-if="area" :d="areaPath(item, index)" :fill="`url(#line-grad-${uid}-${index})`" />
          <path :d="linePath(item)" fill="none" :stroke="item.color" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round" />
          <circle
            v-for="(point, pointIndex) in pointsOf(item)"
            :key="pointIndex"
            :cx="point.x"
            :cy="point.y"
            r="3"
            fill="#fff"
            :stroke="item.color"
            stroke-width="2"
            class="dot"
          >
            <title>{{ labels[pointIndex] }} · {{ item.name }}：{{ formatter(item.values[pointIndex]) }}</title>
          </circle>
        </g>
      </svg>
      <div class="chart-line__axis">
        <span v-for="(label, index) in labels" :key="label + index" class="x-label" :style="{ left: `${xPercent(index)}%` }">
          {{ shortLabel(label) }}
        </span>
      </div>
      <div class="chart-line__ticks">
        <span v-for="tick in 4" :key="tick">{{ formatter(maxValue - (maxValue / 3) * (tick - 1)) }}</span>
      </div>
    </div>
  </div>
</template>

<script setup>
import { computed, ref } from 'vue';
import { formatInt } from '../utils/format';

const props = defineProps({
  labels: { type: Array, default: () => [] },
  series: { type: Array, default: () => [] },
  height: { type: Number, default: 260 },
  area: { type: Boolean, default: true },
  showLegend: { type: Boolean, default: true },
  formatter: { type: Function, default: formatInt }
});

const wrapRef = ref(null);
const viewWidth = 600;
const uid = Math.random().toString(36).slice(2, 8);

const maxValue = computed(() => {
  const all = props.series.flatMap((item) => (item.values || []).map((value) => Number(value) || 0));
  const max = Math.max(1, ...all);
  return Math.ceil(max / 4) * 4;
});

const padding = { top: 8, bottom: 26, left: 0, right: 0 };
const plotHeight = computed(() => props.height - padding.top - padding.bottom);

function pointsOf(item) {
  const values = (item.values || []).map((value) => Number(value) || 0);
  const count = Math.max(1, values.length - 1);
  return values.map((value, index) => ({
    x: (index / count) * viewWidth,
    y: padding.top + plotHeight.value - (value / maxValue.value) * plotHeight.value
  }));
}

function linePath(item) {
  return pointsOf(item)
    .map((point, index) => `${index === 0 ? 'M' : 'L'}${point.x.toFixed(1)},${point.y.toFixed(1)}`)
    .join(' ');
}

function areaPath(item, index) {
  const points = pointsOf(item);
  if (!points.length) return '';
  const bottom = padding.top + plotHeight.value;
  const last = points[points.length - 1];
  const first = points[0];
  return `${linePath(item)} L${last.x.toFixed(1)},${bottom} L${first.x.toFixed(1)},${bottom} Z`;
}

function gridY(tick) {
  return padding.top + (plotHeight.value / 4) * tick;
}

function xPercent(index) {
  const count = Math.max(1, props.labels.length - 1);
  return (index / count) * 100;
}

function shortLabel(label) {
  if (!label) return '';
  return String(label).replace(/^\d{4}-/, '').replace(/-/g, '/');
}
</script>

<style scoped>
.chart-line {
  width: 100%;
}

.chart-line__legend {
  display: flex;
  gap: 18px;
  margin-bottom: 12px;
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

.chart-line__body {
  position: relative;
  padding: 8px 0 0 0;
}

.chart-line__svg {
  width: 100%;
  height: calc(100% - 26px);
  display: block;
  overflow: visible;
}

.grid {
  stroke: var(--pc-line-soft);
  stroke-width: 1;
  vector-effect: non-scaling-stroke;
}

.dot {
  opacity: 0;
  transition: opacity 0.18s ease;
  cursor: pointer;
}

.chart-line__svg:hover .dot {
  opacity: 1;
}

.chart-line__axis {
  position: absolute;
  left: 0;
  right: 0;
  bottom: 0;
  height: 26px;
}

.x-label {
  position: absolute;
  top: 0;
  transform: translateX(-50%);
  font-size: 10.5px;
  color: var(--pc-faint);
  font-family: var(--pc-font-mono);
  white-space: nowrap;
}

.chart-line__ticks {
  position: absolute;
  top: 6px;
  bottom: 26px;
  left: 2px;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  pointer-events: none;
}

.chart-line__ticks span {
  font-size: 10px;
  color: var(--pc-faint);
  font-family: var(--pc-font-mono);
  background: rgba(255, 255, 255, 0.82);
  padding: 0 2px;
  transform: translateY(-4px);
}
</style>
