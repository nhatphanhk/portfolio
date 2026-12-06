import { Suspense } from 'react';
import { MainLayout } from '@/components';
import { getPublicSeries } from '@/lib/actions/series';
import { SeriesListClient } from '@/components/blog/SeriesListClient';
import { UserBreadcrumb } from '@/components/UserBreadcrumb';
import { CardGridSkeleton } from '@/components/ui/CardGridSkeleton';
import type { Metadata } from 'next';
import { buildOpenGraph } from '@/lib/constants';

const SERIES_DESCRIPTION =
  'Structured multi-part learning roadmaps and article series covering in-depth web development, system design, and software engineering.';

export async function generateMetadata(): Promise<Metadata> {
  const locale = await getServerLocale();
  const title = locale === 'vi' ? 'Series bài viết' : 'Article Series';
  const description = locale === 'vi' ? 'Chuỗi bài viết theo lộ trình về phát triển web, thiết kế hệ thống và kỹ nghệ phần mềm.' : SERIES_DESCRIPTION;
  return { title, description, alternates: { canonical: '/blog/series' },
    openGraph: buildOpenGraph({ title, description, path: '/blog/series', locale }) };
}

export const revalidate = 3600;

import { getServerLocale } from '@/lib/i18n/server';
import { SeriesHeaderClient } from '@/components/blog/SeriesHeaderClient';

export default async function SeriesDirectoryPage() {
  const locale = await getServerLocale();
  const seriesList = await getPublicSeries(locale);

  return (
    <MainLayout>
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-24 pt-32">
        {/* Breadcrumbs: Home > Blogs > Series */}
        <UserBreadcrumb
          items={[
            { label: locale === 'vi' ? 'Bài viết' : 'Blog', href: '/blog' },
            { label: 'Series' },
          ]}
          className="mb-6"
        />

        {/* Page Header */}
        <SeriesHeaderClient />

        {/* Interactive Series List & Search */}
        <Suspense fallback={<CardGridSkeleton />}>
          <SeriesListClient seriesList={seriesList} />
        </Suspense>
      </div>
    </MainLayout>
  );
}
