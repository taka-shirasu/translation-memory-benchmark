export function requireLocal(request: Request) {
  const url = new URL(request.url);
  const loopback = new Set(['localhost', '127.0.0.1', '[::1]']);
  if (!loopback.has(url.hostname)) throw new Error('Local requests only');
  const origin = request.headers.get('origin');
  if (request.headers.get('sec-fetch-site') === 'cross-site') throw new Error('Same-origin requests only');
  if (origin) {
    // Next.js can construct Request.url with its bind hostname instead of the
    // browser's localhost spelling. Treat loopback aliases as the same local
    // origin, while retaining protocol, port and cross-site restrictions.
    const source = new URL(origin);
    if (!loopback.has(source.hostname) || source.protocol !== url.protocol || source.port !== url.port) throw new Error('Same-origin requests only');
  }
}
export function failure(message: string, status = 400) {
  return Response.json({ error: message }, { status });
}
