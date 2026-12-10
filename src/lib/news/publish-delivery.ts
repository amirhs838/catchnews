export interface DeliveryResult {
  forwarded: boolean;
  forwardStatus: number;
  forwardError: string;
  destination?: { id: string; slug: string; status: string };
}

/** Deliver to BimeNews; an HTTP 200 login/error page is not an acknowledgement. */
export async function deliverNewsroomPost(
  config: { url: string; token: string },
  payload: unknown,
  fetcher: typeof fetch = fetch,
): Promise<DeliveryResult> {
  const failure = (message: string, status = 0): DeliveryResult => ({ forwarded: false, forwardStatus: status, forwardError: message });
  if (!config.url || !config.token) return failure('آدرس سایت مقصد و توکن اتصال باید تنظیم شوند');
  let url: URL;
  try { url = new URL(config.url); } catch { return failure('آدرس سایت مقصد نامعتبر است'); }
  if (url.protocol !== 'https:' || url.username || url.password) return failure('آدرس سایت مقصد باید HTTPS و بدون اطلاعات ورود باشد');
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 115_000);
  try {
    const response = await fetcher(url, {
      method: 'POST', redirect: 'error', signal: controller.signal,
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${config.token}`, 'X-Newsroom-Token': config.token },
      body: JSON.stringify(payload),
    });
    const data = await response.json().catch(() => null);
    if (!response.ok) {
      const detail = typeof data?.error === 'string' ? data.error.slice(0, 300) : '';
      return failure(`سایت مقصد خبر را نپذیرفت (${response.status})${detail ? `: ${detail}` : ''}`, response.status);
    }
    if (data?.ok !== true || typeof data.id !== 'string' || typeof data.slug !== 'string' ||
        !['DRAFT', 'SCHEDULED', 'PUBLISHED'].includes(data.status)) {
      return failure('سایت مقصد تأیید معتبر ثبت خبر برنگرداند؛ خبر ارسال‌شده محسوب نمی‌شود', response.status);
    }
    return { forwarded: true, forwardStatus: response.status, forwardError: '', destination: { id: data.id, slug: data.slug, status: data.status } };
  } catch {
    return failure('اتصال به سایت مقصد قطع شد یا زمان دریافت پاسخ پایان یافت؛ ارسال مجدد خبر تکراری ایجاد نمی‌کند');
  } finally { clearTimeout(timer); }
}
