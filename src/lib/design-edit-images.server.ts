import { and, desc, eq, isNull } from 'drizzle-orm';
import { designEditImageJobs as jobs } from '@/db/schema';
import { db } from '@/lib/db.server';

function own(userId: string, chat: string) {
  return and(eq(jobs.userId, userId), eq(jobs.chatId, chat));
}

const projection = {
  jobId: jobs.jobId,
  description: jobs.description,
  url: jobs.url,
};

export function listEditImages(userId: string, chat: string) {
  return db()
    .select(projection)
    .from(jobs)
    .where(own(userId, chat))
    .orderBy(desc(jobs.jobId));
}

export async function readEditImage(
  userId: string,
  chat: string,
  jobId: string
) {
  const [row] = await db()
    .select(projection)
    .from(jobs)
    .where(and(own(userId, chat), eq(jobs.jobId, jobId)));
  return row;
}

export async function addEditImage(job: typeof jobs.$inferInsert) {
  await db().insert(jobs).values(job);
}

export async function saveEditImage(
  userId: string,
  chat: string,
  jobId: string,
  url: string
) {
  const rows = await db()
    .update(jobs)
    .set({ url })
    .where(and(own(userId, chat), eq(jobs.jobId, jobId), isNull(jobs.url)))
    .returning({ jobId: jobs.jobId });
  return Boolean(rows.length);
}
