import { useEffect, useState } from 'react';
import { SHELL_PREVIEW_ITEMS, type VaultMode } from '@vault/core';
import { canPerformOnlineWrite } from '@vault/sync';
import { Card, ModeToggle, SecurityNotice, SyncBadge } from '@vault/ui';

type NavTab = 'vault' | 'generator' | 'developer' | 'security' | 'settings';

const NAV_ITEMS: ReadonlyArray<{ id: NavTab; label: string }> = [
  { id: 'vault', label: 'Vault' },
  { id: 'generator', label: 'Generator' },
  { id: 'developer', label: 'Developer' },
  { id: 'security', label: 'Security' },
  { id: 'settings', label: 'Settings' },
];

export function App() {
  const [activeTab, setActiveTab] = useState<NavTab>('vault');
  const [mode, setMode] = useState<VaultMode>('everyday');
  const [search, setSearch] = useState('');
  const [isOnline, setIsOnline] = useState(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true,
  );

  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  const writeAllowed = canPerformOnlineWrite(isOnline);
  const filteredItems = SHELL_PREVIEW_ITEMS.filter((item) => {
    if (activeTab === 'developer' && item.mode !== 'developer') {
      return false;
    }
    if (activeTab === 'vault' && mode === 'everyday' && item.mode !== 'everyday') {
      return false;
    }
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      item.title.toLowerCase().includes(q) ||
      item.accountHint.toLowerCase().includes(q) ||
      item.tags.some((t) => t.toLowerCase().includes(q))
    );
  });

  return (
    <div className="app-layout">
      <aside className="app-sidebar">
        <div className="app-brand">
          Personal Vault
          <small>M1 Shell · Non-sensitive demo data</small>
        </div>
        <nav className="app-nav" aria-label="Main navigation">
          {NAV_ITEMS.map((nav) => (
            <button
              key={nav.id}
              type="button"
              aria-current={activeTab === nav.id ? 'page' : undefined}
              onClick={() => setActiveTab(nav.id)}
            >
              {nav.label}
            </button>
          ))}
        </nav>
      </aside>

      <main className="app-main">
        <header className="app-topbar">
          <ModeToggle
            mode={mode}
            onChange={(nextMode) => {
              setMode(nextMode);
              if (nextMode === 'developer' && activeTab === 'vault') {
                setActiveTab('developer');
              } else if (nextMode === 'everyday' && activeTab === 'developer') {
                setActiveTab('vault');
              }
            }}
          />
          <SyncBadge
            status={isOnline ? 'synced' : 'offline_readonly'}
            lastSyncedAt="2026-11-27T09:00:00Z (M1 sample)"
          />
        </header>

        <SecurityNotice
          title="M1 Application Shell"
          message="No cryptography, Google OIDC login, or real credentials are active yet. Master-password recovery is intentionally deferred in v1."
        />

        {(activeTab === 'vault' || activeTab === 'developer') && (
          <>
            <div className="app-toolbar">
              <input
                className="app-input"
                type="search"
                aria-label="Search placeholder items"
                placeholder="Search sample items by title, hint, or tag..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
              <button type="button" className="v-btn v-btn--primary" disabled={!writeAllowed}>
                {writeAllowed ? 'Add item (M3)' : 'Offline (read-only)'}
              </button>
            </div>

            {activeTab === 'developer' ? (
              <Card>
                <strong>Developer Workspace Preview (demo-service / staging)</strong>
                <pre className="mono-block">
                  {`# Non-sensitive placeholder snippet (M5)\nEXAMPLE_API_HOST=https://api.example.invalid\nEXAMPLE_DB_NAME=demo_local`}
                </pre>
              </Card>
            ) : null}

            <div className="item-grid">
              {filteredItems.map((item) => (
                <Card key={item.id}>
                  <strong>{item.title}</strong>
                  <p className="item-meta">
                    {item.category} · {item.accountHint}
                  </p>
                  {item.project ? (
                    <p className="item-meta">
                      Project: {item.project} ({item.environment})
                    </p>
                  ) : null}
                  <p className="item-meta">Secret value: •••••••• (M2/M3)</p>
                </Card>
              ))}
            </div>
          </>
        )}

        {activeTab === 'generator' && (
          <Card>
            <h2>Password &amp; Passphrase Generator</h2>
            <p className="item-meta">
              CSPRNG password and passphrase generation UI will be connected in M3.
            </p>
          </Card>
        )}

        {activeTab === 'security' && (
          <Card>
            <h2>Security &amp; Lock Controls</h2>
            <p className="item-meta">
              Client-only weak/reused password insights (M5) and auto-lock lifecycle (M3). Google
              OIDC sign-in never decrypts your vault.
            </p>
          </Card>
        )}

        {activeTab === 'settings' && (
          <Card>
            <h2>Settings &amp; Sync Status</h2>
            <p className="item-meta">
              Sync model: Online-write, offline-read full encrypted vault sync via PostgreSQL +
              Prisma (M4). Retained cloud backups: 10 recent encrypted snapshots.
            </p>
          </Card>
        )}
      </main>
    </div>
  );
}
