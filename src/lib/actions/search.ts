'use server';

import { unstable_cache } from 'next/cache';
import { prisma } from '@/lib/db';

export async function getPublicSearchCatalog() {
  return unstable_cache(async () => {
    const [posts, projects, series, skills] = await Promise.all([
      prisma.blog.findMany({ where: { status: 'PUBLISHED' }, select: { title: true, slug: true } }),
      prisma.project.findMany({ where: { status: 'PUBLISHED' }, select: { title: true, slug: true } }),
      prisma.blogSeries.findMany({ where: { blogs: { some: { status: 'PUBLISHED' } } }, select: { title: true, slug: true } }),
      prisma.skill.findMany({ where: { slug: { not: null }, status: { not: 'PAUSED' } }, select: { name: true, slug: true } }),
    ]);
    return [
      ...posts.map(post => ({ title: post.title, href: '/blog/' + post.slug })),
      ...projects.map(project => ({ title: project.title, href: '/project/' + project.slug })),
      ...series.map(item => ({ title: item.title, href: '/blog/series/' + item.slug })),
      ...skills.map(skill => ({ title: skill.name, href: '/skills/' + skill.slug })),
    ];
  }, ['public-search-catalog'], { revalidate: 3600, tags: ['blogs', 'projects', 'series', 'skills'] })();
}
