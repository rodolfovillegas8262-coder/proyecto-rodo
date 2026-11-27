import { CdkDrag, CdkDragDrop, CdkDropList, CdkDropListGroup } from '@angular/cdk/drag-drop';
import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { OrderCard } from './components/order-card/order-card';
import { OrderModal, OrderSaveEvent } from './components/order-modal/order-modal';
import { ToastContainer } from './components/toast-container/toast-container';
import {
  KANBAN_COLUMNS,
  ORDER_SHIFTS,
  OrderStage,
  ProductionOrder,
  WIP_LIMIT_IN_PROGRESS,
} from './models/production-order.model';
import { KanbanStore } from './state/kanban-store';

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-root',
  imports: [
    ReactiveFormsModule,
    MatIconModule,
    CdkDropListGroup,
    CdkDropList,
    CdkDrag,
    OrderCard,
    OrderModal,
    ToastContainer,
  ],
  templateUrl: './app.html',
  styleUrl: './app.css',
})
export class App {
  private readonly destroyRef = inject(DestroyRef);
  readonly store = inject(KanbanStore);

  readonly columns = KANBAN_COLUMNS;
  readonly shifts = ORDER_SHIFTS;
  readonly wipLimit = WIP_LIMIT_IN_PROGRESS;

  readonly lineControl = new FormControl<string>('ALL', { nonNullable: true });
  readonly shiftControl = new FormControl<string>('ALL', { nonNullable: true });
  readonly searchControl = new FormControl<string>('', { nonNullable: true });

  readonly modalOpen = signal<boolean>(false);
  readonly modalMode = signal<'create' | 'edit'>('create');
  readonly selectedOrder = signal<ProductionOrder | null>(null);

  constructor() {
    this.lineControl.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((value) => this.store.setLineFilter(value));

    this.shiftControl.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((value) => this.store.setShiftFilter(value));

    this.searchControl.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((value) => this.store.setSearchFilter(value));
  }

  openCreateModal(): void {
    this.selectedOrder.set(null);
    this.modalMode.set('create');
    this.modalOpen.set(true);
  }

  openEditModal(order: ProductionOrder): void {
    this.selectedOrder.set(order);
    this.modalMode.set('edit');
    this.modalOpen.set(true);
  }

  closeModal(): void {
    this.modalOpen.set(false);
    this.selectedOrder.set(null);
  }

  async handleSaveOrder(event: OrderSaveEvent): Promise<void> {
    if (event.mode === 'create') {
      const created = await this.store.createOrder(event.data);
      if (created) {
        this.closeModal();
      }
      return;
    }

    if (event.orderId) {
      const updated = await this.store.updateOrder(event.orderId, {
        ...event.data,
        stage: event.stage,
      });
      if (updated) {
        this.closeModal();
      }
    }
  }

  async handleDeleteOrder(orderId: string): Promise<void> {
    const deleted = await this.store.deleteOrder(orderId);
    if (deleted) {
      this.closeModal();
    }
  }

  async handleAdvanceOrder(order: ProductionOrder): Promise<void> {
    await this.store.advanceOrder(order);
  }

  async onDrop(event: CdkDragDrop<ProductionOrder[]>, targetStage: OrderStage): Promise<void> {
    const draggedOrder = event.item.data as ProductionOrder | undefined;
    if (!draggedOrder) {
      return;
    }

    if (event.previousContainer === event.container && event.previousIndex === event.currentIndex) {
      return;
    }

    await this.store.moveOrder(draggedOrder.id, targetStage, event.currentIndex);
  }

  clearFilters(): void {
    this.lineControl.setValue('ALL');
    this.shiftControl.setValue('ALL');
    this.searchControl.setValue('');
  }

  clearSearch(): void {
    this.searchControl.setValue('');
  }
}
