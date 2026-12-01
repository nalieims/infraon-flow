import { HttpErrorResponse } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';

import { AuthService } from '../../../../../core/auth/auth.service';
import { ResetPasswordPageComponent } from './reset-password-page.component';

describe('ResetPasswordPageComponent', () => {
  let fixture: ComponentFixture<ResetPasswordPageComponent>;
  let authService: AuthService;
  let page: HTMLElement;

  /** Types a value into the field with this id, like a user would. */
  function type(id: string, value: string): void {
    const input = page.querySelector<HTMLInputElement>(`#${id}`)!;
    input.value = value;
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();
  }

  function submit(): void {
    page.querySelector<HTMLFormElement>('form')!.dispatchEvent(new Event('submit'));
    fixture.detectChanges();
  }

  async function createPage(uid?: string, token?: string): Promise<void> {
    await TestBed.configureTestingModule({
      imports: [ResetPasswordPageComponent],
      providers: [provideRouter([])],
    }).compileComponents();
    authService = TestBed.inject(AuthService);
    fixture = TestBed.createComponent(ResetPasswordPageComponent);
    fixture.componentRef.setInput('uid', uid);
    fixture.componentRef.setInput('token', token);
    page = fixture.nativeElement;
    fixture.detectChanges();
  }

  it('shows the invalid-link banner and disables the button when uid or token is missing', async () => {
    await createPage('abc', undefined);

    expect(page.querySelector('#reset-form-error')?.textContent).toContain(
      'This reset link is invalid or has expired.',
    );
    expect(page.querySelector('a[href="/forgot-password"]')).not.toBeNull();
    expect(page.querySelector<HTMLButtonElement>('button[type="submit"]')!.disabled).toBe(true);
  });

  it('shows the rules and the match message as the user types', async () => {
    await createPage('abc', 'def');

    type('reset-new-password', 'short');
    expect(page.querySelector('#reset-password-rules')?.textContent).toContain('(not met yet)');

    type('reset-new-password', 'longenough1!');
    expect(page.querySelector('#reset-password-rules')?.textContent).not.toContain('(not met yet)');

    type('reset-confirm-password', 'longenough');
    expect(page.querySelector('#reset-confirm-error')?.textContent).toContain(
      "Passwords don't match yet.",
    );
    expect(page.querySelector('#reset-confirm-password')?.getAttribute('aria-describedby')).toBe(
      'reset-confirm-error',
    );

    type('reset-confirm-password', 'longenough1!');
    expect(page.querySelector('#reset-confirm-error')).toBeNull();
    expect(page.querySelector('#reset-confirm-match')?.textContent).toContain('Passwords match');
  });

  it('does not call the API when the password is too short, and explains why', async () => {
    await createPage('abc', 'def');
    const request = vi.spyOn(authService, 'confirmPasswordReset');

    type('reset-new-password', 'short1!');
    type('reset-confirm-password', 'short1!');
    submit();

    expect(request).not.toHaveBeenCalled();
    expect(page.querySelector('#reset-new-password-error')?.textContent).toContain(
      'Use at least 10 characters.',
    );
    expect(page.querySelector('#reset-new-password')?.getAttribute('aria-invalid')).toBe('true');
  });

  it('asks for a number and a symbol when the password has neither', async () => {
    await createPage('abc', 'def');

    type('reset-new-password', 'onlylettersonly');
    submit();

    expect(page.querySelector('#reset-new-password-error')?.textContent).toContain(
      'Add a number and a symbol.',
    );
  });

  it('sends uid, token and the new password, then shows "Password updated"', async () => {
    await createPage('abc', 'def');
    const request = vi.spyOn(authService, 'confirmPasswordReset').mockReturnValue(of(undefined));

    type('reset-new-password', 'longenough1!');
    type('reset-confirm-password', 'longenough1!');
    submit();

    expect(request).toHaveBeenCalledExactlyOnceWith({
      uid: 'abc',
      token: 'def',
      new_password: 'longenough1!',
    });
    expect(page.querySelector('h1')?.textContent).toContain('Password updated');
    expect(page.querySelector('a[href="/login"]')?.textContent).toContain('Sign in');
  });

  it('shows the server message under the new password on a 400 about the password', async () => {
    await createPage('abc', 'def');
    const response = new HttpErrorResponse({
      status: 400,
      error: {
        error: {
          code: 'validation_error',
          details: { new_password: ['This password is too common.'] },
        },
      },
    });
    vi.spyOn(authService, 'confirmPasswordReset').mockReturnValue(throwError(() => response));

    type('reset-new-password', 'Password123!');
    type('reset-confirm-password', 'Password123!');
    submit();

    expect(page.querySelector('#reset-new-password-error')?.textContent).toContain(
      'This password is too common.',
    );

    type('reset-new-password', 'Password123!!');
    expect(page.querySelector('#reset-new-password-error')).toBeNull();
  });

  it('shows the invalid-link banner on any other 400', async () => {
    await createPage('abc', 'def');
    const response = new HttpErrorResponse({ status: 400, error: { error: { details: {} } } });
    vi.spyOn(authService, 'confirmPasswordReset').mockReturnValue(throwError(() => response));

    type('reset-new-password', 'longenough1!');
    type('reset-confirm-password', 'longenough1!');
    submit();

    expect(page.querySelector('#reset-form-error')?.textContent).toContain(
      'This reset link is invalid or has expired.',
    );
    expect(page.querySelector('h1')?.textContent).toContain('Choose a new password');
  });
});
