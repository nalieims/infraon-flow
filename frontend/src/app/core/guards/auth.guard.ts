import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';

import { AuthService } from '../auth/auth.service';

/**
 * Lets only signed-in users into the app pages; everyone else goes to /login.
 * The session is already restored from the refresh cookie while the app starts (see
 * `provideAppInitializer` in app.config.ts), so a reload keeps a valid session.
 * Route guards only improve navigation; the backend remains the authorization boundary.
 */
export const authGuard: CanActivateFn = () => {
  const router = inject(Router);
  return inject(AuthService).isAuthenticated() || router.createUrlTree(['/login']);
};
