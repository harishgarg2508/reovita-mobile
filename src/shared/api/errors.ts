import type { AxiosError } from 'axios';

import type { ApiCodedErrorBody, ApiErrorBody } from './types';

// Codes the backend sends today. Keep in step with reovita-service.
export const API_ERROR_CODES = [
  'consent_required',
  'llm_consent_required',
  'profile_incomplete',
  'step_order_violation',
  'duplicate_report',
  'unsupported_file_type',
  'rate_limited',
  'alternatives_limit',
  'plan_limit_reached',
  'report_not_found',
  'report_processing',
  'report_not_readable',
  'report_not_retryable',
  'report_not_replaceable',
  'account_deactivated',
  'invalid_report_state',
  'no_observations',
  'interpretation_not_found',
  'upload_conflict',
  'queue_unavailable',
  'validation_error',
  'collected_on_required',
  'location_required',
  'subject_not_found',
  'own_code',
  'request_not_found',
  'request_not_pending',
  'access_not_approved',
  'briefing_unavailable',
  'sensitive_answer_wrong',
  'sensitive_locked',
  'sensitive_not_found',
  'question_required',
  'reauth_required',
  'reauth_account_mismatch',
  'feature_disabled',
  'subject_limit_reached',
  'profile_not_found',
  'owner_profile',
  'sign_in_again',
  'no_handle',
  'handle_taken',
  'handle_exists',
  'invalid_handle',
  'handle_not_found',
  'post_not_found',
  'empty_post',
  'post_too_long',
  'photo_too_large',
  'unsupported_file',
  'cannot_friend_self',
  'terms_required',
  'terms_changed',
  'terms_not_accepted',
  'age_not_supported',
  'basics_missing',
  'cannot_block_self',
  'own_post',
  'invalid_reason',
  'unauthorized',
  'unknown',
  'chart_not_found',
  'premium_required',
  'billing_not_configured',
  'billing_unavailable',
  'purchase_invalid',
  'purchase_pending',
  'purchase_belongs_to_another_account',
  'activation_unavailable',
  'nudge_cooldown',
  'food_image_consent_required',
  'no_food_found',
  'scan_not_found',
  'goal_not_suitable',
  'photo_required',
] as const;

export type ApiErrorCode = (typeof API_ERROR_CODES)[number];

const SNAKE_CODE = /^[a-z][a-z_]*$/;

export class ApiError extends Error {
  readonly code: ApiErrorCode;
  readonly status: number;

  constructor(code: ApiErrorCode, status: number, message: string) {
    super(message);
    this.name = 'ApiError';
    this.code = code;
    this.status = status;
  }
}

/** Turns any axios failure into an ApiError with a snake_case code. */
export function mapApiError(error: AxiosError): ApiError {
  const status = error.response?.status ?? 0;
  const body = error.response?.data as Partial<ApiErrorBody & ApiCodedErrorBody> | undefined;

  // Step saves answer with { errors: [{ code, message }] }. The first entry is the reason shown to the user.
  const first = (error.response?.data as { errors?: { code?: unknown; message?: unknown }[] } | undefined)?.errors?.[0];
  const firstCode = typeof first?.code === 'string' ? first.code : undefined;
  const firstMessage = typeof first?.message === 'string' ? first.message : undefined;

  const message = firstMessage ?? (Array.isArray(body?.message) ? body.message.join('; ') : (body?.message ?? error.message));

  // Prefer an explicit code in `error`, then in `message`.
  const explicit = [firstCode, body?.error, typeof body?.message === 'string' ? body.message : undefined].find(
    (value): value is string => typeof value === 'string' && SNAKE_CODE.test(value),
  );

  if (explicit && (API_ERROR_CODES as readonly string[]).includes(explicit)) {
    return new ApiError(explicit as ApiErrorCode, status, message);
  }
  if (status === 401) return new ApiError('unauthorized', status, message);
  if (status === 429) return new ApiError('rate_limited', status, message);
  return new ApiError('unknown', status, message);
}

export function isApiError(error: unknown, code?: ApiErrorCode): error is ApiError {
  return error instanceof ApiError && (code === undefined || error.code === code);
}

/** True when the request never got a response: no network, or the server is down or unreachable. */
export function isServerUnreachable(error: unknown): boolean {
  return error instanceof ApiError && error.status === 0;
}
