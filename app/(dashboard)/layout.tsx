import { requireStaffSession } from '@/lib/auth';
import { TopBar } from '@/components/TopBar';

export default async function DashboardLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const session = await requireStaffSession();

  return (
    <div className="min-h-screen flex flex-col bg-slate-50">
      <TopBar email={session.email} role={session.role} />
      <main className="dashboard-main flex-1 w-full mx-auto px-4 sm:px-6 lg:px-8 py-6">
        {children}
      </main>
    </div>
  );
}
