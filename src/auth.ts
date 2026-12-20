import NextAuth from 'next-auth';
import { authConfig } from './auth.config';
import Credentials from 'next-auth/providers/credentials';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { prisma } from '@/lib/db';
import { checkRateLimit, getClientIp, RATE_LIMIT_PRESETS } from '@/lib/rate-limit';

const credentialsSchema = z.object({
  email: z.string().email(),
  password: z.string().min(6),
});

export const { handlers, auth, signIn, signOut } = NextAuth({
  ...authConfig,
  secret: process.env.AUTH_SECRET || process.env.NEXTAUTH_SECRET,
  providers: [
    Credentials({
      name: 'Credentials',
      credentials: {
        email: { label: 'Email', type: 'email' },
        password: { label: 'Password', type: 'password' },
      },
      async authorize(credentials, request) {
        const parsed = credentialsSchema.safeParse(credentials);
        if (!parsed.success) return null;

        // Brute-force protection: 10 attempts per 15 minutes per IP
        const ip = getClientIp(request);
        if (!checkRateLimit(`login:${ip}`, RATE_LIMIT_PRESETS.LOGIN.limit, RATE_LIMIT_PRESETS.LOGIN.windowMs)) {
          return null;
        }

        const { email, password } = parsed.data;

        try {
          const dbUser = await prisma.user.findUnique({ where: { email } });
          if (dbUser?.password) {
            if (!(await bcrypt.compare(password, dbUser.password))) return null;
            return { id: dbUser.id, email: dbUser.email, name: dbUser.name, role: dbUser.role };
          }

          const hash = process.env.ADMIN_PASSWORD_HASH;
          if (email !== process.env.ADMIN_EMAIL || !hash || (dbUser && dbUser.role !== 'ADMIN')) return null;
          const configuredAdmin = await prisma.user.findFirst({ where: { password: { not: '' } }, select: { id: true } });
          if (configuredAdmin || !(await bcrypt.compare(password, hash))) return null;
          return { id: dbUser?.id ?? 'admin', email, name: dbUser?.name ?? 'Administrator', role: 'ADMIN' };
        } catch (error) {
          console.warn('Unable to verify credentials against the database.', error);
          return null;
        }
      },
    }),
  ],
});
