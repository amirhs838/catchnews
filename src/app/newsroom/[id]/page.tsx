import Link from 'next/link';
import { ArrowRight, Sparkles } from 'lucide-react';
import { NewsroomEditor } from '@/components/news/newsroom-editor';

export const metadata = {
  title: 'ویرایش خبر | نیوزروم پتروتایمز',
};

export default async function NewsroomEditorPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return (
    <div className="flex min-h-screen flex-col bg-muted/30">
      <header className="sticky top-0 z-40 border-b bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/80">
        <div className="mx-auto flex h-14 max-w-4xl items-center gap-3 px-4">
          <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary text-primary-foreground shadow-sm">
            <Sparkles className="h-5 w-5" aria-hidden />
          </span>
          <div className="leading-tight">
            <h1 className="text-[15px] font-bold tracking-tight">ویرایش خبر تحریریه</h1>
            <p className="hidden text-[11px] text-muted-foreground sm:block">متن کامل ← بازنویسی هوش مصنوعی ← ویرایش ← ایجاد پست</p>
          </div>
          <div className="mr-auto">
            <Link
              href="/newsroom"
              className="flex h-8 items-center gap-1.5 rounded-md border bg-card px-3 text-[12px] transition-colors hover:bg-accent"
            >
              <ArrowRight className="h-3.5 w-3.5" aria-hidden />
              بازگشت به نیوزروم
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-4xl flex-1 px-4 py-5">
        <NewsroomEditor id={Number(id)} />
      </main>

      <footer className="mt-auto border-t bg-muted/40 py-4">
        <div className="mx-auto max-w-4xl px-4 text-center text-[11px] leading-5 text-muted-foreground">
          <p>نیوزروم پتروتایمز — بازنویسی طبق مسترپرامپت تحریریه | همه تغییرات پیش از ایجاد پست قابل ویرایش است.</p>
        </div>
      </footer>
    </div>
  );
}
