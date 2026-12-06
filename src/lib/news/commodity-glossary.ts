// ─────────────────────────────────────────────────────────────
// واژه‌نامه دوزبانه بازار کالا — مرجع: kaladade.ir/public/datalist/spot
// ساختار: ۱۶ خانواده → هر خانواده چند «موضوع قابل برچسب‌گذاری»
// (محصول/گرید) با صورت‌های فارسی و انگلیسی در خبر.
//
// نقش عبارت‌ها:
// - detect: در کوئری کشف خانواده می‌آید (عبارت‌های عمومی پوشش‌دهنده طیف)
// - بدون detect: فقط برای برچسب‌گذاری دقیق پس از کشف (عبارت تشخیص دقیق)
// - fa: عبارت لاتینِ مجاز در کوئری رسانه‌های فارسی (اختصار پرکاربرد)
// - acronym: تطبیق حساس به حروف بزرگ + شاهد زمینه شیمیایی (PET/TEA/DEA/...)
// - weak: تطبیق ضعیف — برچسب با نشان «نیازمند بررسی موضوع» ثبت می‌شود
// - composite: نام مرکب — اجزای نام (مثل butadiene داخل ABS) برچسب نمی‌گیرند
// - ctx: تطبیق تنها در صورت وجود شاهد زمینه (مثل heavy fraction در زمینه پالایشی)
//
// قواعد خانواده‌ای: کالاهای یک بخش برچسب‌های جدا دارند؛ عضویت در خانواده
// به‌تنهایی برچسب یک کالای دیگر را نمی‌سازد (خبر «توقف صادرات آمونیاک»
// فقط آمونیاک است، نه اوره).
// ─────────────────────────────────────────────────────────────

export interface GlossaryPhrase {
  p: string; // صورت عبارت — می‌تواند چند کلمه باشد
  detect?: boolean; // در کوئری کشف خانواده
  fa?: boolean; // مجاز در کوئری رسانه فارسی (اختصار لاتین)
  acronym?: boolean; // حساس به حروف بزرگ + شاهد زمینه شیمیایی
  weak?: boolean; // تطبیق ضعیف — نیازمند بررسی موضوع
  composite?: boolean; // نام مرکب — اجزای داخل نام برچسب نمی‌گیرند
  ctx?: boolean; // نیازمند شاهد زمینه (subject.contextTerms)
}

export interface GlossaryPattern {
  re: string; // regex (بدون پرچم — با 'u' کامپایل می‌شود)
  langs: ('fa' | 'en')[];
  note?: string;
}

export interface GlossarySubject {
  key: string;
  fa: string; // نام نمایشی فارسی — برچسب سردبیر
  kind: 'product' | 'grade';
  parent?: string; // کلید موضوع والد
  familyGeneric?: boolean; // اصطلاح چتر خانواده — داخل تطبیق فرزند، برچسب جدا نمی‌گیرد
  contextTerms?: string[]; // شاهد زمینه الزامی برای همه تطبیق‌های این موضوع
  negativeGuardTerms?: string[]; // اگر همه شواهد ضعیف باشند و این واژه‌ها در متن باشند، برچسب رد می‌شود (نگهبان موضوعی)
  patterns?: GlossaryPattern[]; // تشخیص با الگو (کد گرید تجاری و...)
  faForms: GlossaryPhrase[];
  enForms: GlossaryPhrase[];
}

export interface GlossaryFamily {
  key: string; // کلید پایدار — مثلاً "02-urea-ammonia"
  no: number;
  title: string; // «۰۲ ـ کود و آمونیاک»
  shortLabel: string; // برچسب سطح خانواده
  group: 1 | 2 | 3; // 1: هر ۶۰ دقیقه | 2: هر ۱۲۰ دقیقه | 3: هر ۲۴۰ دقیقه
  notes?: string[];
  familyForms?: { fa: GlossaryPhrase[]; en: GlossaryPhrase[] }; // کشف خانواده بدون محصول مشخص
  // شاهد زمینه مخصوص مخفف‌های این خانواده (مثل HRC در رسانه فولاد) —
  // به شاهد زمینه شیمیایی مشترک اضافه می‌شود؛ خانواده‌های بدون این فیلد رفتار قبلی دارند
  acronymContextTerms?: string[];
  subjects: GlossarySubject[];
}

// ─── شاهد زمینه شیمیایی مشترک برای مخفف‌های چندمعنی ──────────
export const CHEMICAL_CONTEXT_TERMS: string[] = [
  // انگلیسی
  'resin', 'polymer', 'plant', 'grade', 'price', 'prices', 'tender', 'cargo', 'export', 'exports',
  'import', 'imports', 'supply', 'demand', 'production', 'producer', 'capacity', 'margin', 'spot',
  'futures', 'market', 'shutdown', 'outage', 'turnaround', 'feedstock', 'cracker', 'fertilizer',
  'fertiliser', 'solvent', 'chemical', 'chemicals', 'shipment', 'refinery', 'petrochemical',
  // فارسی
  'رزین', 'پلیمر', 'گرید', 'واحد', 'تولید', 'تولیدکننده', 'صادرات', 'واردات', 'قیمت', 'بازار',
  'محموله', 'تندر', 'مناقصه', 'عرضه', 'تقاضا', 'ظرفیت', 'حاشیه سود', 'توقف', 'تعطیلی', 'خوراک',
  'کراکر', 'پتروشیمی', 'کارخانه', 'بورس کالا', 'بورس', 'کود', 'شیمیایی', 'فروش', 'خرید',
];

// نگهبان منفی خودرو برای «diesel» تنها — بازار گازوئیل ≠ بازار خودرو
export const AUTOMOTIVE_GUARD_TERMS: string[] = [
  'فروش خودرو', 'خودروهای', 'car sales', 'vehicle sales', 'auto sales', 'carmaker', 'automaker',
  'automotive sales', 'dealership', 'suv sales', 'pickup sales',
];

export const COMMODITY_FAMILIES: GlossaryFamily[] = [
  // ─── ۰۱ ـ متانول ───────────────────────────────────────────
  {
    key: '01-methanol',
    no: 1,
    title: '۰۱ ـ متانول',
    shortLabel: 'متانول',
    group: 1,
    subjects: [
      {
        key: 'methanol',
        fa: 'متانول',
        kind: 'product',
        faForms: [{ p: 'متانول', detect: true }],
        enForms: [{ p: 'methanol', detect: true }],
      },
    ],
  },

  // ─── ۰۲ ـ کود و آمونیاک ────────────────────────────────────
  {
    key: '02-urea-ammonia',
    no: 2,
    title: '۰۲ ـ کود و آمونیاک',
    shortLabel: 'کود و آمونیاک',
    group: 1,
    notes: [
      'اوره و آمونیاک در یک نوبت جست‌وجو می‌شوند اما برچسب‌های جدا دارند؛ خبر «توقف صادرات آمونیاک» فقط آمونیاک است.',
      'خبر عمومی کود/کود نیتروژنی با برچسب خانواده پذیرفته می‌شود؛ برچسب «اوره»، «آمونیاک» یا «دی‌آمونیوم فسفات» فقط با شاهد همان محصول.',
    ],
    // کشف خانواده در رسانه عمومی — برچسب خانواده «کود و آمونیاک»
    familyForms: {
      fa: [
        { p: 'کود شیمیایی', detect: true },
        { p: 'کودهای شیمیایی', detect: true },
        { p: 'کود نیتروژنی', detect: true },
        { p: 'کودهای نیتروژنی', detect: true },
        { p: 'کود ازته', detect: true },
        { p: 'کودهای ازته', detect: true },
      ],
      en: [
        { p: 'fertilizer', detect: true },
        { p: 'fertiliser', detect: true },
        { p: 'fertilizers', detect: true },
        { p: 'fertilisers', detect: true },
        { p: 'nitrogen fertilizer', detect: true },
        { p: 'nitrogen fertiliser', detect: true },
        { p: 'nitrogenous fertilizers', detect: true },
        { p: 'nitrogenous fertilisers', detect: true },
      ],
    },
    subjects: [
      {
        key: 'urea',
        fa: 'اوره',
        kind: 'product',
        faForms: [{ p: 'اوره', detect: true }, { p: 'کود اوره' }],
        enForms: [{ p: 'urea', detect: true }, { p: 'urea fertilizer' }, { p: 'urea fertiliser' }],
      },
      {
        key: 'urea-prilled',
        fa: 'اوره پریل',
        kind: 'grade',
        parent: 'urea',
        faForms: [{ p: 'اوره پریل' }, { p: 'اوره پریلد' }],
        enForms: [{ p: 'prilled urea' }, { p: 'urea prills' }],
      },
      {
        key: 'urea-granular',
        fa: 'اوره گرانوله',
        kind: 'grade',
        parent: 'urea',
        faForms: [{ p: 'اوره گرانوله', detect: true }, { p: 'اوره گرانول' }],
        enForms: [{ p: 'granular urea', detect: true }, { p: 'granulated urea' }],
      },
      {
        key: 'urea-granular-basket',
        fa: 'سبد اوره گرانوله',
        kind: 'grade',
        parent: 'urea-granular',
        faForms: [{ p: 'سبد اوره گرانوله' }],
        enForms: [{ p: 'granular urea basket' }],
      },
      {
        key: 'ammonia',
        fa: 'آمونیاک',
        kind: 'product',
        faForms: [{ p: 'آمونیاک', detect: true }],
        enForms: [{ p: 'ammonia', detect: true }],
      },
      {
        key: 'dap',
        fa: 'دی‌آمونیوم فسفات',
        kind: 'product',
        faForms: [{ p: 'دی آمونیوم فسفات', detect: true }, { p: 'دی‌آمونیوم فسفات' }, { p: 'کود DAP', detect: true }],
        enForms: [
          { p: 'diammonium phosphate', detect: true },
          { p: 'diammonium phosphate fertilizer' },
          { p: 'DAP fertilizer', detect: true },
          { p: 'DAP fertiliser' },
          { p: 'DAP', detect: true, acronym: true, fa: true },
        ],
      },
    ],
  },

  // ─── ۰۳ ـ گاز مایع و میعانات ───────────────────────────────
  {
    key: '03-lpg-condensate',
    no: 3,
    title: '۰۳ ـ گاز مایع و میعانات',
    shortLabel: 'گاز مایع و میعانات',
    group: 1,
    notes: ['«گاز طبیعی مایع» و LNG با LPG یکی گرفته نمی‌شوند — هیچ فرم LNG در این خانواده نیست.'],
    subjects: [
      {
        key: 'lpg',
        fa: 'گاز مایع نفتی',
        kind: 'product',
        faForms: [
          { p: 'گاز مایع نفتی', detect: true },
          { p: 'گاز مایع', detect: true },
          { p: 'ال‌پی‌جی' },
          { p: 'ال پی جی' },
        ],
        enForms: [
          { p: 'liquefied petroleum gas', detect: true },
          { p: 'liquefied petroleum gases' },
          { p: 'LPG', detect: true, acronym: true, fa: true },
        ],
      },
      {
        key: 'lpg-cold',
        fa: 'گاز مایع سرد',
        kind: 'grade',
        parent: 'lpg',
        faForms: [{ p: 'گاز مایع سرد' }, { p: 'ال‌پی‌جی سرد' }],
        enForms: [{ p: 'refrigerated LPG' }, { p: 'refrigerated liquefied petroleum gas' }],
      },
      {
        key: 'lpg-warm',
        fa: 'گاز مایع گرم',
        kind: 'grade',
        parent: 'lpg',
        faForms: [{ p: 'گاز مایع گرم' }, { p: 'ال‌پی‌جی تحت فشار' }],
        enForms: [{ p: 'pressurized LPG' }, { p: 'pressurised LPG' }],
      },
      {
        key: 'propane',
        fa: 'پروپان',
        kind: 'product',
        faForms: [{ p: 'پروپان', detect: true }],
        enForms: [{ p: 'propane', detect: true }],
      },
      {
        key: 'butane',
        fa: 'بوتان',
        kind: 'product',
        faForms: [{ p: 'بوتان', detect: true }],
        enForms: [{ p: 'butane', detect: true }],
      },
      {
        key: 'condensate',
        fa: 'میعانات گازی',
        kind: 'product',
        faForms: [{ p: 'میعانات گازی', detect: true }, { p: 'کاندنسیت گازی' }],
        enForms: [
          { p: 'gas condensate', detect: true },
          { p: 'natural gas condensate' },
          { p: 'South Pars condensate' },
          { p: 'Qatar condensate' },
        ],
      },
    ],
  },

  // ─── ۰۴ ـ نفتا و الفین‌ها ──────────────────────────────────
  {
    key: '04-naphtha-olefins',
    no: 4,
    title: '۰۴ ـ نفتا و الفین‌ها',
    shortLabel: 'نفتا و الفین‌ها',
    group: 1,
    notes: [
      'LR2 مشخصه حمل محموله است؛ برچسب «نفتا LR2» فقط با شاهد نفتکش/محموله/حمل ثبت می‌شود.',
      'کامای داخل 1,3-butadiene جزء نام ماده است و در نرمال‌سازی حفظ می‌شود.',
      'خبر عمومی الفین/اولفین (مثل حاشیه سود الفین‌ها) با برچسب خانواده پذیرفته می‌شود حتی اگر نام اتیلن/پروپیلن نیامده باشد.',
    ],
    // کشف خانواده الفین بدون محصول مشخص — برچسب خانواده «نفتا و الفین‌ها»
    familyForms: {
      fa: [
        { p: 'الفین', detect: true },
        { p: 'الفین‌ها', detect: true },
        { p: 'اولفین', detect: true },
        { p: 'اولفین‌ها', detect: true },
      ],
      en: [{ p: 'olefin', detect: true }, { p: 'olefins', detect: true }],
    },
    subjects: [
      {
        key: 'naphtha',
        fa: 'نفتا',
        kind: 'product',
        faForms: [{ p: 'نفتا', detect: true }, { p: 'نفتای سبک' }, { p: 'نفتای سنگین' }],
        enForms: [{ p: 'naphtha', detect: true }, { p: 'light naphtha' }, { p: 'heavy naphtha' }],
      },
      {
        key: 'naphtha-lr2',
        fa: 'نفتا LR2',
        kind: 'grade',
        parent: 'naphtha',
        contextTerms: ['نفتکش', 'محموله', 'صادرات', 'بارگیری', 'حمل', 'tanker', 'cargo', 'shipment', 'vessel', 'freight', 'export', 'charter', 'loading'],
        faForms: [{ p: 'نفتا LR2', detect: true }, { p: 'محموله نفتا با نفتکش LR2' }],
        enForms: [{ p: 'LR2 naphtha', detect: true }, { p: 'naphtha LR2' }],
      },
      {
        key: 'ethylene',
        fa: 'اتیلن',
        kind: 'product',
        faForms: [{ p: 'اتیلن', detect: true }],
        enForms: [{ p: 'ethylene', detect: true }, { p: 'ethene' }],
      },
      {
        key: 'propylene',
        fa: 'پروپیلن',
        kind: 'product',
        faForms: [{ p: 'پروپیلن', detect: true }],
        enForms: [{ p: 'propylene', detect: true }, { p: 'propene' }],
      },
      {
        key: 'butadiene',
        fa: 'بوتادین',
        kind: 'product',
        faForms: [{ p: 'بوتادین', detect: true }, { p: 'بوتادی‌ان' }, { p: '۱،۳-بوتادین', detect: true }],
        enForms: [{ p: 'butadiene', detect: true }, { p: '1,3-butadiene', detect: true }],
      },
    ],
  },

  // ─── ۰۵ ـ پلی‌اتیلن ────────────────────────────────────────
  {
    key: '05-polyethylene',
    no: 5,
    title: '۰۵ ـ پلی‌اتیلن',
    shortLabel: 'پلی‌اتیلن',
    group: 2,
    notes: [
      'HDPE/LDPE/LLDPE برای کشف طیف گریدها کافی است؛ برای هر گرید اجرای مستقل ساخته نمی‌شود.',
      '«پلی‌اتیلن» اصطلاح چتر است — داخل تطبیق یک گرید مشخص، برچسب جدا نمی‌گیرد.',
    ],
    subjects: [
      {
        key: 'pe',
        fa: 'پلی‌اتیلن',
        kind: 'product',
        familyGeneric: true,
        faForms: [{ p: 'پلی اتیلن', detect: true }],
        enForms: [{ p: 'polyethylene', detect: true }, { p: 'polyethylene resin' }],
      },
      {
        key: 'pe-ldpe',
        fa: 'پلی‌اتیلن سبک',
        kind: 'product',
        parent: 'pe',
        faForms: [{ p: 'پلی اتیلن سبک', detect: true }, { p: 'پلی اتیلن کم‌چگال' }],
        enForms: [
          { p: 'low density polyethylene', detect: true },
          { p: 'LDPE', detect: true, acronym: true, fa: true },
        ],
      },
      {
        key: 'pe-lldpe',
        fa: 'پلی‌اتیلن سبک خطی',
        kind: 'product',
        parent: 'pe',
        faForms: [{ p: 'پلی اتیلن سبک خطی', detect: true }, { p: 'پلی اتیلن خطی کم‌چگال' }],
        enForms: [
          { p: 'linear low density polyethylene', detect: true },
          { p: 'LLDPE', detect: true, acronym: true, fa: true },
        ],
      },
      {
        key: 'pe-hdpe',
        fa: 'پلی‌اتیلن سنگین',
        kind: 'product',
        parent: 'pe',
        faForms: [{ p: 'پلی اتیلن سنگین', detect: true }, { p: 'پلی اتیلن پرچگال' }],
        enForms: [
          { p: 'high density polyethylene', detect: true },
          { p: 'HDPE', detect: true, acronym: true, fa: true },
        ],
      },
      {
        key: 'pe-ldpe-film',
        fa: 'سبک فیلم',
        kind: 'grade',
        parent: 'pe-ldpe',
        faForms: [{ p: 'پلی اتیلن سبک فیلم' }, { p: 'پلی اتیلن سبک گرید فیلم' }],
        enForms: [{ p: 'LDPE film' }, { p: 'film grade LDPE' }],
      },
      {
        key: 'pe-ldpe-injection',
        fa: 'سبک تزریقی',
        kind: 'grade',
        parent: 'pe-ldpe',
        faForms: [{ p: 'پلی اتیلن سبک تزریقی' }],
        enForms: [{ p: 'injection grade LDPE' }, { p: 'LDPE injection' }],
      },
      {
        key: 'pe-ldpe-extrusion',
        fa: 'سبک اکستروژن',
        kind: 'grade',
        parent: 'pe-ldpe',
        faForms: [{ p: 'پلی اتیلن سبک اکستروژن' }],
        enForms: [{ p: 'extrusion grade LDPE' }, { p: 'LDPE extrusion' }],
      },
      {
        key: 'pe-hdpe-film',
        fa: 'سنگین فیلم',
        kind: 'grade',
        parent: 'pe-hdpe',
        faForms: [{ p: 'پلی اتیلن سنگین فیلم' }],
        enForms: [{ p: 'HDPE film' }, { p: 'film grade HDPE' }],
      },
      {
        key: 'pe-hdpe-blow',
        fa: 'سنگین بادی',
        kind: 'grade',
        parent: 'pe-hdpe',
        faForms: [{ p: 'پلی اتیلن سنگین بادی' }, { p: 'پلی اتیلن بادی گرید سنگین' }],
        enForms: [{ p: 'HDPE blow moulding' }, { p: 'HDPE blow molding' }, { p: 'blow moulding HDPE' }, { p: 'blow molding HDPE' }],
      },
      {
        key: 'pe-hdpe-injection',
        fa: 'سنگین تزریقی',
        kind: 'grade',
        parent: 'pe-hdpe',
        faForms: [{ p: 'پلی اتیلن سنگین تزریقی' }],
        enForms: [{ p: 'injection grade HDPE' }, { p: 'HDPE injection' }],
      },
      {
        key: 'pe-hdpe-extrusion',
        fa: 'سنگین اکستروژن',
        kind: 'grade',
        parent: 'pe-hdpe',
        faForms: [{ p: 'پلی اتیلن سنگین اکستروژن' }],
        enForms: [{ p: 'extrusion grade HDPE' }, { p: 'HDPE extrusion' }],
      },
      {
        key: 'pe-hdpe-rotomoulding',
        fa: 'سنگین دورانی',
        kind: 'grade',
        parent: 'pe-hdpe',
        faForms: [{ p: 'پلی اتیلن سنگین دورانی' }, { p: 'پلی اتیلن سنگین قالب‌گیری دورانی' }],
        enForms: [
          { p: 'rotomoulding HDPE', detect: true },
          { p: 'rotomolding HDPE', detect: true },
          { p: 'rotational moulding HDPE', detect: true },
        ],
      },
    ],
  },

  // ─── ۰۶ ـ پلی‌پروپیلن، PET و پلی‌کربنات ───────────────────
  {
    key: '06-pp-pet-pc',
    no: 6,
    title: '۰۶ ـ پلی‌پروپیلن، PET و پلی‌کربنات',
    shortLabel: 'پلی‌پروپیلن و PET',
    group: 2,
    notes: [
      '«PET bottle recycling» ممکن است خبر زنجیره PET باشد؛ برای گرید رزین بطری شاهد خودِ رزین لازم است (فرم «PET bottle» تنها عمداً ثبت نشده).',
      '«پلی‌پروپیلن شیمیایی» به همه کوپلیمرها تعمیم نمی‌شود؛ فقط با کد گرید تجاری تأییدشده.',
    ],
    subjects: [
      {
        key: 'pp',
        fa: 'پلی‌پروپیلن',
        kind: 'product',
        familyGeneric: true,
        faForms: [{ p: 'پلی پروپیلن', detect: true }],
        enForms: [
          { p: 'polypropylene', detect: true },
          { p: 'polypropylene resin' },
          { p: 'PP resin' },
          { p: 'PP', detect: true, acronym: true, fa: true },
        ],
      },
      {
        key: 'pp-medical',
        fa: 'پلی‌پروپیلن پزشکی',
        kind: 'grade',
        parent: 'pp',
        faForms: [{ p: 'پلی پروپیلن پزشکی' }, { p: 'پلی پروپیلن گرید پزشکی' }],
        enForms: [{ p: 'medical grade polypropylene' }, { p: 'medical grade PP' }],
      },
      {
        key: 'pp-injection',
        fa: 'پلی‌پروپیلن تزریقی',
        kind: 'grade',
        parent: 'pp',
        faForms: [{ p: 'پلی پروپیلن تزریقی' }],
        enForms: [{ p: 'injection grade polypropylene' }, { p: 'PP injection' }],
      },
      {
        key: 'pp-film',
        fa: 'پلی‌پروپیلن فیلم',
        kind: 'grade',
        parent: 'pp',
        faForms: [{ p: 'پلی پروپیلن فیلم' }, { p: 'پلی پروپیلن گرید فیلم' }],
        enForms: [{ p: 'film grade polypropylene' }, { p: 'PP film grade' }],
      },
      {
        key: 'pp-textile',
        fa: 'پلی‌پروپیلن نساجی',
        kind: 'grade',
        parent: 'pp',
        faForms: [{ p: 'پلی پروپیلن نساجی', detect: true }, { p: 'پلی پروپیلن الیاف' }, { p: 'پلی پروپیلن رافیا' }],
        enForms: [{ p: 'fibre grade polypropylene' }, { p: 'fiber grade polypropylene' }, { p: 'PP raffia', detect: true }],
      },
      {
        key: 'pp-chemical',
        fa: 'پلی‌پروپیلن شیمیایی (کد گرید)',
        kind: 'grade',
        parent: 'pp',
        faForms: [{ p: 'پلی پروپیلن شیمیایی' }],
        enForms: [],
        patterns: [
          {
            re: '\\b(?:PP|polypropylene)[\\s\\-:]{0,3}(?:grade[\\s]{0,2})?[A-Z]{1,4}\\d{2,4}[A-Z]{0,4}\\b',
            langs: ['en'],
            note: 'کد گرید تجاری تأییدشده همراه با polypropylene یا PP (مثل PP Z30S، HP550J)',
          },
          {
            re: 'پلی ?پروپیلن[^.،؛\\n]{0,30}(?:کد|گرید)[\\s\\-]{0,3}[A-Z]{1,4}\\d{2,4}[A-Z]{0,4}',
            langs: ['fa'],
            note: 'پلی‌پروپیلن همراه با کد گرید لاتین',
          },
        ],
      },
      {
        key: 'pet-polymer',
        fa: 'پلی‌اتیلن ترفتالات',
        kind: 'product',
        familyGeneric: true,
        faForms: [{ p: 'پلی اتیلن ترفتالات', detect: true }, { p: 'رزین پت', detect: true }],
        enForms: [
          { p: 'polyethylene terephthalate', detect: true },
          { p: 'PET resin', detect: true },
          { p: 'PET', detect: true, acronym: true, fa: true },
        ],
      },
      {
        key: 'pet-bottle',
        fa: 'پت بطری',
        kind: 'grade',
        parent: 'pet-polymer',
        faForms: [{ p: 'پت بطری' }, { p: 'پلی اتیلن ترفتالات بطری' }, { p: 'پت گرید بطری' }],
        enForms: [{ p: 'bottle grade PET' }, { p: 'PET bottle resin' }],
      },
      {
        key: 'pet-textile',
        fa: 'پت نساجی',
        kind: 'grade',
        parent: 'pet-polymer',
        faForms: [{ p: 'پت نساجی' }, { p: 'پلی اتیلن ترفتالات نساجی' }, { p: 'پت گرید الیاف' }],
        enForms: [{ p: 'textile grade PET' }, { p: 'fibre grade PET' }, { p: 'fiber grade PET' }],
      },
      {
        key: 'polycarbonate',
        fa: 'پلی‌کربنات',
        kind: 'product',
        faForms: [{ p: 'پلی کربنات', detect: true }],
        enForms: [{ p: 'polycarbonate', detect: true }, { p: 'polycarbonate resin' }],
      },
    ],
  },

  // ─── ۰۷ ـ آروماتیک‌ها و استایرن ────────────────────────────
  {
    key: '07-aromatics-styrene',
    no: 7,
    title: '۰۷ ـ آروماتیک‌ها و استایرن',
    shortLabel: 'آروماتیک‌ها',
    group: 2,
    notes: [
      '«زایلین/زایلن» عمومی برچسب «زایلین» می‌گیرد؛ «زایلین مخلوط»، «پارازایلین» و «ارتوزایلین» به شاهد اختصاصی نیاز دارند.',
      'برچسب «آروماتیک‌ها» در رسانه عمومی فقط با زمینه پتروشیمی/بازار مواد شیمیایی ثبت می‌شود.',
    ],
    subjects: [
      {
        key: 'benzene',
        fa: 'بنزن',
        kind: 'product',
        faForms: [{ p: 'بنزن', detect: true }],
        enForms: [{ p: 'benzene', detect: true }],
      },
      {
        key: 'ethylbenzene',
        fa: 'اتیل‌بنزن',
        kind: 'product',
        faForms: [{ p: 'اتیل بنزن', detect: true, composite: true }],
        enForms: [{ p: 'ethylbenzene', detect: true }, { p: 'ethyl benzene', detect: true }],
      },
      {
        key: 'toluene',
        fa: 'تولوئن',
        kind: 'product',
        faForms: [{ p: 'تولوئن', detect: true }],
        enForms: [{ p: 'toluene', detect: true }],
      },
      {
        key: 'mixed-xylenes',
        fa: 'زایلین مخلوط',
        kind: 'product',
        parent: 'xylene-generic',
        faForms: [{ p: 'زایلین مخلوط', detect: true }, { p: 'زایلن مخلوط' }, { p: 'مخلوط زایلن‌ها' }],
        enForms: [{ p: 'mixed xylenes', detect: true }, { p: 'mixed xylene' }],
      },
      {
        key: 'paraxylene',
        fa: 'پارازایلین',
        kind: 'product',
        parent: 'xylene-generic',
        faForms: [{ p: 'پارازایلین', detect: true }, { p: 'پارازایلن' }, { p: 'پارا زایلن' }],
        enForms: [{ p: 'paraxylene', detect: true }, { p: 'para-xylene' }, { p: 'p-xylene', detect: true }],
      },
      {
        key: 'orthoxylene',
        fa: 'ارتوزایلین',
        kind: 'product',
        parent: 'xylene-generic',
        faForms: [{ p: 'ارتوزایلین', detect: true }, { p: 'ارتوزایلن' }, { p: 'اورتوزایلن' }],
        enForms: [{ p: 'orthoxylene', detect: true }, { p: 'ortho-xylene' }, { p: 'o-xylene', detect: true }],
      },
      {
        key: 'xylene-generic',
        fa: 'زایلین',
        kind: 'product',
        familyGeneric: true, // داخل «زایلین مخلوط/پارازایلین/ارتوزایلین» برچسب جدا نمی‌گیرد
        faForms: [{ p: 'زایلین', detect: true }, { p: 'زایلن', detect: true }],
        enForms: [{ p: 'xylene', detect: true }, { p: 'xylenes', detect: true }],
      },
      {
        key: 'heavy-aromatics',
        fa: 'آروماتیک سنگین',
        kind: 'product',
        parent: 'aromatics-generic',
        faForms: [{ p: 'آروماتیک سنگین', detect: true }, { p: 'آروماتیک‌های سنگین' }],
        enForms: [{ p: 'heavy aromatics', detect: true }, { p: 'heavy aromatic hydrocarbons' }],
      },
      {
        key: 'aromatics-generic',
        fa: 'آروماتیک‌ها',
        kind: 'product',
        familyGeneric: true, // داخل «آروماتیک‌های سنگین» برچسب جدا نمی‌گیرد
        // در رسانه عمومی زمینه پتروشیمی/بازار مواد شیمیایی لازم است (خبر محیط‌زیستی صرف برچسب نمی‌گیرد)
        contextTerms: [
          'petrochemical', 'chemical', 'chemicals', 'market', 'price', 'prices', 'margin', 'margins', 'supply', 'demand',
          'production', 'producer', 'capacity', 'export', 'exports', 'import', 'imports', 'refinery', 'cracker',
          'benzene', 'toluene', 'xylene', 'styrene', 'spot', 'tender', 'پتروشیمی', 'شیمیایی', 'بازار', 'قیمت',
          'عرضه', 'تقاضا', 'تولید', 'صادرات', 'واردات', 'حاشیه سود', 'پالایشگاه', 'کراکر', 'مجتمع', 'تندر', 'مناقصه',
        ],
        faForms: [
          { p: 'آروماتیک‌ها', detect: true },
          { p: 'مواد آروماتیکی', detect: true },
          { p: 'هیدروکربن‌های آروماتیک', detect: true },
        ],
        enForms: [{ p: 'aromatics', detect: true }, { p: 'aromatic hydrocarbons', detect: true }],
      },
      {
        key: 'styrene-monomer',
        fa: 'استایرن مونومر',
        kind: 'product',
        faForms: [{ p: 'استایرن مونومر', detect: true }, { p: 'مونومر استایرن' }, { p: 'استایرن منومر' }],
        enForms: [{ p: 'styrene monomer', detect: true }],
      },
    ],
  },

  // ─── ۰۸ ـ بنزین و اجزای اختلاط ────────────────────────────
  {
    key: '08-gasoline-blending',
    no: 8,
    title: '۰۸ ـ بنزین و اجزای اختلاط',
    shortLabel: 'بنزین',
    group: 2,
    subjects: [
      {
        key: 'gasoline',
        fa: 'بنزین',
        kind: 'product',
        faForms: [{ p: 'بنزین', detect: true }],
        enForms: [{ p: 'gasoline', detect: true }, { p: 'petrol', detect: true }, { p: 'motor gasoline' }],
      },
      {
        key: 'gasoline-ron91',
        fa: 'بنزین اکتان ۹۱',
        kind: 'grade',
        parent: 'gasoline',
        faForms: [{ p: 'بنزین اکتان ۹۱' }, { p: 'بنزین با عدد اکتان ۹۱' }],
        enForms: [{ p: '91 RON gasoline' }, { p: 'RON 91 gasoline' }],
      },
      {
        key: 'gasoline-ron92',
        fa: 'بنزین اکتان ۹۲',
        kind: 'grade',
        parent: 'gasoline',
        faForms: [{ p: 'بنزین اکتان ۹۲' }, { p: 'بنزین با عدد اکتان ۹۲' }],
        enForms: [{ p: '92 RON gasoline' }, { p: 'RON 92 gasoline' }],
      },
      {
        key: 'gasoline-ron95',
        fa: 'بنزین اکتان ۹۵',
        kind: 'grade',
        parent: 'gasoline',
        faForms: [{ p: 'بنزین اکتان ۹۵' }, { p: 'بنزین با عدد اکتان ۹۵' }],
        enForms: [{ p: '95 RON gasoline' }, { p: 'RON 95 gasoline' }],
      },
      {
        key: 'gasoline-ron97',
        fa: 'بنزین اکتان ۹۷',
        kind: 'grade',
        parent: 'gasoline',
        faForms: [{ p: 'بنزین اکتان ۹۷' }, { p: 'بنزین با عدد اکتان ۹۷' }],
        enForms: [{ p: '97 RON gasoline' }, { p: 'RON 97 gasoline' }],
      },
      {
        key: 'pygas',
        fa: 'بنزین پیرولیز',
        kind: 'product',
        faForms: [{ p: 'بنزین پیرولیز', detect: true }, { p: 'بنزین پیرولیزی' }],
        enForms: [{ p: 'pyrolysis gasoline', detect: true }, { p: 'pygas', detect: true, acronym: true, fa: true }],
      },
      {
        key: 'reformate',
        fa: 'ریفورمیت',
        kind: 'product',
        faForms: [{ p: 'ریفورمیت', detect: true }, { p: 'رفرمیت', detect: true }],
        enForms: [{ p: 'reformate', detect: true }, { p: 'gasoline reformate' }],
      },
      {
        key: 'raffinate',
        fa: 'رافینیت',
        kind: 'product',
        faForms: [{ p: 'رافینیت', detect: true }, { p: 'رافینات', detect: true }],
        enForms: [{ p: 'raffinate', detect: true }],
      },
      {
        key: 'mtbe',
        fa: 'ام‌تی‌بی‌ای',
        kind: 'product',
        faForms: [{ p: 'متیل ترت بوتیل اتر', detect: true }, { p: 'ام تی بی ای', detect: true }],
        enForms: [
          { p: 'methyl tert-butyl ether', detect: true },
          { p: 'methyl tertiary butyl ether' },
          { p: 'MTBE', detect: true, acronym: true, fa: true },
        ],
      },
    ],
  },

  // ─── ۰۹ ـ گازوئیل، نفت سفید، سوخت جت و نفت کوره ──────────
  {
    key: '09-gasoil-jet-fueloil',
    no: 9,
    title: '۰۹ ـ گازوئیل، نفت سفید، سوخت جت و نفت کوره',
    shortLabel: 'گازوئیل و نفت کوره',
    group: 2,
    notes: [
      '«فروش خودروهای دیزل» لزوماً خبر بازار گازوئیل نیست — «diesel» تنها با نگهبان موضوع خودرو بررسی می‌شود.',
      '«Fuel oil exports» نفت کوره است؛ «Crude oil exports» صرفاً به دلیل حضور oil پذیرفته نمی‌شود.',
      'ppm ها جدا از هم تطبیق می‌شوند: «50 ppm» هرگز «0.05%» (۵۰۰ ppm) را فعال نمی‌کند.',
    ],
    subjects: [
      {
        key: 'gasoil',
        fa: 'گازوئیل',
        kind: 'product',
        negativeGuardTerms: AUTOMOTIVE_GUARD_TERMS,
        faForms: [
          { p: 'گازوئیل', detect: true },
          { p: 'گازوییل', detect: true },
          { p: 'نفت گاز', detect: true },
          { p: 'نفت‌گاز' },
          { p: 'سوخت دیزل', detect: true },
        ],
        enForms: [
          { p: 'gasoil', detect: true },
          { p: 'gas oil', detect: true },
          { p: 'diesel fuel', detect: true },
          { p: 'diesel', detect: true, weak: true },
        ],
      },
      {
        key: 'gasoil-10ppm',
        fa: 'نفت‌گاز ۱۰ ppm',
        kind: 'grade',
        parent: 'gasoil',
        faForms: [{ p: 'گازوئیل ۱۰ پی‌پی‌ام' }, { p: 'نفت گاز ۱۰ ppm' }],
        enForms: [{ p: '10 ppm gasoil' }, { p: '10ppm diesel' }, { p: 'diesel 10 ppm' }],
      },
      {
        key: 'gasoil-50ppm',
        fa: 'نفت‌گاز ۰٫۰۰۵ درصد گوگرد',
        kind: 'grade',
        parent: 'gasoil',
        faForms: [{ p: 'نفت گاز ۰٫۰۰۵ درصد گوگرد' }, { p: 'گازوئیل ۵۰ پی‌پی‌ام', detect: true }],
        enForms: [
          { p: '0.005% sulphur gasoil', detect: true },
          { p: '0.005% sulfur gasoil', detect: true },
          { p: '50 ppm diesel', detect: true },
          { p: '50 ppm gasoil', detect: true },
        ],
      },
      {
        key: 'gasoil-500ppm',
        fa: 'نفت‌گاز ۰٫۰۵ درصد گوگرد',
        kind: 'grade',
        parent: 'gasoil',
        faForms: [{ p: 'نفت گاز ۰٫۰۵ درصد گوگرد' }, { p: 'گازوئیل ۵۰۰ پی‌پی‌ام', detect: true }],
        enForms: [
          { p: '0.05% sulphur gasoil', detect: true },
          { p: '0.05% sulfur gasoil', detect: true },
          { p: '500 ppm diesel', detect: true },
          { p: '500 ppm gasoil', detect: true },
        ],
      },
      {
        key: 'gasoil-2500ppm',
        fa: 'نفت‌گاز ۰٫۲۵ درصد گوگرد',
        kind: 'grade',
        parent: 'gasoil',
        faForms: [{ p: 'نفت گاز ۰٫۲۵ درصد گوگرد' }, { p: 'گازوئیل ۲۵۰۰ پی‌پی‌ام', detect: true }],
        enForms: [
          { p: '0.25% sulphur gasoil', detect: true },
          { p: '0.25% sulfur gasoil', detect: true },
          { p: '2500 ppm gasoil', detect: true },
        ],
      },
      {
        key: 'kerosene',
        fa: 'نفت سفید',
        kind: 'product',
        faForms: [{ p: 'نفت سفید', detect: true }],
        enForms: [{ p: 'kerosene', detect: true }],
      },
      {
        key: 'jet-fuel',
        fa: 'سوخت جت',
        kind: 'product',
        faForms: [{ p: 'سوخت جت', detect: true }, { p: 'سوخت هواپیمای جت' }],
        enForms: [{ p: 'jet fuel', detect: true }, { p: 'aviation turbine fuel', detect: true }],
      },
      {
        key: 'aviation-fuel',
        fa: 'سوخت هوانوردی',
        kind: 'product',
        // برای کشف خبر خانواده سوخت هوانوردی؛ انتساب به «سوخت جت» فقط با شاهد خودِ جت (jet fuel / aviation turbine fuel)
        faForms: [{ p: 'سوخت هوانوردی', detect: true }],
        enForms: [{ p: 'aviation fuel', detect: true }, { p: 'aviation fuels', detect: true }],
      },
      {
        key: 'fuel-oil',
        fa: 'نفت کوره',
        kind: 'product',
        faForms: [{ p: 'نفت کوره', detect: true }, { p: 'مازوت', detect: true }],
        enForms: [{ p: 'fuel oil', detect: true }, { p: 'residual fuel oil' }, { p: 'mazut', detect: true }],
      },
      {
        key: 'fuel-oil-180',
        fa: 'نفت کوره ۱۸۰',
        kind: 'grade',
        parent: 'fuel-oil',
        faForms: [{ p: 'نفت کوره ۱۸۰' }, { p: 'مازوت ۱۸۰' }],
        enForms: [{ p: '180 cSt fuel oil' }, { p: 'fuel oil 180 cSt', detect: true }, { p: 'IFO 180', detect: true, acronym: true, fa: true }],
      },
      {
        key: 'fuel-oil-380',
        fa: 'نفت کوره ۳۸۰',
        kind: 'grade',
        parent: 'fuel-oil',
        faForms: [{ p: 'نفت کوره ۳۸۰' }, { p: 'مازوت ۳۸۰' }],
        enForms: [{ p: '380 cSt fuel oil' }, { p: 'fuel oil 380 cSt', detect: true }, { p: 'IFO 380', detect: true, fa: true }],
      },
    ],
  },

  // ─── ۱۰ ـ فولاد و مواد معدنی ──────────────────────────────
  {
    key: '10-steel-mining',
    no: 10,
    title: '۱۰ ـ فولاد و مواد معدنی',
    shortLabel: 'فولاد و مواد معدنی',
    group: 2,
    notes: [
      '«سنگ آهن» و iron ore برای کشف فعال‌اند؛ گرید ۶۲٪ فقط با ذکر عیار ثبت می‌شود.',
      'نام «کک» عمومی است — نوع متالورژیکی/نفتی از متن مشخص می‌شود؛ تطبیق «کک» ضعیف است.',
      'مخفف‌های HRC/CRC در رسانه تخصصی فولاد برای کشف فعال‌اند؛ در رسانه عمومی نشانه فولادی (steel، coil، mill، rolled steel) لازم است.',
    ],
    // شاهد زمینه مخصوص مخفف‌های این خانواده — علاوه بر شاهد زمینه شیمیایی مشترک
    acronymContextTerms: [
      'steel', 'steels', 'steelmaking', 'steelmaker', 'steelmaking', 'coil', 'coils', 'mill', 'mills', 'rolled', 'rolling',
      'iron', 'ore', 'mining', 'metallurgical', 'فولاد', 'فولادسازی', 'کلاف', 'ورق', 'نورد', 'آهن', 'سنگ آهن', 'میلگرد',
      'تختال', 'اسلب', 'بیلت', 'قراضه', 'زغال', 'کک', 'معدن', 'فروشگاه فولاد',
    ],
    subjects: [
      {
        key: 'iron-ore',
        fa: 'سنگ آهن (عیار نامشخص)',
        kind: 'product',
        familyGeneric: true,
        faForms: [{ p: 'سنگ آهن', detect: true }],
        enForms: [{ p: 'iron ore', detect: true }],
      },
      {
        key: 'iron-ore-62',
        fa: 'سنگ آهن ۶۲ درصد',
        kind: 'grade',
        parent: 'iron-ore',
        faForms: [{ p: 'سنگ آهن ۶۲ درصد' }, { p: 'سنگ آهن عیار ۶۲' }],
        enForms: [{ p: '62% Fe iron ore' }, { p: 'iron ore fines 62% Fe' }, { p: '62 percent iron ore' }],
      },
      {
        key: 'coal',
        fa: 'زغال‌سنگ',
        kind: 'product',
        faForms: [{ p: 'زغال سنگ', detect: true }],
        enForms: [{ p: 'coal', detect: true }],
      },
      {
        key: 'coke-met',
        fa: 'کک متالورژی',
        kind: 'product',
        faForms: [{ p: 'کک متالورژی', detect: true }, { p: 'کک متالورژیکی', detect: true }, { p: 'کک فولادسازی', detect: true }],
        enForms: [{ p: 'metallurgical coke', detect: true }, { p: 'met coke', detect: true }, { p: 'metcoke', detect: true }],
      },
      {
        key: 'coke-generic',
        fa: 'کک (نوع نامشخص)',
        kind: 'product',
        faForms: [{ p: 'کک', detect: true, weak: true }],
        enForms: [{ p: 'coke', detect: true, weak: true }],
      },
      {
        key: 'steel-slab',
        fa: 'اسلب فولادی',
        kind: 'product',
        faForms: [{ p: 'اسلب فولادی', detect: true }, { p: 'تختال فولادی', detect: true }, { p: 'تختال', detect: true }],
        enForms: [{ p: 'steel slab', detect: true }, { p: 'steel slabs', detect: true }],
      },
      {
        key: 'steel-bloom',
        fa: 'بلوم فولادی',
        kind: 'product',
        faForms: [{ p: 'بلوم فولادی', detect: true }, { p: 'شمشه فولادی', detect: true }],
        enForms: [{ p: 'steel bloom', detect: true }, { p: 'steel blooms', detect: true }],
      },
      {
        key: 'steel-billet',
        fa: 'بیلت فولادی',
        kind: 'product',
        faForms: [{ p: 'بیلت فولادی', detect: true }, { p: 'شمش بیلت', detect: true }],
        enForms: [{ p: 'steel billet', detect: true }, { p: 'steel billets', detect: true }],
      },
      {
        key: 'steel-scrap',
        fa: 'قراضه فولادی',
        kind: 'product',
        faForms: [{ p: 'قراضه فولادی', detect: true }, { p: 'قراضه آهن', detect: true }, { p: 'آهن قراضه', detect: true }],
        enForms: [{ p: 'steel scrap', detect: true }, { p: 'ferrous scrap', detect: true }, { p: 'scrap steel', detect: true }],
      },
      {
        key: 'rebar',
        fa: 'میلگرد',
        kind: 'product',
        faForms: [{ p: 'میلگرد', detect: true }],
        enForms: [{ p: 'rebar', detect: true }, { p: 'reinforcing bar' }, { p: 'reinforcing steel bar' }],
      },
      {
        key: 'wire-rod',
        fa: 'مفتول فولادی',
        kind: 'product',
        faForms: [{ p: 'مفتول فولادی', detect: true }, { p: 'وایر راد', detect: true }],
        enForms: [{ p: 'steel wire rod', detect: true }, { p: 'wire rod', detect: true }],
      },
      {
        key: 'hrc',
        fa: 'ورق گرم',
        kind: 'product',
        faForms: [{ p: 'ورق گرم', detect: true }, { p: 'ورق نورد گرم' }, { p: 'کلاف گرم', detect: true }],
        enForms: [
          { p: 'hot rolled coil', detect: true },
          { p: 'hot rolled steel coil', detect: true },
          { p: 'HRC', detect: true, acronym: true, fa: true }, // نگاشت: HRC ← ورق گرم/کلاف گرم
        ],
      },
      {
        key: 'crc',
        fa: 'ورق سرد',
        kind: 'product',
        faForms: [{ p: 'ورق سرد', detect: true }, { p: 'ورق نورد سرد' }, { p: 'کلاف سرد', detect: true }],
        enForms: [
          { p: 'cold rolled coil', detect: true },
          { p: 'cold rolled steel coil', detect: true },
          { p: 'CRC', detect: true, acronym: true, fa: true }, // نگاشت: CRC ← ورق سرد/کلاف سرد
        ],
      },
    ],
  },

  // ─── ۱۱ ـ PVC و زنجیره کلر ────────────────────────────────
  {
    key: '11-pvc-chlorine',
    no: 11,
    title: '۱۱ ـ PVC و زنجیره کلر',
    shortLabel: 'PVC و زنجیره کلر',
    group: 3,
    notes: ['«سود» تنها هرگز سود کاستیک نیست — فقط «سود کاستیک»، «سود سوزآور»، «کاستیک سودا» و «هیدروکسید سدیم» برچسب می‌گیرند.'],
    subjects: [
      {
        key: 'pvc',
        fa: 'پی‌وی‌سی',
        kind: 'product',
        familyGeneric: true,
        faForms: [{ p: 'پی وی سی', detect: true }, { p: 'پلی وینیل کلراید', detect: true }],
        enForms: [
          { p: 'polyvinyl chloride', detect: true },
          { p: 'PVC resin', detect: true },
          { p: 'PVC', detect: true, acronym: true, fa: true },
        ],
      },
      {
        key: 'pvc-emulsion',
        fa: 'پی‌وی‌سی امولسیون',
        kind: 'grade',
        parent: 'pvc',
        faForms: [{ p: 'پی وی سی امولسیون', detect: true }, { p: 'پی وی سی امولسیونی', detect: true }],
        enForms: [{ p: 'emulsion PVC', detect: true }, { p: 'E-PVC', detect: true }],
      },
      {
        key: 'pvc-suspension',
        fa: 'پی‌وی‌سی سوسپانسیون',
        kind: 'grade',
        parent: 'pvc',
        faForms: [{ p: 'پی وی سی سوسپانسیون' }, { p: 'پی وی سی سوسپانسیونی' }],
        enForms: [{ p: 'suspension PVC', detect: true }, { p: 'S-PVC', detect: true }],
      },
      {
        key: 'vcm',
        fa: 'وینیل کلراید مونومر',
        kind: 'product',
        faForms: [{ p: 'وینیل کلراید مونومر', detect: true }, { p: 'مونومر وینیل کلراید', detect: true }, { p: 'وینیل کلراید منومر' }],
        enForms: [{ p: 'vinyl chloride monomer', detect: true }, { p: 'VCM', detect: true, acronym: true, fa: true }],
      },
      {
        key: 'edc',
        fa: 'اتیلن دی‌کلراید',
        kind: 'product',
        faForms: [{ p: 'اتیلن دی کلراید', detect: true, composite: true }, { p: 'دی کلرواتان ۱،۲', detect: true }],
        enForms: [
          { p: 'ethylene dichloride', detect: true, composite: true },
          { p: '1,2-dichloroethane', detect: true },
          { p: 'EDC', detect: true, acronym: true, fa: true },
        ],
      },
      {
        key: 'caustic-soda',
        fa: 'سود کاستیک',
        kind: 'product',
        faForms: [
          { p: 'سود کاستیک', detect: true },
          { p: 'کاستیک سودا', detect: true },
          { p: 'سود سوزآور', detect: true },
          { p: 'هیدروکسید سدیم', detect: true },
        ],
        enForms: [{ p: 'caustic soda', detect: true }, { p: 'sodium hydroxide', detect: true }],
      },
      {
        key: 'hydrochloric-acid',
        fa: 'اسید کلریدریک',
        kind: 'product',
        faForms: [{ p: 'اسید کلریدریک', detect: true }, { p: 'هیدروکلریک اسید' }],
        enForms: [{ p: 'hydrochloric acid', detect: true }],
      },
    ],
  },

  // ─── ۱۲ ـ پلی‌استایرن، لاستیک مصنوعی، ABS و دوده ─────────
  {
    key: '12-ps-rubber-abs',
    no: 12,
    title: '۱۲ ـ پلی‌استایرن، لاستیک مصنوعی، ABS و دوده',
    shortLabel: 'پلی‌استایرن (خانواده)',
    group: 3,
    notes: [
      '«پلی استایرن» و polystyrene برای کشف عمومی خانواده فعال‌اند.',
      'در نام کامل محصولات مرکبی مثل ABS یا SBR، صرف حضور نام اجزای شیمیایی به مونومرها برچسب نمی‌زند.',
      'خبر عمومی لاستیک مصنوعی برچسب «لاستیک مصنوعی» می‌گیرد؛ PBR فقط در زمینه لاستیک/بوتادین/الاستومر به «پلی‌بوتادین رابر» نگاشت می‌شود.',
    ],
    // شاهد زمینه مخصوص مخفف PBR — علاوه بر شاهد زمینه شیمیایی مشترک
    acronymContextTerms: ['rubber', 'butadiene', 'elastomer', 'tire', 'tyre', 'tires', 'tyres', 'لاستیک', 'کائوچو', 'رابر', 'تایر', 'پلیمر', 'بوتادین'],
    familyForms: {
      fa: [{ p: 'پلی استایرن', detect: true }],
      en: [{ p: 'polystyrene', detect: true }],
    },
    subjects: [
      {
        key: 'gpps',
        fa: 'پلی‌استایرن معمولی',
        kind: 'product',
        faForms: [{ p: 'پلی استایرن معمولی', detect: true }, { p: 'پلی استایرن عمومی', detect: true }],
        enForms: [{ p: 'general purpose polystyrene', detect: true, composite: true }, { p: 'GPPS', detect: true, acronym: true, fa: true }],
      },
      {
        key: 'hips',
        fa: 'پلی‌استایرن مقاوم',
        kind: 'product',
        faForms: [{ p: 'پلی استایرن مقاوم', detect: true }, { p: 'پلی استایرن مقاوم به ضربه', detect: true }],
        enForms: [{ p: 'high impact polystyrene', detect: true, composite: true }, { p: 'HIPS resin', detect: true }, { p: 'HIPS', detect: true, acronym: true, fa: true }],
      },
      {
        key: 'eps',
        fa: 'پلی‌استایرن انبساطی',
        kind: 'product',
        faForms: [{ p: 'پلی استایرن انبساطی', detect: true }, { p: 'پلی استایرن قابل انبساط' }],
        enForms: [
          { p: 'expandable polystyrene', detect: true, composite: true },
          { p: 'expandable PS', detect: true },
          { p: 'EPS resin', detect: true },
          { p: 'EPS', detect: true, acronym: true, fa: true },
        ],
      },
      {
        key: 'sbr',
        fa: 'استایرن بوتادین رابر',
        kind: 'product',
        faForms: [
          { p: 'استایرن بوتادین رابر', detect: true, composite: true },
          { p: 'لاستیک استایرن بوتادین', detect: true, composite: true },
          { p: 'کائوچوی استایرن بوتادین', detect: true, composite: true },
        ],
        enForms: [
          { p: 'styrene-butadiene rubber', detect: true, composite: true },
          { p: 'styrene butadiene rubber', detect: true, composite: true },
          { p: 'SBR rubber', detect: true },
          { p: 'SBR', detect: true, acronym: true, fa: true },
        ],
      },
      {
        key: 'sbr-grade',
        fa: 'استایرن بوتادین رابر تیره/روشن',
        kind: 'grade',
        parent: 'sbr',
        faForms: [],
        enForms: [],
        patterns: [
          { re: '\\bSBR[\\s\\-]?(?:grade[\\s]{0,2})?\\d{3,4}[A-Z]{0,3}\\b', langs: ['en'], note: 'SBR با کد گرید صریح (مثل SBR 1500، SBR1712)' },
          { re: 'استایرن بوتادین[^.،؛\\n]{0,50}(تیره|روشن)', langs: ['fa'], note: 'استایرن بوتادین رابر با صفت تیره یا روشن' },
        ],
      },
      {
        key: 'pbr',
        fa: 'پلی‌بوتادین رابر',
        kind: 'product',
        faForms: [{ p: 'پلی بوتادین رابر', detect: true, composite: true }, { p: 'لاستیک پلی بوتادین', detect: true, composite: true }],
        enForms: [
          { p: 'polybutadiene rubber', detect: true, composite: true },
          { p: 'butadiene rubber', detect: true, composite: true },
          { p: 'PBR', detect: true, acronym: true, fa: true }, // نگاشت: PBR در زمینه لاستیک ← پلی‌بوتادین رابر
        ],
      },
      {
        key: 'acrylonitrile',
        fa: 'اکریلونیتریل',
        kind: 'product',
        faForms: [{ p: 'اکریلونیتریل', detect: true }, { p: 'اکریلو نیتریل', detect: true }, { p: 'آکریلونیتریل', detect: true }],
        enForms: [{ p: 'acrylonitrile', detect: true }, { p: 'ACN', detect: true, acronym: true, fa: true }],
      },
      {
        key: 'synthetic-rubber',
        fa: 'لاستیک مصنوعی',
        kind: 'product',
        // خبر عمومی لاستیک مصنوعی — برچسب موضوعی، بدون نیاز به نام محصول مشخص
        faForms: [{ p: 'لاستیک مصنوعی', detect: true }, { p: 'کائوچوی مصنوعی', detect: true }, { p: 'کائوچو مصنوعی', detect: true }],
        enForms: [{ p: 'synthetic rubber', detect: true }, { p: 'synthetic rubbers', detect: true }],
      },
      {
        key: 'abs',
        fa: 'رزین ABS',
        kind: 'product',
        faForms: [{ p: 'رزین ای بی اس', detect: true }, { p: 'رزین ABS', detect: true }, { p: 'اکریلونیتریل بوتادین استایرن', detect: true, composite: true }],
        enForms: [
          { p: 'ABS resin', detect: true },
          { p: 'acrylonitrile butadiene styrene', detect: true, composite: true },
          { p: 'ABS', detect: true, acronym: true, fa: true },
        ],
      },
      {
        key: 'carbon-black',
        fa: 'دوده صنعتی',
        kind: 'product',
        faForms: [{ p: 'دوده صنعتی', detect: true }, { p: 'کربن بلک', detect: true }],
        enForms: [{ p: 'carbon black', detect: true }],
      },
    ],
  },

  // ─── ۱۳ ـ گلایکول‌ها، مواد اولیه پلی‌استر و استات‌ها ─────
  {
    key: '13-glycols-polyester',
    no: 13,
    title: '۱۳ ـ گلایکول‌ها، مواد اولیه پلی‌استر و استات‌ها',
    shortLabel: 'گلایکول‌ها و پلی‌استر',
    group: 3,
    subjects: [
      {
        key: 'pta',
        fa: 'اسید ترفتالیک خالص',
        kind: 'product',
        faForms: [{ p: 'اسید ترفتالیک خالص', detect: true }, { p: 'اسید ترفتالیک تصفیه‌شده' }],
        enForms: [{ p: 'purified terephthalic acid', detect: true }, { p: 'PTA', detect: true, acronym: true, fa: true }],
      },
      {
        key: 'meg',
        fa: 'مونو اتیلن گلایکول',
        kind: 'product',
        faForms: [
          { p: 'منو اتیلن گلایکول', detect: true, composite: true },
          { p: 'منواتیلن گلایکول', detect: true, composite: true },
          { p: 'مونو اتیلن گلیکول', detect: true, composite: true },
        ],
        enForms: [
          { p: 'monoethylene glycol', detect: true, composite: true },
          { p: 'mono ethylene glycol', detect: true, composite: true },
          { p: 'MEG', detect: true, acronym: true, fa: true },
        ],
      },
      {
        key: 'deg',
        fa: 'دی اتیلن گلایکول',
        kind: 'product',
        faForms: [{ p: 'دی اتیلن گلایکول', detect: true, composite: true }, { p: 'دی‌اتیلن گلیکول', detect: true, composite: true }],
        enForms: [{ p: 'diethylene glycol', detect: true, composite: true }, { p: 'DEG', detect: true, acronym: true, fa: true }],
      },
      {
        key: 'teg',
        fa: 'تری اتیلن گلایکول',
        kind: 'product',
        faForms: [{ p: 'تری اتیلن گلایکول', detect: true, composite: true }, { p: 'تری‌اتیلن گلیکول', detect: true, composite: true }],
        enForms: [{ p: 'triethylene glycol', detect: true, composite: true }, { p: 'TEG', detect: true, acronym: true, fa: true }],
      },
      {
        key: 'acetic-acid',
        fa: 'اسید استیک',
        kind: 'product',
        faForms: [{ p: 'اسید استیک', detect: true }, { p: 'استیک اسید', detect: true }],
        enForms: [{ p: 'acetic acid', detect: true }],
      },
      {
        key: 'vam',
        fa: 'وینیل استات مونومر',
        kind: 'product',
        faForms: [{ p: 'وینیل استات مونومر', detect: true }, { p: 'مونومر وینیل استات', detect: true }],
        enForms: [{ p: 'vinyl acetate monomer', detect: true }, { p: 'VAM', detect: true, acronym: true, fa: true }],
      },
      {
        key: 'phthalic-anhydride',
        fa: 'انیدرید فتالیک',
        kind: 'product',
        faForms: [{ p: 'انیدرید فتالیک', detect: true }, { p: 'فتالیک انیدرید' }],
        enForms: [{ p: 'phthalic anhydride', detect: true }],
      },
    ],
  },

  // ─── ۱۴ ـ اپوکسی، ایزوسیانات‌ها و مواد اولیه شوینده ──────
  {
    key: '14-epoxy-isocyanate',
    no: 14,
    title: '۱۴ ـ اپوکسی، ایزوسیانات‌ها و مواد اولیه شوینده',
    shortLabel: 'اپوکسی و ایزوسیانات',
    group: 3,
    notes: ['«ملامین» و melamine برای کشف خانواده فعال‌اند؛ LAB و LABSA دو محصول مستقل‌اند.'],
    familyForms: {
      fa: [{ p: 'ملامین', detect: true }],
      en: [{ p: 'melamine', detect: true }],
    },
    subjects: [
      {
        key: 'epoxy',
        fa: 'رزین اپوکسی',
        kind: 'product',
        faForms: [{ p: 'رزین اپوکسی', detect: true }, { p: 'اپوکسی رزین', detect: true }],
        enForms: [{ p: 'epoxy resin', detect: true }, { p: 'epoxy resins', detect: true }],
      },
      {
        key: 'epoxy-solid',
        fa: 'رزین اپوکسی جامد',
        kind: 'grade',
        parent: 'epoxy',
        faForms: [{ p: 'رزین اپوکسی جامد' }, { p: 'اپوکسی رزین جامد' }],
        enForms: [{ p: 'solid epoxy resin' }],
      },
      {
        key: 'epoxy-liquid',
        fa: 'رزین اپوکسی مایع',
        kind: 'grade',
        parent: 'epoxy',
        faForms: [{ p: 'رزین اپوکسی مایع' }, { p: 'اپوکسی رزین مایع' }],
        enForms: [{ p: 'liquid epoxy resin' }],
      },
      {
        key: 'aniline',
        fa: 'آنیلین',
        kind: 'product',
        faForms: [{ p: 'آنیلین', detect: true }],
        enForms: [{ p: 'aniline', detect: true }],
      },
      {
        key: 'tdi',
        fa: 'تولوئن دی‌ایزوسیانات',
        kind: 'product',
        faForms: [{ p: 'تولوئن دی ایزوسیانات', detect: true, composite: true }, { p: 'تولوئن دی ایزو سیانات', detect: true, composite: true }],
        enForms: [{ p: 'toluene diisocyanate', detect: true, composite: true }, { p: 'TDI', detect: true, acronym: true, fa: true }],
      },
      {
        key: 'mdi',
        fa: 'متیلن دی‌ایزوسیانات',
        kind: 'product',
        faForms: [{ p: 'متیلن دی ایزوسیانات', detect: true }, { p: 'متیلن دی فنیل دی ایزوسیانات', detect: true }],
        enForms: [
          { p: 'methylene diphenyl diisocyanate', detect: true },
          { p: 'diphenylmethane diisocyanate' },
          { p: 'MDI', detect: true, acronym: true, fa: true },
        ],
      },
      {
        key: 'lab',
        fa: 'آلکیل‌بنزن خطی',
        kind: 'product',
        faForms: [{ p: 'آلکیل بنزن خطی', detect: true, composite: true }],
        enForms: [
          { p: 'linear alkylbenzene', detect: true, composite: true },
          { p: 'linear alkyl benzene', detect: true, composite: true },
          { p: 'LAB', detect: true, acronym: true, fa: true },
        ],
      },
      {
        key: 'labsa',
        fa: 'اسید سولفونیک آلکیل‌بنزن خطی',
        kind: 'product',
        faForms: [
          { p: 'اسید سولفونیک آلکیل بنزن خطی', detect: true, composite: true },
          { p: 'اسید آلکیل بنزن سولفونیک خطی', detect: true, composite: true },
        ],
        enForms: [
          { p: 'linear alkylbenzene sulfonic acid', detect: true, composite: true },
          { p: 'linear alkylbenzene sulphonic acid', detect: true, composite: true },
          { p: 'LABSA', detect: true, acronym: true, fa: true },
        ],
      },
      {
        key: 'melamine-crystals',
        fa: 'کریستال ملامین',
        kind: 'product',
        faForms: [{ p: 'کریستال ملامین', detect: true }, { p: 'ملامین کریستالی', detect: true }],
        enForms: [{ p: 'melamine crystals', detect: true }, { p: 'crystalline melamine', detect: true }],
      },
    ],
  },

  // ─── ۱۵ ـ الکل‌ها، اتانول‌آمین‌ها و اسید نیتریک ──────────
  {
    key: '15-alcohols-ethanolamines',
    no: 15,
    title: '۱۵ ـ الکل‌ها، اتانول‌آمین‌ها و اسید نیتریک',
    shortLabel: 'الکل‌ها و اتانول‌آمین',
    group: 3,
    notes: ['«دی اتیل هگزانول» تا تأیید هویت محصول فقط برای کشف مرتبط ثبت می‌شود (weak).'],
    subjects: [
      {
        key: 'n-butanol',
        fa: 'نرمال بوتانول',
        kind: 'product',
        faForms: [{ p: 'نرمال بوتانول', detect: true }, { p: 'ان بوتانول' }],
        enForms: [{ p: 'n-butanol', detect: true }, { p: 'normal butanol', detect: true }, { p: 'n-butyl alcohol', detect: true }],
      },
      {
        key: 'isobutanol',
        fa: 'ایزوبوتانول',
        kind: 'product',
        faForms: [{ p: 'ایزوبوتانول', detect: true }, { p: 'ایزو بوتانول', detect: true }],
        enForms: [{ p: 'isobutanol', detect: true }, { p: 'isobutyl alcohol', detect: true }],
      },
      {
        key: 'cyclohexanol',
        fa: 'سیکلوهگزانول',
        kind: 'product',
        faForms: [{ p: 'سیکلوهگزانول', detect: true }],
        enForms: [{ p: 'cyclohexanol', detect: true }],
      },
      {
        key: 'ethylhexanol',
        fa: 'دی اتیل هگزانول',
        kind: 'product',
        faForms: [{ p: 'دی اتیل هگزانول', detect: true, weak: true }],
        enForms: [
          { p: 'ethylhexanol', detect: true, weak: true },
          { p: '2-ethylhexanol', detect: true, weak: true },
          { p: '2-EH', detect: true, acronym: true, fa: true, weak: true }, // شکل اختصاری برای کشف — هویت ردیف بدون تغییر (weak حفظ شد)
        ],
      },
      {
        key: 'mea',
        fa: 'مونو اتانول‌آمین',
        kind: 'product',
        faForms: [{ p: 'منواتانول آمین', detect: true }, { p: 'مونو اتانول آمین', detect: true }, { p: 'مونو اتانول‌آمین' }],
        enForms: [{ p: 'monoethanolamine', detect: true }, { p: 'mono ethanolamine', detect: true }, { p: 'MEA', detect: true, acronym: true, fa: true }],
      },
      {
        key: 'dea',
        fa: 'دی اتانول‌آمین',
        kind: 'product',
        faForms: [{ p: 'دی اتانول آمین', detect: true }, { p: 'دی‌اتانول‌آمین' }],
        enForms: [{ p: 'diethanolamine', detect: true }, { p: 'di ethanolamine', detect: true }, { p: 'DEA', detect: true, acronym: true, fa: true }],
      },
      {
        key: 'tea',
        fa: 'تری اتانول‌آمین',
        kind: 'product',
        faForms: [{ p: 'تری اتانول آمین', detect: true }, { p: 'تری‌اتانول‌آمین' }],
        enForms: [{ p: 'triethanolamine', detect: true }, { p: 'tri ethanolamine', detect: true }, { p: 'TEA', detect: true, acronym: true, fa: true }],
      },
      {
        key: 'nitric-acid',
        fa: 'اسید نیتریک',
        kind: 'product',
        faForms: [{ p: 'اسید نیتریک', detect: true }, { p: 'نیتریک اسید', detect: true }],
        enForms: [{ p: 'nitric acid', detect: true }],
      },
    ],
  },

  // ─── ۱۶ ـ قیر، روغن پایه و برش‌های هیدروکربنی ───────────
  {
    key: '16-bitumen-baseoil-cuts',
    no: 16,
    title: '۱۶ ـ قیر، روغن پایه و برش‌های هیدروکربنی',
    shortLabel: 'قیر و روغن پایه',
    group: 3,
    notes: [
      'برای روغن پایه: base oil/base oils/SN500 در زمینه روغن پایه پایش می‌شود؛ هر اشاره به «۵۰۰» معادل قطعی SN500 نیست.',
      'علامت + در C3+ معنی دارد و در نرمال‌سازی حفظ می‌شود.',
    ],
    subjects: [
      {
        key: 'bitumen',
        fa: 'قیر',
        kind: 'product',
        faForms: [{ p: 'قیر', detect: true }, { p: 'قیر نفتی', detect: true }],
        enForms: [{ p: 'bitumen', detect: true }, { p: 'paving bitumen' }, { p: 'asphalt binder' }],
      },
      {
        key: 'asphalt',
        fa: 'قیر (اسفالت)',
        kind: 'product',
        // نگاشت برای کشف: asphalt ← زنجیره قیر؛ فقط با شاهد بازار (خبر آسفالت‌ریزی شهری برچسب نمی‌گیرد)
        contextTerms: [
          'price', 'prices', 'pricing', 'market', 'markets', 'supply', 'demand', 'production', 'exports', 'imports',
          'export', 'import', 'tender', 'bitumen', 'refinery', 'producer', 'قیمت', 'بهای', 'بازار', 'عرضه', 'تقاضا',
          'تولید', 'صادرات', 'واردات', 'تندر', 'مناقصه', 'قیر', 'پالایشگاه', 'محموله',
        ],
        faForms: [],
        enForms: [{ p: 'asphalt', detect: true }],
      },
      {
        key: 'base-oil',
        fa: 'روغن پایه (گرید نامشخص)',
        kind: 'product',
        familyGeneric: true,
        faForms: [{ p: 'روغن پایه', detect: true }],
        enForms: [{ p: 'base oil', detect: true }, { p: 'base oils', detect: true }],
      },
      {
        key: 'base-oil-500',
        fa: 'روغن پایه ۵۰۰',
        kind: 'grade',
        parent: 'base-oil',
        faForms: [{ p: 'روغن پایه ۵۰۰', detect: true }, { p: 'روغن پایه گرید ۵۰۰', detect: true }],
        enForms: [{ p: 'SN 500', detect: true }, { p: 'SN500', detect: true, fa: true }],
      },
      {
        key: 'pentane',
        fa: 'پنتان',
        kind: 'product',
        faForms: [{ p: 'پنتان', detect: true }],
        enForms: [{ p: 'pentane', detect: true }],
      },
      {
        key: 'pentanes-plus',
        fa: 'پنتان پلاس',
        kind: 'product',
        faForms: [{ p: 'پنتان پلاس', detect: true }, { p: 'پنتان و سنگین‌تر' }],
        enForms: [{ p: 'pentanes plus', detect: true }, { p: 'pentane plus', detect: true }],
      },
      {
        key: 'heavy-cut',
        fa: 'برش سنگین',
        kind: 'product',
        contextTerms: ['refinery', 'petrochemical', 'crude', 'distillation', 'refining', 'feedstock', 'پالایشگاه', 'پتروشیمی', 'تقطیر', 'خوراک'],
        faForms: [{ p: 'برش سنگین', detect: true }, { p: 'برش سنگین هیدروکربنی' }],
        enForms: [
          { p: 'heavy hydrocarbon cut', detect: true },
          { p: 'heavy fraction', detect: true, ctx: true },
          { p: 'heavy ends', detect: true, ctx: true }, // نگاشت برای کشف: heavy ends ← برش‌های سنگین (با شاهد متن)
        ],
      },
      {
        key: 'c5plus',
        fa: 'هیدروکربن‌های پنج‌کربنه و سنگین‌تر',
        kind: 'product',
        // نگاشت برای کشف: C5+ hydrocarbons ← هیدروکربن‌های پنج‌کربنه و سنگین‌تر —
        // انتساب به محصول/گرید مشخص به شاهد متن وابسته است
        contextTerms: [
          'refinery', 'petrochemical', 'crude', 'distillation', 'refining', 'feedstock', 'cracker', 'naphtha', 'steam',
          'پالایشگاه', 'پتروشیمی', 'تقطیر', 'خوراک', 'کراکر', 'نفتا', 'مجتمع',
        ],
        faForms: [],
        enForms: [{ p: 'C5+ hydrocarbons', detect: true }],
      },
      {
        key: 'c3plus',
        fa: 'برش سه‌کربنه و سنگین‌تر',
        kind: 'product',
        faForms: [{ p: 'برش سه کربنه و سنگین‌تر', detect: true }, { p: 'برش C3+', detect: true }],
        enForms: [{ p: 'C3+ cut', detect: true }, { p: 'C3 plus cut' }, { p: 'C3 and heavier' }],
      },
    ],
  },
];

// ─── دسترسی‌های کمکی ─────────────────────────────────────────

const FAMILY_BY_KEY = new Map(COMMODITY_FAMILIES.map((f) => [f.key, f]));

export function getCommodityFamily(key: string | null | undefined): GlossaryFamily | null {
  if (!key) return null;
  return FAMILY_BY_KEY.get(key) ?? null;
}

export function allCommoditySubjects(): GlossarySubject[] {
  return COMMODITY_FAMILIES.flatMap((f) => f.subjects);
}

export function glossaryStats(): { families: number; subjects: number; products: number; grades: number; faForms: number; enForms: number; detectFa: number; detectEn: number } {
  let subjects = 0;
  let products = 0;
  let grades = 0;
  let faForms = 0;
  let enForms = 0;
  let detectFa = 0;
  let detectEn = 0;
  for (const f of COMMODITY_FAMILIES) {
    for (const s of f.subjects) {
      subjects++;
      if (s.kind === 'grade') grades++;
      else products++;
      faForms += s.faForms.length;
      enForms += s.enForms.length;
      detectFa += s.faForms.filter((x) => x.detect).length;
      detectEn += s.enForms.filter((x) => x.detect).length;
    }
    if (f.familyForms) {
      faForms += f.familyForms.fa.length;
      enForms += f.familyForms.en.length;
      detectFa += f.familyForms.fa.filter((x) => x.detect).length;
      detectEn += f.familyForms.en.filter((x) => x.detect).length;
    }
  }
  return { families: COMMODITY_FAMILIES.length, subjects, products, grades, faForms, enForms, detectFa, detectEn };
}
