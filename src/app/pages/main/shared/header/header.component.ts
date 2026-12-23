import { SessionState } from '../../../../features/auth/session-state';
import { HttpClient } from '@angular/common/http';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Component, ChangeDetectionStrategy, DestroyRef, inject, signal } from '@angular/core';
import { RouterModule } from '@angular/router';
import { RegisterComponent } from '../../../../features/auth/register/register.component';

@Component({
  selector: 'app-header',
  imports: [RouterModule, RegisterComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '(document:click)': 'closeMenu()',
    '(keydown.escape)': 'closeMenu($event)',
  },
  template: `
    <header class="w-full bg-blue-950 py-3">
      <div class="header-layout max-w-screen-xl mx-auto px-4 sm:px-6">
        <a class="brand" [routerLink]="['/main']" aria-label="Cinema home">
          <img class="logo" decoding="async" src="/logo.png" alt="Cinema" />
        </a>
        <nav class="primary-navigation" aria-label="Main navigation">
          <ul class="navigation-list">
            <li>
              <div
                class="dropdown"
                [class.is-open]="activeMenu() === 'movies'"
                (focusout)="closeMenuOnFocusOut($event)">
                <button
                  type="button"
                  class="dropbtn"
                  [attr.aria-expanded]="activeMenu() === 'movies'"
                  aria-controls="header-movies"
                  (click)="toggleMenu('movies', $event)">
                  Movies
                </button>
                <div id="header-movies" class="dropdown-content">
                  <a [routerLink]="['/movies']">Popular</a>
                  <a [routerLink]="['/top-rated']">Top rated</a>
                  <a [routerLink]="['/upcoming']">Upcoming</a>
                  <a [routerLink]="['/now-playing']">Now playing</a>
                </div>
              </div>
            </li>
            <li>
              <div
                class="dropdown"
                [class.is-open]="activeMenu() === 'tv'"
                (focusout)="closeMenuOnFocusOut($event)">
                <button
                  type="button"
                  class="dropbtn"
                  [attr.aria-expanded]="activeMenu() === 'tv'"
                  aria-controls="header-tv"
                  (click)="toggleMenu('tv', $event)">
                  TV Shows
                </button>
                <div id="header-tv" class="dropdown-content">
                  <a [routerLink]="['/tv-popular']">Popular TV</a>
                  <a [routerLink]="['/airing-today']">Airing today</a>
                  <a [routerLink]="['/on-the-air']">On TV</a>
                  <a [routerLink]="['/tv-top-rated']">Top rated</a>
                </div>
              </div>
            </li>
            <li>
              <div
                class="dropdown"
                [class.is-open]="activeMenu() === 'people'"
                (focusout)="closeMenuOnFocusOut($event)">
                <button
                  type="button"
                  class="dropbtn"
                  [attr.aria-expanded]="activeMenu() === 'people'"
                  aria-controls="header-people"
                  (click)="toggleMenu('people', $event)">
                  People
                </button>
                <div id="header-people" class="dropdown-content">
                  <a [routerLink]="['/page-persons']">Popular</a>
                </div>
              </div>
            </li>
            <li>
              <div
                class="dropdown"
                [class.is-open]="activeMenu() === 'more'"
                (focusout)="closeMenuOnFocusOut($event)">
                <button
                  type="button"
                  class="dropbtn"
                  [attr.aria-expanded]="activeMenu() === 'more'"
                  aria-controls="header-more"
                  (click)="toggleMenu('more', $event)">
                  More
                </button>
                <div id="header-more" class="dropdown-content">
                  <a href="#">Discussions</a>
                  <a href="#">Leaderboard</a>
                  <a href="#">Support</a>
                </div>
              </div>
            </li>
          </ul>
        </nav>
        <nav class="account-navigation" aria-label="Account">
          @if (signedInEmail()) {
            <button type="button" class="account-link border-2 border-white rounded-md hover:border-blue-400 hover:bg-white/10 hover:text-blue-300" [disabled]="signingOut()" (click)="signOut()">Sign Out</button>
            @if (logoutFailed()) {
              <span role="alert">Sign out failed. Please try again.</span>
            }
          } @else if (signedInEmail() !== null) {
            <button
              type="button"
              (click)="toggleRegister()"
              [attr.aria-expanded]="showRegister()"
              aria-controls="register-panel"
              class="account-link border-2 border-white rounded-md hover:border-blue-400 hover:bg-white/10 hover:text-blue-300">
              Sign In
            </button>
          }
          <div class="account-popover">
            @if (notice(); as current) {
              <div class="auth-notice" [class.auth-error]="!current.success"
                   [attr.role]="current.success ? 'status' : 'alert'">{{ current.message }}</div>
            }
            @if (!signedInEmail() && showRegister()) {
              <app-register id="register-panel" (signedIn)="onSignedIn($event)" (feedback)="showNotice($event)" />
            }
          </div>
        </nav>
      </div>
    </header>
  `,
  styles: `
    .account-navigation { position: relative; }
    .account-popover {
      position: absolute;
      top: calc(100% + .5rem);
      right: 0;
      z-index: 1000;
      display: grid;
      justify-items: end;
      gap: .5rem;
      width: max-content;
      max-width: calc(100vw - 2rem);
    }
    .account-popover:empty { display: none; }
    .auth-notice {
      max-width: calc(100vw - 2rem);
      z-index: 1000;
      padding: .75rem 1rem;
      border-radius: .5rem;
      background: #166534;
      color: white;
      box-shadow: 0 3px 12px #0003;
    }
    .auth-notice.auth-error { background: #991b1b; }

    header {
      position: relative;
    }

    app-register {
      display: block;
      width: min(432px, calc(100vw - 32px));
      max-height: calc(100dvh - 100px);
      overflow-y: auto;
      border-radius: 18px;
      box-shadow: 0 20px 50px rgb(15 23 42 / 25%);
      animation: register-appear 180ms ease-out;
    }

    .account-link {
      border: 1px solid #fff;
    }

    .account-link:hover {
      border: 1px solid #60a5fa;
    }

    .account-link:focus-visible {
      outline: 2px solid #60a5fa;
      outline-offset: 3px;
    }

    @keyframes register-appear {
      from {
        opacity: 0;
        transform: translateY(-8px);
      }
      to {
        opacity: 1;
        transform: translateY(0);
      }
    }

    @media (prefers-reduced-motion: reduce) {
      app-register {
        animation: none;
      }
    }
  `,
})
export class HeaderComponent {
  readonly activeMenu = signal<string | null>(null);
  readonly showRegister = signal(false);

  readonly signedInEmail = inject(SessionState).email;

  private readonly http = inject(HttpClient);
  readonly signingOut = signal(false);
  readonly logoutFailed = signal(false);

  signOut(): void {
    if (this.signingOut()) return;
    this.signingOut.set(true);
    this.logoutFailed.set(false);
    this.http.post<void>('/api/auth/logout', {}).subscribe({
      next: () => {
        this.signingOut.set(false);
        this.signedInEmail.set('');
      },
      error: () => {
        this.signingOut.set(false);
        this.logoutFailed.set(true);
      },
    });
  }

  readonly notice = signal<{ success: boolean; message: string } | null>(null);
  private noticeTimer?: ReturnType<typeof setTimeout>;

  showNotice(notice: { success: boolean; message: string }): void {
    clearTimeout(this.noticeTimer);
    this.notice.set(notice);
    this.noticeTimer = setTimeout(() => this.notice.set(null), 6000);
  }

  constructor() {
    inject(DestroyRef).onDestroy(() => clearTimeout(this.noticeTimer));
    this.http.get<{ user: { email: string } | null }>('/api/auth/me')
      .pipe(takeUntilDestroyed())
      .subscribe({
        next: ({ user }) => this.signedInEmail.set(user?.email ?? ''),
        error: () => this.signedInEmail.set(''),
      });
  }

  onSignedIn(email: string): void {
    this.signedInEmail.set(email);
    this.showRegister.set(false);
  }

  toggleRegister(): void {

    this.showRegister.update(isOpen => !isOpen);
    this.closeMenu();
  }

  toggleMenu(menu: string, event: Event): void {
    event.stopPropagation();
    this.activeMenu.update(activeMenu => (activeMenu === menu ? null : menu));
  }

  closeMenuOnFocusOut(event: FocusEvent): void {
    const dropdown = event.currentTarget as HTMLElement;
    if (!dropdown.contains(event.relatedTarget as Node | null)) {
      this.closeMenu();
    }
  }

  closeMenu(event?: Event): void {
    if (event) {
      const target = event.target as HTMLElement;
      target.closest('.dropdown')?.querySelector('button')?.focus();
    }
    this.activeMenu.set(null);
  }
}
