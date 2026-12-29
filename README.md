# Angular Cinema

Angular Cinema is a personal Angular application for exploring films, TV series, and people using The Movie Database (TMDB), with an integrated serverless backend.

**[Try the live demo](https://allscreen.netlify.app/main)** · [Open a film directly](https://allscreen.netlify.app/movie/1003596)

[![Angular Cinema catalogue](public/movie.jpg)](https://allscreen.netlify.app/main)

## What to try

- Browse trending titles, search the catalogue, and open a film or series.
- Follow a title to its overview, cast, and TMDB reviews. Detail pages support direct navigation and refresh.
- Explore the Popular, Streaming, On TV and In Theatres trailer categories. Open a YouTube trailer in an accessible dialog from the homepage or a movie or TV series detail page.
- Open the popular people list and use **Load more** to fetch the next page.
- On the live demo, use registration and sign-in, and add your own reviews and ratings for movies and TV series.

One paginated catalogue component serves eight categories through Angular route data. The frontend uses Angular 19, TypeScript, RxJS, Signals, Angular Router, and Tailwind CSS/SCSS.

**AI workflow:** AI-assisted development (OpenAI Codex, Claude Code), practical application of Spec-Driven Development (SDD).

The movie and TV trailer feature was developed following SDD, from specification and acceptance criteria to implementation, automated regression tests and browser acceptance checks.

## Architecture

**Data flow:** Angular → same-origin REST API → Cloudflare Worker → D1 (SQL) / TMDB.

As part of this personal project, I worked on the serverless backend using TypeScript, Cloudflare Workers and D1, with AI-assisted development. The backend provides REST endpoints, authentication, and persistent user reviews and ratings for movies and TV series. The Worker also proxies TMDB requests server-side, keeping the API credentials out of the browser.

This repository contains the frontend only. The deployed demo uses the separately hosted API; its backend source, deployment configuration and secrets remain private.

## Run the frontend locally

Use Node.js 22.x and npm:

```bash
git clone https://github.com/aoneban/imdbmovie.git
cd imdbmovie
npm ci
npm start
```

Open [localhost:4200](http://localhost:4200). The development proxy in `proxy.conf.json` expects a compatible API on `http://127.0.0.1:8787`. The API is not included here; live catalogue data, authentication, user reviews and ratings require it. You can try those features in the [live demo](https://allscreen.netlify.app/main).

## Checks

```bash
npm test
npm run build
```

The regression suite covers direct navigation to detail routes, recovery after API errors, popular-people pagination, trailer category switching and cancellation, trailer selection, dialog focus management and scroll restoration. The tests use mocks rather than the live API.
