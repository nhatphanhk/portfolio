'use server';

import { revalidatePath } from 'next/cache';
import { prisma } from '@/lib/db';
import { z } from 'zod';
import { ensureAdmin } from '@/lib/auth-utils';

const contactStatusSchema = z.enum(['UNREAD', 'READ', 'REPLIED']);

export async function updateContactStatus(
  id: string,
  status: 'UNREAD' | 'READ' | 'REPLIED'
) {
  await ensureAdmin();
  const parsed = contactStatusSchema.safeParse(status);
  if (!parsed.success) return { ok: false };

  await prisma.contact.update({
    where: { id },
    data: { status: parsed.data },
  });

  revalidatePath('/nhatphanhk102', 'layout');
  return { ok: true };
}

export async function deleteContact(id: string) {
  await ensureAdmin();
  await prisma.contact.delete({ where: { id } });
  revalidatePath('/nhatphanhk102', 'layout');
  return { ok: true };
}

export async function getAllContactsFromDb() {
  await ensureAdmin();
  return prisma.contact.findMany({
    where: { type: 'MESSAGE' },
    orderBy: { createdAt: 'desc' },
  });
}

export async function getVisitorLogsFromDb() {
  await ensureAdmin();
  return prisma.contact.findMany({
    where: { type: 'VISITOR_LOG' },
    orderBy: { createdAt: 'desc' },
  });
}

export async function deleteVisitorLog(id: string) {
  await ensureAdmin();
  await prisma.contact.delete({ where: { id } });
  revalidatePath('/nhatphanhk102/visitors');
  return { ok: true };
}

export async function updateSelectedMessages(ids: string[], operation: 'read' | 'delete') {
  await ensureAdmin();
  const parsed = z.object({ ids: z.string().min(1).array().nonempty(), operation: z.enum(['read', 'delete']) }).safeParse({ ids, operation });
  if (!parsed.success) return { ok: false };
  const where = { id: { in: parsed.data.ids }, type: 'MESSAGE' as const };
  if (parsed.data.operation === 'delete') await prisma.contact.deleteMany({ where });
  else await prisma.contact.updateMany({ where: { ...where, status: 'UNREAD' }, data: { status: 'READ' } });
  revalidatePath('/nhatphanhk102', 'layout');
  return { ok: true };
}
