import { useCallback, useEffect, useState } from 'react';

/**
 * Lightweight browser History router matched against vercel.json SPA rewrites.
 */
export function normalizePath(pathname) {
  if (!pathname || pathname === '/') return '/';
  const cleaned = pathname.replace(/\/+$/, '');
  if (cleaned === '/overview') return '/dashboard';
  return cleaned || '/';
}

export function navigate(to, { replace = false } = {}) {
  if (typeof window === 'undefined') return;
  const target = to.startsWith('/') ? to : `/${to}`;
  const current = window.location.pathname + window.location.search;
  if (current === target) return;
  if (replace) {
    window.history.replaceState(null, '', target);
  } else {
    window.history.pushState(null, '', target);
  }
  window.dispatchEvent(new PopStateEvent('popstate'));
}

export function useRouter() {
  const [pathname, setPathname] = useState(() =>
    typeof window !== 'undefined' ? normalizePath(window.location.pathname) : '/'
  );

  useEffect(() => {
    const handlePop = () => {
      setPathname(normalizePath(window.location.pathname));
    };
    window.addEventListener('popstate', handlePop);
    return () => window.removeEventListener('popstate', handlePop);
  }, []);

  const go = useCallback((to, options) => navigate(to, options), []);

  return { pathname, navigate: go };
}

export function matchRoute(pathname) {
  const clean = normalizePath(pathname);

  if (clean === '/') return { name: 'landing', params: {} };
  if (clean === '/login') return { name: 'login', params: {} };
  if (clean === '/signup') return { name: 'signup', params: {} };
  if (clean === '/dashboard') return { name: 'dashboard', params: {} };
  if (clean === '/servers') return { name: 'servers', params: {} };

  const serverMatch = clean.match(/^\/servers\/([^/]+)$/);
  if (serverMatch) {
    return { name: 'server-detail', params: { id: decodeURIComponent(serverMatch[1]) } };
  }

  if (clean === '/metrics') return { name: 'metrics', params: {} };
  if (clean === '/logs') return { name: 'logs', params: {} };
  if (clean === '/incidents') return { name: 'incidents', params: {} };

  const incidentMatch = clean.match(/^\/incidents\/([^/]+)$/);
  if (incidentMatch) {
    return { name: 'incident-detail', params: { id: decodeURIComponent(incidentMatch[1]) } };
  }

  if (clean === '/settings') return { name: 'settings', params: {} };
  if (clean === '/admin') return { name: 'admin', params: {} };

  return { name: 'not-found', params: { pathname: clean } };
}
