import { HttpErrorResponse, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';

import { AuthService } from '../../../../../core/auth/auth.service';
import { authInterceptor } from '../../../../../core/interceptors/auth.interceptor';
import { ChangePasswordPageComponent } from './change-password-page.component';

describe('ChangePasswordPageComponent', () => {
  let fixture: ComponentFixture<ChangePasswordPageComponent>;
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

  const text = (selector: string) => page.querySelector(selector)?.textContent?.trim();

  async function createPage(signedIn = true): Promise<void> {
    await TestBed.configureTestingModule({
      imports: [ChangePasswordPageComponent],
      providers: [provideRouter([])],
    }).compileComponents();
    authService = TestBed.inject(AuthService);
    if (signedIn) {
      authService.setAccessToken('access-token');
    }
    fixture = TestBed.createComponent(ChangePasswordPageComponent);
    page = fixture.nativeElement;
    fixture.detectChanges();
  }

  it('shows the session banner, a sign-in link and a disabled button when nobody is signed in', async () => {
    await createPage(false);

    expect(text('#change-form-error')).toContain('Your session has ended.');
    expect(page.querySelector('#change-form-error a[href="/login"]')).not.toBeNull();
    expect(page.querySelector<HTMLButtonElement>('button[type="submit"]')!.disabled).toBe(true);
  });

  it('asks for both passwords and does not call the API when they are empty', async () => {
    await createPage();
    const request = vi.spyOn(authService, 'changePassword');

    submit();

    expect(request).not.toHaveBeenCalled();
    expect(text('#change-current-error')).toContain('Enter your current password.');
    expect(page.querySelector('#change-current-password')?.getAttribute('aria-invalid')).toBe(
      'true',
    );
  });

  it('applies the password rules to the new password, and rejects the current one again', async () => {
    await createPage();
    const request = vi.spyOn(authService, 'changePassword');
    type('change-current-password', 'Oldpass1!ok');

    type('change-new-password', 'short1!');
    submit();
    expect(text('#change-new-error')).toContain('Use at least 10 characters.');

    type('change-new-password', 'onlyletterslonger');
    submit();
    expect(text('#change-new-error')).toContain('Add a number and a symbol.');

    type('change-new-password', 'Oldpass1!ok');
    submit();
    expect(text('#change-new-error')).toContain('different from your current one');

    expect(request).not.toHaveBeenCalled();
  });

  it('sends both passwords, then shows "Password updated"', async () => {
    await createPage();
    const request = vi
      .spyOn(authService, 'changePassword')
      .mockReturnValue(of({ access: 'new-access-token' }));

    type('change-current-password', 'Oldpass1!ok');
    type('change-new-password', 'Newpass2!ok');
    submit();

    expect(request).toHaveBeenCalledExactlyOnceWith({
      current_password: 'Oldpass1!ok',
      new_password: 'Newpass2!ok',
    });
    expect(text('h1')).toContain('Password updated');
    expect(page.querySelector('a[href="/dashboard"]')?.textContent).toContain('Back to dashboard');
  });

  it('shows the server message under the current password on a wrong current password', async () => {
    await createPage();
    const response = new HttpErrorResponse({
      status: 400,
      error: {
        error: {
          code: 'validation_error',
          details: { current_password: ['Current password is incorrect.'] },
        },
      },
    });
    vi.spyOn(authService, 'changePassword').mockReturnValue(throwError(() => response));

    type('change-current-password', 'Wrongpass1!');
    type('change-new-password', 'Newpass2!ok');
    submit();

    expect(text('#change-current-error')).toContain('Current password is incorrect.');
    expect(text('h1')).toContain('Change your password');

    type('change-current-password', 'Wrongpass2!');
    expect(page.querySelector('#change-current-error')).toBeNull();
  });

  it('shows the server message under the new password when the server refuses it', async () => {
    await createPage();
    const response = new HttpErrorResponse({
      status: 400,
      error: {
        error: { code: 'validation_error', details: { new_password: ['This password is too common.'] } },
      },
    });
    vi.spyOn(authService, 'changePassword').mockReturnValue(throwError(() => response));

    type('change-current-password', 'Oldpass1!ok');
    type('change-new-password', 'Password123!');
    submit();

    expect(text('#change-new-error')).toContain('This password is too common.');
  });

  it('shows the session banner when the server answers 401', async () => {
    await createPage();
    vi.spyOn(authService, 'changePassword').mockReturnValue(
      throwError(() => new HttpErrorResponse({ status: 401 })),
    );

    type('change-current-password', 'Oldpass1!ok');
    type('change-new-password', 'Newpass2!ok');
    submit();

    expect(text('#change-form-error')).toContain('Your session has ended.');
    expect(page.querySelector('#change-form-error a[href="/login"]')).not.toBeNull();
  });
});

@Component({ template: '' })
class BlankPageComponent {}

/**
 * The 10-minute access token expires while the user is on this page: the real interceptor
 * refreshes the token once and retries the request once (API hand-off, section 14).
 */
describe('ChangePasswordPageComponent with an expired access token', () => {
  let fixture: ComponentFixture<ChangePasswordPageComponent>;
  let http: HttpTestingController;
  let authService: AuthService;
  let page: HTMLElement;

  function type(id: string, value: string): void {
    const input = page.querySelector<HTMLInputElement>(`#${id}`)!;
    input.value = value;
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();
  }

  /** Waits until the page's request for this path has been sent, then returns it. */
  const sentTo = (path: string) =>
    vi.waitFor(() => http.expectOne((request) => request.url.endsWith(path)));

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ChangePasswordPageComponent],
      providers: [
        provideRouter([{ path: 'login', component: BlankPageComponent }]),
        provideHttpClient(withInterceptors([authInterceptor])),
        provideHttpClientTesting(),
      ],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
    authService = TestBed.inject(AuthService);
    authService.setAccessToken('old-token');
    fixture = TestBed.createComponent(ChangePasswordPageComponent);
    page = fixture.nativeElement;
    fixture.detectChanges();

    type('change-current-password', 'Oldpass1!ok');
    type('change-new-password', 'Newpass2!ok');
    page.querySelector<HTMLFormElement>('form')!.dispatchEvent(new Event('submit'));
    fixture.detectChanges();
  });

  it('refreshes the token once and retries the request with the new token', async () => {
    const first = await sentTo('auth/password/change/');
    expect(first.request.headers.get('Authorization')).toBe('Bearer old-token');
    first.flush(null, { status: 401, statusText: 'Unauthorized' });

    const refresh = await sentTo('auth/refresh/');
    expect(refresh.request.withCredentials).toBe(true);
    refresh.flush({ access: 'refreshed-token' });

    const retry = await sentTo('auth/password/change/');
    expect(retry.request.headers.get('Authorization')).toBe('Bearer refreshed-token');
    retry.flush({ access: 'changed-token' });

    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(page.querySelector('h1')?.textContent).toContain('Password updated');
    });
    http.verify();
  });

  it('opens the sign-in page when the refresh fails, and does not retry', async () => {
    (await sentTo('auth/password/change/')).flush(null, {
      status: 401,
      statusText: 'Unauthorized',
    });
    (await sentTo('auth/refresh/')).flush(null, { status: 401, statusText: 'Unauthorized' });

    await vi.waitFor(() => expect(TestBed.inject(Router).url).toBe('/login'));
    expect(authService.isAuthenticated()).toBe(false);
    http.verify();
  });

  it('retries only once when the retried request is refused again', async () => {
    (await sentTo('auth/password/change/')).flush(null, {
      status: 401,
      statusText: 'Unauthorized',
    });
    (await sentTo('auth/refresh/')).flush({ access: 'refreshed-token' });
    (await sentTo('auth/password/change/')).flush(null, {
      status: 401,
      statusText: 'Unauthorized',
    });

    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(page.querySelector('#change-form-error')?.textContent).toContain(
        'Your session has ended.',
      );
    });
    http.verify();
  });
});
