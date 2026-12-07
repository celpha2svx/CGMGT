import { createHmac } from 'node:crypto';
import { NextResponse } from 'next/server';
import type { createAdminSupabaseClient } from '@/lib/supabase/admin';

type AdminClient = ReturnType<typeof createAdminSupabaseClient>;

export function reviewJson(body: unknown, status = 200): NextResponse {
  return NextResponse.json(body, {
    status,
    headers: {
      'Cache-Control': 'no-store',
      'X-Robots-Tag': 'noindex, nofollow',
      'Referrer-Policy': 'no-referrer',
    },
  });
}

export function closedReviewResponse(batchId: string): NextResponse {
  return reviewJson({ batch: { id: batchId, linkOpen: false }, students: [] });
}

export function hashRequestIp(request: Request): string {
  const salt = process.env.IP_HASH_SALT;
  if (!salt) throw new Error('Missing IP_HASH_SALT');

  const forwardedFor = request.headers.get('x-forwarded-for')?.split(',').pop()?.trim();
  const ip = request.headers.get('x-real-ip')?.trim() || forwardedFor || 'unknown';
  return createHmac('sha256', salt).update(ip).digest('hex');
}

export async function consumePublicRateLimit(
  admin: AdminClient,
  key: string,
  limit: number,
  windowSeconds: number,
): Promise<boolean> {
  const { data, error } = await admin.rpc('consume_rate_limit', {
    p_key: key,
    p_limit: limit,
    p_window_seconds: windowSeconds,
  });
  if (error) throw new Error('Rate limit could not be checked.');
  return data;
}

export async function readJsonBody(request: Request): Promise<unknown> {
  try {
    return await request.json();
  } catch {
    return null;
  }
}

export async function getOpenBatch(admin: AdminClient, batchId: string) {
  const { data, error } = await admin
    .from('export_batches')
    .select('id, course_code, course_title, status, link_open')
    .eq('id', batchId)
    .maybeSingle();
  if (error) throw new Error('Review batch could not be loaded.');
  if (!data || !data.link_open) return null;
  return data;
}