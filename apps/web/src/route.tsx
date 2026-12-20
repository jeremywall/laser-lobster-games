import { useSyncExternalStore } from 'react';
import type { MouseEvent, ReactNode } from 'react';

/** The site's own pages besides home and the lobby. Lobby codes use `#`, so pages use the path. */
export const ABOUT_PATH = '/about';

const listeners = new Set<() => void>();
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  addEventListener('popstate', listener);
  return () => {
    listeners.delete(listener);
    removeEventListener('popstate', listener);
  };
};

/** The page's path, such as '/about', with any trailing slash taken off. */
export const currentPath = () => location.pathname.replace(/(.)\/+$/, '$1');

export function usePath(): string {
  return useSyncExternalStore(subscribe, currentPath);
}

/** Goes to a page of the site without reloading it, so a lobby stays open. */
export function navigate(path: string): void {
  if (path === currentPath()) return;
  history.pushState({ lobsterPage: true }, '', path);
  for (const listener of listeners) listener();
  scrollTo(0, 0);
}

/** Back to where the player came from on this site, or home if they opened the page directly. */
export function goBack(): void {
  if ((history.state as { lobsterPage?: boolean } | null)?.lobsterPage) history.back();
  else navigate('/');
}

/** A link to one of the site's pages that doesn't reload the page. */
export function Link({ to, children, ...rest }: { to: string; children: ReactNode; className?: string; 'data-pad-default'?: string }) {
  function go(event: MouseEvent<HTMLAnchorElement>) {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    navigate(to);
  }
  return <a href={to} onClick={go} {...rest}>{children}</a>;
}
