// An admin's "3 months free" grant. The end date lives in the account's
// app_metadata, which only the server's service key can write, so nobody can
// give themselves one.
export const TRIAL_MONTHS = 3;

export function newTrialEnd() {
  const end = new Date();
  end.setUTCMonth(end.getUTCMonth() + TRIAL_MONTHS);
  return end.toISOString();
}

// The grant's end date while it is still running, otherwise null.
export function activeTrialEnd(appMetadata: Record<string, unknown> | null | undefined): string | null {
  const end = appMetadata?.trial_ends_at;
  return typeof end === "string" && Date.parse(end) > Date.now() ? end : null;
}

export const formatTrialEnd = (iso: string) =>
  new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
