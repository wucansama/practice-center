<template>
  <div class="page">
    <!-- 说明横幅 -->
    <section class="scope-note">
      <span class="scope-note__icon"><el-icon><InfoFilled /></el-icon></span>
      <div class="scope-note__body">
        <strong>这里是「{{ auth.collegeName || '本学院' }}」的责任范围</strong>
        <p>本学院的运营数据在「业务数据」页填报与维护，本页只读展示你涉及到的任务名称与运营计划。</p>
      </div>
      <el-button plain type="primary" @click="router.push({ name: 'data' })">
        前往业务数据
        <el-icon class="el-icon--right"><ArrowRight /></el-icon>
      </el-button>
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

    <!-- 任务分组 -->
    <div v-loading="loading" class="data-card scope-card">
      <div class="toolbar">
        <div class="card-title scope-card__title">
          <h3>按任务名称分组</h3>
          <small>共 {{ formatInt(groups.length) }} 个任务 / {{ formatInt(scopeList.length) }} 个运营计划</small>
        </div>
        <div class="toolbar__right">
          <el-tag size="small" type="info">
            <el-icon><School /></el-icon>
            {{ auth.collegeName || '未绑定学院' }}
          </el-tag>
        </div>
      </div>

      <div v-if="groups.length" class="task-groups">
        <section v-for="group in groups" :key="group.task_name" class="task-group">
          <header class="task-group__head">
            <div class="task-group__title">
              <span class="task-group__badge"><el-icon><CollectionTag /></el-icon></span>
              <div class="task-group__meta">
                <h4>{{ group.task_name }}</h4>
                <p class="muted">
                  {{ formatInt(group.operations.length) }} 个运营计划
                  <span class="divider-dot" />
                  {{ formatInt(group.data_count) }} 条数据
                </p>
              </div>
            </div>
            <div class="task-group__metrics">
              <div class="metric">
                <span>计划 / 完成人数</span>
                <strong class="num">{{ formatInt(group.plan_people) }} / {{ formatInt(group.completed_people) }}</strong>
              </div>
              <div class="metric">
                <span>实际收入</span>
                <strong class="money">{{ formatMoney(group.actual_income) }}</strong>
              </div>
              <div class="metric metric--rate">
                <span>完成率 {{ formatRate(group.completed_people, group.plan_people) }}</span>
                <el-progress
                  :percentage="progressOf(group.completed_people, group.plan_people)"
                  :stroke-width="6"
                  :show-text="false"
                  :color="progressColor(group.completed_people, group.plan_people)"
                />
              </div>
            </div>
          </header>

          <div class="op-list">
            <div class="op-row op-row--head">
              <span>运营计划</span>
              <span>数据条数</span>
              <span>计划 / 完成人数</span>
              <span>实际收入</span>
              <span>完成率</span>
            </div>
            <div v-for="op in group.operations" :key="op.operation_id" class="op-row">
              <div class="op-row__name">
                <span class="strong" :title="op.operation_name">{{ op.operation_name }}</span>
                <small class="muted">预期收入 {{ formatMoneyShort(op.expected_income) }}</small>
              </div>
              <span class="op-row__cell num">
                <span class="op-row__label">数据条数</span>{{ formatInt(op.data_count) }} 条
              </span>
              <span class="op-row__cell num">
                <span class="op-row__label">计划 / 完成人数</span>
                {{ formatInt(op.plan_people) }} / {{ formatInt(op.completed_people) }} 人
              </span>
              <span class="op-row__cell money strong">
                <span class="op-row__label">实际收入</span>{{ formatMoney(op.actual_income) }}
              </span>
              <div class="op-row__rate">
                <span class="op-row__label">完成率</span>
                <el-progress
                  :percentage="progressOf(op.completed_people, op.plan_people)"
                  :stroke-width="6"
                  :show-text="false"
                  :color="progressColor(op.completed_people, op.plan_people)"
                />
                <span class="num">{{ formatRate(op.completed_people, op.plan_people) }}</span>
              </div>
            </div>
          </div>
        </section>
      </div>

      <EmptyState
        v-else-if="!loading"
        icon="Compass"
        title="暂无责任范围内的运营计划"
        description="当前学院还没有填报业务数据。前往「业务数据」页录入后，这里会自动汇总你涉及的任务与运营计划。"
      >
        <template #action>
          <el-button type="primary" @click="router.push({ name: 'data' })">
            <el-icon><EditPen /></el-icon>前往业务数据
          </el-button>
        </template>
      </EmptyState>
    </div>
  </div>
</template>

<script setup>
import { computed, onMounted, ref } from 'vue';
import { useRouter } from 'vue-router';
import { operationApi, statsApi } from '../api';
import { useAuthStore } from '../store/auth';
import {
  formatInt,
  formatMoney,
  formatMoneyShort,
  formatRate,
  rateNumber
} from '../utils/format';
import StatCard from '../components/StatCard.vue';
import EmptyState from '../components/EmptyState.vue';

const router = useRouter();
const auth = useAuthStore();

const loading = ref(false);
const overview = ref(null);
const scopeList = ref([]);

const totals = computed(() => overview.value?.totals || {});
const monthly = computed(() => overview.value?.monthly || []);
const byOperation = computed(() => overview.value?.by_operation || []);

function toNum(value) {
  const num = Number(value);
  return Number.isFinite(num) ? num : 0;
}

/** 月度数据 → 指标卡迷你趋势 */
function sparkOf(field) {
  return monthly.value.map((item) => toNum(item[field]));
}

/** 用统计接口的运营计划汇总补齐 my-scope 缺少的人数 / 收入指标 */
const groups = computed(() => {
  const statMap = new Map(byOperation.value.map((item) => [item.operation_id, item]));
  const grouped = new Map();

  for (const item of scopeList.value) {
    const stat = statMap.get(item.operation_id) || {};
    const row = {
      operation_id: item.operation_id,
      operation_name: item.operation_name,
      data_count: toNum(stat.data_count ?? item.data_count),
      plan_people: toNum(stat.plan_people),
      completed_people: toNum(stat.completed_people),
      expected_income: toNum(stat.expected_income),
      actual_income: toNum(stat.actual_income)
    };
    const taskName = item.task_name || '未关联任务';
    if (!grouped.has(taskName)) {
      grouped.set(taskName, {
        task_name: taskName,
        operations: [],
        data_count: 0,
        plan_people: 0,
        completed_people: 0,
        expected_income: 0,
        actual_income: 0
      });
    }
    const group = grouped.get(taskName);
    group.operations.push(row);
    group.data_count += row.data_count;
    group.plan_people += row.plan_people;
    group.completed_people += row.completed_people;
    group.expected_income += row.expected_income;
    group.actual_income += row.actual_income;
  }

  return [...grouped.values()].sort((a, b) => b.actual_income - a.actual_income);
});

const taskCount = computed(() => groups.value.length);

const cards = computed(() => [
  {
    label: '本学院数据条数',
    value: formatInt(totals.value.data_count),
    unit: '条',
    hint: `覆盖 ${formatInt(taskCount.value)} 个任务`,
    icon: 'Tickets',
    tone: 'teal',
    spark: sparkOf('data_count')
  },
  {
    label: '涉及运营计划',
    value: formatInt(totals.value.operation_count),
    unit: '个',
    hint: `按任务名称聚合成 ${formatInt(taskCount.value)} 组`,
    icon: 'SetUp',
    tone: 'blue',
    spark: sparkOf('operation_count')
  },
  {
    label: '计划 / 完成人数',
    value: formatInt(totals.value.plan_people),
    unit: '人',
    hint: `完成 ${formatInt(totals.value.completed_people)} 人 · 完成率 ${formatRate(
      totals.value.completed_people,
      totals.value.plan_people
    )}`,
    icon: 'User',
    tone: 'violet',
    spark: sparkOf('plan_people')
  },
  {
    label: '实际收入',
    value: formatMoneyShort(totals.value.actual_income),
    unit: '元',
    hint: `预期收入 ${formatMoneyShort(totals.value.expected_income)}`,
    icon: 'Wallet',
    tone: 'gold',
    spark: sparkOf('actual_income')
  }
]);

function progressOf(done, plan) {
  return Math.round(rateNumber(done, plan));
}

function progressColor(done, plan) {
  const rate = rateNumber(done, plan);
  if (rate >= 100) return '#12b8a6';
  if (rate >= 60) return '#3b82f6';
  return '#f0a93a';
}

async function load() {
  loading.value = true;
  try {
    const [overviewData, scopeData] = await Promise.all([statsApi.overview(), operationApi.myScope()]);
    overview.value = overviewData || null;
    scopeList.value = Array.isArray(scopeData) ? scopeData : [];
  } catch (_) {
    overview.value = null;
    scopeList.value = [];
  } finally {
    loading.value = false;
  }
}

onMounted(load);
</script>

<style scoped>
/* --------------------------------- 说明横幅 --------------------------------- */
.scope-note {
  display: flex;
  align-items: center;
  gap: 14px;
  padding: 16px 18px;
  margin-bottom: 18px;
  background: linear-gradient(105deg, rgba(18, 184, 166, 0.12), rgba(18, 184, 166, 0.02) 62%),
    var(--pc-card);
  border: 1px solid rgba(18, 184, 166, 0.18);
  border-radius: var(--pc-radius);
  box-shadow: var(--pc-shadow-xs);
}

.scope-note__icon {
  flex: none;
  width: 38px;
  height: 38px;
  display: grid;
  place-items: center;
  border-radius: 11px;
  background: var(--pc-accent-soft);
  color: var(--pc-accent-deep);
  font-size: 19px;
}

.scope-note__body {
  flex: 1;
  min-width: 0;
}

.scope-note__body strong {
  display: block;
  font-size: 14px;
  font-weight: 650;
  color: var(--pc-ink-900);
}

.scope-note__body p {
  margin-top: 2px;
  font-size: 12.5px;
  color: var(--pc-muted);
  line-height: 1.6;
}

/* --------------------------------- 指标卡 --------------------------------- */
.stat-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 14px;
  margin-bottom: 18px;
}

/* --------------------------------- 任务分组 --------------------------------- */
.scope-card {
  min-height: 220px;
}

.scope-card__title {
  margin: 0;
}

.scope-card__title h3::before {
  display: none;
}

.scope-card__title h3 {
  font-size: 15px;
}

.scope-card__title small {
  margin-left: 12px;
}

.toolbar__right .el-tag {
  display: inline-flex;
  align-items: center;
  gap: 4px;
}

.task-groups {
  display: flex;
  flex-direction: column;
}

.task-group {
  padding: 18px 20px 6px;
  border-bottom: 1px solid var(--pc-line-soft);
}

.task-group:last-child {
  border-bottom: none;
  padding-bottom: 14px;
}

.task-group__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 18px;
  flex-wrap: wrap;
  margin-bottom: 13px;
}

.task-group__title {
  display: flex;
  align-items: center;
  gap: 11px;
  min-width: 0;
}

.task-group__badge {
  flex: none;
  width: 34px;
  height: 34px;
  display: grid;
  place-items: center;
  border-radius: 10px;
  background: var(--pc-blue-soft);
  color: #2563eb;
  font-size: 17px;
}

.task-group__meta h4 {
  font-size: 14.5px;
  font-weight: 700;
  color: var(--pc-ink-900);
  line-height: 1.4;
}

.task-group__meta p {
  display: flex;
  align-items: center;
  font-size: 12px;
}

.task-group__metrics {
  display: flex;
  align-items: center;
  gap: 26px;
  flex-wrap: wrap;
}

.metric {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.metric > span {
  font-size: 11px;
  color: var(--pc-faint);
  letter-spacing: 0.2px;
}

.metric > strong {
  font-size: 13.5px;
  font-weight: 650;
  color: var(--pc-text-2);
}

.metric--rate {
  width: 170px;
}

.metric--rate > span {
  font-family: var(--pc-font-mono);
}

.metric--rate :deep(.el-progress) {
  margin-top: 4px;
}

.metric--rate :deep(.el-progress-bar__outer) {
  background: #eef4f7;
}

/* --------------------------------- 运营计划行 --------------------------------- */
.op-list {
  display: flex;
  flex-direction: column;
}

.op-row {
  display: grid;
  grid-template-columns: minmax(0, 1.7fr) 108px 168px 148px 208px;
  align-items: center;
  gap: 14px;
  padding: 11px 12px;
  border-radius: var(--pc-radius-sm);
  transition: background 0.18s ease;
}

.op-row:not(.op-row--head):hover {
  background: var(--pc-card-sub);
}

.op-row + .op-row {
  border-top: 1px solid var(--pc-line-soft);
}

.op-row--head {
  padding: 0 12px 8px;
  font-size: 11.5px;
  font-weight: 600;
  color: var(--pc-faint);
  letter-spacing: 0.4px;
  border-bottom: 1px solid var(--pc-line-soft);
}

.op-row__name {
  display: flex;
  flex-direction: column;
  gap: 1px;
  min-width: 0;
}

.op-row__name .strong {
  font-size: 13px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.op-row__name small {
  font-size: 11px;
}

.op-row__cell {
  font-size: 12.5px;
  color: var(--pc-text-2);
  white-space: nowrap;
}

.op-row__label {
  display: none;
  font-size: 10.5px;
  color: var(--pc-faint);
}

.op-row__rate {
  display: flex;
  align-items: center;
  gap: 10px;
}

.op-row__rate :deep(.el-progress) {
  flex: 1;
}

.op-row__rate :deep(.el-progress-bar__outer) {
  background: #eef4f7;
}

.op-row__rate .num {
  flex: none;
  width: 48px;
  text-align: right;
  font-size: 12px;
  color: var(--pc-text-2);
}

/* --------------------------------- 响应式 --------------------------------- */
@media (max-width: 1280px) {
  .stat-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
  .op-row {
    grid-template-columns: minmax(0, 1.5fr) 96px 150px 132px 184px;
    gap: 10px;
  }
}

@media (max-width: 1100px) {
  .op-row--head {
    display: none;
  }
  .op-row {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 7px 16px;
    padding: 13px 12px;
  }
  .op-row__name {
    grid-column: 1 / -1;
  }
  .op-row__rate {
    grid-column: 1 / -1;
  }
  .op-row__label {
    display: block;
    margin-bottom: 1px;
  }
  .op-row__cell,
  .op-row__rate {
    display: flex;
    flex-direction: column;
    gap: 2px;
  }
  .op-row__rate {
    gap: 4px;
  }
  .op-row__rate .num {
    width: auto;
    text-align: left;
  }
}

@media (max-width: 900px) {
  .scope-note {
    flex-wrap: wrap;
  }
  .stat-grid {
    grid-template-columns: minmax(0, 1fr);
  }
  .task-group {
    padding: 16px 14px 4px;
  }
  .task-group__metrics {
    gap: 16px;
  }
  .metric--rate {
    width: 100%;
  }
}
</style>
