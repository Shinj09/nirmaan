// Was the password typed just now? Supabase writes how and when a person logged in into the token ("amr").
// Read this only from a token that Supabase Auth has already accepted.
export const FRESH_SECONDS = 300;

export function passwordIsFresh(token: string, nowSeconds: number): boolean {
  try {
    const part = token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
    const claims = JSON.parse(atob(part.padEnd(Math.ceil(part.length / 4) * 4, "=")));
    return (Array.isArray(claims.amr) ? claims.amr : []).some(
      (m: { method?: string; timestamp?: number }) =>
        m?.method === "password" && typeof m.timestamp === "number" && Math.abs(nowSeconds - m.timestamp) <= FRESH_SECONDS,
    );
  } catch {
    return false;
  }
}
