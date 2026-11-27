export type OrderStage = 'todo' | 'in_progress' | 'quality' | 'done';

export type OrderPriority = 'ALTA' | 'MEDIA' | 'BAJA';

export type OrderShift = 'Matutino' | 'Vespertino' | 'Nocturno';

export interface ProductionOrder {
  id: string;
  code: string;
  productName: string;
  description: string;
  quantity: number;
  line: string;
  shift: OrderShift;
  responsible: string;
  dueDate: string;
  priority: OrderPriority;
  stage: OrderStage;
  position: number;
  ownerId: string;
  createdAtIso: string;
  updatedAtIso: string;
}

export interface ProductionOrderInput {
  productName: string;
  description: string;
  quantity: number;
  line: string;
  shift: OrderShift;
  responsible: string;
  dueDate: string;
  priority: OrderPriority;
}

export interface KanbanColumnDefinition {
  id: OrderStage;
  title: string;
  subtitle?: string;
  wipLimit?: number;
  nextStage?: OrderStage;
}

export const WIP_LIMIT_IN_PROGRESS = 3;

export const PRODUCTION_LINES: readonly string[] = [
  'Línea 1 - Inyección',
  'Línea 2 - Mecanizado',
  'Línea 3 - Ensamble',
  'Línea 4 - Acabado',
];

export const ORDER_SHIFTS: readonly OrderShift[] = [
  'Matutino',
  'Vespertino',
  'Nocturno',
];

export const ORDER_PRIORITIES: readonly OrderPriority[] = [
  'ALTA',
  'MEDIA',
  'BAJA',
];

export const KANBAN_COLUMNS: readonly KanbanColumnDefinition[] = [
  {
    id: 'todo',
    title: 'POR HACER',
    nextStage: 'in_progress',
  },
  {
    id: 'in_progress',
    title: 'EN PROCESO',
    subtitle: 'LÍMITE WIP: 3',
    wipLimit: WIP_LIMIT_IN_PROGRESS,
    nextStage: 'quality',
  },
  {
    id: 'quality',
    title: 'EN CALIDAD',
    nextStage: 'done',
  },
  {
    id: 'done',
    title: 'TERMINADO',
  },
];

export const STAGE_LABELS: Record<OrderStage, string> = {
  todo: 'POR HACER',
  in_progress: 'EN PROCESO',
  quality: 'EN CALIDAD',
  done: 'TERMINADO',
};

export function getNextStage(stage: OrderStage): OrderStage | null {
  switch (stage) {
    case 'todo':
      return 'in_progress';
    case 'in_progress':
      return 'quality';
    case 'quality':
      return 'done';
    case 'done':
      return null;
  }
}

export function generateNextOrderCode(orders: readonly ProductionOrder[]): string {
  let maxNumber = 100;
  for (const order of orders) {
    const match = /^OP-(\d+)$/i.exec(order.code.trim());
    if (match) {
      const parsed = Number.parseInt(match[1], 10);
      if (!Number.isNaN(parsed) && parsed > maxNumber) {
        maxNumber = parsed;
      }
    }
  }
  return `OP-${maxNumber + 1}`;
}

export const DEMO_ORDERS: ProductionOrder[] = [
  {
    id: 'op-101',
    code: 'OP-101',
    productName: 'TAPA PLÁSTICA',
    description: 'Moldeo por inyección de tapa protectora en polipropileno de alta densidad color industrial.',
    quantity: 200,
    line: 'Línea 1 - Inyección',
    shift: 'Matutino',
    responsible: 'Carlos Mendoza',
    dueDate: '2026-11-28',
    priority: 'ALTA',
    stage: 'todo',
    position: 0,
    ownerId: 'local-board',
    createdAtIso: '2026-11-25T08:00:00.000Z',
    updatedAtIso: '2026-11-25T08:00:00.000Z',
  },
  {
    id: 'op-102',
    code: 'OP-102',
    productName: 'ENGRANE A12',
    description: 'Mecanizado CNC de engrane recto de acero templado con tolerancia de +/- 0.02 mm.',
    quantity: 150,
    line: 'Línea 2 - Mecanizado',
    shift: 'Vespertino',
    responsible: 'Laura Ramírez',
    dueDate: '2026-11-29',
    priority: 'MEDIA',
    stage: 'todo',
    position: 1,
    ownerId: 'local-board',
    createdAtIso: '2026-11-25T08:15:00.000Z',
    updatedAtIso: '2026-11-25T08:15:00.000Z',
  },
  {
    id: 'op-103',
    code: 'OP-103',
    productName: 'CARCASA B3',
    description: 'Ensamble de carcasa principal con insertos metálicos y sellado perimetral estándar.',
    quantity: 100,
    line: 'Línea 3 - Ensamble',
    shift: 'Nocturno',
    responsible: 'Javier Torres',
    dueDate: '2026-12-01',
    priority: 'BAJA',
    stage: 'todo',
    position: 2,
    ownerId: 'local-board',
    createdAtIso: '2026-11-25T08:30:00.000Z',
    updatedAtIso: '2026-11-25T08:30:00.000Z',
  },
  {
    id: 'op-104',
    code: 'OP-104',
    productName: 'TAPA PLÁSTICA',
    description: 'Lote prioritario de tapa plástica reforzada con control dimensional en prensa #4.',
    quantity: 300,
    line: 'Línea 1 - Inyección',
    shift: 'Matutino',
    responsible: 'Sofía Herrera',
    dueDate: '2026-11-26',
    priority: 'ALTA',
    stage: 'in_progress',
    position: 0,
    ownerId: 'local-board',
    createdAtIso: '2026-11-25T07:30:00.000Z',
    updatedAtIso: '2026-11-25T09:10:00.000Z',
  },
  {
    id: 'op-105',
    code: 'OP-105',
    productName: 'ENGRANE A12',
    description: 'Desbaste y rectificado de dientes para transmisión auxiliar serie A12.',
    quantity: 250,
    line: 'Línea 2 - Mecanizado',
    shift: 'Vespertino',
    responsible: 'Miguel Ángel Ruiz',
    dueDate: '2026-11-27',
    priority: 'MEDIA',
    stage: 'in_progress',
    position: 1,
    ownerId: 'local-board',
    createdAtIso: '2026-11-25T07:45:00.000Z',
    updatedAtIso: '2026-11-25T09:20:00.000Z',
  },
  {
    id: 'op-106',
    code: 'OP-106',
    productName: 'CARCASA B3',
    description: 'Inspección de hermeticidad, torque de fijación y acabado superficial.',
    quantity: 180,
    line: 'Línea 3 - Ensamble',
    shift: 'Matutino',
    responsible: 'Elena Vargas',
    dueDate: '2026-11-26',
    priority: 'ALTA',
    stage: 'quality',
    position: 0,
    ownerId: 'local-board',
    createdAtIso: '2026-11-24T14:00:00.000Z',
    updatedAtIso: '2026-11-25T10:00:00.000Z',
  },
  {
    id: 'op-107',
    code: 'OP-107',
    productName: 'TAPA PLÁSTICA',
    description: 'Verificación de muestreo AQL 1.0 y empaque en charolas antiestáticas.',
    quantity: 120,
    line: 'Línea 1 - Inyección',
    shift: 'Nocturno',
    responsible: 'Ricardo Navarro',
    dueDate: '2026-11-27',
    priority: 'BAJA',
    stage: 'quality',
    position: 1,
    ownerId: 'local-board',
    createdAtIso: '2026-11-24T16:20:00.000Z',
    updatedAtIso: '2026-11-25T10:15:00.000Z',
  },
  {
    id: 'op-108',
    code: 'OP-108',
    productName: 'ENGRANE A12',
    description: 'Lote liberado por control de calidad y trasladado a almacén de producto terminado.',
    quantity: 400,
    line: 'Línea 2 - Mecanizado',
    shift: 'Matutino',
    responsible: 'Laura Ramírez',
    dueDate: '2026-11-25',
    priority: 'MEDIA',
    stage: 'done',
    position: 0,
    ownerId: 'local-board',
    createdAtIso: '2026-11-23T09:00:00.000Z',
    updatedAtIso: '2026-11-25T06:40:00.000Z',
  },
  {
    id: 'op-109',
    code: 'OP-109',
    productName: 'CARCASA B3',
    description: 'Orden completada con certificado de conformidad y etiquetado de embarque.',
    quantity: 220,
    line: 'Línea 3 - Ensamble',
    shift: 'Vespertino',
    responsible: 'Carlos Mendoza',
    dueDate: '2026-11-25',
    priority: 'BAJA',
    stage: 'done',
    position: 1,
    ownerId: 'local-board',
    createdAtIso: '2026-11-23T11:30:00.000Z',
    updatedAtIso: '2026-11-25T07:10:00.000Z',
  },
];
