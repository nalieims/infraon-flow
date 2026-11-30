import { HttpErrorResponse } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';

import { AuthService } from '../../../../../core/auth/auth.service';
import { ForgotPasswordPageComponent } from './forgot-password-page.component';

describe('ForgotPasswordPageComponent', () => {
  let fixture: ComponentFixture<ForgotPasswordPageComponent>;
  let authService: AuthService;
  let page: HTMLElement;

  function submitWith(email: string): void {
    const input = page.querySelector<HTMLInputElement>('#forgot-email')!;
    input.value = email;
    input.dispatchEvent(new Event('input'));
    page.querySelector<HTMLFormElement>('form')!.dispatchEvent(new Event('submit'));
    fixture.detectChanges();
  }

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ForgotPasswordPageComponent],
      providers: [provideRouter([])],
    }).compileComponents();
    authService = TestBed.inject(AuthService);
    fixture = TestBed.createComponent(ForgotPasswordPageComponent);
    page = fixture.nativeElement;
    fixture.detectChanges();
  });

  it('does not call the API for an invalid email', () => {
    const request = vi.spyOn(authService, 'requestPasswordReset');

    submitWith('not-an-email');

    expect(request).not.toHaveBeenCalled();
    expect(page.textContent).toContain('Please enter a valid email address.');
  });

  it('sends the trimmed email once and shows "Check your inbox"', () => {
    const request = vi.spyOn(authService, 'requestPasswordReset').mockReturnValue(of(undefined));

    submitWith('  priya@company.com ');

    expect(request).toHaveBeenCalledExactlyOnceWith({ email: 'priya@company.com' });
    expect(page.querySelector('h1')?.textContent).toContain('Check your inbox');
    expect(page.textContent).toContain('priya@company.com');
  });

  it('shows a banner and stays on the form when the request fails', () => {
    const response = new HttpErrorResponse({ status: 429 });
    vi.spyOn(authService, 'requestPasswordReset').mockReturnValue(throwError(() => response));

    submitWith('priya@company.com');

    expect(page.querySelector('#forgot-form-error')?.textContent).toContain('Too many attempts');
    expect(page.querySelector('h1')?.textContent).toContain('Reset your password');
  });
});
