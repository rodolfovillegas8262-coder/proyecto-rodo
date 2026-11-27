import { TestBed } from '@angular/core/testing';
import { App } from './app';
import { KanbanStore } from './state/kanban-store';

describe('App', () => {
  beforeEach(async () => {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.clear();
    }
    await TestBed.configureTestingModule({
      imports: [App],
    }).compileComponents();
  });

  it('should render the 4 Kanban columns and 9 initial demo orders', () => {
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    const store = TestBed.inject(KanbanStore);

    expect(store.totalOrdersCount()).toBe(9);
    expect(store.todoOrders().length).toBe(3);
    expect(store.inProgressOrders().length).toBe(2);
    expect(store.qualityOrders().length).toBe(2);
    expect(store.doneOrders().length).toBe(2);

    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('PIZARRÓN KANBAN DE PRODUCCIÓN');
    expect(text).toContain('OP-101');
    expect(text).toContain('OP-109');
  });

  it('should enforce WIP limit of 3 in EN PROCESO', async () => {
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    const store = TestBed.inject(KanbanStore);

    const op101 = store.todoOrders().find((o) => o.code === 'OP-101');
    const op102 = store.todoOrders().find((o) => o.code === 'OP-102');
    expect(op101).toBeTruthy();
    expect(op102).toBeTruthy();

    const firstMove = await store.advanceOrder(op101!);
    expect(firstMove).toBe(true);
    expect(store.inProgressCount()).toBe(3);

    const secondMove = await store.advanceOrder(op102!);
    expect(secondMove).toBe(false);
    expect(store.inProgressCount()).toBe(3);
  });

  it('should create consecutive order OP-110 in POR HACER and filter properly', async () => {
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    const store = TestBed.inject(KanbanStore);

    const created = await store.createOrder({
      productName: 'SOPORTE D4',
      description: 'Prueba unitaria de creación',
      quantity: 75,
      line: 'Línea 4 - Acabado',
      shift: 'Matutino',
      responsible: 'Ana López',
      dueDate: '2026-12-05',
      priority: 'ALTA',
    });

    expect(created).toBeTruthy();
    expect(created?.code).toBe('OP-110');
    expect(created?.stage).toBe('todo');
    expect(store.totalOrdersCount()).toBe(10);

    store.setSearchFilter('OP-110');
    expect(store.filteredOrders().length).toBe(1);
    expect(store.filteredOrders()[0].productName).toBe('SOPORTE D4');
  });
});
