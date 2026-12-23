import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { ApiResponse } from '../interfaces/interface';

@Injectable({
  providedIn: 'root'
})
export class MoviesService {

  constructor(private http: HttpClient) {}

  getDataMovies(url: string, page: number = 1): Observable<ApiResponse> {
      return this.http.get<ApiResponse>(
        `${url}${page}`);
    }
}
