import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { DestroyRef } from '@angular/core';
import { Component, inject, output, signal } from '@angular/core';
import {
  FormControl,
  FormGroup,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';

@Component({
  selector: 'app-register',
  imports: [ReactiveFormsModule],
  template: `
    <form
      [formGroup]="form"
      (input)="statusMessage.set('')"
      (ngSubmit)="onSubmit()"
      aria-labelledby="register-title">
      <div class="form-heading">
        <span class="eyebrow">CINEMA</span>
        <h2 id="register-title">
          {{
            isRegistering()
              ? 'Create an account'
              : 'Get access to more features'
          }}
        </h2>
        <p>Your next favorite movie is waiting.</p>
        <h3 class="mode-switch">
          @if (isRegistering()) {
            Already have an account?
            <button type="button" [disabled]="pending()" class="mode-link" (click)="setMode(false)">
              Sign In
            </button>
          } @else {
            Don't have an account?
            <button type="button" [disabled]="pending()" class="mode-link" (click)="setMode(true)">
              Register
            </button>
          }
        </h3>
      </div>
      @if (isRegistering()) {
        <label>
          First name
          <input
            type="text"
            [readOnly]="pending()" formControlName="firstName"
            autocomplete="given-name"
            placeholder="First name"
            required />
          @if (form.controls.firstName.getError('server'); as message) {
          <span class="field-error" role="alert">{{ message }}</span>
        } @else if (
            form.controls.firstName.touched && form.controls.firstName.invalid
          ) {
            <span class="field-error">Enter your first name.</span>
          }
        </label>
        <label>
          Last name
          <input
            type="text"
            [readOnly]="pending()" formControlName="lastName"
            autocomplete="family-name"
            placeholder="Last name"
            required />
          @if (form.controls.lastName.getError('server'); as message) {
          <span class="field-error" role="alert">{{ message }}</span>
        } @else if (
            form.controls.lastName.touched && form.controls.lastName.invalid
          ) {
            <span class="field-error">Enter your last name.</span>
          }
        </label>
      }
      <label>
        Email
        <input
          type="email"
          [readOnly]="pending()" formControlName="email"
          autocomplete="email"
          placeholder="you@example.com"
          required />
        @if (form.controls.email.getError('server'); as message) {
          <span class="field-error" role="alert">{{ message }}</span>
        } @else if (form.controls.email.touched && form.controls.email.invalid) {
          <span class="field-error">Enter a valid email address.</span>
        }
      </label>

      <label>
        Password
        <input
          type="password"
          [readOnly]="pending()" formControlName="password"
          [autocomplete]="isRegistering() ? 'new-password' : 'current-password'"
          [placeholder]="
            isRegistering() ? 'At least 8 characters' : 'Enter your password'
          "
          [attr.minlength]="isRegistering() ? 8 : null"
          required />
        @if (form.controls.password.getError('server'); as message) {
          <span class="field-error" role="alert">{{ message }}</span>
        } @else if (form.controls.password.touched && form.controls.password.invalid) {
          <span class="field-error">{{
            isRegistering()
              ? 'Use at least 8 characters.'
              : 'Enter your password.'
          }}</span>
        }
      </label>

      <button type="submit" [disabled]="pending()">
        {{ isRegistering() ? 'Create account' : 'Sign In' }}
      </button>
      @if (statusMessage()) {
        <p role="status">{{ statusMessage() }}</p>
      }
    </form>
  `,
  styles: `
    :host {
      display: block;
      color: #172554;
      background: #fff;
      text-align: left;
    }

    form {
      display: grid;
      gap: 20px;
      padding: 28px;
      border: 1px solid #dbeafe;
      border-radius: 18px;
    }

    .eyebrow {
      color: #2563eb;
      font-size: 11px;
      font-weight: 700;
      letter-spacing: 0.18em;
    }

    h2 {
      margin: 8px 0;
      font-size: 24px;
      font-weight: 700;
      line-height: 1.2;
    }

    p {
      margin: 0;
      color: #64748b;
      font-size: 14px;
      line-height: 1.5;
    }

    label {
      display: grid;
      gap: 8px;
      font-size: 14px;
      font-weight: 600;
    }

    input {
      box-sizing: border-box;
      width: 100%;
      min-width: 0;
      padding: 12px 14px;
      border: 1px solid #cbd5e1;
      border-radius: 10px;
      background: #f8fafc;
      color: #0f172a;
      font: inherit;
      font-weight: 400;
      transition:
        border-color 150ms,
        box-shadow 150ms;
    }

    input::placeholder {
      color: #64748b;
    }
    input:focus {
      outline: none;
      border-color: #2563eb;
      box-shadow: 0 0 0 3px #dbeafe;
      background: #fff;
    }

    .field-error {
      color: #b91c1c;
      font-size: 12px;
      font-weight: 400;
    }

    input.ng-invalid.ng-touched {
      border-color: #b91c1c;
    }

    button[type='submit'] {
      box-sizing: border-box;
      width: 100%;
      justify-self: stretch;
    }

    button {
      min-height: 46px;
      padding: 12px;
      border: 0;
      border-radius: 10px;
      background: #1d4ed8;
      color: #fff;
      font: inherit;
      font-size: 14px;
      font-weight: 600;
      cursor: pointer;
      transition: background 150ms;
    }

    button:hover {
      background: #1e40af;
    }
    button:focus-visible {
      outline: 3px solid #60a5fa;
      outline-offset: 3px;
    }

    .mode-switch {
      margin: 14px 0 0;
      color: #64748b;
      font-size: 14px;
      font-weight: 400;
      line-height: 1.6;
    }

    .mode-link {
      min-height: auto;
      padding: 2px 0;
      border-radius: 2px;
      background: transparent;
      color: #1d4ed8;
      font-weight: 700;
      text-decoration: underline;
      text-underline-offset: 3px;
    }

    .mode-link:hover {
      background: transparent;
      color: #1e40af;
    }
  `,
})
export class RegisterComponent {
  readonly isRegistering = signal(false);
  readonly statusMessage = signal('');
  readonly feedback = output<{ success: boolean; message: string }>();
  readonly signedIn = output<string>();
  readonly pending = signal(false);
  private readonly http = inject(HttpClient);
  private readonly destroyRef = inject(DestroyRef);
  readonly form = new FormGroup({
    firstName: new FormControl(
      { value: '', disabled: true },
      {
        nonNullable: true,
        validators: [Validators.required, Validators.pattern(/\S/)],
      }
    ),
    lastName: new FormControl(
      { value: '', disabled: true },
      {
        nonNullable: true,
        validators: [Validators.required, Validators.pattern(/\S/)],
      }
    ),
    email: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.email],
    }),
    password: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required],
    }),
  });

  setMode(registering: boolean): void {
    this.statusMessage.set('');
    this.isRegistering.set(registering);
    const { firstName, lastName, password } = this.form.controls;

    if (registering) {
      firstName.enable();
      lastName.enable();
    } else {
      firstName.disable();
      lastName.disable();
    }

    password.setValidators(
      registering
        ? [Validators.required, Validators.minLength(8)]
        : [Validators.required]
    );
    password.reset();
    this.form.markAsUntouched();
  }

  onSubmit(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      this.feedback.emit({ success: false, message: 'Check the highlighted fields.' });
      return;
    }

    const { email, password, firstName, lastName } = this.form.getRawValue();
    if (this.pending()) return;
    const registering = this.isRegistering();
    const endpoint = registering ? '/api/auth/register' : '/api/auth/login';
    const credentials = { email: email.trim(), password };
    const body = registering ? { ...credentials, firstName, lastName } : credentials;

    this.pending.set(true);
    this.statusMessage.set(registering ? 'Creating account...' : 'Signing in...');
    this.http.post<{ id: number }>(endpoint, body)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.pending.set(false);
          this.feedback.emit({ success: true, message: registering ? 'Account created. You can now sign in.' : 'Signed in successfully.' });
          if (!registering) {
            this.signedIn.emit(credentials.email);
            return;
          }
          this.setMode(false);
          this.statusMessage.set('Account created.');
        },
        error: (error: HttpErrorResponse) => {
          this.pending.set(false);
          const { field, message } = error.error ?? {};
          this.feedback.emit({
            success: false,
            message: typeof message === 'string' ? message : 'Request failed. Please try again.',
          });
          if (typeof message === 'string' && Object.prototype.hasOwnProperty.call(this.form.controls, field)) {
            const control = this.form.controls[field as keyof typeof this.form.controls];
            control.setErrors({ ...control.errors, server: message });
            control.markAsTouched();
            this.statusMessage.set('');
          } else {
            this.statusMessage.set(typeof message === 'string' ? message : 'Request failed. Please try again.');
          }
        },
      });
  }
}