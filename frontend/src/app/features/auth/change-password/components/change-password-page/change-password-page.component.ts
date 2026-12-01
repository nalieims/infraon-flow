import { HttpErrorResponse } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { EMPTY, catchError, map } from 'rxjs';

import { AuthService } from '../../../../../core/auth/auth.service';
import { ChangePasswordRequest } from '../../../../../core/models/auth.model';
import { BrandLogoComponent } from '../../../../../shared/components/brand-logo/brand-logo.component';
import { FieldErrorComponent } from '../../../../../shared/components/field-error/field-error.component';
import { PasswordStrengthComponent } from '../../../../../shared/components/password-strength/password-strength.component';
import { firstFieldMessage } from '../../../../../shared/utils/api-field-errors';
import {
  PASSWORD_MIN_LENGTH,
  passwordPolicyValidator,
} from '../../../../../shared/utils/password-validators';

/** Field ids in the template, used to move keyboard focus. */
const FIELD_IDS = {
  currentPassword: 'change-current-password',
  newPassword: 'change-new-password',
};

/** Error text under the new-password field, by validator name. */
const NEW_PASSWORD_MESSAGES: Record<string, string> = {
  required: 'Enter a new password.',
  minlength: `Use at least ${PASSWORD_MIN_LENGTH} characters.`,
  numberAndSymbol: 'Add a number and a symbol.',
};

/** Shown when nobody is signed in, or the server answers 401 (the session ended). */
const SESSION_ENDED_MESSAGE = 'Your session has ended. Sign in again to change your password.';

/** Banner text for a failure that is not about one of the two fields. */
function generalErrorMessage(status: number): string {
  if (status === 429) {
    return 'Too many attempts. Wait a minute, then try again.';
  }
  if (status === 0) {
    // Status 0 means no response at all: offline, server down, or blocked.
    return 'Unable to connect. Please check your internet connection and try again.';
  }
  return 'Something went wrong. Please try again later.';
}

/**
 * Page for a signed-in user to change their own password, on /change-password. It is opened
 * from "Reset password" in the account menu. There is no Figma frame for it, so it reuses the
 * look of the reset-password page (Figma 1621:1126).
 * The server signs the user out on all other devices and keeps this device signed in.
 */
@Component({
  selector: 'app-change-password-page',
  imports: [
    ReactiveFormsModule,
    RouterLink,
    BrandLogoComponent,
    FieldErrorComponent,
    PasswordStrengthComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './change-password-page.component.html',
  styleUrl: './change-password-page.component.css',
})
export class ChangePasswordPageComponent {
  // ----- Injected services -----
  private readonly authService = inject(AuthService);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  /** The two fields. The server checks the same rules again. */
  protected readonly form = new FormGroup({
    currentPassword: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
    newPassword: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, passwordPolicyValidator],
    }),
  });

  // ----- State -----

  /** True once the password was changed: the page shows "Password updated". */
  protected readonly updated = signal(false);
  /** True after the user pressed "Update password" at least once. */
  protected readonly submitted = signal(false);
  /** True while the request waits for the server. */
  protected readonly submitting = signal(false);
  protected readonly currentPasswordVisible = signal(false);
  protected readonly newPasswordVisible = signal(false);
  /** Message from the server about the current password ("Current password is incorrect."). */
  protected readonly serverCurrentError = signal<string | null>(null);
  /** Message from the server about the new password (for example "too common"). */
  protected readonly serverNewError = signal<string | null>(null);
  /** Banner text for an ended session or any other failure. */
  protected readonly formError = signal<string | null>(null);

  /** Changes on every form event (typing, blur), so the computed values below recalculate. */
  private readonly formChanged = toSignal(this.form.events);

  // ----- Values derived from state (computed) -----

  /** The banner above the form: nobody is signed in, or the last failure. */
  protected readonly bannerMessage = computed(() => {
    if (!this.authService.isAuthenticated()) {
      return SESSION_ENDED_MESSAGE;
    }
    return this.formError();
  });

  /** The button is off while a request runs, or when nobody is signed in. */
  protected readonly submitDisabled = computed(
    () => this.submitting() || !this.authService.isAuthenticated(),
  );

  /** True when the banner is about the session, so the page offers a link to sign in. */
  protected readonly canSignIn = computed(() => this.bannerMessage() === SESSION_ENDED_MESSAGE);

  /** The new password as typed now. */
  protected readonly newPasswordValue = computed(() => {
    this.formChanged();
    return this.form.controls.newPassword.value;
  });

  /** Error under "Current password": the server's message wins over the browser's. */
  protected readonly currentPasswordError = computed(() => {
    this.formChanged();
    const server = this.serverCurrentError();
    if (server) {
      return server;
    }
    const control = this.form.controls.currentPassword;
    const userWasHere = this.submitted() || control.touched;
    return control.invalid && userWasHere ? 'Enter your current password.' : null;
  });

  /** Error under "New password": the server's message, a rule that fails, or "same as current". */
  protected readonly newPasswordError = computed(() => {
    this.formChanged();
    const server = this.serverNewError();
    if (server) {
      return server;
    }
    const control = this.form.controls.newPassword;
    if (!(this.submitted() || control.touched)) {
      return null;
    }
    const errorName = Object.keys(control.errors ?? {}).find((name) => NEW_PASSWORD_MESSAGES[name]);
    if (errorName) {
      return NEW_PASSWORD_MESSAGES[errorName];
    }
    const sameAsCurrent = control.value === this.form.controls.currentPassword.value;
    return sameAsCurrent ? 'Choose a password different from your current one.' : null;
  });

  constructor() {
    // A server message is about the old text, so it goes away as soon as the user types.
    this.form.controls.currentPassword.valueChanges
      .pipe(takeUntilDestroyed())
      .subscribe(() => this.serverCurrentError.set(null));
    this.form.controls.newPassword.valueChanges
      .pipe(takeUntilDestroyed())
      .subscribe(() => this.serverNewError.set(null));
  }

  // ----- Template actions -----

  protected toggleCurrentPassword(): void {
    this.currentPasswordVisible.update((visible) => !visible);
  }

  protected toggleNewPassword(): void {
    this.newPasswordVisible.update((visible) => !visible);
  }

  /** "Update password" button: check the fields, then call the API. */
  protected submit(): void {
    if (this.submitting() || !this.authService.isAuthenticated()) {
      return;
    }
    this.submitted.set(true);
    this.form.markAllAsTouched();
    this.serverCurrentError.set(null);
    this.serverNewError.set(null);

    if (this.currentPasswordError()) {
      this.focusField(FIELD_IDS.currentPassword);
      return;
    }
    if (this.newPasswordError()) {
      this.focusField(FIELD_IDS.newPassword);
      return;
    }

    this.changePassword({
      current_password: this.form.controls.currentPassword.value,
      new_password: this.form.controls.newPassword.value,
    });
  }

  // ----- API call -----

  /** Sends both passwords to the API. Success shows "Password updated"; failure shows why. */
  private readonly changePassword = (body: ChangePasswordRequest): void => {
    this.formError.set(null);
    this.submitting.set(true);
    this.authService
      .changePassword(body)
      .pipe(
        map(() => {
          this.submitting.set(false);
          this.updated.set(true);
        }),
        catchError((error: unknown) => {
          this.submitting.set(false);
          this.showChangeError(error);
          return EMPTY;
        }),
      )
      .subscribe();
  };

  /**
   * Shows why the change failed. A 400 puts the server's message under the field it is about;
   * a 401 means the session ended; anything else shows one general message.
   */
  private showChangeError(error: unknown): void {
    if (!(error instanceof HttpErrorResponse)) {
      this.formError.set(generalErrorMessage(500));
      return;
    }
    if (error.status === 401) {
      this.formError.set(SESSION_ENDED_MESSAGE);
      return;
    }
    if (error.status !== 400) {
      this.formError.set(generalErrorMessage(error.status));
      return;
    }
    const currentMessage = firstFieldMessage(error, 'current_password');
    if (currentMessage) {
      this.serverCurrentError.set(currentMessage);
      this.focusField(FIELD_IDS.currentPassword);
      return;
    }
    const newMessage = firstFieldMessage(error, 'new_password');
    if (newMessage) {
      this.serverNewError.set(newMessage);
      this.focusField(FIELD_IDS.newPassword);
      return;
    }
    this.formError.set(generalErrorMessage(500));
  }

  /** Moves keyboard focus to the element with this `id` inside this page. */
  private focusField(id: string): void {
    this.host.nativeElement.querySelector<HTMLElement>(`#${id}`)?.focus();
  }
}
