// ─────────────────────────────────────────────────────────────
// Source Registry — ادغام رسانه‌های داخلی با رسانه‌های سفارشی کاربر
// رسانه‌های داخلی در sources.ts ثابت‌اند؛ رسانه‌های اضافه‌شده از
// پنل در جدول Source با custom=true ذخیره می‌شوند و این ماژول
// هر دو را با وضعیت enabled ادغام می‌کند.
// ─────────────────────────────────────────────────────────────

import { db } from '@/lib/db';
import { SOURCES } from './sources';
import type { SourceDef, SourceCategory, SourceLanguage } from './types';

type SourceRow = {
  id: string;
  nameFa: string;
  nameEn: string;
  domain: string;
  altDomains: string;
  language: string;
  category: string;
  allowedPaths: string;
  logo: string;
  enabled: boolean;
  freeAccess: boolean;
  rssUrl: string | null;
  custom: boolean;
  lastStatus: string | null;
  lastOkAt: Date | null;
  createdAt: Date;
};

function rowToDef(r: SourceRow): SourceDef {
  return {
    id: r.id,
    nameFa: r.nameFa,
    nameEn: r.nameEn,
    domain: r.domain,
    altDomains: r.altDomains ? r.altDomains.split(',').map((x) => x.trim()).filter(Boolean) : [],
    language: (r.language === 'en' ? 'en' : 'fa') as SourceLanguage,
    category: (r.category === 'energy' || r.category === 'economy' || r.category === 'general' ? r.category : 'general') as SourceCategory,
    allowedPaths: r.allowedPaths ? r.allowedPaths.split(',').map((x) => x.trim()).filter(Boolean) : [],
    freeAccess: r.freeAccess,
    rssUrl: r.rssUrl || null,
    custom: r.custom,
    enabled: r.enabled,
  };
}

/** همه رسانه‌ها (داخلی + سفارشی) با وضعیت enabled از دیتابیس */
export async function getAllSources(): Promise<SourceDef[]> {
  const byId = new Map<string, SourceDef>();
  for (const s of SOURCES) byId.set(s.id, { ...s, enabled: true, custom: false, rssUrl: null });

  let rows: SourceRow[] = [];
  try {
    rows = (await db.source.findMany()) as SourceRow[];
  } catch {
    rows = [];
  }
  for (const r of rows) {
    if (byId.has(r.id)) {
      // رسانه داخلی — فقط وضعیت فعال/غیرفعال از دیتابیس اعمال می‌شود
      const prev = byId.get(r.id)!;
      const rssOverride = r.rssUrl || prev.rssUrl || null;
      byId.set(r.id, { ...prev, enabled: r.enabled, rssUrl: rssOverride });
      continue;
    }
    if (!r.custom) continue; // ردیف قدیمی بدون تعریف داخلی — نادیده گرفته می‌شود
    byId.set(r.id, rowToDef(r));
  }
  return [...byId.values()];
}

/** فقط رسانه‌های فعال برای اجرای جست‌وجو */
export async function getActiveSources(): Promise<SourceDef[]> {
  const all = await getAllSources();
  return all.filter((s) => s.enabled !== false);
}
