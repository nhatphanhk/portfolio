import { getApiDocs } from '@/lib/swagger';
import SwaggerUIClient from '@/components/SwaggerUIClient';
import { ensureAdmin } from '@/lib/auth-utils';
import { redirect } from 'next/navigation';

export default async function ApiDocPage() {
  try {
    await ensureAdmin();
  } catch {
    redirect('/nhatphanhk102/login');
  }

  const spec = await getApiDocs();

  return (
    <section className="container mx-auto p-4 max-w-5xl bg-white min-h-screen">
      <div className="rounded-xl overflow-hidden">
        <SwaggerUIClient spec={spec} />
      </div>
    </section>
  );
}
