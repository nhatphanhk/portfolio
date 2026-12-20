'use client';

import React, { useState, useMemo, useEffect, useRef } from 'react';
import Link from 'next/link';
import { useLanguage } from '@/lib/i18n/context';
import { BlogContent } from '@/components/blog/BlogContent';
import { BlogOutline } from '@/components/blog/BlogOutline';
import { SeriesNav, type SeriesData } from '@/components/blog/SeriesNav';
import { extractHeadings } from '@/lib/blog-utils';
import { Clock, Sparkles, Loader2, Globe } from 'lucide-react';
import { toast } from 'sonner';
import { formatDate } from '@/lib/utils';

export interface BlogPostData {
  hasEnglishTranslation?: boolean;
  id: string;
  title: string;
  slug: string;
  excerpt: string;
  content: string;
  publishedAt: string;
  readTime: number;
  tags: string[];
  seriesId?: string;
  series?: { id: string; title: string; slug: string } | null;
}

export interface DBTranslation {
  locale: string;
  title?: string | null;
  excerpt?: string | null;
  content?: string | null;
}

interface BlogPostDetailClientProps {
  post: BlogPostData;
  seriesData?: SeriesData | null;
  isAdmin?: boolean;
  related?: { id: string; slug: string; title: string }[];
}

export function BlogPostDetailClient({ post, seriesData, related = [], isAdmin = false }: BlogPostDetailClientProps) {
  const { locale, t, setLocale } = useLanguage();
  const [translations, setTranslations] = useState<DBTranslation[]>([]);
  const [isTranslating, setIsTranslating] = useState(false);
  const articleRef = useRef<HTMLElement>(null);
  const progressRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const update = () => {
      const article = articleRef.current;
      if (!article || !progressRef.current) return;
      const { top, height } = article.getBoundingClientRect();
      const progress = Math.min(1, Math.max(0, (window.innerHeight - top) / height));
      progressRef.current.style.transform = 'scaleX(' + progress + ')';
    };
    update();
    window.addEventListener('scroll', update, { passive: true });
    window.addEventListener('resize', update);
    return () => {
      window.removeEventListener('scroll', update);
      window.removeEventListener('resize', update);
    };
  }, []);

  useEffect(() => {
    const sessionKey = 'viewed_blog_' + post.id;
    if (sessionStorage.getItem(sessionKey)) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const waitForReading = () => {
      clearTimeout(timer);
      if (document.hidden || sessionStorage.getItem(sessionKey)) return;
      timer = setTimeout(() => {
        sessionStorage.setItem(sessionKey, 'true');
        fetch('/api/blogs/' + post.id + '/view', { method: 'POST' })
          .then(response => response.json())
          .then(data => { if (!data?.ok) sessionStorage.removeItem(sessionKey); })
          .catch(() => sessionStorage.removeItem(sessionKey));
      }, 5000);
    };
    waitForReading();
    document.addEventListener('visibilitychange', waitForReading);
    return () => {
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', waitForReading);
    };
  }, [post.id]);

  // Posts are authored in Vietnamese; stored translations are English (locale 'en').
  const activeTranslation = useMemo(() => {
    if (locale !== 'en') return null; // Vietnamese readers get the original
    return translations.find(tr => tr.locale === 'en') || null;
  }, [locale, translations]);

  const currentTitle = activeTranslation?.title || post.title;
  const currentExcerpt = activeTranslation?.excerpt || post.excerpt;
  const currentContent = activeTranslation?.content || post.content;

  // Extract headings dynamically for Table of Contents
  const headings = useMemo(() => {
    return extractHeadings(currentContent);
  }, [currentContent]);

  const handleRequestAITranslation = async () => {
    setIsTranslating(true);
    toast.info(t('blog.translating'));

    try {
      const res = await fetch('/api/translate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          blogId: post.id,
          title: post.title,
          excerpt: post.excerpt,
          content: post.content,
          targetLocale: 'en',
        }),
      });

      const data = await res.json();
      if (data.ok && data.translation) {
        setTranslations(prev => [
          ...prev.filter(t => t.locale !== 'en'),
          {
            locale: 'en',
            title: data.translation.title,
            excerpt: data.translation.excerpt,
            content: data.translation.content,
          },
        ]);
        toast.success(t('blog.translateSuccess'));
      } else {
        toast.error(data.error || 'Translation failed');
      }
    } catch (err) {
      console.error(err);
      toast.error(t('blog.translateFailed'));
    } finally {
      setIsTranslating(false);
    }
  };

  return (
    <div className="grid w-full min-w-0 gap-6 xl:grid-cols-[minmax(0,1fr)_18rem] xl:gap-10 2xl:grid-cols-[minmax(0,1fr)_20rem]">
      {/* Article in elevated reading canvas to guarantee visual focus */}
      <article ref={articleRef} className="reading-canvas flex-1 min-w-0 max-w-4xl p-5 sm:p-8 md:p-12 w-full">
        <div className="sticky top-16 z-20 -mx-5 h-0 sm:-mx-8 md:-mx-12" aria-hidden="true">
          <div ref={progressRef} className="h-0.5 origin-left scale-x-0 bg-primary" />
        </div>
        {/* Article header */}
        <header className="mb-10 min-w-0">
          {post.hasEnglishTranslation && <button type="button" onClick={() => setLocale(locale === 'en' ? 'vi' : 'en')}
            className="mb-4 inline-flex min-h-11 items-center text-sm font-semibold text-primary-ink hover:underline">
            {locale === 'en' ? 'Xem bản gốc tiếng Việt' : 'Read in English'}
          </button>}
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
            <div className="flex flex-wrap gap-2">
              {post.tags.map(tag => (
                <Link
                  key={tag}
                  href={`/blog?tag=${encodeURIComponent(tag)}`}
                  className="px-2.5 py-0.5 text-xs bg-primary/10 text-primary rounded-full font-medium hover:bg-primary/20 transition-colors"
                >
                  {tag}
                </Link>
              ))}
            </div>

            {/* AI Translation Status / Trigger Badge */}
            {locale === 'en' && (
              <div>
                {(activeTranslation || post.hasEnglishTranslation) ? (
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-green-500/10 text-green-700 border border-green-500/20">
                    <Globe className="w-3.5 h-3.5" />
                    {t('blog.translatedBadge')}
                  </span>
                ) : isAdmin ? (
                  <button
                    type="button"
                    onClick={handleRequestAITranslation}
                    disabled={isTranslating}
                    className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-purple-500/10 text-purple-700 border border-purple-500/30 hover:bg-purple-500/20 transition-all cursor-pointer shadow-2xs"
                  >
                    {isTranslating ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Sparkles className="w-3.5 h-3.5 text-purple-600" />
                    )}
                    {isTranslating ? t('blog.translating') : t('blog.aiTranslate')}
                  </button>
                ) : null}
              </div>
            )}
          </div>

          <h1 className="text-3xl sm:text-4xl md:text-5xl font-extrabold text-foreground mb-3 leading-tight tracking-tight break-words">
            {currentTitle}
          </h1>

          <div className="flex items-center gap-4 text-xs text-muted-foreground flex-wrap">
            <time dateTime={post.publishedAt}>
              {formatDate(post.publishedAt, locale, 'long')}
            </time>
            <span>·</span>
            <span className="flex items-center gap-1">
              <Clock className="h-3 w-3" />
              {post.readTime} {t('common.readingTime')}
            </span>
          </div>

          {currentExcerpt && (
            <p className="mt-6 text-base sm:text-lg text-muted-foreground leading-relaxed italic border-l-4 border-primary/30 pl-4 bg-muted/30 py-3 rounded-r-lg break-words">
              {currentExcerpt}
            </p>
          )}
        </header>

        {/* Mobile Table of Contents */}


        {/* Article content */}
        <BlogContent html={currentContent} />

        {/* Series Navigation (if in a series) */}
        {seriesData && <SeriesNav seriesData={seriesData} currentBlogId={post.id} />}
        {related.length > 0 && <section className="mt-10 border-t pt-6">
          <h2 className="text-lg font-bold">{locale === 'vi' ? 'Bài viết liên quan' : 'Related posts'}</h2>
          <ul className="mt-3 space-y-2">
            {related.map(item => <li key={item.id}><Link className="text-primary-ink hover:underline"
              href={'/blog/' + item.slug}>{item.title}</Link></li>)}
          </ul>
        </section>}
      </article>
      <aside className="order-first min-w-0 xl:order-last">
          <div className="xl:sticky xl:top-28">
          <BlogOutline headings={headings} readTime={`${post.readTime} ${t('common.readingTime')}`} />
          </div>
        </aside>

    </div>
  );
}
