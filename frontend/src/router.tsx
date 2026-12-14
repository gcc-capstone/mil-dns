// A minimal History API router. The app has a handful of screens, so this
// avoids a routing dependency while still giving every screen its own URL:
// refresh, the back button and shared links all work. nginx.conf and the Vite
// dev server both serve index.html for unknown paths.

import { useSyncExternalStore, type MouseEvent, type ReactNode } from "react";

const NAVIGATE_EVENT = "fdns:navigate";

function subscribe(onChange: () => void): () => void {
  window.addEventListener("popstate", onChange);
  window.addEventListener(NAVIGATE_EVENT, onChange);
  return () => {
    window.removeEventListener("popstate", onChange);
    window.removeEventListener(NAVIGATE_EVENT, onChange);
  };
}

function currentUrl(): string {
  return window.location.pathname + window.location.search;
}

export function navigate(to: string, options?: { replace?: boolean }): void {
  if (to === currentUrl()) return;
  if (options?.replace) {
    window.history.replaceState(null, "", to);
  } else {
    window.history.pushState(null, "", to);
  }
  window.dispatchEvent(new Event(NAVIGATE_EVENT));
  window.scrollTo(0, 0);
}

export type Location = {
  pathname: string;
  /** Query string parameters, e.g. `params.get("device")`. */
  params: URLSearchParams;
};

export function useLocation(): Location {
  const url = useSyncExternalStore(subscribe, currentUrl);
  const [pathname, search = ""] = url.split("?");
  return { pathname, params: new URLSearchParams(search) };
}

type LinkProps = {
  to: string;
  className?: string;
  children: ReactNode;
  title?: string;
  "aria-current"?: "page";
  "aria-label"?: string;
};

/** An anchor that navigates without a page load. Modified clicks (new tab) still work. */
export function Link({ to, children, ...rest }: LinkProps) {
  function handleClick(event: MouseEvent<HTMLAnchorElement>) {
    if (
      event.defaultPrevented ||
      event.button !== 0 ||
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.altKey
    ) {
      return;
    }
    event.preventDefault();
    navigate(to);
  }

  return (
    <a href={to} onClick={handleClick} {...rest}>
      {children}
    </a>
  );
}
