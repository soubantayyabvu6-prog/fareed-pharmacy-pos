import { createClient, SupabaseClient } from '@supabase/supabase-js';
import {
  BackupPayload,
  Category,
  Customer,
  DraftState,
  PaymentMode,
  PrintReceiptFormat,
  Product,
  Receipt,
  ReceiptLine,
  ReceiptStatus,
  ReceiptType,
  RoundingRule,
  Settings,
  User,
  UserRole,
} from '../types/pos';
import { formatReceiptDateStamp, hashPassword } from '../utils/format';
import {
  cacheCloudSnapshot,
  commitReceiptNumber as commitLocalReceiptNumber,
  deleteReceiptRecord as deleteLocalReceipt,
  getDraft,
  initializeDatabase as initLocalDb,
  removeCategory as removeLocalCategory,
  saveCategory as saveLocalCategory,
  saveCustomer as saveLocalCustomer,
  saveDraft,
  saveProduct as saveLocalProduct,
  saveProductsBatch as saveLocalProductsBatch,
  saveReceipt as saveLocalReceipt,
  saveSettings as saveLocalSettings,
  saveUser as saveLocalUser,
} from './indexedDb';
import {
  SEED_CATEGORIES,
  SEED_CUSTOMERS,
  SEED_PRODUCTS,
  SEED_SETTINGS,
  SEED_USERS,
} from './seedData';
import type { PosBootstrapData, PosRepository } from './repository';

const SUPABASE_URL = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim() || '';
const SUPABASE_ANON_KEY =
  (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)?.trim() || '';

let cachedClient: SupabaseClient | null = null;
let cloudAvailable = false;

export function isSupabaseConfigured(): boolean {
  return Boolean(
    SUPABASE_URL &&
      SUPABASE_ANON_KEY &&
      SUPABASE_URL.startsWith('http') &&
      !SUPABASE_URL.includes('YOUR_')
  );
}

export function isCloudSyncActive(): boolean {
  return cloudAvailable;
}

export function getSupabaseClient(): SupabaseClient | null {
  if (!isSupabaseConfigured()) return null;
  if (!cachedClient) {
    cachedClient = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
  }
  return cachedClient;
}

export function subscribeToSupabaseChanges(onRemoteChange: () => void): () => void {
  const client = getSupabaseClient();
  if (!client || !cloudAvailable) return () => {};

  const tables = [
    'categories',
    'products',
    'customers',
    'pos_users',
    'receipts',
    'receipt_lines',
    'store_settings',
  ];

  const channel = client.channel('pos-realtime-sync');
  for (const table of tables) {
    channel.on(
      'postgres_changes',
      { event: '*', schema: 'public', table },
      () => {
        onRemoteChange();
      }
    );
  }
  channel.subscribe();

  return () => {
    void client.removeChannel(channel);
  };
}

function assertOk<T>(res: { data: T; error: { message: string } | null }, context: string): T {
  if (res.error) {
    throw new Error(`Supabase ${context} failed: ${res.error.message}`);
  }
  return res.data;
}

async function fetchAllPages<TRow>(
  client: SupabaseClient,
  table: string,
  orderColumn?: string,
  ascending = true
): Promise<TRow[]> {
  const PAGE_SIZE = 1000;
  const rows: TRow[] = [];
  let from = 0;

  while (true) {
    let query = client.from(table).select('*').range(from, from + PAGE_SIZE - 1);
    if (orderColumn) {
      query = query.order(orderColumn, { ascending });
    }
    const batch = assertOk(await query, `load ${table}`) as TRow[];
    rows.push(...batch);
    if (batch.length < PAGE_SIZE) break;
    from += PAGE_SIZE;
  }

  return rows;
}

/* ---------- Row <-> Domain Mappers ---------- */

type CategoryRow = {
  id: string;
  name: string;
  icon: string;
  display_order: number;
  is_active: boolean;
  is_default: boolean;
};

type ProductRow = {
  id: string;
  code: string;
  barcode: string;
  name: string;
  category_id: string;
  unit: string;
  pack_size: string;
  sale_rate: number | string;
  stock_qty: number | string | null;
  picture_url: string;
  is_active: boolean;
  generic_name: string;
  used_for: string;
  shelf_location: string;
  supplier_name: string;
  created_at: string;
};

type CustomerRow = {
  id: string;
  code: string;
  name: string;
  phone: string;
  credit_limit: number | string;
  default_discount_pct: number | string;
  receivable: number | string;
};

type UserRow = {
  id: string;
  code: string;
  name: string;
  username: string;
  role: string;
  password_hash: string;
  is_active: boolean;
};

type ReceiptRow = {
  id: string;
  receipt_no: string;
  alt_invoice_no: string;
  alt_invoice_date: string;
  date_time: string;
  type: string;
  customer_id: string;
  customer_name: string;
  salesperson_id: string;
  salesperson_name: string;
  gross_total: number | string;
  customer_discount: number | string;
  receipt_discount_enabled: boolean;
  receipt_discount: number | string;
  receipt_discount_mode: string;
  receipt_discount_pct: number | string;
  net_gross_total: number | string;
  adjustment: number | string;
  sales_tax: number | string;
  net_total: number | string;
  payment_mode: string;
  card_terminal: string;
  cash_received: number | string;
  change_given: number | string;
  card_amount: number | string;
  comments: string;
  status: string;
  original_receipt_no: string;
  void_reason: string;
  voided_by: string | null;
  voided_at: string | null;
  edited_by: string | null;
  edited_at: string | null;
  rate_edited_by_admin: boolean;
  receipt_format: string;
};

type ReceiptLineRow = {
  id: string;
  parent_receipt_id: string;
  receipt_no: string;
  sr_no: number;
  product_id: string;
  product_code: string;
  product_name: string;
  unit: string;
  rate: number | string;
  original_rate: number | string;
  rate_overridden: boolean;
  qty: number | string;
  unit_discount: number | string;
  discount_pct: number | string;
  line_total: number | string;
  is_return: boolean;
  return_reason: string;
  picture_url: string | null;
};

type SettingsRow = {
  id: string;
  shop_name: string;
  address: string;
  phone: string;
  header_text: string;
  footer_text: string;
  tax_pct: number | string;
  hold_limit: number;
  copies: number;
  date_format: string;
  currency: string;
  rounding: string;
};

const toCategory = (r: CategoryRow): Category => ({
  id: r.id,
  name: r.name,
  icon: r.icon,
  displayOrder: Number(r.display_order) || 1,
  isActive: Boolean(r.is_active),
  isDefault: Boolean(r.is_default),
});

const fromCategory = (c: Category): CategoryRow => ({
  id: c.id,
  name: c.name,
  icon: c.icon,
  display_order: c.displayOrder,
  is_active: c.isActive,
  is_default: c.isDefault,
});

const toProduct = (r: ProductRow): Product => ({
  id: r.id,
  code: r.code,
  barcode: r.barcode || '',
  name: r.name,
  categoryId: r.category_id,
  unit: r.unit,
  packSize: r.pack_size || '',
  saleRate: Number(r.sale_rate) || 0,
  stockQty: r.stock_qty === null || r.stock_qty === undefined ? null : Number(r.stock_qty),
  pictureUrl: r.picture_url || '',
  isActive: Boolean(r.is_active),
  genericName: r.generic_name || '',
  usedFor: r.used_for || '',
  shelfLocation: r.shelf_location || '',
  supplierName: r.supplier_name || '',
  createdAt: r.created_at || new Date().toISOString(),
});

const fromProduct = (p: Product): ProductRow => ({
  id: p.id,
  code: p.code,
  barcode: p.barcode,
  name: p.name,
  category_id: p.categoryId,
  unit: p.unit,
  pack_size: p.packSize,
  sale_rate: p.saleRate,
  stock_qty: p.stockQty,
  picture_url: p.pictureUrl,
  is_active: p.isActive,
  generic_name: p.genericName,
  used_for: p.usedFor,
  shelf_location: p.shelfLocation,
  supplier_name: p.supplierName,
  created_at: p.createdAt,
});

const toCustomer = (r: CustomerRow): Customer => ({
  id: r.id,
  code: r.code,
  name: r.name,
  phone: r.phone || '',
  creditLimit: Number(r.credit_limit) || 0,
  defaultDiscountPct: Number(r.default_discount_pct) || 0,
  receivable: Number(r.receivable) || 0,
});

const fromCustomer = (c: Customer): CustomerRow => ({
  id: c.id,
  code: c.code,
  name: c.name,
  phone: c.phone,
  credit_limit: c.creditLimit,
  default_discount_pct: c.defaultDiscountPct,
  receivable: c.receivable,
});

const toUser = (r: UserRow): User => ({
  id: r.id,
  code: r.code,
  name: r.name,
  username: r.username,
  role: (r.role as UserRole) || 'Cashier',
  passwordHash: r.password_hash,
  isActive: Boolean(r.is_active),
});

const fromUser = (u: User): UserRow => ({
  id: u.id,
  code: u.code,
  name: u.name,
  username: u.username,
  role: u.role,
  password_hash: u.passwordHash,
  is_active: u.isActive,
});

const toReceiptLine = (r: ReceiptLineRow): ReceiptLine => ({
  id: r.id,
  receiptId: r.receipt_no || r.parent_receipt_id,
  srNo: Number(r.sr_no) || 1,
  productId: r.product_id,
  productCode: r.product_code,
  productName: r.product_name,
  unit: r.unit,
  rate: Number(r.rate) || 0,
  originalRate: Number(r.original_rate) || 0,
  rateOverridden: Boolean(r.rate_overridden),
  qty: Number(r.qty) || 0,
  unitDiscount: Number(r.unit_discount) || 0,
  discountPct: Number(r.discount_pct) || 0,
  lineTotal: Number(r.line_total) || 0,
  isReturn: Boolean(r.is_return),
  returnReason: r.return_reason || '',
  pictureUrl: r.picture_url || undefined,
});

const fromReceiptLine = (l: ReceiptLine, parentReceiptId: string): ReceiptLineRow => ({
  id: l.id,
  parent_receipt_id: parentReceiptId,
  receipt_no: l.receiptId,
  sr_no: l.srNo,
  product_id: l.productId,
  product_code: l.productCode,
  product_name: l.productName,
  unit: l.unit,
  rate: l.rate,
  original_rate: l.originalRate,
  rate_overridden: l.rateOverridden,
  qty: l.qty,
  unit_discount: l.unitDiscount,
  discount_pct: l.discountPct,
  line_total: l.lineTotal,
  is_return: l.isReturn,
  return_reason: l.returnReason,
  picture_url: l.pictureUrl || null,
});

const toReceipt = (r: ReceiptRow, lines: ReceiptLine[]): Receipt => ({
  id: r.id,
  receiptNo: r.receipt_no,
  altInvoiceNo: r.alt_invoice_no || '',
  altInvoiceDate: r.alt_invoice_date || '',
  dateTime: r.date_time,
  type: (r.type as ReceiptType) || 'Sale',
  customerId: r.customer_id,
  customerName: r.customer_name,
  salespersonId: r.salesperson_id,
  salespersonName: r.salesperson_name,
  grossTotal: Number(r.gross_total) || 0,
  customerDiscount: Number(r.customer_discount) || 0,
  receiptDiscountEnabled: Boolean(r.receipt_discount_enabled),
  receiptDiscount: Number(r.receipt_discount) || 0,
  receiptDiscountMode: r.receipt_discount_mode === 'pct' ? 'pct' : 'pkr',
  receiptDiscountPct: Number(r.receipt_discount_pct) || 0,
  netGrossTotal: Number(r.net_gross_total) || 0,
  adjustment: Number(r.adjustment) || 0,
  salesTax: Number(r.sales_tax) || 0,
  netTotal: Number(r.net_total) || 0,
  paymentMode: (r.payment_mode as PaymentMode) || 'Cash',
  cardTerminal: r.card_terminal || '',
  cashReceived: Number(r.cash_received) || 0,
  changeGiven: Number(r.change_given) || 0,
  cardAmount: Number(r.card_amount) || 0,
  comments: r.comments || '',
  status: (r.status as ReceiptStatus) || 'Saved',
  originalReceiptNo: r.original_receipt_no || '',
  voidReason: r.void_reason || '',
  voidedBy: r.voided_by || undefined,
  voidedAt: r.voided_at || undefined,
  editedBy: r.edited_by || undefined,
  editedAt: r.edited_at || undefined,
  rateEditedByAdmin: Boolean(r.rate_edited_by_admin),
  receiptFormat: (r.receipt_format as PrintReceiptFormat) || 'Primary Receipt',
  lines: lines.sort((a, b) => a.srNo - b.srNo),
});

const fromReceipt = (r: Receipt): ReceiptRow => ({
  id: r.id,
  receipt_no: r.receiptNo,
  alt_invoice_no: r.altInvoiceNo,
  alt_invoice_date: r.altInvoiceDate,
  date_time: r.dateTime,
  type: r.type,
  customer_id: r.customerId,
  customer_name: r.customerName,
  salesperson_id: r.salespersonId,
  salesperson_name: r.salespersonName,
  gross_total: r.grossTotal,
  customer_discount: r.customerDiscount,
  receipt_discount_enabled: r.receiptDiscountEnabled,
  receipt_discount: r.receiptDiscount,
  receipt_discount_mode: r.receiptDiscountMode || 'pkr',
  receipt_discount_pct: r.receiptDiscountPct || 0,
  net_gross_total: r.netGrossTotal,
  adjustment: r.adjustment,
  sales_tax: r.salesTax,
  net_total: r.netTotal,
  payment_mode: r.paymentMode,
  card_terminal: r.cardTerminal,
  cash_received: r.cashReceived,
  change_given: r.changeGiven,
  card_amount: r.cardAmount,
  comments: r.comments,
  status: r.status,
  original_receipt_no: r.originalReceiptNo,
  void_reason: r.voidReason,
  voided_by: r.voidedBy || null,
  voided_at: r.voidedAt || null,
  edited_by: r.editedBy || null,
  edited_at: r.editedAt || null,
  rate_edited_by_admin: Boolean(r.rateEditedByAdmin),
  receipt_format: r.receiptFormat,
});

const toSettings = (r: SettingsRow): Settings => ({
  id: r.id,
  shopName: r.shop_name,
  address: r.address || '',
  phone: r.phone || '',
  headerText: r.header_text || '',
  footerText: r.footer_text || '',
  taxPct: Number(r.tax_pct) || 0,
  holdLimit: Number(r.hold_limit) || 18,
  copies: Number(r.copies) || 1,
  dateFormat: 'DD/Mon/YYYY',
  currency: 'PKR',
  rounding: (r.rounding as RoundingRule) || 'none',
});

const fromSettings = (s: Settings): SettingsRow => ({
  id: s.id,
  shop_name: s.shopName,
  address: s.address,
  phone: s.phone,
  header_text: s.headerText,
  footer_text: s.footerText,
  tax_pct: s.taxPct,
  hold_limit: s.holdLimit,
  copies: s.copies,
  date_format: s.dateFormat,
  currency: s.currency,
  rounding: s.rounding,
});

async function fetchAllFromSupabase(client: SupabaseClient): Promise<PosBootstrapData> {
  const [catRowsInit, prodRowsInit, custRowsInit, userRowsInit, rcptRows, lineRows, setRes, draft] =
    await Promise.all([
      fetchAllPages<CategoryRow>(client, 'categories', 'display_order', true),
      fetchAllPages<ProductRow>(client, 'products', 'code', true),
      fetchAllPages<CustomerRow>(client, 'customers'),
      fetchAllPages<UserRow>(client, 'pos_users'),
      fetchAllPages<ReceiptRow>(client, 'receipts', 'date_time', true),
      fetchAllPages<ReceiptLineRow>(client, 'receipt_lines', 'sr_no', true),
      client.from('store_settings').select('*').eq('id', 'app_settings').maybeSingle(),
      getDraft(),
    ]);

  let catRows = catRowsInit;
  let prodRows = prodRowsInit;
  let custRows = custRowsInit;
  let userRows = userRowsInit;
  let settingsRow = assertOk(setRes, 'load store_settings') as SettingsRow | null;

  // Auto-seed fresh or partially initialized Supabase project
  if (catRows.length === 0) {
    assertOk(
      await client.from('categories').upsert(SEED_CATEGORIES.map(fromCategory)),
      'seed categories'
    );
    catRows = SEED_CATEGORIES.map(fromCategory);
    if (prodRows.length === 0) {
      assertOk(
        await client.from('products').upsert(SEED_PRODUCTS.map(fromProduct)),
        'seed products'
      );
      prodRows = SEED_PRODUCTS.map(fromProduct);
    }
  }
  if (custRows.length === 0) {
    assertOk(
      await client.from('customers').upsert(SEED_CUSTOMERS.map(fromCustomer)),
      'seed customers'
    );
    custRows = SEED_CUSTOMERS.map(fromCustomer);
  }
  if (userRows.length === 0) {
    assertOk(
      await client.from('pos_users').upsert(SEED_USERS.map(fromUser)),
      'seed pos_users'
    );
    userRows = SEED_USERS.map(fromUser);
  }
  if (!settingsRow) {
    assertOk(
      await client.from('store_settings').upsert(fromSettings(SEED_SETTINGS)),
      'seed store_settings'
    );
    settingsRow = fromSettings(SEED_SETTINGS);
  }

  // Upgrade untouched demo credentials in Supabase pos_users to Soubanpharmacy / 12345
  const legacyDemoAdmin = userRows.find(
    (u) =>
      u.id === 'user-admin' &&
      u.username.toLowerCase() === 'admin' &&
      u.password_hash === hashPassword('admin123')
  );
  if (legacyDemoAdmin) {
    const upgradedAdminRow: UserRow = {
      ...legacyDemoAdmin,
      name: 'Souban Pharmacy',
      username: 'Soubanpharmacy',
      password_hash: hashPassword('12345'),
      role: 'Administrator',
      is_active: true,
    };
    assertOk(await client.from('pos_users').upsert(upgradedAdminRow), 'upgrade demo admin user');
    userRows = userRows.map((u) => (u.id === 'user-admin' ? upgradedAdminRow : u));

    const legacyDemoCashier = userRows.find(
      (u) =>
        u.id === 'user-cashier' &&
        u.username.toLowerCase() === 'cashier' &&
        u.password_hash === hashPassword('1234')
    );
    if (legacyDemoCashier) {
      assertOk(
        await client.from('pos_users').delete().eq('id', 'user-cashier'),
        'remove demo cashier user'
      );
      userRows = userRows.filter((u) => u.id !== 'user-cashier');
    }
  }

  const linesByReceipt = new Map<string, ReceiptLine[]>();
  for (const row of lineRows) {
    const mapped = toReceiptLine(row);
    const list = linesByReceipt.get(row.parent_receipt_id);
    if (list) list.push(mapped);
    else linesByReceipt.set(row.parent_receipt_id, [mapped]);
  }

  const mappedSnapshot = {
    categories: catRows.map(toCategory).sort((a, b) => a.displayOrder - b.displayOrder),
    products: prodRows.map(toProduct).sort((a, b) => a.code.localeCompare(b.code)),
    customers: custRows.map(toCustomer),
    users: userRows.map(toUser),
    receipts: rcptRows.map((r) => toReceipt(r, linesByReceipt.get(r.id) || [])),
    settings: toSettings(settingsRow),
  };

  // Mirror latest cloud snapshot to IndexedDB for seamless offline fallback
  try {
    await cacheCloudSnapshot(mappedSnapshot);
  } catch {
    // Ignore local cache write errors (e.g. restricted storage contexts)
  }

  return {
    ...mappedSnapshot,
    draft,
  };
}

export const supabaseRepository: PosRepository = {
  mode: 'supabase',

  async initialize(): Promise<PosBootstrapData> {
    const client = getSupabaseClient();
    if (!client) {
      cloudAvailable = false;
      return initLocalDb();
    }
    try {
      const data = await fetchAllFromSupabase(client);
      cloudAvailable = true;
      return data;
    } catch (err) {
      console.warn('Supabase unreachable or schema not initialized yet; falling back to IndexedDB:', err);
      cloudAvailable = false;
      return initLocalDb();
    }
  },

  async saveCategory(category: Category): Promise<void> {
    const client = getSupabaseClient();
    if (client && cloudAvailable) {
      assertOk(await client.from('categories').upsert(fromCategory(category)), 'saveCategory');
    }
    await saveLocalCategory(category);
  },

  async removeCategory(id: string): Promise<void> {
    const client = getSupabaseClient();
    if (client && cloudAvailable) {
      assertOk(await client.from('categories').delete().eq('id', id), 'removeCategory');
    }
    await removeLocalCategory(id);
  },

  async saveProduct(product: Product): Promise<void> {
    const client = getSupabaseClient();
    if (client && cloudAvailable) {
      assertOk(await client.from('products').upsert(fromProduct(product)), 'saveProduct');
    }
    await saveLocalProduct(product);
  },

  async saveProductsBatch(products: Product[]): Promise<void> {
    if (products.length === 0) return;
    const client = getSupabaseClient();
    if (client && cloudAvailable) {
      assertOk(
        await client.from('products').upsert(products.map(fromProduct)),
        'saveProductsBatch'
      );
    }
    await saveLocalProductsBatch(products);
  },

  async saveCustomer(customer: Customer): Promise<void> {
    const client = getSupabaseClient();
    if (client && cloudAvailable) {
      assertOk(await client.from('customers').upsert(fromCustomer(customer)), 'saveCustomer');
    }
    await saveLocalCustomer(customer);
  },

  async saveUser(user: User): Promise<void> {
    const client = getSupabaseClient();
    if (client && cloudAvailable) {
      assertOk(await client.from('pos_users').upsert(fromUser(user)), 'saveUser');
    }
    await saveLocalUser(user);
  },

  async saveReceipt(receipt: Receipt): Promise<void> {
    const client = getSupabaseClient();
    if (client && cloudAvailable) {
      assertOk(await client.from('receipts').upsert(fromReceipt(receipt)), 'saveReceipt');
      assertOk(
        await client.from('receipt_lines').delete().eq('parent_receipt_id', receipt.id),
        'clear old receipt_lines'
      );
      if (receipt.lines.length > 0) {
        assertOk(
          await client
            .from('receipt_lines')
            .insert(receipt.lines.map((l) => fromReceiptLine(l, receipt.id))),
          'insert receipt_lines'
        );
      }
    }
    await saveLocalReceipt(receipt);
  },

  async deleteReceipt(id: string): Promise<void> {
    const client = getSupabaseClient();
    if (client && cloudAvailable) {
      assertOk(await client.from('receipts').delete().eq('id', id), 'deleteReceipt');
    }
    await deleteLocalReceipt(id);
  },

  async saveSettings(settings: Settings): Promise<void> {
    const client = getSupabaseClient();
    if (client && cloudAvailable) {
      assertOk(await client.from('store_settings').upsert(fromSettings(settings)), 'saveSettings');
    }
    await saveLocalSettings(settings);
  },

  async saveDraft(draft: DraftState): Promise<void> {
    await saveDraft(draft);
  },

  async getNextReceiptNumber(date: Date = new Date()): Promise<string> {
    const stamp = formatReceiptDateStamp(date);
    const prefix = `FP-${stamp}-`;
    const client = getSupabaseClient();

    if (!client || !cloudAvailable) {
      const { getNextReceiptNumber: getLocalNext } = await import('./indexedDb');
      return getLocalNext(date);
    }

    try {
      const [seqRes, rcptRes] = await Promise.all([
        client.from('receipt_sequences').select('seq').eq('stamp', stamp).maybeSingle(),
        client.from('receipts').select('receipt_no').ilike('receipt_no', `${prefix}%`),
      ]);
      const seqRow = assertOk(seqRes, 'read sequence') as { seq: number } | null;
      const rcptRows = assertOk(rcptRes, 'scan receipt numbers') as Array<{ receipt_no: string }>;

      let maxFromReceipts = 0;
      for (const row of rcptRows) {
        if (row.receipt_no.startsWith(prefix)) {
          const tail = Number(row.receipt_no.slice(prefix.length));
          if (!Number.isNaN(tail) && tail > maxFromReceipts) {
            maxFromReceipts = tail;
          }
        }
      }
      const nextSeq = Math.max(seqRow?.seq || 0, maxFromReceipts) + 1;
      return `${prefix}${String(nextSeq).padStart(4, '0')}`;
    } catch {
      const { getNextReceiptNumber: getLocalNext } = await import('./indexedDb');
      return getLocalNext(date);
    }
  },

  async commitReceiptNumber(receiptNo: string): Promise<void> {
    const client = getSupabaseClient();
    if (client && cloudAvailable) {
      const parts = receiptNo.split('-');
      if (parts.length === 3) {
        const stamp = parts[1];
        const seq = Number(parts[2]);
        if (!Number.isNaN(seq)) {
          const existing = await client
            .from('receipt_sequences')
            .select('seq')
            .eq('stamp', stamp)
            .maybeSingle();
          const prevSeq = (existing.data as { seq: number } | null)?.seq || 0;
          if (seq > prevSeq) {
            assertOk(
              await client.from('receipt_sequences').upsert({ stamp, seq }),
              'commitReceiptNumber'
            );
          }
        }
      }
    }
    await commitLocalReceiptNumber(receiptNo);
  },

  async exportBackup(): Promise<BackupPayload> {
    const client = getSupabaseClient();
    if (!client || !cloudAvailable) {
      const { exportFullBackup } = await import('./indexedDb');
      return exportFullBackup();
    }
    const data = await fetchAllFromSupabase(client);
    return {
      version: 1,
      exportedAt: new Date().toISOString(),
      categories: data.categories,
      products: data.products,
      customers: data.customers,
      users: data.users,
      receipts: data.receipts,
      settings: data.settings,
    };
  },

  async importBackup(payload: BackupPayload): Promise<void> {
    const { importFullBackup } = await import('./indexedDb');
    await importFullBackup(payload);

    const client = getSupabaseClient();
    if (!client || !cloudAvailable) return;

    assertOk(await client.from('receipt_lines').delete().neq('id', ''), 'clear receipt_lines');
    assertOk(await client.from('receipts').delete().neq('id', ''), 'clear receipts');
    assertOk(await client.from('products').delete().neq('id', ''), 'clear products');
    assertOk(await client.from('categories').delete().neq('id', ''), 'clear categories');
    assertOk(await client.from('customers').delete().neq('id', ''), 'clear customers');
    assertOk(await client.from('pos_users').delete().neq('id', ''), 'clear pos_users');

    const cats = payload.categories?.length ? payload.categories : SEED_CATEGORIES;
    const custs = payload.customers?.length ? payload.customers : SEED_CUSTOMERS;
    const usrs = payload.users?.length ? payload.users : SEED_USERS;
    const sett = payload.settings || SEED_SETTINGS;

    assertOk(await client.from('categories').upsert(cats.map(fromCategory)), 'import categories');
    if (payload.products?.length) {
      assertOk(
        await client.from('products').upsert(payload.products.map(fromProduct)),
        'import products'
      );
    }
    assertOk(await client.from('customers').upsert(custs.map(fromCustomer)), 'import customers');
    assertOk(await client.from('pos_users').upsert(usrs.map(fromUser)), 'import pos_users');
    assertOk(await client.from('store_settings').upsert(fromSettings(sett)), 'import settings');

    if (payload.receipts?.length) {
      assertOk(
        await client.from('receipts').upsert(payload.receipts.map(fromReceipt)),
        'import receipts'
      );
      const allLines = payload.receipts.flatMap((r) =>
        r.lines.map((l) => fromReceiptLine(l, r.id))
      );
      if (allLines.length > 0) {
        assertOk(await client.from('receipt_lines').upsert(allLines), 'import receipt_lines');
      }
    }
  },
};
