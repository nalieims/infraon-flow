import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';

import { AuthService } from '../auth/auth.service';

/**
 * For pages meant for signed-out users (sign in, create account, forgot password).
 * A user who is already signed in goes to the dashboard instead.
 */
export const guestGuard: CanActivateFn = () => {
  const router = inject(Router);
  return !inject(AuthService).isAuthenticated() || router.createUrlTree(['/dashboard']);
};
