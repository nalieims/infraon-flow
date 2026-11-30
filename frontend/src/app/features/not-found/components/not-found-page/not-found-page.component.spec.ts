import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';

import { NotFoundPageComponent } from './not-found-page.component';

describe('NotFoundPageComponent', () => {
  let fixture: ComponentFixture<NotFoundPageComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [NotFoundPageComponent],
      providers: [provideRouter([])],
    }).compileComponents();
    fixture = TestBed.createComponent(NotFoundPageComponent);
    fixture.detectChanges();
  });

  it('is where an address that does not exist ends up', async () => {
    TestBed.resetTestingModule();
    await TestBed.configureTestingModule({
      providers: [
        provideRouter([
          { path: '404', component: NotFoundPageComponent },
          { path: '**', redirectTo: '404' },
        ]),
      ],
    }).compileComponents();
    const router = TestBed.inject(Router);

    await router.navigateByUrl('/help');

    expect(router.url).toBe('/404');
  });

  it('has one heading and a way back to the sign-in page', () => {
    const page: HTMLElement = fixture.nativeElement;

    expect(page.querySelectorAll('h1').length).toBe(1);
    expect(page.querySelector('h1')?.textContent).toContain('Page not found');
    expect(page.querySelector('a[href="/login"]')?.textContent).toContain('Back to sign in');
  });
});
