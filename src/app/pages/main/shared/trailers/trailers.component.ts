import {
  Component,
  computed,
  DestroyRef,
  ElementRef,
  inject,
  OnInit,
  signal,
  ViewChild,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { catchError, EMPTY, map, Subject, switchMap } from 'rxjs';
import { TrendingService } from '../../../../services/trending.service';
import { trigger, style, transition, animate } from '@angular/animations';
import { Movie } from '../../../../interfaces/interface';
import { TrailerMovieService } from '../../../../services/trailermovie.service';
import { TrailerDialogComponent } from '../../../../features/trailers/trailer-dialog.component';
import { selectTrailer } from '../../../../features/trailers/trailer-selection';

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

@Component({
  selector: 'app-trailers',
  imports: [CommonModule, TrailerDialogComponent],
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
        <app-trailer-dialog (closed)="onTrailerClosed()" />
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
  @ViewChild(TrailerDialogComponent, { static: true })
  private trailerDialog?: TrailerDialogComponent;
  @ViewChild('categoryButtons', { static: true })
  private categoryButtons?: ElementRef<HTMLElement>;

  private readonly destroyRef = inject(DestroyRef);
  private readonly categoryRequests = new Subject<TrailerCategory>();
  private readonly trailerRequests = new Subject<TrailerRequest | null>();
  private readonly trailerApiUrls: Record<TrailerMediaType, string> = {
    movie: '/api/tmdb/movie/',
    tv: '/api/tmdb/tv/',
  };
  apiUrlEnd = '/videos?language=en-US';
  newData = signal<TrailerItem[]>([]);
  readonly trailerMessage = signal('');
  startUrl = 'https://image.tmdb.org/t/p/w1280/';
  private readonly region = 'PL';
  private readonly categories: Record<TrailerCategory, TrailerCategoryConfig> =
    {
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
    this.destroyRef.onDestroy(() => this.onTrailerClosed());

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
          this.trailerMessage.set(
            `No trailer is available for ${request.title}.`
          );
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
    this.trailerMessage.set('');
    const opened = this.trailerDialog?.open(
      videoId,
      `Trailer for ${request.title}`,
      request.origin,
      () =>
        this.categoryButtons?.nativeElement.querySelector<HTMLButtonElement>(
          'button[aria-pressed="true"]'
        ) ?? null
    );
    if (!opened) {
      this.trailerMessage.set(
        `Could not open the trailer for ${request.title}. Please try again.`
      );
    }
  }

  closeModal(): void {
    this.dismissModal(true);
  }

  onTrailerClosed(): void {
    this.trailerRequests.next(null);
    this.trailerMessage.set('');
  }

  private dismissModal(returnFocus: boolean): void {
    this.onTrailerClosed();
    this.trailerDialog?.close(returnFocus);
  }
}
