/**
 * Client Entry Point (`client/src/main.tsx`)
 *
 * Feature:
 *   Mounts the React 18 application root and loads the global dark police-noir stylesheet.
 *
 * Use cases:
 *   - Bootstrap "You're the Suspect" inside `#root` from `client/index.html`.
 */

import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App.js';
import './styles/theme.css';
import './styles/evidence.css';
import { logCall } from './utils/logger.js';

/**
 * Finds the `#root` element and renders the React app tree.
 */
function mountApp(): void {
  logCall('main.mountApp', {});
  const rootEl = document.getElementById('root');
  if (!rootEl) {
    throw new Error('Root element #root not found in index.html');
  }

  createRoot(rootEl).render(
    <StrictMode>
      <App />
    </StrictMode>
  );
}

mountApp();
