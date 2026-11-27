import type { ReactNode } from 'react';
import type { SyncStatus, VaultMode } from '@vault/core';

export interface CardProps {
  children: ReactNode;
  className?: string;
}

export function Card({ children, className }: CardProps) {
  return <section className={className ? `v-card ${className}` : 'v-card'}>{children}</section>;
}

export interface ModeToggleProps {
  mode: VaultMode;
  onChange: (mode: VaultMode) => void;
}

export function ModeToggle({ mode, onChange }: ModeToggleProps) {
  return (
    <div className="v-mode-toggle" role="group" aria-label="Workspace mode">
      <button type="button" aria-pressed={mode === 'everyday'} onClick={() => onChange('everyday')}>
        Everyday
      </button>
      <button
        type="button"
        aria-pressed={mode === 'developer'}
        onClick={() => onChange('developer')}
      >
        Developer
      </button>
    </div>
  );
}

export interface SyncBadgeProps {
  status: SyncStatus;
  lastSyncedAt: string | null;
}

export function SyncBadge({ status, lastSyncedAt }: SyncBadgeProps) {
  const tone =
    status === 'synced'
      ? 'v-badge v-badge--ok'
      : status === 'offline_readonly'
        ? 'v-badge v-badge--warn'
        : status === 'error'
          ? 'v-badge v-badge--danger'
          : 'v-badge';

  const label =
    status === 'synced'
      ? 'Synced'
      : status === 'syncing'
        ? 'Syncing…'
        : status === 'offline_readonly'
          ? 'Offline (read-only)'
          : 'Sync error';

  return (
    <span className={tone} data-testid="sync-badge">
      <span>{label}</span>
      {lastSyncedAt ? <span>· {lastSyncedAt}</span> : null}
    </span>
  );
}

export interface SecurityNoticeProps {
  title: string;
  message: string;
}

export function SecurityNotice({ title, message }: SecurityNoticeProps) {
  return (
    <Card className="v-security-notice">
      <strong>{title}:</strong> <span>{message}</span>
    </Card>
  );
}
