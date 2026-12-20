'use client';

import React, { useState, useMemo } from 'react';
import { ResumeCard3D } from '@/components/ui/ResumeCard3D';
import { MapPin, Mail, Phone, Layers, FileText, ChevronLeft, ChevronRight } from 'lucide-react';
import DynamicIcon from '@/components/ui/DynamicIcon';
import { SectionId, parseSectionLayout, DEFAULT_HARVARD_ORDER } from '@/lib/resume-layout';
import { useLanguage } from '@/lib/i18n/context';
import { formatDate } from '@/lib/utils';

// Section titles and skill-category labels come from the locale files
// (resumeSections.* and the shared skills.categories.*).

export interface ProfileData {
  name: string;
  title: string;
  location?: string | null;
  email?: string | null;
  phone?: string | null;
  bio?: string | null;
  bio2?: string | null;
  careerObjective?: string | null;
  resumeUrl?: string | null;
  softSkills?: string | null;
  interests?: string | null;
  translations?: {
    en?: {
      title?: string;
      bio?: string;
      careerObjective?: string;
      softSkills?: string;
    };
  };
}

export interface ExperienceData {
  id: string;
  company: string;
  position: string;
  description?: string | null;
  achievements?: string | null;
  techStack?: string | null;
  startDate: Date | string;
  endDate?: Date | string | null;
  isCurrent: boolean;
  translations?: {
    en?: {
      position?: string;
      description?: string;
      achievements?: string;
    };
  };
}

export interface EducationData {
  id: string;
  institution: string;
  degree: string;
  fieldOfStudy?: string | null;
  description?: string | null;
  startDate: Date | string;
  endDate?: Date | string | null;
  isCurrent: boolean;
  gpa?: string | null;
}

export interface SkillItem {
  id: string;
  name: string;
  category: string;
}

export type SkillsByCategoryData = Record<string, SkillItem[]>;

export interface SocialLinkData {
  id: string;
  platform: string;
  url: string;
  icon?: string | null;
  iconName?: string | null;
}

export interface AchievementData {
  id: string;
  title: string;
  description?: string | null;
  date?: Date | string | null;
}

export interface SpokenLanguageData {
  id: string;
  language: string;
  level: string;
}

export interface ActivityData {
  id: string;
  title: string;
  description?: string | null;
  type?: string | null;
  startDate?: Date | string | null;
  endDate?: Date | string | null;
}

interface ResumeMultiPageProps {
  profile: ProfileData;
  savedSectionLayout?: string;
  experiences: ExperienceData[];
  socialLinks: SocialLinkData[];
  education: EducationData[];
  skillsByCategory: SkillsByCategoryData;
  achievements?: AchievementData[];
  spokenLanguages?: SpokenLanguageData[];
  activities?: ActivityData[];
}

// ── Content height estimators ───────────────────────────────────────────────
function estimateExperienceWeight(exp: ExperienceData): number {
  let score = 90;
  if (exp.description) score += Math.min(exp.description.length / 3.5, 70);
  if (exp.achievements) {
    const lines = exp.achievements.split('\n').filter(Boolean).length;
    score += lines * 22;
  }
  if (exp.techStack) score += 24;
  return score;
}

function estimateEducationWeight(edu: EducationData): number {
  let score = 70;
  if (edu.fieldOfStudy) score += 16;
  if (edu.description) score += 32;
  return score;
}

function estimateSkillCatWeight(skills: SkillItem[]): number {
  const rows = Math.ceil(skills.length / 2.5);
  return 36 + rows * 24;
}

// ── Modern 2-Column Data Structure ───────────────────────────
interface ColumnPageData {
  sections: SectionId[];
  experiences: ExperienceData[];
  education: EducationData[];
  skillCats: string[];
  spokenLanguages: SpokenLanguageData[];
  achievements: AchievementData[];
  activities: ActivityData[];
  showBio: boolean;
  showSoftSkills: boolean;
}

function emptyColPage(): ColumnPageData {
  return {
    sections: [],
    experiences: [],
    education: [],
    skillCats: [],
    spokenLanguages: [],
    achievements: [],
    activities: [],
    showBio: false,
    showSoftSkills: false,
  };
}

// ── Harvard Single-Column Data Structure ─────────────────────
interface HarvardSectionSlice {
  id: SectionId;
  isContinued?: boolean;
  experiences?: ExperienceData[];
  education?: EducationData[];
  skillCats?: string[];
  spokenLanguages?: SpokenLanguageData[];
  achievements?: AchievementData[];
  activities?: ActivityData[];
  showBio?: boolean;
  showSoftSkills?: boolean;
}

interface HarvardPageData {
  pageNumber: number;
  sections: HarvardSectionSlice[];
}

export function ResumeMultiPage({
  profile: rawProfile,
  savedSectionLayout,
  experiences: rawExperiences,
  socialLinks,
  education,
  skillsByCategory,
  achievements = [],
  spokenLanguages = [],
  activities = [],
}: ResumeMultiPageProps) {
  const { isEn, t, locale } = useLanguage();
  const label = (key: string) => t(`resumeLabels.${key}`);
  const categoryLabel = (cat: string) => {
    const translated = t(`skills.categories.${cat}`);
    return translated.startsWith('skills.categories.') ? cat : translated;
  };

  const profile = useMemo(() => {
    if (!isEn || !rawProfile.translations?.en) return rawProfile;
    const en = rawProfile.translations.en;
    return {
      ...rawProfile,
      title: en.title || rawProfile.title,
      bio: en.bio || rawProfile.bio,
      careerObjective: en.careerObjective || rawProfile.careerObjective,
      softSkills: en.softSkills || rawProfile.softSkills,
    };
  }, [rawProfile, isEn]);

  const experiences = useMemo(() => {
    if (!isEn) return rawExperiences;
    return rawExperiences.map(exp => {
      const en = exp.translations?.en;
      if (!en) return exp;
      return {
        ...exp,
        position: en.position || exp.position,
        description: en.description ?? exp.description,
        achievements: en.achievements ?? exp.achievements,
      };
    });
  }, [rawExperiences, isEn]);

  const [activePageTab, setActivePageTab] = useState<number>(1);
  const [viewMode, setViewMode] = useState<'stack' | 'paged'>('stack');

  const sectionLayout = useMemo(
    () => parseSectionLayout(savedSectionLayout ?? profile.interests),
    [savedSectionLayout, profile.interests]
  );

  const isHarvard = sectionLayout.templateStyle !== 'modern';

  // ── 1. Harvard Single-Column Pagination ──────────────────────
  const harvardPages = useMemo((): HarvardPageData[] => {
    const orderedSections = (sectionLayout.order || DEFAULT_HARVARD_ORDER).filter(
      id => !sectionLayout.hidden.includes(id)
    );

    const PAGE1_USABLE = 650;
    const EXTRA_USABLE = 860;

    const pages: HarvardPageData[] = [{ pageNumber: 1, sections: [] }];
    let currentPage = 0;
    let currentWeight = 0;

    const ensureSpace = (weightNeeded: number) => {
      const limit = currentPage === 0 ? PAGE1_USABLE : EXTRA_USABLE;
      if (currentWeight + weightNeeded > limit && pages[currentPage].sections.length > 0) {
        currentPage++;
        currentWeight = 0;
        pages.push({ pageNumber: currentPage + 1, sections: [] });
      }
    };

    for (const secId of orderedSections) {
      switch (secId) {
        case 'bio': {
          if (profile.bio || profile.careerObjective) {
            ensureSpace(85);
            pages[currentPage].sections.push({ id: 'bio', showBio: true });
            currentWeight += 85;
          }
          break;
        }

        case 'education': {
          if (education.length > 0) {
            let currentList: EducationData[] = [];
            for (const edu of education) {
              const w = estimateEducationWeight(edu);
              const limit = currentPage === 0 ? PAGE1_USABLE : EXTRA_USABLE;
              if (currentWeight + w > limit && (pages[currentPage].sections.length > 0 || currentList.length > 0)) {
                if (currentList.length > 0) {
                  pages[currentPage].sections.push({
                    id: 'education',
                    education: currentList,
                    isContinued: pages.some(p => p.sections.some(s => s.id === 'education')),
                  });
                  currentList = [];
                }
                currentPage++;
                currentWeight = 0;
                pages.push({ pageNumber: currentPage + 1, sections: [] });
              }
              currentList.push(edu);
              currentWeight += w;
            }
            if (currentList.length > 0) {
              pages[currentPage].sections.push({
                id: 'education',
                education: currentList,
                isContinued: pages.slice(0, currentPage).some(p => p.sections.some(s => s.id === 'education')),
              });
            }
          }
          break;
        }

        case 'experience': {
          if (experiences.length > 0) {
            let currentList: ExperienceData[] = [];
            for (const exp of experiences) {
              const w = estimateExperienceWeight(exp);
              const limit = currentPage === 0 ? PAGE1_USABLE : EXTRA_USABLE;
              if (currentWeight + w > limit && (pages[currentPage].sections.length > 0 || currentList.length > 0)) {
                if (currentList.length > 0) {
                  pages[currentPage].sections.push({
                    id: 'experience',
                    experiences: currentList,
                    isContinued: pages.some(p => p.sections.some(s => s.id === 'experience')),
                  });
                  currentList = [];
                }
                currentPage++;
                currentWeight = 0;
                pages.push({ pageNumber: currentPage + 1, sections: [] });
              }
              currentList.push(exp);
              currentWeight += w;
            }
            if (currentList.length > 0) {
              pages[currentPage].sections.push({
                id: 'experience',
                experiences: currentList,
                isContinued: pages.slice(0, currentPage).some(p => p.sections.some(s => s.id === 'experience')),
              });
            }
          }
          break;
        }

        case 'skills': {
          const cats = Object.keys(skillsByCategory);
          if (cats.length > 0) {
            const w = 35 + cats.length * 25;
            ensureSpace(w);
            pages[currentPage].sections.push({ id: 'skills', skillCats: cats });
            currentWeight += w;
          }
          break;
        }

        case 'softSkills': {
          if (profile.softSkills) {
            ensureSpace(45);
            pages[currentPage].sections.push({ id: 'softSkills', showSoftSkills: true });
            currentWeight += 45;
          }
          break;
        }

        case 'achievements': {
          if (achievements.length > 0) {
            const w = 35 + achievements.length * 32;
            ensureSpace(w);
            pages[currentPage].sections.push({ id: 'achievements', achievements });
            currentWeight += w;
          }
          break;
        }

        case 'activities': {
          if (activities.length > 0) {
            const w = 35 + activities.length * 32;
            ensureSpace(w);
            pages[currentPage].sections.push({ id: 'activities', activities });
            currentWeight += w;
          }
          break;
        }

        case 'languages': {
          if (spokenLanguages.length > 0) {
            const w = 35 + spokenLanguages.length * 20;
            ensureSpace(w);
            pages[currentPage].sections.push({ id: 'languages', spokenLanguages });
            currentWeight += w;
          }
          break;
        }
      }
    }

    return pages;
  }, [
    sectionLayout,
    experiences,
    education,
    skillsByCategory,
    profile,
    spokenLanguages,
    achievements,
    activities,
  ]);

  // ── 2. Modern 2-Column Pagination ────────────────────────────
  const modernPages = useMemo(() => {
    const PAGE1_LEFT = 500;
    const PAGE1_RIGHT = 540;
    const EXTRA_LIMIT = 860;

    const paginateCol = (col: 'left' | 'right'): ColumnPageData[] => {
      const colSections = (col === 'left' ? sectionLayout.left : sectionLayout.right).filter(
        id => !sectionLayout.hidden.includes(id)
      );

      const colPages: ColumnPageData[] = [emptyColPage()];
      let currentPage = 0;
      let currentWeight = 0;

      const ensureSpace = (weightNeeded: number) => {
        const limit = currentPage === 0 ? (col === 'left' ? PAGE1_LEFT : PAGE1_RIGHT) : EXTRA_LIMIT;
        const hasContent = colPages[currentPage].sections.length > 0;
        if (currentWeight + weightNeeded > limit && hasContent) {
          currentPage++;
          currentWeight = 0;
          colPages.push(emptyColPage());
        }
      };

      for (const id of colSections) {
        switch (id) {
          case 'bio': {
            if (profile.bio || profile.careerObjective) {
              ensureSpace(85);
              colPages[currentPage].showBio = true;
              if (!colPages[currentPage].sections.includes('bio')) {
                colPages[currentPage].sections.push('bio');
              }
              currentWeight += 85;
            }
            break;
          }

          case 'experience': {
            for (const exp of experiences) {
              const w = estimateExperienceWeight(exp);
              ensureSpace(w);
              if (!colPages[currentPage].sections.includes('experience')) {
                colPages[currentPage].sections.push('experience');
              }
              colPages[currentPage].experiences.push(exp);
              currentWeight += w;
            }
            break;
          }

          case 'education': {
            for (const edu of education) {
              const w = estimateEducationWeight(edu);
              ensureSpace(w);
              if (!colPages[currentPage].sections.includes('education')) {
                colPages[currentPage].sections.push('education');
              }
              colPages[currentPage].education.push(edu);
              currentWeight += w;
            }
            break;
          }

          case 'skills': {
            const cats = Object.keys(skillsByCategory);
            for (const cat of cats) {
              const skills = skillsByCategory[cat] ?? [];
              const w = estimateSkillCatWeight(skills);
              ensureSpace(w);
              if (!colPages[currentPage].sections.includes('skills')) {
                colPages[currentPage].sections.push('skills');
              }
              colPages[currentPage].skillCats.push(cat);
              currentWeight += w;
            }
            break;
          }

          case 'softSkills': {
            if (profile.softSkills) {
              ensureSpace(65);
              colPages[currentPage].showSoftSkills = true;
              if (!colPages[currentPage].sections.includes('softSkills')) {
                colPages[currentPage].sections.push('softSkills');
              }
              currentWeight += 65;
            }
            break;
          }

          case 'languages': {
            if (spokenLanguages.length > 0) {
              const w = 48 + spokenLanguages.length * 22;
              ensureSpace(w);
              colPages[currentPage].spokenLanguages = spokenLanguages;
              if (!colPages[currentPage].sections.includes('languages')) {
                colPages[currentPage].sections.push('languages');
              }
              currentWeight += w;
            }
            break;
          }

          case 'achievements': {
            if (achievements.length > 0) {
              const w = 48 + achievements.length * 42;
              ensureSpace(w);
              colPages[currentPage].achievements = achievements;
              if (!colPages[currentPage].sections.includes('achievements')) {
                colPages[currentPage].sections.push('achievements');
              }
              currentWeight += w;
            }
            break;
          }

          case 'activities': {
            if (activities.length > 0) {
              const w = 48 + activities.length * 42;
              ensureSpace(w);
              colPages[currentPage].activities = activities;
              if (!colPages[currentPage].sections.includes('activities')) {
                colPages[currentPage].sections.push('activities');
              }
              currentWeight += w;
            }
            break;
          }
        }
      }

      return colPages;
    };

    const leftPages = paginateCol('left');
    const rightPages = paginateCol('right');
    const total = Math.max(leftPages.length, rightPages.length, 1);

    return Array.from({ length: total }, (_, i) => ({
      pageNumber: i + 1,
      left: leftPages[i] ?? emptyColPage(),
      right: rightPages[i] ?? emptyColPage(),
    }));
  }, [
    sectionLayout,
    experiences,
    education,
    skillsByCategory,
    profile,
    spokenLanguages,
    achievements,
    activities,
  ]);

  const totalPages = isHarvard ? harvardPages.length : modernPages.length;
  // A locale switch can change the page count; never point the tab past the last page
  const clampedPageTab = Math.min(Math.max(1, activePageTab), Math.max(1, totalPages));

  // ══════════════════════════════════════════════════════════════
  // ── HARVARD SECTION RENDERER ──────────────────────────────────
  // ══════════════════════════════════════════════════════════════
  const renderHarvardSection = (sec: HarvardSectionSlice) => {
    const sectionTitle = t(`resumeSections.${sec.id}`);
    const rawTitle = (sectionTitle.startsWith('resumeSections.') ? sec.id : sectionTitle).toLocaleUpperCase(locale);
    const title = sec.isContinued ? `${rawTitle} (${label('continued').toLocaleUpperCase(locale)})` : rawTitle;

    let bodyContent: React.ReactNode = null;

    switch (sec.id) {
      case 'bio': {
        bodyContent = (
          <div className="text-xs sm:text-sm md:text-[14.5px] font-serif text-gray-800 leading-relaxed sm:leading-[1.7] space-y-2 text-justify">
            {profile.bio && <p>{profile.bio}</p>}
            {profile.careerObjective && (
              <p className="italic text-gray-700">
                <span className="font-semibold not-italic text-gray-950">{label('careerObjective')}: </span>
                {profile.careerObjective}
              </p>
            )}
          </div>
        );
        break;
      }

      case 'education': {
        const edus = sec.education || [];
        if (edus.length === 0) return null;
        bodyContent = (
          <div className="space-y-4">
            {edus.map(edu => (
              <div key={edu.id}>
                <div className="flex justify-between items-baseline gap-2">
                  <span className="font-bold font-serif text-xs sm:text-sm md:text-[14.5px] text-gray-950">
                    {edu.institution}
                  </span>
                  <span className="text-xs sm:text-[13px] md:text-[13.5px] font-serif font-medium text-gray-700 shrink-0">
                    {new Date(edu.startDate).getFullYear()} –{' '}
                    {edu.isCurrent ? label('present') : edu.endDate ? new Date(edu.endDate).getFullYear() : ''}
                  </span>
                </div>
                <div className="flex justify-between items-baseline gap-2 mt-0.5">
                  <span className="font-serif italic text-xs sm:text-sm md:text-[14px] text-gray-800">
                    {edu.degree}
                    {edu.fieldOfStudy && <span> in {edu.fieldOfStudy}</span>}
                  </span>
                  {edu.gpa && (
                    <span className="font-serif text-xs sm:text-[13px] text-gray-700 shrink-0 font-medium">
                      GPA: {edu.gpa}
                    </span>
                  )}
                </div>
                {edu.description && (
                  <p className="text-xs sm:text-sm md:text-[13.5px] font-serif text-gray-700 leading-relaxed mt-1 text-justify">
                    {edu.description}
                  </p>
                )}
              </div>
            ))}
          </div>
        );
        break;
      }

      case 'experience': {
        const exps = sec.experiences || [];
        if (exps.length === 0) return null;
        bodyContent = (
          <div className="space-y-4 sm:space-y-5">
            {exps.map(exp => {
              const bullets = (exp.achievements || '')
                .split('\n')
                .map(s => s.trim())
                .filter(Boolean);

              return (
                <div key={exp.id}>
                  <div className="flex justify-between items-baseline gap-2">
                    <span className="font-bold font-serif text-xs sm:text-sm md:text-[14.5px] text-gray-950">
                      {exp.company}
                    </span>
                    <span className="text-xs sm:text-[13px] md:text-[13.5px] font-serif font-medium text-gray-700 shrink-0">
                      {formatDate(exp.startDate, locale, 'monthYear')} –{' '}
                      {exp.isCurrent
                        ? label('present')
                        : exp.endDate
                        ? formatDate(exp.endDate, locale, 'monthYear')
                        : ''}
                    </span>
                  </div>
                  <div className="flex justify-between items-baseline gap-2 mt-0.5">
                    <span className="font-serif italic text-xs sm:text-sm md:text-[14px] text-gray-800 font-medium">
                      {exp.position}
                    </span>
                  </div>

                  {exp.description && (
                    <p className="text-xs sm:text-sm md:text-[13.5px] font-serif text-gray-700 leading-relaxed mt-1 text-justify">
                      {exp.description}
                    </p>
                  )}

                  {bullets.length > 0 && (
                    <ul className="mt-1.5 list-disc pl-5 sm:pl-6 space-y-1 sm:space-y-1.5 text-xs sm:text-sm md:text-[13.5px] font-serif text-gray-800 leading-relaxed text-justify">
                      {bullets.map((b, bIdx) => (
                        <li key={bIdx}>{b}</li>
                      ))}
                    </ul>
                  )}

                  {exp.techStack && (
                    <p className="mt-2 text-xs sm:text-sm md:text-[13.5px] font-serif text-gray-700">
                      <span className="font-semibold text-gray-950">{label('technologies')}: </span>
                      <span>{exp.techStack}</span>
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        );
        break;
      }

      case 'skills': {
        const cats = sec.skillCats || [];
        if (cats.length === 0) return null;
        bodyContent = (
          <div className="space-y-1.5 sm:space-y-2 text-xs sm:text-sm md:text-[14px] font-serif text-gray-800 leading-relaxed">
            {cats.map(cat => {
              const skills = skillsByCategory[cat] ?? [];
              if (skills.length === 0) return null;
              return (
                <div key={cat} className="flex flex-wrap items-baseline gap-1">
                  <span className="font-bold text-gray-950">
                    {categoryLabel(cat)}:{' '}
                  </span>
                  <span>{skills.map(s => s.name).join(', ')}</span>
                </div>
              );
            })}
          </div>
        );
        break;
      }

      case 'softSkills': {
        if (!profile.softSkills) return null;
        bodyContent = (
          <div className="text-xs sm:text-sm md:text-[14px] font-serif text-gray-800 leading-relaxed">
            <span className="font-bold text-gray-950">{label('coreCompetencies')}: </span>
            <span>{profile.softSkills}</span>
          </div>
        );
        break;
      }

      case 'achievements': {
        const achs = sec.achievements || [];
        if (achs.length === 0) return null;
        bodyContent = (
          <div className="space-y-2.5 sm:space-y-3 text-xs sm:text-sm md:text-[14px] font-serif text-gray-800">
            {achs.map(ach => (
              <div key={ach.id} className="flex justify-between items-baseline gap-2">
                <div>
                  <span className="font-bold text-gray-950">{ach.title}</span>
                  {ach.description && <span className="text-gray-700"> — {ach.description}</span>}
                </div>
                {ach.date && (
                  <span className="text-xs sm:text-[13px] text-gray-600 shrink-0">
                    {new Date(ach.date).getFullYear()}
                  </span>
                )}
              </div>
            ))}
          </div>
        );
        break;
      }

      case 'activities': {
        const acts = sec.activities || [];
        if (acts.length === 0) return null;
        bodyContent = (
          <div className="space-y-2.5 sm:space-y-3 text-xs sm:text-sm md:text-[14px] font-serif text-gray-800">
            {acts.map(act => (
              <div key={act.id}>
                <div className="flex justify-between items-baseline gap-2">
                  <span className="font-bold text-gray-950">{act.title}</span>
                  {act.startDate && (
                    <span className="text-xs sm:text-[13px] text-gray-600 shrink-0">
                      {new Date(act.startDate).getFullYear()}
                    </span>
                  )}
                </div>
                {act.description && (
                  <p className="text-xs sm:text-sm md:text-[13.5px] text-gray-700 leading-relaxed mt-1 text-justify">{act.description}</p>
                )}
              </div>
            ))}
          </div>
        );
        break;
      }

      case 'languages': {
        const langs = sec.spokenLanguages || [];
        if (langs.length === 0) return null;
        bodyContent = (
          <div className="text-xs sm:text-sm md:text-[14px] font-serif text-gray-800 leading-relaxed">
            <span className="font-bold text-gray-950">{label('languages')}: </span>
            {langs.map((l, i) => (
              <span key={l.id}>
                {i > 0 && '; '}
                <span className="font-medium text-gray-950">{l.language}</span> ({l.level})
              </span>
            ))}
          </div>
        );
        break;
      }
    }

    if (!bodyContent) return null;

    return (
      <section key={`${sec.id}-${sec.isContinued ? 'cont' : 'main'}`}>
        <div className="border-b border-gray-950 pb-1 mt-4 sm:mt-5 mb-2.5 sm:mb-3 flex items-baseline justify-between">
          <h3 className="text-xs sm:text-sm md:text-[14.5px] font-bold font-serif uppercase tracking-wider text-gray-950">
            {title}
          </h3>
        </div>
        {bodyContent}
      </section>
    );
  };

  // ══════════════════════════════════════════════════════════════
  // ── MODERN SECTION RENDERER ───────────────────────────────────
  // ══════════════════════════════════════════════════════════════
  const renderModernSection = (
    sectionId: SectionId,
    pageColData: ColumnPageData,
    pageNumber: number
  ) => {
    switch (sectionId) {
      case 'bio': {
        if (!pageColData.showBio || (!profile.bio && !profile.careerObjective)) return null;
        return (
          <section key="bio">
            <h3 className="text-xs sm:text-[13px] font-bold uppercase tracking-widest text-gray-500 mb-3">{label('profile')}</h3>
            {profile.bio && <p className="text-xs sm:text-sm md:text-[14px] text-gray-700 leading-relaxed text-justify">{profile.bio}</p>}
            {profile.careerObjective && (
              <p className="text-xs sm:text-sm md:text-[14px] text-gray-700 leading-relaxed mt-2.5 italic text-justify">{profile.careerObjective}</p>
            )}
          </section>
        );
      }

      case 'experience': {
        if (pageColData.experiences.length === 0) return null;
        return (
          <section key="experience">
            <h3 className="text-xs sm:text-[13px] font-bold uppercase tracking-widest text-gray-500 mb-4">
              {/* Continued only when earlier pages already listed some of the experience entries */}
              {pageColData.experiences[0]?.id !== experiences[0]?.id
                ? `${label('experience')} (${label('continued')})`
                : label('experience')}
            </h3>
            <div className="space-y-5">
              {pageColData.experiences.map(exp => (
                <div
                  key={exp.id}
                  className="relative pl-4 border-l-2 border-gray-200 hover:border-blue-400 transition-colors"
                >
                  <div className="flex flex-wrap justify-between items-baseline gap-2 mb-0.5">
                    <h4 className="font-bold text-gray-900 text-sm sm:text-base">{exp.position}</h4>
                    <span className="text-xs sm:text-[13px] text-gray-500 font-mono">
                      {new Date(exp.startDate).getFullYear()} –{' '}
                      {exp.isCurrent ? label('present') : exp.endDate ? new Date(exp.endDate).getFullYear() : ''}
                    </span>
                  </div>
                  <p className="text-xs sm:text-sm font-semibold text-blue-600 mb-1.5">{exp.company}</p>
                  {exp.description && (
                    <p className="text-xs sm:text-sm text-gray-600 leading-relaxed">{exp.description}</p>
                  )}
                  {exp.achievements && (
                    <ul className="mt-2 space-y-1">
                      {exp.achievements
                        .split('\n')
                        .filter(Boolean)
                        .map((a, i) => (
                          <li key={i} className="text-xs sm:text-sm text-gray-600 flex gap-2 leading-relaxed">
                            <span className="text-blue-500 mt-0.5 shrink-0">•</span>
                            <span>{a}</span>
                          </li>
                        ))}
                    </ul>
                  )}
                  {exp.techStack && (
                    <div className="flex flex-wrap gap-1.5 mt-2.5">
                      {exp.techStack
                        .split(',')
                        .map(t => t.trim())
                        .filter(Boolean)
                        .map(t => (
                          <span
                            key={t}
                            className="px-2 py-0.5 text-xs bg-gray-100 rounded text-gray-700 font-medium"
                          >
                            {t}
                          </span>
                        ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </section>
        );
      }

      case 'education': {
        if (pageColData.education.length === 0) return null;
        return (
          <section key="education">
            <h3 className="text-xs sm:text-[13px] font-bold uppercase tracking-widest text-gray-500 mb-4">{label('education')}</h3>
            <div className="space-y-4">
              {pageColData.education.map(edu => (
                <div
                  key={edu.id}
                  className="relative pl-4 border-l-2 border-gray-200 hover:border-blue-400 transition-colors"
                >
                  <div className="flex flex-wrap justify-between items-baseline gap-2 mb-0.5">
                    <h4 className="font-bold text-gray-900 text-sm sm:text-base">{edu.degree}</h4>
                    <span className="text-xs sm:text-[13px] text-gray-500 font-mono">
                      {new Date(edu.startDate).getFullYear()} –{' '}
                      {edu.isCurrent ? label('present') : edu.endDate ? new Date(edu.endDate).getFullYear() : ''}
                    </span>
                  </div>
                  <p className="text-xs sm:text-sm text-blue-600 font-semibold">{edu.institution}</p>
                  {edu.fieldOfStudy && <p className="text-xs sm:text-sm text-gray-500">{edu.fieldOfStudy}</p>}
                  {edu.description && (
                    <p className="text-xs sm:text-sm text-gray-600 leading-relaxed mt-1">{edu.description}</p>
                  )}
                </div>
              ))}
            </div>
          </section>
        );
      }

      case 'skills': {
        if (pageColData.skillCats.length === 0) return null;
        return (
          <section key="skills">
            <h3 className="text-xs sm:text-[13px] font-bold uppercase tracking-widest text-gray-500 mb-3.5">
              {pageNumber === 1 ? label('technicalSkills') : label('additionalSkills')}
            </h3>
            <div className="space-y-4">
              {pageColData.skillCats.map(cat => (
                <div key={cat}>
                  <h4 className="text-xs font-bold text-gray-750 uppercase tracking-wider mb-2">
                    {categoryLabel(cat)}
                  </h4>
                  <div className="flex flex-wrap gap-1.5">
                    {(skillsByCategory[cat] ?? []).map(skill => (
                      <span
                        key={skill.id}
                        className="px-2.5 py-1 text-xs bg-gray-100 text-gray-700 rounded-md font-medium"
                      >
                        {skill.name}
                      </span>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </section>
        );
      }

      case 'softSkills': {
        if (!pageColData.showSoftSkills || !profile.softSkills) return null;
        return (
          <section key="softSkills">
            <h3 className="text-xs sm:text-[13px] font-bold uppercase tracking-widest text-gray-500 mb-3">{label('softSkills')}</h3>
            <div className="flex flex-wrap gap-1.5">
              {profile.softSkills
                .split(',')
                .map(s => s.trim())
                .filter(Boolean)
                .map(s => (
                  <span
                    key={s}
                    className="px-2.5 py-1 text-xs bg-blue-50 text-blue-700 rounded-full font-medium"
                  >
                    {s}
                  </span>
                ))}
            </div>
          </section>
        );
      }

      case 'languages': {
        if (pageColData.spokenLanguages.length === 0) return null;
        return (
          <section key="languages">
            <h3 className="text-xs sm:text-[13px] font-bold uppercase tracking-widest text-gray-500 mb-3">{label('languages')}</h3>
            <div className="space-y-2.5">
              {pageColData.spokenLanguages.map(lang => (
                <div key={lang.id} className="flex justify-between items-center">
                  <span className="text-xs sm:text-sm text-gray-700 font-semibold">{lang.language}</span>
                  <span className="text-xs text-gray-500 bg-gray-100 px-2.5 py-0.5 rounded-full">
                    {lang.level}
                  </span>
                </div>
              ))}
            </div>
          </section>
        );
      }

      case 'achievements': {
        if (pageColData.achievements.length === 0) return null;
        return (
          <section key="achievements">
            <h3 className="text-xs sm:text-[13px] font-bold uppercase tracking-widest text-gray-500 mb-3">{label('achievements')}</h3>
            <div className="space-y-2.5">
              {pageColData.achievements.map(ach => (
                <div key={ach.id} className="text-xs sm:text-sm">
                  <p className="font-semibold text-gray-800">{ach.title}</p>
                  {ach.description && (
                    <p className="text-gray-600 text-xs sm:text-[13px] mt-0.5">{ach.description}</p>
                  )}
                </div>
              ))}
            </div>
          </section>
        );
      }

      case 'activities': {
        if (pageColData.activities.length === 0) return null;
        return (
          <section key="activities">
            <h3 className="text-xs sm:text-[13px] font-bold uppercase tracking-widest text-gray-500 mb-3">{label('activities')}</h3>
            <div className="space-y-2.5">
              {pageColData.activities.map(act => (
                <div key={act.id} className="text-xs sm:text-sm">
                  <p className="font-semibold text-gray-800">{act.title}</p>
                  {act.description && (
                    <p className="text-gray-600 text-xs sm:text-[13px] mt-0.5">{act.description}</p>
                  )}
                </div>
              ))}
            </div>
          </section>
        );
      }
    }
  };

  return (
    <div className="w-full">
      {/* ── Document Toolbar & Page Controls ── */}
      <div className="max-w-4xl mx-auto mb-6 flex flex-wrap items-center justify-between gap-3 bg-card/60 backdrop-blur-sm border border-border px-3 sm:px-4 py-2.5 rounded-xl print:hidden shadow-xs min-w-0 w-full">
        <div className="flex items-center gap-2 text-xs text-muted-foreground font-medium flex-wrap">
          <FileText className="w-4 h-4 text-primary shrink-0" />
          <span>
            Document format:{' '}
            <strong className="text-foreground font-semibold">
              {isHarvard ? 'Harvard / Oxford Ivy League (Single Column)' : 'Standard Executive (2 Columns)'}
            </strong>
          </span>
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-primary/10 text-primary text-[11px] font-semibold shrink-0">
            {totalPages === 1 ? '1 Page' : `${totalPages} Pages (Auto-paginated)`}
          </span>
        </div>

        {/* Multi-page controls */}
        {totalPages > 1 && (
          <div className="flex items-center gap-2 flex-wrap">
            <div className="flex items-center bg-muted/60 p-0.5 rounded-lg border border-border/50 text-xs">
              <button
                type="button"
                onClick={() => setViewMode('stack')}
                aria-pressed={viewMode === 'stack'}
                className={`px-2.5 py-1 rounded-md transition-colors flex items-center gap-1.5 ${
                  viewMode === 'stack' ? 'bg-card text-foreground font-medium shadow-xs' : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                <Layers className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{label('continuous')}</span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode('paged')}
                aria-pressed={viewMode === 'paged'}
                className={`px-2.5 py-1 rounded-md transition-colors flex items-center gap-1.5 ${
                  viewMode === 'paged' ? 'bg-card text-foreground font-medium shadow-xs' : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                <FileText className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{label('pageTabs')}</span>
              </button>
            </div>

            {viewMode === 'paged' && (
              <div className="flex items-center gap-1 bg-muted/40 p-0.5 rounded-lg border border-border/50">
                <button
                  type="button"
                  disabled={clampedPageTab === 1}
                  onClick={() => setActivePageTab(p => Math.max(p - 1, 1))}
                  className="p-1 rounded text-muted-foreground hover:text-foreground disabled:opacity-30"
                  aria-label={t('pagination.previous')}
                >
                  <ChevronLeft className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
                {Array.from({ length: totalPages }).map((_, i) => (
                  <button
                    key={i + 1}
                    type="button"
                    onClick={() => setActivePageTab(i + 1)}
                    aria-current={clampedPageTab === i + 1 ? 'page' : undefined}
                    className={`px-2 py-0.5 rounded text-xs transition-colors ${
                      clampedPageTab === i + 1
                        ? 'bg-primary text-primary-foreground font-semibold shadow-xs'
                        : 'text-muted-foreground hover:text-foreground'
                    }`}
                  >
                    {t('pagination.page')} {i + 1}
                  </button>
                ))}
                <button
                  type="button"
                  disabled={clampedPageTab === totalPages}
                  onClick={() => setActivePageTab(p => Math.min(p + 1, totalPages))}
                  className="p-1 rounded text-muted-foreground hover:text-foreground disabled:opacity-30"
                  aria-label={t('pagination.next')}
                >
                  <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {/* ── Render Pages ── */}
      <div className="space-y-10 print:space-y-0">
        {isHarvard ? (
          // ── 🏛️ HARVARD PUBLIC VIEW ─────────────────────────────
          harvardPages.map((page, idx) => {
            const isVisible = viewMode === 'stack' || clampedPageTab === page.pageNumber;

            return (
              <div
                key={`harvard-page-${page.pageNumber}`}
                className={isVisible ? "relative print:mb-0" : "relative hidden print:block print:mb-0"}
                data-print-break={idx < totalPages - 1 ? 'page' : undefined}
              >
                {totalPages > 1 && (
                  <div className="max-w-4xl mx-auto flex items-center justify-between mb-2 px-1 text-xs text-muted-foreground print:hidden">
                    <span className="font-semibold uppercase tracking-wider text-[11px] text-amber-800">
                      {label('harvardFormat')} · {label('sheet')} {page.pageNumber} / {totalPages}
                    </span>
                    <span className="text-[11px] italic font-serif opacity-70">
                      {page.pageNumber === 1 ? label('primaryOverview') : label('continuedCredentials')}
                    </span>
                  </div>
                )}

                <ResumeCard3D>
                  <div className="bg-white text-gray-900 p-6 sm:p-10 md:p-12 rounded-sm font-serif min-h-[960px] flex flex-col justify-between shadow-sm min-w-0 w-full">
                    <div>
                      {/* Page 1 Header */}
                      {page.pageNumber === 1 ? (
                        <header className="text-center pb-3.5 border-b-2 border-gray-950 mb-5 sm:mb-6">
                          <h2 className="text-2xl sm:text-3xl md:text-[34px] font-bold font-serif uppercase tracking-widest text-gray-950 mb-1.5">
                            {profile.name}
                          </h2>
                          {profile.title && (
                            <p className="text-xs sm:text-sm md:text-base font-serif italic text-gray-700 mb-2.5">
                              {profile.title}
                            </p>
                          )}
                          <div className="flex flex-wrap items-center justify-center gap-x-3.5 gap-y-1.5 text-xs sm:text-[13.5px] font-serif text-gray-700">
                            {profile.location && (
                              <span className="inline-flex items-center gap-1.5">
                                <MapPin className="w-3.5 h-3.5 text-gray-500 shrink-0" />
                                <span>{profile.location}</span>
                              </span>
                            )}
                            {profile.location && profile.phone && <span className="text-gray-400 select-none">•</span>}
                            {profile.phone && (
                              <span className="inline-flex items-center gap-1.5">
                                <Phone className="w-3.5 h-3.5 text-gray-500 shrink-0" />
                                <span>{profile.phone}</span>
                              </span>
                            )}
                            {((profile.phone || profile.location) && profile.email) && <span className="text-gray-400 select-none">•</span>}
                            {profile.email && (
                              <span className="inline-flex items-center gap-1.5">
                                <Mail className="w-3.5 h-3.5 text-gray-500 shrink-0" />
                                <span>{profile.email}</span>
                              </span>
                            )}
                            {socialLinks.map(link => (
                              <React.Fragment key={link.id}>
                                <span className="text-gray-400 select-none">•</span>
                                <a
                                  href={link.url}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="underline hover:text-gray-950 font-serif"
                                >
                                  {link.platform}
                                </a>
                              </React.Fragment>
                            ))}
                          </div>
                        </header>
                      ) : (
                        <header className="flex items-center justify-between pb-2 border-b-2 border-gray-950 mb-5 sm:mb-6 text-xs sm:text-sm font-serif text-gray-600">
                          <span className="font-bold text-gray-950 uppercase tracking-wider">
                            {profile.name}
                          </span>
                          <span className="italic">
                            Curriculum Vitae — {t('pagination.page')} {page.pageNumber} / {totalPages}
                          </span>
                        </header>
                      )}

                      {/* Single Column Sections */}
                      <div className="space-y-4 sm:space-y-5">
                        {page.sections.map(secSlice => renderHarvardSection(secSlice))}
                      </div>
                    </div>

                    {/* Subtle Harvard Footer */}
                    <footer className="mt-8 pt-3 border-t border-gray-200 flex items-center justify-between text-xs font-serif text-gray-500">
                      <span>{profile.name} — Curriculum Vitae</span>
                      <span>{t('pagination.page')} {page.pageNumber} / {totalPages}</span>
                    </footer>
                  </div>
                </ResumeCard3D>
              </div>
            );
          })
        ) : (
          // ── 📐 MODERN PUBLIC VIEW ──────────────────────────────
          modernPages.map((page, idx) => {
            const isVisible = viewMode === 'stack' || clampedPageTab === page.pageNumber;

            return (
              <div
                key={`modern-page-${page.pageNumber}`}
                className={isVisible ? "relative print:mb-0" : "relative hidden print:block print:mb-0"}
                data-print-break={idx < totalPages - 1 ? 'page' : undefined}
              >
                {totalPages > 1 && (
                  <div className="max-w-4xl mx-auto flex items-center justify-between mb-2 px-1 text-xs text-muted-foreground print:hidden">
                    <span className="font-semibold uppercase tracking-wider text-[11px] text-primary/80">
                      {label('sheet')} {page.pageNumber} / {totalPages}
                    </span>
                    <span className="text-[11px] opacity-70">
                      {page.pageNumber === 1 ? label('primaryOverview') : label('experienceAndCredentials')}
                    </span>
                  </div>
                )}

                <ResumeCard3D>
                  <div className="bg-white text-gray-800 p-6 sm:p-10 md:p-12 rounded-sm font-sans min-h-[880px] flex flex-col justify-between min-w-0 w-full">
                    <div>
                      {page.pageNumber === 1 ? (
                        <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-6 pb-6 border-b-2 border-gray-900 mb-8">
                          <div>
                            <h2 className="text-4xl sm:text-5xl font-extrabold tracking-tight text-gray-900 leading-none mb-2">
                              {profile.name}
                            </h2>
                            <p className="text-lg text-blue-600 font-semibold tracking-wide">{profile.title}</p>
                          </div>
                          <div className="flex flex-col gap-1.5 text-sm text-gray-500 sm:text-right shrink-0">
                            {profile.location && (
                              <div className="flex sm:justify-end items-center gap-1.5">
                                <MapPin className="w-3.5 h-3.5 shrink-0 text-gray-400" />
                                <span>{profile.location}</span>
                              </div>
                            )}
                            {profile.email && (
                              <div className="flex sm:justify-end items-center gap-1.5">
                                <Mail className="w-3.5 h-3.5 shrink-0 text-gray-400" />
                                <span>{profile.email}</span>
                              </div>
                            )}
                            {socialLinks.length > 0 && (
                              <div className="flex flex-wrap sm:justify-end gap-3 mt-1">
                                {socialLinks.map(link => (
                                  <a
                                    key={link.id}
                                    href={link.url}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="text-xs text-blue-600 hover:underline flex items-center gap-1"
                                  >
                                    <DynamicIcon name={link.iconName || link.icon || 'link'} className="w-3.5 h-3.5 text-gray-500" />
                                    <span>{link.platform}</span>
                                  </a>
                                ))}
                              </div>
                            )}
                          </div>
                        </header>
                      ) : (
                        <header className="flex items-center justify-between pb-4 border-b border-gray-200 mb-6 text-xs text-gray-500">
                          <div className="flex items-center gap-2">
                            <span className="font-bold text-gray-900 text-sm">{profile.name}</span>
                            <span className="text-gray-300">|</span>
                            <span className="text-blue-600 font-medium">{profile.title}</span>
                          </div>
                          <div className="font-medium text-gray-400">
                            Curriculum Vitae · {t('pagination.page')} {page.pageNumber} / {totalPages}
                          </div>
                        </header>
                      )}

                      <div className="grid grid-cols-1 lg:grid-cols-[2fr_1px_1fr] print:grid-cols-[2fr_1px_1fr] gap-6 lg:gap-8 min-w-0">
                        <div className="flex flex-col gap-7 min-h-[50px] min-w-0">
                          {page.left.sections.map(secId =>
                            renderModernSection(secId, page.left, page.pageNumber)
                          )}
                        </div>
                        <div className="hidden lg:block bg-gray-100 w-px" />
                        <div className="flex flex-col gap-6 min-h-[50px] min-w-0">
                          {page.right.sections.map(secId =>
                            renderModernSection(secId, page.right, page.pageNumber)
                          )}
                        </div>
                      </div>
                    </div>

                    <footer className="mt-8 pt-4 border-t border-gray-100 flex items-center justify-between text-[10px] text-gray-400">
                      <span>{profile.name} — Curriculum Vitae</span>
                      <span className="font-medium">{t('pagination.page')} {page.pageNumber} / {totalPages}</span>
                    </footer>
                  </div>
                </ResumeCard3D>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
