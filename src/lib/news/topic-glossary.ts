// ─────────────────────────────────────────────────────────────
// واژه‌نامه موضوعی نسخه پتروتایمز — شناسه پایدار: petrotimes-topics-v1
//
// چهار پایش دوزبانه، ۳۹ موضوع مستقل:
// - هر موضوع یک «برچسب سردبیری» با شاهد متن در تیتر/لید دارد
// - پذیرش خبر: حداقل یک شاهد موضوعی معتبر در تیتر یا لید کافی است
//   (بدون گیت محصول کالاداده — برچسب هر موضوع مستقل ثبت می‌شود)
// - detect: عبارت کشف در کوئری موتور (عبارت‌های مؤثر؛ بقیه برای تطبیق محلی)
// - acronym: مخفف حساس به حروف بزرگ (LNG/WTI/OPEC+/IRENEX/NPC)
// - ctxTerms: شاهد زمینه الزامی برای آن عبارت/موضوع
// - negativeGuardTerms: اگر همه شواهد ضعیف باشند و این واژه‌ها در متن
//   باشند، برچسب رد می‌شود (تفکیک موجودی انبار از ذخایر زمین‌شناسی و...)
// - blockedInside: برچسب این موضوع داخل شاهد موضوع دیگر ثبت نمی‌شود
//   (اوپک داخل OPEC+ — نسبت تصمیم به خود اوپک فقط با متن خبر)
// ─────────────────────────────────────────────────────────────

export interface TopicPhrase {
  p: string;
  detect?: boolean; // در کوئری کشف
  acronym?: boolean; // حساس به حروف بزرگ + مرز لاتین سخت
  weak?: boolean; // شاهد ضعیف — با نگهبان موضوعی رد می‌شود
  ctxTerms?: string[]; // شاهد زمینه الزامی فقط برای همین عبارت
}

export interface Topic {
  key: string;
  fa: string; // برچسب سردبیر
  detect?: boolean; // کل موضوع در حالت «کشف عمومی» (پیش‌فرض: دارای فرم detect)
  contextTerms?: string[]; // شاهد زمینه برای همه تطبیق‌های این موضوع
  negativeGuardTerms?: string[]; // نگهبان موضوعی وقتی همه شواهد ضعیف‌اند
  blockedInside?: string; // کلید موضوعی که شاهد داخلش برچسب نمی‌گیرد
  faForms: TopicPhrase[];
  enForms: TopicPhrase[];
}

export interface TopicFamily {
  key: string;
  letter: string;
  title: string;
  name: string; // نام رکورد MonitoredKeyword
  intervalMin: number;
  topics: Topic[];
}

// شاهد زمینه بازار ایران برای «بورس کالا/انرژی» بدون ذکر صریح ایران
const IRAN_MARKET_CTX = ['ایران', 'ایرانی', 'تهران', 'داخلی', 'ریال', 'Irn', 'Iran', 'Iranian', 'Tehran'];

// شاهد زمینه قرینه نفت/گاز/پالایش/پتروشیمی برای «نرخ خوراک» (خوراک دام وارد نمی‌شود)
const FEED_CONTEXT = [
  'نفت', 'گاز', 'پالایش', 'پالایشگاه', 'پتروشیمی', 'مجتمع', 'کراکر', 'انرژی', 'خوراک گاز',
  'oil', 'gas', 'refinery', 'refining', 'petrochemical', 'cracker', 'energy', 'fuel', 'naphtha',
];

// شاهد بازار قیر برای «asphalt» (آسفالت‌ریزی شهری برچسب نمی‌گیرد)
const ASPHALT_MARKET_CTX = [
  'price', 'prices', 'pricing', 'market', 'markets', 'supply', 'demand', 'production', 'exports', 'imports', 'export',
  'import', 'tender', 'bitumen', 'refinery', 'producer', 'قیمت', 'بهای', 'بازار', 'عرضه', 'تقاضا', 'تولید', 'صادرات',
  'واردات', 'تندر', 'مناقصه', 'قیر', 'پالایشگاه', 'محموله',
];

export const TOPIC_FAMILIES: TopicFamily[] = [
  // ─── پایش A ـ بازار نفت خام و اوپک — هر ۱۲۰ دقیقه — ۱۰ موضوع ──
  {
    key: 'A-crude-opec',
    letter: 'A',
    title: 'A ـ بازار نفت خام و اوپک',
    name: 'A ـ بازار نفت خام و اوپک — پایش موضوعی',
    intervalMin: 120,
    topics: [
      {
        key: 'crude',
        fa: 'نفت خام',
        faForms: [{ p: 'نفت خام', detect: true }],
        enForms: [{ p: 'crude oil', detect: true }, { p: 'crude prices', detect: true }, { p: 'crude exports' }],
      },
      {
        key: 'brent',
        fa: 'نفت برنت',
        faForms: [{ p: 'نفت برنت', detect: true }, { p: 'نفت خام برنت' }, { p: 'قیمت برنت', detect: true }],
        enForms: [{ p: 'Brent crude', detect: true }, { p: 'Brent futures' }, { p: 'Brent oil prices', detect: true }],
      },
      {
        key: 'wti',
        fa: 'نفت وست تگزاس (WTI)',
        // دستور تطبیق «نفت خام آمریکا با ذکر WTI»: مخفف WTI فقط با قرینه نفت برچسب می‌گیرد
        faForms: [{ p: 'نفت وست تگزاس', detect: true }, { p: 'نفت خام وست تگزاس اینترمدیت' }],
        enForms: [
          { p: 'West Texas Intermediate', detect: true },
          { p: 'WTI crude', detect: true },
          { p: 'WTI futures', detect: true },
          { p: 'WTI', detect: true, acronym: true, ctxTerms: ['نفت', 'crude', 'oil', 'futures', 'بورس', 'قیمت', 'price', 'prices', 'barrel'] },
        ],
      },
      {
        key: 'heavy-crude',
        fa: 'نفت سنگین',
        faForms: [{ p: 'نفت سنگین', detect: true }, { p: 'نفت خام سنگین' }],
        enForms: [{ p: 'heavy crude', detect: true }, { p: 'heavy crude oil' }],
      },
      {
        key: 'light-crude',
        fa: 'نفت سبک',
        faForms: [{ p: 'نفت سبک', detect: true }, { p: 'نفت خام سبک' }],
        enForms: [{ p: 'light crude', detect: true }, { p: 'light crude oil' }, { p: 'light sweet crude' }],
      },
      {
        key: 'oil-production',
        fa: 'تولید نفت',
        faForms: [{ p: 'تولید نفت', detect: true }, { p: 'تولید نفت خام' }, { p: 'استخراج نفت', detect: true }],
        enForms: [{ p: 'oil production', detect: true }, { p: 'crude production' }, { p: 'oil output', detect: true }, { p: 'crude output' }, { p: 'oil extraction' }],
      },
      {
        key: 'tanker',
        fa: 'نفتکش',
        // حمل نفت دریایی — حادثه/تحول نفتکش‌ها برای بازار نفت خبر است
        faForms: [{ p: 'نفتکش', detect: true }, { p: 'ناوگان نفتکش' }],
        enForms: [{ p: 'oil tanker', detect: true }, { p: 'crude tanker' }, { p: 'crude oil tanker' }],
      },
      {
        key: 'crude-inventories',
        fa: 'ذخایر و موجودی نفت',
        // «ذخایر نفت» شاهد ضعیف است؛ با نگهبان ذخایر اثبات‌شده/میدانی رد می‌شود
        negativeGuardTerms: ['proved', 'proven', 'اثبات‌شده', 'اثبات شده', 'میدان نفتی', 'oilfield', 'oil field', 'geological', 'زمین‌شناس'],
        faForms: [
          { p: 'موجودی نفت خام', detect: true },
          { p: 'ذخایر نفت خام' },
          { p: 'ذخایر نفت تجاری' },
          { p: 'ذخایر نفت', detect: true, weak: true },
        ],
        enForms: [
          { p: 'crude inventories', detect: true },
          { p: 'crude oil inventories' },
          { p: 'oil inventories', detect: true },
          { p: 'crude stockpiles' },
          { p: 'commercial crude stocks' },
        ],
      },
      {
        key: 'opec',
        fa: 'اوپک',
        // شاهد اوپک داخل «OPEC+/اوپک پلاس» برچسب نمی‌گیرد — نسبت تصمیم به خود اوپک فقط با متن
        blockedInside: 'opec-plus',
        faForms: [{ p: 'اوپک', detect: true }, { p: 'سازمان کشورهای صادرکننده نفت' }],
        enForms: [{ p: 'OPEC', detect: true }, { p: 'Organization of the Petroleum Exporting Countries' }],
      },
      {
        key: 'opec-plus',
        fa: 'اوپک‌پلاس',
        faForms: [{ p: 'اوپک پلاس', detect: true }, { p: 'اوپک‌پلاس', detect: true }, { p: 'اوپک+', detect: true }],
        enForms: [{ p: 'OPEC+', detect: true }, { p: 'OPEC Plus', detect: true }, { p: 'OPEC and its allies' }],
      },
    ],
  },

  // ─── پایش B ـ گاز، LNG، اتان و قیمت انرژی — هر ۱۲۰ دقیقه — ۸ موضوع ──
  {
    key: 'B-gas-lng-energy',
    letter: 'B',
    title: 'B ـ گاز، LNG، اتان و قیمت انرژی',
    name: 'B ـ گاز، LNG، اتان و قیمت انرژی — پایش موضوعی',
    intervalMin: 120,
    topics: [
      {
        key: 'natural-gas',
        fa: 'گاز طبیعی',
        // «گاز طبیعی» داخل «گاز طبیعی مایع» برچسب گاز طبیعی نمی‌گیرد (LNG محصول مستقل است)
        blockedInside: 'lng',
        faForms: [{ p: 'گاز طبیعی', detect: true }, { p: 'بازار گاز طبیعی' }, { p: 'قیمت گاز طبیعی', detect: true }],
        enForms: [{ p: 'natural gas', detect: true }, { p: 'natural gas prices', detect: true }, { p: 'natural gas market' }],
      },
      {
        key: 'lng',
        fa: 'گاز طبیعی مایع (LNG)',
        // LNG و LPG دو محصول مستقل‌اند؛ «گاز مایع» به‌تنهایی برچسب LNG نمی‌گیرد
        faForms: [{ p: 'گاز طبیعی مایع', detect: true }, { p: 'گاز طبیعی مایع‌شده' }, { p: 'ال‌ان‌جی', detect: true }, { p: 'ال ان جی', detect: true }],
        enForms: [{ p: 'LNG', detect: true, acronym: true }, { p: 'liquefied natural gas', detect: true }, { p: 'liquified natural gas' }],
      },
      {
        key: 'ethane',
        fa: 'اتان',
        // «اتانول» به‌صورت زیررشته تطبیق نمی‌شود (مرز واژه)؛ ethene/ethylene مال اتیلن‌اند
        faForms: [{ p: 'اتان', detect: true }, { p: 'خوراک اتان' }, { p: 'صادرات اتان' }],
        enForms: [{ p: 'ethane', detect: true }, { p: 'ethane feedstock' }, { p: 'ethane exports' }],
      },
      {
        key: 'gas-storage',
        fa: 'ذخایر گاز',
        // تفکیک ذخیره‌سازی فصلی/انبار از ذخایر زمین‌شناسی میدان گازی
        negativeGuardTerms: ['میدان', 'field', 'discovered', 'کشف میدان', 'geological', 'زمین‌شناس', 'proven', 'proved', 'اثبات‌شده'],
        faForms: [
          { p: 'ذخیره‌سازی گاز' },
          { p: 'موجودی انبارهای گاز' },
          { p: 'سطح ذخایر گاز' },
          { p: 'ذخایر گاز', detect: true, weak: true },
        ],
        enForms: [
          { p: 'gas storage', detect: true },
          { p: 'natural gas storage', detect: true },
          { p: 'gas inventories', detect: true },
          { p: 'gas storage levels' },
          { p: 'gas stocks' },
        ],
      },
      {
        key: 'energy-prices',
        fa: 'قیمت انرژی',
        faForms: [{ p: 'قیمت انرژی', detect: true }, { p: 'قیمت‌های انرژی' }, { p: 'بهای انرژی' }],
        enForms: [{ p: 'energy prices', detect: true }, { p: 'energy pricing' }, { p: 'energy costs' }],
      },
      {
        key: 'cng',
        fa: 'گاز فشرده (CNG)',
        faForms: [{ p: 'سی‌ان‌جی', detect: true }, { p: 'سی ان جی', detect: true }, { p: 'گاز فشرده', detect: true }],
        enForms: [{ p: 'CNG', detect: true, acronym: true }, { p: 'compressed natural gas', detect: true }],
      },
      {
        key: 'fuel-supply',
        fa: 'تأمین سوخت',
        faForms: [{ p: 'تأمین سوخت', detect: true }, { p: 'تامین سوخت', detect: true }],
        enForms: [{ p: 'fuel supply', detect: true }, { p: 'fuel supplies' }],
      },
      {
        key: 'gas-production',
        fa: 'تولید گاز',
        faForms: [{ p: 'تولید گاز', detect: true }, { p: 'گاز تولیدی' }, { p: 'استخراج گاز' }],
        enForms: [{ p: 'gas production', detect: true }, { p: 'gas output' }],
      },
    ],
  },

  // ─── پایش C ـ صنعت، بازار و تجارت پتروشیمی — هر ۱۸۰ دقیقه — ۱۲ موضوع ──
  {
    key: 'C-petrochemical-industry',
    letter: 'C',
    title: 'C ـ صنعت، بازار و تجارت پتروشیمی',
    name: 'C ـ صنعت، بازار و تجارت پتروشیمی — پایش موضوعی',
    intervalMin: 180,
    topics: [
      {
        key: 'petrochemical',
        fa: 'پتروشیمی',
        // واژه عمومی کشف؛ پذیرش خبر عمومی با شاهد تیتر/لید (مستثنی‌های سردبیر خبر ورزشی را حذف می‌کند)
        faForms: [{ p: 'پتروشیمی', detect: true }, { p: 'محصولات پتروشیمی', detect: true }],
        enForms: [{ p: 'petrochemical', detect: true }, { p: 'petrochemicals', detect: true }],
      },
      {
        key: 'pc-industry',
        fa: 'صنعت پتروشیمی',
        faForms: [{ p: 'صنعت پتروشیمی', detect: true }, { p: 'صنایع پتروشیمی', detect: true }],
        enForms: [{ p: 'petrochemical industry', detect: true }, { p: 'petrochemical sector' }],
      },
      {
        key: 'pc-market',
        fa: 'بازار پتروشیمی',
        faForms: [{ p: 'بازار پتروشیمی', detect: true }, { p: 'بازار محصولات پتروشیمی' }],
        enForms: [{ p: 'petrochemical market', detect: true }, { p: 'petrochemical markets' }],
      },
      {
        key: 'pc-feedstock',
        fa: 'خوراک پتروشیمی',
        faForms: [{ p: 'خوراک پتروشیمی', detect: true }, { p: 'خوراک واحدهای پتروشیمی' }, { p: 'تأمین خوراک پتروشیمی' }],
        enForms: [
          { p: 'petrochemical feedstock', detect: true },
          { p: 'petrochemical feedstocks' },
          { p: 'feedstock supply', ctxTerms: ['petrochemical', 'پتروشیمی', 'پترو'] },
        ],
      },
      {
        key: 'polymer-market',
        fa: 'بازار پلیمر',
        faForms: [{ p: 'بازار پلیمر', detect: true }, { p: 'بازار پلیمرها' }, { p: 'بازار محصولات پلیمری' }],
        enForms: [{ p: 'polymer market', detect: true }, { p: 'polymer markets' }, { p: 'polymer prices', detect: true }],
      },
      {
        key: 'plastic-raw',
        fa: 'مواد اولیه پلاستیک',
        faForms: [{ p: 'مواد اولیه پلاستیک', detect: true }, { p: 'مواد اولیه صنعت پلاستیک' }],
        enForms: [{ p: 'plastic raw materials', detect: true }, { p: 'plastics raw materials' }, { p: 'raw materials for plastics' }],
      },
      {
        key: 'pc-capacity',
        fa: 'ظرفیت تولید پتروشیمی',
        faForms: [{ p: 'ظرفیت تولید پتروشیمی', detect: true }, { p: 'ظرفیت صنایع پتروشیمی', detect: true }, { p: 'افزایش ظرفیت پتروشیمی' }],
        enForms: [{ p: 'petrochemical production capacity' }, { p: 'petrochemical capacity', detect: true }, { p: 'petrochemical capacity expansion' }],
      },
      {
        key: 'pc-exports',
        fa: 'صادرات پتروشیمی',
        faForms: [{ p: 'صادرات پتروشیمی', detect: true }, { p: 'صادرات محصولات پتروشیمی' }],
        enForms: [{ p: 'petrochemical exports', detect: true }, { p: 'exports of petrochemicals' }],
      },
      {
        key: 'pc-imports',
        fa: 'واردات پتروشیمی',
        faForms: [{ p: 'واردات پتروشیمی', detect: true }, { p: 'واردات محصولات پتروشیمی' }],
        enForms: [{ p: 'petrochemical imports', detect: true }, { p: 'imports of petrochemicals' }],
      },
      {
        key: 'pc-global-prices',
        fa: 'قیمت جهانی پتروشیمی',
        // عبارت عمومی شاهد ضعیف است؛ خبر قیمت داخلی (بورس کالا) با نگهبان رد می‌شود
        negativeGuardTerms: ['داخلی', 'domestic', 'بورس کالا', 'بورس انرژی', 'mercantile', 'bourse'],
        faForms: [
          { p: 'قیمت جهانی محصولات پتروشیمی' },
          { p: 'قیمت‌های جهانی پتروشیمی' },
          { p: 'قیمت محصولات پتروشیمی', detect: true, weak: true },
        ],
        enForms: [
          { p: 'global petrochemical prices', detect: true },
          { p: 'petrochemical prices', detect: true, weak: true },
          { p: 'petrochemical pricing' },
        ],
      },
      {
        key: 'pc-margins',
        fa: 'حاشیه سود پتروشیمی',
        faForms: [{ p: 'حاشیه سود پتروشیمی', detect: true }, { p: 'حاشیه سود شرکت‌های پتروشیمی' }, { p: 'حاشیه سود تولیدکنندگان پتروشیمی' }],
        enForms: [{ p: 'petrochemical margins', detect: true }, { p: 'petrochemical profit margins' }, { p: 'petrochemical producers’ margins' }],
      },
      {
        key: 'feedstock-price',
        fa: 'نرخ خوراک',
        // قرینه نفت/گاز/پالایش/پتروشیمی لازم است تا خبر خوراک دام وارد نشود
        contextTerms: FEED_CONTEXT,
        faForms: [{ p: 'نرخ خوراک', detect: true }, { p: 'قیمت خوراک پتروشیمی', detect: true }, { p: 'نرخ خوراک گاز' }, { p: 'قیمت خوراک واحدهای پتروشیمی' }],
        enForms: [{ p: 'feedstock price', detect: true }, { p: 'feedstock prices', detect: true }, { p: 'feedstock pricing' }, { p: 'feedstock costs' }],
      },
    ],
  },

  // ─── پایش D ـ تأسیسات و نهادهای صنعت — هر ۲۴۰ دقیقه — ۹ موضوع ──
  {
    key: 'D-facilities-institutions',
    letter: 'D',
    title: 'D ـ تأسیسات و نهادهای صنعت',
    name: 'D ـ تأسیسات و نهادهای صنعت — پایش موضوعی',
    intervalMin: 240,
    topics: [
      {
        key: 'refinery',
        fa: 'پالایشگاه نفت',
        faForms: [{ p: 'پالایشگاه نفت', detect: true }, { p: 'پالایشگاه نفت خام' }],
        enForms: [{ p: 'oil refinery', detect: true }, { p: 'oil refineries' }, { p: 'crude oil refinery' }, { p: 'petroleum refinery', detect: true }],
      },
      {
        key: 'steam-cracker',
        fa: 'کراکر بخار',
        faForms: [{ p: 'کراکر بخار', detect: true }, { p: 'واحد کراکینگ بخار' }, { p: 'واحد شکست با بخار' }],
        enForms: [{ p: 'steam cracker', detect: true }, { p: 'steam crackers' }, { p: 'steam cracking unit' }],
      },
      {
        key: 'olefin-unit',
        fa: 'واحد الفین',
        faForms: [{ p: 'واحد الفین', detect: true }, { p: 'واحد اولفین' }, { p: 'مجتمع الفین', detect: true }],
        enForms: [{ p: 'olefin plant', detect: true }, { p: 'olefins plant' }, { p: 'olefins unit', detect: true }, { p: 'olefin production unit' }],
      },
      {
        key: 'ime',
        fa: 'بورس کالای ایران',
        faForms: [
          { p: 'بورس کالای ایران', detect: true },
          { p: 'بورس کالا', detect: true, ctxTerms: IRAN_MARKET_CTX },
        ],
        enForms: [{ p: 'Iran Mercantile Exchange', detect: true }],
      },
      {
        key: 'irenex',
        fa: 'بورس انرژی ایران',
        faForms: [
          { p: 'بورس انرژی ایران', detect: true },
          { p: 'بورس انرژی', detect: true, ctxTerms: IRAN_MARKET_CTX },
        ],
        enForms: [{ p: 'Iran Energy Exchange', detect: true }, { p: 'IRENEX', detect: true, acronym: true }],
      },
      {
        key: 'npc',
        fa: 'شرکت ملی صنایع پتروشیمی',
        // نام انگلیسی عمومی و اختصار NPC فقط با قرینه ایران/هویت روشن شرکت
        faForms: [{ p: 'شرکت ملی صنایع پتروشیمی', detect: true }, { p: 'شرکت ملی صنایع پتروشیمی ایران' }],
        enForms: [
          { p: 'National Petrochemical Company of Iran', detect: true },
          { p: 'Iran’s National Petrochemical Company' },
          { p: 'National Petrochemical Company', ctxTerms: IRAN_MARKET_CTX },
          { p: 'NPC', detect: true, acronym: true, ctxTerms: IRAN_MARKET_CTX },
        ],
      },
      {
        key: 'oil-ministry',
        fa: 'وزارت نفت',
        faForms: [{ p: 'وزارت نفت', detect: true }, { p: 'وزیر نفت' }],
        enForms: [{ p: 'Ministry of Petroleum', detect: true }, { p: 'Oil Ministry', detect: true }, { p: 'Ministry of Oil' }],
      },
      {
        key: 'oil-industry',
        fa: 'صنعت نفت',
        faForms: [{ p: 'صنعت نفت', detect: true }, { p: 'صنایع نفت' }],
        enForms: [{ p: 'oil industry', detect: true }, { p: 'petroleum industry', detect: true }],
      },
      {
        key: 'gas-network',
        fa: 'گازرسانی',
        faForms: [{ p: 'گازرسانی', detect: true }, { p: 'شبکه گاز', detect: true }],
        enForms: [{ p: 'gas distribution', detect: true }, { p: 'gas grid' }],
      },
    ],
  },
];

// ─── دسترسی‌های کمکی ─────────────────────────────────────────

const FAMILY_BY_KEY = new Map(TOPIC_FAMILIES.map((f) => [f.key, f]));

export function getTopicFamily(key: string | null | undefined): TopicFamily | null {
  if (!key) return null;
  return FAMILY_BY_KEY.get(key) ?? null;
}

export function allTopicPhrases(family: TopicFamily): { fa: string[]; en: string[] } {
  const fa: string[] = [];
  const en: string[] = [];
  for (const t of family.topics) {
    for (const f of t.faForms) fa.push(f.p);
    for (const f of t.enForms) en.push(f.p);
  }
  return { fa: [...new Set(fa)], en: [...new Set(en)] };
}

export function topicDetectPhrases(family: TopicFamily): { fa: string[]; en: string[] } {
  const fa: string[] = [];
  const en: string[] = [];
  for (const t of family.topics) {
    for (const f of t.faForms) if (f.detect) fa.push(f.p);
    for (const f of t.enForms) if (f.detect) en.push(f.p);
  }
  return { fa: [...new Set(fa)], en: [...new Set(en)] };
}

export function topicFamilyStats(): { families: number; topics: number; faForms: number; enForms: number; detectFa: number; detectEn: number } {
  let topics = 0;
  let faForms = 0;
  let enForms = 0;
  let detectFa = 0;
  let detectEn = 0;
  for (const f of TOPIC_FAMILIES) {
    for (const t of f.topics) {
      topics++;
      faForms += t.faForms.length;
      enForms += t.enForms.length;
      detectFa += t.faForms.filter((x) => x.detect).length;
      detectEn += t.enForms.filter((x) => x.detect).length;
    }
  }
  return { families: TOPIC_FAMILIES.length, topics, faForms, enForms, detectFa, detectEn };
}
