import { PrismaClient } from '@prisma/client';
const db = new PrismaClient();
const rows = await db.$queryRaw<{ id: number; language: string; len: number; status: string; title: string }[]>`
  SELECT id, language, LENGTH(fullText) as len, status, substr(titleOriginal,1,60) as title
  FROM NewsroomArticle
  WHERE language = 'en' AND fullText IS NOT NULL AND LENGTH(fullText) > 200
  ORDER BY id DESC LIMIT 5`;
console.log(JSON.stringify(rows, null, 1));
process.exit(0);
