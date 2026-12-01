import { Routes } from '@angular/router';

import { authGuard } from '../../core/guards/auth.guard';
import { guestGuard } from '../../core/guards/guest.guard';

export const AUTH_ROUTES: Routes = [
  {
    path: 'login',
    canActivate: [guestGuard],
    title: 'Sign in · Infraon Flow',
    loadComponent: () =>
      import('./signin/components/signin-page/signin-page.component').then(
        (m) => m.SigninPageComponent,
      ),
  },
  {
    path: 'forgot-password',
    canActivate: [guestGuard],
    title: 'Reset your password · Infraon Flow',
    loadComponent: () =>
      import('./forgot-password/components/forgot-password-page/forgot-password-page.component').then(
        (m) => m.ForgotPasswordPageComponent,
      ),
  },
  {
    path: 'reset-password',
    title: 'Choose a new password · Infraon Flow',
    loadComponent: () =>
      import('./reset-password/components/reset-password-page/reset-password-page.component').then(
        (m) => m.ResetPasswordPageComponent,
      ),
  },
  {
    path: 'change-password',
    canActivate: [authGuard],
    title: 'Change your password · Infraon Flow',
    loadComponent: () =>
      import('./change-password/components/change-password-page/change-password-page.component').then(
        (m) => m.ChangePasswordPageComponent,
      ),
  },
];
