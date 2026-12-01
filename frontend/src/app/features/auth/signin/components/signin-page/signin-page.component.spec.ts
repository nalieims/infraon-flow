import { HttpErrorResponse, provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { NEVER, Subject, of, throwError } from 'rxjs';

import { AuthService } from '../../../../../core/auth/auth.service';
import { authGuard } from '../../../../../core/guards/auth.guard';
import { guestGuard } from '../../../../../core/guards/guest.guard';
import { LoginResponse } from '../../../../../core/models/auth.model';
import { SigninPageComponent } from './signin-page.component';

describe('SigninPageComponent', () => {
  const spyOnLogin = () => vi.spyOn(TestBed.inject(AuthService), 'login');
  const spyOnNavigate = () => vi.spyOn(TestBed.inject(Router), 'navigate');

  let fixture: ComponentFixture<SigninPageComponent>;
  let el: HTMLElement;
  let login: ReturnType<typeof spyOnLogin>;
  let navigate: ReturnType<typeof spyOnNavigate>;

  const loginResponse: LoginResponse = {
    access: 'access-token',
    user: {
      id: '6f05d3ec-b9df-4a35-ae95-5e67fb98d0c0',
      email: 'alex@example.com',
      full_name: 'Alex Morgan',
      timezone: 'Asia/Kolkata',
    },
  };

  const input = (id: string) => el.querySelector<HTMLInputElement>(`#${id}`)!;
  const type = (id: string, value: string) => {
    const field = input(id);
    field.value = value;
    field.dispatchEvent(new Event('input'));
    field.dispatchEvent(new Event('blur'));
    fixture.detectChanges();
  };
  const submit = () => {
    el.querySelector('form')!.dispatchEvent(new Event('submit'));
    fixture.detectChanges();
  };
  const fillValid = () => {
    type('signin-email', 'alex@example.com');
    type('signin-password', 'Strong-password-value');
  };
  const submitButton = () => el.querySelector<HTMLButtonElement>('button[type="submit"]')!;
  const banner = () =>
    el.querySelector('#signin-form-error')?.textContent?.replace(/\s+/g, ' ').trim();
  const failWith = (status: number) =>
    throwError(() => new HttpErrorResponse({ status, error: null }));

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [SigninPageComponent],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();
    // No test reaches a real server: login never answers unless a test says otherwise.
    login = spyOnLogin().mockReturnValue(NEVER);
    navigate = spyOnNavigate().mockResolvedValue(true);
    fixture = TestBed.createComponent(SigninPageComponent);
    el = fixture.nativeElement as HTMLElement;
    fixture.detectChanges();
    await fixture.whenStable();
  });

  it('shows required errors on submit, focuses the email field and does not call the API', () => {
    submit();

    expect(el.querySelector('#signin-email-error')?.textContent).toContain(
      'Enter your work email.',
    );
    expect(el.querySelector('#signin-password-error')?.textContent).toContain(
      'Enter your password.',
    );
    expect(input('signin-email').getAttribute('aria-invalid')).toBe('true');
    expect(input('signin-email').getAttribute('aria-describedby')).toBe('signin-email-error');
    expect(document.activeElement).toBe(input('signin-email'));
    expect(login).not.toHaveBeenCalled();
  });

  it('shows the email format error after leaving the field, and clears it when fixed', () => {
    type('signin-email', 'alex@example');
    expect(el.querySelector('#signin-email-error')?.textContent).toContain(
      'Add the domain ending, e.g. name@company.com.',
    );

    type('signin-email', 'alex@example.com');
    expect(el.querySelector('#signin-email-error')).toBeNull();
  });

  it('signs in with the trimmed email and the untouched password, then opens the dashboard', () => {
    login.mockReturnValue(of(loginResponse));
    type('signin-email', '  alex@example.com ');
    type('signin-password', ' Strong-password-value ');
    submit();

    expect(login).toHaveBeenCalledWith({
      email: 'alex@example.com',
      password: ' Strong-password-value ',
    });
    expect(navigate).toHaveBeenCalledWith(['/dashboard']);
  });

  it.each([401, 403])(
    'shows the "don\'t match" banner for HTTP %i and hides the keep-signed-in and SSO rows',
    (status) => {
      login.mockReturnValue(failWith(status));
      fillValid();
      submit();

      expect(banner()).toContain("That email and password don't match.");
      expect(input('signin-password').getAttribute('aria-invalid')).toBe('true');
      expect(input('signin-password').classList).toContain('border-danger');
      expect(document.activeElement).toBe(input('signin-password'));
      expect(el.querySelector('#signin-keep')).toBeNull();
      expect(el.textContent).not.toContain('Company uses single sign-on?');
      expect(navigate).not.toHaveBeenCalled();
    },
  );

  it.each([
    [429, 'Too many sign-in attempts. Wait a minute, then try again.'],
    [0, 'Unable to connect. Please check your internet connection and try again.'],
    [500, 'Something went wrong. Please try again later.'],
  ])('shows the banner message for HTTP %i', (status, message) => {
    login.mockReturnValue(failWith(status));
    fillValid();
    submit();

    expect(banner()).toBe(message);
    expect(navigate).not.toHaveBeenCalled();
  });

  it('disables the button while signing in and ignores a second submit', () => {
    const pending = new Subject<LoginResponse>();
    login.mockReturnValue(pending);
    fillValid();

    submit();
    expect(submitButton().disabled).toBe(true);
    expect(submitButton().textContent?.trim()).toBe('Signing in...');

    submit();
    expect(login).toHaveBeenCalledTimes(1);

    pending.error(new HttpErrorResponse({ status: 500 }));
    fixture.detectChanges();
    expect(submitButton().disabled).toBe(false);
    expect(submitButton().textContent?.trim()).toBe('Sign in');
  });

  it('shows and hides the password with the eye button', () => {
    const eye = el.querySelector<HTMLButtonElement>('button[aria-controls="signin-password"]')!;
    expect(input('signin-password').type).toBe('password');
    expect(eye.getAttribute('aria-label')).toBe('Show password');

    eye.click();
    fixture.detectChanges();
    expect(input('signin-password').type).toBe('text');
    expect(eye.getAttribute('aria-label')).toBe('Hide password');
    expect(eye.getAttribute('aria-pressed')).toBe('true');
  });
});

@Component({ template: '' })
class BlankPageComponent {}

/**
 * Who may see the sign-in page and where visitors land, using the real route guards:
 * /private stands for any page inside the app (it needs a session), /login is for guests.
 * The session is restored while the app starts, so the guards only read it.
 */
describe('Sign-in page route guards', () => {
  let router: Router;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([
          { path: 'private', canActivate: [authGuard], component: BlankPageComponent },
          { path: 'login', canActivate: [guestGuard], component: SigninPageComponent },
          { path: 'dashboard', component: BlankPageComponent },
        ]),
        provideHttpClient(),
        provideHttpClientTesting(),
      ],
    });
    router = TestBed.inject(Router);
  });

  const signIn = () => TestBed.inject(AuthService).setAccessToken('access-token');

  it('sends a signed-out visitor from a private page to /login', async () => {
    await router.navigateByUrl('/private');

    expect(router.url).toBe('/login');
  });

  it('opens a private page for a signed-in user', async () => {
    signIn();

    await router.navigateByUrl('/private');

    expect(router.url).toBe('/private');
  });

  it('sends a signed-in user from /login to the dashboard', async () => {
    signIn();

    await router.navigateByUrl('/login');

    expect(router.url).toBe('/dashboard');
  });

  it('lets a signed-out visitor open /login', async () => {
    await router.navigateByUrl('/login');

    expect(router.url).toBe('/login');
  });

  it('sends the user to /login again after the session is cleared (log out)', async () => {
    signIn();
    await router.navigateByUrl('/private');
    TestBed.inject(AuthService).clearSession();
    await router.navigateByUrl('/dashboard');

    await router.navigateByUrl('/private');

    expect(router.url).toBe('/login');
  });
});
