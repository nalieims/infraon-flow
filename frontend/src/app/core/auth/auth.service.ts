import { Injectable, computed, signal } from '@angular/core';
import { Observable, catchError, finalize, map, of, shareReplay, switchMap, tap } from 'rxjs';

import {
  AuthUser,
  ChangePasswordRequest,
  ForgotPasswordRequest,
  LoginRequest,
  LoginResponse,
  RefreshResponse,
  ResetPasswordRequest,
} from '../models/auth.model';
import { ApiService } from '../services/api.service';

/**
 * Session state holder. The access token and the signed-in user are kept in memory only
 * (never localStorage); the refresh token is intended to live in an HttpOnly cookie set by
 * the backend (System Design §5.1, §9.1).
 */
@Injectable({ providedIn: 'root' })
export class AuthService extends ApiService {
  private readonly accessTokenState = signal<string | null>(null);
  private readonly currentUserState = signal<AuthUser | null>(null);
  /** The refresh request that is running now, shared by every caller; null when none is running. */
  private refreshRequest: Observable<string> | null = null;

  readonly accessToken = this.accessTokenState.asReadonly();
  readonly isAuthenticated = computed(() => this.accessTokenState() !== null);

  /** The signed-in user (id, email, full_name, timezone), or null before login. */
  readonly currentUser = this.currentUserState.asReadonly();

  /** First letter of each word of the user's name: "Bhanu Prakash Reddy" → "BPR". Empty before login. */
  readonly userInitials = computed(() => {
    const fullName = this.currentUserState()?.full_name ?? '';
    return fullName
      .split(' ')
      .filter((word) => word !== '')
      .map((word) => word[0].toUpperCase())
      .join('');
  });

  /**
   * POST auth/login/ (public). On success, keeps the access token and the user in memory.
   * The browser saves the refresh cookie by itself because of `withCredentials`.
   */
  login(body: LoginRequest): Observable<LoginResponse> {
    return this.post<LoginResponse>('auth/login/', body, { withCredentials: true }).pipe(
      tap((response) => {
        this.setAccessToken(response.access);
        this.currentUserState.set(response.user);
      }),
    );
  }

  /**
   * POST auth/refresh/ with no body: the browser sends the refresh cookie by itself.
   * On success, keeps the new access token. On failure (401: cookie missing, expired, logged out
   * or password changed), clears the session.
   * Only one refresh runs at a time: callers that arrive while it runs get the same request,
   * because two refreshes at once would make the server log the user out.
   */
  refreshAccessToken(): Observable<string> {
    if (!this.refreshRequest) {
      // no refresh running? start one
      this.refreshRequest = this.post<RefreshResponse>('auth/refresh/', null, {
        withCredentials: true, // browser sends the infraon_refresh cookie
      }).pipe(
        map((response) => response.access), // { access: "eyJ…" } → "eyJ…"
        tap({
          next: (token) => this.setAccessToken(token), // 200 → save new token in memory
          error: () => this.clearSession(), // 401 → session over: clear token + user
        }),
        finalize(() => (this.refreshRequest = null)), // finished → allow a new refresh next time
        shareReplay(1), // share ONE request with every caller
      );
    }
    return this.refreshRequest; // return the running (shared) request
  }

  /**
   * GET auth/me/: loads the signed-in user's name and email.
   * Needed after a page reload, because refresh returns only a new access token.
   */
  loadCurrentUser(): Observable<AuthUser> {
    return this.get<AuthUser>('auth/me/').pipe(tap((user) => this.currentUserState.set(user)));
  }

  /**
   * Brings the session back after a page reload or a new tab: the access token (kept in memory
   * only) is gone, but the refresh cookie may still be valid. Refreshes the token, then loads
   * the user. Emits true when the user is signed in afterwards, false when they must sign in.
   * It never fails, so it is safe to run while the app starts.
   */
  restoreSession(): Observable<boolean> {
    return this.refreshAccessToken().pipe(
      switchMap(() => this.loadCurrentUser()),
      map(() => true),
      catchError(() => {
        this.clearSession();
        return of(false);
      }),
    );
  }

  /**
   * POST auth/logout/: the server revokes the refresh cookie (always 204).
   * The session is cleared in the browser even when the request fails, so the user is never
   * left looking signed in.
   */
  logout(): Observable<void> {
    // `tap` runs before the caller's `subscribe` callbacks, so the session is already cleared
    // when the caller opens /login.
    return this.post<void>('auth/logout/', null, { withCredentials: true }).pipe(
      tap({ next: () => this.clearSession(), error: () => this.clearSession() }),
    );
  }

  /**
   * POST auth/password/change/ (signed in). Success returns a fresh access token for this device
   * and signs out all other devices.
   */
  changePassword(body: ChangePasswordRequest): Observable<RefreshResponse> {
    return this.post<RefreshResponse>('auth/password/change/', body, {
      withCredentials: true,
    }).pipe(tap((response) => this.setAccessToken(response.access)));
  }

  /**
   * POST auth/password/reset/ (public). Always 202 with a generic message, so the page cannot
   * tell whether the email has an account and must say the same thing either way.
   */
  requestPasswordReset(body: ForgotPasswordRequest): Observable<void> {
    return this.post<void>('auth/password/reset/', body);
  }

  /** POST auth/password/reset/confirm/ (public). 204 on success; 400 for a bad link or weak password. */
  confirmPasswordReset(body: ResetPasswordRequest): Observable<void> {
    return this.post<void>('auth/password/reset/confirm/', body);
  }

  setAccessToken(token: string | null): void {
    this.accessTokenState.set(token);
  }

  clearSession(): void {
    this.accessTokenState.set(null);
    this.currentUserState.set(null);
  }
}
