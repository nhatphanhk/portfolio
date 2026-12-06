export function isSameOrigin(request: Request): boolean {
  const origin = request.headers.get('origin');
  if (!origin) return request.headers.get('sec-fetch-site') !== 'cross-site';
  try {
    const expected = new URL(request.url);
    const host = request.headers.get('host') ?? expected.host;
    return new URL(origin).origin === new URL(expected.protocol + '//' + host).origin;
  } catch {
    return false;
  }
}
