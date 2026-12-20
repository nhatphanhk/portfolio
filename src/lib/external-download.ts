import 'server-only';
import { lookup } from 'node:dns/promises';
import { request as httpRequest } from 'node:http';
import { request as httpsRequest } from 'node:https';
import { isIP } from 'node:net';
import { isSafePublicUrl } from './rate-limit';

export async function downloadPublicFile(input: string, limit: number, timeout: number, headers?: Record<string, string>) {
  const url = new URL(input);
  if (url.username || url.password || !isSafePublicUrl(url.href)) throw new Error('Invalid external URL');
  const signal = AbortSignal.timeout(timeout);
  const hostname = url.hostname.replace(/^\[|\]$/g, '');
  const family = isIP(hostname);
  const addresses = family ? [{ address: hostname, family }] : await lookup(hostname, { all: true });
  if (!addresses.length || addresses.some(({ address, family }) => {
    const host = family === 6 ? '[' + address + ']' : address;
    return !isSafePublicUrl('http://' + host);
  })) throw new Error('External URL resolves to a restricted address');
  signal.throwIfAborted();

  const selected = addresses[0];
  const request = url.protocol === 'https:' ? httpsRequest : httpRequest;
  return new Promise<{ buffer: Buffer; contentType?: string }>((resolve, reject) => {
    const outgoing = request(url, {
      signal, headers, family: selected.family,
      lookup: (_, __, callback) => callback(null, selected.address, selected.family),
    }, async response => {
      try {
        const status = response.statusCode ?? 0;
        if (status < 200 || status >= 300) throw new Error('External download returned HTTP ' + status);
        if (Number(response.headers['content-length']) > limit) throw new Error('External file exceeds size limit');
        const chunks: Buffer[] = [];
        let length = 0;
        for await (const chunk of response) {
          length += chunk.length;
          if (length > limit) throw new Error('External file exceeds size limit');
          chunks.push(chunk);
        }
        resolve({ buffer: Buffer.concat(chunks, length), contentType: response.headers['content-type'] });
      } catch (error) {
        response.destroy();
        reject(error);
      }
    });
    outgoing.on('error', reject);
    outgoing.end();
  });
}
