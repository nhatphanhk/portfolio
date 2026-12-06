import { getAllProjectsFromDb } from '@/lib/actions/project';
import { AdminProjectsClient } from './client';
import type { Metadata } from 'next';

export const metadata: Metadata = { title: 'Projects — Admin' };

export default async function AdminProjectsPage({ searchParams }: { searchParams: Promise<{ create?: string }> }) {
  const [projects, query] = await Promise.all([getAllProjectsFromDb(), searchParams]);
  return <AdminProjectsClient projects={projects} initialCreateOpen={query.create === '1'} />;
}
