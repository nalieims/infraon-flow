import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, switchMap, throwError } from 'rxjs';

import { AuthService } from '../auth/auth.service';
import { isApiRequest } from '../services/api.service';

/**
 * Calls where a 401 is a real answer, not an expired token: they are public, or they are the
 * refresh call itself. Refreshing for these would be wrong (or loop forever).
 * "auth/password/reset/" also covers "auth/password/reset/confirm/".
 */
const NO_REFRESH_PATHS = [
  'auth/login/',
  'auth/register/',
  'auth/refresh/',
  'auth/logout/',
  'auth/password/reset/',
];

/** True when a 401 on this URL can mean "the access token expired", so refreshing may fix it. */
function canRefreshFor(url: string): boolean {
  return !NO_REFRESH_PATHS.some((path) => url.includes(`/${path}`));
}

/**
 * Attaches the in-memory access token to Infraon Flow API requests only.
 * When the API answers 401 (the 10-minute access token expired), it refreshes the token once,
 * shared by every request that failed at the same time, then retries the request once.
 * If the refresh fails the session is over: the user goes to /login.
 */
export const authInterceptor: HttpInterceptorFn = (req, next) => {
  const authService = inject(AuthService);
  const router = inject(Router);

  if (!isApiRequest(req.url)) {
    return next(req);
  }

  /** The request with this token in the Authorization header (unchanged when there is no token). */
  const withToken = (token: string | null) =>
    token ? req.clone({ setHeaders: { Authorization: `Bearer ${token}` } }) : req;

  return next(withToken(authService.accessToken())).pipe(
    catchError((error: unknown) => {
      const tokenExpired = error instanceof HttpErrorResponse && error.status === 401;
      if (!tokenExpired || !canRefreshFor(req.url)) {
        return throwError(() => error);
      }
      return authService.refreshAccessToken().pipe(
        catchError(() => {
          // refreshAccessToken already cleared the session; show the sign-in page
          router.navigateByUrl('/login');
          return throwError(() => error);
        }),
        // retry once with the new token; a second 401 goes straight to the caller
        switchMap((newToken) => next(withToken(newToken))),
      );
    }),
  );
};
