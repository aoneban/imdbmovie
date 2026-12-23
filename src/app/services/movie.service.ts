import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { TMDB } from '../config/tmdb.config';
import { ImagesResponse } from '../interfaces/interface';

@Injectable({
  providedIn: 'root',
})
export class MovieService {

  constructor(private http: HttpClient) {}

  getDataMovie<T>(apiStart: string, apiEnd: string, id: number): Observable<T> {
    if (apiStart === TMDB.apiBaseMovie && apiEnd === TMDB.apiLanguage) {
      return this.http.get<T>(`/api/movies/${id}`);
    }
    return this.http.get<T>(
      `${apiStart}${id}${apiEnd}`);
  }

  getDataImage(apiStart: string, id: number): Observable<ImagesResponse> {
    return this.http.get<ImagesResponse>(
      `${apiStart}${id}/images`);
  }
}
