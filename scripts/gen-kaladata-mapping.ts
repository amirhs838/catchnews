// تولید سند نگاشت کالاداده — از واژه‌نامه به ردیف‌های فهرست spot کالاداده
// اجرا: bun scripts/gen-kaladata-mapping.ts
import { COMMODITY_FAMILIES } from '../src/lib/news/commodity-glossary';
import { writeFileSync, mkdirSync } from 'fs';

// ردیف‌هایی که در بازبینی قبلی کالاداده نامطمئن یا مشروط بودند (طبق دستور کار)
const UNCERTAIN: Record<string, string> = {
  'urea-granular-basket': 'ردیف «سبد اوره گرانوله» — ترکیب قیمتی در کالاداده؛ نگاشت مستقیم دارد ولی مرجع بازار ترکیبی است.',
  'naphtha-lr2': 'LR2 مشخصه حمل است؛ ردیف مستقل کالاداده ندارد و به ردیف نفتا متصل است.',
  'pp-chemical': 'کد گرید تجاری (مثل Z30S) ردیف مستقل کالاداده ندارد — به ردیف پلی‌پروپیلن متصل است.',
  'sbr-grade': 'گرید تیره/روشن SBR با کد (مثل 1500) — ردیف مشترک با SBR؛ کد تأییدشده لازم است.',
  'ethylhexanol': 'هویت محصول تا تأیید مرجع نامطمئن است — فقط کشف مرتبط (weak).',
  'base-oil-500': 'مشخصات مرجع SN500 تا تأیید نهایی نامطمئن است؛ هر اشاره به «۵۰۰» معادل قطعی نیست.',
  'coke-generic': 'نام «کک» در کالاداده عمومی است — نوع متالورژیکی/نفتی از متن خبر مشخص می‌شود.',
  'iron-ore': 'ردیف‌های عیار مختلف سنگ آهن در کالاداده موجود است؛ این موضوع چترِ عیار نامشخص است.',
  'pe-hdpe-rotomoulding': 'معادل فارسی «دورانی» در کالاداده ممکن است متفاوت نوشته شود — نیازمند بازبینی زنده.',
  'gasoil-2500ppm': 'معادل ۰٫۲۵٪ گوگرد — نام دقیق ردیف کالاداده نیازمند بازبینی زنده.',
  'base-oil': 'ردیف‌های روغن پایه با گریدهای متنوع — این موضوع چتر است.',
};

// ردیف‌های کالاداده که در واژه‌نامه موضوع مستقیم ندارند (برای شفافیت)
const KALA_ROWS_WITHOUT_SUBJECT = [
  'C5+ (برش پنج‌کربنه و سنگین‌تر) — در قاعده ۱۶ ذکر شده ولی ردیف مستقل در واژه‌نامه ثبت نشد.',
  'کک نفتی (Pet Coke) — نوع نفتی کک به‌عنوان موضوع مستقل وارد نشد؛ تطبیق «کک» ضعیف ثبت می‌شود.',
];

function p(str: string): string {
  return str;
}

const out: string[] = [];
out.push('# نگاشت واژه‌نامه CatchNews با فهرست کالاداده (spot)');
out.push('');
out.push('مرجع: https://kaladade.ir/public/datalist/spot — بازبینی قبلی: ۱۵۰ ردیف و ۱۱۷ نام متمایز.');
out.push('');
out.push('> وضعیت بازبینی زنده امروز: صفحه کالاداده یک SPA با پروتکل API رمزنگاری‌شده است و');
out.push('> استخراج خودکار ردیف‌ها از نشست سرور ممکن نبود؛ در نتیجه شمارش «تغییرات امروز»');
out.push('> در سطح ردیف‌ها گزارش نمی‌شود و به‌جای آن، وضعیت هر نگاشت با نشان');
out.push('> «مطمئن» یا «نیازمند بازبینی زنده» ثبت شده است. روش بازبینی زنده در انتهای سند آمده است.');
out.push('');
out.push('مجموع واژه‌نامه: ۱۶ خانواده — موضوعات قابل برچسب‌گذاری: ' + COMMODITY_FAMILIES.reduce((s, f) => s + f.subjects.length, 0) + ' (محصول + گرید).');
out.push('');
for (const f of COMMODITY_FAMILIES) {
  out.push(`## ${f.title}`);
  out.push('');
  out.push('| موضوع واژه‌نامه | نوع | والد | ردیف کالاداده متناظر | وضعیت |');
  out.push('|---|---|---|---|---|');
  for (const s of f.subjects) {
    const status = UNCERTAIN[s.key] ? 'نیازمند بازبینی زنده' : 'مطمئن';
    const kalaRow = p(s.fa.replace(/ \([^)]*\)$/, ''));
    out.push(`| ${s.fa} | ${s.kind === 'grade' ? 'گرید' : 'محصول'} | ${s.parent ?? '—'} | ${kalaRow} | ${status} |`);
  }
  const famNote = (f.notes ?? []).join(' ');
  if (famNote) out.push('');
  if (famNote) out.push(`قواعد: ${famNote}`);
  out.push('');
}
out.push('## ردیف‌های کالاداده بدون موضوع مستقل در واژه‌نامه');
out.push('');
for (const r of KALA_ROWS_WITHOUT_SUBJECT) out.push(`- ${r}`);
out.push('');
out.push('## ردیف‌های نیازمند بازبینی زنده (خلاصه)');
out.push('');
for (const [k, v] of Object.entries(UNCERTAIN)) out.push(`- ${k}: ${v}`);
out.push('');
out.push('## روش بازبینی زنده ردیف‌های کالاداده');
out.push('');
out.push('1. در مرورگر صفحه https://kaladade.ir/public/datalist/spot را باز کنید (داده‌ها پس از اجرای JS بارگذاری می‌شوند).');
out.push('2. فهرست نام‌های ستون «محصول» را کپی و در فایل `docs/kaladata-live-names.txt` (هر نام یک خط) ذخیره کنید.');
out.push('3. تفاوت با نگاشت بالا را با این دستور بگیرید و ردیف‌های بدون نگاشت را به واژه‌نامه اضافه کنید:');
out.push('');
out.push('```bash');
out.push('bun scripts/gen-kaladata-mapping.ts --diff docs/kaladata-live-names.txt');
out.push('```');
out.push('');

mkdirSync('docs', { recursive: true });
writeFileSync('docs/kaladata-mapping.md', out.join('\n'), 'utf8');
console.log('docs/kaladata-mapping.md نوشته شد — ' + COMMODITY_FAMILIES.reduce((s, f) => s + f.subjects.length, 0) + ' موضوع نگاشت شد.');
