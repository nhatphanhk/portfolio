import 'server-only';
import DOMPurify from 'isomorphic-dompurify';
import { filterIframe, RICH_CONTENT_SANITIZE_CONFIG } from '@/lib/blog-utils';

// Embeds are only allowed from known hosts (YouTube, Vimeo, CodeSandbox, …).
DOMPurify.addHook('uponSanitizeElement', filterIframe);

/**
 * Sanitizes rich HTML (blog/project bodies, AI translations) **before it is stored**, with the
 * same allow-list the client renderer (`BlogContent`) uses. Server-rendered markup is sent to
 * the browser before client-side DOMPurify runs, so storing clean HTML is what actually
 * prevents stored XSS.
 */
export function sanitizeRichHtml(html: string | null | undefined): string {
  if (!html) return '';
  return DOMPurify.sanitize(html, RICH_CONTENT_SANITIZE_CONFIG);
}
