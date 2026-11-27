import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import {
  KANBAN_COLUMNS,
  ORDER_PRIORITIES,
  ORDER_SHIFTS,
  OrderPriority,
  OrderShift,
  OrderStage,
  PRODUCTION_LINES,
  ProductionOrder,
  ProductionOrderInput,
  STAGE_LABELS,
} from '../../models/production-order.model';

export interface OrderSaveEvent {
  mode: 'create' | 'edit';
  orderId?: string;
  data: ProductionOrderInput;
  stage?: OrderStage;
}

@Component({
  selector: 'app-order-modal',
  imports: [ReactiveFormsModule, MatIconModule],
  templateUrl: './order-modal.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '(document:keydown.escape)': 'onEscape()',
  },
})
export class OrderModal {
  private readonly fb = inject(FormBuilder);

  readonly isOpen = input<boolean>(false);
  readonly mode = input<'create' | 'edit'>('create');
  readonly order = input<ProductionOrder | null>(null);
  readonly nextCode = input<string>('OP-110');
  readonly availableLines = input<readonly string[]>(PRODUCTION_LINES);

  readonly closeModal = output<void>();
  readonly saveOrder = output<OrderSaveEvent>();
  readonly deleteOrder = output<string>();

  readonly shifts = ORDER_SHIFTS;
  readonly priorities = ORDER_PRIORITIES;
  readonly columns = KANBAN_COLUMNS;
  readonly stageLabels = STAGE_LABELS;

  readonly confirmingDelete = signal<boolean>(false);
  readonly submitted = signal<boolean>(false);

  readonly displayCode = computed(() => {
    const existing = this.order();
    return this.mode() === 'edit' && existing ? existing.code : this.nextCode();
  });

  readonly form = this.fb.nonNullable.group({
    productName: ['', [Validators.required, Validators.maxLength(120)]],
    description: ['', [Validators.maxLength(1000)]],
    quantity: [100, [Validators.required, Validators.min(1), Validators.max(1000000)]],
    line: [PRODUCTION_LINES[0], [Validators.required, Validators.maxLength(60)]],
    shift: ['Matutino' as OrderShift, [Validators.required]],
    responsible: ['', [Validators.required, Validators.maxLength(100)]],
    dueDate: [this.getDefaultDueDate(), [Validators.required]],
    priority: ['MEDIA' as OrderPriority, [Validators.required]],
    stage: ['todo' as OrderStage, [Validators.required]],
  });

  constructor() {
    effect(() => {
      if (!this.isOpen()) {
        return;
      }
      this.confirmingDelete.set(false);
      this.submitted.set(false);

      const currentOrder = this.order();
      if (this.mode() === 'edit' && currentOrder) {
        this.form.reset({
          productName: currentOrder.productName,
          description: currentOrder.description,
          quantity: currentOrder.quantity,
          line: currentOrder.line,
          shift: currentOrder.shift,
          responsible: currentOrder.responsible,
          dueDate: currentOrder.dueDate,
          priority: currentOrder.priority,
          stage: currentOrder.stage,
        });
      } else {
        this.form.reset({
          productName: '',
          description: '',
          quantity: 100,
          line: this.availableLines()[0] ?? PRODUCTION_LINES[0],
          shift: 'Matutino',
          responsible: '',
          dueDate: this.getDefaultDueDate(),
          priority: 'MEDIA',
          stage: 'todo',
        });
      }
    });
  }

  onEscape(): void {
    if (this.isOpen()) {
      this.onCancel();
    }
  }

  onBackdropClick(event: MouseEvent): void {
    if (event.target === event.currentTarget) {
      this.onCancel();
    }
  }

  onCancel(): void {
    this.confirmingDelete.set(false);
    this.closeModal.emit();
  }

  setPriority(priority: OrderPriority): void {
    this.form.controls.priority.setValue(priority);
  }

  onSubmit(): void {
    this.submitted.set(true);
    this.form.markAllAsTouched();
    if (this.form.invalid) {
      return;
    }

    const raw = this.form.getRawValue();
    this.saveOrder.emit({
      mode: this.mode(),
      orderId: this.order()?.id,
      stage: raw.stage,
      data: {
        productName: raw.productName.trim(),
        description: raw.description.trim(),
        quantity: Number(raw.quantity),
        line: raw.line,
        shift: raw.shift,
        responsible: raw.responsible.trim(),
        dueDate: raw.dueDate,
        priority: raw.priority,
      },
    });
  }

  requestDelete(): void {
    this.confirmingDelete.set(true);
  }

  cancelDelete(): void {
    this.confirmingDelete.set(false);
  }

  confirmDelete(): void {
    const currentOrder = this.order();
    if (currentOrder) {
      this.deleteOrder.emit(currentOrder.id);
    }
  }

  hasError(controlName: keyof typeof this.form.controls): boolean {
    const ctrl = this.form.controls[controlName];
    return ctrl.invalid && (ctrl.touched || this.submitted());
  }

  private getDefaultDueDate(): string {
    const d = new Date();
    d.setDate(d.getDate() + 3);
    return d.toISOString().slice(0, 10);
  }
}
