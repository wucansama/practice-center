<template>
  <div class="page schema-page">
    <!-- 顶部概览 -->
    <section class="schema-hero">
      <div class="schema-hero__text">
        <p class="schema-hero__eyebrow">DATABASE SCHEMA · 严格实现</p>
        <h2>《数据库表结构设计说明书》<em>六张业务表</em></h2>
        <p class="schema-hero__desc">
          任务名称管理表、任务运营表、二级学院表、企业表、数据表与用户表，字段名、数据类型、约束与文档 §4 逐条对应；
          表间关系按文档表 1 落地，红色实线为物理外键，灰色虚线为逻辑引用。
        </p>
      </div>
      <div class="schema-hero__stats">
        <div v-for="item in heroStats" :key="item.label" class="hero-stat">
          <strong>{{ item.value }}</strong>
          <span>{{ item.label }}</span>
        </div>
      </div>
    </section>

    <el-tabs v-model="activeTab" class="schema-tabs">
      <el-tab-pane label="表结构" name="tables">
        <div class="table-grid">
          <article v-for="table in tables" :key="table.key" class="table-card card">
            <header class="table-card__head">
              <div>
                <div class="table-card__title">
                  <h3>{{ table.title }}</h3>
                  <code>{{ table.name }}</code>
                </div>
                <p class="table-card__summary">{{ table.summary }}</p>
              </div>
              <span class="doc-badge">{{ table.doc }}</span>
            </header>
            <div class="table-card__meta">
              <span>{{ table.fields.length }} 个字段</span>
              <span class="divider-dot" />
              <span>{{ table.fields.filter((f) => !f.doc).length }} 个扩展字段</span>
            </div>
            <div class="field-table">
              <div class="field-table__head">
                <span>字段名</span><span>类型</span><span>约束 / 说明</span>
              </div>
              <div v-for="field in table.fields" :key="field.name" class="field-row" :class="{ 'is-extension': !field.doc }">
                <span class="field-name">
                  {{ field.name }}
                  <em v-if="!field.doc" class="ext-tag">扩展</em>
                </span>
                <span class="field-type">{{ field.type }}</span>
                <span class="field-desc">
                  <b v-if="field.constraint && field.constraint !== '—'">{{ field.constraint }}</b>
                  <template v-if="field.constraint && field.constraint !== '—'"> · </template>
                  {{ field.description }}
                </span>
              </div>
            </div>
          </article>
        </div>
      </el-tab-pane>

      <el-tab-pane label="表间关系" name="relations">
        <div class="relation-wrap card card--pad">
          <div class="card-title">
            <h3>实体关系图（ER）</h3>
            <small>红实线 = 外键（N:1）· 灰虚线 = 逻辑引用</small>
          </div>
          <div class="er-scroll">
            <svg viewBox="0 0 980 470" class="er-svg">
              <defs>
                <marker id="arrowFk" markerWidth="9" markerHeight="9" refX="8" refY="4.5" orient="auto">
                  <path d="M0,0 L9,4.5 L0,9 Z" fill="#e5484d" />
                </marker>
                <marker id="arrowLogic" markerWidth="9" markerHeight="9" refX="8" refY="4.5" orient="auto">
                  <path d="M0,0 L9,4.5 L0,9 Z" fill="#93a6b3" />
                </marker>
              </defs>

              <!-- 连线 -->
              <path d="M247,150 L338,150" class="er-line er-line--fk" marker-end="url(#arrowFk)" />
              <text x="258" y="140" class="er-label">user.college_id → college.college_id</text>

              <path d="M733,150 L640,150" class="er-line er-line--fk" marker-end="url(#arrowFk)" />
              <text x="650" y="140" class="er-label">enterprise.responsible_college → college</text>

              <path d="M150,215 L150,300" class="er-line er-line--fk" marker-end="url(#arrowFk)" />
              <text x="160" y="262" class="er-label">task_operation.task_id → task_name</text>

              <path d="M247,350 L338,350" class="er-line er-line--fk" marker-end="url(#arrowFk)" />
              <text x="258" y="340" class="er-label">data.operation_id → task_operation</text>

              <path d="M712,300 L712,215" class="er-line er-line--fk" marker-end="url(#arrowFk)" />
              <text x="722" y="262" class="er-label">data.enterprise_id → enterprise</text>

              <path d="M560,395 C560,440 460,440 420,415" class="er-line er-line--logic" marker-end="url(#arrowLogic)" />
              <text x="470" y="448" class="er-label">data.responsible_college ⇢ college.college_id</text>

              <path d="M380,395 C300,430 200,420 150,395" class="er-line er-line--logic" marker-end="url(#arrowLogic)" />
              <text x="215" y="437" class="er-label">data.responsible_person ⇢ user.user_id</text>

              <!-- 节点 -->
              <g v-for="node in erNodes" :key="node.name" class="er-node">
                <rect :x="node.x" :y="node.y" :width="node.w" :height="node.h" rx="12" />
                <text :x="node.x + 18" :y="node.y + 30" class="er-node__title">{{ node.name }}</text>
                <text :x="node.x + 18" :y="node.y + 52" class="er-node__sub">{{ node.title }}</text>
                <text :x="node.x + 18" :y="node.y + 72" class="er-node__fields">{{ node.fields }}</text>
              </g>
            </svg>
          </div>

          <div class="relation-table">
            <h4>文档表 1：表间关系与字段对应</h4>
            <el-table :data="relations" style="width: 100%">
              <el-table-column prop="from" label="源表 · 字段" min-width="230" />
              <el-table-column label="关系" width="110" align="center">
                <template #default="{ row }">
                  <el-tag size="small" :type="row.kind === 'foreign' ? 'danger' : 'info'">{{ row.type }}</el-tag>
                </template>
              </el-table-column>
              <el-table-column prop="to" label="目标表 · 字段" min-width="230" />
              <el-table-column prop="description" label="说明" min-width="240" />
            </el-table>
          </div>

          <div class="relation-table">
            <h4>物理外键（schema.sql 实际约束）</h4>
            <el-table :data="physicalRelations" style="width: 100%">
              <el-table-column prop="from" label="源表" min-width="140" />
              <el-table-column prop="fromField" label="外键字段" min-width="180" />
              <el-table-column prop="to" label="目标表" min-width="140" />
              <el-table-column prop="toField" label="目标字段" min-width="150" />
              <el-table-column prop="onDelete" label="ON DELETE" min-width="150" />
            </el-table>
          </div>
        </div>
      </el-tab-pane>

      <el-tab-pane label="角色与扩展说明" name="notes">
        <div class="note-grid">
          <section class="card card--pad">
            <div class="card-title"><h3>角色权限</h3></div>
            <ul class="role-list">
              <li v-for="role in permissions" :key="role.value">
                <el-tag :type="role.value === '管理员' ? 'primary' : 'success'">{{ role.value }}</el-tag>
                <p>{{ role.description }}</p>
              </li>
            </ul>
          </section>
          <section class="card card--pad">
            <div class="card-title"><h3>与文档的差异说明</h3></div>
            <ul class="ext-list">
              <li v-for="(item, index) in extensions" :key="index">
                <span class="ext-index">{{ index + 1 }}</span>
                <p>{{ item }}</p>
              </li>
            </ul>
          </section>
        </div>
      </el-tab-pane>
    </el-tabs>
  </div>
</template>

<script setup>
import { computed, onMounted, ref } from 'vue';
import { metaApi } from '../api';

const activeTab = ref('tables');
const schema = ref(null);
const loading = ref(true);

const tables = computed(() => schema.value?.tables || []);
const relations = computed(() => schema.value?.relations || []);
const physicalRelations = computed(() => schema.value?.physicalRelations || []);
const permissions = computed(() => schema.value?.permissions || []);
const extensions = computed(() => schema.value?.extensions || []);

const fieldCount = computed(() => tables.value.reduce((sum, table) => sum + table.fields.length, 0));

const heroStats = computed(() => [
  { label: '业务表', value: tables.value.length },
  { label: '字段', value: fieldCount.value },
  { label: '表间关系', value: relations.value.length },
  { label: '物理外键', value: physicalRelations.value.length }
]);

const erNodes = computed(() => [
  { name: 'user', title: '用户表', x: 48, y: 78, w: 199, h: 88, fields: 'user_id · user_name · permission' },
  { name: 'college', title: '二级学院表', x: 340, y: 78, w: 200, h: 88, fields: 'college_id · college_name' },
  { name: 'enterprise', title: '企业表', x: 640, y: 78, w: 200, h: 88, fields: 'enterprise_id · name · responsible_college' },
  { name: 'task_name', title: '任务名称管理表', x: 48, y: 300, w: 210, h: 88, fields: 'task_id · task_name' },
  { name: 'task_operation', title: '任务运营表', x: 340, y: 300, w: 210, h: 88, fields: 'operation_id · operation_name · task_id' },
  { name: 'data', title: '数据表', x: 640, y: 300, w: 230, h: 88, fields: 'data_id · operation_id · enterprise_id …' }
]);

async function load() {
  loading.value = true;
  try {
    schema.value = await metaApi.schema();
  } catch (_) {
    schema.value = null;
  } finally {
    loading.value = false;
  }
}

onMounted(load);
</script>

<style scoped>
.schema-page {
  display: flex;
  flex-direction: column;
  gap: 18px;
}

/* ------------------------------- 顶部概览 ------------------------------- */
.schema-hero {
  display: flex;
  justify-content: space-between;
  gap: 26px;
  padding: 26px 30px;
  border-radius: var(--pc-radius-lg);
  background: linear-gradient(120deg, #0d2b3a, #123f52 55%, #0b2431);
  color: #d9edf4;
  box-shadow: var(--pc-shadow);
}

.schema-hero__eyebrow {
  font-size: 11px;
  letter-spacing: 3px;
  color: #5fd9c9;
  font-family: var(--pc-font-mono);
  margin-bottom: 10px;
}

.schema-hero h2 {
  font-size: clamp(19px, 2vw, 25px);
  font-weight: 650;
  color: #f1fbfd;
  letter-spacing: -0.4px;
}

.schema-hero h2 em {
  font-style: normal;
  color: #3ee6cf;
  padding: 0 3px;
}

.schema-hero__desc {
  margin-top: 10px;
  max-width: 680px;
  font-size: 12.5px;
  line-height: 1.8;
  color: #93b7c6;
}

.schema-hero__stats {
  display: flex;
  gap: 26px;
  align-items: center;
  flex: none;
}

.hero-stat {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.hero-stat strong {
  font-family: var(--pc-font-mono);
  font-size: 24px;
  color: #fff;
  letter-spacing: -0.5px;
}

.hero-stat span {
  font-size: 11px;
  color: #7ba2b3;
}

/* ------------------------------- Tabs ------------------------------- */
.schema-tabs :deep(.el-tabs__header) {
  margin-bottom: 18px;
}

.schema-tabs :deep(.el-tabs__item) {
  font-size: 14px;
  font-weight: 600;
  color: var(--pc-muted);
}

.schema-tabs :deep(.el-tabs__item.is-active) {
  color: var(--pc-accent-deep);
}

/* ------------------------------- 表结构卡片 ------------------------------- */
.table-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(430px, 1fr));
  gap: 16px;
}

.table-card {
  padding: 18px 20px 14px;
  display: flex;
  flex-direction: column;
}

.table-card__head {
  display: flex;
  justify-content: space-between;
  gap: 12px;
  align-items: flex-start;
}

.table-card__title {
  display: flex;
  align-items: baseline;
  gap: 9px;
}

.table-card__title h3 {
  font-size: 15.5px;
  font-weight: 700;
  color: var(--pc-ink-900);
}

.table-card__title code {
  font-family: var(--pc-font-mono);
  font-size: 11.5px;
  padding: 2px 7px;
  border-radius: 6px;
  background: var(--pc-accent-soft);
  color: var(--pc-accent-deep);
}

.table-card__summary {
  margin-top: 6px;
  font-size: 12px;
  color: var(--pc-muted);
  line-height: 1.6;
}

.doc-badge {
  flex: none;
  font-family: var(--pc-font-mono);
  font-size: 10.5px;
  padding: 3px 8px;
  border-radius: 999px;
  background: #eef4f7;
  color: #5b7280;
}

.table-card__meta {
  display: flex;
  align-items: center;
  margin: 12px 0 10px;
  font-size: 11px;
  color: var(--pc-faint);
}

.field-table {
  border: 1px solid var(--pc-line-soft);
  border-radius: 10px;
  overflow: hidden;
}

.field-table__head {
  display: grid;
  grid-template-columns: 150px 116px minmax(0, 1fr);
  gap: 8px;
  padding: 8px 12px;
  background: #f7fbfc;
  border-bottom: 1px solid var(--pc-line-soft);
  font-size: 10.5px;
  font-weight: 600;
  letter-spacing: 0.5px;
  color: #526b7a;
}

.field-row {
  display: grid;
  grid-template-columns: 150px 116px minmax(0, 1fr);
  gap: 8px;
  padding: 7px 12px;
  border-bottom: 1px dashed var(--pc-line-soft);
  font-size: 12px;
  align-items: baseline;
}

.field-row:last-child {
  border-bottom: none;
}

.field-row.is-extension {
  background: #fffdf7;
}

.field-name {
  font-family: var(--pc-font-mono);
  font-size: 11.5px;
  color: var(--pc-ink-900);
  font-weight: 600;
  display: flex;
  align-items: center;
  gap: 5px;
}

.ext-tag {
  font-style: normal;
  font-size: 9px;
  padding: 0 4px;
  border-radius: 4px;
  background: var(--pc-gold-soft);
  color: #9a6b12;
  font-weight: 600;
}

.field-type {
  font-family: var(--pc-font-mono);
  font-size: 10.5px;
  color: var(--pc-accent-deep);
}

.field-desc {
  font-size: 11.5px;
  color: var(--pc-text-2);
  line-height: 1.5;
}

.field-desc b {
  color: var(--pc-danger);
  font-weight: 600;
}

/* ------------------------------- 关系 ------------------------------- */
.relation-wrap {
  display: flex;
  flex-direction: column;
  gap: 22px;
}

.er-scroll {
  overflow-x: auto;
}

.er-svg {
  width: 100%;
  min-width: 900px;
  height: auto;
  display: block;
}

.er-node rect {
  fill: #fff;
  stroke: #d7e3ea;
  stroke-width: 1.5;
}

.er-node__title {
  font-family: var(--pc-font-mono);
  font-size: 13px;
  font-weight: 700;
  fill: #0f2430;
}

.er-node__sub {
  font-size: 10.5px;
  fill: #6b8090;
}

.er-node__fields {
  font-family: var(--pc-font-mono);
  font-size: 9.5px;
  fill: #93a6b3;
}

.er-line {
  fill: none;
  stroke-width: 1.8;
}

.er-line--fk {
  stroke: #e5484d;
}

.er-line--logic {
  stroke: #a9bcc7;
  stroke-dasharray: 5 5;
  stroke-width: 1.4;
}

.er-label {
  font-size: 9.5px;
  fill: #6b8090;
  font-family: var(--pc-font-mono);
}

.relation-table h4 {
  font-size: 13px;
  font-weight: 650;
  color: var(--pc-ink-900);
  margin-bottom: 10px;
}

/* ------------------------------- 说明 ------------------------------- */
.note-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 16px;
}

.role-list {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.role-list li p {
  margin-top: 6px;
  font-size: 12.5px;
  color: var(--pc-text-2);
  line-height: 1.7;
}

.ext-list {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.ext-list li {
  display: flex;
  gap: 10px;
}

.ext-index {
  flex: none;
  width: 20px;
  height: 20px;
  border-radius: 6px;
  display: grid;
  place-items: center;
  background: var(--pc-accent-soft);
  color: var(--pc-accent-deep);
  font-size: 11px;
  font-weight: 700;
  font-family: var(--pc-font-mono);
  margin-top: 1px;
}

.ext-list li p {
  font-size: 12.5px;
  color: var(--pc-text-2);
  line-height: 1.7;
}

@media (max-width: 1100px) {
  .schema-hero {
    flex-direction: column;
  }
  .note-grid {
    grid-template-columns: minmax(0, 1fr);
  }
  .table-grid {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
