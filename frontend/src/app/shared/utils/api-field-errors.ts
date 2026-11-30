import { HttpErrorResponse } from '@angular/common/http';

import { ApiErrorResponse } from '../../core/models/api-error.model';

/**
 * The first message the server sent for one field of a 400 reply (`error.details.<field>`),
 * or null when it sent none. The server sends a field's message as text or as a list of texts.
 * Example: `firstFieldMessage(error, 'new_password')` returns "This password is too common."
 */
export function firstFieldMessage(error: HttpErrorResponse, field: string): string | null {
  const details = (error.error as ApiErrorResponse | null)?.error?.details;
  const messages = details?.[field];
  if (typeof messages === 'string') {
    return messages;
  }
  if (Array.isArray(messages) && typeof messages[0] === 'string') {
    return messages[0];
  }
  return null;
}
