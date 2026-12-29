import {
  ChangeDetectorRef,
  Component,
  DestroyRef,
  Input,
  ViewChild,
  computed,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import {
  NavigationCancel,
  NavigationEnd,
  NavigationError,
  NavigationStart,
  Router,
} from '@angular/router';
import {
  EMPTY,
  Subject,
  catchError,
  defer,
  finalize,
  switchMap,
  take,
  tap,
} from 'rxjs';
import { TrailerMovieService } from '../../services/trailermovie.service';
import { TrailerDialogComponent } from './trailer-dialog.component';
import {
  createTrailerMediaIdentity,
  TrailerMediaIdentity,
  trailerMediaIdentityKey,
} from './trailer-media-identity';
import { selectEnglishTrailer } from './trailer-selection';

type TrailerState = 'idle' | 'loading' | 'open' | 'unavailable' | 'error';
interface TrailerRequest {
  identity: TrailerMediaIdentity;
  generation: number;
  title: string;
  origin: HTMLElement;
}

@Component({
  selector: 'app-details-trailer',
  imports: [TrailerDialogComponent],
  template: `
    <button
      #trailerButton
      type="button"
      aria-haspopup="dialog"
      [disabled]="!currentIdentity() || navigating()"
      [attr.aria-disabled]="
        state() === 'loading' || state() === 'open' ? true : null
      "
      (click)="play(trailerButton)">
      Play trailer
    </button>
    <div
      class="trailer-status"
      role="status"
      aria-live="polite"
      aria-atomic="true">
      @if (state() === 'loading') {
        <div class="loader" aria-hidden="true"></div>
        <span>Loading trailer...</span>
      }
      @if (message()) {
        <p>{{ message() }}</p>
      }
    </div>
    @if (state() === 'error') {
      <button type="button" (click)="play(trailerButton)">Retry</button>
    }
    <app-trailer-dialog (closed)="onDialogClosed()" />
  `,
  styles: `
    :host {
      display: block;
    }
    button {
      padding: 0.5rem 0.75rem;
      border: 1px solid currentColor;
      border-radius: 0.375rem;
    }
    button:focus-visible {
      outline: 2px solid currentColor;
      outline-offset: 3px;
    }
    button:disabled,
    button[aria-disabled='true'] {
      opacity: 0.65;
    }
    .trailer-status {
      display: flex;
      align-items: center;
      gap: 0.75rem;
    }
    .trailer-status:not(:empty) {
      margin-block: 0.75rem;
    }
    .loader {
      width: 2.5rem;
      flex-shrink: 0;
    }
    p {
      margin: 0;
    }
  `,
})
export class DetailsTrailerComponent {
  @ViewChild(TrailerDialogComponent, { static: true })
  private dialog?: TrailerDialogComponent;
  @Input() title = 'Untitled';
  @Input() set identity(value: TrailerMediaIdentity | null) {
    const identity = createTrailerMediaIdentity(value?.mediaType, value?.id);
    const current = this.currentIdentity();
    if (
      (identity ? trailerMediaIdentityKey(identity) : null) ===
      (current ? trailerMediaIdentityKey(current) : null)
    )
      return;
    this.invalidate();
    this.currentIdentity.set(identity);
  }

  readonly currentIdentity = signal<TrailerMediaIdentity | null>(null);
  readonly state = signal<TrailerState>('idle');
  readonly navigating = signal(false);
  readonly message = computed(() =>
    this.state() === 'unavailable' || this.state() === 'error'
      ? "No trailer is available at the moment, but we're working on making it available soon."
      : ''
  );
  private readonly service = inject(TrailerMovieService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly changeDetectorRef = inject(ChangeDetectorRef);
  private readonly router = inject(Router, { optional: true });
  private readonly requests = new Subject<TrailerRequest | null>();
  private generation = 0;
  private destroyed = false;

  constructor() {
    this.requests
      .pipe(
        switchMap(request =>
          request
            ? defer(() =>
                this.service.getTrailersForMedia(request.identity)
              ).pipe(
                take(1),
                tap(response => {
                  if (!this.isCurrent(request)) return;
                  const video = selectEnglishTrailer(response.results);
                  if (!video) {
                    this.state.set('unavailable');
                    return;
                  }
                  this.state.set('open');
                  // Remove the loading UI before the shared dialog enters the top layer.
                  this.changeDetectorRef.detectChanges();
                  const opened = this.dialog?.open(
                    video.key.trim(),
                    `Trailer for ${request.title}`,
                    request.origin
                  );
                  if (!opened && this.isCurrent(request))
                    this.state.set('error');
                }),
                catchError(() => {
                  if (this.isCurrent(request)) this.state.set('error');
                  return EMPTY;
                }),
                finalize(() => {
                  if (this.isCurrent(request) && this.state() === 'loading')
                    this.state.set('unavailable');
                })
              )
            : EMPTY
        ),
        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe();

    this.destroyRef.onDestroy(() => {
      this.destroyed = true;
      // The shared dialog owns its own destruction and scroll cleanup.
      this.invalidate(false);
    });
    this.router?.events
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(event => {
        if (event instanceof NavigationStart) {
          this.navigating.set(true);
          this.invalidate();
        } else if (
          event instanceof NavigationEnd ||
          event instanceof NavigationCancel ||
          event instanceof NavigationError
        ) {
          this.navigating.set(false);
        }
      });
  }

  play(origin: HTMLElement): void {
    const identity = this.currentIdentity();
    if (
      !identity ||
      this.destroyed ||
      this.navigating() ||
      this.state() === 'loading' ||
      this.state() === 'open'
    )
      return;
    const generation = ++this.generation;
    this.state.set('loading');
    this.requests.next({ identity, generation, title: this.title, origin });
  }

  onDialogClosed(): void {
    if (this.state() === 'open') this.state.set('idle');
  }

  private isCurrent(request: TrailerRequest): boolean {
    const identity = this.currentIdentity();
    return (
      !this.destroyed &&
      !this.navigating() &&
      request.generation === this.generation &&
      identity !== null &&
      trailerMediaIdentityKey(identity) ===
        trailerMediaIdentityKey(request.identity)
    );
  }

  private invalidate(closeDialog = true): void {
    ++this.generation;
    this.requests.next(null);
    this.state.set('idle');
    if (closeDialog) this.dialog?.close(false);
  }
}
