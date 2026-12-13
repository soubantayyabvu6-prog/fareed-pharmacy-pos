import {
  BackupPayload,
  Category,
  Customer,
  DraftState,
  Product,
  Receipt,
  Settings,
  User,
} from '../types/pos';
import {
  commitReceiptNumber,
  deleteReceiptRecord,
  exportFullBackup,
  getNextReceiptNumber,
  importFullBackup,
  initializeDatabase,
  removeCategory,
  saveCategory,
  saveCustomer,
  saveDraft,
  saveProduct,
  saveProductsBatch,
  saveReceipt,
  saveSettings,
  saveUser,
} from './indexedDb';
import { isSupabaseConfigured, subscribeToSupabaseChanges, supabaseRepository } from './supabase';

export interface PosBootstrapData {
  categories: Category[];
  products: Product[];
  customers: Customer[];
  users: User[];
  receipts: Receipt[];
  settings: Settings;
  draft: DraftState | null;
}

/**
 * Backend-agnostic storage contract for Fareed Pharmacy POS.
 * Automatically uses Supabase when VITE_SUPABASE_URL & VITE_SUPABASE_ANON_KEY
 * are present, and falls back to offline IndexedDB otherwise.
 */
export interface PosRepository {
  readonly mode: 'indexeddb' | 'supabase';
  initialize(): Promise<PosBootstrapData>;
  saveCategory(category: Category): Promise<void>;
  removeCategory(id: string): Promise<void>;
  saveProduct(product: Product): Promise<void>;
  saveProductsBatch(products: Product[]): Promise<void>;
  saveCustomer(customer: Customer): Promise<void>;
  saveUser(user: User): Promise<void>;
  saveReceipt(receipt: Receipt): Promise<void>;
  deleteReceipt(id: string): Promise<void>;
  saveSettings(settings: Settings): Promise<void>;
  saveDraft(draft: DraftState): Promise<void>;
  getNextReceiptNumber(date?: Date): Promise<string>;
  commitReceiptNumber(receiptNo: string): Promise<void>;
  exportBackup(): Promise<BackupPayload>;
  importBackup(payload: BackupPayload): Promise<void>;
  subscribeChanges?(onRemoteChange: () => void): () => void;
}

export const indexedDbRepository: PosRepository = {
  mode: 'indexeddb',
  initialize: initializeDatabase,
  saveCategory,
  removeCategory,
  saveProduct,
  saveProductsBatch,
  saveCustomer,
  saveUser,
  saveReceipt,
  deleteReceipt: deleteReceiptRecord,
  saveSettings,
  saveDraft,
  getNextReceiptNumber,
  commitReceiptNumber,
  exportBackup: exportFullBackup,
  importBackup: importFullBackup,
  subscribeChanges: () => () => {},
};

const supabaseWithRealtime: PosRepository = {
  ...supabaseRepository,
  subscribeChanges: subscribeToSupabaseChanges,
};

export const posRepository: PosRepository = isSupabaseConfigured()
  ? supabaseWithRealtime
  : indexedDbRepository;
