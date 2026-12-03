// لوگوی رسانه‌ها با favicon رایگان گوگل (بدون هزینه، بدون کلید)
import { SOURCE_BY_ID, faviconUrl } from './sources';

export function SOURCE_LOGO(sourceId: string): string {
  const s = SOURCE_BY_ID.get(sourceId);
  if (s) return faviconUrl(s.domain);
  // رسانه‌های سفارشی کاربر — id همان دامنه است (مثلاً bbc.com)
  if (/^[a-z0-9.-]+\.[a-z]{2,}$/i.test(sourceId)) return faviconUrl(sourceId);
  return '';
}
