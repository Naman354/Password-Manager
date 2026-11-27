import type { ShellPreviewItem } from './schemas.js';

/**
 * Strictly non-sensitive placeholder records for the M1 application shell.
 * Zero real credentials, passwords, or private keys exist here.
 */
export const SHELL_PREVIEW_ITEMS: readonly ShellPreviewItem[] = [
  {
    id: '00000000-0000-4000-8000-000000000101',
    title: 'Example Web Portal',
    category: 'login',
    mode: 'everyday',
    accountHint: 'demo.user@example.invalid',
    originHint: 'https://portal.example.invalid',
    tags: ['personal', 'sample'],
    favorite: true,
    archived: false,
    updatedAt: '2026-11-27T09:00:00.000Z',
  },
  {
    id: '00000000-0000-4000-8000-000000000102',
    title: 'Home Router Sample',
    category: 'wifi',
    mode: 'everyday',
    accountHint: 'ExampleGuestSSID',
    tags: ['home'],
    favorite: false,
    archived: false,
    updatedAt: '2026-11-26T18:30:00.000Z',
  },
  {
    id: '00000000-0000-4000-8000-000000000201',
    title: 'Sample API Token Placeholder',
    category: 'api_key',
    mode: 'developer',
    accountHint: 'EXAMPLE_SERVICE_TOKEN (not set)',
    project: 'demo-service',
    environment: 'staging',
    tags: ['api', 'staging'],
    favorite: true,
    archived: false,
    updatedAt: '2026-11-27T08:15:00.000Z',
  },
  {
    id: '00000000-0000-4000-8000-000000000202',
    title: 'Local Dev Postgres Placeholder',
    category: 'database',
    mode: 'developer',
    accountHint: 'postgres://placeholder@localhost:5432/demo',
    project: 'demo-service',
    environment: 'development',
    tags: ['postgres', 'dev'],
    favorite: false,
    archived: false,
    updatedAt: '2026-11-25T14:00:00.000Z',
  },
];
