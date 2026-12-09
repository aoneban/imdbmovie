import { Component, ChangeDetectionStrategy, signal } from '@angular/core';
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
          <button
            type="button"
            (click)="toggleRegister()"
            [attr.aria-expanded]="showRegister()"
            aria-controls="register-panel"
            class="account-link border-2 border-white rounded-md hover:border-blue-400 hover:bg-white/10 hover:text-blue-300">
            Sign In
          </button>
          @if (showRegister()) {
            <app-register id="register-panel" />
          }
        </nav>
      </div>
    </header>
  `,
  styles: `
    header {
      position: relative;
    }

    app-register {
      position: absolute;
      top: 100%;
      right: 0;
      z-index: 20;
      width: min(432px, calc(100vw - 32px));
      max-height: calc(100dvh - 100px);
      overflow-y: auto;
      border-radius: 18px;
      box-shadow: 0 20px 50px rgb(15 23 42 / 25%);
      animation: register-appear 180ms ease-out;
    }

    .account-link:focus-visible {
      outline: 2px solid #60a5fa;
      outline-offset: 3px;
    }

    @keyframes register-appear {
      from { opacity: 0; transform: translateY(-8px); }
      to { opacity: 1; transform: translateY(0); }
    }

    @media (prefers-reduced-motion: reduce) {
      app-register { animation: none; }
    }
  `,
})
export class HeaderComponent {
  readonly activeMenu = signal<string | null>(null);
  readonly showRegister = signal(false);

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
