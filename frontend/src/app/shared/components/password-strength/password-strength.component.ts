import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

import { passwordStrength } from '../../utils/password-strength';
import { PASSWORD_MIN_LENGTH, hasNumberAndSymbol } from '../../utils/password-validators';

/**
 * Four-segment strength bar and the rule checklist shown under a new-password field
 * (Figma 1621:1136). Give it the password typed so far; each rule turns green when met.
 */
@Component({
  selector: 'app-password-strength',
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './password-strength.component.html',
  styleUrl: './password-strength.component.css',
  host: { class: 'flex flex-col gap-2' },
})
export class PasswordStrengthComponent {
  /** The password typed so far. */
  readonly value = input('');

  /** Id for the checklist, so the password field's `aria-describedby` can point at it. */
  readonly listId = input('');

  /** Filled segments (0 to 4), tone and label of the strength bar. */
  protected readonly strength = computed(() => passwordStrength(this.value()));

  /** The checklist; each rule says whether the password meets it yet. */
  protected readonly rules = computed(() => {
    const password = this.value();
    return [
      {
        label: `At least ${PASSWORD_MIN_LENGTH} characters`,
        met: password.length >= PASSWORD_MIN_LENGTH,
      },
      { label: 'A number and a symbol', met: hasNumberAndSymbol(password) },
    ];
  });
}
