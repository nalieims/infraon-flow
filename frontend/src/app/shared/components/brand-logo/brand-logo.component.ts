import { ChangeDetectionStrategy, Component } from '@angular/core';

/**
 * Infraon logo with the "Flow" product name beside it, centred above the auth cards
 * (Figma 1408:296, 1621:1139). Smaller on phones, larger from `lg`.
 */
@Component({
  selector: 'app-brand-logo',
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './brand-logo.component.html',
  styleUrl: './brand-logo.component.css',
  host: { class: 'flex items-center justify-center gap-2.5' },
})
export class BrandLogoComponent {}
