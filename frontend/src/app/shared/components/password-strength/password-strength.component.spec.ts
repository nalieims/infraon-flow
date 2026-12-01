import { ComponentFixture, TestBed } from '@angular/core/testing';

import { PasswordStrengthComponent } from './password-strength.component';

describe('PasswordStrengthComponent', () => {
  let fixture: ComponentFixture<PasswordStrengthComponent>;
  let page: HTMLElement;

  function show(value: string): void {
    fixture.componentRef.setInput('value', value);
    fixture.detectChanges();
  }

  const filledSegments = () => page.querySelectorAll('[role="img"] span.bg-success, [role="img"] span.bg-warn').length;
  const ruleStates = () =>
    Array.from(page.querySelectorAll('li'), (item) => item.textContent?.replace(/\s+/g, ' ').trim());

  beforeEach(() => {
    fixture = TestBed.createComponent(PasswordStrengthComponent);
    fixture.componentRef.setInput('listId', 'rules-list');
    page = fixture.nativeElement;
    fixture.detectChanges();
  });

  it('shows an empty bar and two unmet rules before anything is typed', () => {
    expect(filledSegments()).toBe(0);
    expect(ruleStates()).toEqual([
      'At least 10 characters (not met yet)',
      'A number and a symbol (not met yet)',
    ]);
    expect(page.querySelector('ul')?.id).toBe('rules-list');
  });

  it('turns each rule on as the password meets it', () => {
    show('longlonglong');
    expect(ruleStates()).toEqual([
      'At least 10 characters (met)',
      'A number and a symbol (not met yet)',
    ]);

    show('longlong1!');
    expect(ruleStates()).toEqual(['At least 10 characters (met)', 'A number and a symbol (met)']);
    expect(filledSegments()).toBeGreaterThanOrEqual(3);
  });
});
