import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink } from '@angular/router';

import { BrandLogoComponent } from '../../../../shared/components/brand-logo/brand-logo.component';

/**
 * Page shown at /404, where every unknown address is redirected.
 * There is no Figma frame for it, so it reuses the auth pages' logo, type and button styles.
 */
@Component({
  selector: 'app-not-found-page',
  imports: [RouterLink, BrandLogoComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './not-found-page.component.html',
  styleUrl: './not-found-page.component.css',
})
export class NotFoundPageComponent {}
