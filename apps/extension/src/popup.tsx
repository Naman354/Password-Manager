import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { SHELL_PREVIEW_ITEMS } from '@vault/core';
import { Card, SecurityNotice, SyncBadge } from '@vault/ui';
import '@vault/ui/styles.css';
import './popup.css';

function ExtensionPopup() {
  const everydaySample = SHELL_PREVIEW_ITEMS.filter((item) => item.mode === 'everyday');

  return (
    <div className="ext-stack">
      <header className="ext-header">
        <h1 className="ext-title">Personal Vault</h1>
        <SyncBadge status="offline_readonly" lastSyncedAt={null} />
      </header>

      <SecurityNotice
        title="M1 MV3 Shell"
        message="Autofill, unlock, and Google OIDC PKCE are deferred to M6. Minimal permissions only (activeTab, storage)."
      />

      {everydaySample.map((item) => (
        <Card key={item.id}>
          <strong>{item.title}</strong>
          <p className="ext-meta">{item.accountHint}</p>
        </Card>
      ))}
    </div>
  );
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ExtensionPopup />
  </StrictMode>,
);
