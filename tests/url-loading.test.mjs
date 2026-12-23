import assert from 'node:assert/strict';
import { test } from 'node:test';
import { mkdir, mkdtemp, rm } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { build } from 'esbuild';
import 'zone.js/node';
import '@angular/compiler';
import { ChangeDetectorRef } from '@angular/core';
import { TestBed, TestComponentRenderer } from '@angular/core/testing';
import {
  BrowserDynamicTestingModule,
  platformBrowserDynamicTesting,
} from '@angular/platform-browser-dynamic/testing';
import { DOCUMENT } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { ActivatedRoute, convertToParamMap } from '@angular/router';
import { BehaviorSubject, Observable, of, throwError } from 'rxjs';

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
        "export { MovieStoreService } from './src/app/services/movie-store.service';",
        "export { MediaTypeService } from './src/app/services/media-type.service';",
        "export { PopularPersonsComponent } from './src/app/pages/main/shared/popularpersons/popularpersons.component';",
        "export { PagePersonsComponent } from './src/app/pages/page-persons/page-persons.component';",
        "export { PopPersonService } from './src/app/services/popperson.service';",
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

  function createTrailersComponent(t) {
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
    const closeButton = focusTarget(t, testDocument);
    const activeCategory = focusTarget(t, testDocument);
    t.after(() => TestBed.resetTestingModule());
    TestBed.configureTestingModule({
      providers: [
        { provide: DOCUMENT, useValue: testDocument },
        { provide: ChangeDetectorRef, useValue: { detectChanges() {} } },
        {
          provide: TestComponentRenderer,
          useValue: { removeAllRootElements() {} },
        },
      ],
    });
    const listRequests = [];
    const trailerRequests = [];
    function pendingRequest(requests) {
      return new Observable(subscriber => {
        const request = {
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
    component.trailerDialog = { nativeElement: dialog };
    component.trailerCloseButton = { nativeElement: closeButton };
    component.categoryButtons = {
      nativeElement: { querySelector: t.mock.fn(() => activeCategory) },
    };
    let scrollLocks = 0;
    const stopScrolling = component.stopScrolling.bind(component);
    component.stopScrolling = () => { scrollLocks++; stopScrolling(); };
    return {
      component, listRequests, trailerRequests, dialog, closeButton, activeCategory,
      document: testDocument, siblingStyles,
      get scrollLocks() { return scrollLocks; },
    };
  }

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
      assert.equal(state.component.selectedVideoId, expectedVideoId);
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
    assert.equal(state.component.selectedVideoId, null);
    assert.equal(state.scrollLocks, 1);
  });

  await test('changing category cancels a pending trailer', t => {
    const state = createTrailersComponent(t);
    state.component.onImageClick({ id: 1, media_type: 'tv' });
    state.component.switchTo('this-week');
    assert.equal(state.trailerRequests[0].unsubscribed, true);
    state.listRequests[0].respond({ results: [{ id: 2 }] });
    state.trailerRequests[0].respond({ results: [trailerVideo('late')] });
    assert.equal(state.component.selectedVideoId, null);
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
    assert.equal(state.component.selectedVideoId, 'recovered');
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
    assert.equal(state.component.selectedVideoId, null);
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
    assert.equal(state.component.selectedVideoId, null);
    assert.equal(style.getPropertyValue('overflow-x'), '');
    assert.equal(style.getPropertyValue('overflow-y'), 'scroll');
    assert.equal(style.getPropertyPriority('overflow-y'), 'important');
    assert.equal(state.listRequests[0].unsubscribed, true);
    state.listRequests[0].respond({ results: [{ id: 2 }] });
    assert.equal(state.dialog.open, false);
    assert.equal(state.component.selectedVideoId, null);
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
      assert.equal(state.component.selectedVideoId, expectedKey);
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
    assert.equal(state.component.selectedVideoId, null);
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
    assert.equal(state.component.selectedVideoId, 'recovered');
    assert.equal(state.component.trailerMessage(), '');
    assert.equal(state.component.dialogLabel(), 'Trailer for Available');
  });

  await test('async opening focuses close and closing returns focus to the clicked card', t => {
    const state = createTrailersComponent(t);
    const origin = focusTarget(t, state.document);
    const anotherControl = focusTarget(t, state.document);
    state.component.onImageClick({ id: 1, media_type: 'movie', title: 'Example' }, origin);
    state.document.activeElement = anotherControl;
    state.trailerRequests[0].respond({ results: [trailerVideo('selected')] });
    assert.equal(state.document.activeElement, state.closeButton);
    assert.equal(state.component.dialogLabel(), 'Trailer for Example');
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
    state.component.onDialogClosed();
    assert.equal(state.trailerRequests[1].unsubscribed, false);
    assert.match(state.component.trailerMessage(), /Loading trailer for Second/);
    state.trailerRequests[1].respond({ results: [trailerVideo('second')] });
    state.component.onDialogClosed();
    assert.equal(state.dialog.open, true);
    assert.equal(state.component.selectedVideoId, 'second');
  });

  await test('native dialog close cleans up the player, focus and scroll lock', t => {
    const state = createTrailersComponent(t);
    const origin = focusTarget(t, state.document);
    state.component.onImageClick({ id: 1, media_type: 'movie' }, origin);
    state.trailerRequests[0].respond({ results: [trailerVideo('selected')] });
    state.dialog.open = false;
    state.component.onDialogClosed();
    assert.equal(state.component.selectedVideoId, null);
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
    assert.equal(state.component.selectedVideoId, null);
    assert.equal(state.scrollLocks, 0);
    assert.match(state.component.trailerMessage(), /Could not open the trailer for Example/);
    showModal.mock.restore();
    state.component.onImageClick({ id: 1, media_type: 'movie', title: 'Example' });
    state.trailerRequests[1].respond({ results: [trailerVideo('retry')] });
    assert.equal(state.dialog.open, true);
    assert.equal(state.component.selectedVideoId, 'retry');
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
