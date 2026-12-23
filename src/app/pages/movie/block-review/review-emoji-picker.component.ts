import { ChangeDetectionStrategy, Component, input } from '@angular/core';

@Component({
  selector: 'app-review-emoji-picker',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <details #picker>
      <summary class="w-fit cursor-pointer text-sm font-semibold text-blue-600">Add emoji</summary>
      <div class="mt-1 flex flex-wrap gap-1" role="group" aria-label="Review emojis">
        @for (emoji of emojis; track emoji) {
          <button type="button" class="rounded p-1 text-xl hover:bg-blue-50" [disabled]="disabled()"
            (click)="insert(emoji, picker)">{{ emoji }}</button>
        }
      </div>
    </details>
  `,
})
export class ReviewEmojiPickerComponent {
  readonly editor = input.required<HTMLTextAreaElement>();
  readonly disabled = input(false);
  readonly emojis = ['😀', '😂', '😍', '😢', '😱', '🤔', '👏', '👍', '👎', '❤️', '🎬', '🍿'];

  insert(emoji: string, picker: HTMLDetailsElement): void {
    const field = this.editor();
    const start = field.selectionStart;
    const end = field.selectionEnd;
    if (this.disabled() || field.value.length - (end - start) + emoji.length > field.maxLength) return;

    field.setRangeText(emoji, start, end, 'end');
    field.dispatchEvent(new Event('input', { bubbles: true }));
    picker.open = false;
    field.focus();
  }
}
