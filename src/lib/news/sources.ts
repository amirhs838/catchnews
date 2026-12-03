import type { SourceDef } from './types';

// ─────────────────────────────────────────────────────────────
// Source Registry — فهرست قطعی ۱۹ رسانه
// دامنه‌ها بر اساس مستندات رسمی هر رسانه ثبت شده‌اند.
// هیچ رسانه‌ای خارج از این فهرست در نتایج پذیرفته نمی‌شود.
// ─────────────────────────────────────────────────────────────

export const SOURCES: SourceDef[] = [
  // ── رسانه‌های بین‌المللی ──
  {
    id: 'argusmedia',
    nameFa: 'آرگوس مدیا',
    nameEn: 'Argus Media',
    domain: 'argusmedia.com',
    altDomains: ['www.argusmedia.com', 'media.argusmedia.com'],
    language: 'en',
    category: 'energy',
    allowedPaths: [], // هر مسیر خبری/تحلیلی مجاز است؛ مسیرهای قیمت‌گذاری مختص مشترکین فیلتر می‌شوند
    freeAccess: false,
  },
  {
    id: 'bloomberg',
    nameFa: 'بلومبرگ',
    nameEn: 'Bloomberg',
    domain: 'bloomberg.com',
    altDomains: ['www.bloomberg.com', 'news.bloombergtax.com', 'news.bloombergpolitics.com'],
    language: 'en',
    category: 'economy',
    allowedPaths: ['/news', '/markets'],
    freeAccess: false,
  },
  {
    id: 'spglobal',
    nameFa: 'پلاتس / اس‌اندپی گلوبال انرژی',
    nameEn: 'Platts / S&P Global Energy',
    domain: 'spglobal.com',
    altDomains: ['www.spglobal.com', 'www.spglobal.com/commodityinsights', 'platts.com', 'investor.spglobal.com', 'www.platts.com'],
    language: 'en',
    category: 'energy',
    // جست‌وجو محدود به بخش‌های خبری Platts/Energy و مسیرهای رسمی مرتبط
    allowedPaths: ['/commodityinsights', '/market-transparency', '/energy', '/platts', '/en/commodityinsights', '/en/market-transparency', '/_division/_root/_special-report', '/news-releases', '/press-releases', '/news', '/en/news-releases'],
    freeAccess: false,
  },
  {
    id: 'icis',
    nameFa: 'آی‌سی‌آی‌اس',
    nameEn: 'ICIS',
    domain: 'icis.com',
    altDomains: ['www.icis.com'],
    language: 'en',
    category: 'energy',
    allowedPaths: ['/explore', '/resources', '/knowledge', '/chemicals-and-the-economy', '/insight', '/blogs', '/analysis', '/commodity-explained'],
    freeAccess: false,
  },
  {
    id: 'economist',
    nameFa: 'اکونومیست',
    nameEn: 'The Economist',
    domain: 'economist.com',
    altDomains: ['www.economist.com'],
    language: 'en',
    category: 'economy',
    allowedPaths: [],
    freeAccess: false,
  },
  {
    id: 'economictimes',
    nameFa: 'اکونومیک تایمز',
    nameEn: 'The Economic Times',
    domain: 'economictimes.indiatimes.com',
    altDomains: ['m.economictimes.com', 'm.economictimes.indiatimes.com', 'energy.economictimes.indiatimes.com', 'auto.economictimes.indiatimes.com', 'government.economictimes.indiatimes.com'],
    language: 'en',
    category: 'economy',
    allowedPaths: [],
    freeAccess: true,
  },
  {
    id: 'ft',
    nameFa: 'فایننشیال تایمز',
    nameEn: 'Financial Times',
    domain: 'ft.com',
    altDomains: ['www.ft.com'],
    language: 'en',
    category: 'economy',
    allowedPaths: ['/content'],
    freeAccess: false,
  },
  {
    id: 'wsj',
    nameFa: 'وال‌استریت ژورنال',
    nameEn: 'The Wall Street Journal',
    domain: 'wsj.com',
    altDomains: ['www.wsj.com'],
    language: 'en',
    category: 'economy',
    // مقالات WSJ با الگوی بخش/اسلاگ هستند (business/energy-oil/...) — همه مسیرها مجاز
    allowedPaths: [],
    freeAccess: false,
  },
  {
    id: 'washingtonpost',
    nameFa: 'واشنگتن پست',
    nameEn: 'The Washington Post',
    domain: 'washingtonpost.com',
    altDomains: ['www.washingtonpost.com'],
    language: 'en',
    category: 'general',
    allowedPaths: [],
    freeAccess: true,
  },
  {
    id: 'db',
    nameFa: 'دویچه بانک',
    nameEn: 'Deutsche Bank',
    domain: 'db.com',
    altDomains: ['www.db.com', 'investor-relations.db.com'],
    language: 'en',
    category: 'economy',
    // صرفاً گزارش‌ها، تحقیقات، تحلیل‌ها، اطلاعیه‌ها و اخبار رسمی
    allowedPaths: ['/research', '/media', '/stories', '/perspectives', '/institute', '/who-we-are', '/en/research', '/en/media', '/en/stories', '/en/perspectives', '/en/institute', '/en/who-we-are', '/news', '/what-next', '/en/news'],
    freeAccess: true,
  },
  {
    id: 'reuters',
    nameFa: 'رویترز',
    nameEn: 'Reuters',
    domain: 'reuters.com',
    altDomains: ['www.reuters.com'],
    language: 'en',
    category: 'general',
    allowedPaths: ['/world', '/business', '/markets', '/energy', '/commodities', '/sustainability', '/technology', '/legal'],
    freeAccess: true,
  },
  {
    id: 'cnbc',
    nameFa: 'سی‌ان‌بی‌سی',
    nameEn: 'CNBC',
    domain: 'cnbc.com',
    altDomains: ['www.cnbc.com'],
    language: 'en',
    category: 'economy',
    allowedPaths: [],
    freeAccess: true,
  },
  {
    id: 'cnn',
    nameFa: 'سی‌ان‌ان',
    nameEn: 'CNN',
    domain: 'cnn.com',
    altDomains: ['www.cnn.com', 'edition.cnn.com'],
    language: 'en',
    category: 'general',
    allowedPaths: [],
    freeAccess: true,
  },

  // ── رسانه‌های ایرانی ──
  {
    id: 'irna',
    nameFa: 'ایرنا',
    nameEn: 'IRNA',
    domain: 'irna.ir',
    altDomains: ['www.irna.ir'],
    language: 'fa',
    category: 'general',
    allowedPaths: ['/news', '/photo', '/video'],
    freeAccess: true,
  },
  {
    id: 'isna',
    nameFa: 'ایسنا',
    nameEn: 'ISNA',
    domain: 'isna.ir',
    altDomains: ['www.isna.ir'],
    language: 'fa',
    category: 'general',
    allowedPaths: ['/news', '/photo', '/video'],
    freeAccess: true,
  },
  {
    id: 'farsnews',
    nameFa: 'فارس',
    nameEn: 'Fars News',
    domain: 'farsnews.ir',
    altDomains: ['www.farsnews.ir'],
    language: 'fa',
    category: 'general',
    allowedPaths: ['/news'],
    freeAccess: true,
  },
  {
    id: 'tasnimnews',
    nameFa: 'تسنیم',
    nameEn: 'Tasnim News',
    domain: 'tasnimnews.com',
    altDomains: ['www.tasnimnews.com'],
    language: 'fa',
    category: 'general',
    allowedPaths: ['/fa/news', '/fa/photo', '/fa/video'],
    freeAccess: true,
  },
  {
    id: 'iribnews',
    nameFa: 'خبرگزاری صداوسیما',
    nameEn: 'IRIB News',
    domain: 'iribnews.ir',
    altDomains: ['www.iribnews.ir'],
    language: 'fa',
    category: 'general',
    allowedPaths: [],
    freeAccess: true,
  },
  {
    id: 'shana',
    nameFa: 'شانا (وزارت نفت)',
    nameEn: 'SHANA (Ministry of Petroleum)',
    domain: 'shana.ir',
    altDomains: ['www.shana.ir'],
    language: 'fa',
    category: 'energy',
    allowedPaths: ['/news', '/fa/news', '/fullnews'],
    freeAccess: true,
  },
];

export const SOURCE_BY_ID = new Map(SOURCES.map((s) => [s.id, s]));

export const SOURCE_FEEDS: Record<string, string> = {
  irna: 'https://www.irna.ir/rss',
  isna: 'https://www.isna.ir/rss',
  shana: 'https://www.shana.ir/rss',
  tasnimnews: 'https://www.tasnimnews.com/fa/rss',
  farsnews: 'https://www.farsnews.ir/rss',
  iribnews: 'https://www.iribnews.ir/rss',
};

export function getEnabledSources(): SourceDef[] {
  return SOURCES;
}

/**
 * اعتبارسنجی دامنه هر نتیجه در Backend
 * هیچ نتیجه‌ای خارج از دامنه‌های مجاز پذیرفته نمی‌شود.
 */
export function validateDomain(source: SourceDef, hostname: string, pathname: string): boolean {
  const host = hostname.toLowerCase().replace(/^www\./, '');
  const allowedHosts = new Set<string>();
  allowedHosts.add(source.domain.replace(/^www\./, '').toLowerCase());
  for (const alt of source.altDomains) {
    allowedHosts.add(alt.replace(/^www\./, '').toLowerCase());
  }
  if (!allowedHosts.has(host)) return false;

  // مسیرهای مجاز (اگر تعریف شده باشند)
  if (source.allowedPaths.length > 0) {
    const p = pathname.toLowerCase();
    const ok = source.allowedPaths.some((ap) => p.startsWith(ap.toLowerCase()));
    if (!ok) return false;
  }
  return true;
}

export function faviconUrl(domain: string, size = 64): string {
  return `https://www.google.com/s2/favicons?domain=${domain}&sz=${size}`;
}

export function sourceLogo(sourceId: string): string {
  const s = SOURCE_BY_ID.get(sourceId);
  if (!s) return '';
  return faviconUrl(s.domain);
}
