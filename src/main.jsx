import React, { Suspense, lazy } from 'react';
import { createRoot } from 'react-dom/client';
import '@/styles/design-system.css';

const App = lazy(() => import('./App.jsx'));
const PlatformAdmin = lazy(() => import('./pages/platform/PlatformAdmin.jsx'));
const OwnerAdmin = lazy(() => import('./pages/owner/OwnerAdmin.jsx'));

const path = window.location.pathname;

let Page = App;
if (path.startsWith('/platform')) {
  Page = PlatformAdmin;
} else if (path.startsWith('/owner')) {
  Page = OwnerAdmin;
}

createRoot(document.getElementById('root')).render(
  <Suspense fallback={<div style={{ padding: 24, fontFamily: 'sans-serif' }}>Loading...</div>}>
    <Page />
  </Suspense>
);
