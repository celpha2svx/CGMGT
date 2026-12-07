import { redirect } from 'next/navigation';
import { createServerSupabaseClient } from './supabase/server';
import type { StaffRole } from './supabase/types';

export interface StaffSession {
  userId: string;
  email: string;
  role: StaffRole;
}

export async function getStaffSession(): Promise<StaffSession | null> {
  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  if (userError || !user) {
    return null;
  }

  const { data: repRow, error: repError } = await supabase
    .from('course_reps')
    .select('user_id, email, role')
    .eq('user_id', user.id)
    .maybeSingle();

  if (repError || !repRow) {
    return null;
  }

  return {
    userId: repRow.user_id,
    email: user.email ?? repRow.email,
    role: repRow.role,
  };
}

export async function requireStaffSession(): Promise<StaffSession> {
  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect('/login');
  }

  const { data: repRow } = await supabase
    .from('course_reps')
    .select('user_id, email, role')
    .eq('user_id', user.id)
    .maybeSingle();

  if (!repRow) {
    await supabase.auth.signOut();
    redirect('/login?error=unauthorized');
  }

  return {
    userId: repRow.user_id,
    email: user.email ?? repRow.email,
    role: repRow.role,
  };
}

export async function requireRepSession(): Promise<StaffSession> {
  const session = await requireStaffSession();
  if (session.role !== 'rep') {
    throw new Error('NOT_ALLOWED');
  }
  return session;
}
