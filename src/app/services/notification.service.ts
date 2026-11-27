import { Injectable, signal } from '@angular/core';

export type ToastType = 'success' | 'error' | 'warning' | 'info';

export interface ToastMessage {
  id: number;
  type: ToastType;
  title: string;
  detail?: string;
}

@Injectable({
  providedIn: 'root',
})
export class NotificationService {
  private readonly messagesSignal = signal<ToastMessage[]>([]);
  private nextId = 1;

  readonly messages = this.messagesSignal.asReadonly();

  show(type: ToastType, title: string, detail?: string, durationMs = 4200): void {
    const id = this.nextId++;
    const item: ToastMessage = { id, type, title, detail };
    this.messagesSignal.update((current) => [...current.slice(-3), item]);

    if (typeof window !== 'undefined' && durationMs > 0) {
      window.setTimeout(() => {
        this.dismiss(id);
      }, durationMs);
    }
  }

  success(title: string, detail?: string): void {
    this.show('success', title, detail);
  }

  error(title: string, detail?: string): void {
    this.show('error', title, detail, 5500);
  }

  warning(title: string, detail?: string): void {
    this.show('warning', title, detail, 5000);
  }

  info(title: string, detail?: string): void {
    this.show('info', title, detail);
  }

  dismiss(id: number): void {
    this.messagesSignal.update((current) => current.filter((item) => item.id !== id));
  }
}
