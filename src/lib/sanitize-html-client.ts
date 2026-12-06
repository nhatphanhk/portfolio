import DOMPurify from 'dompurify';
import { filterIframe, RICH_CONTENT_SANITIZE_CONFIG, sanitizeBasicServer } from './blog-utils';

if (typeof window !== 'undefined') DOMPurify.addHook('uponSanitizeElement', filterIframe);

export function sanitizeRichHtmlForPreview(html: string) {
  if (typeof window === 'undefined') return sanitizeBasicServer(html);
  return DOMPurify.sanitize(html, RICH_CONTENT_SANITIZE_CONFIG);
}
