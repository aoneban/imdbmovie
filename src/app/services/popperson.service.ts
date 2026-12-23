import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { ApiResponsePerson } from '../interfaces/interface';

@Injectable({
  providedIn: 'root',
})
export class PopPersonService {
  constructor(private http: HttpClient) {}

  getDataPopularPerson(apiUrl: string, page: number = 1): Observable<ApiResponsePerson> {
    return this.http.get<ApiResponsePerson>(
      `${apiUrl}${page}`);
  }
}
