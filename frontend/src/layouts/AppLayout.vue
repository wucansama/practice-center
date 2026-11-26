<template>
  <div class="shell" :class="{ 'shell--collapsed': collapsed, 'shell--mobile-open': mobileOpen }">
    <!-- 侧边栏 -->
    <aside class="sidebar">
      <div class="brand">
        <div class="brand__mark">
          <svg viewBox="0 0 40 40" aria-hidden="true">
            <defs>
              <linearGradient id="brandGrad" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0" stop-color="#25d0bb" />
                <stop offset="1" stop-color="#0a7d78" />
              </linearGradient>
            </defs>
            <rect x="1" y="1" width="38" height="38" rx="11" fill="url(#brandGrad)" />
            <path d="M11.5 27.5V17l8.5-4.8 8.5 4.8v10.5" fill="none" stroke="#eafffb" stroke-width="2.6" stroke-linejoin="round" />
            <path d="M16.6 27.5v-7.2h6.8v7.2" fill="none" stroke="#eafffb" stroke-width="2.6" stroke-linejoin="round" />
          </svg>
        </div>
        <div v-show="!collapsed" class="brand__text">
          <strong>实践中心</strong>
          <span>运营数据管理平台</span>
        </div>
      </div>

      <nav class="nav">
        <template v-for="group in menuGroups" :key="group.name">
          <div v-show="!collapsed" class="nav__label">{{ group.name }}</div>
          <router-link
            v-for="item in group.items"
            :key="item.name"
            :to="{ name: item.name }"
            class="nav__item"
            :class="{ 'is-active': route.name === item.name }"
            :title="collapsed ? item.title : ''"
            @click="mobileOpen = false"
          >
            <el-icon class="nav__icon"><component :is="item.icon" /></el-icon>
            <span v-show="!collapsed" class="nav__text">{{ item.title }}</span>
            <span v-if="route.name === item.name" class="nav__bar" />
          </router-link>
        </template>
      </nav>

      <div class="sidebar__foot">
        <button class="collapse-btn" type="button" @click="toggleCollapse">
          <el-icon><Expand v-if="collapsed" /><Fold v-else /></el-icon>
          <span v-show="!collapsed">收起菜单</span>
        </button>
        <div v-show="!collapsed" class="sidebar__ver">v2.0 · 六表数据模型</div>
      </div>
    </aside>

    <div class="overlay" v-if="mobileOpen" @click="mobileOpen = false" />

    <!-- 主区域 -->
    <div class="main">
      <header class="topbar">
        <button class="icon-btn topbar__menu" type="button" @click="toggleMobile">
          <el-icon><Menu /></el-icon>
        </button>
        <div class="topbar__titles">
          <h1>{{ route.meta.title }}</h1>
          <p>{{ route.meta.subtitle }}</p>
        </div>
        <div class="topbar__right">
          <button class="help-btn" type="button" title="使用引导" @click="guideVisible = true">
            <el-icon><QuestionFilled /></el-icon>
            <span>使用引导</span>
          </button>
          <div class="scope-chip" v-if="!auth.isAdmin">
            <el-icon><School /></el-icon>
            <span>{{ auth.collegeName || '未绑定学院' }}</span>
          </div>
          <div class="date-chip">{{ todayText }}</div>
          <el-dropdown trigger="click" @command="handleCommand">
            <button class="user-chip" type="button">
              <span class="user-chip__avatar">{{ auth.initials }}</span>
              <span class="user-chip__meta">
                <strong>{{ auth.displayName }}</strong>
                <small>{{ auth.roleLabel }}</small>
              </span>
              <el-icon class="user-chip__arrow"><ArrowDown /></el-icon>
            </button>
            <template #dropdown>
              <el-dropdown-menu>
                <el-dropdown-item command="guide">
                  <el-icon><QuestionFilled /></el-icon>使用引导
                </el-dropdown-item>
                <el-dropdown-item command="profile">
                  <el-icon><User /></el-icon>个人中心
                </el-dropdown-item>
                <el-dropdown-item command="schema">
                  <el-icon><Grid /></el-icon>数据模型
                </el-dropdown-item>
                <el-dropdown-item command="logout" divided>
                  <el-icon><SwitchButton /></el-icon>退出登录
                </el-dropdown-item>
              </el-dropdown-menu>
            </template>
          </el-dropdown>
        </div>
      </header>

      <main class="content">
        <router-view v-slot="{ Component }">
          <transition name="fade" mode="out-in">
            <component :is="Component" />
          </transition>
        </router-view>
      </main>
    </div>

    <GuideDialog
      v-model="guideVisible"
      :role="auth.isAdmin ? '管理员' : '二级学院'"
      show-dismiss
      @dismiss="markGuideSeen"
    />
  </div>
</template>

<script setup>
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { ElMessageBox } from 'element-plus';
import { useAuthStore } from '../store/auth';
import GuideDialog from '../components/GuideDialog.vue';

const route = useRoute();
const router = useRouter();
const auth = useAuthStore();

const collapsed = ref(false);
const mobileOpen = ref(false);
const guideVisible = ref(false);

function guideSeenKey() {
  return `pc_guide_seen_${auth.user?.user_id || 'anon'}`;
}

function markGuideSeen() {
  try {
    localStorage.setItem(guideSeenKey(), '1');
  } catch (_) {
    /* ignore */
  }
}

const GROUP_ORDER = ['概览', '业务', '基础配置', '系统'];

const menuGroups = computed(() => {
  const layout = router.options.routes.find((item) => item.path === '/');
  const children = (layout?.children || []).filter(
    (child) => !child.meta?.roles || child.meta.roles.includes(auth.user?.permission)
  );
  const map = new Map();
  for (const child of children) {
    const group = child.meta?.group || '其它';
    if (!map.has(group)) map.set(group, []);
    map.get(group).push({
      name: child.name,
      title: child.meta?.title || child.name,
      icon: child.meta?.icon || 'Menu'
    });
  }
  return GROUP_ORDER.filter((name) => map.has(name)).map((name) => ({ name, items: map.get(name) }));
});

const todayText = computed(() => {
  const now = new Date();
  const week = ['日', '一', '二', '三', '四', '五', '六'][now.getDay()];
  return `${now.getFullYear()}.${String(now.getMonth() + 1).padStart(2, '0')}.${String(now.getDate()).padStart(2, '0')} 周${week}`;
});

function toggleCollapse() {
  collapsed.value = !collapsed.value;
}

function toggleMobile() {
  mobileOpen.value = !mobileOpen.value;
}

function handleResize() {
  if (window.innerWidth <= 900) {
    collapsed.value = false;
    mobileOpen.value = false;
  }
}

async function handleCommand(command) {
  if (command === 'logout') {
    try {
      await ElMessageBox.confirm('确定退出当前账号吗？', '退出登录', {
        confirmButtonText: '退出',
        cancelButtonText: '取消',
        type: 'warning'
      });
    } catch (_) {
      return;
    }
    await auth.logout();
    router.replace({ name: 'login' });
    return;
  }
  if (command === 'profile') router.push({ name: 'profile' });
  if (command === 'schema') router.push({ name: 'schema' });
  if (command === 'guide') router.push({ name: 'guide' });
}

onMounted(() => {
  window.addEventListener('resize', handleResize);
  handleResize();

  // 首次登录自动展示使用引导（每个账号只自动弹一次）
  let seen = false;
  try {
    seen = localStorage.getItem(guideSeenKey()) === '1';
  } catch (_) {
    seen = false;
  }
  if (!seen) {
    setTimeout(() => {
      guideVisible.value = true;
    }, 700);
  }
});

onBeforeUnmount(() => window.removeEventListener('resize', handleResize));
</script>

<style scoped>
.shell {
  display: flex;
  min-height: 100vh;
  background: var(--pc-bg);
}

/* ---------------------------------- 侧边栏 ---------------------------------- */
.sidebar {
  position: fixed;
  inset: 0 auto 0 0;
  width: var(--pc-sidebar-w);
  display: flex;
  flex-direction: column;
  padding: 20px 14px 16px;
  background: radial-gradient(120% 80% at 0% 0%, #123f52 0%, #0b2431 52%, #061820 100%);
  color: #cfe3ec;
  z-index: 30;
  transition: width 0.26s cubic-bezier(0.22, 1, 0.36, 1), transform 0.26s ease;
  overflow: hidden;
}

.sidebar::after {
  content: '';
  position: absolute;
  inset: 0;
  pointer-events: none;
  background-image: linear-gradient(rgba(255, 255, 255, 0.028) 1px, transparent 1px),
    linear-gradient(90deg, rgba(255, 255, 255, 0.028) 1px, transparent 1px);
  background-size: 34px 34px;
  mask-image: radial-gradient(80% 60% at 50% 0%, #000 20%, transparent 78%);
}

.shell--collapsed .sidebar {
  width: var(--pc-sidebar-w-collapsed);
  padding-left: 12px;
  padding-right: 12px;
}

.brand {
  display: flex;
  align-items: center;
  gap: 11px;
  padding: 4px 6px 20px;
  position: relative;
  z-index: 1;
}

.brand__mark {
  flex: none;
  width: 40px;
  height: 40px;
  filter: drop-shadow(0 6px 14px rgba(18, 184, 166, 0.35));
}

.brand__mark svg {
  width: 100%;
  height: 100%;
  display: block;
}

.brand__text {
  display: flex;
  flex-direction: column;
  line-height: 1.25;
  white-space: nowrap;
}

.brand__text strong {
  font-size: 19px;
  letter-spacing: 3px;
  color: #f2fbfc;
  font-weight: 650;
}

.brand__text span {
  font-size: 10.5px;
  letter-spacing: 1.8px;
  color: #7fa6b7;
  margin-top: 3px;
}

.nav {
  flex: 1;
  overflow-y: auto;
  overflow-x: hidden;
  position: relative;
  z-index: 1;
  padding-right: 2px;
}

.nav::-webkit-scrollbar {
  width: 5px;
}
.nav::-webkit-scrollbar-thumb {
  background: rgba(255, 255, 255, 0.12);
  border-radius: 5px;
}

.nav__label {
  padding: 16px 12px 7px;
  font-size: 10.5px;
  letter-spacing: 2.4px;
  color: #5f8496;
  font-weight: 600;
  white-space: nowrap;
}

.nav__item {
  position: relative;
  display: flex;
  align-items: center;
  gap: 11px;
  height: 42px;
  padding: 0 12px;
  margin-bottom: 3px;
  border-radius: 10px;
  color: #a8c4d1;
  font-size: 13.5px;
  font-weight: 500;
  white-space: nowrap;
  transition: background 0.2s ease, color 0.2s ease, transform 0.2s ease;
}

.nav__item:hover {
  background: rgba(255, 255, 255, 0.055);
  color: #eaf6fa;
}

.nav__item.is-active {
  background: linear-gradient(90deg, rgba(18, 184, 166, 0.22), rgba(18, 184, 166, 0.06));
  color: #ffffff;
  font-weight: 600;
  box-shadow: inset 0 0 0 1px rgba(18, 184, 166, 0.3);
}

.nav__item.is-active::before {
  content: '';
  position: absolute;
  left: 0;
  top: 50%;
  transform: translateY(-50%);
  width: 3px;
  height: 20px;
  border-radius: 0 3px 3px 0;
  background: linear-gradient(180deg, #38e0ca, #0e9188);
  box-shadow: 0 0 12px rgba(56, 224, 202, 0.7);
}

.nav__icon {
  font-size: 17px;
  flex: none;
  transition: transform 0.2s ease;
}

.nav__item:hover .nav__icon {
  transform: translateX(1px);
}

.nav__bar {
  margin-left: auto;
  width: 5px;
  height: 5px;
  border-radius: 50%;
  background: #38e0ca;
  box-shadow: 0 0 8px #38e0ca;
}

.sidebar__foot {
  position: relative;
  z-index: 1;
  padding-top: 14px;
  border-top: 1px solid rgba(255, 255, 255, 0.07);
}

.collapse-btn {
  width: 100%;
  display: flex;
  align-items: center;
  gap: 9px;
  height: 38px;
  padding: 0 12px;
  border: none;
  border-radius: 9px;
  background: rgba(255, 255, 255, 0.04);
  color: #9dbccb;
  font-size: 12.5px;
  cursor: pointer;
  transition: background 0.2s ease, color 0.2s ease;
}

.collapse-btn:hover {
  background: rgba(255, 255, 255, 0.09);
  color: #eaf6fa;
}

.sidebar__ver {
  margin-top: 10px;
  padding-left: 12px;
  font-size: 10.5px;
  letter-spacing: 1px;
  color: #4f7181;
  white-space: nowrap;
}

/* ---------------------------------- 主区域 ---------------------------------- */
.main {
  flex: 1;
  min-width: 0;
  margin-left: var(--pc-sidebar-w);
  transition: margin-left 0.26s cubic-bezier(0.22, 1, 0.36, 1);
  display: flex;
  flex-direction: column;
}

.shell--collapsed .main {
  margin-left: var(--pc-sidebar-w-collapsed);
}

.topbar {
  position: sticky;
  top: 0;
  z-index: 20;
  height: var(--pc-topbar-h);
  display: flex;
  align-items: center;
  gap: 16px;
  padding: 0 30px;
  background: rgba(255, 255, 255, 0.82);
  backdrop-filter: blur(14px) saturate(1.4);
  border-bottom: 1px solid var(--pc-line);
}

.topbar__menu {
  display: none;
}

.icon-btn {
  width: 36px;
  height: 36px;
  display: grid;
  place-items: center;
  border: 1px solid var(--pc-line);
  border-radius: 9px;
  background: #fff;
  color: var(--pc-text-2);
  cursor: pointer;
  transition: all 0.2s ease;
}

.icon-btn:hover {
  color: var(--pc-accent-strong);
  border-color: var(--pc-accent);
}

.topbar__titles {
  min-width: 0;
}

.topbar__titles h1 {
  font-size: 17px;
  font-weight: 700;
  color: var(--pc-ink-900);
  letter-spacing: -0.2px;
  line-height: 1.3;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.topbar__titles p {
  font-size: 12px;
  color: var(--pc-muted);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.topbar__right {
  margin-left: auto;
  display: flex;
  align-items: center;
  gap: 12px;
}

.help-btn {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  height: 30px;
  padding: 0 11px;
  border-radius: var(--pc-radius-pill);
  border: 1px solid var(--pc-line);
  background: #fff;
  color: var(--pc-text-2);
  font-size: 12px;
  font-weight: 500;
  cursor: pointer;
  transition: all 0.2s ease;
}

.help-btn:hover {
  border-color: var(--pc-accent);
  color: var(--pc-accent-strong);
  background: var(--pc-accent-soft);
}

.help-btn .el-icon {
  font-size: 14px;
}

.scope-chip {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 30px;
  padding: 0 12px;
  border-radius: var(--pc-radius-pill);
  background: var(--pc-gold-soft);
  color: #8a6113;
  font-size: 12px;
  font-weight: 600;
}

.date-chip {
  font-size: 12px;
  color: var(--pc-muted);
  font-family: var(--pc-font-mono);
  letter-spacing: -0.2px;
}

.user-chip {
  display: flex;
  align-items: center;
  gap: 9px;
  padding: 5px 10px 5px 5px;
  border: 1px solid var(--pc-line);
  border-radius: var(--pc-radius-pill);
  background: #fff;
  cursor: pointer;
  transition: all 0.2s ease;
}

.user-chip:hover {
  border-color: var(--pc-accent);
  box-shadow: var(--pc-shadow-xs);
}

.user-chip__avatar {
  width: 30px;
  height: 30px;
  border-radius: 50%;
  display: grid;
  place-items: center;
  background: linear-gradient(135deg, #16c4b0, #0b8f86);
  color: #fff;
  font-weight: 700;
  font-size: 13px;
}

.user-chip__meta {
  display: flex;
  flex-direction: column;
  line-height: 1.2;
  text-align: left;
}

.user-chip__meta strong {
  font-size: 12.5px;
  color: var(--pc-text);
  font-weight: 600;
  max-width: 130px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.user-chip__meta small {
  font-size: 10.5px;
  color: var(--pc-faint);
}

.user-chip__arrow {
  font-size: 12px;
  color: var(--pc-faint);
}

.content {
  flex: 1;
  min-height: 0;
}

.overlay {
  position: fixed;
  inset: 0;
  background: rgba(6, 24, 33, 0.5);
  backdrop-filter: blur(2px);
  z-index: 25;
}

/* ---------------------------------- 响应式 ---------------------------------- */
@media (max-width: 900px) {
  .sidebar {
    transform: translateX(-100%);
    width: var(--pc-sidebar-w);
    box-shadow: 20px 0 50px rgba(5, 22, 31, 0.4);
  }

  .shell--mobile-open .sidebar {
    transform: translateX(0);
  }

  .main,
  .shell--collapsed .main {
    margin-left: 0;
  }

  .topbar {
    padding: 0 14px;
    gap: 10px;
  }

  .topbar__menu {
    display: grid;
  }

  .topbar__titles p,
  .date-chip {
    display: none;
  }

  .scope-chip span {
    max-width: 90px;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
}

@media (max-width: 560px) {
  .user-chip__meta {
    display: none;
  }
  .topbar__titles h1 {
    font-size: 15px;
  }
}
</style>
