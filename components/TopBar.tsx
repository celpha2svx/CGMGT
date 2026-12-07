import Link from 'next/link';
import { ChevronDown, ClipboardCheck, KeyRound, LogOut, UserRound } from 'lucide-react';
import { signOutAction } from '@/app/actions/auth';
import type { StaffRole } from '@/lib/supabase/types';

interface TopBarProps {
  email: string;
  role: StaffRole;
}

export function TopBar({ email, role }: TopBarProps) {
  const roleLabel = role === 'rep' ? 'Course Rep' : 'Assistant';

  return (
    <header className="dashboard-topbar">
      <div className="dashboard-topbar-inner">
        <Link href="/" className="dashboard-brand">
          <span className="dashboard-brand-mark"><ClipboardCheck size={19} strokeWidth={2.2} /></span>
          <span>
            <span className="dashboard-brand-name">Score Sheet</span>
            <span className="dashboard-brand-caption">OAU · Course records</span>
          </span>
        </Link>

        <div className="dashboard-account-desktop">
          <span className="dashboard-account-email">{email}</span>
          <span className={`dashboard-role ${role === 'rep' ? 'dashboard-role-rep' : ''}`}>{roleLabel}</span>
          <Link href="/reset-password" className="dashboard-account-link">Reset password</Link>
          <form action={signOutAction}>
            <button type="submit" className="dashboard-signout">Sign out</button>
          </form>
        </div>

        <details className="dashboard-account-mobile">
          <summary aria-label="Account menu">
            <UserRound size={18} />
            <ChevronDown size={15} />
          </summary>
          <div className="dashboard-account-popover">
            <p className="dashboard-account-popover-email">{email}</p>
            <p className={`dashboard-role ${role === 'rep' ? 'dashboard-role-rep' : ''}`}>{roleLabel}</p>
            <Link href="/reset-password"><KeyRound size={16} /> Reset password</Link>
            <form action={signOutAction}>
              <button type="submit"><LogOut size={16} /> Sign out</button>
            </form>
          </div>
        </details>
      </div>
    </header>
  );
}
