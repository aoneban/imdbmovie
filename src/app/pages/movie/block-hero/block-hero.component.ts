import { Component, input, Input, output } from '@angular/core';
import { RouterModule } from '@angular/router';
import { CommonModule } from '@angular/common';
import { DetailsTrailerComponent } from '../../../features/trailers/details-trailer.component';
import { TrailerMediaIdentity } from '../../../features/trailers/trailer-media-identity';
import { RatingComponent } from './rating/rating.component';
import { CrewMember, Genre, SingleMovie } from '../../../interfaces/interface';

@Component({
  selector: 'app-hero-block',
  imports: [RouterModule, CommonModule, RatingComponent, DetailsTrailerComponent],
  template: `
    <div class="inner__content new__index">
      <div
        [ngStyle]="{ 'background-image': backgroundImage() }"
        class="background-movie">
        <div class="background-shadow"></div>
        <div
          class="relative mx-auto flex max-w-screen-xl flex-col items-start gap-6 px-4 py-6 sm:px-6 md:flex-row lg:gap-8 lg:px-8">
          <img
            decoding="auto"
            *ngIf="!loadedImages().has(movieData()!.id)"
            class="w-40 shrink-0 aspect-[2/3] rounded-lg bg-gray-800 sm:w-48 lg:w-64"
            src="/placeholder.svg"
            alt="placeholder" />
          <img
            decoding="auto"
            class="w-40 shrink-0 aspect-[2/3] rounded-lg object-cover transition-opacity duration-700 sm:w-48 lg:w-64"
            (load)="onLoad()"
            [class.hidden]="!loadedImages().has(movieData()!.id)"
            [src]="url + (movieData()?.poster_path || '')"
            [alt]="movieData()?.title || ''" />
          <div class="min-w-0 flex-1 [overflow-wrap:anywhere]">
            <h1
              class="text-2xl sm:text-3xl lg:text-4xl font-bold text-white-900 mb-1">
              {{ movieData()?.title || movieData()?.name }} ({{
                movieData()?.release_date?.slice(0, 4)
                  ? movieData()?.release_date?.slice(0, 4)
                  : movieData()?.first_air_date?.slice(0, 4)
              }})
            </h1>
            <p class="text-gray-300 mb-3">
              {{
                movieData()?.release_date
                  ? formatDate(movieData()?.release_date)
                  : formatDate(movieData()?.first_air_date)
              }}
              ● {{ getGenres(movieData()?.genres) }} ●
              {{ minutesToTime(movieData()?.runtime) }}
            </p>

            <div class="rating-block flex items-center mb-3">
              <!--Rating component start-->
              <app-rating [rat]="movieData()"></app-rating>
              <!--Rating component end-->
              <div class="rating-name ml-2 mr-4 relative bottom-[5px]">
                <p>IMDB</p>
              </div>
            </div>

            <h3 class="italic text-gray-300">
              {{ movieData()?.tagline }}
            </h3>

            <div>
              <app-details-trailer
                [identity]="trailerIdentity()"
                [title]="movieData()?.title || movieData()?.name || 'Untitled'" />
            </div>

            <h4 class="text-xl text-white-900 mb-2 mt-2">Overview</h4>
            <p>
              {{
                movieData()?.overview
                  ? movieData()?.overview
                  : 'Description will be added soon...'
              }}
            </p>
            <div class="flex flex-wrap mt-6 gap-x-8 gap-y-4">
              @for (worker of movieCrew(); track worker.credit_id) {
                <div class="min-w-0 max-w-full">
                  <a
                    [routerLink]="['/persons', worker.id]"
                    class="font-bold text-md underline duration-300 easy hover:text-gray-300"
                    >{{ worker.name }}</a
                  >
                  <p>{{ worker.job }}</p>
                </div>
              }
            </div>
          </div>
        </div>
      </div>
    </div>
  `,
  styles: ``,
})
export class HeroBlockComponent {
  trailerIdentity = input<TrailerMediaIdentity | null>(null);
  movieData = input<SingleMovie | undefined>();
  backgroundImage = input();
  movieCrew = input<CrewMember[] | undefined>(undefined);
  loadMoreClick = output<void>();
  loadedImages = input<Set<number>>(new Set());
  @Input() url: string | undefined;

  onLoad(): void {
    this.loadMoreClick.emit();
  }

  getGenres(item: Genre[] | undefined): string[] | string {
    if (item) {
      const genres = item.map(el => ' ' + el.name);
      return genres;
    } else {
      return 'Genres Unknown';
    }
  }

  minutesToTime(totalMinutes: number | undefined): string {
    if (totalMinutes) {
      const hours = Math.floor(totalMinutes / 60);
      const minutes = totalMinutes % 60;
      const hh = hours.toString().padStart(2, '0');
      const mm = minutes.toString().padStart(2, '0');
      return `${hh}h ${mm}m`;
    } else {
      return 'Time unknown';
    }
  }

  formatDate(dateStr: string | undefined): string {
    if (dateStr) {
      const [year, month, day] = dateStr.split('-');
      return `${day}/${month}/${year}`;
    } else {
      return 'Date unknown';
    }
  }
}
