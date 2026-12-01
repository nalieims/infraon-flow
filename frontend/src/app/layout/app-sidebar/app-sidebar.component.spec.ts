import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';

import { AuthService } from '../../core/auth/auth.service';
import { AppSidebarComponent } from './app-sidebar.component';

@Component({ template: '' })
class EmptyPageComponent {}

describe('AppSidebarComponent', () => {
  let fixture: ComponentFixture<AppSidebarComponent>;
  let element: HTMLElement;

  async function goTo(url: string): Promise<void> {
    await TestBed.inject(Router).navigateByUrl(url);
    fixture.detectChanges();
    await fixture.whenStable();
  }

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [AppSidebarComponent],
      providers: [
        provideRouter([{ path: '**', component: EmptyPageComponent }]),
        provideHttpClient(),
        provideHttpClientTesting(),
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(AppSidebarComponent);
    element = fixture.nativeElement as HTMLElement;
    fixture.detectChanges();
    await fixture.whenStable();
  });

  it('shows the signed-in user’s name, email and initials after login', async () => {
    const text = () => element.textContent ?? '';
    expect(text()).not.toContain('Priya Raman');

    TestBed.inject(AuthService)
      .login({ email: 'alex@example.com', password: 'abcdefghij1!' })
      .subscribe();
    TestBed.inject(HttpTestingController)
      .expectOne((request) => request.url.endsWith('auth/login/'))
      .flush({
        access: 'access-token',
        user: {
          id: '6f05d3ec-b9df-4a35-ae95-5e67fb98d0c0',
          email: 'alex@example.com',
          full_name: 'Alex Morgan',
          timezone: 'Asia/Kolkata',
        },
      });
    fixture.detectChanges();
    await fixture.whenStable();

    expect(text()).toContain('AL');
    expect(text()).toContain('Alex Morgan');
    expect(text()).toContain('alex@example.com');
  });

  it('lists the menu links in Figma order', () => {
    const labels = Array.from(element.querySelectorAll('nav a'), (link) =>
      link.textContent?.trim(),
    );
    expect(labels).toEqual([
      'Dashboard',
      'OKRs',
      'Initiatives',
      'My Tasks',
      'My Day',
      'Teams',
      'Settings',
    ]);
  });

  it('highlights only the link for the current page', async () => {
    await goTo('/okrs/123');

    const active = element.querySelectorAll('nav a[aria-current="page"]');
    expect(active.length).toBe(1);
    expect(active[0].textContent?.trim()).toBe('OKRs');
    expect(active[0].classList).toContain('bg-brand-soft');

    await goTo('/dashboard');
    expect(element.querySelector('nav a[aria-current="page"]')?.textContent?.trim()).toBe(
      'Dashboard',
    );
  });

  it('Log out calls the API once, clears the session and opens the sign-in page', async () => {
    const authService = TestBed.inject(AuthService);
    authService.setAccessToken('access-token');
    const http = TestBed.inject(HttpTestingController);
    const logOutButton = element.querySelector<HTMLButtonElement>('button[aria-label="Log out"]');

    logOutButton?.click();
    logOutButton?.click();
    http.expectOne((request) => request.url.endsWith('auth/logout/')).flush(null, {
      status: 204,
      statusText: 'No Content',
    });
    await fixture.whenStable();

    expect(authService.isAuthenticated()).toBe(false);
    expect(TestBed.inject(Router).url).toBe('/login');
  });

  it('shows Reports as "Soon" and not as a link', () => {
    const reports = element.querySelector('nav [aria-disabled="true"]');
    expect(reports?.textContent).toContain('Reports');
    expect(reports?.textContent).toContain('Soon');
    expect(reports?.tagName).not.toBe('A');
  });
});
