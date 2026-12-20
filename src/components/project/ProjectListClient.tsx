'use client';

import React, { useMemo, useRef } from 'react';
import { ContentCover } from '@/components/ui/ContentCover';
import Link from 'next/link';
import { ArrowRight, ExternalLink, Github, Search, FolderCode } from 'lucide-react';
import { PaginationControl } from '@/components/ui/PaginationControl';
import { useLanguage } from '@/lib/i18n/context';
import { useSearchParams } from 'next/navigation';

export type PublicProject = {
  id: string;
  title: string;
  slug: string;
  description: string | null;
  thumbnailUrl?: string;
  demoUrl?: string;
  repoUrl?: string;
  status: string;
  featured: boolean;
  technologies: string[];
  publishedAt: string;
  translations?: {
    en?: {
      title?: string;
      description?: string;
      content?: string;
    };
  };
};

const ITEMS_PER_PAGE = 6;

interface ProjectListClientProps {
  projects: PublicProject[];
}

export function ProjectListClient({ projects }: ProjectListClientProps) {
  const { isEn, t } = useLanguage();
  const searchParams = useSearchParams();
  const search = searchParams.get('q') ?? '';
  const searchEdited = useRef(false);
  const selectedTag = searchParams.get('tech') ?? 'ALL';
  const requestedPage = Number(searchParams.get('page'));

  const setFilters = (changes: Record<string, string | null>, replace = false) => {
    const url = new URL(window.location.href);
    for (const [key, value] of Object.entries(changes)) {
      if (value) url.searchParams.set(key, value);
      else url.searchParams.delete(key);
    }
    if (url.href === window.location.href) return;
    if (replace) window.history.replaceState(null, '', url);
    else window.history.pushState(null, '', url);
  };

  // Extract all unique technologies
  const allTechnologies = useMemo(() => {
    const set = new Set<string>();
    projects.forEach(p => p.technologies.forEach(t => set.add(t)));
    return Array.from(set).sort();
  }, [projects]);

  // Filter projects
  const filteredProjects = useMemo(() => {
    return projects.filter(project => {
      // Tag filter
      if (selectedTag !== 'ALL' && !project.technologies.includes(selectedTag)) {
        return false;
      }

      // Search query (matches title, slug, description, or technologies, in both VI and EN)
      if (search.trim()) {
        const q = search.toLowerCase().trim();
        const transEn = project.translations?.en;
        const matchTitle =
          project.title.toLowerCase().includes(q) ||
          (transEn?.title ? transEn.title.toLowerCase().includes(q) : false);
        const matchSlug = project.slug.toLowerCase().includes(q);
        const matchDesc =
          (project.description ?? '').toLowerCase().includes(q) ||
          (transEn?.description ? transEn.description.toLowerCase().includes(q) : false);
        const matchTech = project.technologies.some(t => t.toLowerCase().includes(q));
        if (!matchTitle && !matchSlug && !matchDesc && !matchTech) return false;
      }

      return true;
    });
  }, [projects, selectedTag, search]);

  // Pagination
  const totalPages = Math.ceil(filteredProjects.length / ITEMS_PER_PAGE) || 1;
  const currentPage = Number.isSafeInteger(requestedPage) ? Math.min(totalPages, Math.max(1, requestedPage)) : 1;
  const paginatedProjects = useMemo(() => {
    const start = (currentPage - 1) * ITEMS_PER_PAGE;
    return filteredProjects.slice(start, start + ITEMS_PER_PAGE);
  }, [filteredProjects, currentPage]);

  const handleTagClick = (tag: string) => setFilters({ tech: tag === 'ALL' ? null : tag, page: null });
  const handleSearchChange = (q: string) => {
    setFilters({ q, page: null }, searchEdited.current);
    searchEdited.current = true;
  };
  const handleClearFilters = () => setFilters({ q: null, tech: null, page: null });

  const isFiltering = search.trim() !== '' || selectedTag !== 'ALL';

  return (
    <div className="space-y-8 min-w-0 w-full">
      {/* Search & Filter Controls */}
      <div className="p-4 rounded-2xl border border-border/70 bg-card shadow-sm space-y-3 min-w-0">
        {/* Search input */}
        <div className="relative w-full">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground pointer-events-none" aria-hidden="true" />
          <input
            type="search"
            aria-label={t('common.search')}
            placeholder={t('project.searchPlaceholder')}
            value={search}
              onBlur={() => { searchEdited.current = false; }}
            onChange={e => handleSearchChange(e.target.value)}
            className="w-full pl-10 pr-4 py-2.5 text-sm rounded-xl border border-border bg-background text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/30 transition-all"
          />
        </div>

        {/* Technology Tag Pills */}
        {allTechnologies.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-border/50">
            <span className="text-xs font-semibold text-muted-foreground mr-0.5">{t('project.filterByTech')}</span>
            <button
              type="button"
              aria-pressed={selectedTag === 'ALL'}
              onClick={() => handleTagClick('ALL')}
              className={`px-2.5 py-1 rounded-full text-xs font-semibold transition-all ${
                selectedTag === 'ALL'
                  ? 'bg-foreground text-background'
                  : 'bg-muted/70 hover:bg-muted text-muted-foreground hover:text-foreground'
              }`}
            >
              {t('common.all')} ({projects.length})
            </button>
            {allTechnologies.map(tech => {
              const count = projects.filter(p => p.technologies.includes(tech)).length;
              return (
                <button
                  key={tech}
                  type="button"
                  aria-pressed={selectedTag === tech}
                  onClick={() => handleTagClick(tech)}
                  className={`px-2.5 py-1 rounded-full text-xs font-semibold transition-all ${
                    selectedTag === tech
                      ? 'bg-primary text-primary-foreground'
                      : 'bg-muted/70 hover:bg-muted text-muted-foreground hover:text-foreground'
                  }`}
                >
                  {tech} <span className="opacity-60 text-[10px]">({count})</span>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Filter status / Reset hint */}
      {isFiltering && (
        <div className="flex items-center justify-between text-xs text-muted-foreground px-1">
          <p aria-live="polite">
            {t('project.foundProjects')} <span className="font-semibold text-foreground">{filteredProjects.length}</span>{' '}
            {filteredProjects.length === 1 ? t('project.matchingProject') : t('project.matchingProjects')}
            {selectedTag !== 'ALL' && (
              <span className="ml-1 text-primary">
                {t('project.withTech')} <span className="font-bold">#{selectedTag}</span>
              </span>
            )}
          </p>
          <button
            type="button"
            onClick={handleClearFilters}
            className="text-primary hover:underline font-semibold cursor-pointer"
          >
            {t('common.clearFilters')}
          </button>
        </div>
      )}

      {/* Projects Grid */}
      {paginatedProjects.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-16 text-center rounded-2xl border border-border bg-card p-8">
          <FolderCode className="h-10 w-10 mb-3 text-muted-foreground/40" aria-hidden="true" />
          <h3 className="text-base font-semibold text-foreground mb-1">{t('project.noProjectsFound')}</h3>
          <p className="text-sm text-muted-foreground max-w-sm mb-4">
            {t('project.noProjectsDesc')}
          </p>
          <button
            type="button"
            onClick={handleClearFilters}
            className="px-4 py-2 text-xs font-semibold rounded-xl border border-border bg-muted/60 hover:bg-muted text-foreground transition-colors cursor-pointer"
          >
            {t('common.clearFilters')}
          </button>
        </div>
      ) : (
        <div className="grid md:grid-cols-2 gap-5">
          {paginatedProjects.map(project => {
            const projectTitle =
              isEn && project.translations?.en?.title
                ? project.translations.en.title
                : project.title;
            const projectDesc =
              isEn && project.translations?.en?.description !== undefined
                ? project.translations.en.description
                : project.description;

            return (
              // The title link is stretched over the whole card; links and chips sit above it (z-10)
              <article
                key={project.id}
                className={`group relative flex flex-col justify-between p-6 rounded-2xl border bg-card hover:shadow-md transition-all duration-200 focus-within:ring-2 focus-within:ring-ring ${
                  project.featured
                    ? 'border-primary/30 hover:border-primary/50'
                    : 'border-border/70 hover:border-border'
                }`}
              >
                <div>
                  <ContentCover src={project.thumbnailUrl} />
                  <div className="flex items-start justify-between gap-2.5 mb-2.5">
                    <div className="flex items-center gap-2 flex-wrap min-w-0 flex-1">
                      <h2 className="text-base sm:text-lg font-bold text-foreground group-hover:text-primary transition-colors line-clamp-1 break-words">
                        <Link
                          href={`/project/${project.slug}`}
                          className="after:absolute after:inset-0 after:rounded-2xl focus:outline-none"
                        >
                          {projectTitle}
                        </Link>
                      </h2>
                      {project.featured && (
                        <span className="px-2 py-0.5 text-[10px] font-black uppercase tracking-wider rounded-full bg-primary/10 text-primary border border-primary/20 shrink-0">
                          ★ {t('project.featured')}
                        </span>
                      )}
                    </div>

                    {/* External links */}
                    <div className="relative z-10 flex items-center gap-1 shrink-0">
                      {project.repoUrl && (
                        <a
                          href={project.repoUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          aria-label={t('project.code')}
                          title={t('project.code')}
                          className="p-1.5 text-muted-foreground hover:text-foreground transition-colors rounded-lg hover:bg-muted"
                        >
                          <Github className="h-4 w-4" aria-hidden="true" />
                        </a>
                      )}
                      {project.demoUrl && (
                        <a
                          href={project.demoUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          aria-label={t('project.demo')}
                          title={t('project.demo')}
                          className="p-1.5 text-muted-foreground hover:text-foreground transition-colors rounded-lg hover:bg-muted"
                        >
                          <ExternalLink className="h-4 w-4" aria-hidden="true" />
                        </a>
                      )}
                    </div>
                  </div>

                  {projectDesc && (
                    <p className="text-sm text-muted-foreground mb-4 leading-relaxed line-clamp-2">
                      {projectDesc}
                    </p>
                  )}
                </div>

                <div>
                  {/* Tech tags */}
                  <div className="relative z-10 flex flex-wrap gap-1.5 mb-4">
                    {project.technologies.map(tech => (
                      <button
                        type="button"
                        key={tech}
                        onClick={() => handleTagClick(tech)}
                        aria-pressed={selectedTag === tech}
                        aria-label={`${t('project.withTech')} ${tech}`}
                        className={`px-2 py-0.5 text-xs rounded-md cursor-pointer transition-colors font-medium ${
                          selectedTag === tech
                            ? 'bg-primary text-primary-foreground'
                            : 'bg-muted text-muted-foreground hover:text-foreground hover:bg-muted/80'
                        }`}
                      >
                        {tech}
                      </button>
                    ))}
                  </div>

                  {/* Footer link */}
                  <div className="pt-3.5 border-t border-border/50 flex items-center justify-end">
                    <span
                      aria-hidden="true"
                      className="inline-flex items-center gap-1.5 text-xs font-bold text-muted-foreground group-hover:text-primary group-hover:gap-2.5 transition-all duration-200"
                    >
                      {t('project.viewDetails')} <ArrowRight className="h-3.5 w-3.5" />
                    </span>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Pagination */}
      {filteredProjects.length > 0 && (
        <PaginationControl
          currentPage={currentPage}
          totalPages={totalPages}
          totalItems={filteredProjects.length}
          pageSize={ITEMS_PER_PAGE}
          onPageChange={page => setFilters({ page: page > 1 ? String(page) : null })}
          className="pt-4"
        />
      )}
    </div>
  );
}
