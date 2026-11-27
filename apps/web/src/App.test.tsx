import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { App } from './App.js';

describe('@vault/web M1 shell', () => {
  it('renders everyday navigation and non-sensitive sample items', () => {
    render(<App />);
    expect(screen.getByText('Personal Vault')).toBeInTheDocument();
    expect(screen.getByText('Example Web Portal')).toBeInTheDocument();
    expect(screen.getByTestId('sync-badge')).toBeInTheDocument();
  });
});
