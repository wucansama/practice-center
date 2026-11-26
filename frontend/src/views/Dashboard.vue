<template>
  <div class="page dashboard">
    <!-- 顶部概览条 -->
    <section class="hero">
      <div class="hero__main">
        <p class="hero__eyebrow">{{ greeting }}，{{ auth.displayName }}</p>
        <h2>
          {{ auth.isAdmin ? '全中心运营数据' : `${auth.collegeName || '本学院'}运营数据` }}
          <em>共 {{ formatInt(counts.data) }} 条</em>
        </h2>
        <div class="hero__meta">
          <span class="hero__chip">
            <el-icon><Calendar /></el-icon>{{ todayText }}
          </span>
          <span class="hero__chip">
            <el-icon><Lock /></el-icon>{{ auth.isAdmin ? '数据范围：全中心' : `数据范围：${auth.collegeName || '未绑定学院'}` }}
          </span>
          <span class="hero__chip hero__chip--ghost">
            <el-icon><Refresh /></el-icon>数据更新于 {{ updatedAt }}
          </span>
        </div>
      </div>
      <div class="hero__side">
        <div class="hero__kpi">
          <span>计划人数</span>
          <strong>{{ formatInt(totals.plan_people) }}</strong>
        </div>
        <div class="hero__kpi">
          <span>完成人数</span>
          <strong>{{ formatInt(totals.completed_people) }}</strong>
        </div>
        <div class="hero__kpi">
          <span>实际收入</span>
          <strong>{{ formatMoneyShort(totals.actual_income) }}</strong>
        </div>
        <div class="hero__rings">
          <i /><i /><i />
        </div>
      </div>
    </section>

    <!-- 常用操作 -->
    <section class="quick-bar">
      <div class="quick-bar__label">
        <el-icon><MagicStick /></el-icon>
        常用操作
      </div>
      <div class="quick-bar__items">
        <button v-for="item in quickActions" :key="item.to" type="button" class="quick-action" @click="router.push(item.to)">
          <el-icon><component :is="item.icon" /></el-icon>
          <span>{{ item.label }}</span>
          <el-icon class="quick-action__arrow"><ArrowRight /></el-icon>
        </button>
      </div>
      <router-link to="/guide" class="quick-bar__guide">
        <el-icon><QuestionFilled /></el-icon>
        使用引导
      </router-link>
    </section>

    <!-- 指标卡 -->
    <section class="stat-grid">
      <StatCard
        v-for="card in cards"
        :key="card.label"
        :label="card.label"
        :value="card.value"
        :unit="card.unit"
        :hint="card.hint"
        :icon="card.icon"
        :tone="card.tone"
        :spark="card.spark"
      />
    </section>

    <!-- 图表区 -->
    <section class="grid-2">
      <div class="card card--pad">
        <div class="card-title">
          <h3>学院维度：计划人数 / 完成人数</h3>
          <small>{{ auth.isAdmin ? '全部二级学院' : auth.collegeName }}</small>
        </div>
        <ChartBar
          v-if="collegeChart.data.length"
          :data="collegeChart.data"
          :series="[
            { name: '计划人数', color: '#12b8a6' },
            { name: '完成人数', color: '#3b82f6' }
          ]"
          :height="252"
        />
        <EmptyState v-else icon="DataLine" title="暂无学院维度数据" description="录入业务数据后这里会自动汇总各学院的人数指标。" />
      </div>

      <div class="card card--pad">
        <div class="card-title">
          <h3>任务分布</h3>
          <small>按实际收入占比</small>
        </div>
        <ChartDonut
          v-if="taskDonut.length"
          :data="taskDonut"
          :size="172"
          :center-value="formatInt(totals.data_count)"
          center-label="业务数据"
          :formatter="formatMoneyShort"
        />
        <EmptyState v-else icon="PieChart" title="暂无任务数据" />
      </div>
    </section>

    <section class="grid-2 grid-2--uneven">
      <div class="card card--pad">
        <div class="card-title">
          <h3>近 12 个月收入趋势</h3>
          <small>预期 / 实际（元）</small>
        </div>
        <ChartLine
          v-if="monthlyChart.labels.length"
          :labels="monthlyChart.labels"
          :series="monthlyChart.series"
          :height="248"
          :formatter="formatMoneyShort"
        />
        <EmptyState v-else icon="TrendCharts" title="暂无月度数据" description="业务数据的起始时间会被用于月度聚合。" />
      </div>

      <div class="card card--pad">
        <div class="card-title">
          <h3>运营计划 TOP5</h3>
          <small>按实际收入</small>
        </div>
        <ul v-if="topOperations.length" class="rank-list">
          <li v-for="(item, index) in topOperations" :key="item.operation_id || item.operation_name">
            <span class="rank-list__no" :class="`rank-list__no--${index + 1}`">{{ index + 1 }}</span>
            <div class="rank-list__body">
              <div class="rank-list__row">
                <span class="rank-list__name" :title="item.operation_name">{{ item.operation_name }}</span>
                <span class="rank-list__value">{{ formatMoneyShort(item.actual_income) }}</span>
              </div>
              <div class="rank-list__bar">
                <i :style="{ width: `${rankPercent(item)}%`, background: rankColors[index % rankColors.length] }" />
              </div>
              <div class="rank-list__meta">
                <span>{{ item.task_name || '未关联任务' }}</span>
                <span class="divider-dot" />
                <span>{{ item.data_count }} 条数据</span>
                <span class="divider-dot" />
                <span>完成率 {{ formatRate(item.completed_people, item.plan_people) }}</span>
              </div>
            </div>
          </li>
        </ul>
        <EmptyState v-else icon="SetUp" title="暂无运营计划数据" />
      </div>
    </section>

    <!-- 最近业务数据 -->
    <section class="card">
      <div class="toolbar">
        <div class="card-title" style="margin: 0">
          <h3>最近业务数据</h3>
          <small>按数据 ID 倒序展示最近 5 条</small>
        </div>
        <el-button plain type="primary" @click="router.push({ name: 'data' })">
          查看全部
          <el-icon class="el-icon--right"><ArrowRight /></el-icon>
        </el-button>
      </div>
      <el-table :data="recent" v-loading="loading" style="width: 100%">
        <el-table-column prop="project_name" label="项目名称" min-width="200" show-overflow-tooltip>
          <template #default="{ row }">
            <span class="strong">{{ row.project_name || '未命名项目' }}</span>
          </template>
        </el-table-column>
        <el-table-column prop="college_name" label="责任学院" min-width="130" />
        <el-table-column prop="task_name" label="所属任务" min-width="120">
          <template #default="{ row }">
            <el-tag size="small" type="info">{{ row.task_name || '未关联' }}</el-tag>
          </template>
        </el-table-column>
        <el-table-column label="计划 / 完成人数" min-width="130" align="right">
          <template #default="{ row }">
            <span class="num">{{ formatInt(row.plan_people) }} / {{ formatInt(row.completed_people) }}</span>
          </template>
        </el-table-column>
        <el-table-column label="实际收入" min-width="130" align="right">
          <template #default="{ row }">
            <span class="money strong">{{ formatMoney(row.actual_income) }}</span>
          </template>
        </el-table-column>
        <el-table-column label="运营周期" min-width="170">
          <template #default="{ row }">
            <span class="muted num">{{ formatDate(row.start_time) }} ~ {{ formatDate(row.end_time) }}</span>
          </template>
        </el-table-column>
        <el-table-column prop="responsible_person" label="责任人" min-width="120" />
        <template #empty>
          <EmptyState icon="Tickets" title="还没有业务数据" description="点击下方按钮开始录入第一条任务运营数据。" />
        </template>
      </el-table>
    </section>
  </div>
</template>

<script setup>
import { computed, onMounted, ref } from 'vue';
import { useRouter } from 'vue-router';
import { statsApi } from '../api';
import { useAuthStore } from '../store/auth';
import { formatDate, formatInt, formatMoney, formatMoneyShort, formatRate } from '../utils/format';
import StatCard from '../components/StatCard.vue';
import ChartBar from '../components/ChartBar.vue';
import ChartLine from '../components/ChartLine.vue';
import ChartDonut from '../components/ChartDonut.vue';
import EmptyState from '../components/EmptyState.vue';

const router = useRouter();
const auth = useAuthStore();

const loading = ref(true);
const data = ref(null);
const rankColors = ['#12b8a6', '#3b82f6', '#f0a93a', '#7c6cf5', '#ef7c8e'];

const quickActions = computed(() =>
  auth.isAdmin
    ? [
        { label: '录入业务数据', icon: 'Tickets', to: '/data' },
        { label: '维护运营计划', icon: 'SetUp', to: '/operations' },
        { label: '新增企业', icon: 'OfficeBuilding', to: '/enterprises' },
        { label: '管理账号', icon: 'UserFilled', to: '/users' }
      ]
    : [
        { label: '填报业务数据', icon: 'Tickets', to: '/data' },
        { label: '责任任务与运营计划', icon: 'Compass', to: '/my-scope' },
        { label: '维护本学院企业', icon: 'OfficeBuilding', to: '/enterprises' },
        { label: '查看统计', icon: 'DataBoard', to: '/dashboard' }
      ]
);

const greeting = computed(() => {
  const hour = new Date().getHours();
  if (hour < 6) return '夜深了';
  if (hour < 12) return '上午好';
  if (hour < 14) return '中午好';
  if (hour < 18) return '下午好';
  return '晚上好';
});

const todayText = computed(() => {
  const now = new Date();
  const week = ['日', '一', '二', '三', '四', '五', '六'][now.getDay()];
  return `${now.getFullYear()} 年 ${now.getMonth() + 1} 月 ${now.getDate()} 日 · 周${week}`;
});

const updatedAt = computed(() => {
  const now = new Date();
  return `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
});

const counts = computed(() => data.value?.counts || {});
const totals = computed(() => data.value?.totals || {});
const byCollege = computed(() => data.value?.by_college || []);
const byTask = computed(() => data.value?.by_task || []);
const byOperation = computed(() => data.value?.by_operation || []);
const monthly = computed(() => data.value?.monthly || []);
const recent = computed(() => data.value?.recent || []);

const sparkOf = (field) => monthly.value.map((item) => Number(item[field]) || 0);

const cards = computed(() => [
  {
    label: '业务数据',
    value: formatInt(counts.value.data),
    unit: '条',
    hint: `覆盖 ${formatInt(counts.value.operation)} 个运营计划`,
    icon: 'Tickets',
    tone: 'teal',
    spark: sparkOf('data_count')
  },
  {
    label: '运营任务数',
    value: formatInt(totals.value.operation_count),
    unit: '个',
    hint: `${formatInt(counts.value.task)} 个任务 / ${formatInt(counts.value.operation)} 个运营计划`,
    icon: 'SetUp',
    tone: 'blue',
    spark: sparkOf('operation_count')
  },
  {
    label: '计划人数',
    value: formatInt(totals.value.plan_people),
    unit: '人',
    hint: `完成 ${formatInt(totals.value.completed_people)} 人`,
    icon: 'User',
    tone: 'violet',
    spark: sparkOf('plan_people')
  },
  {
    label: '计划学时',
    value: formatInt(totals.value.plan_hours),
    unit: '学时',
    hint: `完成 ${formatInt(totals.value.completed_hours)} 学时`,
    icon: 'Clock',
    tone: 'blue',
    spark: sparkOf('plan_hours')
  },
  {
    label: '预期收入',
    value: formatMoneyShort(totals.value.expected_income),
    unit: '元',
    hint: '按运营计划预估',
    icon: 'TrendCharts',
    tone: 'gold',
    spark: sparkOf('expected_income')
  },
  {
    label: '实际收入',
    value: formatMoneyShort(totals.value.actual_income),
    unit: '元',
    hint: `达成率 ${formatRate(totals.value.actual_income, totals.value.expected_income)}`,
    icon: 'Wallet',
    tone: 'teal',
    spark: sparkOf('actual_income')
  }
]);

const collegeChart = computed(() => ({
  data: byCollege.value.slice(0, 7).map((item) => ({
    label: item.college_name,
    values: [item.plan_people, item.completed_people]
  }))
}));

const taskDonut = computed(() =>
  byTask.value
    .filter((item) => Number(item.actual_income) > 0)
    .slice(0, 6)
    .map((item, index) => ({
      label: item.task_name,
      value: item.actual_income,
      color: rankColors[index % rankColors.length]
    }))
);

const monthlyChart = computed(() => ({
  labels: monthly.value.map((item) => item.month),
  series: [
    { name: '预期收入', color: '#f0a93a', values: monthly.value.map((item) => Number(item.expected_income) || 0) },
    { name: '实际收入', color: '#12b8a6', values: monthly.value.map((item) => Number(item.actual_income) || 0) }
  ]
}));

const topOperations = computed(() =>
  [...byOperation.value].sort((a, b) => Number(b.actual_income) - Number(a.actual_income)).slice(0, 5)
);

function rankPercent(item) {
  const max = Number(topOperations.value[0]?.actual_income) || 1;
  return Math.max(4, (Number(item.actual_income) / max) * 100);
}

async function load() {
  loading.value = true;
  try {
    data.value = await statsApi.overview();
  } catch (_) {
    data.value = null;
  } finally {
    loading.value = false;
  }
}

onMounted(load);
</script>

<style scoped>
.dashboard {
  display: flex;
  flex-direction: column;
  gap: 20px;
}

/* ---------------------------------- 常用操作 ---------------------------------- */
.quick-bar {
  display: flex;
  align-items: center;
  gap: 14px;
  flex-wrap: wrap;
  padding: 12px 18px;
  background: var(--pc-card);
  border: 1px solid var(--pc-line);
  border-radius: var(--pc-radius);
  box-shadow: var(--pc-shadow-xs);
}

.quick-bar__label {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 12.5px;
  font-weight: 600;
  color: var(--pc-ink-900);
  padding-right: 14px;
  border-right: 1px solid var(--pc-line-soft);
}

.quick-bar__label .el-icon {
  color: var(--pc-accent-strong);
}

.quick-bar__items {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.quick-action {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 32px;
  padding: 0 12px;
  border-radius: 9px;
  border: 1px solid var(--pc-line);
  background: var(--pc-card-sub);
  color: var(--pc-text-2);
  font-size: 12.5px;
  cursor: pointer;
  transition: all 0.18s ease;
}

.quick-action:hover {
  border-color: var(--pc-accent);
  background: var(--pc-accent-soft);
  color: var(--pc-accent-deep);
  transform: translateY(-1px);
}

.quick-action .el-icon {
  font-size: 14px;
}

.quick-action__arrow {
  font-size: 11px !important;
  color: var(--pc-faint);
}

.quick-bar__guide {
  margin-left: auto;
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font-size: 12px;
  font-weight: 500;
  color: var(--pc-accent-strong);
}

.quick-bar__guide:hover {
  color: var(--pc-accent-deep);
}

/* ---------------------------------- 概览横幅 ---------------------------------- */
.hero {
  position: relative;
  display: flex;
  justify-content: space-between;
  gap: 30px;
  padding: 28px 32px;
  border-radius: var(--pc-radius-lg);
  background: radial-gradient(120% 160% at 0% 0%, #16495d 0%, #0d2b3a 48%, #071c26 100%);
  color: #dceff5;
  overflow: hidden;
  box-shadow: 0 24px 50px -34px rgba(5, 22, 31, 0.65);
}

.hero::before {
  content: '';
  position: absolute;
  inset: 0;
  background-image: linear-gradient(rgba(255, 255, 255, 0.03) 1px, transparent 1px),
    linear-gradient(90deg, rgba(255, 255, 255, 0.03) 1px, transparent 1px);
  background-size: 38px 38px;
  mask-image: radial-gradient(70% 90% at 20% 0%, #000 10%, transparent 80%);
}

.hero__main {
  position: relative;
  z-index: 1;
  max-width: 640px;
}

.hero__eyebrow {
  font-size: 12px;
  letter-spacing: 2px;
  color: #6fd7c8;
  margin-bottom: 10px;
  font-weight: 600;
}

.hero h2 {
  font-size: clamp(19px, 2vw, 26px);
  line-height: 1.5;
  font-weight: 650;
  color: #f2fbfd;
  letter-spacing: -0.3px;
}

.hero h2 em {
  font-style: normal;
  color: #43e2cc;
  padding: 0 2px;
}

.hero__meta {
  display: flex;
  flex-wrap: wrap;
  gap: 9px;
  margin-top: 18px;
}

.hero__chip {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 28px;
  padding: 0 12px;
  border-radius: 999px;
  font-size: 11.5px;
  color: #b3d3df;
  background: rgba(255, 255, 255, 0.07);
  border: 1px solid rgba(255, 255, 255, 0.08);
}

.hero__chip--ghost {
  background: transparent;
  color: #7ba2b3;
  border-color: transparent;
  padding-left: 2px;
}

.hero__side {
  position: relative;
  z-index: 1;
  display: flex;
  gap: 28px;
  align-items: flex-start;
  padding-top: 4px;
}

.hero__kpi {
  display: flex;
  flex-direction: column;
  gap: 3px;
  min-width: 86px;
}

.hero__kpi span {
  font-size: 11px;
  color: #7ba2b3;
  letter-spacing: 0.5px;
}

.hero__kpi strong {
  font-family: var(--pc-font-mono);
  font-size: 22px;
  font-weight: 700;
  color: #ffffff;
  letter-spacing: -0.6px;
  white-space: nowrap;
}

.hero__rings {
  position: absolute;
  right: -40px;
  bottom: -110px;
  width: 260px;
  height: 260px;
  pointer-events: none;
}

.hero__rings i {
  position: absolute;
  inset: 0;
  border-radius: 50%;
  border: 1px solid rgba(18, 184, 166, 0.25);
}

.hero__rings i:nth-child(2) {
  inset: 42px;
  border-color: rgba(18, 184, 166, 0.16);
}

.hero__rings i:nth-child(3) {
  inset: 88px;
  background: radial-gradient(circle, rgba(18, 184, 166, 0.2), transparent 70%);
  border-color: transparent;
}

/* ---------------------------------- 指标卡 ---------------------------------- */
.stat-grid {
  display: grid;
  grid-template-columns: repeat(6, minmax(0, 1fr));
  gap: 14px;
}

/* ---------------------------------- 图表区 ---------------------------------- */
.grid-2 {
  display: grid;
  grid-template-columns: minmax(0, 1.55fr) minmax(0, 1fr);
  gap: 18px;
}

.grid-2--uneven {
  grid-template-columns: minmax(0, 1.5fr) minmax(0, 1fr);
}

.rank-list {
  display: flex;
  flex-direction: column;
  gap: 15px;
}

.rank-list li {
  display: flex;
  gap: 12px;
}

.rank-list__no {
  flex: none;
  width: 22px;
  height: 22px;
  border-radius: 7px;
  display: grid;
  place-items: center;
  font-size: 11.5px;
  font-weight: 700;
  font-family: var(--pc-font-mono);
  background: #eef4f7;
  color: #6b8090;
  margin-top: 1px;
}

.rank-list__no--1 {
  background: linear-gradient(135deg, #16c4b0, #0b8f86);
  color: #fff;
}
.rank-list__no--2 {
  background: #eaf1fe;
  color: #2563eb;
}
.rank-list__no--3 {
  background: #fdf3e0;
  color: #9a6b12;
}

.rank-list__body {
  flex: 1;
  min-width: 0;
}

.rank-list__row {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 10px;
}

.rank-list__name {
  font-size: 13px;
  font-weight: 600;
  color: var(--pc-ink-900);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.rank-list__value {
  font-family: var(--pc-font-mono);
  font-size: 12.5px;
  font-weight: 600;
  color: var(--pc-text-2);
  white-space: nowrap;
}

.rank-list__bar {
  height: 5px;
  border-radius: 5px;
  background: #eef4f7;
  margin: 7px 0 5px;
  overflow: hidden;
}

.rank-list__bar i {
  display: block;
  height: 100%;
  border-radius: 5px;
  transition: width 0.6s cubic-bezier(0.22, 1, 0.36, 1);
}

.rank-list__meta {
  display: flex;
  align-items: center;
  font-size: 11px;
  color: var(--pc-faint);
}

/* ---------------------------------- 响应式 ---------------------------------- */
@media (max-width: 1760px) {
  .stat-grid {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
}

@media (max-width: 1100px) {
  .hero {
    flex-direction: column;
    padding: 24px;
  }
  .hero__side {
    gap: 32px;
  }
  .grid-2,
  .grid-2--uneven {
    grid-template-columns: minmax(0, 1fr);
  }
}

@media (max-width: 760px) {
  .stat-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
  .hero__side {
    flex-wrap: wrap;
    gap: 18px;
  }
}
</style>
