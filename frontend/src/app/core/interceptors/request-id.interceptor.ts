import { HttpInterceptorFn } from '@angular/common/http';

import { isApiRequest } from '../services/api.service';

export const REQUEST_ID_HEADER = 'X-Request-ID';

/**
 * A random id in the standard UUID format. `crypto.randomUUID` only exists on HTTPS and
 * localhost, so on plain HTTP the same format is built from `crypto.getRandomValues`,
 * which works everywhere.
 */
function createRequestId(): string {
  if (typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 0x0f) | 0x40; // marks this as a version 4 UUID
  bytes[8] = (bytes[8] & 0x3f) | 0x80; // marks the standard UUID variant
  const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

/** Adds a correlation id so frontend errors can be matched to backend logs (`request_id` in error responses). */
export const requestIdInterceptor: HttpInterceptorFn = (req, next) => {
  if (!isApiRequest(req.url) || req.headers.has(REQUEST_ID_HEADER)) {
    return next(req);
  }
  return next(req.clone({ setHeaders: { [REQUEST_ID_HEADER]: createRequestId() } }));
};
