import { MainLayout } from '@/components';
import { notFound } from 'next/navigation';
import { auth } from '@/auth';
import { getPublicBlogBySlug, getPublicBlogs } from '@/lib/actions/blog';
import { getSeriesForBlog } from '@/lib/actions/series';
import { BlogPostDetailClient } from '@/components/blog/BlogPostDetailClient';
import { UserBreadcrumb } from '@/components/UserBreadcrumb';
import type { Metadata } from 'next';
import { SITE_URL, buildOpenGraph } from '@/lib/constants';
import { getServerLocale } from '@/lib/i18n/server';

export const revalidate = 3600;

interface Props {
  params: Promise<{ slug: string }>;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const locale = await getServerLocale();
  const post = await getPublicBlogBySlug(slug, locale);

  if (!post) {
    return { title: 'Post Not Found' };
  }

  return {
    title: post.title,
    description: post.excerpt,
    alternates: { canonical: `/blog/${slug}` },
    openGraph: buildOpenGraph({
      title: post.title,
      description: post.excerpt,
      path: `/blog/${slug}`,
      locale,
      type: 'article',
      images: post.thumbnailUrl ? [post.thumbnailUrl] : undefined,
      publishedTime: post.publishedAt,
      modifiedTime: post.updatedAt,
      authors: ['Phan Hoàng Nhật'],
    }),
  };
}

export default async function BlogPostPage({ params }: Props) {
  const { slug } = await params;
  const locale = await getServerLocale();
  const post = await getPublicBlogBySlug(slug, locale);

  if (!post) notFound();

  // Fetch session, pre-saved translations, and series data in parallel
  const [session, seriesData, posts] = await Promise.all([
    auth(),
    post.seriesId ? getSeriesForBlog(post.id, locale) : Promise.resolve(null),
    getPublicBlogs(locale),
  ]);

  const isAdmin = (session?.user as { role?: string } | undefined)?.role === 'ADMIN';

  const related = posts.filter(item => item.id !== post.id && (
    (post.seriesId && item.seriesId === post.seriesId) || item.tags.some(tag => post.tags.includes(tag))
  )).slice(0, 3);
  const structuredData = JSON.stringify({
    '@context': 'https://schema.org',
    '@type': 'BlogPosting',
    headline: post.title,
    description: post.excerpt,
    url: SITE_URL + '/blog/' + post.slug,
    datePublished: post.publishedAt,
    dateModified: post.updatedAt,
    image: post.thumbnailUrl ? new URL(post.thumbnailUrl, SITE_URL).href : undefined,
  }).replace(/</g, '\\u003c');
  return (
    <MainLayout>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: structuredData }} />
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-24 pt-32">
        {/* Breadcrumb aligned with Header */}
        <UserBreadcrumb
          items={[
            { label: locale === 'vi' ? 'Bài viết' : 'Blog', href: '/blog' },
            { label: post.title },
          ]}
          className="mb-8"
        />

        <BlogPostDetailClient
          post={post}
          related={related.map(({ id, slug, title }) => ({ id, slug, title }))}
          seriesData={seriesData}
          isAdmin={isAdmin}
        />
      </div>
    </MainLayout>
  );
}
