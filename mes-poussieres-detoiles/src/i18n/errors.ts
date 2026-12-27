import type { Strings } from './fr';

/** Message à afficher pour une erreur du serveur ou du réseau. */
export function errorText(error: unknown, s: Strings): string {
  const e = s.errors;
  const { code = '', message = '' } = (error ?? {}) as { code?: string; message?: string };
  const line = /import_line_(\d+)/.exec(code)?.[1];
  if (line) return e.importLine(line);
  const known: Record<string, string> = {
    invalid_credentials: e.credentials, email_not_confirmed: e.emailNotConfirmed, otp_expired: e.code, weak_password: e.weakPassword,
    over_email_send_rate_limit: e.tooMany, over_request_rate_limit: e.tooMany, email_address_invalid: e.email, validation_failed: e.email,
    child_link_required: e.childRequired, reason_required: e.reasonRequired, note_required: e.noteRequired, last_admin: e.lastAdmin,
    profile_not_found: e.profileNotFound, email_not_verified: e.emailNotVerified, admin_required: e.forbidden, '42501': e.forbidden,
    request_not_open: e.requestClosed, conversation_not_found: e.forbidden, message_not_found: e.forbidden, conversation_blocked: e.conversationBlocked,
  };
  if (known[code]) return known[code];
  return /network|fetch/i.test(`${code} ${message}`) ? e.network : e.generic;
}
