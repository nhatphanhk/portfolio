'use server';


import { revalidatePath, updateTag, unstable_cache } from 'next/cache';
import { prisma, prismaErrorMessage } from '@/lib/db';
import { z } from 'zod';
import { ensureAdmin } from '@/lib/auth-utils';
import { slugifyTag } from '@/lib/utils';
import { sanitizeRichHtml } from '@/lib/sanitize-html';

const projectSchema = z.object({
  title: z.string().min(3).max(255),
  slug: z
    .string()
    .min(3)
    .max(255)
    .regex(
      /^[a-z0-9-]+$/,
      'Slug must be lowercase letters, numbers, and hyphens only'
    ),
  description: z.string().max(1000).optional(),
  content: z.string().optional(),
  thumbnailUrl: z.string().url().optional().or(z.literal('')),
  demoUrl: z.string().url().optional().or(z.literal('')),
  repoUrl: z.string().url().optional().or(z.literal('')),
  status: z.enum(['DRAFT', 'PUBLISHED', 'ARCHIVED']),
  featured: z.boolean().default(false),
  tags: z.string().optional(), // comma-separated tag names
});

export type ProjectFormData = z.infer<typeof projectSchema>;

async function ensureAdminUser(): Promise<string> {
  const existing = await prisma.user.findFirst({
    where: { role: 'ADMIN' },
    select: { id: true },
  });
  if (existing) return existing.id;

  const created = await prisma.user.create({
    data: {
      id: 'admin-seed',
      email: process.env.ADMIN_EMAIL ?? 'admin@portfolio.dev',
      password: '',
      name: 'Administrator',
      role: 'ADMIN',
    },
  });
  return created.id;
}

async function syncTags(tagNames: string[]): Promise<string[]> {
  const tags = new Map<string, string>();
  for (const value of tagNames) {
    const name = value.trim();
    const slug = slugifyTag(name);
    if (slug && !tags.has(slug)) tags.set(slug, name);
  }
  if (!tags.size) return [];
  await prisma.tag.createMany({ data: [...tags].map(([slug, name]) => ({ slug, name })), skipDuplicates: true });
  const rows = await prisma.tag.findMany({ where: { slug: { in: [...tags.keys()] } }, select: { id: true } });
  return rows.map(row => row.id);
}

export async function createProject(formData: ProjectFormData) {
  await ensureAdmin();
  const parsed = projectSchema.safeParse(formData);
  if (!parsed.success)
    return { ok: false, error: parsed.error.flatten().fieldErrors };

  try {
    const { tags, thumbnailUrl, demoUrl, repoUrl, ...rest } = parsed.data;
    rest.content = await sanitizeRichHtml(rest.content);
    const authorId = await ensureAdminUser();
    const tagIds = await syncTags(tags ? tags.split(',') : []);

    await prisma.project.create({
      data: {
        ...rest,
        thumbnailUrl: thumbnailUrl || undefined,
        demoUrl: demoUrl || undefined,
        repoUrl: repoUrl || undefined,
        authorId,
        publishedAt: rest.status === 'PUBLISHED' ? new Date() : undefined,
        tags: { createMany: { data: tagIds.map(tagId => ({ tagId })), skipDuplicates: true } },
      },
    });

    updateTag('projects');
    revalidatePath('/nhatphanhk102/projects');
    revalidatePath('/project');
    revalidatePath('/sitemap.xml');
    revalidatePath('/journey');
    revalidatePath('/');
    return { ok: true };
  } catch (err) {
    console.error('Error creating project:', err);
    return { ok: false, error: prismaErrorMessage(err, 'Không thể tạo dự án.') };
  }
}

export async function updateProject(id: string, formData: ProjectFormData) {
  await ensureAdmin();
  const parsed = projectSchema.safeParse(formData);
  if (!parsed.success)
    return { ok: false, error: parsed.error.flatten().fieldErrors };

  try {
    const { tags, thumbnailUrl, demoUrl, repoUrl, ...rest } = parsed.data;
    rest.content = await sanitizeRichHtml(rest.content);
    const tagIds = await syncTags(tags ? tags.split(',') : []);

    const previous = await prisma.project.findUnique({ where: { id }, select: { slug: true, publishedAt: true } });
    await prisma.project.update({
      where: { id },
      data: {
        ...rest,
        thumbnailUrl: thumbnailUrl || null,
        demoUrl: demoUrl || null,
        repoUrl: repoUrl || null,
        // Stamp the first publish; keep the date on later edits/unpublish
        publishedAt: rest.status === 'PUBLISHED' ? (previous?.publishedAt ?? new Date()) : undefined,
        tags: { deleteMany: {}, createMany: { data: tagIds.map(tagId => ({ tagId })), skipDuplicates: true } },
      },
    });

    updateTag('projects');
    revalidatePath('/nhatphanhk102/projects');
    revalidatePath('/project');
    revalidatePath(`/project/${rest.slug}`);
    if (previous?.slug && previous.slug !== rest.slug) revalidatePath(`/project/${previous.slug}`);
    revalidatePath('/sitemap.xml');
    revalidatePath('/journey');
    revalidatePath('/');
    return { ok: true };
  } catch (err) {
    console.error('Error updating project:', err);
    return { ok: false, error: prismaErrorMessage(err, 'Không thể lưu dự án.') };
  }
}

export async function deleteProject(id: string) {
  try {
    await ensureAdmin();
    const project = await prisma.$transaction(async tx => {
      const project = await tx.project.findUnique({ where: { id }, select: { slug: true } });
      await tx.contentTranslation.deleteMany({ where: { entityType: 'project', entityId: id } });
      await tx.project.deleteMany({ where: { id } });
      return project;
    });
    updateTag('projects');
    revalidatePath('/nhatphanhk102/projects');
    revalidatePath('/project');
    if (project) revalidatePath(`/project/${project.slug}`);
    revalidatePath('/sitemap.xml');
    revalidatePath('/journey');
    revalidatePath('/');
    return { ok: true };
  } catch (error) {
    console.error('Error deleting project:', error);
    return { ok: false, error: 'Failed to delete project' };
  }
}

export async function getAllProjectsFromDb() {
  await ensureAdmin();
  try {
    return await prisma.project.findMany({
      orderBy: { createdAt: 'desc' },
      include: {
        tags: { include: { tag: true } },
      },
    });
  } catch (error) {
    console.error('Error fetching projects from db:', error);
    return [];
  }
}

export async function getPublicProjects(locale: 'vi' | 'en' = 'en') {
  return unstable_cache(
    async () => {
      try {
        const projects = await prisma.project.findMany({
          where: { status: 'PUBLISHED' },
          orderBy: [{ featured: 'desc' }, { publishedAt: 'desc' }, { id: 'asc' }],
          omit: { content: true },
          include: { tags: { include: { tag: true } } },
        });

        const { getBatchEntityTranslationsFromDb } = await import('@/lib/gemini-translate');
        const translationMap = await getBatchEntityTranslationsFromDb(
          'project',
          projects.map(p => p.id),
          'en'
        );

        return projects.map(p => {
          const trans = translationMap.get(p.id);
          const isEn = locale === 'en';
          return {
            id: p.id,
            title: isEn && trans?.title ? trans.title : p.title,
            slug: p.slug,
            description: isEn && trans?.description !== undefined ? trans.description : p.description,
            thumbnailUrl: p.thumbnailUrl || undefined,
            demoUrl: p.demoUrl || undefined,
            repoUrl: p.repoUrl || undefined,
            status: p.status === 'PUBLISHED' ? 'active' : 'archived',
            featured: p.featured,
            technologies: p.tags.map(t => t.tag.name),
            publishedAt: (p.publishedAt ?? p.createdAt).toISOString(),
            updatedAt: p.updatedAt.toISOString(),
            translations: trans ? {
              en: {
                title: trans.title || undefined,
                description: trans.description ?? undefined,
              },
            } : undefined,
          };
        });
      } catch (error) {
        console.error('Error fetching public projects from db:', error);
        return [];
      }
    },
    ['public-projects', locale],
    { revalidate: 3600, tags: ['projects'] }
  )();
}

export const getPublicProjectBySlug = async (slug: string, locale: 'vi' | 'en' = 'en') => {
  return unstable_cache(
    async () => {
      try {
        const p = await prisma.project.findUnique({
          where: { slug },
          include: {
            tags: { include: { tag: true } },
            images: { orderBy: { order: 'asc' }, select: { id: true, url: true, alt: true } },
          },
        });
        if (!p || p.status !== 'PUBLISHED') return null;

        const { getEntityTranslationFromDb } = await import('@/lib/gemini-translate');
        const trans = await getEntityTranslationFromDb('project', p.id, 'en');

        const isEn = locale === 'en';
        return {
          id: p.id,
          title: isEn && trans?.title ? trans.title : p.title,
          slug: p.slug,
          description: isEn && trans?.description !== undefined ? trans.description : p.description,
          content: isEn && trans?.content ? trans.content : p.content ?? '',
          thumbnailUrl: p.thumbnailUrl || undefined,
          images: p.images,
          demoUrl: p.demoUrl || undefined,
          repoUrl: p.repoUrl || undefined,
          status: p.status === 'PUBLISHED' ? 'active' : 'archived',
          featured: p.featured,
          technologies: p.tags.map(t => t.tag.name),
          publishedAt: (p.publishedAt ?? p.createdAt).toISOString(),
          updatedAt: p.updatedAt.toISOString(),
          translations: trans ? {
            en: {
              title: trans.title || undefined,
              description: trans.description ?? undefined,
              content: trans.content ?? undefined,
            },
          } : undefined,
        };
      } catch (error) {
        console.error('Error fetching project by slug from db:', error);
        return null;
      }
    },
    ['public-project-slug', slug, locale],
    { revalidate: 3600, tags: ['projects', `project-${slug}`] }
  )();
};

/** Action to preview/translate a project using Gemini AI */
export async function previewTranslateProjectAction(
  projectId: string,
  targetLocale: 'vi' | 'en' = 'en',
  currentContent?: { title: string; description?: string | null; content?: string | null },
  customApiKey?: string
): Promise<{ ok: boolean; data?: { title: string; description: string; content: string }; error?: string }> {
  await ensureAdmin();
  try {
    let sourceData = currentContent;
    if (!sourceData || !sourceData.title) {
      const proj = await prisma.project.findUnique({
        where: { id: projectId },
        select: { title: true, description: true, content: true },
      });
      if (!proj) {
        return { ok: false, error: 'Project not found' };
      }
      sourceData = proj;
    }

    const { generateProjectTranslationWithDetails } = await import('@/lib/gemini-translate');
    const result = await generateProjectTranslationWithDetails(sourceData, targetLocale, customApiKey);

    if (!result.ok || !result.data) {
      return { ok: false, error: result.error || 'Project translation failed' };
    }

    return { ok: true, data: result.data };
  } catch (error: any) {
    console.error('previewTranslateProjectAction error:', error);
    return { ok: false, error: error?.message || 'Error translating project' };
  }
}

/** Action to save project translation to PostgreSQL DB */
export async function saveProjectTranslationAction(
  projectId: string,
  data: { title: string; description?: string; content?: string },
  targetLocale: 'vi' | 'en' = 'en'
): Promise<{ ok: boolean; error?: string }> {
  await ensureAdmin();
  try {
    const { saveEntityTranslationToDb } = await import('@/lib/gemini-translate');
    const success = await saveEntityTranslationToDb('project', projectId, data, targetLocale);
    if (!success) {
      return { ok: false, error: 'Failed to save project translation' };
    }

    const saved = await prisma.project.findUnique({ where: { id: projectId }, select: { slug: true } });
    updateTag('projects');
    revalidatePath('/project');
    revalidatePath('/sitemap.xml');
    revalidatePath('/journey');
    revalidatePath('/');
    if (saved?.slug) revalidatePath(`/project/${saved.slug}`);
    revalidatePath('/nhatphanhk102/projects');
    return { ok: true };
  } catch (error) {
    console.error('saveProjectTranslationAction error:', error);
    return { ok: false, error: 'Failed to save project translation' };
  }
}

/** Get all saved translations for a project */
export async function getProjectTranslations(projectId: string) {
  await ensureAdmin();
  try {
    return await prisma.contentTranslation.findMany({
      where: { entityType: 'project', entityId: projectId },
    });
  } catch (err) {
    console.error('getProjectTranslations error:', err);
    return [];
  }
}
