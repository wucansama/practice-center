/** 展示格式化工具（统一全站数字、金额、日期、百分比口径） */

export function formatInt(value) {
  if (value === null || value === undefined || value === '') return '—';
  const num = Number(value);
  if (!Number.isFinite(num)) return '—';
  return num.toLocaleString('zh-CN', { maximumFractionDigits: 0 });
}

/** 金额：默认带千分位与两位小数 */
export function formatMoney(value, { cents = true } = {}) {
  if (value === null || value === undefined || value === '') return '—';
  const num = Number(value);
  if (!Number.isFinite(num)) return '—';
  return (
    '¥' +
    num.toLocaleString('zh-CN', {
      minimumFractionDigits: cents ? 2 : 0,
      maximumFractionDigits: cents ? 2 : 0
    })
  );
}

/** 大额金额缩写：12.5 万 / 1.2 亿 */
export function formatMoneyShort(value) {
  if (value === null || value === undefined || value === '') return '—';
  const num = Number(value);
  if (!Number.isFinite(num)) return '—';
  const abs = Math.abs(num);
  if (abs >= 100000000) return `${(num / 100000000).toFixed(2)} 亿`;
  if (abs >= 10000) return `${(num / 10000).toFixed(1)} 万`;
  return num.toLocaleString('zh-CN', { maximumFractionDigits: 0 });
}

/** 学时 / 小数：保留一位小数 */
export function formatHours(value) {
  if (value === null || value === undefined || value === '') return '—';
  const num = Number(value);
  if (!Number.isFinite(num)) return '—';
  return num.toLocaleString('zh-CN', { minimumFractionDigits: 0, maximumFractionDigits: 1 });
}

/** 完成率（0~1 → 百分比字符串），分母为 0 返回 — */
export function formatRate(done, plan) {
  const d = Number(done);
  const p = Number(plan);
  if (!Number.isFinite(d) || !Number.isFinite(p) || p <= 0) return '—';
  return `${((d / p) * 100).toFixed(1)}%`;
}

/** 完成率数值（用于进度条，0~100 截断） */
export function rateNumber(done, plan) {
  const d = Number(done);
  const p = Number(plan);
  if (!Number.isFinite(d) || !Number.isFinite(p) || p <= 0) return 0;
  return Math.min(100, Math.max(0, (d / p) * 100));
}

export function formatDate(value) {
  if (!value) return '—';
  return String(value).slice(0, 10);
}

export function formatDateTime(value) {
  if (!value) return '—';
  return String(value).slice(0, 16);
}

export function formatMonth(value) {
  if (!value) return '—';
  const [year, month] = String(value).split('-');
  return `${year} 年 ${Number(month)} 月`;
}

/** 相对时间：3 分钟前 / 昨天 */
export function fromNow(value) {
  if (!value) return '—';
  const date = new Date(String(value).replace(' ', 'T'));
  const diff = Date.now() - date.getTime();
  const minute = 60000;
  if (diff < minute) return '刚刚';
  if (diff < 60 * minute) return `${Math.floor(diff / minute)} 分钟前`;
  if (diff < 24 * 60 * minute) return `${Math.floor(diff / (60 * minute))} 小时前`;
  if (diff < 30 * 24 * 60 * minute) return `${Math.floor(diff / (24 * 60 * minute))} 天前`;
  return formatDate(value);
}

/** 字典转选项 */
export function toOptions(list, valueKey, labelKey) {
  return (list || []).map((item) => ({ value: item[valueKey], label: item[labelKey] }));
}

export function shortName(name, max = 10) {
  if (!name) return '—';
  return name.length > max ? `${name.slice(0, max)}…` : name;
}
