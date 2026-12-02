'use client';

// توابع نمایش زمان سمت کاربر — همه به وقت تهران و تقویم شمسی
import { TEHRAN_TZ } from './time';

const faDate = new Intl.DateTimeFormat('fa-IR', { timeZone: TEHRAN_TZ, year: 'numeric', month: 'long', day: 'numeric' });
const faTime = new Intl.DateTimeFormat('fa-IR', { timeZone: TEHRAN_TZ, hour: '2-digit', minute: '2-digit', hour12: false });
const faClock = new Intl.DateTimeFormat('fa-IR', { timeZone: TEHRAN_TZ, hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false });
const faDateShort = new Intl.DateTimeFormat('fa-IR', { timeZone: TEHRAN_TZ, year: 'numeric', month: 'long', day: 'numeric', weekday: 'long' });

export function jalaliDate(d: Date): string {
  return faDate.format(d);
}

export function tehranTime(d: Date): string {
  return faTime.format(d);
}

export function tehranClock(d: Date): string {
  return faClock.format(d);
}

export function tehranTodayLabel(d: Date): string {
  return faDateShort.format(d);
}

export function relativeFa(from: Date, now: Date): string {
  const diffSec = Math.max(0, Math.floor((now.getTime() - from.getTime()) / 1000));
  if (diffSec < 45) return 'چند لحظه پیش';
  const m = Math.floor(diffSec / 60);
  if (m < 60) return `${faNum(m)} دقیقه پیش`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${faNum(h)} ساعت پیش`;
  const d = Math.floor(h / 24);
  if (d < 30) return `${faNum(d)} روز پیش`;
  const mo = Math.floor(d / 30);
  if (mo < 12) return `${faNum(mo)} ماه پیش`;
  return `${faNum(Math.floor(mo / 12))} سال پیش`;
}

export function faNum(n: string | number): string {
  const fa = '۰۱۲۳۴۵۶۷۸۹';
  return String(n).replace(/\d/g, (d) => fa[Number(d)]);
}

export function formatDuration(ms: number): string {
  if (ms < 1000) return `${faNum(ms)} میلی‌ثانیه`;
  const s = ms / 1000;
  if (s < 60) return `${faNum(s.toFixed(1))} ثانیه`;
  const m = Math.floor(s / 60);
  const rem = Math.round(s % 60);
  return `${faNum(m)} دقیقه و ${faNum(rem)} ثانیه`;
}

/** نمایش زمان خبر: «۱۱ آذر ۱۴۰۵ | ساعت ۱۳:۳۰» یا «ساعت انتشار نامشخص» */
export function formatArticleTime(article: { publishedAtUtc: string | null; dateOnly: string | null }): string {
  if (article.publishedAtUtc) {
    const d = new Date(article.publishedAtUtc);
    return `${jalaliDate(d)} | ساعت ${tehranTime(d)}`;
  }
  if (article.dateOnly) return `${jalaliDate(new Date(article.dateOnly + 'T00:00:00Z'))} | ساعت انتشار نامشخص`;
  return 'تاریخ انتشار نامشخص';
}
