import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { PopoverModule } from 'primeng/popover';
import { EMPTY, catchError, map } from 'rxjs';

import { AuthService } from '../../core/auth/auth.service';

/**
 * Avatar button in the top bar. It opens a small panel with the signed-in user's name and
 * email, a "Reset password" link and a "Log out" button.
 */
@Component({
  selector: 'app-account-menu',
  imports: [PopoverModule, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './account-menu.component.html',
  styleUrl: './account-menu.component.css',
  host: { class: 'block' },
})
export class AccountMenuComponent {
  // ----- Injected services -----
  private readonly authService = inject(AuthService);
  private readonly router = inject(Router);

  // ----- State -----

  /** True while the logout request is running, so a second click does nothing. */
  private readonly signingOut = signal(false);

  // ----- Signed-in user, from the global AuthService (empty before login) -----

  /** The user's initials for the avatar, for example "BH". */
  protected readonly userInitials = this.authService.userInitials;

  /** The user's full name, for example "Priya Raman". */
  protected readonly userName = computed(() => this.authService.currentUser()?.full_name ?? '');

  /** The user's email address. */
  protected readonly userEmail = computed(() => this.authService.currentUser()?.email ?? '');

  // ----- API call -----

  /**
   * "Log out" button: asks the server to revoke the refresh cookie, then opens the sign-in page.
   * The session is cleared in the browser even if the request fails, so we open /login either way.
   */
  protected readonly signOut = (): void => {
    if (this.signingOut()) {
      return;
    }
    this.signingOut.set(true);
    this.authService
      .logout()
      .pipe(
        map(() => {
          this.signingOut.set(false);
          this.router.navigate(['/login']);
        }),
        catchError(() => {
          this.signingOut.set(false);
          this.router.navigate(['/login']);
          return EMPTY;
        }),
      )
      .subscribe();
  };
}
