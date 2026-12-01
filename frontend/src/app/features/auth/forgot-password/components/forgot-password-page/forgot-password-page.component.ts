import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormControl, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { EMPTY, catchError, map } from 'rxjs';

import { FieldErrorComponent } from '../../../../../shared/components/field-error/field-error.component';
import { AuthService } from '../../../../../core/auth/auth.service';

/** Banner text when the request itself failed (the API never says whether the email exists). */
function requestErrorMessage(error: unknown): string {
  const status = error instanceof HttpErrorResponse ? error.status : 500;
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
 * Forgot-password page on /forgot-password (Figma: reset 1408:291, link sent 1408:336).
 * The API always answers 202 with the same message, so "Check your inbox" is shown for any
 * valid email, whether or not it has an account.
 */
@Component({
  selector: 'app-forgot-password-page',
  imports: [RouterLink, ReactiveFormsModule, FieldErrorComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './forgot-password-page.component.html',
  styleUrl: './forgot-password-page.component.css',
})
export class ForgotPasswordPageComponent {
  private readonly authService = inject(AuthService);

  // Stores the email entered by the user
  readonly email = new FormControl('', {
    nonNullable: true,
    validators: [Validators.required, Validators.email],
  });

  // Stores whether the user has submitted the form
  readonly submitted = signal(false);

  /** True while the request waits for the server. */
  readonly submitting = signal(false);

  /** Banner text when the request failed, or null. */
  readonly requestError = signal<string | null>(null);

  // Stores the email after the API accepted the request
  readonly sentTo = signal<string | null>(null);

  // Handles the Send reset link button and the Enter key. `preventDefault` stops the browser
  // from reloading the page, because this form is not an Angular `ngSubmit` form.
  submit(event: Event): void {
    event.preventDefault();
    if (this.submitting()) {
      return;
    }
    this.submitted.set(true);

    // Stop if the email is invalid
    if (this.email.invalid) {
      this.email.markAsTouched();
      return;
    }

    this.sendResetLink(this.email.value.trim());
  }

  /** Asks the API to email a reset link. Success changes the page to "Check your inbox". */
  private readonly sendResetLink = (email: string): void => {
    this.requestError.set(null);
    this.submitting.set(true);
    this.authService
      .requestPasswordReset({ email })
      .pipe(
        map(() => {
          this.submitting.set(false);
          this.sentTo.set(email);
        }),
        catchError((error: unknown) => {
          this.submitting.set(false);
          this.requestError.set(requestErrorMessage(error));
          return EMPTY;
        }),
      )
      .subscribe();
  };
}
