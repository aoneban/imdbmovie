import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { ApiResponse } from '../interfaces/interface';

@Injectable({
  providedIn: 'root',
})
export class TrendingService {
  constructor(private http: HttpClient) {}

  getTrendingDataMovies(apiUrl: string): Observable<ApiResponse> {
    return this.http.get<ApiResponse>(apiUrl);
  }
}
