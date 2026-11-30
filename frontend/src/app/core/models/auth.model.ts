/** Body sent to `POST /auth/login/` (API Design, Auth > Login). */
export interface LoginRequest {
  email: string;
  password: string;
}

/** The signed-in user, as returned by login. */
export interface AuthUser {
  id: string;
  email: string;
  full_name: string;
  timezone: string;
}

/**
 * Body returned by login with `200 OK`.
 * The refresh token is not here: the server sends it as the `infraon_refresh` cookie.
 */
export interface LoginResponse {
  access: string;
  user: AuthUser;
}

/**
 * Body returned by refresh with `200 OK`.
 * A new `infraon_refresh` cookie comes with it, which the browser saves by itself.
 */
export interface RefreshResponse {
  access: string;
}

/** Body sent to `POST /auth/password/change/` (signed-in user changing their own password). */
export interface ChangePasswordRequest {
  current_password: string;
  new_password: string;
}

/** Body sent to `POST /auth/password/reset/`: asks for a reset link to be emailed. */
export interface ForgotPasswordRequest {
  email: string;
}

/**
 * Body sent to `POST /auth/password/reset/confirm/`: sets the new password from the emailed link.
 * `uid` and `token` come from the link `/reset-password?uid=...&token=...`.
 * The backend replies 204 and signs out every session; 400 means the link or password is not valid.
 */
export interface ResetPasswordRequest {
  uid: string;
  token: string;
  new_password: string;
}
