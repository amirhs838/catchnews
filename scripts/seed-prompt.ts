// Seed مسترپرامپت تحریریه به PromptVersion — اجرای یک‌باره روی سرور
// Usage: bun scripts/seed-prompt.ts /path/to/prompt.txt
import { readFileSync } from 'fs';
import { PrismaClient } from '@prisma/client';

const db = new PrismaClient();

async function main(): Promise<void> {
  const path = process.argv[2];
  if (!path) {
    console.error('usage: bun scripts/seed-prompt.ts <prompt-file>');
    process.exit(1);
  }
  const content = readFileSync(path, 'utf8').trim();
  const latest = await db.promptVersion.findFirst({ orderBy: { version: 'desc' } });
  const v = (latest?.version ?? 0) + 1;
  await db.promptVersion.create({ data: { version: v, content } });
  console.log(`prompt seeded as version ${v} (${content.length} chars)`);
  await db.$disconnect();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
