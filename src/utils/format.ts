import { GridColumnConfig, ReceiptLine, RoundingRule } from '../types/pos';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function formatMoney(amount: number): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  return safe.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

export function formatPosDate(isoOrDate: string | Date): string {
  const d = typeof isoOrDate === 'string' ? new Date(isoOrDate) : isoOrDate;
  if (Number.isNaN(d.getTime())) return '';
  const day = String(d.getDate()).padStart(2, '0');
  const mon = MONTHS[d.getMonth()];
  const year = d.getFullYear();
  return `${day}/${mon}/${year}`;
}

export function formatInputDate(isoOrDate: string | Date): string {
  const d = typeof isoOrDate === 'string' ? new Date(isoOrDate) : isoOrDate;
  if (Number.isNaN(d.getTime())) return '';
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function formatClock12(isoOrDate: string | Date): string {
  const d = typeof isoOrDate === 'string' ? new Date(isoOrDate) : isoOrDate;
  if (Number.isNaN(d.getTime())) return '';
  let hours = d.getHours();
  const minutes = String(d.getMinutes()).padStart(2, '0');
  const seconds = String(d.getSeconds()).padStart(2, '0');
  const ampm = hours >= 12 ? 'PM' : 'AM';
  hours = hours % 12;
  if (hours === 0) hours = 12;
  return `${String(hours).padStart(2, '0')}:${minutes}:${seconds} ${ampm}`;
}

export function formatReceiptDateStamp(d: Date = new Date()): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}${m}${day}`;
}

export function computeLineTotal(
  rate: number,
  unitDiscount: number,
  qty: number,
  discountPct: number
): number {
  const safeRate = Math.max(0, Number(rate) || 0);
  const safeUnitDist = Math.min(safeRate, Math.max(0, Number(unitDiscount) || 0));
  const safePct = Math.min(100, Math.max(0, Number(discountPct) || 0));
  const safeQty = Number(qty) || 0;
  const raw = (safeRate - safeUnitDist) * safeQty * (1 - safePct / 100);
  return Math.round(raw * 100) / 100;
}

const STOCK_DEDUCTED_PREFIX = '__deducted:';

export function isOutsideLine(line: Pick<ReceiptLine, 'productId' | 'productCode'>): boolean {
  return line.productCode === 'OUTSIDE' || line.productId.startsWith('outside-');
}

export function encodeSaleStockDeducted(qtyDeducted: number): string {
  return `${STOCK_DEDUCTED_PREFIX}${Math.max(0, Math.round(qtyDeducted * 100) / 100)}`;
}

export function getSaleLineDeductedQty(line: ReceiptLine): number {
  if (isOutsideLine(line)) return 0;
  if (
    !line.isReturn &&
    typeof line.returnReason === 'string' &&
    line.returnReason.startsWith(STOCK_DEDUCTED_PREFIX)
  ) {
    const parsed = Number(line.returnReason.slice(STOCK_DEDUCTED_PREFIX.length));
    if (Number.isFinite(parsed) && parsed >= 0) return parsed;
  }
  return line.qty;
}

export function applyRounding(value: number, rule: RoundingRule): number {
  if (rule === 'nearest_1') {
    return Math.round(value);
  }
  if (rule === 'nearest_5') {
    return Math.round(value / 5) * 5;
  }
  return Math.round(value * 100) / 100;
}

export interface CalculatedTotals {
  grossTotal: number;
  customerDiscount: number;
  receiptDiscount: number;
  netGrossTotal: number;
  adjustment: number;
  salesTax: number;
  netTotal: number;
  totalQty: number;
  totalDiscountValue: number;
}

export function calculateReceiptTotals(params: {
  lines: ReceiptLine[];
  customerDefaultDiscountPct: number;
  receiptDiscountEnabled: boolean;
  receiptDiscount: number;
  receiptDiscountMode?: 'pkr' | 'pct';
  receiptDiscountPct?: number;
  adjustment: number;
  taxPct: number;
  rounding: RoundingRule;
  taxOverride?: number | null;
}): CalculatedTotals {
  const {
    lines,
    customerDefaultDiscountPct,
    receiptDiscountEnabled,
    receiptDiscount,
    receiptDiscountMode = 'pkr',
    receiptDiscountPct = 0,
    adjustment,
    taxPct,
    rounding,
    taxOverride,
  } = params;

  const grossTotal = Math.round(lines.reduce((acc, l) => acc + l.lineTotal, 0) * 100) / 100;
  const totalQty = lines.reduce((acc, l) => acc + l.qty, 0);

  // Sum of inline line discounts (unit discount + percent discount)
  const totalLineDiscount = lines.reduce((acc, l) => {
    const absQty = Math.abs(l.qty);
    const fullPrice = l.rate * absQty;
    const afterLine = Math.abs(l.lineTotal);
    return acc + Math.max(0, fullPrice - afterLine);
  }, 0);

  const custDiscPct = Math.min(100, Math.max(0, customerDefaultDiscountPct || 0));
  const customerDiscount =
    grossTotal > 0 ? Math.round(grossTotal * (custDiscPct / 100) * 100) / 100 : 0;

  const afterCustomerDisc = Math.max(0, grossTotal - customerDiscount);
  const safeDiscPct = Math.min(100, Math.max(0, Number(receiptDiscountPct) || 0));
  const activeReceiptDiscount = receiptDiscountEnabled
    ? receiptDiscountMode === 'pct'
      ? Math.round(afterCustomerDisc * (safeDiscPct / 100) * 100) / 100
      : Math.max(0, Number(receiptDiscount) || 0)
    : 0;

  const netGrossTotal =
    Math.round((grossTotal - customerDiscount - activeReceiptDiscount) * 100) / 100;

  const computedTax =
    taxOverride !== undefined && taxOverride !== null
      ? taxOverride
      : Math.round(netGrossTotal * ((Number(taxPct) || 0) / 100) * 100) / 100;

  const safeAdj = Number(adjustment) || 0;
  const preRoundNet = netGrossTotal + safeAdj + computedTax;
  const netTotal = applyRounding(preRoundNet, rounding);

  return {
    grossTotal,
    customerDiscount,
    receiptDiscount: activeReceiptDiscount,
    netGrossTotal,
    adjustment: Math.round(safeAdj * 100) / 100,
    salesTax: Math.round(computedTax * 100) / 100,
    netTotal: Math.round(netTotal * 100) / 100,
    totalQty,
    totalDiscountValue:
      Math.round((totalLineDiscount + customerDiscount + activeReceiptDiscount) * 100) / 100,
  };
}

export function hashPassword(plain: string): string {
  // Deterministic lightweight hash for local offline IndexedDB auth
  let hash = 5381;
  for (let i = 0; i < plain.length; i++) {
    hash = (hash * 33) ^ plain.charCodeAt(i);
  }
  return `fp_${(hash >>> 0).toString(16)}`;
}

export const DEFAULT_GRID_COLUMNS: GridColumnConfig[] = [
  { key: 'srNo', label: 'Sr #', visible: true, locked: true },
  { key: 'productCode', label: 'Product Code', visible: true },
  { key: 'productName', label: 'Product Name', visible: true, locked: true },
  { key: 'unit', label: 'Unit', visible: true },
  { key: 'rate', label: 'Rate', visible: true },
  { key: 'qty', label: 'Qty', visible: true, locked: true },
  { key: 'unitDiscount', label: 'U.Dist', visible: true },
  { key: 'discountPct', label: 'Discount', visible: true },
  { key: 'lineTotal', label: 'Total', visible: true, locked: true },
  { key: 'delete', label: 'Delete', visible: true, locked: true },
];

export const RETURN_REASONS = [
  'Wrong item',
  'Damaged or expired',
  'Doctor changed prescription',
  'Customer changed mind',
  'Other',
];

export const PRODUCT_UNITS = [
  'Strip',
  'Box',
  'Bottle',
  'Tablet',
  'Capsule',
  'Sachet',
  'Vial',
  'Tube',
  'Pack',
  'Piece',
];

export const CARD_TERMINALS = [
  'Visa / Mastercard',
  'HBL POS Terminal',
  'Meezan POS',
  'Bank Alfalah Terminal',
];
