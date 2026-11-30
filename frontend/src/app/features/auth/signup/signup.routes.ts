import { Routes } from '@angular/router';

import { guestGuard } from '../../../core/guards/guest.guard';

export const SIGNUP_ROUTES: Routes = [
  {
    path: '',
    canActivate: [guestGuard],
    title: 'Create account · Infraon Flow',
    loadComponent: () =>
      import('./components/signup-page/signup-page.component').then((m) => m.SignupPageComponent),
  },
];
