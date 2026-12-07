import Link from 'next/link';
import { signOutAction } from '@/app/actions/auth';
import type { StaffRole } from '@/lib/supabase/types';

interface TopBarProps {
  email: string;
  role: StaffRole;
}

export function TopBar({ email, role }: TopBarProps) {
  const roleLabel = role === 'rep' ? 'Course Rep' : 'Assistant';

  return (
    <header className="bg-white border-b border-slate-200">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Link
            href="/"
            className="text-base sm:text-lg font-bold tracking-tight text-slate-900 hover:text-indigo-700"
          >
            LUMINARIES COURSE MANAGEMENT
          </Link>
        </div>

        <div className="flex flex-wrap items-center gap-3 text-sm">
          <span className="text-slate-700 font-medium break-all">{email}</span>
          <span
            className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ${
              role === 'rep'
                ? 'bg-indigo-100 text-indigo-800'
                : 'bg-slate-100 text-slate-800'
            }`}
          >
            {roleLabel}
          </span>
          <Link
            href="/reset-password"
            className="inline-flex items-center min-h-[36px] px-2.5 py-1.5 rounded-md border border-slate-300 bg-white text-slate-700 font-medium hover:bg-slate-50"
          >
            Reset password
          </Link>
          <form action={signOutAction}>
            <button
              type="submit"
              className="inline-flex items-center min-h-[36px] px-3 py-1.5 rounded-md bg-slate-900 text-white font-medium hover:bg-slate-800 cursor-pointer"
            >
              Sign out
            </button>
          </form>
        </div>
      </div>
    </header>
  );
}
