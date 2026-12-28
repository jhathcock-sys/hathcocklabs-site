/** Normalize internal site paths to the trailing-slash canonical form. */
export function withTrailingSlash(path: string): string {
  if (!path) return '/';

  const hashIndex = path.indexOf('#');
  const queryIndex = path.indexOf('?');
  let cut = path.length;
  if (hashIndex >= 0) cut = Math.min(cut, hashIndex);
  if (queryIndex >= 0) cut = Math.min(cut, queryIndex);

  const pathname = path.slice(0, cut) || '/';
  const suffix = path.slice(cut);

  if (pathname === '/') return `/${suffix}`;

  const normalized = pathname.endsWith('/') ? pathname : `${pathname}/`;
  return `${normalized}${suffix}`;
}
