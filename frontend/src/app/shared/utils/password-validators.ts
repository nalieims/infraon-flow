import { AbstractControl, ValidationErrors } from '@angular/forms';

/** Shortest password the API accepts (API Design, Auth > Register). */
export const PASSWORD_MIN_LENGTH = 10;

/** True when the password has at least one digit and one symbol (a character that is not a letter, digit or space). */
export function hasNumberAndSymbol(value: string): boolean {
  return /\d/.test(value) && /[^A-Za-z0-9\s]/.test(value);
}

/**
 * Password rule from the new-password design: at least `PASSWORD_MIN_LENGTH` characters,
 * with a number and a symbol. An empty value passes, so `Validators.required` reports it.
 * Errors: `minlength`, `numberAndSymbol`.
 */
export function passwordPolicyValidator(control: AbstractControl): ValidationErrors | null {
  const value = String(control.value ?? '');
  if (value === '') {
    return null;
  }
  if (value.length < PASSWORD_MIN_LENGTH) {
    return { minlength: { requiredLength: PASSWORD_MIN_LENGTH, actualLength: value.length } };
  }
  return hasNumberAndSymbol(value) ? null : { numberAndSymbol: true };
}
