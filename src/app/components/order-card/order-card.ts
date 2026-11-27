import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { ProductionOrder, getNextStage } from '../../models/production-order.model';

@Component({
  selector: 'app-order-card',
  imports: [MatIconModule],
  templateUrl: './order-card.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class OrderCard {
  readonly order = input.required<ProductionOrder>();
  readonly selectOrder = output<ProductionOrder>();
  readonly advanceOrder = output<ProductionOrder>();

  readonly canAdvance = computed(() => getNextStage(this.order().stage) !== null);
  readonly isDone = computed(() => this.order().stage === 'done');

  readonly cardClasses = computed(() => {
    const current = this.order();
    if (current.stage === 'done') {
      return 'bg-emerald-50/45 border-emerald-200 hover:border-emerald-300 border-t-2 border-t-emerald-600';
    }
    switch (current.priority) {
      case 'ALTA':
        return 'bg-white border-red-200/90 hover:border-red-300 border-t-2 border-t-red-600';
      case 'MEDIA':
        return 'bg-white border-amber-200/90 hover:border-amber-300 border-t-2 border-t-amber-500';
      case 'BAJA':
        return 'bg-white border-slate-200 hover:border-slate-300 border-t-2 border-t-slate-400';
    }
  });

  readonly priorityBadgeClasses = computed(() => {
    switch (this.order().priority) {
      case 'ALTA':
        return 'bg-red-50 text-red-700 border-red-200';
      case 'MEDIA':
        return 'bg-amber-50 text-amber-800 border-amber-200';
      case 'BAJA':
        return 'bg-slate-100 text-slate-700 border-slate-200';
    }
  });

  readonly advanceAriaLabel = computed(() => {
    const current = this.order();
    switch (current.stage) {
      case 'todo':
        return `Avanzar ${current.code} a En Proceso`;
      case 'in_progress':
        return `Avanzar ${current.code} a En Calidad`;
      case 'quality':
        return `Avanzar ${current.code} a Terminado`;
      case 'done':
        return `${current.code} terminada`;
    }
  });

  readonly shortLineLabel = computed(() => {
    const line = this.order().line;
    const dashIdx = line.indexOf(' - ');
    return dashIdx > 0 ? line.slice(0, dashIdx) : line;
  });

  onCardClick(): void {
    this.selectOrder.emit(this.order());
  }

  onAdvanceClick(event: Event): void {
    event.stopPropagation();
    this.advanceOrder.emit(this.order());
  }
}
