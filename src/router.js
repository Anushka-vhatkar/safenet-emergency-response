import { useEffect, useState } from 'react';

function parse() {
  const raw = (window.location.hash || '#/home').replace(/^#\/?/, '');
  const [pathPart, queryPart] = raw.split('?');
  const segs = pathPart.split('/').filter(Boolean);
  return {
    page: segs[0] || 'home',
    param: segs[1] || null,
    query: new URLSearchParams(queryPart || ''),
  };
}

export function useRoute() {
  const [route, setRoute] = useState(parse);
  useEffect(() => {
    const onChange = () => {
      setRoute(parse());
      try {
        window.scrollTo(0, 0);
      } catch {
        /* ignore */
      }
    };
    window.addEventListener('hashchange', onChange);
    return () => window.removeEventListener('hashchange', onChange);
  }, []);
  return route;
}

export function navigate(path) {
  const p = path.startsWith('#') ? path : `#${path}`;
  if (window.location.hash !== p) window.location.hash = p;
}
