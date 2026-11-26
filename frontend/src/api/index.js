import request from './request';

/* ------------------------------ 系统 ------------------------------ */
export const healthApi = {
  check: () => request.get('/health', { silent: true })
};

/* ------------------------------ 认证 ------------------------------ */
export const authApi = {
  login: (payload) => request.post('/auth/login', payload, { silent: true }),
  me: () => request.get('/auth/me', { silent: true }),
  changePassword: (payload) => request.put('/auth/password', payload)
};

/* ------------------------------ 元数据 ------------------------------ */
export const metaApi = {
  schema: () => request.get('/meta/schema'),
  options: () => request.get('/meta/options')
};

/* ------------------------------ 用户 ------------------------------ */
export const userApi = {
  list: (params) => request.get('/users', { params }),
  create: (payload) => request.post('/users', payload),
  update: (id, payload) => request.put(`/users/${id}`, payload),
  setStatus: (id, status) => request.patch(`/users/${id}/status`, { status }),
  resetPassword: (id, password) => request.post(`/users/${id}/reset-password`, { password }),
  remove: (id) => request.delete(`/users/${id}`)
};

/* ------------------------------ 学院 ------------------------------ */
export const collegeApi = {
  list: (params) => request.get('/colleges', { params }),
  create: (payload) => request.post('/colleges', payload),
  update: (id, payload) => request.put(`/colleges/${id}`, payload),
  remove: (id) => request.delete(`/colleges/${id}`)
};

/* ------------------------------ 任务 ------------------------------ */
export const taskApi = {
  list: (params) => request.get('/tasks', { params }),
  create: (payload) => request.post('/tasks', payload),
  update: (id, payload) => request.put(`/tasks/${id}`, payload),
  remove: (id) => request.delete(`/tasks/${id}`)
};

/* ------------------------------ 任务运营 ------------------------------ */
export const operationApi = {
  list: (params) => request.get('/operations', { params }),
  myScope: () => request.get('/operations/my-scope'),
  create: (payload) => request.post('/operations', payload),
  update: (id, payload) => request.put(`/operations/${id}`, payload),
  remove: (id) => request.delete(`/operations/${id}`)
};

/* ------------------------------ 企业 ------------------------------ */
export const enterpriseApi = {
  list: (params) => request.get('/enterprises', { params }),
  detail: (id) => request.get(`/enterprises/${id}`),
  create: (payload) => request.post('/enterprises', payload),
  update: (id, payload) => request.put(`/enterprises/${id}`, payload),
  remove: (id) => request.delete(`/enterprises/${id}`)
};

/* ------------------------------ 业务数据 ------------------------------ */
export const dataApi = {
  list: (params) => request.get('/data', { params }),
  detail: (id) => request.get(`/data/${id}`),
  create: (payload) => request.post('/data', payload),
  update: (id, payload) => request.put(`/data/${id}`, payload),
  remove: (id) => request.delete(`/data/${id}`),
  batchRemove: (ids) => request.post('/data/batch-delete', { ids }),
  uploadAttachment: (id, file, onProgress) => {
    const form = new FormData();
    form.append('file', file);
    return request.post(`/data/${id}/attachment`, form, {
      headers: { 'Content-Type': 'multipart/form-data' },
      onUploadProgress: onProgress
    });
  },
  removeAttachment: (id) => request.delete(`/data/${id}/attachment`),
  downloadAttachment: async (id, filename) => {
    const blob = await request.get(`/data/${id}/attachment`, { responseType: 'blob' });
    saveBlob(blob, filename || `业务数据附件-${id}.zip`);
  }
};

/* ------------------------------ 统计 ------------------------------ */
export const statsApi = {
  overview: () => request.get('/stats/overview')
};

/* ------------------------------ 数据导入导出（管理员） ------------------------------ */
export const transferApi = {
  preview: (params) => request.get('/transfer/excel/preview', { params }),
  exportExcel: (params) => request.get('/transfer/excel/export', { params, responseType: 'blob', timeout: 120000 }),
  downloadTemplate: () => request.get('/transfer/excel/template', { responseType: 'blob', timeout: 60000 }),
  importExcel: (file, mode = 'skip') => {
    const form = new FormData();
    form.append('file', file);
    form.append('mode', mode);
    return request.post('/transfer/excel/import', form, {
      headers: { 'Content-Type': 'multipart/form-data' },
      timeout: 180000
    });
  },
  exportSql: () => request.get('/transfer/sql/export', { responseType: 'blob', timeout: 120000 }),
  importSql: (file) => {
    const form = new FormData();
    form.append('file', file);
    form.append('confirm', 'IMPORT');
    return request.post('/transfer/sql/import', form, {
      headers: { 'Content-Type': 'multipart/form-data' },
      timeout: 180000
    });
  }
};

/** 触发浏览器下载 */
export function saveBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}
