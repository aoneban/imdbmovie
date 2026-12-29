import {
  Component,
  ChangeDetectorRef,
  DestroyRef,
  ElementRef,
  EventEmitter,
  Output,
  ViewChild,
  inject,
  signal,
} from '@angular/core';
import { CommonModule, DOCUMENT } from '@angular/common';
import { NavigationStart, Router } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { YouTubePlayerModule } from '@angular/youtube-player';

@Component({
  selector: 'app-trailer-dialog',
  imports: [CommonModule, YouTubePlayerModule],
  template: `
    <dialog
      #trailerDialog
      class="modal-overlay"
      [attr.aria-label]="dialogLabel()"
      (click)="onBackdropClick($event)"
      (cancel)="onCancel($event)"
      (close)="onNativeClose()">
      <div class="modal-content" (click)="$event.stopPropagation()">
        <button
          #trailerCloseButton
          type="button"
          class="trailer-modal-close"
          aria-label="Close trailer"
          autofocus
          (click)="close()">
          &times;
        </button>
        <youtube-player
          *ngIf="selectedVideoId"
          [videoId]="selectedVideoId"
          [playerVars]="playerVars"></youtube-player>
      </div>
    </dialog>
  `,
})
export class TrailerDialogComponent {
  @ViewChild('trailerDialog', { static: true })
  private trailerDialog?: ElementRef<HTMLDialogElement>;
  @ViewChild('trailerCloseButton', { static: true })
  private trailerCloseButton?: ElementRef<HTMLButtonElement>;
  @Output() readonly closed = new EventEmitter<void>();

  private readonly document = inject(DOCUMENT);
  private readonly changeDetectorRef = inject(ChangeDetectorRef);
  private readonly destroyRef = inject(DestroyRef);
  private readonly router = inject(Router, { optional: true });
  private restoreScroll: (() => void) | null = null;
  private origin: HTMLElement | null = null;
  private fallback: (() => HTMLElement | null) | null = null;
  private destroying = false;
  readonly dialogLabel = signal('Trailer player');
  readonly playerVars: YT.PlayerVars = { autoplay: 0 };
  selectedVideoId: string | null = null;

  constructor() {
    this.destroyRef.onDestroy(() => {
      this.destroying = true;
      this.close(false);
    });
    this.router?.events
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(event => {
        if (event instanceof NavigationStart) this.close(false);
      });
  }

  open(
    videoId: string,
    label: string,
    origin: HTMLElement | null = null,
    fallback: (() => HTMLElement | null) | null = null
  ): boolean {
    this.close(false);
    const dialog = this.trailerDialog?.nativeElement;
    if (this.destroying || !dialog || !videoId.trim()) return false;
    this.selectedVideoId = videoId.trim();
    this.dialogLabel.set(label);
    this.origin = origin;
    this.fallback = fallback;
    try {
      this.changeDetectorRef.detectChanges();
      dialog.showModal();
      this.stopScrolling();
      this.trailerCloseButton?.nativeElement.focus({ preventScroll: true });
      return true;
    } catch (error) {
      console.error('Error opening trailer:', error);
      this.close(false);
      return false;
    }
  }

  private stopScrolling(): void {
    if (this.restoreScroll) return;
    const style = this.document.body.style;
    const previousOverflow = ['overflow-x', 'overflow-y'].map(property => ({
      property,
      value: style.getPropertyValue(property),
      priority: style.getPropertyPriority(property),
    }));
    this.restoreScroll = () => {
      for (const { property, value, priority } of previousOverflow) {
        if (value) style.setProperty(property, value, priority);
        else style.removeProperty(property);
      }
    };
    style.setProperty('overflow', 'hidden', 'important');
  }

  onBackdropClick(event: MouseEvent): void {
    if (event.target === event.currentTarget) this.close();
  }

  onCancel(event: Event): void {
    event.preventDefault();
    this.close();
  }

  onNativeClose(): void {
    // A queued close event from an earlier opening must not close a new player.
    if (
      !this.trailerDialog?.nativeElement.open &&
      this.selectedVideoId !== null
    ) {
      this.close();
    }
  }

  close(returnFocus = true): void {
    const dialog = this.trailerDialog?.nativeElement;
    const wasOpen = dialog?.open || this.selectedVideoId !== null;
    const origin = this.origin;
    const fallback = this.fallback;
    this.origin = null;
    this.fallback = null;
    this.selectedVideoId = null;
    this.dialogLabel.set('Trailer player');
    if (dialog?.open) dialog.close();
    const restoreScroll = this.restoreScroll;
    this.restoreScroll = null;
    restoreScroll?.();
    if (!wasOpen) return;
    // Remove the player immediately; Angular also destroys it during teardown.
    if (!this.destroying) this.changeDetectorRef.detectChanges();
    if (returnFocus) {
      if (origin?.isConnected) origin.focus({ preventScroll: true });
      if (!origin || this.document.activeElement !== origin) {
        const target = fallback?.();
        if (target?.isConnected) target.focus({ preventScroll: true });
      }
    }
    this.closed.emit();
  }
}
