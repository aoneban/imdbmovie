import {
  Component,
  ChangeDetectorRef,
  computed,
  DestroyRef,
  ElementRef,
  inject,
  OnInit,
  signal,
  ViewChild,
} from '@angular/core';
import { CommonModule, DOCUMENT } from '@angular/common';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { catchError, EMPTY, map, Subject, switchMap } from 'rxjs';
import { TrendingService } from '../../../../services/trending.service';
import { trigger, style, transition, animate } from '@angular/animations';
import { Movie, VideoResult } from '../../../../interfaces/interface';
import { TrailerMovieService } from '../../../../services/trailermovie.service';
import { YouTubePlayerModule } from '@angular/youtube-player';

type TrailerCategory = 'today' | 'this-week' | 'on-tv' | 'in-theatres';
type TrailerMediaType = 'movie' | 'tv';
type TrailerItem = Omit<Movie, 'media_type'> & { media_type: TrailerMediaType };

interface TrailerCategoryConfig {
  apiUrl: string;
  mediaType: TrailerMediaType;
}

interface TrailerRequest {
  movie: TrailerItem;
  title: string;
  origin: HTMLElement | null;
}

function isTrailerMediaType(mediaType: unknown): mediaType is TrailerMediaType {
  return mediaType === 'movie' || mediaType === 'tv';
}

function selectTrailer(videos: VideoResult[]): VideoResult | undefined {
  const youtubeVideos = videos.filter(
    video =>
      video.site === 'YouTube' &&
      typeof video.key === 'string' &&
      video.key.trim().length > 0
  );
  return (
    youtubeVideos.find(
      video => video.type === 'Trailer' && video.official === true
    ) ??
    youtubeVideos.find(video => video.type === 'Trailer') ??
    youtubeVideos.find(video => video.type === 'Teaser')
  );
}

@Component({
  selector: 'app-trailers',
  imports: [CommonModule, YouTubePlayerModule],
  template: `
    <section
      [style.background-image]="
        imgUrl() ? 'url(' + startUrl + imgUrl() + ')' : null
      "
      class="background-trailers">
      <div class="trailers">
        <h3 class="trending">Latest Trailers</h3>
        <div
          #categoryButtons
          class="switch-trailers"
          role="group"
          aria-label="Trailer categories"
          [attr.data-active-tab]="activeButton">
          <button
            type="button"
            (click)="switchTo('today')"
            [attr.aria-pressed]="activeButton === 'today'"
            [class.active]="activeButton === 'today'">
            Popular
          </button>
          <button
            type="button"
            (click)="switchTo('this-week')"
            [attr.aria-pressed]="activeButton === 'this-week'"
            [class.active]="activeButton === 'this-week'">
            Streaming
          </button>
          <button
            type="button"
            (click)="switchTo('on-tv')"
            [attr.aria-pressed]="activeButton === 'on-tv'"
            [class.active]="activeButton === 'on-tv'">
            On TV
          </button>
          <button
            type="button"
            (click)="switchTo('in-theatres')"
            [attr.aria-pressed]="activeButton === 'in-theatres'"
            [class.active]="activeButton === 'in-theatres'">
            In Theatres
          </button>
        </div>
      </div>
      <section class="movies__trailers">
        <div class="movies__trailers-cart">
          <div
            class="movies__trailers-block"
            [@listAnimation]="newData().length">
            <div
              class="movies__wrapper-cart"
              *ngFor="let movie of newData()"
              [@fadeAnimation]>
              <button
                #trailerButton
                type="button"
                class="img-wrapper"
                aria-haspopup="dialog"
                [attr.aria-label]="'Play trailer for ' + getMovieTitle(movie)"
                (click)="onImageClick(movie, trailerButton)">
                <span class="play-triangle" aria-hidden="true"></span>
                <img
                  class="image"
                  [src]="startUrl + movie.backdrop_path"
                  alt="" />
              </button>
              <p class="trailer-title">
                {{ getMovieTitle(movie) }}
              </p>
            </div>
          </div>
        </div>
        <p class="trailer-message" role="status" aria-atomic="true">
          {{ trailerMessage() }}
        </p>
        <dialog
          #trailerDialog
          class="modal-overlay"
          [attr.aria-label]="dialogLabel()"
          (click)="$event.target === $event.currentTarget && closeModal()"
          (cancel)="$event.preventDefault(); closeModal()"
          (close)="onDialogClosed()">
          <div class="modal-content" (click)="$event.stopPropagation()">
            <button
              #trailerCloseButton
              type="button"
              class="trailer-modal-close"
              aria-label="Close trailer"
              autofocus
              (click)="closeModal()">
              &times;
            </button>
            <youtube-player
              *ngIf="selectedVideoId"
              [videoId]="selectedVideoId"></youtube-player>
          </div>
        </dialog>
      </section>
    </section>
  `,
  animations: [
    trigger('fadeAnimation', [
      transition(':enter', [
        style({ opacity: 0 }),
        animate('1000ms', style({ opacity: 1 })),
      ]),
      transition(':leave', [animate('300ms', style({ opacity: 0 }))]),
    ]),
    trigger('listAnimation', [
      transition(':enter', [
        style({ opacity: 0 }),
        animate('1000ms', style({ opacity: 1 })),
      ]),
      transition(':leave', [animate('300ms', style({ opacity: 0 }))]),
    ]),
  ],
})
export class TrailersComponent implements OnInit {
  @ViewChild('trailerDialog', { static: true })
  private trailerDialog?: ElementRef<HTMLDialogElement>;
  @ViewChild('trailerCloseButton', { static: true })
  private trailerCloseButton?: ElementRef<HTMLButtonElement>;
  @ViewChild('categoryButtons', { static: true })
  private categoryButtons?: ElementRef<HTMLElement>;

  private readonly document = inject(DOCUMENT);
  private readonly changeDetectorRef = inject(ChangeDetectorRef);
  private readonly destroyRef = inject(DestroyRef);
  private restoreScroll: (() => void) | null = null;
  private modalOrigin: HTMLElement | null = null;
  private readonly categoryRequests = new Subject<TrailerCategory>();
  private readonly trailerRequests = new Subject<TrailerRequest | null>();
  private readonly trailerApiUrls: Record<TrailerMediaType, string> = {
    movie: '/api/tmdb/movie/',
    tv: '/api/tmdb/tv/',
  };
  apiUrlEnd = '/videos?language=en-US';
  newData = signal<TrailerItem[]>([]);
  readonly trailerMessage = signal('');
  readonly dialogLabel = signal('Trailer player');
  selectedVideoId: string | null = null;
  startUrl = 'https://image.tmdb.org/t/p/w1280/';
  private readonly region = 'PL';
  private readonly categories: Record<TrailerCategory, TrailerCategoryConfig> = {
    today: {
      apiUrl: '/api/tmdb/movie/popular?language=en-US',
      mediaType: 'movie',
    },
    'this-week': {
      apiUrl:
        `/api/tmdb/discover/movie?language=en-US&watch_region=${this.region}` +
        '&with_watch_monetization_types=flatrate&sort_by=popularity.desc',
      mediaType: 'movie',
    },
    'on-tv': {
      apiUrl: '/api/tmdb/tv/on_the_air?language=en-US',
      mediaType: 'tv',
    },
    'in-theatres': {
      apiUrl: `/api/tmdb/movie/now_playing?language=en-US&region=${this.region}`,
      mediaType: 'movie',
    },
  };
  activeButton: TrailerCategory = 'today';

  constructor(
    private trendingService: TrendingService,
    private trailerMovie: TrailerMovieService
  ) {
    this.destroyRef.onDestroy(() => this.dismissModal(false));

    this.categoryRequests
      .pipe(
        switchMap(category => {
          const { apiUrl, mediaType } = this.categories[category];
          return this.trendingService.getTrendingDataMovies(apiUrl).pipe(
            map(data =>
              data.results.flatMap<TrailerItem>(movie => {
                const itemMediaType =
                  movie.media_type === undefined ? mediaType : movie.media_type;
                if (!isTrailerMediaType(itemMediaType)) return [];
                return [{ ...movie, media_type: itemMediaType }];
              })
            ),
            catchError(error => {
              console.error('Error fetching data: ', error);
              return EMPTY;
            })
          );
        }),
        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe(data => this.newData.set(data));

    this.trailerRequests
      .pipe(
        switchMap(request => {
          if (!request) return EMPTY;
          const { movie, title } = request;
          const apiUrl = this.trailerApiUrls[movie.media_type];
          return this.trailerMovie
            .getTrailersVideo(apiUrl, this.apiUrlEnd, movie.id)
            .pipe(
              map(data => ({ request, video: selectTrailer(data.results) })),
              catchError(error => {
                console.error(error);
                this.trailerMessage.set(
                  `Could not load the trailer for ${title}. Please try again.`
                );
                return EMPTY;
              })
            );
        }),
        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe(({ request, video }) => {
        if (!video) {
          this.trailerMessage.set(`No trailer is available for ${request.title}.`);
          return;
        }
        this.openModal(video.key.trim(), request);
      });
  }

  imgUrl = computed(() => this.newData()[0]?.backdrop_path ?? '');

  ngOnInit(): void {
    this.fetchData(this.activeButton);
  }
  switchTo(button: TrailerCategory): void {
    this.activeButton = button;
    this.fetchData(button);
  }

  fetchData(category: TrailerCategory): void {
    this.dismissModal(false);
    this.categoryRequests.next(category);
  }
  getMovieTitle(movie: Movie): string {
    return movie.title || movie.name || 'Untitled';
  }

  onImageClick(movie: TrailerItem, origin: HTMLElement | null = null): void {
    if (!isTrailerMediaType(movie.media_type)) return;
    this.dismissModal(false);
    const title = this.getMovieTitle(movie);
    this.trailerMessage.set(`Loading trailer for ${title}...`);
    this.trailerRequests.next({ movie, title, origin });
  }

  private openModal(videoId: string, request: TrailerRequest): void {
    const dialog = this.trailerDialog?.nativeElement;
    if (!dialog) return;
    this.trailerMessage.set('');
    this.dialogLabel.set(`Trailer for ${request.title}`);
    this.selectedVideoId = videoId;
    this.modalOrigin = request.origin;
    try {
      this.changeDetectorRef.detectChanges();
      if (!dialog.open) dialog.showModal();
    } catch (error) {
      console.error('Error opening trailer:', error);
      this.dismissModal(false);
      this.trailerMessage.set(
        `Could not open the trailer for ${request.title}. Please try again.`
      );
      return;
    }
    this.stopScrolling();
    this.trailerCloseButton?.nativeElement.focus({ preventScroll: true });
  }

  stopScrolling(): void {
    if (this.restoreScroll) return;
    const style = this.document.body.style;
    const previousOverflow = ['overflow-x', 'overflow-y'].map(property => ({
      property,
      value: style.getPropertyValue(property),
      priority: style.getPropertyPriority(property),
    }));
    this.restoreScroll = () => {
      for (const { property, value, priority } of previousOverflow) {
        if (value) style.setProperty(property, value, priority);
        else style.removeProperty(property);
      }
    };
    style.setProperty('overflow', 'hidden', 'important');
  }

  closeModal(): void {
    this.dismissModal(true);
  }

  onDialogClosed(): void {
    if (!this.trailerDialog?.nativeElement.open && this.selectedVideoId !== null) {
      this.closeModal();
    }
  }

  private dismissModal(returnFocus: boolean): void {
    const dialog = this.trailerDialog?.nativeElement;
    const wasOpen = dialog?.open || this.selectedVideoId !== null;
    const origin = this.modalOrigin;
    this.modalOrigin = null;
    this.trailerRequests.next(null);
    this.trailerMessage.set('');
    this.dialogLabel.set('Trailer player');
    this.selectedVideoId = null;
    if (dialog?.open) dialog.close();
    const restoreScroll = this.restoreScroll;
    this.restoreScroll = null;
    restoreScroll?.();
    if (returnFocus && wasOpen) {
      if (origin?.isConnected) {
        origin.focus({ preventScroll: true });
        if (this.document.activeElement === origin) return;
      }
      this.categoryButtons?.nativeElement
        .querySelector<HTMLButtonElement>('button[aria-pressed="true"]')
        ?.focus({ preventScroll: true });
    }
  }
}
