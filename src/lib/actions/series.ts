'use server';

import { revalidatePath, updateTag, unstable_cache } from 'next/cache';
import { prisma } from '@/lib/db';
import { ensureAdmin } from '@/lib/auth-utils';
import { z } from 'zod';

import { slugify } from '@/lib/utils';
import { estimateReadMinutes } from '@/lib/blog-utils';

const seriesSchema = z.object({
  title: z.string().min(2, 'Title required').max(255),
  slug: z.string().regex(/^[a-z0-9-]*$/).optional(),
  description: z.string().max(1000).optional(),
  coverUrl: z.string().url().optional().or(z.literal('')),
  tags: z.string().optional(),
});

export type SeriesFormData = z.infer<typeof seriesSchema>;

export async function createSeries(data: SeriesFormData) {
  await ensureAdmin();
  const parsed = seriesSchema.safeParse(data);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.flatten().fieldErrors };
  }

  const slug = parsed.data.slug?.trim() || slugify(parsed.data.title);
  if (!/^[a-z0-9-]+$/.test(slug)) {
    return { ok: false, error: 'Slug không hợp lệ (chỉ chữ thường, số và dấu gạch nối)' };
  }

  try {
    await prisma.blogSeries.create({
      data: {
        title: parsed.data.title,
        slug,
        description: parsed.data.description,
        coverUrl: parsed.data.coverUrl || null,
        tags: parsed.data.tags?.trim() || null,
      },
    });

    updateTag('series');
    updateTag('blogs');
    revalidatePath('/nhatphanhk102/blogs/series');
    revalidatePath('/blog');
    revalidatePath('/blog/series');
    revalidatePath('/sitemap.xml');
    return { ok: true };
  } catch (error: unknown) {
    console.error('Error creating series:', error);
    const err = error as { code?: string; message?: string };
    if (err?.code === 'P2002') {
      return { ok: false, error: 'Series slug must be unique' };
    }
    return { ok: false, error: err?.message || 'Failed to create series' };
  }
}

export async function updateSeries(id: string, data: SeriesFormData) {
  await ensureAdmin();
  const parsed = seriesSchema.safeParse(data);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.flatten().fieldErrors };
  }

  const slug = parsed.data.slug?.trim() || slugify(parsed.data.title);
  if (!/^[a-z0-9-]+$/.test(slug)) {
    return { ok: false, error: 'Slug không hợp lệ (chỉ chữ thường, số và dấu gạch nối)' };
  }

  try {
    const previous = await prisma.blogSeries.findUnique({ where: { id }, select: { slug: true } });
    await prisma.blogSeries.update({
      where: { id },
      data: {
        title: parsed.data.title,
        slug,
        description: parsed.data.description,
        coverUrl: parsed.data.coverUrl || null,
        tags: parsed.data.tags?.trim() || null,
      },
    });

    updateTag('series');
    updateTag('blogs');
    revalidatePath('/nhatphanhk102/blogs/series');
    revalidatePath('/blog');
    revalidatePath('/blog/series');
    revalidatePath('/sitemap.xml');
    revalidatePath(`/blog/series/${slug}`);
    if (previous?.slug && previous.slug !== slug) revalidatePath(`/blog/series/${previous.slug}`);
    return { ok: true };
  } catch (error: unknown) {
    console.error('Error updating series:', error);
    const err = error as { code?: string; message?: string };
    if (err?.code === 'P2002') {
      return { ok: false, error: 'Series slug must be unique' };
    }
    return { ok: false, error: err?.message || 'Failed to update series' };
  }
}

export async function deleteSeries(id: string) {
  await ensureAdmin();
  try {
    const existing = await prisma.blogSeries.findUnique({ where: { id }, select: { slug: true } });
    // Unlink blogs first
    await prisma.blog.updateMany({
      where: { seriesId: id },
      data: { seriesId: null, seriesOrder: null },
    });

    await prisma.blogSeries.delete({
      where: { id },
    });

    updateTag('series');
    updateTag('blogs');
    revalidatePath('/nhatphanhk102/blogs/series');
    revalidatePath('/blog');
    revalidatePath('/blog/series');
    revalidatePath('/sitemap.xml');
    if (existing?.slug) revalidatePath(`/blog/series/${existing.slug}`);
    return { ok: true };
  } catch (error) {
    console.error('Error deleting series:', error);
    return { ok: false, error: 'Failed to delete series' };
  }
}

export async function getAllSeries() {
  await ensureAdmin();
  try {
    return await prisma.blogSeries.findMany({
      orderBy: { createdAt: 'desc' },
      include: {
        _count: {
          select: { blogs: true },
        },
        blogs: {
          select: {
            id: true,
            title: true,
            slug: true,
            seriesOrder: true,
            createdAt: true,
          },
          orderBy: [
            { seriesOrder: { sort: 'asc', nulls: 'last' } },
            { createdAt: 'asc' },
          ],
        },
      },
    });
  } catch (error) {
    console.error('Error fetching all series:', error);
    return [];
  }
}

export async function getPublicSeries(locale: 'vi' | 'en' = 'en') {
  return unstable_cache(
    async () => {
      try {
        const seriesList = await prisma.blogSeries.findMany({
          where: { blogs: { some: { status: 'PUBLISHED' } } },
          orderBy: { createdAt: 'desc' },
          include: {
            blogs: {
              where: { status: 'PUBLISHED' },
              select: { id: true, title: true, slug: true, seriesOrder: true },
              orderBy: [
                { seriesOrder: { sort: 'asc', nulls: 'last' } },
                { publishedAt: { sort: 'asc', nulls: 'last' } },
                { createdAt: 'asc' },
              ],
            },
          },
        });

        const { getBatchEntityTranslationsFromDb } = await import('@/lib/gemini-translate');
        const translationMap = await getBatchEntityTranslationsFromDb(
          'series',
          seriesList.map(s => s.id),
          'en'
        );

        const isEn = locale === 'en';
        return seriesList.map(s => {
          const trans = translationMap.get(s.id);
          return {
            ...s,
            title: isEn && trans?.title ? trans.title : s.title,
            description: isEn && trans?.description !== undefined ? trans.description : s.description,
            translations: trans ? {
              en: {
                title: trans.title || undefined,
                description: trans.description ?? undefined,
              },
            } : undefined,
          };
        });
      } catch (error) {
        console.error('Error fetching public series:', error);
        return [];
      }
    },
    [`public-series-${locale}`],
    { revalidate: 3600, tags: ['series'] }
  )();
}

export async function getSeriesForBlog(blogId: string, locale: 'vi' | 'en' = 'en') {
  return unstable_cache(
    async () => {
      try {
        const blog = await prisma.blog.findUnique({
          where: { id: blogId },
          select: {
            seriesId: true,
            seriesOrder: true,
            series: {
              include: {
                blogs: {
                  where: { status: 'PUBLISHED' },
                  select: {
                    id: true,
                    title: true,
                    slug: true,
                    seriesOrder: true,
                    publishedAt: true,
                  },
                  orderBy: [
                    { seriesOrder: { sort: 'asc', nulls: 'last' } },
                    { publishedAt: { sort: 'asc', nulls: 'last' } },
                    { createdAt: 'asc' },
                  ],
                },
              },
            },
          },
        });

        if (!blog?.series) return null;

        let seriesTitle = blog.series.title;
        if (locale === 'en' && blog.seriesId) {
          const { getEntityTranslationFromDb } = await import('@/lib/gemini-translate');
          const trans = await getEntityTranslationFromDb('series', blog.seriesId, 'en');
          if (trans?.title) {
            seriesTitle = trans.title;
          }
        }

        return {
          seriesTitle,
          seriesSlug: blog.series.slug,
          currentBlogId: blogId,
          currentIndex: blog.series.blogs.findIndex(b => b.id === blogId),
          totalParts: blog.series.blogs.length,
          posts: blog.series.blogs.map(b => ({
            ...b,
            publishedAt: b.publishedAt ? b.publishedAt.toISOString() : null,
          })),
        };
      } catch (error) {
        console.error('Error getting series for blog:', error);
        return null;
      }
    },
    [`series-for-blog-${blogId}-${locale}`],
    { revalidate: 3600, tags: ['series', `series-blog-${blogId}`] }
  )();
}

export async function getPublicSeriesBySlug(slug: string, locale: 'vi' | 'en' = 'en') {
  return unstable_cache(
    async () => {
      try {
        const series = await prisma.blogSeries.findUnique({
          where: { slug },
          include: {
            blogs: {
              where: { status: 'PUBLISHED' },
              orderBy: [
                { seriesOrder: { sort: 'asc', nulls: 'last' } },
                { publishedAt: { sort: 'asc', nulls: 'last' } },
                { createdAt: 'asc' },
              ],
              include: {
                tags: { include: { tag: true } },
              },
            },
          },
        });

        if (!series?.blogs.length) return null;

        const { getEntityTranslationFromDb, getBatchEntityTranslationsFromDb } = await import('@/lib/gemini-translate');
        const trans = await getEntityTranslationFromDb('series', series.id, 'en');

        const isEn = locale === 'en';
        const blogTranslations = isEn
          ? await getBatchEntityTranslationsFromDb('blog', series.blogs.map(blog => blog.id), 'en')
          : undefined;
        const title = isEn && trans?.title ? trans.title : series.title;
        const description = isEn && trans?.description !== undefined ? trans.description : series.description;

        return {
          id: series.id,
          title,
          slug: series.slug,
          description,
          coverUrl: series.coverUrl,
          createdAt: series.createdAt.toISOString(),
          updatedAt: series.updatedAt.toISOString(),
          translations: trans ? {
            en: {
              title: trans.title || undefined,
              description: trans.description ?? undefined,
            },
          } : undefined,
          blogs: series.blogs.map(b => ({
            id: b.id,
            title: blogTranslations?.get(b.id)?.title || b.title,
            slug: b.slug,
            excerpt: blogTranslations?.get(b.id)?.excerpt || b.excerpt || '',
            seriesOrder: b.seriesOrder ?? 0,
            publishedAt: (b.publishedAt || b.createdAt).toISOString(),
            readTime: estimateReadMinutes(b.content),
            tags: b.tags.map(t => t.tag.name),
            thumbnailUrl: b.thumbnailUrl || undefined,
          })),
        };
      } catch (error) {
        console.error('Error fetching series by slug:', error);
        return null;
      }
    },
    [`public-series-slug-${slug}-${locale}`],
    { revalidate: 3600, tags: ['blogs', 'series', `series-slug-${slug}`] }
  )();
}

/** Action to preview/translate a series using Gemini AI */
export async function previewTranslateSeriesAction(
  seriesId: string,
  targetLocale: 'vi' | 'en' = 'en',
  currentContent?: { title: string; description?: string | null },
  customApiKey?: string
): Promise<{ ok: boolean; data?: { title: string; description: string }; error?: string }> {
  await ensureAdmin();
  try {
    let sourceData = currentContent;
    if (!sourceData || !sourceData.title) {
      const series = await prisma.blogSeries.findUnique({
        where: { id: seriesId },
        select: { title: true, description: true },
      });
      if (!series) {
        return { ok: false, error: 'Series not found' };
      }
      sourceData = series;
    }

    const { generateSeriesTranslationWithDetails } = await import('@/lib/gemini-translate');
    const result = await generateSeriesTranslationWithDetails(sourceData, targetLocale, customApiKey);

    if (!result.ok || !result.data) {
      return { ok: false, error: result.error || 'Series translation failed' };
    }

    return { ok: true, data: result.data };
  } catch (error: any) {
    console.error('previewTranslateSeriesAction error:', error);
    return { ok: false, error: error?.message || 'Error translating series' };
  }
}

/** Action to save series translation to PostgreSQL DB */
export async function saveSeriesTranslationAction(
  seriesId: string,
  data: { title: string; description?: string },
  targetLocale: 'vi' | 'en' = 'en'
): Promise<{ ok: boolean; error?: string }> {
  await ensureAdmin();
  try {
    const { saveEntityTranslationToDb } = await import('@/lib/gemini-translate');
    const success = await saveEntityTranslationToDb('series', seriesId, data, targetLocale);
    if (!success) {
      return { ok: false, error: 'Failed to save series translation' };
    }

    updateTag('series');
    updateTag('blogs');
    revalidatePath('/blog/series');
    revalidatePath('/sitemap.xml');
    revalidatePath('/nhatphanhk102/blogs/series');
    return { ok: true };
  } catch (error) {
    console.error('saveSeriesTranslationAction error:', error);
    return { ok: false, error: 'Failed to save series translation' };
  }
}

/** Get all saved translations for a series */
export async function getSeriesTranslations(seriesId: string) {
  await ensureAdmin();
  try {
    return await prisma.contentTranslation.findMany({
      where: { entityType: 'series', entityId: seriesId },
    });
  } catch (err) {
    console.error('getSeriesTranslations error:', err);
    return [];
  }
}


