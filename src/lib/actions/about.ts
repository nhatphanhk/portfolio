'use server';


import { revalidatePath, updateTag, unstable_cache } from 'next/cache';
import { prisma } from '@/lib/db';
import { z } from 'zod';
import { ensureAdmin } from '@/lib/auth-utils';
import { slugify } from '@/lib/utils';
import { SKILL_CATEGORY_VALUES, WORK_SKILL_CATEGORIES } from '@/lib/skill-constants';
import { PROFILE, EXPERIENCES } from '@/data/content';

const REVALIDATE = () => {
  updateTag('profile');
  updateTag('social-links');
  revalidatePath('/nhatphanhk102/resume');
  revalidatePath('/resume');
  revalidatePath('/contact');
  revalidatePath('/');
};

// ─── Profile ──────────────────────────────────────────────────────────────────

const profileSchema = z.object({
  name: z.string().min(1).max(255),
  handle: z.string().max(100).optional(),
  title: z.string().min(1).max(255),
  tagline: z.string().max(500).optional(),
  bio: z.string().max(3000).optional(),
  bio2: z.string().max(3000).optional(),
  careerObjective: z.string().max(2000).optional(),
  location: z.string().max(255).optional(),
  email: z.string().email().optional().or(z.literal('')),
  phone: z.string().max(50).optional(),
  resumeUrl: z.string().max(500).nullable().optional(),
  avatarUrl: z.string().max(500).nullable().optional(),
  softSkills: z.string().max(2000).optional(),
  interests: z.string().max(2000).optional(),
});

export type ProfileFormData = z.infer<typeof profileSchema>;

/** What the public site shows before the admin has saved a profile row. */
const PROFILE_FALLBACK = {
  id: null as null,
  name: PROFILE.name,
  handle: PROFILE.handle,
  title: PROFILE.title,
  tagline: PROFILE.tagline,
  bio: PROFILE.bio,
  bio2: PROFILE.bio2,
  careerObjective: null as null,
  location: PROFILE.location,
  email: PROFILE.email,
  phone: null as null,
  resumeUrl: PROFILE.resumeUrl,
  avatarUrl: PROFILE.avatarUrl,
  softSkills: null as null,
  interests: null as null,
  fromDb: false as const,
};

export const getProfile = async (locale: 'vi' | 'en' = 'en') => {
  return unstable_cache(
    async () => {
      let dbProfile = null;
      try {
        dbProfile = await prisma.profile.findFirst();
      } catch (error) {
        console.error('Error fetching profile from db:', error);
      }
      const fallback = PROFILE_FALLBACK;
      if (!dbProfile) return fallback;

      const { getEntityTranslationFromDb } = await import('@/lib/gemini-translate');
      const trans = await getEntityTranslationFromDb('profile', dbProfile.id, 'en');

      const isEn = locale === 'en';
      const title = isEn && trans?.title ? trans.title : dbProfile.title;
      const tagline = (isEn ? trans?.tagline : undefined) ?? dbProfile.tagline ?? PROFILE.tagline;
      const bio = isEn && trans?.description ? trans.description : (dbProfile.bio ?? PROFILE.bio);
      const careerObjective = isEn && trans?.content ? trans.content : dbProfile.careerObjective;
      const softSkills = isEn && trans?.excerpt ? trans.excerpt : dbProfile.softSkills;

      return {
        id: dbProfile.id,
        name: dbProfile.name,
        handle: dbProfile.handle ?? PROFILE.handle,
        title,
        tagline,
        bio,
        bio2: dbProfile.bio2 ?? PROFILE.bio2,
        careerObjective,
        location: dbProfile.location ?? PROFILE.location,
        email: dbProfile.email ?? PROFILE.email,
        phone: dbProfile.phone,
        resumeUrl: dbProfile.resumeUrl ?? PROFILE.resumeUrl,
        avatarUrl: dbProfile.avatarUrl ?? PROFILE.avatarUrl,
        softSkills,
        interests: dbProfile.interests,
        fromDb: true as const,
        translations: trans ? {
          en: {
            title: trans.title || undefined,
            tagline: trans.tagline || undefined,
            bio: trans.description || undefined,
            careerObjective: trans.content || undefined,
            softSkills: trans.excerpt || undefined,
          },
        } : undefined,
      };
    },
    ['public-profile', locale],
    { revalidate: 3600, tags: ['profile'] }
  )();
};

export async function updateProfile(formData: ProfileFormData) {
  await ensureAdmin();
  const parsed = profileSchema.safeParse(formData);
  if (!parsed.success)
    return { ok: false, error: parsed.error.flatten().fieldErrors };

  const data = {
    ...parsed.data,
    email: parsed.data.email || null,
    phone: parsed.data.phone || null,
  };

  const existing = await prisma.profile.findFirst();
  if (existing) {
    await prisma.profile.update({ where: { id: existing.id }, data });
  } else {
    await prisma.profile.create({ data });
  }
  REVALIDATE();
  return { ok: true };
}

// ─── Social Links ─────────────────────────────────────────────────────────────

export const getSocialLinks = async () => {
  return unstable_cache(
    async () => {
      try {
        const links = await prisma.socialLink.findMany({ orderBy: { order: 'asc' } });
        if (links.length > 0) return links;
      } catch (error) {
        console.error('Error fetching social links from db:', error);
      }
      return PROFILE.socialLinks.map((l, i) => ({
        id: `static-${i}`,
        platform: l.platform,
        url: l.url,
        iconName: l.iconName as string | null,
        order: i,
        createdAt: new Date(),
        updatedAt: new Date(),
      }));
    },
    ['public-social-links'],
    { revalidate: 3600, tags: ['profile', 'social-links'] }
  )();
};

export async function upsertSocialLink(
  platform: string,
  url: string,
  iconName?: string
) {
  await ensureAdmin();
  const existing = await prisma.socialLink.findFirst({ where: { platform } });
  let id: string;
  if (existing) {
    const updated = await prisma.socialLink.update({
      where: { id: existing.id },
      data: { url, ...(iconName ? { iconName } : {}) },
    });
    id = updated.id;
  } else {
    const count = await prisma.socialLink.count();
    const created = await prisma.socialLink.create({
      data: { platform, url, iconName, order: count },
    });
    id = created.id;
  }
  REVALIDATE();
  return { ok: true, id };
}

export async function deleteSocialLink(id: string) {
  await ensureAdmin();
  await prisma.socialLink.delete({ where: { id } });
  REVALIDATE();
  return { ok: true };
}

// ─── Admin readers (uncached, original language) ──────────────────────────────

export async function getProfileForAdmin() {
  await ensureAdmin();
  const dbProfile = await prisma.profile.findFirst();
  return dbProfile ?? PROFILE_FALLBACK;
}

export async function getSocialLinksForAdmin() {
  await ensureAdmin();
  return prisma.socialLink.findMany({ orderBy: { order: 'asc' } });
}

export async function getExperiencesForAdmin() {
  await ensureAdmin();
  return prisma.experience.findMany({ orderBy: { order: 'asc' } });
}

// ─── Experience ───────────────────────────────────────────────────────────────

const validDate = z.string().refine(value => !Number.isNaN(new Date(value).getTime()), "Ngày không hợp lệ");
const optionalDate = validDate.or(z.literal('')).optional();

const expSchema = z.object({
  company: z.string().min(1).max(255),
  position: z.string().min(1).max(255),
  description: z.string().max(3000).optional(),
  achievements: z.string().max(3000).optional(),
  techStack: z.string().max(1000).optional(),
  startDate: validDate,
  endDate: optionalDate,
  isCurrent: z.boolean().default(false),
});

export type ExperienceFormData = z.infer<typeof expSchema>;

export async function getExperiences(locale: 'vi' | 'en' = 'en') {
  try {
    const exps = await unstable_cache(async () => prisma.experience.findMany({ orderBy: { order: 'asc' } }), ['resume-getExperiences'], { tags: ['profile'], revalidate: 3600 })();
    if (exps.length > 0) {
      const { getBatchEntityTranslationsFromDb } = await import('@/lib/gemini-translate');
      const translationMap = await getBatchEntityTranslationsFromDb(
        'experience',
        exps.map(e => e.id),
        'en'
      );

      const isEn = locale === 'en';
      return exps.map(e => {
        const trans = translationMap.get(e.id);
        return {
          ...e,
          position: isEn && trans?.title ? trans.title : e.position,
          description: isEn && trans?.description !== undefined ? trans.description : e.description,
          achievements: isEn && trans?.content !== undefined ? trans.content : e.achievements,
          translations: trans ? {
            en: {
              position: trans.title || undefined,
              description: trans.description ?? undefined,
              achievements: trans.content ?? undefined,
            },
          } : undefined,
        };
      });
    }
  } catch (error) {
    console.error('Error fetching experiences from db:', error);
  }
  return EXPERIENCES.map(e => ({
    id: e.id,
    company: e.company,
    position: e.position,
    description: e.description ?? null,
    achievements: null as null,
    techStack: null as null,
    logoUrl: null as null,
    startDate: new Date(e.startDate),
    endDate: e.endDate ? new Date(e.endDate) : null,
    isCurrent: e.isCurrent,
    order: 0,
    createdAt: new Date(),
    updatedAt: new Date(),
  }));
}

export async function createExperience(formData: ExperienceFormData) {
  await ensureAdmin();
  const parsed = expSchema.safeParse(formData);
  if (!parsed.success)
    return { ok: false, error: parsed.error.flatten().fieldErrors };
  const count = await prisma.experience.count();
  const created = await prisma.experience.create({
    data: {
      ...parsed.data,
      startDate: new Date(parsed.data.startDate),
      endDate: parsed.data.endDate ? new Date(parsed.data.endDate) : null,
      order: count,
    },
  });
  REVALIDATE();
  return { ok: true, id: created.id };
}

export async function updateExperience(
  id: string,
  formData: ExperienceFormData
) {
  await ensureAdmin();
  const parsed = expSchema.safeParse(formData);
  if (!parsed.success)
    return { ok: false, error: parsed.error.flatten().fieldErrors };
  await prisma.experience.update({
    where: { id },
    data: {
      ...parsed.data,
      startDate: new Date(parsed.data.startDate),
      endDate: parsed.data.endDate ? new Date(parsed.data.endDate) : null,
    },
  });
  REVALIDATE();
  return { ok: true };
}

export async function deleteExperience(id: string) {
  await ensureAdmin();
  await prisma.experience.delete({ where: { id } });
  REVALIDATE();
  return { ok: true };
}

/** Persists the on-screen order of experiences (array index becomes `order`). */
export async function reorderExperiences(ids: string[]) {
  await ensureAdmin();
  await prisma.$transaction(
    ids.map((id, order) => prisma.experience.update({ where: { id }, data: { order } }))
  );
  REVALIDATE();
  return { ok: true };
}

// ─── Education ────────────────────────────────────────────────────────────────

const eduSchema = z.object({
  institution: z.string().min(1).max(255),
  degree: z.string().min(1).max(255),
  fieldOfStudy: z.string().max(255).optional(),
  startDate: validDate,
  endDate: optionalDate,
  isCurrent: z.boolean().default(false),
  gpa: z.string().max(20).optional(),
  description: z.string().max(2000).optional(),
});

export type EducationFormData = z.infer<typeof eduSchema>;

export async function getEducation() {
  try {
    return await unstable_cache(async () => prisma.education.findMany({ orderBy: { order: 'asc' } }), ['resume-getEducation'], { tags: ['profile'], revalidate: 3600 })();
  } catch (error) {
    console.error('Error fetching education from db:', error);
    return [];
  }
}

export async function createEducation(formData: EducationFormData) {
  await ensureAdmin();
  const parsed = eduSchema.safeParse(formData);
  if (!parsed.success)
    return { ok: false, error: parsed.error.flatten().fieldErrors };
  const count = await prisma.education.count();
  const created = await prisma.education.create({
    data: {
      ...parsed.data,
      startDate: new Date(parsed.data.startDate),
      endDate: parsed.data.endDate ? new Date(parsed.data.endDate) : null,
      order: count,
    },
  });
  REVALIDATE();
  return { ok: true, id: created.id };
}

export async function updateEducation(id: string, formData: EducationFormData) {
  await ensureAdmin();
  const parsed = eduSchema.safeParse(formData);
  if (!parsed.success)
    return { ok: false, error: parsed.error.flatten().fieldErrors };
  await prisma.education.update({
    where: { id },
    data: {
      ...parsed.data,
      startDate: new Date(parsed.data.startDate),
      endDate: parsed.data.endDate ? new Date(parsed.data.endDate) : null,
    },
  });
  REVALIDATE();
  return { ok: true };
}

export async function deleteEducation(id: string) {
  await ensureAdmin();
  await prisma.education.delete({ where: { id } });
  REVALIDATE();
  return { ok: true };
}

/** Persists the on-screen order of education entries (array index becomes `order`). */
export async function reorderEducation(ids: string[]) {
  await ensureAdmin();
  await prisma.$transaction(
    ids.map((id, order) => prisma.education.update({ where: { id }, data: { order } }))
  );
  REVALIDATE();
  return { ok: true };
}

// ─── Achievement ──────────────────────────────────────────────────────────────

const achSchema = z.object({
  title: z.string().min(1).max(255),
  description: z.string().max(2000).optional(),
  date: optionalDate,
  category: z.string().optional(),
});

export type AchievementFormData = z.infer<typeof achSchema>;

export async function getAchievements() {
  try {
    return await unstable_cache(async () => prisma.achievement.findMany({ orderBy: { order: 'asc' } }), ['resume-getAchievements'], { tags: ['profile'], revalidate: 3600 })();
  } catch (error) {
    console.error('Error fetching achievements from db:', error);
    return [];
  }
}

export async function createAchievement(formData: AchievementFormData) {
  await ensureAdmin();
  const parsed = achSchema.safeParse(formData);
  if (!parsed.success)
    return { ok: false, error: parsed.error.flatten().fieldErrors };
  const count = await prisma.achievement.count();
  const created = await prisma.achievement.create({
    data: {
      ...parsed.data,
      date: parsed.data.date ? new Date(parsed.data.date) : null,
      order: count,
    },
  });
  REVALIDATE();
  return { ok: true, id: created.id };
}

export async function updateAchievement(
  id: string,
  formData: AchievementFormData
) {
  await ensureAdmin();
  const parsed = achSchema.safeParse(formData);
  if (!parsed.success)
    return { ok: false, error: parsed.error.flatten().fieldErrors };
  await prisma.achievement.update({
    where: { id },
    data: {
      ...parsed.data,
      date: parsed.data.date ? new Date(parsed.data.date) : null,
    },
  });
  REVALIDATE();
  return { ok: true };
}

export async function deleteAchievement(id: string) {
  await ensureAdmin();
  await prisma.achievement.delete({ where: { id } });
  REVALIDATE();
  return { ok: true };
}

// ─── SpokenLanguage ───────────────────────────────────────────────────────────

const langSchema = z.object({
  language: z.string().min(1).max(100),
  level: z.string().min(1).max(50),
});

export type SpokenLanguageFormData = z.infer<typeof langSchema>;

export async function getSpokenLanguages() {
  try {
    return await unstable_cache(async () => prisma.spokenLanguage.findMany({ orderBy: { order: 'asc' } }), ['resume-getSpokenLanguages'], { tags: ['profile'], revalidate: 3600 })();
  } catch (error) {
    console.error('Error fetching spoken languages from db:', error);
    return [];
  }
}

export async function createSpokenLanguage(formData: SpokenLanguageFormData) {
  await ensureAdmin();
  const parsed = langSchema.safeParse(formData);
  if (!parsed.success)
    return { ok: false, error: parsed.error.flatten().fieldErrors };
  const count = await prisma.spokenLanguage.count();
  const created = await prisma.spokenLanguage.create({
    data: { ...parsed.data, order: count },
  });
  REVALIDATE();
  return { ok: true, id: created.id };
}

export async function updateSpokenLanguage(
  id: string,
  formData: SpokenLanguageFormData
) {
  await ensureAdmin();
  const parsed = langSchema.safeParse(formData);
  if (!parsed.success)
    return { ok: false, error: parsed.error.flatten().fieldErrors };
  await prisma.spokenLanguage.update({ where: { id }, data: parsed.data });
  REVALIDATE();
  return { ok: true };
}

export async function deleteSpokenLanguage(id: string) {
  await ensureAdmin();
  await prisma.spokenLanguage.delete({ where: { id } });
  REVALIDATE();
  return { ok: true };
}

// ─── Activity ─────────────────────────────────────────────────────────────────

const actSchema = z.object({
  title: z.string().min(1).max(255),
  description: z.string().max(2000).optional(),
  type: z.string().optional(),
  startDate: optionalDate,
  endDate: optionalDate,
});

export type ActivityFormData = z.infer<typeof actSchema>;

export async function getActivities() {
  try {
    return await unstable_cache(async () => prisma.activity.findMany({ orderBy: { order: 'asc' } }), ['resume-getActivities'], { tags: ['profile'], revalidate: 3600 })();
  } catch (error) {
    console.error('Error fetching activities from db:', error);
    return [];
  }
}

export async function createActivity(formData: ActivityFormData) {
  await ensureAdmin();
  const parsed = actSchema.safeParse(formData);
  if (!parsed.success)
    return { ok: false, error: parsed.error.flatten().fieldErrors };
  const count = await prisma.activity.count();
  const created = await prisma.activity.create({
    data: {
      ...parsed.data,
      startDate: parsed.data.startDate ? new Date(parsed.data.startDate) : null,
      endDate: parsed.data.endDate ? new Date(parsed.data.endDate) : null,
      order: count,
    },
  });
  REVALIDATE();
  return { ok: true, id: created.id };
}

export async function updateActivity(id: string, formData: ActivityFormData) {
  await ensureAdmin();
  const parsed = actSchema.safeParse(formData);
  if (!parsed.success)
    return { ok: false, error: parsed.error.flatten().fieldErrors };
  await prisma.activity.update({
    where: { id },
    data: {
      ...parsed.data,
      startDate: parsed.data.startDate ? new Date(parsed.data.startDate) : null,
      endDate: parsed.data.endDate ? new Date(parsed.data.endDate) : null,
    },
  });
  REVALIDATE();
  return { ok: true };
}

export async function deleteActivity(id: string) {
  await ensureAdmin();
  await prisma.activity.delete({ where: { id } });
  REVALIDATE();
  return { ok: true };
}

// ─── Skills (read-only, grouped by category) ──────────────────────────────────

export async function getSkillsByCategory() {
  try {
    const skills = await unstable_cache(async () => prisma.skill.findMany({
      where: { category: { in: [...WORK_SKILL_CATEGORIES] }, status: { not: 'PAUSED' } },
      orderBy: [{ category: 'asc' }, { order: 'asc' }],
    }), ['resume-getSkillsByCategory'], { tags: ['skills'], revalidate: 3600 })();
    const grouped = skills.reduce<Record<string, typeof skills>>((acc, s) => {
      if (!acc[s.category]) acc[s.category] = [];
      acc[s.category].push(s);
      return acc;
    }, {});
    return grouped;
  } catch (error) {
    console.error('Error fetching skills from db:', error);
    return {};
  }
}

// ─── Profile & Resume Translations ───────────────────────────────────────────

/** Action to preview/translate profile details using Gemini AI */
export async function previewTranslateProfileAction(
  profileId: string,
  targetLocale: 'vi' | 'en' = 'en',
  currentContent?: {
    title?: string | null;
    tagline?: string | null;
    bio?: string | null;
    careerObjective?: string | null;
    softSkills?: string | null;
  },
  customApiKey?: string
): Promise<{ ok: boolean; data?: any; error?: string }> {
  await ensureAdmin();
  try {
    let sourceData = currentContent;
    if (!sourceData) {
      const p = await prisma.profile.findUnique({
        where: { id: profileId },
      });
      if (!p) return { ok: false, error: 'Profile not found' };
      sourceData = p;
    }

    const { generateProfileTranslationWithDetails } = await import('@/lib/gemini-translate');
    const result = await generateProfileTranslationWithDetails(sourceData, targetLocale, customApiKey);
    if (!result.ok || !result.data) {
      return { ok: false, error: result.error || 'Profile translation failed' };
    }

    return { ok: true, data: result.data };
  } catch (err: any) {
    console.error('previewTranslateProfileAction error:', err);
    return { ok: false, error: err?.message || 'Error translating profile' };
  }
}

/** Action to save profile translation to PostgreSQL DB */
export async function saveProfileTranslationAction(
  profileId: string,
  data: {
    title?: string | null;
    tagline?: string | null;
    bio?: string | null;
    careerObjective?: string | null;
    softSkills?: string | null;
  },
  targetLocale: 'vi' | 'en' = 'en'
): Promise<{ ok: boolean; error?: string }> {
  await ensureAdmin();
  try {
    const { saveEntityTranslationToDb } = await import('@/lib/gemini-translate');
    // Map: title -> title, bio -> description, careerObjective -> content, softSkills -> excerpt
    const success = await saveEntityTranslationToDb(
      'profile',
      profileId,
      {
        title: data.title,
        tagline: data.tagline,
        description: data.bio,
        content: data.careerObjective,
        excerpt: data.softSkills,
      },
      targetLocale
    );

    if (!success) return { ok: false, error: 'Failed to save profile translation' };

    REVALIDATE();
    return { ok: true };
  } catch (err: any) {
    console.error('saveProfileTranslationAction error:', err);
    return { ok: false, error: 'Failed to save profile translation' };
  }
}

/** Get all saved translations for profile */
export async function getProfileTranslations(profileId: string) {
  await ensureAdmin();
  try {
    const { getProfileTranslationRows } = await import('@/lib/gemini-translate');
    return await getProfileTranslationRows(profileId);
  } catch (err) {
    console.error('getProfileTranslations error:', err);
    return [];
  }
}

/** Action to preview/translate an experience entry using Gemini AI */
export async function previewTranslateExperienceAction(
  experienceId: string,
  targetLocale: 'vi' | 'en' = 'en',
  currentContent?: {
    position: string;
    description?: string | null;
    achievements?: string | null;
  },
  customApiKey?: string
): Promise<{ ok: boolean; data?: any; error?: string }> {
  await ensureAdmin();
  try {
    let sourceData = currentContent;
    if (!sourceData || !sourceData.position) {
      const exp = await prisma.experience.findUnique({
        where: { id: experienceId },
      });
      if (!exp) return { ok: false, error: 'Experience not found' };
      sourceData = exp;
    }

    const { generateExperienceTranslationWithDetails } = await import('@/lib/gemini-translate');
    const result = await generateExperienceTranslationWithDetails(sourceData, targetLocale, customApiKey);
    if (!result.ok || !result.data) {
      return { ok: false, error: result.error || 'Experience translation failed' };
    }

    return { ok: true, data: result.data };
  } catch (err: any) {
    console.error('previewTranslateExperienceAction error:', err);
    return { ok: false, error: err?.message || 'Error translating experience' };
  }
}

/** Action to save experience translation to PostgreSQL DB */
export async function saveExperienceTranslationAction(
  experienceId: string,
  data: {
    position: string;
    description?: string | null;
    achievements?: string | null;
  },
  targetLocale: 'vi' | 'en' = 'en'
): Promise<{ ok: boolean; error?: string }> {
  await ensureAdmin();
  try {
    const { saveEntityTranslationToDb } = await import('@/lib/gemini-translate');
    // Map: position -> title, description -> description, achievements -> content
    const success = await saveEntityTranslationToDb(
      'experience',
      experienceId,
      {
        title: data.position,
        description: data.description,
        content: data.achievements,
      },
      targetLocale
    );

    if (!success) return { ok: false, error: 'Failed to save experience translation' };

    REVALIDATE();
    return { ok: true };
  } catch (err: any) {
    console.error('saveExperienceTranslationAction error:', err);
    return { ok: false, error: 'Failed to save experience translation' };
  }
}

/** Get all saved translations for an experience */
export async function getExperienceTranslations(experienceId: string) {
  await ensureAdmin();
  try {
    return await prisma.contentTranslation.findMany({
      where: { entityType: 'experience', entityId: experienceId },
    });
  } catch (err) {
    console.error('getExperienceTranslations error:', err);
    return [];
  }
}


const resumeRowId = z.string().min(1);
const resumeBundleSchema = z.object({
  profile: profileSchema,
  sectionLayout: z.string().max(20_000),
  experiences: expSchema.extend({ id: resumeRowId }).array(),
  education: eduSchema.extend({ id: resumeRowId }).array(),
  achievements: achSchema.extend({ id: resumeRowId }).array(),
  activities: actSchema.extend({ id: resumeRowId }).array(),
  languages: langSchema.extend({ id: resumeRowId }).array(),
  socialLinks: z.object({ platform: z.string().min(1), url: z.url({ protocol: /^https?$/ }), iconName: z.string().optional() }).extend({ id: resumeRowId }).array(),
  skills: z.object({ id: resumeRowId, name: z.string().trim().min(1).max(100), category: z.enum(SKILL_CATEGORY_VALUES) }).array(),
  removed: z.object({ exp: resumeRowId.array(), edu: resumeRowId.array(), skill: resumeRowId.array(), lang: resumeRowId.array() }),
});

export async function saveResumeBundle(input: z.input<typeof resumeBundleSchema>) {
  await ensureAdmin();
  const parsed = resumeBundleSchema.safeParse(input);
  if (!parsed.success) return { ok: false as const, error: 'Dữ liệu CV không hợp lệ.' };
  const bundle = parsed.data;
  try {
    const ids = await prisma.$transaction(async tx => {
      const ids: Record<string, string> = {};
      const temporary = (id: string) => id.startsWith('temp-');
      const profile = await tx.profile.findFirst({ select: { id: true } });
      const fields = { ...bundle.profile, email: bundle.profile.email || null, phone: bundle.profile.phone || null };
      if (profile) await tx.profile.update({ where: { id: profile.id }, data: fields });
      else await tx.profile.create({ data: fields });
      await tx.siteContent.upsert({
        where: { key: 'resume_section_layout' },
        create: { key: 'resume_section_layout', value: bundle.sectionLayout },
        update: { value: bundle.sectionLayout },
      });

      for (const [order, { id, ...row }] of bundle.experiences.entries()) {
        const data = { ...row, order, startDate: new Date(row.startDate), endDate: row.isCurrent || !row.endDate ? null : new Date(row.endDate) };
        if (temporary(id)) {
          const created = await tx.experience.create({ data, select: { id: true } });
          ids[id] = created.id;
        } else {
          await tx.experience.update({ where: { id }, data });
        }
      }

      for (const [order, { id, ...row }] of bundle.education.entries()) {
        const data = { ...row, order, startDate: new Date(row.startDate), endDate: row.isCurrent || !row.endDate ? null : new Date(row.endDate) };
        if (temporary(id)) {
          const created = await tx.education.create({ data, select: { id: true } });
          ids[id] = created.id;
        } else {
          await tx.education.update({ where: { id }, data });
        }
      }

      for (const [order, { id, ...row }] of bundle.achievements.entries()) {
        const data = { ...row, order, date: row.date ? new Date(row.date) : null };
        if (temporary(id)) {
          const created = await tx.achievement.create({ data, select: { id: true } });
          ids[id] = created.id;
        } else {
          await tx.achievement.update({ where: { id }, data });
        }
      }

      for (const [order, { id, ...row }] of bundle.activities.entries()) {
        const data = { ...row, order, startDate: row.startDate ? new Date(row.startDate) : null, endDate: row.endDate ? new Date(row.endDate) : null };
        if (temporary(id)) {
          const created = await tx.activity.create({ data, select: { id: true } });
          ids[id] = created.id;
        } else {
          await tx.activity.update({ where: { id }, data });
        }
      }

      for (const [order, { id, ...row }] of bundle.languages.entries()) {
        const data = { ...row, order };
        if (temporary(id)) {
          const created = await tx.spokenLanguage.create({ data, select: { id: true } });
          ids[id] = created.id;
        } else {
          await tx.spokenLanguage.update({ where: { id }, data });
        }
      }

      for (const [order, { id, ...row }] of bundle.socialLinks.entries()) {
        const data = { ...row, order };
        if (temporary(id)) {
          const created = await tx.socialLink.create({ data, select: { id: true } });
          ids[id] = created.id;
        } else {
          await tx.socialLink.update({ where: { id }, data });
        }
      }

      for (const { id, name, category } of bundle.skills) {
        if (!temporary(id)) continue;
        const base = slugify(name) || 'skill';
        let slug = base;
        for (let suffix = 2; await tx.skill.findUnique({ where: { slug }, select: { id: true } }); suffix++) {
          slug = base + '-' + suffix;
        }
        const created = await tx.skill.create({ data: { name, slug, category }, select: { id: true } });
        ids[id] = created.id;
      }
      await tx.experience.deleteMany({ where: { id: { in: bundle.removed.exp } } });
      await tx.education.deleteMany({ where: { id: { in: bundle.removed.edu } } });
      await tx.skill.deleteMany({ where: { id: { in: bundle.removed.skill } } });
      await tx.spokenLanguage.deleteMany({ where: { id: { in: bundle.removed.lang } } });
      return ids;
    }, { timeout: 20_000 });
    REVALIDATE();
    updateTag('skills');
    revalidatePath('/skills');
    revalidatePath('/journey');
    return { ok: true as const, ids };
  } catch (error) {
    console.error('Error saving resume:', error);
    return { ok: false as const, error: 'Không thể lưu thay đổi trên CV.' };
  }
}

export async function getResumeSectionLayout() {
  try {
    const value = await unstable_cache(async () => {
      const entry = await prisma.siteContent.findUnique({ where: { key: 'resume_section_layout' }, select: { value: true } });
      return entry?.value ?? null;
    }, ['resume-section-layout'], { tags: ['profile'], revalidate: 3600 })();
    return value ?? undefined;
  } catch (error) {
    console.error('Error fetching resume layout:', error);
    return undefined;
  }
}
