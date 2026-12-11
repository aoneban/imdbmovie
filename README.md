# Angular Cinema

Angular Cinema is a personal frontend project for exploring films, TV series, and people using The Movie Database (TMDB).

**[Try the live demo](https://allscreen.netlify.app/main)** ┬╖ [Open a film directly](https://allscreen.netlify.app/movie/1003596)

[![Angular Cinema catalogue](public/movie.jpg)](https://allscreen.netlify.app/main)

## What to try

- Browse trending titles, search the catalogue, and open a film or series.
- Follow a title to its overview, cast, and TMDB reviews. Detail pages have URLs you can open directly or refresh.
- Open the popular people list and use **Load more** to fetch the next page.

One paginated catalogue component serves eight categories through Angular route data. The frontend uses Angular 19, TypeScript, RxJS, Signals, Angular Router, and Tailwind CSS/SCSS.

## Run the frontend locally

Use Node.js 22.x and npm:

```bash
git clone https://github.com/aoneban/imdbmovie.git
cd imdbmovie
npm ci
```

Create `src/environments/environment.ts` with your own **TMDB API Read Access Token** (the bearer token, not the v3 API key):

```ts
export const environment = {
  production: false,
  imageBaseUrl: 'https://image.tmdb.org/t/p/w500',
  apiKey: 'YOUR_TMDB_READ_ACCESS_TOKEN',
};
```

The environment file is ignored by Git. Angular sends this token from the browser, so do not put unrelated server credentials in it.

```bash
npm start
```

Open [localhost:4200](http://localhost:4200).

## Checks

```bash
npm test
npm run build
```

The regression suite covers direct navigation to detail routes, recovery after an API error, and popular-people pagination.
