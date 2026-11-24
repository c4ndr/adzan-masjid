import type { NextRequest } from 'next/server';

// App ini di belakang tunnel Cloudflare — header paling bisa dipercaya untuk IP asli
// pengunjung adalah cf-connecting-ip, baru fallback ke x-forwarded-for standar.
export function getClientIp(req: NextRequest): string | null {
  return (
    req.headers.get('cf-connecting-ip') ||
    req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
    null
  );
}
