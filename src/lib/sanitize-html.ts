import 'server-only';
import { filterIframe, RICH_CONTENT_SANITIZE_CONFIG } from '@/lib/blog-utils';

type Purifier = typeof import('isomorphic-dompurify').default;
let purifierPromise: Promise<Purifier> | null = null;

function getPurifier(): Promise<Purifier> {
  if (!purifierPromise) {
    purifierPromise = import('isomorphic-dompurify')
      .then(mod => {
        const purify = mod.default;
        // Embeds are only allowed from known hosts (YouTube, Vimeo, CodeSandbox, …).
        purify.addHook('uponSanitizeElement', filterIframe);
        return purify;
      })
      .catch(err => {
        purifierPromise = null;
        throw err;
      });
  }
  return purifierPromise;
}

/**
 * Sanitizes rich HTML (blog/project bodies, AI translations) **before it is stored**, with the
 * same allow-list the client renderer (`BlogContent`) uses. Server-rendered markup is sent to
 * the browser before client-side DOMPurify runs, so storing clean HTML is what actually
 * prevents stored XSS.
 *
 * Lazy-loads `isomorphic-dompurify` (and its `jsdom` dependency) only when a write/translation
 * runs, avoiding unnecessary `jsdom` initialization on public read paths.
 */
export async function sanitizeRichHtml(html: string | null | undefined): Promise<string> {
  if (!html) return '';
  const purify = await getPurifier();
  return purify.sanitize(html, RICH_CONTENT_SANITIZE_CONFIG);
}
