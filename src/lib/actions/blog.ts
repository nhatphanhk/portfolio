'use server';


import { revalidatePath, updateTag, unstable_cache } from 'next/cache';
import { prisma, prismaErrorMessage } from '@/lib/db';
import type { Prisma } from '@/generated/prisma/client';
import { z } from 'zod';
import { ensureAdmin } from '@/lib/auth-utils';
import { smartReorderSeriesBlogs, compactSeriesOrders } from '@/lib/series-order';
import { slugifyTag } from '@/lib/utils';
import { estimateReadMinutes } from '@/lib/blog-utils';
import { sanitizeRichHtml } from '@/lib/sanitize-html';

const blogSchema = z.object({
  title: z.string().min(3).max(255),
  slug: z
    .string()
    .min(3)
    .max(255)
    .regex(
      /^[a-z0-9-]+$/,
      'Slug must be lowercase letters, numbers, and hyphens only'
    ),
  excerpt: z.string().max(500).optional(),
  content: z.string().default(''),
  thumbnailUrl: z.string().url().optional().or(z.literal('')),
  status: z.enum(['DRAFT', 'PUBLISHED', 'ARCHIVED']),
  tags: z.string().optional(), // comma-separated tag names
  seriesId: z.string().optional().nullable(),
  seriesOrder: z.coerce.number().optional().nullable(),
});

export type BlogFormData = z.infer<typeof blogSchema>;

// Hardcoded author ID — in production, get from session
const ADMIN_AUTHOR_ID = 'admin-seed';

/** Ensure a seed admin user exists for blog/project authorship */
async function ensureAdminUser(): Promise<string> {
  const existing = await prisma.user.findFirst({
    where: { role: 'ADMIN' },
    select: { id: true },
  });
  if (existing) return existing.id;

  const created = await prisma.user.create({
    data: {
      id: ADMIN_AUTHOR_ID,
      email: process.env.ADMIN_EMAIL ?? 'admin@portfolio.dev',
      password: '',
      name: 'Administrator',
      role: 'ADMIN',
    },
  });
  return created.id;
}

/** Get or create tags by name, return their IDs */
async function syncTags(db: Prisma.TransactionClient, tagNames: string[]): Promise<string[]> {
  const tags = new Map<string, string>();
  for (const value of tagNames) {
    const name = value.trim();
    const slug = slugifyTag(name);
    if (slug && !tags.has(slug)) tags.set(slug, name);
  }
  if (!tags.size) return [];
  await db.tag.createMany({ data: [...tags].map(([slug, name]) => ({ slug, name })), skipDuplicates: true });
  const rows = await db.tag.findMany({ where: { slug: { in: [...tags.keys()] } }, select: { id: true } });
  return rows.map(row => row.id);
}

export async function createBlog(formData: BlogFormData) {
  await ensureAdmin();
  const parsed = blogSchema.safeParse(formData);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.flatten().fieldErrors };
  }

  try {
    const { tags, thumbnailUrl, seriesId, seriesOrder, ...rest } = parsed.data;
    rest.content = await sanitizeRichHtml(rest.content);
    const authorId = await ensureAdminUser();
    const tagNames = tags
      ? tags
          .split(',')
          .map(t => t.trim())
          .filter(Boolean)
      : [];
    const newBlog = await prisma.$transaction(async tx => {
      const tagIds = await syncTags(tx, tagNames);

      const parsedSeriesOrder =
        seriesOrder != null && Number(seriesOrder) > 0 ? Number(seriesOrder) : null;
      const targetSeriesId = seriesId || null;

      const newBlog = await tx.blog.create({
        data: {
          ...rest,
          seriesId: targetSeriesId,
          seriesOrder: parsedSeriesOrder,
          thumbnailUrl: thumbnailUrl || undefined,
          authorId,
          publishedAt: rest.status === 'PUBLISHED' ? new Date() : undefined,
          tags: {
            createMany: { data: tagIds.map(tagId => ({ tagId })), skipDuplicates: true },
          },
        },
      });

      if (targetSeriesId) {
        await smartReorderSeriesBlogs(tx, {
          seriesId: targetSeriesId,
          targetBlogId: newBlog.id,
          desiredOrder: parsedSeriesOrder,
        });
      }
      return newBlog;
    }, { isolationLevel: 'Serializable' });

    updateTag('blogs');
    updateTag('series');
    revalidatePath('/nhatphanhk102/blogs');
    revalidatePath('/blog');
    revalidatePath('/blog/series');
    revalidatePath('/blog/series/[slug]', 'page');
    revalidatePath('/sitemap.xml');
    revalidatePath('/journey');
    revalidatePath('/');
    return { ok: true, id: newBlog.id };
  } catch (err) {
    console.error('Error creating blog:', err);
    return { ok: false, error: prismaErrorMessage(err, 'Không thể tạo bài viết.') };
  }
}

export async function updateBlog(id: string, formData: BlogFormData) {
  await ensureAdmin();
  const parsed = blogSchema.safeParse(formData);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.flatten().fieldErrors };
  }

  try {
    const { tags, thumbnailUrl, seriesId, seriesOrder, ...rest } = parsed.data;
    rest.content = await sanitizeRichHtml(rest.content);
    const tagNames = tags
      ? tags
          .split(',')
          .map(t => t.trim())
          .filter(Boolean)
      : [];
    const oldBlog = await prisma.$transaction(async tx => {
      const tagIds = await syncTags(tx, tagNames);

      const oldBlog = await tx.blog.findUnique({
        where: { id },
        select: { seriesId: true, seriesOrder: true, slug: true, publishedAt: true },
      });

      const parsedSeriesOrder =
        seriesOrder != null && Number(seriesOrder) > 0 ? Number(seriesOrder) : null;
      const targetSeriesId = seriesId || null;

      await tx.blog.update({
        where: { id },
        data: {
          ...rest,
          seriesId: targetSeriesId,
          seriesOrder: parsedSeriesOrder,
          thumbnailUrl: thumbnailUrl || null,
          // First publish stamps the date; unpublish/republish keeps it so ordering and the
          // sitemap do not jump around.
          publishedAt: rest.status === 'PUBLISHED' ? (oldBlog?.publishedAt ?? new Date()) : undefined,
          tags: {
            deleteMany: {},
            createMany: { data: tagIds.map(tagId => ({ tagId })), skipDuplicates: true },
          },
        },
      });

      // Smart series insertion & reordering
      if (targetSeriesId || oldBlog?.seriesId) {
        await smartReorderSeriesBlogs(tx, {
          seriesId: targetSeriesId,
          targetBlogId: id,
          desiredOrder: parsedSeriesOrder,
          previousSeriesId: oldBlog?.seriesId,
        });
      }
      return oldBlog;
    }, { isolationLevel: 'Serializable' });

    updateTag('blogs');
    updateTag('series');
    revalidatePath('/nhatphanhk102/blogs');
    revalidatePath('/blog');
    revalidatePath('/blog/series');
    revalidatePath('/blog/series/[slug]', 'page');
    revalidatePath(`/blog/${rest.slug}`);
    if (oldBlog?.slug && oldBlog.slug !== rest.slug) revalidatePath(`/blog/${oldBlog.slug}`);
    revalidatePath('/sitemap.xml');
    revalidatePath('/journey');
    revalidatePath('/');
    return { ok: true };
  } catch (err) {
    console.error('Error updating blog:', err);
    return { ok: false, error: prismaErrorMessage(err, 'Không thể lưu bài viết.') };
  }
}

export async function deleteBlog(id: string) {
  try {
    await ensureAdmin();
    const blog = await prisma.$transaction(async tx => {
      const blog = await tx.blog.findUnique({ where: { id }, select: { slug: true, seriesId: true } });
      await tx.contentTranslation.deleteMany({ where: { entityType: 'blog', entityId: id } });
      await tx.blog.deleteMany({ where: { id } });
      if (blog?.seriesId) await compactSeriesOrders(tx, blog.seriesId, id);
      return blog;
    }, { isolationLevel: 'Serializable' });
    updateTag('blogs');
    updateTag('series');
    revalidatePath('/nhatphanhk102/blogs');
    revalidatePath('/blog');
    revalidatePath('/blog/series');
    revalidatePath('/blog/series/[slug]', 'page');
    if (blog) revalidatePath(`/blog/${blog.slug}`);
    revalidatePath('/sitemap.xml');
    revalidatePath('/journey');
    revalidatePath('/');
    return { ok: true };
  } catch (error) {
    console.error('Error deleting blog:', error);
    return { ok: false, error: 'Failed to delete blog' };
  }
}

export async function getAllBlogsFromDb() {
  await ensureAdmin();
  try {
    return await prisma.blog.findMany({
      orderBy: { createdAt: 'desc' },
      include: {
        tags: { include: { tag: true } },
        author: { select: { name: true } },
        series: { select: { id: true, title: true, slug: true } },
      },
    });
  } catch (error) {
    console.error('Error fetching blogs from db:', error);
    return [];
  }
}

export async function getPublicBlogs(locale: 'vi' | 'en' = 'en') {
  return unstable_cache(
    async () => {
      try {
        const blogs = await prisma.blog.findMany({
          where: { status: 'PUBLISHED' },
          orderBy: { publishedAt: 'desc' },
          include: {
            tags: { include: { tag: true } },
            series: { select: { id: true, title: true, slug: true } },
          },
        });

        let translationMap = new Map<string, any>();
        if (locale === 'en') {
          const { getBatchEntityTranslationsFromDb } = await import('@/lib/gemini-translate');
          translationMap = await getBatchEntityTranslationsFromDb(
            'blog',
            blogs.map(b => b.id),
            'en'
          );
        }

        return blogs.map(b => {
          const trans = translationMap.get(b.id);
          const isEn = locale === 'en';
          return {
            id: b.id,
            title: isEn && trans?.title ? trans.title : b.title,
            slug: b.slug,
            excerpt: isEn && trans?.excerpt !== undefined ? trans.excerpt : (b.excerpt || ''),
            publishedAt: (b.publishedAt || b.createdAt).toISOString(),
            updatedAt: b.updatedAt.toISOString(),
            readTime: estimateReadMinutes(b.content),
            tags: b.tags.map(t => t.tag.name),
            thumbnailUrl: b.thumbnailUrl || undefined,
            status: b.status,
            seriesId: b.seriesId || undefined,
            seriesOrder: b.seriesOrder ?? 0,
            series: b.series ? { id: b.series.id, title: b.series.title, slug: b.series.slug } : undefined,
          };
        });
      } catch (error) {
        console.error('Error fetching public blogs from db:', error);
        return [];
      }
    },
    ['public-blogs', locale],
    { revalidate: 3600, tags: ['blogs'] }
  )();
}

export const getPublicBlogBySlug = async (slug: string, locale: 'vi' | 'en' = 'en') => {
  return unstable_cache(
    async () => {
      try {
        const b = await prisma.blog.findUnique({
          where: { slug },
          include: {
            tags: { include: { tag: true } },
            series: { select: { id: true, title: true, slug: true } },
          },
        });
        if (!b || b.status !== 'PUBLISHED') return null;

        // Posts are authored in Vietnamese; apply the stored English translation when asked.
        const isEn = locale === 'en';
        const translation = await prisma.contentTranslation.findUnique({
          where: { entityType_entityId_locale: { entityType: 'blog', entityId: b.id, locale: 'en' } },
          select: { title: true, excerpt: true, ...(isEn ? { content: true } : {}) },
        });
        const trans = isEn ? translation : null;

        return {
          id: b.id,
          hasEnglishTranslation: Boolean(translation),
          title: isEn && trans?.title ? trans.title : b.title,
          slug: b.slug,
          excerpt: isEn && trans?.excerpt ? trans.excerpt : (b.excerpt || ''),
          content: isEn && trans?.content ? trans.content : b.content,
          publishedAt: (b.publishedAt || b.createdAt).toISOString(),
          updatedAt: b.updatedAt.toISOString(),
          readTime: estimateReadMinutes(b.content),
          tags: b.tags.map(t => t.tag.name),
          thumbnailUrl: b.thumbnailUrl || undefined,
          status: b.status,
          seriesId: b.seriesId || undefined,
          seriesOrder: b.seriesOrder ?? 0,
          series: b.series ? { id: b.series.id, title: b.series.title, slug: b.series.slug } : undefined,
        };
      } catch (error) {
        console.error('Error fetching blog by slug from db:', error);
        return null;
      }
    },
    ['public-blog-slug', slug, locale],
    { revalidate: 3600, tags: ['blogs', `blog-${slug}`] }
  )();
};

/** Load a single blog by id for the full-page editor (admin only) */
export async function getBlogById(id: string) {
  await ensureAdmin();
  return prisma.blog.findUnique({
    where: { id },
    include: {
      tags: { include: { tag: true } },
      series: { select: { id: true, title: true } },
    },
  });
}

/** Action to translate a blog post using Gemini AI and return translated content for preview */
export async function previewTranslateBlogAction(
  blogId: string,
  targetLocale: 'vi' | 'en' = 'vi',
  currentContent?: { title: string; excerpt?: string | null; content: string },
  customApiKey?: string
): Promise<{ ok: boolean; data?: { title: string; excerpt: string; content: string }; error?: string }> {
  await ensureAdmin();
  try {
    let sourceData = currentContent;
    if (!sourceData || !sourceData.title) {
      const blog = await prisma.blog.findUnique({
        where: { id: blogId },
        select: { title: true, excerpt: true, content: true },
      });
      if (!blog) {
        return { ok: false, error: 'Blog not found' };
      }
      sourceData = blog;
    }

    const { generateBlogTranslationWithDetails } = await import('@/lib/gemini-translate');
    const result = await generateBlogTranslationWithDetails(sourceData, targetLocale, customApiKey);

    if (!result.ok || !result.data) {
      return { ok: false, error: result.error || 'AI translation failed' };
    }

    return { ok: true, data: result.data };
  } catch (error: any) {
    console.error('previewTranslateBlogAction error:', error);
    return { ok: false, error: error?.message || 'Error during translation' };
  }
}

/** Action to save an approved translation to PostgreSQL DB */
export async function saveBlogTranslationAction(
  blogId: string,
  data: { title: string; excerpt: string; content: string },
  targetLocale: 'vi' | 'en' = 'vi'
): Promise<{ ok: boolean; error?: string }> {
  await ensureAdmin();
  try {
    const { saveBlogTranslationToDb } = await import('@/lib/gemini-translate');
    const success = await saveBlogTranslationToDb(blogId, data, targetLocale);
    if (!success) {
      return { ok: false, error: 'Failed to save translation to database' };
    }

    const saved = await prisma.blog.findUnique({ where: { id: blogId }, select: { slug: true } });
    updateTag('blogs');
    updateTag('series');
    revalidatePath('/blog');
    revalidatePath('/sitemap.xml');
    revalidatePath('/');
    if (saved?.slug) revalidatePath(`/blog/${saved.slug}`);
    revalidatePath(`/nhatphanhk102/blogs/editor/${blogId}`);
    return { ok: true };
  } catch (error) {
    console.error('saveBlogTranslationAction error:', error);
    return { ok: false, error: 'Failed to save translation' };
  }
}

/** Get all saved translations for a blog */
export async function getBlogTranslations(blogId: string) {
  await ensureAdmin();
  try {
    return await prisma.contentTranslation.findMany({
      where: { entityType: 'blog', entityId: blogId },
    });
  } catch (err) {
    console.error('getBlogTranslations error:', err);
    return [];
  }
}

export async function publishSelectedBlogs(ids: string[]) {
  await ensureAdmin();
  const parsed = z.string().min(1).array().nonempty().safeParse(ids);
  if (!parsed.success) return { ok: false };
  await prisma.$transaction([
    prisma.blog.updateMany({
      where: { id: { in: parsed.data }, publishedAt: null },
      data: { status: 'PUBLISHED', publishedAt: new Date() },
    }),
    prisma.blog.updateMany({ where: { id: { in: parsed.data } }, data: { status: 'PUBLISHED' } }),
  ]);
  updateTag('blogs');
  updateTag('series');
  revalidatePath('/nhatphanhk102', 'layout');
  revalidatePath('/sitemap.xml');
  revalidatePath('/journey');
  revalidatePath('/blog', 'layout');
  return { ok: true };
}
