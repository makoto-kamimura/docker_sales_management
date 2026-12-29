/** ログインのあとに戻る先 (/login?next=…)。このサイトの中のパスだけを使い、それ以外はトップにする */
export function nextPath(next: string | null | undefined): string {
  if (!next?.startsWith("/")) return "/";
  try {
    const url = new URL(next, window.location.origin);
    if (url.origin !== window.location.origin || url.pathname.startsWith("//")) return "/";
    return url.pathname + url.search;
  } catch {
    return "/";
  }
}

export const loginHref = (next: string) => `/login?next=${encodeURIComponent(next)}`;
