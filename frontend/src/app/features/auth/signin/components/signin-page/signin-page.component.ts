import { HttpErrorResponse } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  inject,
  signal,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { EMPTY, catchError, map } from 'rxjs';

import { AuthService } from '../../../../../core/auth/auth.service';
import { LoginRequest } from '../../../../../core/models/auth.model';
import { FieldErrorComponent } from '../../../../../shared/components/field-error/field-error.component';
import { workEmailValidator } from '../../../../../shared/utils/email-validators';

/** The two fields of the sign-in form. */
type SigninField = 'email' | 'password';

/** Error text under each field, by validator name (same wording as sign-up). */
const MESSAGES: Record<SigninField, Record<string, string>> = {
  email: {
    required: 'Enter your work email.',
    email: 'Enter a valid email address, e.g. name@company.com.',
    domainEnding: 'Add the domain ending, e.g. name@company.com.',
  },
  password: {
    required: 'Enter your password.',
  },
};

/** Field ids in the template, used to move keyboard focus. */
const FIELD_IDS: Record<SigninField, string> = {
  email: 'signin-email',
  password: 'signin-password',
};

/** Banner text for a failed sign-in that is not "wrong email or password". */
function generalErrorMessage(status: number): string {
  if (status === 429) {
    return 'Too many sign-in attempts. Wait a minute, then try again.';
  }
  if (status === 0) {
    // Status 0 means no response at all: offline, server down, or blocked.
    return 'Unable to connect. Please check your internet connection and try again.';
  }
  return 'Something went wrong. Please try again later.';
}

/**
 * Sign-in page on /login (Figma: desktop 1408:7, error 1408:147, mobile 1312:376).
 * Desktop shows a product overview panel on the left; phones show only the form.
 * A successful sign-in saves the session in AuthService and opens the dashboard.
 */
@Component({
  selector: 'app-signin-page',
  imports: [ReactiveFormsModule, RouterLink, FieldErrorComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './signin-page.component.html',
  styleUrl: './signin-page.component.css',
})
export class SigninPageComponent {
  // ----- Injected services -----
  private readonly authService = inject(AuthService);
  private readonly router = inject(Router);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  /** Year shown in the footer copyright line. */
  protected readonly year = new Date().getFullYear();

  /** The sign-in form. "Keep me signed in" is not part of it: the API has no such option yet. */
  protected readonly form = new FormGroup({
    email: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, workEmailValidator],
    }),
    password: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
  });

  // ----- State -----

  /** True after the user pressed "Sign in" at least once. */
  protected readonly submitted = signal(false);
  /** True while the login request is waiting for the server. */
  protected readonly submitting = signal(false);
  /** Whether the password is shown as plain text. */
  protected readonly passwordVisible = signal(false);
  /** True when the server said the email and password don't match (401, or 403 for now). */
  protected readonly credentialsRejected = signal(false);
  /** Banner text for any other failure (too many attempts, no connection, server error). */
  protected readonly formError = signal<string | null>(null);

  /** Changes on every form event (typing, blur, validation), so `errors` recalculates. */
  private readonly formChanged = toSignal(this.form.events);

  // ----- Values derived from state (computed) -----

  /** The message under each field, or null. Shown after the user left the field or pressed submit. */
  protected readonly errors = computed(() => {
    this.formChanged();
    this.submitted();
    return {
      email: this.fieldMessage('email'),
      password: this.fieldMessage('password'),
    };
  });

  /** What screen readers read for the password field: its own error, the banner, or nothing. */
  protected readonly passwordDescribedBy = computed(() => {
    if (this.errors().password) {
      return 'signin-password-error';
    }
    if (this.credentialsRejected()) {
      return 'signin-form-error';
    }
    return null;
  });

  /** True while a red banner is shown. Figma hides "Keep me signed in" and SSO then. */
  protected readonly hasBanner = computed(
    () => this.credentialsRejected() || this.formError() !== null,
  );

  // ----- Template actions -----

  /** Eye button: show or hide the password. */
  protected togglePassword(): void {
    this.passwordVisible.update((visible) => !visible);
  }

  /** "Sign in" button: check the fields, then call the API. */
  protected submit(): void {
    if (this.submitting()) {
      return;
    }
    this.submitted.set(true);
    this.form.markAllAsTouched();
    if (this.form.invalid) {
      this.focusFirstInvalidField();
      return;
    }

    const formValue = this.form.getRawValue();
    this.signIn({ email: formValue.email.trim(), password: formValue.password });
  }

  // ----- API call -----

  /** Sends the email and password to the API. Success opens the dashboard; failure shows a banner. */
  private readonly signIn = (body: LoginRequest): void => {
    this.credentialsRejected.set(false);
    this.formError.set(null);
    this.submitting.set(true);
    this.authService
      .login(body)
      .pipe(
        map(() => {
          this.submitting.set(false);
          this.router.navigate(['/dashboard']);
        }),
        catchError((error: unknown) => {
          this.submitting.set(false);
          this.showSigninError(error);
          return EMPTY;
        }),
      )
      .subscribe();
  };

  /**
   * Shows why sign-in failed.
   * 401 (and 403 until the backend fix is deployed) means the email and password don't match.
   * Any other failure shows one general message.
   */
  private showSigninError(error: unknown): void {
    const status = error instanceof HttpErrorResponse ? error.status : 500;
    if (status === 401 || status === 403) {
      this.credentialsRejected.set(true);
      this.focusField(FIELD_IDS.password);
      return;
    }
    this.formError.set(generalErrorMessage(status));
  }

  // ----- Small helpers -----

  /** The browser-side error for one field, or null until the user has left it or pressed submit. */
  private fieldMessage(field: SigninField): string | null {
    const control = this.form.controls[field];
    const userWasHere = this.submitted() || control.touched;
    if (control.valid || !userWasHere) {
      return null;
    }
    const errorNames = Object.keys(control.errors ?? {});
    for (const errorName of errorNames) {
      const message = MESSAGES[field][errorName];
      if (message) {
        return message;
      }
    }
    return null;
  }

  /** Moves focus to the first field that fails validation. */
  private focusFirstInvalidField(): void {
    const firstInvalid = (['email', 'password'] as const).find(
      (field) => this.form.controls[field].invalid,
    );
    if (firstInvalid) {
      this.focusField(FIELD_IDS[firstInvalid]);
    }
  }

  /** Moves keyboard focus to the element with this `id` inside this page. */
  private focusField(id: string): void {
    this.host.nativeElement.querySelector<HTMLElement>(`#${id}`)?.focus();
  }
}
