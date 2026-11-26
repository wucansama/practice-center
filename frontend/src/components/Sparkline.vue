<template>
  <svg :width="width" :height="height" :viewBox="`0 0 ${width} ${height}`" class="sparkline" aria-hidden="true">
    <defs>
      <linearGradient :id="gradId" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" :stop-color="color" stop-opacity="0.26" />
        <stop offset="100%" :stop-color="color" stop-opacity="0" />
      </linearGradient>
    </defs>
    <path :d="areaPath" :fill="`url(#${gradId})`" />
    <path :d="linePath" fill="none" :stroke="color" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" />
    <circle v-if="points.length" :cx="points[points.length - 1].x" :cy="points[points.length - 1].y" r="2.4" :fill="color" />
  </svg>
</template>

<script setup>
import { computed } from 'vue';

const props = defineProps({
  values: { type: Array, default: () => [] },
  color: { type: String, default: '#12b8a6' },
  width: { type: Number, default: 96 },
  height: { type: Number, default: 34 }
});

const gradId = `spark-${Math.random().toString(36).slice(2, 9)}`;

const points = computed(() => {
  const values = props.values.map((value) => Number(value) || 0);
  if (!values.length) return [];
  const max = Math.max(...values);
  const min = Math.min(...values);
  const span = max - min || 1;
  const pad = 3;
  const innerWidth = props.width - pad * 2;
  const innerHeight = props.height - pad * 2;
  return values.map((value, index) => ({
    x: pad + (index * innerWidth) / Math.max(1, values.length - 1),
    y: pad + innerHeight - ((value - min) / span) * innerHeight
  }));
});

const linePath = computed(() =>
  points.value.map((point, index) => `${index === 0 ? 'M' : 'L'}${point.x.toFixed(1)},${point.y.toFixed(1)}`).join(' ')
);

const areaPath = computed(() => {
  if (!points.value.length) return '';
  const first = points.value[0];
  const last = points.value[points.value.length - 1];
  const bottom = props.height;
  return `${linePath.value} L${last.x.toFixed(1)},${bottom} L${first.x.toFixed(1)},${bottom} Z`;
});
</script>

<style scoped>
.sparkline {
  display: block;
  overflow: visible;
}
</style>
