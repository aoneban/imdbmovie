import assert from 'node:assert/strict';
import { test } from 'node:test';
import { mkdir, mkdtemp, rm } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { build } from 'esbuild';
import 'zone.js/node';
import '@angular/compiler';
import { ChangeDetectorRef, effect } from '@angular/core';
import { TestBed, TestComponentRenderer } from '@angular/core/testing';
import {
  BrowserDynamicTestingModule,
  platformBrowserDynamicTesting,
} from '@angular/platform-browser-dynamic/testing';
import { DOCUMENT } from '@angular/common';
import { HttpClient, provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ActivatedRoute, NavigationCancel, NavigationEnd, NavigationStart, Router, convertToParamMap } from '@angular/router';
import { BehaviorSubject, Observable, Subject, of, throwError } from 'rxjs';

await mkdir(resolve('.angular'), { recursive: true });
const folder = await mkdtemp(resolve('.angular/url-loading-'));
try {
  const outfile = resolve(folder, 'components.mjs');
  await build({
    stdin: {
      contents: [
        "export { MovieComponent } from './src/app/pages/movie/movie.component';",
        "export { AllActorsComponent } from './src/app/pages/all-actors/all-actors.component';",
        "export { AllReviewsComponent } from './src/app/pages/movie/block-review/review/all-reviews/all-reviews.component';",
        "export { SingleReviewComponent } from './src/app/pages/movie/block-review/review/single-review/single-review.component';",
        "export { MovieService } from './src/app/services/movie.service';",
        "export { TrailerMovieService } from './src/app/services/trailermovie.service';",
        "export { MovieStoreService } from './src/app/services/movie-store.service';",
        "export { MediaTypeService } from './src/app/services/media-type.service';",
        "export { PopularPersonsComponent } from './src/app/pages/main/shared/popularpersons/popularpersons.component';",
        "export { PagePersonsComponent } from './src/app/pages/page-persons/page-persons.component';",
        "export { PopPersonService } from './src/app/services/popperson.service';",
        "export { DetailsTrailerComponent } from './src/app/features/trailers/details-trailer.component';",
        "export { TrailerDialogComponent } from './src/app/features/trailers/trailer-dialog.component';",
        "export { selectTrailer, selectEnglishTrailer } from './src/app/features/trailers/trailer-selection';",
        "export { TrailersComponent } from './src/app/pages/main/shared/trailers/trailers.component';",
        "export { CinemaReviewsComponent } from './src/app/pages/movie/block-review/cinema-reviews.component';",
        "export { SessionState } from './src/app/features/auth/session-state';",
      ].join('\n'),
      resolveDir: process.cwd(),
      loader: 'ts',
    },
    bundle: true,
    platform: 'node',
    format: 'esm',
    packages: 'external',
    outfile,
    tsconfig: 'tsconfig.json',
  });
  const app = await import(pathToFileURL(outfile).href);
  TestBed.initTestEnvironment(
    BrowserDynamicTestingModule,
    platformBrowserDynamicTesting()
  );

  for (const type of ['movie', 'tv']) {
    for (const name of [
      'MovieComponent',
      'AllActorsComponent',
      'AllReviewsComponent',
      'SingleReviewComponent',
    ]) {
      await test(type + ' direct visit: ' + name, () => {
        TestBed.resetTestingModule();
        const params = new BehaviorSubject(
          convertToParamMap({ id: '42', movieId: '42', reviewId: 'review' })
        );
        const query = new BehaviorSubject(
          convertToParamMap(type === 'tv' ? { type } : {})
        );
        const route = {
          url: new BehaviorSubject([{ path: type }, { path: '42' }]),
          paramMap: params,
          queryParamMap: query,
          snapshot: {
            url: [
              {
                path:
                  name === 'MovieComponent'
                    ? type
                    : name === 'AllActorsComponent'
                      ? 'cast'
                      : name === 'AllReviewsComponent'
                        ? 'all-reviews'
                        : 'single-review',
              },
            ],
            queryParamMap: query.value,
            params: { movieId: '42', reviewId: 'review' },
          },
        };
        const calls = [];
        const service = {
          getDataMovie(api, suffix, id) {
            calls.push({ api, suffix, id });
            if (id === 500)
              return throwError(() => new Error('API unavailable'));
            return of({
              id,
              title: 'Loaded from URL',
              cast: [],
              crew: [],
              results: [],
            });
          },
          getDataImage() {
            return of({ backdrops: [] });
          },
        };
        TestBed.configureTestingModule({
          providers: [
            { provide: DOCUMENT, useValue: { body: {}, defaultView: null } },
            {
              provide: TestComponentRenderer,
              useValue: { removeAllRootElements() {} },
            },
            { provide: ActivatedRoute, useValue: route },
            { provide: app.MovieService, useValue: service },
          ],
        });
        // Deliberately leave the movie store empty and set the opposite media type.
        TestBed.inject(app.MediaTypeService).setMediaType(
          type === 'movie' ? 'tv' : 'movie'
        );
        let component;
        TestBed.runInInjectionContext(() => {
          if (name === 'MovieComponent') {
            component = new app.MovieComponent(
              service,
              TestBed.inject(app.MovieStoreService)
            );
          } else if (name === 'SingleReviewComponent') {
            component = new app.SingleReviewComponent(route, service);
            component.ngOnInit();
          } else {
            component = new app[name]();
          }
        });
        TestBed.flushEffects();
        assert.ok(calls.length > 0);
        assert.ok(
          calls.every(
            call => call.api.endsWith('/' + type + '/') && call.id === 42
          )
        );
        assert.equal(
          typeof component.movieData === 'function'
            ? component.movieData().id
            : component.movieData.id,
          42
        );
        if (name === 'AllActorsComponent' || name === 'AllReviewsComponent') {
          const originalError = console.error;
          try {
            console.error = () => {};
            params.next(convertToParamMap({ id: '500' }));
            assert.equal(component.movieData(), undefined);
          } finally {
            console.error = originalError;
          }
          params.next(convertToParamMap({ id: '99' }));
          assert.equal(component.movieData().id, 99);
        }
      });
    }
  }

  function createMovieDetails(t, mediaType = 'movie') {
    TestBed.resetTestingModule();
    const url = new BehaviorSubject([{ path: mediaType }, { path: '42' }]);
    const primaryRequests = [];
    const service = {
      getDataMovie(api, suffix, id) {
        if (suffix === '?language=en-US') {
          return new Observable(subscriber => {
            const request = {
              api, id, unsubscribed: false,
              respond: data => { subscriber.next(data); subscriber.complete(); },
              fail: error => subscriber.error(error),
            };
            primaryRequests.push(request);
            return () => { request.unsubscribed = true; };
          });
        }
        return of({ cast: [], crew: [], results: [] });
      },
      getDataImage() { return of({ backdrops: [] }); },
    };
    TestBed.configureTestingModule({ providers: [
      { provide: ActivatedRoute, useValue: { url } },
      { provide: DOCUMENT, useValue: { body: {}, defaultView: null } },
      { provide: TestComponentRenderer, useValue: { removeAllRootElements() {} } },
    ] });
    const store = TestBed.inject(app.MovieStoreService);
    const component = TestBed.runInInjectionContext(() => new app.MovieComponent(service, store));
    t.after(() => TestBed.resetTestingModule());
    return { component, store, primaryRequests, navigate(type, id) {
      url.next([{ path: type }, { path: String(id) }]);
    } };
  }

  for (const mediaType of ['movie', 'tv']) {
    await test('details gate ' + mediaType + ' control until matching primary data arrives', t => {
      const { component, primaryRequests } = createMovieDetails(t, mediaType);
      assert.deepEqual(component.mediaIdentity(), { mediaType, id: 42 });
      assert.equal(component.trailerIdentity(), null);
      assert.equal(primaryRequests.length, 1);
      assert.ok(primaryRequests[0].api.endsWith('/' + mediaType + '/'));
      primaryRequests[0].respond({ id: 42, title: 'Matching' });
      assert.deepEqual(component.trailerIdentity(), { mediaType, id: 42 });
    });
  }

  await test('primary details cancel stale IDs and equal-ID media changes before enabling trailers', t => {
    const { component, store, primaryRequests, navigate } = createMovieDetails(t);
    navigate('movie', 99);
    assert.equal(primaryRequests[0].unsubscribed, true);
    assert.equal(component.movieData(), undefined);
    primaryRequests[0].respond({ id: 42, title: 'Stale' });
    assert.equal(component.trailerIdentity(), null);
    primaryRequests[1].respond({ id: 99, title: 'Movie' });
    assert.deepEqual(component.trailerIdentity(), { mediaType: 'movie', id: 99 });
    navigate('tv', 99);
    assert.equal(component.movieData(), undefined);
    assert.equal(store.movieData(), undefined);
    assert.equal(component.trailerIdentity(), null);
    primaryRequests[2].respond({ id: 99, name: 'TV' });
    assert.deepEqual(component.trailerIdentity(), { mediaType: 'tv', id: 99 });
    assert.equal(store.movieData().name, 'TV');
  });

  await test('pending movie details cannot label a TV title with the same numeric ID', t => {
    const { component, primaryRequests, navigate } = createMovieDetails(t);
    navigate('tv', 42);
    assert.equal(primaryRequests[0].unsubscribed, true);
    primaryRequests[1].respond({ id: 42, name: 'TV' });
    primaryRequests[0].respond({ id: 42, title: 'Stale movie' });
    primaryRequests[0].fail(new Error('Stale error'));
    assert.equal(component.movieData().name, 'TV');
    assert.deepEqual(component.trailerIdentity(), { mediaType: 'tv', id: 42 });
  });

  await test('primary errors, mismatched data and invalid identities cannot enable trailers; next route recovers', t => {
    t.mock.method(console, 'error', () => {});
    const { component, primaryRequests, navigate } = createMovieDetails(t);
    primaryRequests[0].fail(new Error('Offline'));
    assert.equal(component.trailerIdentity(), null);
    navigate('tv', 99);
    primaryRequests[1].respond({ id: 42, title: 'Wrong ID' });
    assert.equal(component.movieData(), undefined);
    assert.equal(component.trailerIdentity(), null);
    navigate('tv', 'invalid');
    assert.equal(primaryRequests.length, 2);
    assert.equal(component.mediaIdentity(), null);
    navigate('tv', 100);
    primaryRequests[2].respond({ id: 100, name: 'Recovered' });
    assert.deepEqual(component.trailerIdentity(), { mediaType: 'tv', id: 100 });
    navigate('movie', 101);
    TestBed.resetTestingModule();
    assert.equal(primaryRequests[3].unsubscribed, true);
    primaryRequests[3].respond({ id: 101, title: 'Late' });
    assert.equal(component.movieData(), undefined);
  });

  function createPersonsComponent(name) {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [
        { provide: DOCUMENT, useValue: { body: {}, defaultView: null } },
        {
          provide: TestComponentRenderer,
          useValue: { removeAllRootElements() {} },
        },
      ],
    });
    const urls = [];
    const http = {
      get(url) {
        urls.push(url);
        const page = Number(new URL(url, 'http://localhost').searchParams.get('page'));
        return of({ page, results: [{ id: page }], total_pages: 20 });
      },
    };
    const service = new app.PopPersonService(http);
    const component = TestBed.runInInjectionContext(() => new app[name](service));
    TestBed.flushEffects();
    return { component, urls };
  }

  await test('homepage popular celebrities request page 1', () => {
    const { component, urls } = createPersonsComponent('PopularPersonsComponent');
    assert.deepEqual(urls, [
      '/api/tmdb/person/popular?language=en-US&page=1',
    ]);
    assert.deepEqual(component.newData(), [{ id: 1 }]);
  });

  await test('popular persons load more requests the next page', () => {
    const { component, urls } = createPersonsComponent('PagePersonsComponent');
    component.loadMore();
    assert.deepEqual(urls, [
      '/api/tmdb/person/popular?language=en-US&page=1',
      '/api/tmdb/person/popular?language=en-US&page=2',
    ]);
    assert.deepEqual(component.personData(), [{ id: 1 }, { id: 2 }]);
  });

  function createTrailerService(t) {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [
        { provide: DOCUMENT, useValue: { body: {}, defaultView: null } },
        {
          provide: TestComponentRenderer,
          useValue: { removeAllRootElements() {} },
        },
        provideHttpClient(),
        provideHttpClientTesting(),
      ],
    });
    const http = TestBed.inject(HttpTestingController);
    t.after(() => {
      try {
        http.verify();
      } finally {
        TestBed.resetTestingModule();
      }
    });
    return { service: new app.TrailerMovieService(TestBed.inject(HttpClient)), http };
  }

  for (const mediaType of ['movie', 'tv']) {
    await test(`${mediaType} trailer service requests English metadata once and preserves the response`, t => {
      const { service, http } = createTrailerService(t);
      const lookup = service.getTrailersForMedia({ mediaType, id: 42 });
      http.expectNone(() => true);
      const received = [];
      lookup.subscribe(response => received.push(response));
      const request = http.expectOne(`/api/tmdb/${mediaType}/42/videos?language=en-US`);
      assert.equal(request.request.method, 'GET');
      assert.equal(request.request.headers.has('Authorization'), false);
      const response = {
        id: 42,
        results: [
          trailerVideo('english', { iso_639_1: 'en', official: true }),
          trailerVideo('foreign', { iso_639_1: 'fr' }),
        ],
      };
      request.flush(response);
      assert.deepEqual(received, [response]);
      http.expectNone(() => true);
    });

    await test(`${mediaType} trailer service has no language fallback for empty or ineligible metadata`, t => {
      const { service, http } = createTrailerService(t);
      for (const results of [[], [trailerVideo('foreign', { iso_639_1: 'pl' })], [trailerVideo('unknown')]]) {
        const received = [];
        service.getTrailersForMedia({ mediaType, id: 42 }).subscribe(response => received.push(response));
        const request = http.expectOne(`/api/tmdb/${mediaType}/42/videos?language=en-US`);
        const response = { id: 42, results };
        request.flush(response);
        assert.deepEqual(received, [response]);
        http.expectNone(() => true);
      }
    });

    await test(`${mediaType} trailer service preserves HTTP errors and allows a fresh retry`, t => {
      const { service, http } = createTrailerService(t);
      const identity = { mediaType, id: 42 };
      const url = `/api/tmdb/${mediaType}/42/videos?language=en-US`;
      const received = [];
      const errors = [];
      service.getTrailersForMedia(identity).subscribe({
        next: response => received.push(response),
        error: error => errors.push(error),
      });
      http.expectOne(url).flush({ message: 'Could not load TMDB data.' }, { status: 502, statusText: 'Bad Gateway' });
      assert.deepEqual(received, []);
      assert.equal(errors.length, 1);
      assert.equal(errors[0].status, 502);
      assert.deepEqual(errors[0].error, { message: 'Could not load TMDB data.' });
      http.expectNone(() => true);

      service.getTrailersForMedia(identity).subscribe(response => received.push(response));
      const response = { id: 42, results: [trailerVideo('recovered', { iso_639_1: 'en' })] };
      http.expectOne(url).flush(response);
      assert.deepEqual(received, [response]);
      http.expectNone(() => true);
    });
  }

  await test('trailer service shares one activation and cancels when its last subscriber leaves', t => {
    const { service, http } = createTrailerService(t);
    const identity = { mediaType: 'movie', id: 42 };
    const url = '/api/tmdb/movie/42/videos?language=en-US';
    const lookup = service.getTrailersForMedia(identity);
    const received = [];
    const first = lookup.subscribe(response => received.push(response));
    const second = lookup.subscribe(response => received.push(response));
    const request = http.expectOne(url);
    first.unsubscribe();
    assert.equal(request.cancelled, false);
    second.unsubscribe();
    assert.equal(request.cancelled, true);
    assert.deepEqual(received, []);
    http.expectNone(() => true);

    const retry = service.getTrailersForMedia(identity);
    retry.subscribe(response => received.push(response));
    retry.subscribe(response => received.push(response));
    const response = { id: 42, results: [] };
    http.expectOne(url).flush(response);
    assert.deepEqual(received, [response, response]);
    http.expectNone(() => true);
  });

  await test('trailer service keeps equal movie and TV IDs separate and each activation fresh', t => {
    const { service, http } = createTrailerService(t);
    const received = [];
    for (const mediaType of ['movie', 'tv']) {
      service.getTrailersForMedia({ mediaType, id: 42 }).subscribe(response => received.push({ mediaType, response }));
    }
    const movie = http.expectOne('/api/tmdb/movie/42/videos?language=en-US');
    const tv = http.expectOne('/api/tmdb/tv/42/videos?language=en-US');
    const movieResponse = { id: 42, results: [trailerVideo('movie', { iso_639_1: 'en' })] };
    const tvResponse = { id: 42, results: [trailerVideo('tv', { iso_639_1: 'en' })] };
    tv.flush(tvResponse);
    movie.flush(movieResponse);
    assert.deepEqual(received, [
      { mediaType: 'tv', response: tvResponse },
      { mediaType: 'movie', response: movieResponse },
    ]);
    service.getTrailersForMedia({ mediaType: 'movie', id: 42 }).subscribe();
    http.expectOne('/api/tmdb/movie/42/videos?language=en-US').flush(movieResponse);
    http.expectNone(() => true);
  });

  await test('homepage trailer service retains its existing URL and response contract', t => {
    const { service, http } = createTrailerService(t);
    for (const mediaType of ['movie', 'tv']) {
      for (const suffix of ['/videos?language=en-US', '/videos?language=fr-FR&page=2']) {
        let received;
        service.getTrailersVideo(`/api/tmdb/${mediaType}/`, suffix, 42).subscribe(response => { received = response; });
        const request = http.expectOne(`/api/tmdb/${mediaType}/42${suffix}`);
        assert.equal(request.request.method, 'GET');
        const response = { id: 42, results: [trailerVideo('homepage')] };
        request.flush(response);
        assert.deepEqual(received, response);
      }
    }
    http.expectNone(() => true);
  });

  function trailerVideo(key, overrides = {}) {
    return { site: 'YouTube', type: 'Trailer', official: false, key, ...overrides };
  }

  function focusTarget(t, document) {
    const element = {
      isConnected: true,
      focus: t.mock.fn(() => { document.activeElement = element; }),
    };
    return element;
  }

  // DOM/focus/change detection are doubles; real iframe and native focus checks belong in T026-T030.
  function createTrailersComponent(t, providers = []) {
    TestBed.resetTestingModule();
    const overflow = new Map();
    const siblingStyles = [{ zIndex: '7' }, { zIndex: 'auto' }];
    const testDocument = {
      activeElement: null,
      body: {
        style: {
          getPropertyValue: property => overflow.get(property)?.value ?? '',
          getPropertyPriority: property => overflow.get(property)?.priority ?? '',
          setProperty(property, value, priority = '') {
            const properties = property === 'overflow'
              ? ['overflow-x', 'overflow-y'] : [property];
            for (const name of properties) overflow.set(name, { value, priority });
          },
          removeProperty: property => overflow.delete(property),
        },
      },
      querySelectorAll: t.mock.fn(() => siblingStyles.map(style => ({ style }))),
    };
    const dialog = {
      open: false,
      showModal: t.mock.fn(function () { this.open = true; }),
      close: t.mock.fn(function () { this.open = false; }),
    };
    const detailsRequests = [];
    const navigation = new Subject();
    const renders = [];
    let sharedDialog;
    const closeButton = focusTarget(t, testDocument);
    const activeCategory = focusTarget(t, testDocument);
    t.after(() => TestBed.resetTestingModule());
    TestBed.configureTestingModule({
      providers: [
        { provide: DOCUMENT, useValue: testDocument },
        { provide: ChangeDetectorRef, useValue: { detectChanges() { renders.push(sharedDialog?.selectedVideoId); } } },
        { provide: Router, useValue: { events: navigation } },
        { provide: app.TrailerMovieService, useValue: {
          getTrailersForMedia(identity) {
            return pendingRequest(detailsRequests, identity);
          },
        } },
        {
          provide: TestComponentRenderer,
          useValue: { removeAllRootElements() {} },
        },
        ...providers,
      ],
    });
    const listRequests = [];
    const trailerRequests = [];
    function pendingRequest(requests, identity) {
      return new Observable(subscriber => {
        const request = {
          identity,
          unsubscribed: false,
          respond(data) {
            subscriber.next(data);
            subscriber.complete();
          },
          fail(error) {
            subscriber.error(error);
          },
        };
        requests.push(request);
        return () => { request.unsubscribed = true; };
      });
    }
    const component = TestBed.runInInjectionContext(() => new app.TrailersComponent(
      { getTrendingDataMovies: () => pendingRequest(listRequests) },
      { getTrailersVideo: () => pendingRequest(trailerRequests) }
    ));
    sharedDialog = TestBed.runInInjectionContext(() => new app.TrailerDialogComponent());
    sharedDialog.trailerDialog = { nativeElement: dialog };
    sharedDialog.trailerCloseButton = { nativeElement: closeButton };
    sharedDialog.closed.subscribe(() => component.onTrailerClosed());
    component.trailerDialog = sharedDialog;
    component.categoryButtons = {
      nativeElement: { querySelector: t.mock.fn(() => activeCategory) },
    };
    let scrollLocks = 0;
    const stopScrolling = sharedDialog.stopScrolling.bind(sharedDialog);
    sharedDialog.stopScrolling = () => { scrollLocks++; stopScrolling(); };
    return {
      component, sharedDialog, listRequests, trailerRequests, dialog, closeButton, activeCategory,
      document: testDocument, siblingStyles, navigation, renders, detailsRequests,
      get scrollLocks() { return scrollLocks; },
    };
  }

  function createDetailsTrailer(t, identity = { mediaType: 'movie', id: 42 }, providers = []) {
    const state = createTrailersComponent(t, providers);
    const control = TestBed.runInInjectionContext(() => new app.DetailsTrailerComponent());
    control.dialog = state.sharedDialog;
    state.sharedDialog.closed.subscribe(() => control.onDialogClosed());
    control.identity = identity;
    control.title = 'Current title';
    return { ...state, control, origin: focusTarget(t, state.document) };
  }

  function createHttpDetailsTrailer(t, identity = { mediaType: 'movie', id: 42 }, providers = []) {
    const state = createDetailsTrailer(t, identity, [
      provideHttpClient(),
      provideHttpClientTesting(),
      { provide: app.TrailerMovieService, useFactory: () => new app.TrailerMovieService(TestBed.inject(HttpClient)) },
      ...providers,
    ]);
    const http = TestBed.inject(HttpTestingController);
    t.after(() => http.verify());
    return { ...state, http };
  }

  function createRoutedDetailsTrailer(t, mediaType, id = 42) {
    const url = new BehaviorSubject([{ path: mediaType }, { path: String(id) }]);
    const state = createHttpDetailsTrailer(t, null, [
      { provide: ActivatedRoute, useValue: { url } },
    ]);
    // A direct visit/refresh must not inherit the previous global type or stored title.
    TestBed.inject(app.MediaTypeService).setMediaType(mediaType === 'movie' ? 'tv' : 'movie');
    const store = TestBed.inject(app.MovieStoreService);
    store.movieData.set({ id, title: 'Stale store title' });
    const movieService = new app.MovieService(TestBed.inject(HttpClient));
    const page = TestBed.runInInjectionContext(() => new app.MovieComponent(movieService, store));
    TestBed.runInInjectionContext(() => effect(() => {
      // Mirror the Movie -> Hero -> Details input binding, without claiming DOM coverage.
      state.control.identity = page.trailerIdentity();
      state.control.title = page.movieData()?.title || page.movieData()?.name || 'Untitled';
    }));
    function render() {
      TestBed.flushEffects();
      // Complete only unrelated page metadata; every primary/video request is asserted by the test.
      for (const request of state.http.match(request => /\/(credits|reviews|recommendations|images)(\?|$)/.test(request.url))) {
        request.flush({ cast: [], crew: [], results: [], backdrops: [] });
      }
      TestBed.flushEffects();
    }
    render();
    return { ...state, page, store, render, url, navigate(type, nextId) {
      url.next([{ path: type }, { path: String(nextId) }]);
      render();
    } };
  }

  const unavailableTrailerMessage = "No trailer is available at the moment, but we're working on making it available soon.";

  // T021: run the same priority/eligibility contract through both pure selectors.
  for (const [name, candidates, expectedIndex] of [
    ['official Trailer wins', [
      trailerVideo('teaser', { type: 'Teaser', official: true }),
      trailerVideo('other'), trailerVideo('official', { official: true }),
    ], 2],
    ['other Trailer beats official Teaser', [
      trailerVideo('teaser', { type: 'Teaser', official: true }), trailerVideo('other'),
    ], 1],
    ['Teaser is eligible', [trailerVideo('clip', { type: 'Clip' }), trailerVideo('teaser', { type: 'Teaser' })], 1],
    ['official ties keep response order', [trailerVideo('first', { official: true }), trailerVideo('second', { official: true })], 0],
    ['other Trailer ties keep response order', [trailerVideo('first'), trailerVideo('second')], 0],
    ['Teaser ties ignore official flag', [trailerVideo('first', { type: 'Teaser' }), trailerVideo('second', { type: 'Teaser', official: true })], 0],
    ['official requires boolean true', [trailerVideo('truthy', { official: 'true' }), trailerVideo('official', { official: true })], 1],
    ['missing blank and non-string keys are ineligible', [
      ...[undefined, null, '', ' \t\n ', 42, {}].map(key => trailerVideo(key, { official: true })),
      trailerVideo('  usable  '),
    ], 6],
    ['only YouTube is eligible', [
      ...['Vimeo', 'youtube', '', undefined].map(site => trailerVideo('wrong-site', { site, official: true })),
      trailerVideo('youtube'),
    ], 4],
    ['unsupported video types are ineligible', [
      ...['Clip', 'Featurette', 'Behind the Scenes', 'Bloopers', 'trailer', '', undefined].map(type => trailerVideo('unsupported', { type, official: true })),
    ], undefined],
    ['empty response has no selection', [], undefined],
  ]) {
    await test('shared and English selectors: ' + name, () => {
      const results = candidates.map(video => Object.freeze({ ...video, iso_639_1: 'en' }));
      const before = structuredClone(results);
      Object.freeze(results);
      for (const select of [app.selectTrailer, app.selectEnglishTrailer]) {
        assert.equal(select(results), results[expectedIndex]);
        assert.deepEqual(results, before);
      }
    });
  }

  // T022-T023: exercise the details control together with the real HTTP service.
  for (const mediaType of ['movie', 'tv']) {
    for (const [name, results, expectedKey] of [
      ['mixed languages prefer the English Trailer', [
        trailerVideo('foreign-official', { iso_639_1: 'fr', official: true }),
        trailerVideo('english', { iso_639_1: 'en' }),
        trailerVideo('english-teaser', { iso_639_1: 'en', type: 'Teaser' }),
      ], 'english'],
      ['English official wins over English Trailer', [
        trailerVideo('other', { iso_639_1: 'en' }),
        trailerVideo('official', { iso_639_1: 'en', official: true }),
      ], 'official'],
      ['English Teaser beats non-English Trailer', [
        trailerVideo('foreign', { iso_639_1: 'ja', official: true }),
        trailerVideo(' teaser ', { iso_639_1: 'en', type: 'Teaser', iso_3166_1: 'JP' }),
      ], 'teaser'],
      ['empty response', [], null],
      ['non-English only', ['fr', 'pl', 'ja'].map(iso_639_1 => trailerVideo('foreign', { iso_639_1, official: true })), null],
      ['missing and unknown languages', [undefined, null, '', 'und', 'unknown', 'EN', 'en-US'].map(iso_639_1 => trailerVideo('unknown', { iso_639_1, official: true })), null],
      ['English title and country cannot replace language metadata', [
        trailerVideo('not-english', { name: 'Official English Trailer', iso_3166_1: 'US', iso_639_1: 'fr', official: true }),
        trailerVideo('missing-language', { name: 'English Trailer', iso_3166_1: 'GB' }),
      ], null],
      ['no eligible English candidate', [
        trailerVideo('foreign', { iso_639_1: 'de', official: true }),
        trailerVideo(' ', { iso_639_1: 'en', official: true }),
        trailerVideo('clip', { iso_639_1: 'en', type: 'Clip' }),
        trailerVideo('vimeo', { iso_639_1: 'en', site: 'Vimeo' }),
      ], null],
    ]) {
      await test(`${mediaType} details HTTP selection: ${name}, with no additional requests`, t => {
        const { control, origin, http, dialog, sharedDialog, document } = createHttpDetailsTrailer(t, { mediaType, id: 42 });
        document.body.style.setProperty('overflow-y', 'scroll', 'important');
        http.expectNone(() => true);
        control.play(origin);
        control.play(origin);
        assert.equal(control.state(), 'loading');
        assert.equal(control.message(), '');
        assert.equal(dialog.open, false);
        assert.equal(sharedDialog.selectedVideoId, null);
        assert.equal(document.body.style.getPropertyValue('overflow-y'), 'scroll');
        const request = http.expectOne(`/api/tmdb/${mediaType}/42/videos?language=en-US`);
        assert.equal(request.request.method, 'GET');
        http.expectNone(() => true);
        request.flush({ id: 42, results });
        assert.equal(control.state(), expectedKey ? 'open' : 'unavailable');
        assert.equal(control.message(), expectedKey ? '' : unavailableTrailerMessage);
        assert.equal(sharedDialog.selectedVideoId, expectedKey);
        assert.equal(dialog.open, Boolean(expectedKey));
        assert.equal(dialog.showModal.mock.calls.length, expectedKey ? 1 : 0);
        assert.equal(document.body.style.getPropertyValue('overflow-y'), expectedKey ? 'hidden' : 'scroll');
        assert.equal(document.body.style.getPropertyPriority('overflow-y'), 'important');
        http.expectNone(() => true);
      });
    }

    await test(`${mediaType} details HTTP error, unavailable and Retry have distinct recoverable states`, t => {
      const { control, origin, http, dialog, sharedDialog, document } = createHttpDetailsTrailer(t, { mediaType, id: 42 });
      const url = `/api/tmdb/${mediaType}/42/videos?language=en-US`;
      const retryButton = focusTarget(t, document);
      for (const outcome of ['error', 'unavailable', 'open']) {
        document.activeElement = retryButton;
        control.play(origin); // Both Play and Retry bind to this handler with the Play button origin.
        control.play(origin);
        assert.equal(control.state(), 'loading');
        assert.equal(control.message(), '');
        assert.equal(dialog.open, false);
        assert.equal(document.body.style.getPropertyValue('overflow-y'), '');
        const request = http.expectOne(url);
        if (outcome === 'error') {
          request.flush({ message: 'Unavailable' }, { status: 502, statusText: 'Bad Gateway' });
        } else {
          request.flush({ id: 42, results: outcome === 'open' ? [trailerVideo('recovered', { iso_639_1: 'en' })] : [] });
        }
        assert.equal(control.state(), outcome);
        assert.equal(control.message(), outcome === 'open' ? '' : unavailableTrailerMessage);
        assert.equal(dialog.open, outcome === 'open');
        http.expectNone(() => true);
      }
      sharedDialog.close();
      assert.equal(control.state(), 'idle');
      assert.equal(document.activeElement, origin);
      assert.equal(retryButton.focus.mock.calls.length, 0);
      control.play(origin);
      http.expectOne(url).flush({ id: 42, results: [] });
      assert.equal(control.state(), 'unavailable');
    });
  }

  await test('details spinner clears on empty completion and synchronous lookup failure, then recovers', t => {
    const { control, origin, dialog, document } = createDetailsTrailer(t);
    const service = TestBed.inject(app.TrailerMovieService);
    const lookup = t.mock.method(service, 'getTrailersForMedia', () => new Observable(subscriber => subscriber.complete()));
    control.play(origin);
    assert.equal(control.state(), 'unavailable');
    assert.equal(control.message(), unavailableTrailerMessage);
    lookup.mock.mockImplementation(() => { throw new Error('Synchronous failure'); });
    control.play(origin);
    assert.equal(control.state(), 'error');
    assert.equal(control.message(), unavailableTrailerMessage);
    assert.equal(dialog.open, false);
    assert.equal(document.body.style.getPropertyValue('overflow-y'), '');
    lookup.mock.mockImplementation(() => of({ results: [trailerVideo('recovered', { iso_639_1: 'en' })] }));
    control.play(origin);
    assert.equal(control.state(), 'open');
  });

  // T024: route data and the control share real services/HTTP, with only input binding simulated.
  for (const mediaType of ['movie', 'tv']) {
    await test(`${mediaType} direct entry and refresh initialize the trailer without prior global state`, t => {
      let previous;
      for (const visit of ['direct', 'refresh']) {
        const state = createRoutedDetailsTrailer(t, mediaType);
        const { page, store, control, origin, http, render, sharedDialog, dialog } = state;
        if (previous) {
          assert.equal(previous.dialog.open, false);
          assert.equal(previous.sharedDialog.selectedVideoId, null);
          assert.equal(previous.origin.focus.mock.calls.length, 0);
        }
        assert.deepEqual(page.mediaIdentity(), { mediaType, id: 42 });
        assert.equal(store.movieData(), undefined);
        assert.equal(control.currentIdentity(), null);
        control.play(origin);
        http.expectNone(request => request.url.includes('/videos'));
        const primaryUrl = mediaType === 'movie' ? '/api/movies/42' : '/api/tmdb/tv/42?language=en-US';
        http.expectOne(primaryUrl).flush({ id: 42, [mediaType === 'movie' ? 'title' : 'name']: visit + ' title' });
        render();
        assert.deepEqual(control.currentIdentity(), { mediaType, id: 42 });
        assert.equal(control.state(), 'idle');
        control.play(origin);
        http.expectOne(`/api/tmdb/${mediaType}/42/videos?language=en-US`).flush({
          id: 42, results: [trailerVideo(visit, { iso_639_1: 'en' })],
        });
        assert.equal(dialog.open, true);
        assert.equal(sharedDialog.selectedVideoId, visit);
        assert.equal(sharedDialog.dialogLabel(), 'Trailer for ' + visit + ' title');
        assert.deepEqual(state.url.value.map(segment => segment.path), [mediaType, '42']);
        http.verify();
        previous = state;
      }
    });

    await test(`${mediaType} pending primary details cancel across equal-ID media changes`, t => {
      const { control, origin, http, navigate, render, page, store, sharedDialog } = createRoutedDetailsTrailer(t, mediaType);
      const other = mediaType === 'movie' ? 'tv' : 'movie';
      const primaryUrl = type => type === 'movie' ? '/api/movies/42' : '/api/tmdb/tv/42?language=en-US';
      const stale = http.expectOne(primaryUrl(mediaType));
      navigate(other, 42);
      assert.equal(stale.cancelled, true);
      assert.equal(control.currentIdentity(), null);
      control.play(origin);
      http.expectNone(request => request.url.includes('/videos'));
      http.expectOne(primaryUrl(other)).flush({ id: 42, title: 'Current route' });
      render();
      assert.deepEqual(page.trailerIdentity(), { mediaType: other, id: 42 });
      assert.equal(store.movieData().title, 'Current route');
      control.play(origin);
      http.expectOne(`/api/tmdb/${other}/42/videos?language=en-US`).flush({
        id: 42, results: [trailerVideo(other, { iso_639_1: 'en' })],
      });
      assert.equal(sharedDialog.selectedVideoId, other);
      assert.equal(sharedDialog.dialogLabel(), 'Trailer for Current route');
      http.expectNone(() => true);
    });

    for (const next of [{ mediaType, id: 99 }, { mediaType: mediaType === 'movie' ? 'tv' : 'movie', id: 42 }]) {
      await test(`${mediaType} video cancellation and Retry use the new route ${next.mediaType}/${next.id}`, t => {
        const { control, origin, http, navigate, render, sharedDialog, dialog } = createRoutedDetailsTrailer(t, mediaType);
        const primaryUrl = (type, id) => type === 'movie' ? `/api/movies/${id}` : `/api/tmdb/tv/${id}?language=en-US`;
        http.expectOne(primaryUrl(mediaType, 42)).flush({ id: 42, title: 'Previous title' });
        render();
        control.play(origin);
        const stale = http.expectOne(`/api/tmdb/${mediaType}/42/videos?language=en-US`);
        navigate(next.mediaType, next.id);
        assert.equal(stale.cancelled, true);
        assert.equal(control.state(), 'idle');
        assert.equal(control.message(), '');
        assert.equal(dialog.open, false);
        control.play(origin);
        http.expectNone(request => request.url.includes('/videos'));
        http.expectOne(primaryUrl(next.mediaType, next.id)).flush({ id: next.id, name: 'New title' });
        render();
        control.play(origin);
        const videoUrl = `/api/tmdb/${next.mediaType}/${next.id}/videos?language=en-US`;
        const replacement = http.expectOne(videoUrl);
        assert.equal(control.state(), 'loading');
        assert.equal(control.message(), '');
        assert.equal(replacement.cancelled, false);
        replacement.flush({}, { status: 503, statusText: 'Unavailable' });
        assert.equal(control.state(), 'error');
        control.play(origin);
        control.play(origin);
        assert.equal(control.state(), 'loading');
        http.expectOne(videoUrl).flush({ id: next.id, results: [trailerVideo('new', { iso_639_1: 'en' })] });
        assert.equal(control.state(), 'open');
        assert.equal(sharedDialog.selectedVideoId, 'new');
        assert.equal(sharedDialog.dialogLabel(), 'Trailer for New title');
        http.expectNone(() => true);
      });
    }
  }

  for (const boundary of ['navigation', 'destruction']) {
    await test(`details ${boundary} cancels the real HTTP subscription and clears loading`, t => {
      const { control, origin, http, navigation, dialog } = createHttpDetailsTrailer(t);
      control.play(origin);
      const pending = http.expectOne('/api/tmdb/movie/42/videos?language=en-US');
      if (boundary === 'navigation') navigation.next(new NavigationStart(1, '/'));
      else TestBed.resetTestingModule();
      assert.equal(pending.cancelled, true);
      assert.equal(control.state(), 'idle');
      assert.equal(control.message(), '');
      assert.equal(dialog.open, false);
      control.play(origin);
      http.expectNone(() => true);
    });
  }

  // T025: verify the details caller and shared dialog together, including repeated native events.
  for (const action of ['close button', 'backdrop', 'Escape', 'native close']) {
    await test(`details ${action} tears down player state and restores focus/overflow on repeated opens`, t => {
      for (const values of [
        [['', ''], ['', '']],
        [['auto', ''], ['scroll', '']],
        [['hidden', 'important'], ['hidden', 'important']],
        [['clip', 'important'], ['auto', '']],
      ]) {
        const { control, origin, http, sharedDialog, dialog, document, closeButton, renders } = createHttpDetailsTrailer(t);
        const style = document.body.style;
        const properties = ['overflow-x', 'overflow-y'];
        const closed = t.mock.fn();
        sharedDialog.closed.subscribe(closed);
        properties.forEach((property, index) => {
          const [value, priority] = values[index];
          if (value) style.setProperty(property, value, priority);
        });
        t.mock.method(dialog, 'showModal', () => {
          // Loading state must end before native modal opening begins.
          assert.equal(control.state(), 'open');
          assert.equal(renders.at(-1), sharedDialog.selectedVideoId);
          dialog.open = true;
        });
        for (const iteration of [1, 2]) {
          control.play(origin);
          properties.forEach((property, index) => {
            assert.equal(style.getPropertyValue(property), values[index][0]);
            assert.equal(style.getPropertyPriority(property), values[index][1]);
          });
          http.expectOne('/api/tmdb/movie/42/videos?language=en-US').flush({
            id: 42, results: [trailerVideo('video-' + iteration, { iso_639_1: 'en' })],
          });
          assert.deepEqual(sharedDialog.playerVars, { autoplay: 0 });
          assert.equal(document.activeElement, closeButton);
          assert.deepEqual(closeButton.focus.mock.calls.at(-1).arguments, [{ preventScroll: true }]);
          sharedDialog.onBackdropClick({ target: {}, currentTarget: dialog });
          assert.equal(control.state(), 'open');
          assert.equal(dialog.open, true);
          for (const property of properties) {
            assert.equal(style.getPropertyValue(property), 'hidden');
            assert.equal(style.getPropertyPriority(property), 'important');
          }
          if (action === 'backdrop') sharedDialog.onBackdropClick({ target: dialog, currentTarget: dialog });
          else if (action === 'Escape') {
            const preventDefault = t.mock.fn();
            sharedDialog.onCancel({ preventDefault });
            assert.equal(preventDefault.mock.calls.length, 1);
          } else if (action === 'native close') {
            dialog.open = false;
            sharedDialog.onNativeClose();
          } else sharedDialog.close();
          sharedDialog.onNativeClose();
          sharedDialog.close();
          assert.equal(control.state(), 'idle');
          assert.equal(control.message(), '');
          assert.equal(sharedDialog.selectedVideoId, null);
          assert.equal(sharedDialog.dialogLabel(), 'Trailer player');
          assert.equal(renders.at(-1), null);
          assert.equal(dialog.open, false);
          assert.equal(document.activeElement, origin);
          assert.deepEqual(origin.focus.mock.calls.at(-1).arguments, [{ preventScroll: true }]);
          assert.equal(origin.focus.mock.calls.length, iteration);
          assert.equal(closed.mock.calls.length, iteration);
          properties.forEach((property, index) => {
            assert.equal(style.getPropertyValue(property), values[index][0]);
            assert.equal(style.getPropertyPriority(property), values[index][1]);
          });
          http.expectNone(() => true);
        }
      }
    });
  }

  for (const failure of ['showModal', 'initial focus']) {
    await test(`details failed ${failure} restores player/scroll state and permits a fresh HTTP Retry`, t => {
      t.mock.method(console, 'error', () => {});
      const { control, origin, http, dialog, sharedDialog, closeButton, document, renders } = createHttpDetailsTrailer(t);
      const style = document.body.style;
      style.setProperty('overflow-x', 'clip', 'important');
      style.setProperty('overflow-y', 'scroll');
      const failed = t.mock.method(failure === 'showModal' ? dialog : closeButton,
        failure === 'showModal' ? 'showModal' : 'focus', () => { throw new Error('Unavailable'); });
      control.play(origin);
      http.expectOne('/api/tmdb/movie/42/videos?language=en-US').flush({
        id: 42, results: [trailerVideo('failed', { iso_639_1: 'en' })],
      });
      assert.equal(control.state(), 'error');
      assert.equal(control.message(), unavailableTrailerMessage);
      assert.equal(sharedDialog.selectedVideoId, null);
      assert.equal(renders.at(-1), null);
      assert.equal(dialog.open, false);
      assert.equal(style.getPropertyValue('overflow-x'), 'clip');
      assert.equal(style.getPropertyPriority('overflow-x'), 'important');
      assert.equal(style.getPropertyValue('overflow-y'), 'scroll');
      assert.equal(style.getPropertyPriority('overflow-y'), '');
      assert.equal(origin.focus.mock.calls.length, 0);
      http.expectNone(() => true);
      failed.mock.restore();
      control.play(origin);
      assert.equal(control.state(), 'loading');
      http.expectOne('/api/tmdb/movie/42/videos?language=en-US').flush({
        id: 42, results: [trailerVideo('retry', { iso_639_1: 'en' })],
      });
      assert.equal(control.state(), 'open');
      assert.equal(sharedDialog.selectedVideoId, 'retry');
    });
  }

  await test('details ignore delayed native close events during replacement loading and after reopening', t => {
    const { control, origin, http, sharedDialog, dialog } = createHttpDetailsTrailer(t);
    const url = '/api/tmdb/movie/42/videos?language=en-US';
    control.play(origin);
    http.expectOne(url).flush({ results: [trailerVideo('first', { iso_639_1: 'en' })] });
    sharedDialog.close();
    control.play(origin);
    const replacement = http.expectOne(url);
    sharedDialog.onNativeClose();
    assert.equal(replacement.cancelled, false);
    assert.equal(control.state(), 'loading');
    replacement.flush({ results: [trailerVideo('second', { iso_639_1: 'en' })] });
    sharedDialog.onNativeClose();
    assert.equal(control.state(), 'open');
    assert.equal(sharedDialog.selectedVideoId, 'second');
    assert.equal(dialog.open, true);
    assert.equal(origin.focus.mock.calls.length, 1);
  });

  await test('details navigation closes the player without old-page focus and allows the next title', t => {
    const { control, origin, http, navigation, sharedDialog, dialog, document, renders } = createHttpDetailsTrailer(t);
    document.body.style.setProperty('overflow-y', 'scroll', 'important');
    control.play(origin);
    http.expectOne('/api/tmdb/movie/42/videos?language=en-US').flush({ results: [trailerVideo('movie', { iso_639_1: 'en' })] });
    navigation.next(new NavigationStart(1, '/tv/42'));
    assert.equal(control.state(), 'idle');
    assert.equal(sharedDialog.selectedVideoId, null);
    assert.equal(renders.at(-1), null);
    assert.equal(dialog.open, false);
    assert.equal(document.body.style.getPropertyValue('overflow-y'), 'scroll');
    assert.equal(document.body.style.getPropertyPriority('overflow-y'), 'important');
    assert.equal(origin.focus.mock.calls.length, 0);
    control.identity = { mediaType: 'tv', id: 42 };
    control.title = 'Next title';
    control.play(origin);
    http.expectNone(() => true);
    navigation.next(new NavigationEnd(1, '/tv/42', '/tv/42'));
    const nextOrigin = focusTarget(t, document);
    control.play(nextOrigin);
    http.expectOne('/api/tmdb/tv/42/videos?language=en-US').flush({ results: [trailerVideo('tv', { iso_639_1: 'en' })] });
    assert.equal(sharedDialog.dialogLabel(), 'Trailer for Next title');
    sharedDialog.onNativeClose();
    assert.equal(control.state(), 'open');
    sharedDialog.close();
    assert.equal(document.activeElement, nextOrigin);
    assert.equal(origin.focus.mock.calls.length, 0);
  });

  for (const mediaType of ['movie', 'tv']) {
    await test('details trailer ' + mediaType + ': one request, loading without overlay, manual player and reopening', t => {
      const state = createDetailsTrailer(t, { mediaType, id: 42 });
      const { control, origin, detailsRequests, sharedDialog, dialog } = state;
      assert.equal(control.state(), 'idle');
      control.play(origin);
      control.play(origin);
      assert.equal(detailsRequests.length, 1);
      assert.deepEqual(detailsRequests[0].identity, { mediaType, id: 42 });
      assert.equal(control.state(), 'loading');
      assert.equal(control.message(), '');
      assert.equal(dialog.open, false);
      assert.equal(state.document.body.style.getPropertyValue('overflow-y'), '');
      detailsRequests[0].respond({ id: 42, results: [
        trailerVideo('foreign', { official: true, iso_639_1: 'fr' }),
        trailerVideo('english', { type: 'Teaser', iso_639_1: 'en' }),
      ] });
      assert.equal(control.state(), 'open');
      assert.equal(dialog.open, true);
      assert.equal(sharedDialog.selectedVideoId, 'english');
      assert.equal(sharedDialog.dialogLabel(), 'Trailer for Current title');
      assert.equal(sharedDialog.playerVars.autoplay, 0);
      control.play(origin);
      assert.equal(detailsRequests.length, 1);
      sharedDialog.close();
      assert.equal(control.state(), 'idle');
      assert.equal(state.document.activeElement, origin);
      assert.equal(state.document.body.style.getPropertyValue('overflow-y'), '');
      control.play(origin);
      assert.equal(detailsRequests.length, 2);
    });
  }

  for (const [name, results] of [
    ['empty', []],
    ['foreign', [trailerVideo('fr', { iso_639_1: 'fr' })]],
    ['missing language', [trailerVideo('missing')]],
    ['unknown language', [trailerVideo('unknown', { iso_639_1: 'und' })]],
    ['invalid English candidate', [trailerVideo(' ', { iso_639_1: 'en' })]],
  ]) {
    await test('details trailer ' + name + ' response is unavailable without fallback requests', t => {
      const { control, origin, detailsRequests, dialog, document } = createDetailsTrailer(t);
      control.play(origin);
      detailsRequests[0].respond({ id: 42, results });
      assert.equal(control.state(), 'unavailable');
      assert.equal(control.message(), unavailableTrailerMessage);
      assert.equal(detailsRequests.length, 1);
      assert.equal(dialog.open, false);
      assert.equal(document.body.style.getPropertyValue('overflow-y'), '');
    });
  }

  await test('details trailer HTTP failure exposes Retry and recovers with a fresh request', t => {
    const { control, origin, detailsRequests, dialog } = createDetailsTrailer(t);
    control.play(origin);
    detailsRequests[0].fail(new Error('Offline'));
    assert.equal(control.state(), 'error');
    assert.equal(control.message(), unavailableTrailerMessage);
    assert.equal(dialog.open, false);
    control.play(origin);
    assert.equal(control.state(), 'loading');
    assert.equal(control.message(), '');
    assert.equal(detailsRequests.length, 2);
    detailsRequests[1].respond({ results: [trailerVideo('retry', { iso_639_1: 'en' })] });
    assert.equal(control.state(), 'open');
  });

  await test('details trailer failed modal opening cleans up and allows Retry', t => {
    t.mock.method(console, 'error', () => {});
    const { control, origin, detailsRequests, dialog, document } = createDetailsTrailer(t);
    const open = t.mock.method(dialog, 'showModal', () => { throw new Error('Unavailable'); });
    control.play(origin);
    detailsRequests[0].respond({ results: [trailerVideo('video', { iso_639_1: 'en' })] });
    assert.equal(control.state(), 'error');
    assert.equal(control.message(), unavailableTrailerMessage);
    assert.equal(document.body.style.getPropertyValue('overflow-y'), '');
    open.mock.restore();
    control.play(origin);
    detailsRequests[1].respond({ results: [trailerVideo('retry', { iso_639_1: 'en' })] });
    assert.equal(control.state(), 'open');
  });

  for (const next of [{ mediaType: 'movie', id: 99 }, { mediaType: 'tv', id: 42 }, null]) {
    await test('details trailer identity change to ' + JSON.stringify(next) + ' cancels and ignores late success/error', t => {
      const { control, origin, detailsRequests, dialog } = createDetailsTrailer(t);
      control.play(origin);
      control.identity = next;
      assert.equal(detailsRequests[0].unsubscribed, true);
      assert.equal(control.state(), 'idle');
      control.play(origin);
      assert.equal(detailsRequests.length, next ? 2 : 1);
      detailsRequests[0].respond({ results: [trailerVideo('late', { iso_639_1: 'en' })] });
      detailsRequests[0].fail(new Error('Late error'));
      assert.equal(control.state(), next ? 'loading' : 'idle');
      assert.equal(dialog.open, false);
      if (next) {
        assert.deepEqual(detailsRequests[1].identity, next);
        detailsRequests[1].respond({ results: [] });
        assert.equal(control.state(), 'unavailable');
      }
    });
  }

  await test('details trailer identity change closes an active player without returning focus', t => {
    const { control, origin, detailsRequests, dialog, document, sharedDialog } = createDetailsTrailer(t);
    control.play(origin);
    detailsRequests[0].respond({ results: [trailerVideo('video', { iso_639_1: 'en' })] });
    control.identity = { mediaType: 'tv', id: 42 };
    assert.equal(dialog.open, false);
    assert.equal(sharedDialog.selectedVideoId, null);
    assert.equal(control.state(), 'idle');
    assert.equal(document.body.style.getPropertyValue('overflow-y'), '');
    assert.equal(origin.focus.mock.calls.length, 0);
  });

  await test('details trailer navigation and destruction cancel pending work', t => {
    const { control, origin, detailsRequests, navigation, dialog } = createDetailsTrailer(t);
    control.play(origin);
    navigation.next(new NavigationStart(1, '/tv/42'));
    assert.equal(detailsRequests[0].unsubscribed, true);
    assert.equal(control.state(), 'idle');
    control.play(origin);
    assert.equal(detailsRequests.length, 1);
    detailsRequests[0].respond({ results: [trailerVideo('late', { iso_639_1: 'en' })] });
    assert.equal(dialog.open, false);
    TestBed.resetTestingModule();
    control.play(origin);
    assert.equal(detailsRequests.length, 1);
  });

  await test('details trailer destruction cancels a lookup without a navigation event', t => {
    const { control, origin, detailsRequests, dialog } = createDetailsTrailer(t);
    control.play(origin);
    TestBed.resetTestingModule();
    assert.equal(detailsRequests[0].unsubscribed, true);
    detailsRequests[0].respond({ results: [trailerVideo('late', { iso_639_1: 'en' })] });
    assert.equal(control.state(), 'idle');
    assert.equal(dialog.open, false);
  });

  await test('details trailer cancelled navigation permits a new activation for the retained title', t => {
    const { control, origin, detailsRequests, navigation } = createDetailsTrailer(t);
    control.play(origin);
    navigation.next(new NavigationStart(1, '/tv/99'));
    assert.equal(detailsRequests[0].unsubscribed, true);
    navigation.next(new NavigationCancel(1, '/tv/99', 'Guard rejected'));
    control.play(origin);
    assert.equal(detailsRequests.length, 2);
    assert.deepEqual(detailsRequests[1].identity, { mediaType: 'movie', id: 42 });
    detailsRequests[1].respond({ results: [trailerVideo('current', { iso_639_1: 'en' })] });
    assert.equal(control.state(), 'open');
  });

  await test('equivalent details identity does not cancel an in-flight lookup', t => {
    const { control, origin, detailsRequests } = createDetailsTrailer(t);
    control.play(origin);
    control.identity = { mediaType: 'movie', id: 42 };
    assert.equal(detailsRequests[0].unsubscribed, false);
    assert.equal(control.state(), 'loading');
    control.play(origin);
    assert.equal(detailsRequests.length, 1);
  });

  await test('older finalizer cannot clear a newer activation spinner for the same identity', t => {
    const { control, origin } = createDetailsTrailer(t);
    const observers = [];
    t.mock.method(TestBed.inject(app.TrailerMovieService), 'getTrailersForMedia', () =>
      new Observable(subscriber => {
        const index = observers.push(subscriber) - 1;
        return () => {
          // Start the next activation during source teardown, before the older finalizer.
          if (index === 0) control.play(origin);
        };
      })
    );
    control.play(origin);
    observers[0].error(new Error('Offline'));
    assert.equal(observers.length, 2);
    assert.equal(control.state(), 'loading');
    assert.equal(control.message(), '');
    observers[1].next({ results: [trailerVideo('retry', { iso_639_1: 'en' })] });
    assert.equal(control.state(), 'open');
  });

  await test('destroying details with an open player restores overflow without old-page focus', t => {
    const { control, origin, detailsRequests, dialog, document, sharedDialog } = createDetailsTrailer(t);
    document.body.style.setProperty('overflow-y', 'scroll', 'important');
    control.play(origin);
    detailsRequests[0].respond({ results: [trailerVideo('current', { iso_639_1: 'en' })] });
    TestBed.resetTestingModule();
    assert.equal(dialog.open, false);
    assert.equal(sharedDialog.selectedVideoId, null);
    assert.equal(control.state(), 'idle');
    assert.equal(document.body.style.getPropertyValue('overflow-y'), 'scroll');
    assert.equal(document.body.style.getPropertyPriority('overflow-y'), 'important');
    assert.equal(origin.focus.mock.calls.length, 0);
  });

  await test('details selection filters English before ranking without changing homepage policy', () => {
    const foreign = trailerVideo('foreign', { official: true, iso_639_1: 'fr' });
    const english = trailerVideo('english', { type: 'Teaser', iso_639_1: 'en' });
    const results = Object.freeze([Object.freeze(foreign), Object.freeze(english)]);
    assert.equal(app.selectTrailer(results), foreign);
    assert.equal(app.selectEnglishTrailer(results), english);
    assert.equal(app.selectEnglishTrailer([]), undefined);
    for (const language of [undefined, null, '', 'und', 'unknown', 'EN', 'en-US', 'pl']) {
      assert.equal(app.selectEnglishTrailer([trailerVideo('video', { iso_639_1: language })]), undefined);
    }
    assert.equal(app.selectEnglishTrailer([
      trailerVideo('foreign', { iso_639_1: 'fr' }),
      trailerVideo(' ', { iso_639_1: 'en' }),
      trailerVideo('clip', { iso_639_1: 'en', type: 'Clip' }),
      trailerVideo('vimeo', { iso_639_1: 'en', site: 'Vimeo' }),
    ]), undefined);
    for (const type of ['Trailer', 'Teaser']) {
      const first = trailerVideo('first', { iso_639_1: 'en', type });
      const second = trailerVideo('second', { iso_639_1: 'en', type });
      assert.equal(app.selectEnglishTrailer([first, second]), first);
    }
    const official = trailerVideo('official', { iso_639_1: 'en', official: true });
    assert.equal(app.selectEnglishTrailer([english, trailerVideo('other', { iso_639_1: 'en' }), official]), official);
  });

  await test('shared dialog navigation destroys player and restores scroll without returning focus', t => {
    const state = createTrailersComponent(t);
    const origin = focusTarget(t, state.document);
    state.component.onImageClick({ id: 1, media_type: 'movie' }, origin);
    state.trailerRequests[0].respond({ results: [trailerVideo('opened')] });
    assert.deepEqual(state.sharedDialog.playerVars, { autoplay: 0 });
    assert.equal(state.renders.at(-1), 'opened');
    state.navigation.next(new NavigationStart(1, '/tv/42'));
    assert.equal(state.renders.at(-1), null);
    assert.equal(state.dialog.open, false);
    assert.equal(state.document.body.style.getPropertyValue('overflow-y'), '');
    assert.equal(origin.focus.mock.calls.length, 0);
    assert.equal(state.activeCategory.focus.mock.calls.length, 0);
    state.sharedDialog.onNativeClose();
    assert.equal(state.dialog.close.mock.calls.length, 1);
  });

  for (const action of ['close button', 'backdrop', 'Escape']) {
    await test('shared dialog cleans up once on ' + action, t => {
      const state = createTrailersComponent(t);
      const origin = focusTarget(t, state.document);
      const closed = t.mock.fn();
      state.sharedDialog.closed.subscribe(closed);
      state.sharedDialog.open('video', 'Trailer', origin);
      state.sharedDialog.onBackdropClick({ target: {}, currentTarget: state.dialog });
      assert.equal(state.dialog.open, true);
      if (action === 'backdrop') {
        state.sharedDialog.onBackdropClick({ target: state.dialog, currentTarget: state.dialog });
      } else if (action === 'Escape') {
        const preventDefault = t.mock.fn();
        state.sharedDialog.onCancel({ preventDefault });
        assert.equal(preventDefault.mock.calls.length, 1);
      } else {
        state.sharedDialog.close();
      }
      state.sharedDialog.onNativeClose();
      state.sharedDialog.close();
      assert.equal(state.renders.at(-1), null);
      assert.equal(state.sharedDialog.selectedVideoId, null);
      assert.equal(state.dialog.open, false);
      assert.equal(state.document.body.style.getPropertyValue('overflow-y'), '');
      assert.equal(origin.focus.mock.calls.length, 1);
      assert.equal(closed.mock.calls.length, 1);
    });
  }

  await test('shared dialog rejects missing DOM and blank video keys without locking scroll', t => {
    const state = createTrailersComponent(t);
    assert.equal(state.sharedDialog.open(' ', 'Trailer'), false);
    state.sharedDialog.trailerDialog = undefined;
    assert.equal(state.sharedDialog.open('video', 'Trailer'), false);
    assert.equal(state.sharedDialog.selectedVideoId, null);
    assert.equal(state.scrollLocks, 0);
  });

  await test('trailers category switch cancels the initial request', t => {
    const { component, listRequests } = createTrailersComponent(t);
    component.ngOnInit();
    component.switchTo('on-tv');
    assert.equal(listRequests[0].unsubscribed, true);
    listRequests[1].respond({ results: [{ id: 2 }] });
    listRequests[0].respond({ results: [{ id: 1 }] });
    assert.equal(component.activeButton, 'on-tv');
    assert.deepEqual(component.newData(), [{ id: 2, media_type: 'tv' }]);
  });

  await test('trailers A to B to A keeps the latest response for A', t => {
    const { component, listRequests } = createTrailersComponent(t);
    component.ngOnInit();
    component.switchTo('on-tv');
    component.switchTo('today');
    assert.ok(listRequests.slice(0, 2).every(request => request.unsubscribed));
    listRequests[2].respond({ results: [{ id: 3 }] });
    listRequests[1].respond({ results: [{ id: 2 }] });
    listRequests[0].respond({ results: [{ id: 1 }] });
    assert.equal(component.activeButton, 'today');
    assert.deepEqual(component.newData(), [{ id: 3, media_type: 'movie' }]);
  });

  for (const [name, results, expectedVideoId] of [
    ['available', [trailerVideo('latest')], 'latest'],
    ['unavailable', [], null],
  ]) {
    await test('latest trailer wins when it is ' + name, t => {
      const state = createTrailersComponent(t);
      state.component.onImageClick({ id: 1, media_type: 'movie' });
      state.component.onImageClick({ id: 1, media_type: 'tv' });
      assert.equal(state.trailerRequests[0].unsubscribed, true);
      state.trailerRequests[1].respond({ results });
      state.trailerRequests[0].respond({ results: [trailerVideo('stale')] });
      assert.equal(state.sharedDialog.selectedVideoId, expectedVideoId);
      assert.equal(state.scrollLocks, expectedVideoId ? 1 : 0);
    });
  }

  await test('closing the modal cancels a pending replacement trailer', t => {
    const state = createTrailersComponent(t);
    state.component.onImageClick({ id: 1, media_type: 'movie' });
    state.trailerRequests[0].respond({ results: [trailerVideo('opened')] });
    state.component.onImageClick({ id: 2, media_type: 'movie' });
    state.component.closeModal();
    assert.equal(state.trailerRequests[1].unsubscribed, true);
    state.trailerRequests[1].respond({ results: [trailerVideo('late')] });
    assert.equal(state.sharedDialog.selectedVideoId, null);
    assert.equal(state.scrollLocks, 1);
  });

  await test('changing category cancels a pending trailer', t => {
    const state = createTrailersComponent(t);
    state.component.onImageClick({ id: 1, media_type: 'tv' });
    state.component.switchTo('this-week');
    assert.equal(state.trailerRequests[0].unsubscribed, true);
    state.listRequests[0].respond({ results: [{ id: 2 }] });
    state.trailerRequests[0].respond({ results: [trailerVideo('late')] });
    assert.equal(state.sharedDialog.selectedVideoId, null);
    assert.equal(state.scrollLocks, 0);
    assert.deepEqual(state.component.newData(), [{ id: 2, media_type: 'movie' }]);
  });

  await test('category and trailer requests recover after HTTP errors', t => {
    t.mock.method(console, 'error', () => {});
    const state = createTrailersComponent(t);
    state.component.ngOnInit();
    state.listRequests[0].fail(new Error('List unavailable'));
    state.component.switchTo('on-tv');
    state.listRequests[1].respond({ results: [{ id: 2 }] });
    state.component.onImageClick({ id: 2, media_type: 'tv' });
    state.trailerRequests[0].fail(new Error('Trailer unavailable'));
    state.component.onImageClick({ id: 3, media_type: 'movie' });
    state.trailerRequests[1].respond({ results: [trailerVideo('recovered')] });
    assert.deepEqual(state.component.newData(), [{ id: 2, media_type: 'tv' }]);
    assert.equal(state.sharedDialog.selectedVideoId, 'recovered');
    assert.equal(state.scrollLocks, 1);
  });

  await test('destroying trailers cancels pending list and video requests', t => {
    const state = createTrailersComponent(t);
    state.component.ngOnInit();
    state.component.onImageClick({ id: 1, media_type: 'movie' });
    TestBed.resetTestingModule();
    assert.equal(state.listRequests[0].unsubscribed, true);
    assert.equal(state.trailerRequests[0].unsubscribed, true);
    state.listRequests[0].respond({ results: [{ id: 2 }] });
    state.trailerRequests[0].respond({ results: [trailerVideo('late')] });
    assert.deepEqual(state.component.newData(), []);
    assert.equal(state.sharedDialog.selectedVideoId, null);
    assert.equal(state.scrollLocks, 0);
  });

  for (const [name, values] of [
    ['unset', [['', ''], ['', '']]],
    ['scrollable', [['auto', ''], ['scroll', '']]],
    ['already locked', [['hidden', 'important'], ['hidden', 'important']]],
    ['mixed priorities', [['clip', 'important'], ['auto', '']]],
  ]) {
    await test('trailer modal restores ' + name + ' overflow after repeated opens', t => {
      const state = createTrailersComponent(t);
      const style = state.document.body.style;
      const properties = ['overflow-x', 'overflow-y'];
      properties.forEach((property, index) => {
        const [value, priority] = values[index];
        if (value) style.setProperty(property, value, priority);
      });
      for (const id of [1, 2]) {
        state.component.onImageClick({ id, media_type: 'movie' });
        state.trailerRequests.at(-1).respond({ results: [trailerVideo('video-' + id)] });
      }
      assert.equal(state.dialog.open, true);
      assert.equal(state.dialog.showModal.mock.calls.length, 2);
      for (const property of properties) {
        assert.equal(style.getPropertyValue(property), 'hidden');
        assert.equal(style.getPropertyPriority(property), 'important');
      }
      state.component.closeModal();
      assert.equal(state.dialog.open, false);
      assert.equal(state.dialog.close.mock.calls.length, 2);
      properties.forEach((property, index) => {
        assert.equal(style.getPropertyValue(property), values[index][0]);
        assert.equal(style.getPropertyPriority(property), values[index][1]);
      });
    });
  }

  await test('destroying an open trailer modal restores overflow and closes the dialog', t => {
    const state = createTrailersComponent(t);
    const style = state.document.body.style;
    style.setProperty('overflow-y', 'scroll', 'important');
    state.component.ngOnInit();
    state.component.onImageClick({ id: 1, media_type: 'movie' });
    state.trailerRequests[0].respond({ results: [trailerVideo('opened')] });
    TestBed.resetTestingModule();
    assert.equal(state.dialog.open, false);
    assert.equal(state.sharedDialog.selectedVideoId, null);
    assert.equal(style.getPropertyValue('overflow-x'), '');
    assert.equal(style.getPropertyValue('overflow-y'), 'scroll');
    assert.equal(style.getPropertyPriority('overflow-y'), 'important');
    assert.equal(state.listRequests[0].unsubscribed, true);
    state.listRequests[0].respond({ results: [{ id: 2 }] });
    assert.equal(state.dialog.open, false);
    assert.equal(state.sharedDialog.selectedVideoId, null);
  });

  await test('closing without a scroll lock leaves page styles unchanged', t => {
    const state = createTrailersComponent(t);
    const style = state.document.body.style;
    style.setProperty('overflow-y', 'auto', 'important');
    state.component.closeModal();
    assert.equal(style.getPropertyValue('overflow-y'), 'auto');
    state.component.onImageClick({ id: 1, media_type: 'movie' });
    state.trailerRequests[0].respond({ results: [trailerVideo('opened')] });
    state.component.closeModal();
    style.setProperty('overflow-y', 'scroll', 'important');
    state.component.closeModal();
    TestBed.resetTestingModule();
    assert.equal(style.getPropertyValue('overflow-y'), 'scroll');
    assert.equal(style.getPropertyPriority('overflow-y'), 'important');
  });

  await test('trailer modal does not inspect or change neighboring component styles', t => {
    const state = createTrailersComponent(t);
    state.component.onImageClick({ id: 1, media_type: 'movie' });
    state.trailerRequests[0].respond({ results: [trailerVideo('opened')] });
    state.component.closeModal();
    TestBed.resetTestingModule();
    assert.equal(state.document.querySelectorAll.mock.calls.length, 0);
    assert.deepEqual(state.siblingStyles, [{ zIndex: '7' }, { zIndex: 'auto' }]);
  });

  for (const [name, results, expectedKey] of [
    ['official trailer', [
      trailerVideo('clip', { type: 'Clip', official: true }),
      trailerVideo('teaser', { type: 'Teaser', official: true }),
      trailerVideo('other-trailer'),
      trailerVideo('official-trailer', { official: true }),
    ], 'official-trailer'],
    ['other trailer before official teaser', [
      trailerVideo('official-teaser', { type: 'Teaser', official: true }),
      trailerVideo('other-trailer'),
    ], 'other-trailer'],
    ['teaser fallback', [
      trailerVideo('featurette', { type: 'Featurette' }),
      trailerVideo('teaser', { type: 'Teaser' }),
    ], 'teaser'],
    ['valid YouTube key', [
      trailerVideo('other-site', { site: 'Vimeo', official: true }),
      trailerVideo('   ', { official: true }),
      trailerVideo(null, { official: true }),
      trailerVideo('  usable-key  '),
    ], 'usable-key'],
    ['stable order within a priority', [
      trailerVideo('first', { official: true }),
      trailerVideo('second', { official: true }),
    ], 'first'],
  ]) {
    await test('trailer selection uses ' + name, t => {
      const state = createTrailersComponent(t);
      const snapshot = structuredClone(results);
      Object.freeze(results);
      results.forEach(Object.freeze);
      state.component.onImageClick({ id: 1, media_type: 'movie', title: 'Example' });
      state.trailerRequests[0].respond({ results });
      assert.equal(state.sharedDialog.selectedVideoId, expectedKey);
      assert.equal(state.dialog.open, true);
      assert.equal(state.component.trailerMessage(), '');
      assert.deepEqual(results, snapshot);
    });
  }

  await test('unsupported videos show an availability message without opening a modal', t => {
    const state = createTrailersComponent(t);
    const origin = focusTarget(t, state.document);
    state.document.activeElement = origin;
    state.component.onImageClick({ id: 1, media_type: 'movie', title: 'Example' }, origin);
    assert.match(state.component.trailerMessage(), /Loading trailer for Example/);
    state.trailerRequests[0].respond({ results: [
      trailerVideo('featurette', { type: 'Featurette' }),
      trailerVideo('clip', { type: 'Clip' }),
      trailerVideo('teaser', { type: 'Teaser', site: 'Vimeo' }),
      trailerVideo('untyped', { type: undefined }),
      trailerVideo(''),
    ] });
    assert.equal(state.component.trailerMessage(), 'No trailer is available for Example.');
    assert.equal(state.sharedDialog.selectedVideoId, null);
    assert.equal(state.dialog.showModal.mock.calls.length, 0);
    assert.equal(state.scrollLocks, 0);
    assert.equal(origin.focus.mock.calls.length, 0);
    assert.equal(state.document.activeElement, origin);
  });

  await test('trailer HTTP errors show a message and allow another selection', t => {
    t.mock.method(console, 'error', () => {});
    const state = createTrailersComponent(t);
    state.component.onImageClick({ id: 1, media_type: 'movie', title: 'Unavailable' });
    state.trailerRequests[0].fail(new Error('Offline'));
    assert.match(state.component.trailerMessage(), /Could not load the trailer for Unavailable/);
    assert.equal(state.dialog.open, false);
    state.component.onImageClick({ id: 2, media_type: 'tv', name: 'Available' });
    state.trailerRequests[1].respond({ results: [trailerVideo('recovered')] });
    assert.equal(state.sharedDialog.selectedVideoId, 'recovered');
    assert.equal(state.component.trailerMessage(), '');
    assert.equal(state.sharedDialog.dialogLabel(), 'Trailer for Available');
  });

  await test('async opening focuses close and closing returns focus to the clicked card', t => {
    const state = createTrailersComponent(t);
    const origin = focusTarget(t, state.document);
    const anotherControl = focusTarget(t, state.document);
    state.component.onImageClick({ id: 1, media_type: 'movie', title: 'Example' }, origin);
    state.document.activeElement = anotherControl;
    state.trailerRequests[0].respond({ results: [trailerVideo('selected')] });
    assert.equal(state.document.activeElement, state.closeButton);
    assert.equal(state.sharedDialog.dialogLabel(), 'Trailer for Example');
    assert.deepEqual(state.closeButton.focus.mock.calls[0].arguments, [{ preventScroll: true }]);
    state.component.closeModal();
    state.component.closeModal();
    assert.equal(state.document.activeElement, origin);
    assert.equal(origin.focus.mock.calls.length, 1);
    assert.equal(state.activeCategory.focus.mock.calls.length, 0);
  });

  for (const unavailableOrigin of ['removed', 'unfocusable']) {
    await test('closing returns focus to the active category if the card is ' + unavailableOrigin, t => {
      const state = createTrailersComponent(t);
      const origin = focusTarget(t, state.document);
      state.component.onImageClick({ id: 1, media_type: 'movie' }, origin);
      state.trailerRequests[0].respond({ results: [trailerVideo('selected')] });
      if (unavailableOrigin === 'removed') origin.isConnected = false;
      else origin.focus = t.mock.fn(() => {});
      state.component.closeModal();
      assert.equal(state.document.activeElement, state.activeCategory);
      assert.equal(state.activeCategory.focus.mock.calls.length, 1);
    });
  }

  await test('destroying a trailer dialog does not manually restore focus to the old page', t => {
    const state = createTrailersComponent(t);
    const origin = focusTarget(t, state.document);
    state.component.onImageClick({ id: 1, media_type: 'movie' }, origin);
    state.trailerRequests[0].respond({ results: [trailerVideo('selected')] });
    TestBed.resetTestingModule();
    assert.equal(state.dialog.open, false);
    assert.equal(origin.focus.mock.calls.length, 0);
    assert.equal(state.activeCategory.focus.mock.calls.length, 0);
  });

  await test('a stale native close event does not cancel the next trailer request', t => {
    const state = createTrailersComponent(t);
    state.component.onImageClick({ id: 1, media_type: 'movie', title: 'First' });
    state.trailerRequests[0].respond({ results: [trailerVideo('first')] });
    state.component.closeModal();
    state.component.onImageClick({ id: 2, media_type: 'movie', title: 'Second' });
    state.sharedDialog.onNativeClose();
    assert.equal(state.trailerRequests[1].unsubscribed, false);
    assert.match(state.component.trailerMessage(), /Loading trailer for Second/);
    state.trailerRequests[1].respond({ results: [trailerVideo('second')] });
    state.sharedDialog.onNativeClose();
    assert.equal(state.dialog.open, true);
    assert.equal(state.sharedDialog.selectedVideoId, 'second');
  });

  await test('native dialog close cleans up the player, focus and scroll lock', t => {
    const state = createTrailersComponent(t);
    const origin = focusTarget(t, state.document);
    state.component.onImageClick({ id: 1, media_type: 'movie' }, origin);
    state.trailerRequests[0].respond({ results: [trailerVideo('selected')] });
    state.dialog.open = false;
    state.sharedDialog.onNativeClose();
    assert.equal(state.sharedDialog.selectedVideoId, null);
    assert.equal(state.document.activeElement, origin);
    assert.equal(state.document.body.style.getPropertyValue('overflow-y'), '');
  });

  await test('failed dialog opening leaves scroll unlocked and allows retry', t => {
    t.mock.method(console, 'error', () => {});
    const state = createTrailersComponent(t);
    const showModal = t.mock.method(state.dialog, 'showModal', () => {
      throw new Error('Dialog unavailable');
    });
    state.component.onImageClick({ id: 1, media_type: 'movie', title: 'Example' });
    state.trailerRequests[0].respond({ results: [trailerVideo('selected')] });
    assert.equal(state.sharedDialog.selectedVideoId, null);
    assert.equal(state.scrollLocks, 0);
    assert.match(state.component.trailerMessage(), /Could not open the trailer for Example/);
    showModal.mock.restore();
    state.component.onImageClick({ id: 1, media_type: 'movie', title: 'Example' });
    state.trailerRequests[1].respond({ results: [trailerVideo('retry')] });
    assert.equal(state.dialog.open, true);
    assert.equal(state.sharedDialog.selectedVideoId, 'retry');
  });

  await test('cancelled trailer responses cannot replace current status messages', t => {
    const state = createTrailersComponent(t);
    state.component.onImageClick({ id: 1, media_type: 'movie', title: 'First' });
    state.component.onImageClick({ id: 2, media_type: 'movie', title: 'Second' });
    state.trailerRequests[0].fail(new Error('Stale failure'));
    assert.match(state.component.trailerMessage(), /Loading trailer for Second/);
    state.trailerRequests[1].respond({ results: [] });
    assert.equal(state.component.trailerMessage(), 'No trailer is available for Second.');
    state.component.switchTo('on-tv');
    assert.equal(state.component.trailerMessage(), '');
    state.component.onImageClick({ id: 3, media_type: 'tv', name: 'Third' });
    state.component.closeModal();
    state.trailerRequests[2].respond({ results: [trailerVideo('cancelled')] });
    assert.equal(state.component.trailerMessage(), '');
    assert.equal(state.dialog.open, false);
  });

  for (const initialType of ['movie', 'tv']) {
    await test(initialType + ' community review operations use the correct media route', t => {
      TestBed.resetTestingModule();
      const url = new BehaviorSubject([{ path: initialType }, { path: '42' }]);
      const calls = [];
      const reviewPage = { reviews: [], page: 1, pages: 1, hasOwnReview: false };
      const http = {
        get(path) { calls.push(['GET', path]); return of(path.endsWith('/rating') ? { score: 0 } : reviewPage); },
        post(path, body) { calls.push(['POST', path, body]); return of({ id: 1 }); },
        patch(path, body) { calls.push(['PATCH', path, body]); return of(null); },
        put(path, body) { calls.push(['PUT', path, body]); return of({ score: body.score }); },
        delete(path) { calls.push(['DELETE', path]); return of({ score: null }); },
      };
      TestBed.configureTestingModule({
        providers: [
          { provide: DOCUMENT, useValue: { body: {}, defaultView: null } },
          { provide: TestComponentRenderer, useValue: { removeAllRootElements() {} } },
          { provide: ActivatedRoute, useValue: { url } },
          { provide: HttpClient, useValue: http },
        ],
      });
      const session = TestBed.inject(app.SessionState);
      session.email.set('test@example.invalid');
      const component = TestBed.runInInjectionContext(() => new app.CinemaReviewsComponent());
      const subscription = component.reviews$.subscribe();
      t.after(() => { subscription.unsubscribe(); TestBed.resetTestingModule(); });
      TestBed.flushEffects();
      const exercise = type => {
        const base = '/api/' + (type === 'movie' ? 'movies' : 'tv') + '/42';
        assert.ok(calls.some(([method, path]) => method === 'GET' && path === base + '/reviews'));
        assert.ok(calls.some(([method, path]) => method === 'GET' && path === base + '/rating'));
        component.draft.set('Example review');
        component.publish();
        component.change(1, 'Edited review');
        component.rate(7);
        component.rate(null);
        assert.ok(calls.some(([method, path]) => method === 'POST' && path === base + '/reviews'));
        assert.ok(calls.some(([method, path]) => method === 'PATCH' && path === base + '/reviews/1'));
        assert.ok(calls.some(([method, path]) => method === 'PUT' && path === base + '/rating'));
        assert.ok(calls.some(([method, path]) => method === 'DELETE' && path === base + '/rating'));
        assert.equal(component.titleLabel(), type === 'tv' ? 'series' : 'movie');
      };
      exercise(initialType);
      calls.length = 0;
      const next = initialType === 'movie' ? 'tv' : 'movie';
      url.next([{ path: next }, { path: '42' }]);
      TestBed.flushEffects();
      exercise(next);
      assert.ok(calls.every(([, path]) => path.startsWith('/api/' + (next === 'movie' ? 'movies' : 'tv') + '/42/')));
    });
  }

  TestBed.resetTestingModule();
} finally {
  await rm(folder, { recursive: true, force: true });
}
