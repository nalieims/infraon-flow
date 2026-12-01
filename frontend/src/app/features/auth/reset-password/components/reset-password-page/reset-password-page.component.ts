import { HttpErrorResponse } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  inject,
  input,
  signal,
} from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { EMPTY, catchError, map } from 'rxjs';

import { AuthService } from '../../../../../core/auth/auth.service';
import { ResetPasswordRequest } from '../../../../../core/models/auth.model';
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
  newPassword: 'reset-new-password',
  confirmPassword: 'reset-confirm-password',
};

/** Error text under the new-password field, by validator name. */
const NEW_PASSWORD_MESSAGES: Record<string, string> = {
  required: 'Enter a new password.',
  minlength: `Use at least ${PASSWORD_MIN_LENGTH} characters.`,
  numberAndSymbol: 'Add a number and a symbol.',
};

/** Shown when the emailed link is missing its `uid` or `token`, or the server refuses it. */
const INVALID_LINK_MESSAGE = 'This reset link is invalid or has expired.';

/** Banner text for a failure that is not about the link or the password. */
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
 * Page opened from the emailed reset link, `/reset-password?uid=...&token=...`
 * (Figma: desktop 1621:1126, mobile 1621:1251, success 1621:1218).
 * Step 1 asks for a new password; success switches to the "Password updated" screen.
 * The server signs the user out everywhere when the password changes, so the
 * "sign me out on all other devices" checkbox is shown checked and cannot be changed.
 */
@Component({
  selector: 'app-reset-password-page',
  imports: [
    ReactiveFormsModule,
    RouterLink,
    BrandLogoComponent,
    FieldErrorComponent,
    PasswordStrengthComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './reset-password-page.component.html',
  styleUrl: './reset-password-page.component.css',
})
export class ResetPasswordPageComponent {
  // ----- Inputs: the router binds the `uid` and `token` query parameters here -----
  readonly uid = input<string>();
  readonly token = input<string>();

  // ----- Injected services -----
  private readonly authService = inject(AuthService);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  /** The two password fields. The server checks the same rules again. */
  protected readonly form = new FormGroup({
    newPassword: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, passwordPolicyValidator],
    }),
    confirmPassword: new FormControl('', { nonNullable: true }),
  });

  // ----- State -----

  /** True once the password was changed: the page shows "Password updated". */
  protected readonly updated = signal(false);
  /** True after the user pressed "Update password" at least once. */
  protected readonly submitted = signal(false);
  /** True while the request waits for the server. */
  protected readonly submitting = signal(false);
  protected readonly newPasswordVisible = signal(false);
  protected readonly confirmPasswordVisible = signal(false);
  /** Message from the server about the new password (for example "too common"). */
  protected readonly serverPasswordError = signal<string | null>(null);
  /** Banner text for a refused link or any other failure. */
  protected readonly formError = signal<string | null>(null);

  /** Changes on every form event (typing, blur), so the computed values below recalculate. */
  private readonly formChanged = toSignal(this.form.events);

  // ----- Values derived from state (computed) -----

  /** True when the page was opened without a complete reset link. */
  protected readonly linkMissing = computed(() => !this.uid() || !this.token());

  /** The banner shown above the form: a missing link or the last failure. */
  protected readonly bannerMessage = computed(() => {
    if (this.linkMissing()) {
      return INVALID_LINK_MESSAGE;
    }
    return this.formError();
  });

  /** The new password as typed now. */
  protected readonly newPasswordValue = computed(() => {
    this.formChanged();
    return this.form.controls.newPassword.value;
  });

  /** The confirmation as typed now. */
  private readonly confirmPasswordValue = computed(() => {
    this.formChanged();
    return this.form.controls.confirmPassword.value;
  });

  /** True when both fields hold the same non-empty password. */
  protected readonly passwordsMatch = computed(
    () =>
      this.confirmPasswordValue() !== '' && this.confirmPasswordValue() === this.newPasswordValue(),
  );

  /** Error under "New password": the server's message wins over the browser's. */
  protected readonly newPasswordError = computed(() => {
    this.formChanged();
    const server = this.serverPasswordError();
    if (server) {
      return server;
    }
    const control = this.form.controls.newPassword;
    if (control.valid || !(this.submitted() || control.touched)) {
      return null;
    }
    const errorName = Object.keys(control.errors ?? {}).find((name) => NEW_PASSWORD_MESSAGES[name]);
    return errorName ? NEW_PASSWORD_MESSAGES[errorName] : null;
  });

  /** Error under "Confirm new password": empty after leaving it, or different from the new one. */
  protected readonly confirmPasswordError = computed(() => {
    this.formChanged();
    const confirmation = this.confirmPasswordValue();
    if (confirmation === '') {
      const userWasHere = this.submitted() || this.form.controls.confirmPassword.touched;
      return userWasHere ? 'Confirm your new password.' : null;
    }
    return this.passwordsMatch() ? null : "Passwords don't match yet.";
  });

  /** True when the banner is about the link, so the page offers to request a new one. */
  protected readonly canRequestNewLink = computed(
    () => this.bannerMessage() === INVALID_LINK_MESSAGE,
  );

  constructor() {
    // The server's message is about the old text, so it goes away as soon as the user types.
    this.form.controls.newPassword.valueChanges
      .pipe(takeUntilDestroyed())
      .subscribe(() => this.serverPasswordError.set(null));
  }

  // ----- Template actions -----

  protected toggleNewPassword(): void {
    this.newPasswordVisible.update((visible) => !visible);
  }

  protected toggleConfirmPassword(): void {
    this.confirmPasswordVisible.update((visible) => !visible);
  }

  /** "Update password" button: check the fields, then call the API. */
  protected submit(): void {
    if (this.submitting() || this.linkMissing()) {
      return;
    }
    this.submitted.set(true);
    this.form.markAllAsTouched();
    this.serverPasswordError.set(null);

    if (this.newPasswordError()) {
      this.focusField(FIELD_IDS.newPassword);
      return;
    }
    if (this.confirmPasswordError()) {
      this.focusField(FIELD_IDS.confirmPassword);
      return;
    }

    this.resetPassword({
      uid: this.uid() ?? '',
      token: this.token() ?? '',
      new_password: this.form.controls.newPassword.value,
    });
  }

  // ----- API call -----

  /** Sends the new password with the link's `uid` and `token`. Success shows "Password updated". */
  private readonly resetPassword = (body: ResetPasswordRequest): void => {
    this.formError.set(null);
    this.submitting.set(true);
    this.authService
      .confirmPasswordReset(body)
      .pipe(
        map(() => {
          this.submitting.set(false);
          this.updated.set(true);
        }),
        catchError((error: unknown) => {
          this.submitting.set(false);
          this.showResetError(error);
          return EMPTY;
        }),
      )
      .subscribe();
  };

  /**
   * Shows why the reset failed. A 400 with a message about the new password goes under that
   * field; any other 400 means the link was refused. Other failures show one general message.
   */
  private showResetError(error: unknown): void {
    if (!(error instanceof HttpErrorResponse)) {
      this.formError.set(generalErrorMessage(500));
      return;
    }
    if (error.status !== 400) {
      this.formError.set(generalErrorMessage(error.status));
      return;
    }
    const passwordMessage = firstFieldMessage(error, 'new_password');
    if (passwordMessage) {
      this.serverPasswordError.set(passwordMessage);
      this.focusField(FIELD_IDS.newPassword);
      return;
    }
    this.formError.set(INVALID_LINK_MESSAGE);
  }

  /** Moves keyboard focus to the element with this `id` inside this page. */
  private focusField(id: string): void {
    this.host.nativeElement.querySelector<HTMLElement>(`#${id}`)?.focus();
  }
}
