import { createRouter, createWebHistory } from 'vue-router';
import { ElMessage } from 'element-plus';
import { useAuthStore } from '../store/auth';

const ADMIN = ['管理员'];
const ALL = ['管理员', '二级学院'];

const routes = [
  {
    path: '/login',
    name: 'login',
    component: () => import('../views/Login.vue'),
    meta: { public: true, title: '登录' }
  },
  {
    path: '/',
    component: () => import('../layouts/AppLayout.vue'),
    redirect: '/dashboard',
    children: [
      {
        path: 'dashboard',
        name: 'dashboard',
        component: () => import('../views/Dashboard.vue'),
        meta: { title: '数据总览', subtitle: '实践中心运营数据的整体视图与趋势洞察', icon: 'DataBoard', roles: ALL, group: '概览' }
      },
      {
        path: 'data',
        name: 'data',
        component: () => import('../views/DataManage.vue'),
        meta: { title: '业务数据', subtitle: '任务计划与完成指标（人数 / 学时 / 收入）的填报与管理', icon: 'Tickets', roles: ALL, group: '业务' }
      },
      {
        path: 'enterprises',
        name: 'enterprises',
        component: () => import('../views/EnterpriseManage.vue'),
        meta: { title: '企业信息', subtitle: '合作企业档案、信用信息与责任学院归属', icon: 'OfficeBuilding', roles: ALL, group: '业务' }
      },
      {
        path: 'my-scope',
        name: 'myScope',
        component: () => import('../views/MyScope.vue'),
        meta: { title: '责任任务与运营计划', subtitle: '本学院责任范围内的任务名称与任务运营计划', icon: 'Compass', roles: ['二级学院'], group: '业务' }
      },
      {
        path: 'tasks',
        name: 'tasks',
        component: () => import('../views/TaskManage.vue'),
        meta: { title: '任务管理', subtitle: '维护任务名称管理表（task_name）', icon: 'CollectionTag', roles: ADMIN, group: '基础配置' }
      },
      {
        path: 'operations',
        name: 'operations',
        component: () => import('../views/OperationManage.vue'),
        meta: { title: '运营管理', subtitle: '维护任务运营表（task_operation）并关联所属任务', icon: 'SetUp', roles: ADMIN, group: '基础配置' }
      },
      {
        path: 'colleges',
        name: 'colleges',
        component: () => import('../views/CollegeManage.vue'),
        meta: { title: '学院管理', subtitle: '维护二级学院表（college）', icon: 'School', roles: ADMIN, group: '基础配置' }
      },
      {
        path: 'users',
        name: 'users',
        component: () => import('../views/UserManage.vue'),
        meta: { title: '用户管理', subtitle: '账号、权限与启停状态维护', icon: 'UserFilled', roles: ADMIN, group: '基础配置' }
      },
      {
        path: 'transfer',
        name: 'transfer',
        component: () => import('../views/Transfer.vue'),
        meta: { title: '数据导入导出', subtitle: '管理员专属：Excel / SQL 导入导出与整库备份恢复', icon: 'Download', roles: ADMIN, group: '系统' }
      },
      {
        path: 'guide',
        name: 'guide',
        component: () => import('../views/Guide.vue'),
        meta: { title: '使用引导', subtitle: '按步骤完成配置与数据填报，含字段说明与常见问题', icon: 'QuestionFilled', roles: ALL, group: '系统' }
      },
      {
        path: 'schema',
        name: 'schema',
        component: () => import('../views/SchemaModel.vue'),
        meta: { title: '数据模型', subtitle: '《数据库表结构设计说明书》六张业务表与表间关系', icon: 'Grid', roles: ALL, group: '系统' }
      },
      {
        path: 'profile',
        name: 'profile',
        component: () => import('../views/Profile.vue'),
        meta: { title: '个人中心', subtitle: '账号信息与密码安全', icon: 'User', roles: ALL, group: '系统' }
      }
    ]
  },
  {
    path: '/:pathMatch(.*)*',
    name: 'not-found',
    component: () => import('../views/NotFound.vue'),
    meta: { public: true, title: '页面不存在' }
  }
];

const router = createRouter({
  history: createWebHistory(),
  routes,
  scrollBehavior: () => ({ top: 0 })
});

router.beforeEach(async (to) => {
  const auth = useAuthStore();

  if (to.meta.public) {
    if (to.name === 'login' && auth.token) return { name: 'dashboard' };
    return true;
  }

  if (!auth.token) {
    return { name: 'login', query: { redirect: to.fullPath } };
  }

  if (!auth.user) {
    try {
      await auth.fetchMe();
    } catch (_) {
      await auth.logout();
      return { name: 'login', query: { redirect: to.fullPath } };
    }
  }

  if (to.meta.roles && !auth.hasRole(to.meta.roles)) {
    ElMessage.warning('当前账号无权访问该页面');
    return { name: 'dashboard' };
  }

  return true;
});

router.afterEach((to) => {
  document.title = to.meta.title ? `${to.meta.title} · 实践中心` : '实践中心 · 运营数据管理平台';
});

export default router;
