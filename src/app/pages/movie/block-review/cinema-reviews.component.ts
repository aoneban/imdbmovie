import { ReviewEmojiPickerComponent } from './review-emoji-picker.component';
import { toObservable, takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { SessionState } from '../../../features/auth/session-state';
import { AsyncPipe, DatePipe } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, DestroyRef, computed, effect, inject, signal } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { combineLatest, Subject, catchError, distinctUntilChanged, map, of, startWith, switchMap } from 'rxjs';

interface CinemaReview {
  id: number;
  author: string;
  isOwn: number;
  rating: number | null;
  body: string;
  createdAt: number;
}

interface ReviewPage {
  reviews: CinemaReview[];
  page: number;
  pages: number;
  hasOwnReview: boolean;
}

@Component({
  selector: 'app-cinema-reviews',
  imports: [AsyncPipe, DatePipe, ReviewEmojiPickerComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="max-w-screen-xl mx-auto px-4 sm:px-6 lg:px-8" aria-labelledby="cinema-reviews-title">
      <h3 id="cinema-reviews-title" class="text-2xl font-semibold text-gray-900 mt-6">
        AllScreen Cinema user reviews
      </h3>
      @if (email()) {
        <fieldset class="mt-4" [disabled]="savingScore()">
          <legend>Your rating</legend>
          @for (star of stars; track star) {
            <button type="button" class="text-2xl text-amber-700"
              [attr.aria-label]="star + ' out of 10'" [attr.aria-pressed]="star === score()"
              (click)="rate(star)">{{ star <= score() ? '&#9733;' : '&#9734;' }}</button>
          }
          @if (score()) {
            <button type="button" class="ml-3 py-1 cursor-pointer duration-200 underline underline-offset-4 text-blue-400 font-bold hover:text-blue-500 disabled:opacity-50" (click)="rate(null)">Remove rating</button>
          }
        </fieldset>

      }
      @if (message()) { <p role="status">{{ message() }}</p> }
      @if (reviews$ | async; as state) {
        @if (state === 'loading') {
          <p role="status">Loading reviews…</p>
        } @else if (state === 'error') {
          <p role="status">Could not load reviews.</p>
        } @else {
          @if (email() && !state.hasOwnReview) {
            <form class="my-4 grid gap-2" (submit)="$event.preventDefault(); publish()">
              <label for="cinema-review">Your review</label>
              <textarea maxlength="5000" id="cinema-review" class="rounded border p-2 focus:outline-none focus:border-blue-500" rows="4" #editor
                [value]="draft()" (input)="draft.set(editor.value)" [readOnly]="pending()" required></textarea>
                <app-review-emoji-picker [editor]="editor" [disabled]="pending()" />
                <small>Up to 5,000 characters.</small>
              <button type="submit" class="justify-self-start rounded bg-blue-900 min-w-[150px] px-6 py-2 text-white disabled:opacity-50"
                [disabled]="pending() || !draft().trim()">Post review</button>
            </form>
          }
          @for (review of state.reviews; track review.id) {
            <article class="my-3 rounded-xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
              <strong>{{ review.author }}</strong>
              @if (review.rating) { <span class="ml-2" [attr.aria-label]="'Rating: ' + review.rating + ' out of 10'">&#9733; {{ review.rating }}/10</span> }
              <span class="ml-2 text-sm text-gray-600">{{ review.createdAt * 1000 | date:'dd.MM.yyyy' }}</span>
              @if (email() && review.isOwn && editing() === review.id) {
                <textarea maxlength="5000" #edit aria-label="Edit your review" class="block w-full rounded border p-2 focus:outline-none focus:border-blue-500"
                  [value]="review.body" [readOnly]="pending()"></textarea>
                <app-review-emoji-picker [editor]="edit" [disabled]="pending()" />
                <small>Up to 5,000 characters.</small>
                <button type="button" [disabled]="pending()" (click)="change(review.id, edit.value)">Save changes</button>
                <button type="button" [disabled]="pending()" (click)="editing.set(null)">Cancel</button>
              } @else {
                <p class="mt-2 whitespace-pre-wrap break-words">{{ review.body }}</p>
                @if (email() && review.isOwn) {
                  <div class="mt-2 flex justify-start gap-5">
                    <button type="button" class="py-1 cursor-pointer duration-200 underline underline-offset-4 text-blue-400 font-bold hover:text-blue-500 disabled:opacity-50" [disabled]="pending()" (click)="editing.set(review.id)">Edit</button>
                    <button type="button" class="py-1 cursor-pointer duration-200 underline underline-offset-4 text-blue-400 font-bold hover:text-blue-500 disabled:opacity-50" [disabled]="pending()" (click)="change(review.id)">Delete</button>
                  </div>
                }
              }
            </article>
          } @empty {
            <p>No reviews for this {{ titleLabel() }} yet.</p>
          }
          @if (state.pages > 1) {
            <nav aria-label="Review pages" class="my-4 flex items-center gap-4">
              <button type="button" class="underline disabled:opacity-50" [disabled]="state.page === 1" (click)="pageChanges.next(state.page - 1)">Previous</button>
              <span>Page {{ state.page }} of {{ state.pages }}</span>
              <button type="button" class="underline disabled:opacity-50" [disabled]="state.page === state.pages" (click)="pageChanges.next(state.page + 1)">Next</button>
            </nav>
          }
        }
      }
    </section>
  `,
})
export class CinemaReviewsComponent {
  private readonly http = inject(HttpClient);
  private readonly route = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);
  private readonly refresh = new Subject<void>();
  private readonly mediaTargets = this.route.url.pipe(
    map(segments => {
      const type = segments[0]?.path;
      const id = segments[1]?.path;
      if ((type !== 'movie' && type !== 'tv') || !id || !/^[1-9]\d*$/.test(id)) return null;
      return '/api/' + (type === 'movie' ? 'movies' : 'tv') + '/' + encodeURIComponent(id);
    }),
    distinctUntilChanged()
  );
  private readonly mediaTarget = toSignal(this.mediaTargets, { initialValue: null });
  readonly titleLabel = computed(() => this.mediaTarget()?.startsWith('/api/tv/') ? 'series' : 'movie');
  private contextVersion = 0;

  private isCurrent(target: string, author: string, version: number): boolean {
    return target === this.mediaTarget() && author === this.email() && version === this.contextVersion;
  }
  readonly email = inject(SessionState).email;
  readonly draft = signal('');
  readonly pending = signal(false);
  readonly message = signal('');

  constructor() {
    effect(onCleanup => {
      const target = this.mediaTarget();
      const email = this.email();
      const version = ++this.contextVersion;
      this.score.set(0);
      this.savingScore.set(false);
      this.pending.set(false);
      this.editing.set(null);
      this.draft.set('');
      this.message.set('');
      if (target && email) {
        this.savingScore.set(true);
        const load = this.http.get<{ score: number | null }>(target + '/rating').subscribe({
          next: result => {
            if (!this.isCurrent(target, email, version)) return;
            this.score.set(result.score ?? 0);
            this.savingScore.set(false);
          },
          error: () => {
            if (!this.isCurrent(target, email, version)) return;
            this.savingScore.set(false);
            this.message.set('Could not load your rating.');
          },
        });
        onCleanup(() => load.unsubscribe());
      }
    });
  }

  readonly pageChanges = new Subject<number>();
  readonly reviews$ = combineLatest([this.mediaTargets, toObservable(this.email)]).pipe(
    switchMap(([target]) => target ? combineLatest([
      this.pageChanges.pipe(startWith(1)),
      this.refresh.pipe(startWith(undefined)),
    ]).pipe(
      switchMap(([page]) => this.http.get<ReviewPage>(target + '/reviews', {
        params: { page },
      }).pipe(
        startWith('loading' as const),
        catchError(() => of('error' as const)),
      )),
    ) : of('loading' as const)),
  );

  readonly editing = signal<number | null>(null);

  change(reviewId: number, text?: string): void {
    const target = this.mediaTarget();
    const author = this.email();
    const version = this.contextVersion;
    if (this.pending() || !author || !target) return;
    if (text !== undefined && !text.trim()) {
      this.message.set('Enter your review.');
      return;
    }
    if (text === undefined && !window.confirm('Delete your review?')) return;
    const url = target + '/reviews/' + reviewId;
    const request = text === undefined ? this.http.delete(url) : this.http.patch(url, { body: text.trim() });
    this.pending.set(true);
    this.message.set('');
    request.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        if (!this.isCurrent(target, author, version)) return;
        this.pending.set(false);
        this.editing.set(null);
        this.refresh.next();
      },
      error: error => {
        if (!this.isCurrent(target, author, version)) return;
        this.pending.set(false);
        this.message.set(error.status === 429 ? error.error.message : 'Could not change your review. Please try again.');
      },
    });
  }

  readonly stars = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
  readonly score = signal(0);
  readonly savingScore = signal(false);

  rate(score: number | null): void {
    const target = this.mediaTarget();
    const email = this.email();
    const version = this.contextVersion;
    if (!email || !target || this.savingScore()) return;
    this.savingScore.set(true);
    const url = target + '/rating';
    const request = score === null ? this.http.delete<{ score: number | null }>(url) : this.http.put<{ score: number | null }>(url, { score });
    request
      .pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: result => {
          if (!this.isCurrent(target, email, version)) return;
          this.score.set(result.score ?? 0);
          this.savingScore.set(false);
          this.message.set(score === null ? 'Rating removed.' : 'Rating saved.');
          this.refresh.next();
        },
        error: error => {
          if (!this.isCurrent(target, email, version)) return;
          this.savingScore.set(false);
          this.message.set(error.status === 429 ? error.error.message : 'Could not save your rating. Please try again.');
        },
      });
  }

  publish(): void {
    const target = this.mediaTarget();
    const author = this.email();
    const version = this.contextVersion;
    const body = this.draft().trim();
    if (!target || !author || !body || this.pending()) return;

    this.pending.set(true);
    this.message.set('');
    this.http.post(target + '/reviews', { body })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          if (!this.isCurrent(target, author, version)) return;
          this.pending.set(false);
          this.pageChanges.next(1);
          if (author === this.email()) {
            this.draft.set('');
            this.message.set('Review posted.');
          }
        },
        error: error => {
          if (!this.isCurrent(target, author, version)) return;
          this.pending.set(false);
          if (error.status === 401) {
            this.email.set('');
          } else if (error.status === 409) {
            this.message.set('You already reviewed this ' + this.titleLabel() + '.');
            this.refresh.next();
          } else {
            this.message.set(error.status === 429 ? 'You can post one review per minute.' : 'Could not post your review. Please try again.');
          }
        },
      });
  }
}