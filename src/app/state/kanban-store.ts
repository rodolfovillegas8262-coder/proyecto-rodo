import { isPlatformBrowser } from '@angular/common';
import { Injectable, PLATFORM_ID, computed, inject, signal } from '@angular/core';
import type { User } from 'firebase/auth';
import type { Timestamp } from 'firebase/firestore';
import {
  DEMO_ORDERS,
  OrderPriority,
  OrderShift,
  OrderStage,
  PRODUCTION_LINES,
  ProductionOrder,
  ProductionOrderInput,
  STAGE_LABELS,
  WIP_LIMIT_IN_PROGRESS,
  generateNextOrderCode,
  getNextStage,
} from '../models/production-order.model';
import { NotificationService } from '../services/notification.service';

const STORAGE_KEY = 'kanban_produccion_orders_v1';
const COLLECTION_NAME = 'productionOrders';

@Injectable({
  providedIn: 'root',
})
export class KanbanStore {
  private readonly platformId = inject(PLATFORM_ID);
  private readonly notifications = inject(NotificationService);

  private readonly ordersSignal = signal<ProductionOrder[]>(DEMO_ORDERS);
  private readonly lineFilterSignal = signal<string>('ALL');
  private readonly shiftFilterSignal = signal<string>('ALL');
  private readonly searchFilterSignal = signal<string>('');
  private readonly userSignal = signal<User | null>(null);
  private readonly authReadySignal = signal<boolean>(false);
  private readonly cloudLoadingSignal = signal<boolean>(false);

  private snapshotUnsubscribe: (() => void) | null = null;
  private authUnsubscribe: (() => void) | null = null;
  private hasSeededCloudForUid: string | null = null;

  readonly orders = this.ordersSignal.asReadonly();
  readonly lineFilter = this.lineFilterSignal.asReadonly();
  readonly shiftFilter = this.shiftFilterSignal.asReadonly();
  readonly searchFilter = this.searchFilterSignal.asReadonly();
  readonly user = this.userSignal.asReadonly();
  readonly authReady = this.authReadySignal.asReadonly();
  readonly cloudLoading = this.cloudLoadingSignal.asReadonly();

  readonly isCloudSyncActive = computed(() => {
    const currentUser = this.userSignal();
    return Boolean(currentUser && currentUser.emailVerified);
  });

  readonly availableLines = computed(() => {
    const lines = new Set<string>(PRODUCTION_LINES);
    for (const order of this.ordersSignal()) {
      if (order.line.trim()) {
        lines.add(order.line.trim());
      }
    }
    return Array.from(lines);
  });

  readonly hasActiveFilters = computed(() => {
    return (
      this.lineFilterSignal() !== 'ALL' ||
      this.shiftFilterSignal() !== 'ALL' ||
      this.searchFilterSignal().trim().length > 0
    );
  });

  readonly filteredOrders = computed(() => {
    const line = this.lineFilterSignal();
    const shift = this.shiftFilterSignal();
    const term = this.searchFilterSignal().trim().toLowerCase();

    return this.ordersSignal().filter((order) => {
      if (line !== 'ALL' && order.line !== line) {
        return false;
      }
      if (shift !== 'ALL' && order.shift !== shift) {
        return false;
      }
      if (term.length > 0) {
        const matchesCode = order.code.toLowerCase().includes(term);
        const matchesProduct = order.productName.toLowerCase().includes(term);
        const matchesResponsible = order.responsible.toLowerCase().includes(term);
        if (!matchesCode && !matchesProduct && !matchesResponsible) {
          return false;
        }
      }
      return true;
    });
  });

  readonly todoOrders = computed(() => this.getSortedByStage(this.filteredOrders(), 'todo'));
  readonly inProgressOrders = computed(() => this.getSortedByStage(this.filteredOrders(), 'in_progress'));
  readonly qualityOrders = computed(() => this.getSortedByStage(this.filteredOrders(), 'quality'));
  readonly doneOrders = computed(() => this.getSortedByStage(this.filteredOrders(), 'done'));

  readonly totalOrdersCount = computed(() => this.ordersSignal().length);
  readonly inProgressCount = computed(
    () => this.ordersSignal().filter((o) => o.stage === 'in_progress').length,
  );
  readonly doneCount = computed(
    () => this.ordersSignal().filter((o) => o.stage === 'done').length,
  );
  readonly isWipLimitReached = computed(() => this.inProgressCount() >= WIP_LIMIT_IN_PROGRESS);
  readonly nextOrderCode = computed(() => generateNextOrderCode(this.ordersSignal()));

  constructor() {
    if (isPlatformBrowser(this.platformId)) {
      this.loadFromLocalStorage();
      void this.initFirebaseAuth();
    }
  }

  getOrdersForStage(stage: OrderStage): ProductionOrder[] {
    switch (stage) {
      case 'todo':
        return this.todoOrders();
      case 'in_progress':
        return this.inProgressOrders();
      case 'quality':
        return this.qualityOrders();
      case 'done':
        return this.doneOrders();
    }
  }

  setLineFilter(line: string): void {
    this.lineFilterSignal.set(line);
  }

  setShiftFilter(shift: string): void {
    this.shiftFilterSignal.set(shift);
  }

  setSearchFilter(search: string): void {
    this.searchFilterSignal.set(search);
  }

  clearFilters(): void {
    this.lineFilterSignal.set('ALL');
    this.shiftFilterSignal.set('ALL');
    this.searchFilterSignal.set('');
  }

  async signInWithGoogle(): Promise<void> {
    if (!isPlatformBrowser(this.platformId)) {
      return;
    }
    try {
      const [{ signInWithPopup }, { getFirebaseClients }] = await Promise.all([
        import('firebase/auth'),
        import('../firebase'),
      ]);
      const clients = getFirebaseClients();
      if (!clients) {
        return;
      }
      await signInWithPopup(clients.auth, clients.googleProvider);
      this.notifications.success('Sesión conectada', 'Las órdenes ahora se sincronizan con Firebase Firestore.');
    } catch (error) {
      const message = error instanceof Error ? error.message : 'No se pudo iniciar sesión con Google.';
      if (!message.includes('popup-closed-by-user')) {
        this.notifications.error('Error de autenticación', message);
      }
    }
  }

  async signOutCloud(): Promise<void> {
    if (!isPlatformBrowser(this.platformId)) {
      return;
    }
    try {
      const [{ signOut }, { getFirebaseClients }] = await Promise.all([
        import('firebase/auth'),
        import('../firebase'),
      ]);
      const clients = getFirebaseClients();
      if (!clients) {
        return;
      }
      await signOut(clients.auth);
      this.stopSnapshot();
      this.hasSeededCloudForUid = null;
      this.loadFromLocalStorage();
      this.notifications.info('Modo local activo', 'Las órdenes continúan guardándose localmente.');
    } catch (error) {
      const message = error instanceof Error ? error.message : 'No se pudo cerrar la sesión.';
      this.notifications.error('Error al cerrar sesión', message);
    }
  }

  async createOrder(input: ProductionOrderInput): Promise<ProductionOrder | null> {
    const sanitized = this.sanitizeInput(input);
    if (!sanitized.productName || !sanitized.responsible || sanitized.quantity < 1) {
      this.notifications.error('Datos inválidos', 'Completa los campos obligatorios antes de guardar.');
      return null;
    }

    const current = this.ordersSignal();
    const code = generateNextOrderCode(current);
    const id = this.createSafeId(code);
    const todoCount = current.filter((o) => o.stage === 'todo').length;
    const nowIso = new Date().toISOString();
    const activeUser = this.userSignal();
    const ownerId = activeUser?.emailVerified ? activeUser.uid : 'local-board';

    const newOrder: ProductionOrder = {
      id,
      code,
      productName: sanitized.productName,
      description: sanitized.description,
      quantity: sanitized.quantity,
      line: sanitized.line,
      shift: sanitized.shift,
      responsible: sanitized.responsible,
      dueDate: sanitized.dueDate,
      priority: sanitized.priority,
      stage: 'todo',
      position: todoCount,
      ownerId,
      createdAtIso: nowIso,
      updatedAtIso: nowIso,
    };

    const nextList = [...current, newOrder];
    this.ordersSignal.set(nextList);
    this.saveToLocalStorage(nextList);

    if (this.isCloudSyncActive() && activeUser) {
      await this.persistCreateToFirestore(newOrder, activeUser.uid);
    }

    this.notifications.success(
      `Orden ${newOrder.code} creada`,
      `${newOrder.productName} agregada a POR HACER.`,
    );
    return newOrder;
  }

  async updateOrder(
    orderId: string,
    changes: Partial<ProductionOrderInput> & { stage?: OrderStage },
  ): Promise<boolean> {
    const current = this.ordersSignal();
    const existing = current.find((o) => o.id === orderId);
    if (!existing) {
      this.notifications.error('Orden no encontrada', 'No se pudo localizar la orden seleccionada.');
      return false;
    }

    const nextStage = changes.stage ?? existing.stage;
    if (
      nextStage === 'in_progress' &&
      existing.stage !== 'in_progress' &&
      this.inProgressCount() >= WIP_LIMIT_IN_PROGRESS
    ) {
      this.notifications.error(
        'Límite WIP alcanzado (3/3)',
        `No puedes mover ${existing.code} a EN PROCESO porque ya hay 3 órdenes activas.`,
      );
      return false;
    }

    const mergedInput = this.sanitizeInput({
      productName: changes.productName ?? existing.productName,
      description: changes.description ?? existing.description,
      quantity: changes.quantity ?? existing.quantity,
      line: changes.line ?? existing.line,
      shift: changes.shift ?? existing.shift,
      responsible: changes.responsible ?? existing.responsible,
      dueDate: changes.dueDate ?? existing.dueDate,
      priority: changes.priority ?? existing.priority,
    });

    if (!mergedInput.productName || !mergedInput.responsible || mergedInput.quantity < 1) {
      this.notifications.error('Datos inválidos', 'Verifica que nombre, cantidad y responsable sean válidos.');
      return false;
    }

    const stageChanged = nextStage !== existing.stage;
    const targetCount = current.filter((o) => o.stage === nextStage && o.id !== orderId).length;
    const updatedOrder: ProductionOrder = {
      ...existing,
      ...mergedInput,
      stage: nextStage,
      position: stageChanged ? targetCount : existing.position,
      updatedAtIso: new Date().toISOString(),
    };

    const nextList = current.map((o) => (o.id === orderId ? updatedOrder : o));
    this.ordersSignal.set(nextList);
    this.saveToLocalStorage(nextList);

    if (this.isCloudSyncActive()) {
      await this.persistUpdateToFirestore(updatedOrder);
    }

    this.notifications.success(`Orden ${updatedOrder.code} actualizada`, 'Los cambios se guardaron correctamente.');
    return true;
  }

  async moveOrder(orderId: string, targetStage: OrderStage, targetIndex?: number): Promise<boolean> {
    const current = this.ordersSignal();
    const movingOrder = current.find((o) => o.id === orderId);
    if (!movingOrder) {
      return false;
    }

    const isEnteringInProgress = targetStage === 'in_progress' && movingOrder.stage !== 'in_progress';
    if (isEnteringInProgress && this.inProgressCount() >= WIP_LIMIT_IN_PROGRESS) {
      this.notifications.error(
        'Límite WIP alcanzado (Máximo 3)',
        `La columna EN PROCESO ya tiene ${WIP_LIMIT_IN_PROGRESS} órdenes activas. Finaliza o pasa una a calidad antes de ingresar ${movingOrder.code}.`,
      );
      return false;
    }

    const sourceStage = movingOrder.stage;
    const nowIso = new Date().toISOString();

    const targetColumnItems = this.getSortedByStage(
      current.filter((o) => o.id !== orderId),
      targetStage,
    );

    const boundedIndex =
      typeof targetIndex === 'number'
        ? Math.max(0, Math.min(targetIndex, targetColumnItems.length))
        : targetColumnItems.length;

    const movedWithStage: ProductionOrder = {
      ...movingOrder,
      stage: targetStage,
      updatedAtIso: nowIso,
    };
    targetColumnItems.splice(boundedIndex, 0, movedWithStage);

    const updatedPositions = new Map<string, { stage: OrderStage; position: number; updatedAtIso: string }>();
    targetColumnItems.forEach((item, idx) => {
      updatedPositions.set(item.id, {
        stage: targetStage,
        position: idx,
        updatedAtIso: item.id === orderId ? nowIso : item.updatedAtIso,
      });
    });

    if (sourceStage !== targetStage) {
      const sourceColumnItems = this.getSortedByStage(
        current.filter((o) => o.id !== orderId),
        sourceStage,
      );
      sourceColumnItems.forEach((item, idx) => {
        updatedPositions.set(item.id, {
          stage: sourceStage,
          position: idx,
          updatedAtIso: item.updatedAtIso,
        });
      });
    }

    const nextList = current.map((item) => {
      const patch = updatedPositions.get(item.id);
      return patch ? { ...item, ...patch } : item;
    });

    this.ordersSignal.set(nextList);
    this.saveToLocalStorage(nextList);

    if (this.isCloudSyncActive()) {
      await this.persistMoveToFirestore(orderId, targetStage, boundedIndex);
    }

    if (sourceStage !== targetStage) {
      this.notifications.success(
        `${movingOrder.code} movida a ${STAGE_LABELS[targetStage]}`,
        `${movingOrder.productName} actualizada.`,
      );
    }

    return true;
  }

  async advanceOrder(order: ProductionOrder): Promise<boolean> {
    const next = getNextStage(order.stage);
    if (!next) {
      return false;
    }
    return this.moveOrder(order.id, next);
  }

  async deleteOrder(orderId: string): Promise<boolean> {
    const current = this.ordersSignal();
    const target = current.find((o) => o.id === orderId);
    if (!target) {
      return false;
    }

    const nextList = current.filter((o) => o.id !== orderId);
    this.ordersSignal.set(nextList);
    this.saveToLocalStorage(nextList);

    if (this.isCloudSyncActive()) {
      const [{ deleteDoc, doc }, { OperationType, getFirebaseClients, handleFirestoreError }] =
        await Promise.all([import('firebase/firestore'), import('../firebase')]);
      const clients = getFirebaseClients();
      if (clients) {
        try {
          await deleteDoc(doc(clients.db, COLLECTION_NAME, orderId));
        } catch (error) {
          handleFirestoreError(error, OperationType.DELETE, `${COLLECTION_NAME}/${orderId}`);
        }
      }
    }

    this.notifications.info(`Orden ${target.code} eliminada`, `${target.productName} fue removida del pizarrón.`);
    return true;
  }

  private getSortedByStage(list: readonly ProductionOrder[], stage: OrderStage): ProductionOrder[] {
    return list
      .filter((order) => order.stage === stage)
      .sort((a, b) => a.position - b.position || a.code.localeCompare(b.code));
  }

  private sanitizeInput(input: ProductionOrderInput): ProductionOrderInput {
    const validShifts: readonly OrderShift[] = ['Matutino', 'Vespertino', 'Nocturno'];
    const validPriorities: readonly OrderPriority[] = ['ALTA', 'MEDIA', 'BAJA'];

    const rawProduct = input.productName.trim().toUpperCase().slice(0, 120);
    const rawDescription = input.description.trim().slice(0, 1000);
    const rawQuantity = Math.max(1, Math.min(1000000, Math.trunc(Number(input.quantity) || 0)));
    const rawLine = (input.line.trim() || PRODUCTION_LINES[0]).slice(0, 60);
    const rawShift: OrderShift = validShifts.includes(input.shift) ? input.shift : 'Matutino';
    const rawResponsible = input.responsible.trim().slice(0, 100);
    const rawDueDate = /^\d{4}-\d{2}-\d{2}$/.test(input.dueDate.trim())
      ? input.dueDate.trim()
      : new Date().toISOString().slice(0, 10);
    const rawPriority: OrderPriority = validPriorities.includes(input.priority)
      ? input.priority
      : 'MEDIA';

    return {
      productName: rawProduct,
      description: rawDescription,
      quantity: rawQuantity,
      line: rawLine,
      shift: rawShift,
      responsible: rawResponsible,
      dueDate: rawDueDate,
      priority: rawPriority,
    };
  }

  private createSafeId(code: string): string {
    const slug = code.toLowerCase().replace(/[^a-z0-9_-]/g, '-');
    const suffix = Math.random().toString(36).slice(2, 7);
    return `${slug}-${suffix}`.slice(0, 128);
  }

  private loadFromLocalStorage(): void {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) {
        this.ordersSignal.set([...DEMO_ORDERS]);
        this.saveToLocalStorage(DEMO_ORDERS);
        return;
      }
      const parsed = JSON.parse(raw) as unknown;
      if (Array.isArray(parsed)) {
        const valid = parsed.filter((item): item is ProductionOrder => this.isValidOrderObject(item));
        if (valid.length > 0) {
          this.ordersSignal.set(valid);
          return;
        }
      }
      this.ordersSignal.set([...DEMO_ORDERS]);
      this.saveToLocalStorage(DEMO_ORDERS);
    } catch {
      this.ordersSignal.set([...DEMO_ORDERS]);
    }
  }

  private saveToLocalStorage(orders: readonly ProductionOrder[]): void {
    if (!isPlatformBrowser(this.platformId)) {
      return;
    }
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(orders));
    } catch {
      // Ignore storage quota errors cleanly
    }
  }

  private isValidOrderObject(candidate: unknown): candidate is ProductionOrder {
    if (!candidate || typeof candidate !== 'object') {
      return false;
    }
    const obj = candidate as Partial<ProductionOrder>;
    return (
      typeof obj.id === 'string' &&
      typeof obj.code === 'string' &&
      typeof obj.productName === 'string' &&
      typeof obj.quantity === 'number' &&
      typeof obj.stage === 'string' &&
      typeof obj.priority === 'string'
    );
  }

  private async initFirebaseAuth(): Promise<void> {
    try {
      const [{ onAuthStateChanged }, { getFirebaseClients }] = await Promise.all([
        import('firebase/auth'),
        import('../firebase'),
      ]);
      const clients = getFirebaseClients();
      if (!clients) {
        this.authReadySignal.set(true);
        return;
      }

      this.authUnsubscribe = onAuthStateChanged(clients.auth, (user) => {
        this.userSignal.set(user);
        this.authReadySignal.set(true);
        this.stopSnapshot();

        if (user && user.emailVerified) {
          void this.attachFirestoreSync(user.uid);
        }
      });
    } catch {
      this.authReadySignal.set(true);
    }
  }

  private stopSnapshot(): void {
    if (this.snapshotUnsubscribe) {
      this.snapshotUnsubscribe();
      this.snapshotUnsubscribe = null;
    }
  }

  private async attachFirestoreSync(uid: string): Promise<void> {
    const [
      { collection, doc, getDocs, onSnapshot, query, serverTimestamp, where, writeBatch },
      { OperationType, getFirebaseClients, handleFirestoreError },
    ] = await Promise.all([import('firebase/firestore'), import('../firebase')]);

    const clients = getFirebaseClients();
    if (!clients) {
      return;
    }

    this.cloudLoadingSignal.set(true);
    const ordersCollection = collection(clients.db, COLLECTION_NAME);
    const userQuery = query(ordersCollection, where('ownerId', '==', uid));

    try {
      if (this.hasSeededCloudForUid !== uid) {
        const existingSnap = await getDocs(userQuery);
        if (existingSnap.empty) {
          const localSeed = this.ordersSignal().length > 0 ? this.ordersSignal() : DEMO_ORDERS;
          const batch = writeBatch(clients.db);
          for (const order of localSeed) {
            const safeOrderId = /^[a-zA-Z0-9_-]+$/.test(order.id) ? order.id : this.createSafeId(order.code);
            const docRef = doc(clients.db, COLLECTION_NAME, safeOrderId);
            batch.set(docRef, {
              id: safeOrderId,
              code: order.code,
              productName: order.productName.slice(0, 120),
              description: (order.description || '').slice(0, 1000),
              quantity: Math.max(1, Math.trunc(order.quantity)),
              line: order.line.slice(0, 60),
              shift: order.shift,
              responsible: order.responsible.slice(0, 100),
              dueDate: order.dueDate,
              priority: order.priority,
              stage: order.stage,
              position: Math.max(0, Math.trunc(order.position)),
              ownerId: uid,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          }
          await batch.commit();
        }
        this.hasSeededCloudForUid = uid;
      }
    } catch (error) {
      this.cloudLoadingSignal.set(false);
      handleFirestoreError(error, OperationType.LIST, COLLECTION_NAME);
    }

    this.snapshotUnsubscribe = onSnapshot(
      userQuery,
      (snapshot) => {
        const cloudOrders: ProductionOrder[] = snapshot.docs.map((docSnap) => {
          const data = docSnap.data();
          const createdTs = data['createdAt'] as Timestamp | undefined;
          const updatedTs = data['updatedAt'] as Timestamp | undefined;
          return {
            id: docSnap.id,
            code: String(data['code'] ?? ''),
            productName: String(data['productName'] ?? ''),
            description: String(data['description'] ?? ''),
            quantity: Number(data['quantity'] ?? 1),
            line: String(data['line'] ?? PRODUCTION_LINES[0]),
            shift: (data['shift'] as OrderShift) ?? 'Matutino',
            responsible: String(data['responsible'] ?? ''),
            dueDate: String(data['dueDate'] ?? ''),
            priority: (data['priority'] as OrderPriority) ?? 'MEDIA',
            stage: (data['stage'] as OrderStage) ?? 'todo',
            position: Number(data['position'] ?? 0),
            ownerId: String(data['ownerId'] ?? uid),
            createdAtIso: createdTs ? createdTs.toDate().toISOString() : new Date().toISOString(),
            updatedAtIso: updatedTs ? updatedTs.toDate().toISOString() : new Date().toISOString(),
          };
        });

        this.ordersSignal.set(cloudOrders);
        this.saveToLocalStorage(cloudOrders);
        this.cloudLoadingSignal.set(false);
      },
      (error) => {
        this.cloudLoadingSignal.set(false);
        handleFirestoreError(error, OperationType.GET, COLLECTION_NAME);
      },
    );
  }

  private async persistCreateToFirestore(order: ProductionOrder, uid: string): Promise<void> {
    const [{ doc, serverTimestamp, setDoc }, { OperationType, getFirebaseClients, handleFirestoreError }] =
      await Promise.all([import('firebase/firestore'), import('../firebase')]);
    const clients = getFirebaseClients();
    if (!clients) {
      return;
    }
    try {
      await setDoc(doc(clients.db, COLLECTION_NAME, order.id), {
        id: order.id,
        code: order.code,
        productName: order.productName,
        description: order.description,
        quantity: order.quantity,
        line: order.line,
        shift: order.shift,
        responsible: order.responsible,
        dueDate: order.dueDate,
        priority: order.priority,
        stage: order.stage,
        position: order.position,
        ownerId: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `${COLLECTION_NAME}/${order.id}`);
    }
  }

  private async persistUpdateToFirestore(order: ProductionOrder): Promise<void> {
    const [{ doc, serverTimestamp, updateDoc }, { OperationType, getFirebaseClients, handleFirestoreError }] =
      await Promise.all([import('firebase/firestore'), import('../firebase')]);
    const clients = getFirebaseClients();
    if (!clients) {
      return;
    }
    try {
      await updateDoc(doc(clients.db, COLLECTION_NAME, order.id), {
        productName: order.productName,
        description: order.description,
        quantity: order.quantity,
        line: order.line,
        shift: order.shift,
        responsible: order.responsible,
        dueDate: order.dueDate,
        priority: order.priority,
        stage: order.stage,
        position: order.position,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `${COLLECTION_NAME}/${order.id}`);
    }
  }

  private async persistMoveToFirestore(
    orderId: string,
    stage: OrderStage,
    position: number,
  ): Promise<void> {
    const [{ doc, serverTimestamp, updateDoc }, { OperationType, getFirebaseClients, handleFirestoreError }] =
      await Promise.all([import('firebase/firestore'), import('../firebase')]);
    const clients = getFirebaseClients();
    if (!clients) {
      return;
    }
    try {
      await updateDoc(doc(clients.db, COLLECTION_NAME, orderId), {
        stage,
        position: Math.max(0, Math.trunc(position)),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `${COLLECTION_NAME}/${orderId}`);
    }
  }
}
