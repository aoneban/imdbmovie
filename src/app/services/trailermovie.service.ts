import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { VideoResponse } from '../interfaces/interface';

@Injectable({
  providedIn: 'root',
})
export class TrailerMovieService {
  constructor(private http: HttpClient) {}

  getTrailersVideo(LinkOne: string, LinkTwo: string, id: number): Observable<VideoResponse> {
    return this.http.get<VideoResponse>(
      `${LinkOne}${id}${LinkTwo}`);
  }

}
