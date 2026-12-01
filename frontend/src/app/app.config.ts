import { provideHttpClient, withFetch, withInterceptors } from '@angular/common/http';
import {
  ApplicationConfig,
  inject,
  provideAppInitializer,
  provideBrowserGlobalErrorListeners,
} from '@angular/core';
import { provideRouter, withComponentInputBinding } from '@angular/router';
import Aura from '@primeuix/themes/aura';
import { providePrimeNG } from 'primeng/config';
import { firstValueFrom } from 'rxjs';

import { routes } from './app.routes';
import { AuthService } from './core/auth/auth.service';
import { authInterceptor } from './core/interceptors/auth.interceptor';
import { requestIdInterceptor } from './core/interceptors/request-id.interceptor';
import { workspaceInterceptor } from './core/interceptors/workspace.interceptor';

/** Pages shown to signed-out users: there is no session to restore, so no refresh request is sent. */
const SIGNED_OUT_PATHS = ['/login', '/register', '/forgot-password', '/reset-password'];

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideRouter(routes, withComponentInputBinding()),
    provideHttpClient(
      withFetch(),
      withInterceptors([requestIdInterceptor, authInterceptor, workspaceInterceptor]),
    ),
    // Before the first page shows, try to restore the session from the refresh cookie, so a
    // reload keeps the user signed in. It never fails: no cookie just means "signed out".
    // Signed-out pages (login, register, forgot/reset password) have nothing to restore: skip refresh.
    provideAppInitializer(() => {
      const isSignedOutPage = SIGNED_OUT_PATHS.some((path) => location.pathname.startsWith(path));
      if (isSignedOutPage) {
        return Promise.resolve(false);
      }
      return firstValueFrom(inject(AuthService).restoreSession());
    }),
    providePrimeNG({
      theme: {
        preset: Aura,
        options: {
          // Must match the @layer order declared in styles.css.
          cssLayer: { name: 'primeng', order: 'theme, base, primeng' },
          darkModeSelector: '.app-dark',
        },
      },
    }),
  ],
};
