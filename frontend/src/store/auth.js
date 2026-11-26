import { defineStore } from 'pinia';
import { authApi } from '../api';
import { getToken, setToken } from '../api/request';

const USER_KEY = 'pc_user';

function readCachedUser() {
  try {
    const raw = localStorage.getItem(USER_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch (_) {
    return null;
  }
}

function cacheUser(user) {
  if (user) localStorage.setItem(USER_KEY, JSON.stringify(user));
  else localStorage.removeItem(USER_KEY);
}

export const useAuthStore = defineStore('auth', {
  state: () => ({
    token: getToken(),
    user: readCachedUser(),
    loading: false
  }),

  getters: {
    isLoggedIn: (state) => Boolean(state.token),
    isAdmin: (state) => state.user?.permission === '管理员',
    roleLabel: (state) => state.user?.permission || '',
    displayName: (state) => state.user?.user_name || '',
    collegeName: (state) => state.user?.college_name || '',
    initials: (state) => (state.user?.user_name || '?').slice(0, 1)
  },

  actions: {
    async login(payload) {
      const data = await authApi.login(payload);
      this.token = data.token;
      this.user = data.user;
      setToken(data.token);
      cacheUser(data.user);
      return data.user;
    },

    async fetchMe() {
      const data = await authApi.me();
      this.user = data.user;
      cacheUser(data.user);
      return data.user;
    },

    async logout() {
      this.token = '';
      this.user = null;
      setToken('');
      cacheUser(null);
    },

    hasRole(roles) {
      if (!roles || !roles.length) return true;
      return roles.includes(this.user?.permission);
    }
  }
});
