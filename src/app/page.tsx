import { getPublicSkillsByCategory } from '@/lib/actions/skill';
import { MainLayout } from '@/components';
import { HeroSection } from '@/components/hero-section/HeroSection';
import { AboutSection } from '@/components/hero-section/AboutSection';
import { SkillsSection } from '@/components/hero-section/SkillsSection';
import { BPSCSection } from '@/components/hero-section/BPSCSection';
import { ContactBannerSection } from '@/components/hero-section/ContactBannerSection';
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
      <SkillsSection skills={topSkills} locale={locale} />
      <BPSCSection projects={projects} blogs={blogs} certs={certs} content={siteContent} />
      <ContactBannerSection locale={locale} />
    </MainLayout>
  );
}
