import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, shareReplay } from 'rxjs';
import { TMDB } from '../config/tmdb.config';
import { TrailerMediaIdentity } from '../features/trailers/trailer-media-identity';
import { VideoResponse } from '../interfaces/interface';

@Injectable({
  providedIn: 'root',
})
export class TrailerMovieService {
  constructor(private http: HttpClient) {}

  /** One English lookup for a validated identity; each call starts a fresh lookup. */
  getTrailersForMedia(identity: TrailerMediaIdentity): Observable<VideoResponse> {
    const apiUrl =
      identity.mediaType === 'movie' ? TMDB.apiBaseMovie : TMDB.apiBaseTV;
    return this.getTrailersVideo(apiUrl, '/videos?language=en-US', identity.id).pipe(
      // Share this activation without retaining a pending request after cancellation.
      shareReplay({ bufferSize: 1, refCount: true })
    );
  }

  getTrailersVideo(LinkOne: string, LinkTwo: string, id: number): Observable<VideoResponse> {
    return this.http.get<VideoResponse>(
      `${LinkOne}${id}${LinkTwo}`);
  }

}
