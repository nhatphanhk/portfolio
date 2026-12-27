import Link from 'next/link';
import { getPublicSkillsByCategory } from '@/lib/actions/skill';
import { MainLayout } from '@/components';
import { HeroSection } from '@/components/hero-section/HeroSection';
import { AboutSection } from '@/components/hero-section/AboutSection';
import { BPSCSection } from '@/components/hero-section/BPSCSection';
import { Reveal } from '@/components/hero-section/Reveal';
import type { Metadata } from 'next';
import { buildOpenGraph, SITE_URL } from '@/lib/constants';
import { getProfile, getSocialLinks } from '@/lib/actions/about';
import { getPublicProjects } from '@/lib/actions/project';
import { getPublicBlogs } from '@/lib/actions/blog';
import { getPublicCertifications } from '@/lib/actions/certification';
import { getSiteContentRecord } from '@/lib/actions/site-content';
import { getServerLocale } from '@/lib/i18n/server';

export async function generateMetadata(): Promise<Metadata> {
  const locale = await getServerLocale();
  const isEn = locale === 'en';

  const title = isEn ? 'nhatphanhk102 | Software Engineer & Tech Portfolio' : 'nhatphanhk102 | Kỹ Sư Phần Mềm & Portfolio';
  const description = isEn
    ? 'Full-stack software engineering portfolio, featured projects, technical blog series, and professional resume.'
    : 'Portfolio cá nhân, các dự án tiêu biểu, chuỗi bài viết kỹ thuật và hồ sơ năng lực chuyên môn.';

  return {
    title: {
      absolute: title,
    },
    description,
    openGraph: buildOpenGraph({ title, description, path: '/', locale }),
  };
}

// Edge caching for high-traffic defense: revalidate every 1 hour.
// Content changes made in Admin are instantly refreshed via revalidatePath.
export const revalidate = 3600;

export default async function Home() {
  const locale = await getServerLocale();
  const [profile, socialLinks, projects, blogs, certs, siteContent, skills] = await Promise.all([
    getProfile(locale),
    getSocialLinks(),
    getPublicProjects(locale),
    getPublicBlogs(locale),
    getPublicCertifications(),
    getSiteContentRecord(locale),
    getPublicSkillsByCategory(),
  ]);

  const topSkills = Object.values(skills).flat().filter(skill => skill.slug && skill.featured).slice(0, 8);

  const person = JSON.stringify({
    '@context': 'https://schema.org', '@type': 'Person', name: profile.name,
    jobTitle: profile.title, url: SITE_URL, sameAs: socialLinks.map(link => link.url),
  }).replace(/</g, '\\u003c');
  return (
    <MainLayout>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: person }} />
      <HeroSection profile={profile} socialLinks={socialLinks} content={siteContent} />
      <AboutSection profile={profile} content={siteContent} />
      {topSkills.length > 0 && <section className="mx-auto w-full max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
        <h2 className="mb-4 text-xl font-bold">{locale === 'vi' ? 'Kỹ năng mũi nhọn' : 'Featured skills'}</h2>
        <Reveal name="skills" stagger className="flex flex-wrap gap-2">
          {topSkills.map(skill => <Link key={skill.id} href={'/skills/' + skill.slug}
            className="inline-flex min-h-11 items-center rounded-full border border-border bg-card px-4 text-sm font-semibold hover:text-primary-ink">
            {skill.name}
          </Link>)}
        </Reveal>
      </section>}
      <BPSCSection projects={projects} blogs={blogs} certs={certs} content={siteContent} />
      <section className="mx-auto my-12 w-full max-w-7xl px-4 sm:px-6 lg:px-8">
        <Reveal name="contact" className="flex flex-wrap items-center justify-between gap-5 rounded-2xl border border-border bg-card px-6 py-8 sm:px-10">
          <h2 className="text-2xl font-bold">{locale === 'vi' ? 'Cùng trao đổi về dự án của bạn' : 'Let’s talk about your project'}</h2>
          <Link href="/contact" className="inline-flex min-h-11 items-center rounded-lg bg-primary px-5 text-sm font-bold text-primary-foreground">
            {locale === 'vi' ? 'Liên hệ' : 'Get in touch'}
          </Link>
        </Reveal>
      </section>
    </MainLayout>
  );
}
