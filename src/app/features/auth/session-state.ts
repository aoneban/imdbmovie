import { Injectable, signal } from '@angular/core';

@Injectable({ providedIn: 'root' })
export class SessionState {
  readonly email = signal<string | null>(null);
}
