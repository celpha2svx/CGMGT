'use client';

import { useState } from 'react';
import { ClipboardCheck, UsersRound } from 'lucide-react';

interface DashboardWorkspaceProps {
  baseCount: number;
  outstandingCount: number;
  reviewContent: React.ReactNode;
  rosterContent: React.ReactNode;
}

export function DashboardWorkspace({
  baseCount,
  outstandingCount,
  reviewContent,
  rosterContent,
}: DashboardWorkspaceProps) {
  const [activeView, setActiveView] = useState<'review' | 'roster'>('review');

  return (
    <div className="dashboard-workspace">
      <nav className="dashboard-tabs" role="group" aria-label="Dashboard sections">
        <button
          type="button"
          aria-pressed={activeView === 'review'}
          onClick={() => setActiveView('review')}
          className={`dashboard-tab ${activeView === 'review' ? 'dashboard-tab-active' : ''}`}
        >
          <ClipboardCheck size={18} />
          <span>Review</span>
        </button>
        <button
          type="button"
          aria-pressed={activeView === 'roster'}
          onClick={() => setActiveView('roster')}
          className={`dashboard-tab ${activeView === 'roster' ? 'dashboard-tab-active' : ''}`}
        >
          <UsersRound size={18} />
          <span>Roster</span>
          <span className="dashboard-tab-count">{baseCount + outstandingCount}</span>
        </button>
      </nav>
      <div key={activeView} className="dashboard-workspace-panel">
        {activeView === 'review' ? reviewContent : rosterContent}
      </div>
    </div>
  );
}