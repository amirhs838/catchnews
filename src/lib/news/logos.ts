// لوگوی رسانه‌ها با favicon رایگان گوگل (بدون هزینه، بدون کلید)
import { SOURCE_BY_ID, faviconUrl } from './sources';

export function SOURCE_LOGO(sourceId: string): string {
  const s = SOURCE_BY_ID.get(sourceId);
  if (!s) return '';
  return faviconUrl(s.domain);
}
