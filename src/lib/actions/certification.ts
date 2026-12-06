'use server';

import { revalidatePath, updateTag, unstable_cache } from 'next/cache';
import { prisma } from '@/lib/db';
import { z } from 'zod';
import { ensureAdmin } from '@/lib/auth-utils';

const certSchema = z.object({
  name: z.string().min(3).max(255),
  issuer: z.string().min(1).max(255),
  issueDate: z.string().min(1, 'Issue date required'),
  expiryDate: z.string().optional().or(z.literal('')),
  credentialId: z.string().max(255).optional().or(z.literal('')),
  credentialUrl: z.string().url().optional().or(z.literal('')),
  logoUrl: z.url().optional().or(z.literal('')),
  description: z.string().max(1000).optional().or(z.literal('')),
  status: z.enum(['ACTIVE', 'EXPIRED']),
});

export type CertificationFormData = z.infer<typeof certSchema>;

export async function createCertification(formData: CertificationFormData) {
  await ensureAdmin();
  const parsed = certSchema.safeParse(formData);
  if (!parsed.success)
    return { ok: false, error: parsed.error.flatten().fieldErrors };

  const { expiryDate, credentialId, credentialUrl, logoUrl, description, ...rest } =
    parsed.data;
  await prisma.certification.create({
    data: {
      ...rest,
      issueDate: new Date(rest.issueDate),
      expiryDate: expiryDate ? new Date(expiryDate) : undefined,
      credentialId: credentialId || undefined,
      credentialUrl: credentialUrl || undefined,
      logoUrl: logoUrl || undefined,
      description: description || undefined,
    },
  });

  updateTag('certifications');
  revalidatePath('/nhatphanhk102/certifications');
  revalidatePath('/certifications');
  revalidatePath('/journey');
  revalidatePath('/');
  return { ok: true };
}

export async function updateCertification(
  id: string,
  formData: CertificationFormData
) {
  await ensureAdmin();
  const parsed = certSchema.safeParse(formData);
  if (!parsed.success)
    return { ok: false, error: parsed.error.flatten().fieldErrors };

  const { expiryDate, credentialId, credentialUrl, logoUrl, description, ...rest } =
    parsed.data;
  await prisma.certification.update({
    where: { id },
    data: {
      ...rest,
      issueDate: new Date(rest.issueDate),
      expiryDate: expiryDate ? new Date(expiryDate) : null,
      credentialId: credentialId || null,
      credentialUrl: credentialUrl || null,
      logoUrl: logoUrl || null,
      description: description || null,
    },
  });

  updateTag('certifications');
  revalidatePath('/nhatphanhk102/certifications');
  revalidatePath('/certifications');
  revalidatePath('/journey');
  revalidatePath('/');
  return { ok: true };
}

export async function deleteCertification(id: string) {
  await ensureAdmin();
  await prisma.certification.delete({ where: { id } });
  updateTag('certifications');
  revalidatePath('/nhatphanhk102/certifications');
  revalidatePath('/certifications');
  revalidatePath('/journey');
  revalidatePath('/');
  return { ok: true };
}

export async function getAllCertificationsFromDb() {
  await ensureAdmin();
  return prisma.certification.findMany({
    orderBy: [{ status: 'asc' }, { issueDate: 'desc' }],
  });
}

export async function getPublicCertifications() {
  return unstable_cache(
    async () => {
      try {
        const certs = await prisma.certification.findMany({
          orderBy: [{ status: 'asc' }, { issueDate: 'desc' }],
        });
        return certs.map(c => ({
          id: c.id,
          name: c.name,
          issuer: c.issuer,
          issueDate: c.issueDate.toISOString(),
          expiryDate: c.expiryDate?.toISOString() || undefined,
          credentialId: c.credentialId || undefined,
          credentialUrl: c.credentialUrl || undefined,
          description: c.description || undefined,
          logoUrl: c.logoUrl || undefined,
          status: c.status,
        }));
      } catch (error) {
        console.error('Error fetching public certifications from db:', error);
        return [];
      }
    },
    ['public-certifications'],
    { revalidate: 3600, tags: ['certifications'] }
  )();
}

