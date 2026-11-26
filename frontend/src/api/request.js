import axios from 'axios';
import { ElMessage } from 'element-plus';

const TOKEN_KEY = 'pc_token';

export function getToken() {
  return localStorage.getItem(TOKEN_KEY) || '';
}

export function setToken(token) {
  if (token) localStorage.setItem(TOKEN_KEY, token);
  else localStorage.removeItem(TOKEN_KEY);
}

const request = axios.create({
  baseURL: '/api',
  timeout: 20000
});

request.interceptors.request.use((config) => {
  const token = getToken();
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

let redirecting = false;

request.interceptors.response.use(
  (response) => {
    const payload = response.data;
    // 附件下载等二进制响应直接返回
    if (payload instanceof Blob || typeof payload === 'string') return payload;
    if (payload && typeof payload === 'object' && 'code' in payload) {
      if (payload.code === 0) return payload.data;
      return Promise.reject(Object.assign(new Error(payload.msg || '请求失败'), { code: payload.code }));
    }
    return payload;
  },
  (error) => {
    const response = error.response;
    const message =
      response?.data?.msg ||
      (error.code === 'ECONNABORTED' ? '请求超时，请稍后重试' : '') ||
      error.message ||
      '网络异常，请稍后重试';

    if (response?.status === 401) {
      setToken('');
      if (!redirecting) {
        redirecting = true;
        ElMessage.warning(message || '登录状态已失效，请重新登录');
        const redirect = encodeURIComponent(window.location.pathname + window.location.search);
        setTimeout(() => {
          window.location.replace(`/login?redirect=${redirect}`);
          redirecting = false;
        }, 300);
      }
    } else if (!error.config?.silent) {
      ElMessage.error(message);
    }
    return Promise.reject(Object.assign(new Error(message), { code: response?.status || 0 }));
  }
);

export default request;
