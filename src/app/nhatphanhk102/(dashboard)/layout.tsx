import React from 'react';
import { redirect } from 'next/navigation';
import { prisma } from '@/lib/db';
import { ensureAdmin } from '@/lib/auth-utils';
import { AppSidebar } from '@/components/admin/sidebar/AppSidebar';
import { AdminBreadcrumb } from '@/components/admin/AdminBreadcrumb';
import { Separator } from '@/components/ui/separator';
import {
  SidebarInset,
  SidebarProvider,
  SidebarTrigger,
} from '@/components/ui/sidebar';

export default async function AdminLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  // Same check as every server action: signed in AND admin role / ADMIN_EMAIL
  let user: Awaited<ReturnType<typeof ensureAdmin>> | null = null;
  try {
    user = await ensureAdmin();
  } catch {
    user = null;
  }
  if (!user?.email) {
    redirect('/nhatphanhk102/login');
  }

  const [posts, draftCount, unreadCount] = await Promise.all([
    prisma.blog.findMany({ orderBy: { updatedAt: 'desc' }, select: { id: true, title: true } }).catch(() => []),
    prisma.blog.count({ where: { status: 'DRAFT' } }).catch(() => 0),
    prisma.contact.count({ where: { type: 'MESSAGE', status: 'UNREAD' } }).catch(() => 0),
  ]);
  const userEmail = user.email;
  const userName = user.name?.trim() || 'Quản trị viên';

  return (
    <SidebarProvider className="h-svh max-h-svh overflow-hidden">
      <AppSidebar userEmail={userEmail} userName={userName} posts={posts} draftCount={draftCount} unreadCount={unreadCount} />
      <SidebarInset className="flex flex-col h-svh max-h-svh overflow-hidden bg-background">
        <header className="flex h-14 shrink-0 items-center gap-2 border-b bg-card/75 backdrop-blur-md z-20">
          <div className="flex items-center gap-2 px-4 w-full">
            <SidebarTrigger className="-ml-1" />
            <Separator
              orientation="vertical"
              className="mr-2 data-[orientation=vertical]:h-4"
            />
            <AdminBreadcrumb />
          </div>
        </header>
        <div className="flex-1 min-h-0 w-full overflow-y-auto flex flex-col">
          {children}
        </div>
      </SidebarInset>
    </SidebarProvider>
  );
}
