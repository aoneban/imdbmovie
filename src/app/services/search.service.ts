import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { MovieSearchResponse } from '../interfaces/interface';

@Injectable({
  providedIn: 'root'
})
export class SearchService {
  constructor(private http: HttpClient) { }

  getDataSearch<T>(linkOne: string, linkTwo: string, text: string, page: number): Observable<T> {
    return this.http.get<T>(
      `${linkOne}${encodeURIComponent(text)}${linkTwo}${page}`);
  }
}
