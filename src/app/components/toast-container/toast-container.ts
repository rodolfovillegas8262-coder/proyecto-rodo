import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { NotificationService, ToastType } from '../../services/notification.service';

@Component({
  selector: 'app-toast-container',
  imports: [MatIconModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div
      class="fixed bottom-4 right-4 z-[60] flex flex-col gap-2 w-full max-w-sm pointer-events-none px-4 sm:px-0"
      aria-live="polite"
      aria-atomic="true"
    >
      @for (toast of notifications.messages(); track toast.id) {
        <div
          role="alert"
          [class]="
            'pointer-events-auto rounded-lg border px-4 py-3 shadow-lg flex items-start gap-3 transition-all ' +
            containerClasses(toast.type)
          "
        >
          <mat-icon class="shrink-0 mt-0.5 !text-[20px] !w-[20px] !h-[20px]">
            {{ iconName(toast.type) }}
          </mat-icon>

          <div class="min-w-0 flex-1">
            <p class="text-xs font-bold leading-snug">{{ toast.title }}</p>
            @if (toast.detail) {
              <p class="mt-0.5 text-xs opacity-90 leading-snug">{{ toast.detail }}</p>
            }
          </div>

          <button
            type="button"
            (click)="notifications.dismiss(toast.id)"
            aria-label="Cerrar notificación"
            class="shrink-0 p-1 rounded hover:bg-black/10 transition-colors cursor-pointer"
          >
            <mat-icon class="!text-[16px] !w-[16px] !h-[16px]">close</mat-icon>
          </button>
        </div>
      }
    </div>
  `,
})
export class ToastContainer {
  readonly notifications = inject(NotificationService);

  containerClasses(type: ToastType): string {
    switch (type) {
      case 'success':
        return 'bg-emerald-950 text-emerald-50 border-emerald-700';
      case 'error':
        return 'bg-red-950 text-red-50 border-red-700';
      case 'warning':
        return 'bg-amber-950 text-amber-50 border-amber-700';
      case 'info':
        return 'bg-[#0F2942] text-slate-50 border-slate-700';
    }
  }

  iconName(type: ToastType): string {
    switch (type) {
      case 'success':
        return 'check_circle';
      case 'error':
        return 'error';
      case 'warning':
        return 'warning';
      case 'info':
        return 'info';
    }
  }
}
