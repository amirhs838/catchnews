// ─────────────────────────────────────────────────────────────
// Translation Module — کاملاً اختیاری و رایگان
// عملکرد اصلی پروژه به ترجمه وابسته نیست؛ در صورت خطا جست‌وجو
// بدون ترجمه ادامه می‌یابد. ترجمه‌ها در حافظه کش می‌شوند.
// ─────────────────────────────────────────────────────────────

import ZAI from 'z-ai-web-dev-sdk';

const cache = new Map<string, string>();

export async function translateKeyword(text: string, from: 'fa' | 'en', to: 'fa' | 'en'): Promise<string | null> {
  const clean = text.trim();
  if (!clean) return null;
  const key = `${from}>${to}:${clean}`;
  const hit = cache.get(key);
  if (hit) return hit;

  try {
    const zai = await ZAI.create();
    const completion = await zai.chat.completions.create({
      messages: [
        {
          role: 'assistant',
          content:
            from === 'fa'
              ? 'تو یک مترجم حرفه‌ای خبری هستی. فقط معادل استاندارد انگلیسیِ عبارت کاربر را بدون هیچ توضیح اضافه، در یک خط برگردان. عبارت‌های تخصصی حوزه انرژی و اقتصاد را با اصطلاحات رایج رسانه‌های بین‌المللی ترجمه کن.'
              : 'You are a professional news translator. Reply ONLY with the standard Persian equivalent of the user phrase on a single line, no explanations. Use terminology common in Iranian energy/economy news media.',
        },
        { role: 'user', content: clean },
      ],
      thinking: { type: 'disabled' },
    });
    const out = completion.choices[0]?.message?.content?.trim().split('\n')[0]?.trim();
    if (out && out.length > 0 && out.length < 200) {
      cache.set(key, out);
      return out;
    }
    return null;
  } catch {
    return null; // ترجمه اختیاری است؛ شکست آن جست‌وجو را متوقف نمی‌کند
  }
}
