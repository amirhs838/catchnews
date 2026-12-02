export const SOURCE_STATUS_LABELS: Record<string, string> = {
  pending: 'در انتظار بررسی',
  searching: 'در حال جست‌وجو',
  validating: 'در حال اعتبارسنجی',
  done: 'تکمیل شد',
  no_result: 'نتیجه معتبر یافت نشد',
  limited: 'دسترسی محدود است',
  error: 'خطا در ارتباط',
  partial: 'جست‌وجوی ناقص',
};

export function statusDotClass(status: string): string {
  switch (status) {
    case 'pending':
      return 'bg-zinc-300 dark:bg-zinc-600';
    case 'searching':
    case 'validating':
      return 'bg-amber-400 news-live-dot';
    case 'done':
      return 'bg-emerald-500';
    case 'partial':
      return 'bg-lime-500';
    case 'no_result':
      return 'bg-zinc-400';
    case 'limited':
      return 'bg-orange-400';
    case 'error':
      return 'bg-red-500';
    default:
      return 'bg-zinc-300';
  }
}
