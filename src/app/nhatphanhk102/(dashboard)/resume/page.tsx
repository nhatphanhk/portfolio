import {
  getProfileForAdmin,
  getResumeSectionLayout,
  getExperiencesForAdmin,
  getSocialLinksForAdmin,
  getEducation,
  getAchievements,
  getSpokenLanguages,
  getActivities,
  getSkillsByCategory,
} from '@/lib/actions/about';
import { AdminResumeClient } from './client';
import type { Metadata } from 'next';

export const metadata: Metadata = { title: 'Resume — Admin' };

export default async function AdminAboutPage() {
  const [profile, experiences, socialLinks, education, achievements, spokenLanguages, activities, skillsByCategory, sectionLayout] =
    await Promise.all([
      getProfileForAdmin(),
      getExperiencesForAdmin(),
      getSocialLinksForAdmin(),
      getEducation(),
      getAchievements(),
      getSpokenLanguages(),
      getActivities(),
      getSkillsByCategory(),
      getResumeSectionLayout(),
    ]);

  return (
    <AdminResumeClient
      profile={profile}
      savedSectionLayout={sectionLayout}
      experiences={experiences}
      socialLinks={socialLinks}
      education={education}
      achievements={achievements}
      spokenLanguages={spokenLanguages}
      activities={activities}
      skillsByCategory={skillsByCategory}
    />
  );
}
