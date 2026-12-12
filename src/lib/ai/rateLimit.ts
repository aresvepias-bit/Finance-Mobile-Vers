// Batas pemakaian AI sederhana per user (di memori instance server).
// Cukup untuk mencegah klik beruntun menguras kuota Gemini; bukan pengaman mutlak di serverless.

const WINDOW_MS = 10 * 60 * 1000;
const MAX_CALLS = 30;
const hits = new Map<string, number[]>();

export function takeAiQuota(user: string) {
  const now = Date.now();
  const recent = (hits.get(user) ?? []).filter((t) => now - t < WINDOW_MS);
  if (recent.length >= MAX_CALLS) {
    hits.set(user, recent);
    const retryMin = Math.ceil((WINDOW_MS - (now - recent[0])) / 60000);
    return { ok: false as const, retryMin };
  }
  recent.push(now);
  hits.set(user, recent);
  return { ok: true as const };
}
