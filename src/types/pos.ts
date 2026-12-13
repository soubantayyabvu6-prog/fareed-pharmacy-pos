export type UserRole = 'Cashier' | 'Administrator';

export type PaymentMode = 'Cash' | 'Credit' | 'Cash/Credit Card' | 'Credit Card';

export type ReceiptType = 'Sale' | 'Return' | 'Mixed';

export type ReceiptStatus = 'Saved' | 'Held' | 'Voided';

export type PrintReceiptFormat = 'Primary Receipt' | 'Gift Receipt';

export type RoundingRule = 'none' | 'nearest_1' | 'nearest_5';

export type ViewDensity = 'comfortable' | 'compact';

export type ActiveScreen = 'sale' | 'categories' | 'configuration';

export interface Category {
  id: string;
  name: string;
  icon: string;
  displayOrder: number;
  isActive: boolean;
  isDefault: boolean;
}

export interface Product {
  id: string;
  code: string;
  barcode: string;
  name: string;
  categoryId: string;
  unit: string;
  packSize: string;
  saleRate: number;
  stockQty: number | null;
  pictureUrl: string;
  isActive: boolean;
  genericName: string;
  usedFor: string;
  shelfLocation: string;
  supplierName: string;
  createdAt: string;
}

export interface Customer {
  id: string;
  code: string;
  name: string;
  phone: string;
  creditLimit: number;
  defaultDiscountPct: number;
  receivable: number;
}

export interface User {
  id: string;
  code: string;
  name: string;
  username: string;
  role: UserRole;
  passwordHash: string;
  isActive: boolean;
}

export interface ReceiptLine {
  id: string;
  receiptId: string;
  srNo: number;
  productId: string;
  productCode: string;
  productName: string;
  unit: string;
  rate: number;
  originalRate: number;
  rateOverridden: boolean;
  qty: number; // negative for return lines
  unitDiscount: number;
  discountPct: number;
  lineTotal: number;
  isReturn: boolean;
  returnReason: string;
  pictureUrl?: string;
}

export interface Receipt {
  id: string;
  receiptNo: string;
  altInvoiceNo: string;
  altInvoiceDate: string;
  dateTime: string; // ISO string
  type: ReceiptType;
  customerId: string;
  customerName: string;
  salespersonId: string;
  salespersonName: string;
  grossTotal: number;
  customerDiscount: number;
  receiptDiscountEnabled: boolean;
  receiptDiscount: number;
  receiptDiscountMode?: 'pkr' | 'pct';
  receiptDiscountPct?: number;
  netGrossTotal: number;
  adjustment: number;
  salesTax: number;
  netTotal: number;
  paymentMode: PaymentMode;
  cardTerminal: string;
  cashReceived: number;
  changeGiven: number;
  cardAmount: number;
  comments: string;
  status: ReceiptStatus;
  originalReceiptNo: string;
  voidReason: string;
  voidedBy?: string;
  voidedAt?: string;
  editedBy?: string;
  editedAt?: string;
  rateEditedByAdmin?: boolean;
  receiptFormat: PrintReceiptFormat;
  lines: ReceiptLine[];
}

export interface Settings {
  id: string;
  shopName: string;
  address: string;
  phone: string;
  headerText: string;
  footerText: string;
  taxPct: number;
  holdLimit: number;
  copies: number;
  dateFormat: 'DD/Mon/YYYY';
  currency: 'PKR';
  rounding: RoundingRule;
}

export interface GridColumnConfig {
  key: 'srNo' | 'productCode' | 'productName' | 'unit' | 'rate' | 'qty' | 'unitDiscount' | 'discountPct' | 'lineTotal' | 'delete';
  label: string;
  visible: boolean;
  locked?: boolean;
}

export interface DraftState {
  id: 'current_draft';
  editingReceiptId: string | null;
  recallingHeldId: string | null;
  receiptNo: string;
  altInvoiceNo: string;
  altInvoiceDate: string;
  dateTime: string;
  salespersonId: string;
  customerId: string;
  qtyInput: number;
  holdQtyCheckbox: boolean;
  showPictureCheckbox: boolean;
  returnMode: boolean;
  activeReturnReason: string;
  originalReceiptNo: string;
  lines: ReceiptLine[];
  receiptDiscountEnabled: boolean;
  receiptDiscount: number;
  receiptDiscountMode?: 'pkr' | 'pct';
  receiptDiscountPct?: number;
  adjustment: number;
  taxOverride: number | null;
  paymentMode: PaymentMode;
  cardTerminal: string;
  cashReceived: number;
  comments: string;
  printReceipt: boolean;
  copies: number;
  receiptFormat: PrintReceiptFormat;
}

export interface BackupPayload {
  version: 1;
  exportedAt: string;
  categories: Category[];
  products: Product[];
  customers: Customer[];
  users: User[];
  receipts: Receipt[];
  settings: Settings;
}
