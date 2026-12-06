import { auth } from '@/auth';
import { prisma } from '@/lib/db';

export async function ensureAdmin() {
  const session = await auth();
  const user = session?.user as { email?: string | null; role?: string; authenticatedAt?: number } | undefined;
  if (!user?.email || !user.authenticatedAt) throw new Error('Unauthorized');
  const role = user.role?.toUpperCase();
  if (role !== 'ADMIN' && role !== 'SUPER_ADMIN') throw new Error('Forbidden');

  const dbUser = await prisma.user.findUnique({
    where: { email: user.email },
    select: { role: true, password: true, updatedAt: true },
  });
  if (dbUser?.password) {
    if (dbUser.role !== role || dbUser.updatedAt.getTime() > user.authenticatedAt) throw new Error('Unauthorized');
  } else {
    if (user.email !== process.env.ADMIN_EMAIL || (dbUser && dbUser.role !== 'ADMIN')) throw new Error('Forbidden');
    const configuredAdmin = await prisma.user.findFirst({ where: { password: { not: '' } }, select: { id: true } });
    if (configuredAdmin) throw new Error('Forbidden');
  }
  return { ...session?.user, email: user.email };
}
