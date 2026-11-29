import { useEffect, useState } from 'react';

// Tiny hash router (#/dashboard, #/scan, ...) so pages need no extra npm package.
// Hash URLs also work on any static host without server rewrite rules.
function readRoute(fallback) {
  const path = window.location.hash.replace(/^#\/?/, '').split('?')[0].replace(/\/+$/, '');
  return path || fallback;
}

export function useHashRoute(validRoutes, fallback) {
  const [route, setRoute] = useState(() => readRoute(fallback));

  useEffect(() => {
    const onChange = () => setRoute(readRoute(fallback));
    window.addEventListener('hashchange', onChange);
    return () => window.removeEventListener('hashchange', onChange);
  }, [fallback]);

  const routeName = route.split('/')[0];
  return validRoutes.includes(routeName) ? route : fallback;
}

export const routeHref = (id) => `#/${id}`;
