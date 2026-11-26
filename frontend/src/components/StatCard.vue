<template>
  <div class="stat" :class="`stat--${tone}`">
    <div class="stat__head">
      <span class="stat__icon"><el-icon><component :is="icon" /></el-icon></span>
      <span class="stat__label">{{ label }}</span>
    </div>
    <div class="stat__value">
      <span class="stat__num">{{ value }}</span>
      <span v-if="unit" class="stat__unit">{{ unit }}</span>
      <Sparkline v-if="spark && spark.length" class="stat__spark" :values="spark" :color="sparkColor" :height="28" :width="68" />
    </div>
    <div class="stat__foot">
      <span v-if="trend !== null && trend !== undefined" class="stat__trend" :class="trend >= 0 ? 'is-up' : 'is-down'">
        <el-icon><CaretTop v-if="trend >= 0" /><CaretBottom v-else /></el-icon>
        {{ Math.abs(trend).toFixed(1) }}%
      </span>
      <span class="stat__hint">{{ hint }}</span>
    </div>
  </div>
</template>

<script setup>
import { computed } from 'vue';
import Sparkline from './Sparkline.vue';

const props = defineProps({
  label: { type: String, required: true },
  value: { type: [String, Number], default: '—' },
  unit: { type: String, default: '' },
  hint: { type: String, default: '' },
  icon: { type: String, default: 'DataLine' },
  tone: { type: String, default: 'teal' },
  trend: { type: Number, default: null },
  spark: { type: Array, default: () => [] }
});

const sparkColor = computed(
  () =>
    ({
      teal: '#12b8a6',
      blue: '#3b82f6',
      gold: '#f0a93a',
      violet: '#7c6cf5',
      danger: '#e5484d'
    })[props.tone] || '#12b8a6'
);
</script>

<style scoped>
.stat {
  position: relative;
  padding: 18px 20px 16px;
  background: var(--pc-card);
  border: 1px solid var(--pc-line);
  border-radius: var(--pc-radius);
  box-shadow: var(--pc-shadow-xs);
  overflow: hidden;
  transition: transform 0.24s ease, box-shadow 0.24s ease, border-color 0.24s ease;
}

.stat::before {
  content: '';
  position: absolute;
  inset: 0 auto auto 0;
  width: 100%;
  height: 3px;
  background: linear-gradient(90deg, var(--tone-color), transparent 72%);
  opacity: 0.85;
}

.stat:hover {
  transform: translateY(-2px);
  box-shadow: var(--pc-shadow);
  border-color: #d3e2e9;
}

.stat--teal {
  --tone-color: #12b8a6;
  --tone-soft: #e4f8f4;
  --tone-ink: #07766f;
}
.stat--blue {
  --tone-color: #3b82f6;
  --tone-soft: #eaf1fe;
  --tone-ink: #1d4ed8;
}
.stat--gold {
  --tone-color: #f0a93a;
  --tone-soft: #fdf3e0;
  --tone-ink: #9a6b12;
}
.stat--violet {
  --tone-color: #7c6cf5;
  --tone-soft: #f0edfe;
  --tone-ink: #5b4bd6;
}
.stat--danger {
  --tone-color: #e5484d;
  --tone-soft: #fdeced;
  --tone-ink: #b4222a;
}

.stat__head {
  display: flex;
  align-items: center;
  gap: 9px;
}

.stat__icon {
  width: 28px;
  height: 28px;
  display: grid;
  place-items: center;
  border-radius: 8px;
  background: var(--tone-soft);
  color: var(--tone-ink);
  font-size: 15px;
}

.stat__label {
  font-size: 12.5px;
  color: var(--pc-muted);
  font-weight: 550;
  letter-spacing: 0.2px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.stat__value {
  display: flex;
  align-items: baseline;
  gap: 5px;
  margin-top: 12px;
}

.stat__num {
  font-family: var(--pc-font-mono);
  font-size: 27px;
  line-height: 1.05;
  font-weight: 700;
  letter-spacing: -1px;
  color: var(--pc-ink-900);
  font-variant-numeric: tabular-nums;
}

.stat__unit {
  font-size: 12px;
  color: var(--pc-faint);
  font-weight: 500;
}

.stat__foot {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-top: 10px;
  min-height: 18px;
  font-size: 11.5px;
  color: var(--pc-faint);
}

.stat__trend {
  display: inline-flex;
  align-items: center;
  gap: 2px;
  padding: 1px 7px;
  border-radius: var(--pc-radius-pill);
  font-weight: 600;
  font-family: var(--pc-font-mono);
}

.stat__trend.is-up {
  background: var(--pc-accent-soft);
  color: var(--pc-accent-deep);
}

.stat__trend.is-down {
  background: var(--pc-danger-soft);
  color: #b4222a;
}

.stat__hint {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.stat__spark {
  margin-left: auto;
  align-self: center;
  opacity: 0.9;
  pointer-events: none;
  flex: none;
}

@media (max-width: 640px) {
  .stat {
    padding: 15px 15px 13px;
  }

  .stat__spark {
    display: none;
  }

  .stat__num {
    font-size: 23px;
  }

  .stat__label {
    font-size: 11.5px;
  }

  .stat__foot {
    margin-top: 7px;
    font-size: 11px;
  }
}
</style>
