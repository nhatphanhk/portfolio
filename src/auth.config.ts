import type { NextAuthConfig } from 'next-auth';

export const authConfig = {
  secret: process.env.AUTH_SECRET || process.env.NEXTAUTH_SECRET,
  trustHost: true,
  pages: {
    signIn: '/nhatphanhk102/login',
    error: '/nhatphanhk102/login',
  },
  session: {
    strategy: 'jwt',
    maxAge: 60 * 60 * 24, // 24 hours
  },
  callbacks: {
    authorized({ auth, request: { nextUrl } }) {
      const role = (auth?.user as { role?: string } | undefined)?.role?.toUpperCase();
      const isAdmin = role === 'ADMIN' || role === 'SUPER_ADMIN';
      const isAdminRoute = nextUrl.pathname.startsWith('/nhatphanhk102');
      const isLoginPage = nextUrl.pathname === '/nhatphanhk102/login';

      if (isAdminRoute && !isLoginPage) {
        if (isAdmin) return true;
        return false; // redirect to signIn page
      }


      return true;
    },
    async jwt({ token, user }) {
      if (user) {
        token.role = (user as { role?: string }).role ?? 'user';
        token.id = user.id;
        token.authenticatedAt = Date.now();
      }
      return token;
    },
    async session({ session, token }) {
      if (session.user) {
        (session.user as { role?: string; id?: string }).role = token.role as string;
        (session.user as { id?: string; authenticatedAt?: number }).id = token.id as string;
        (session.user as { authenticatedAt?: number }).authenticatedAt = token.authenticatedAt as number | undefined;
      }
      return session;
    },
  },
  providers: [],
} satisfies NextAuthConfig;
