// Shown to the owner in Settings. Raise it by one in every release (a test checks you did).
export const RELEASE = 14;

// Cloudflare fills in the time by itself when a new version goes live, so the date can't be forgotten.
export const releaseInfo = (env) => ({ number: RELEASE, updatedAt: env.CF_VERSION_METADATA?.timestamp || null });
