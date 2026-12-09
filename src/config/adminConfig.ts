/**
 * ============================================================================
 * CENTRALIZED ADMIN ACCESS & SECURITY CONFIGURATION
 * - Controls the secret 5-tap header trigger timing & lockout behavior.
 * - Initial & current password hashes are verified server-side via scrypt
 *   in server/cmsStore.ts (seeded from process.env.ADMIN_PASSCODE or default).
 * ============================================================================
 */

export const ADMIN_ACCESS_CONFIG = {
  /** Number of quick taps on the header brand name ("FF LALA HUB") required to open Admin Login */
  secretTapCount: 5,
  /** Rolling time window in milliseconds within which the 5 taps must happen */
  secretTapWindowMs: 3000,
  /** Maximum failed passcode attempts before triggering temporary lockout */
  maxFailedAttempts: 5,
  /** Lockout duration in seconds after max failed attempts */
  lockoutSeconds: 30,
  /** Backend API endpoints */
  endpoints: {
    login: '/api/admin/login',
    logout: '/api/admin/logout',
    session: '/api/admin/session',
    changePassword: '/api/admin/change-password',
  },
} as const;
