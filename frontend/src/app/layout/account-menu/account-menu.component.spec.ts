import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';

import { AuthService } from '../../core/auth/auth.service';
import { AccountMenuComponent } from './account-menu.component';

@Component({ template: '' })
class EmptyPageComponent {}

describe('AccountMenuComponent', () => {
  let fixture: ComponentFixture<AccountMenuComponent>;
  let http: HttpTestingController;

  /** The text of the open account panel (PrimeNG draws it at the end of the page). */
  const panelText = () => document.body.querySelector('.p-popover')?.textContent ?? '';
  const accountButton = () =>
    (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>(
      'button[aria-label="Account menu"]',
    )!;
  const panelButton = (label: string) =>
    Array.from(document.body.querySelectorAll<HTMLButtonElement>('.p-popover button')).find(
      (button) => button.textContent?.includes(label),
    )!;

  async function signIn(): Promise<void> {
    TestBed.inject(AuthService)
      .login({ email: 'priya@company.com', password: 'abcdefghij1!' })
      .subscribe();
    http.expectOne((request) => request.url.endsWith('auth/login/')).flush({
      access: 'access-token',
      user: {
        id: '6f05d3ec-b9df-4a35-ae95-5e67fb98d0c0',
        email: 'priya@company.com',
        full_name: 'Priya Raman',
        timezone: 'Asia/Kolkata',
      },
    });
    fixture.detectChanges();
    await fixture.whenStable();
  }

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [AccountMenuComponent],
      providers: [
        provideRouter([{ path: '**', component: EmptyPageComponent }]),
        provideHttpClient(),
        provideHttpClientTesting(),
      ],
    }).compileComponents();

    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(AccountMenuComponent);
    fixture.detectChanges();
    await fixture.whenStable();
  });

  afterEach(() => {
    document.body.querySelectorAll('.p-popover').forEach((panel) => panel.remove());
  });

  it('opens a panel with the user name, email, reset-password link and log out', async () => {
    await signIn();
    expect(accountButton().textContent?.trim()).toBe('PR');

    accountButton().click();
    fixture.detectChanges();
    await fixture.whenStable();

    expect(panelText()).toContain('Priya Raman');
    expect(panelText()).toContain('priya@company.com');
    expect(panelText()).toContain('Reset password');
    expect(document.body.querySelector('.p-popover a[href="/change-password"]')).not.toBeNull();
    expect(panelButton('Log out')).toBeDefined();
  });

  it('shows the user again after a reload, when the refresh cookie restores the session', async () => {
    TestBed.inject(AuthService).restoreSession().subscribe();
    http
      .expectOne((request) => request.url.endsWith('auth/refresh/'))
      .flush({ access: 'new-access-token' });
    await vi.waitFor(() => http.expectOne((request) => request.url.endsWith('auth/me/'))).then(
      (request) =>
        request.flush({
          id: '6f05d3ec-b9df-4a35-ae95-5e67fb98d0c0',
          email: 'priya@company.com',
          full_name: 'Priya Raman',
          timezone: 'Asia/Kolkata',
        }),
    );
    fixture.detectChanges();
    await fixture.whenStable();

    expect(accountButton().textContent?.trim()).toBe('PR');
    accountButton().click();
    fixture.detectChanges();
    await fixture.whenStable();
    expect(panelText()).toContain('Priya Raman');
    expect(panelText()).toContain('priya@company.com');
  });

  it('stays signed out when there is no valid refresh cookie', async () => {
    const authService = TestBed.inject(AuthService);
    let restored: boolean | undefined;
    authService.restoreSession().subscribe((result) => (restored = result));
    http
      .expectOne((request) => request.url.endsWith('auth/refresh/'))
      .flush(null, { status: 401, statusText: 'Unauthorized' });
    await fixture.whenStable();

    expect(restored).toBe(false);
    expect(authService.isAuthenticated()).toBe(false);
    expect(accountButton().textContent?.trim()).toBe('');
  });

  it('Log out calls the API once, clears the session and opens the sign-in page', async () => {
    await signIn();
    accountButton().click();
    fixture.detectChanges();
    await fixture.whenStable();

    panelButton('Log out').click();
    panelButton('Log out')?.click();
    http
      .expectOne((request) => request.url.endsWith('auth/logout/'))
      .flush(null, { status: 204, statusText: 'No Content' });
    await fixture.whenStable();

    expect(TestBed.inject(AuthService).isAuthenticated()).toBe(false);
    expect(TestBed.inject(Router).url).toBe('/login');
  });

  it('opens the sign-in page even when the log out request fails', async () => {
    await signIn();
    accountButton().click();
    fixture.detectChanges();
    await fixture.whenStable();

    panelButton('Log out').click();
    http
      .expectOne((request) => request.url.endsWith('auth/logout/'))
      .flush(null, { status: 502, statusText: 'Bad Gateway' });
    await fixture.whenStable();

    expect(TestBed.inject(AuthService).isAuthenticated()).toBe(false);
    expect(TestBed.inject(Router).url).toBe('/login');
  });
});
