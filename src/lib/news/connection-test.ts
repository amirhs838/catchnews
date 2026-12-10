const destinations = new Set([
  'https://bimenews.com/api/newsroom/import',
  'https://bimenews.com/wp-json/newsroom/v1/post',
]);

async function limitedText(value: Request | Response, limit: number): Promise<string> {
  const reader = value.body?.getReader();
  if (!reader) return '';
  const decoder = new TextDecoder();
  let bytes = 0;
  let text = '';
  try {
    while (true) {
      const { done, value: chunk } = await reader.read();
      if (done) return text + decoder.decode();
      bytes += chunk.byteLength;
      if (bytes > limit) { await reader.cancel(); throw new Error('body limit'); }
      text += decoder.decode(chunk, { stream: true });
    }
  } finally { reader.releaseLock(); }
}

/** Ping only; never reads configuration, writes data, or forwards to arbitrary hosts. */
export function createConnectionTestHandler(fetcher: typeof fetch = fetch) {
  return async (req: Request): Promise<Response> => {
    const started = Date.now();
    const reply = (ok: boolean, httpStatus: number, error?: string, status = 200) => Response.json(
      { ok, httpStatus, ms: Date.now() - started, ...(error ? { error } : {}) },
      { status, headers: { 'Cache-Control': 'no-store' } },
    );
    let input: { url?: unknown; token?: unknown };
    try { input = JSON.parse(await limitedText(req, 8192)); }
    catch { return reply(false, 0, 'درخواست تست اتصال نامعتبر یا بیش از حد بزرگ است', 400); }
    if (!input || typeof input.url !== 'string' || typeof input.token !== 'string' || !input.token.trim()) {
      return reply(false, 0, 'آدرس سایت و توکن اتصال را وارد کنید', 400);
    }
    const url = input.url.trim().replace(/\/+$/, '');
    if (!destinations.has(url)) return reply(false, 0, 'برای اتصال از https://bimenews.com/api/newsroom/import استفاده کنید', 400);
    const token = input.token.trim();
    if (token.length > 4096) return reply(false, 0, 'توکن اتصال نامعتبر است', 400);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 15_000);
    try {
      const response = await fetcher(url, {
        method: 'POST', redirect: 'manual', signal: controller.signal,
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}`, 'X-Newsroom-Token': token },
        body: JSON.stringify({ ping: true, type: 'connection_test' }),
      });
      if (response.status >= 300 && response.status < 400) {
        await response.body?.cancel();
        return reply(false, response.status, 'آدرس مقصد تغییرمسیر می‌دهد؛ آدرس مستقیم اتصال بیمه‌نیوز را وارد کنید');
      }
      let data: { ok?: boolean; pong?: boolean } | null = null;
      try { data = JSON.parse(await limitedText(response, 64 * 1024)); } catch { /* Report a readable protocol error below. */ }
      if (response.ok && data?.ok === true && data.pong === true) return reply(true, response.status);
      const messages: Record<number, string> = {
        401: 'توکن پنل با NEWSROOM_PUBLISH_TOKEN در لیارا یکسان نیست',
        404: 'مسیر دریافت خبر در سایت پیدا نشد؛ نسخهٔ جدید بیمه‌نیوز باید مستقر شود',
        503: 'اتصال در سایت فعال نشده است؛ NEWSROOM_PUBLISH_TOKEN در لیارا باید تنظیم شده و حداقل ۳۲ کاراکتر باشد',
      };
      return reply(false, response.status, messages[response.status] || (data
        ? 'سایت پاسخ معتبر تست اتصال (ok و pong) برنگرداند'
        : 'سایت به‌جای JSON پاسخ HTML یا پاسخ نامعتبر برگرداند؛ آدرس و استقرار مقصد را بررسی کنید'));
    } catch {
      return reply(false, 0, 'پاسخی از بیمه‌نیوز دریافت نشد؛ دسترسی شبکهٔ سرور یا پایان زمان انتظار را بررسی کنید', 502);
    } finally { clearTimeout(timer); }
  };
}
