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
import { formatReceiptDateStamp, hashPassword } from '../utils/format';
import {
  SEED_CATEGORIES,
  SEED_CUSTOMERS,
  SEED_PRODUCTS,
  SEED_SETTINGS,
  SEED_USERS,
} from './seedData';

const DB_NAME = 'fareed_pharmacy_pos_db';
const DB_VERSION = 1;

const STORES = {
  categories: 'categories',
  products: 'products',
  customers: 'customers',
  users: 'users',
  receipts: 'receipts',
  settings: 'settings',
  draft: 'draft',
  meta: 'meta',
} as const;

let dbPromise: Promise<IDBDatabase> | null = null;

function openDB(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORES.categories)) {
        db.createObjectStore(STORES.categories, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORES.products)) {
        db.createObjectStore(STORES.products, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORES.customers)) {
        db.createObjectStore(STORES.customers, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORES.users)) {
        db.createObjectStore(STORES.users, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORES.receipts)) {
        db.createObjectStore(STORES.receipts, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORES.settings)) {
        db.createObjectStore(STORES.settings, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORES.draft)) {
        db.createObjectStore(STORES.draft, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORES.meta)) {
        db.createObjectStore(STORES.meta, { keyPath: 'id' });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  return dbPromise;
}

async function getAll<T>(storeName: string): Promise<T[]> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readonly');
    const store = tx.objectStore(storeName);
    const req = store.getAll();
    req.onsuccess = () => resolve((req.result as T[]) || []);
    req.onerror = () => reject(req.error);
  });
}

async function getOne<T>(storeName: string, key: string): Promise<T | undefined> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readonly');
    const store = tx.objectStore(storeName);
    const req = store.get(key);
    req.onsuccess = () => resolve(req.result as T | undefined);
    req.onerror = () => reject(req.error);
  });
}

async function putOne<T>(storeName: string, value: T): Promise<void> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    const store = tx.objectStore(storeName);
    const req = store.put(value);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
  });
}

async function putMany<T>(storeName: string, items: T[]): Promise<void> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    const store = tx.objectStore(storeName);
    items.forEach((item) => store.put(item));
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

async function deleteOne(storeName: string, key: string): Promise<void> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    const store = tx.objectStore(storeName);
    const req = store.delete(key);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
  });
}

async function clearStore(storeName: string): Promise<void> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    const store = tx.objectStore(storeName);
    const req = store.clear();
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
  });
}

export async function initializeDatabase(): Promise<{
  categories: Category[];
  products: Product[];
  customers: Customer[];
  users: User[];
  receipts: Receipt[];
  settings: Settings;
  draft: DraftState | null;
}> {
  const seededFlag = await getOne<{ id: string; done: boolean }>(STORES.meta, 'seeded_v1');
  if (!seededFlag?.done) {
    await putMany(STORES.categories, SEED_CATEGORIES);
    await putMany(STORES.products, SEED_PRODUCTS);
    await putMany(STORES.customers, SEED_CUSTOMERS);
    await putMany(STORES.users, SEED_USERS);
    await putOne(STORES.settings, SEED_SETTINGS);
    await putOne(STORES.meta, { id: 'seeded_v1', done: true });
  }

  const [categories, products, customers, users, receipts, settingsRow, draftRow] =
    await Promise.all([
      getAll<Category>(STORES.categories),
      getAll<Product>(STORES.products),
      getAll<Customer>(STORES.customers),
      getAll<User>(STORES.users),
      getAll<Receipt>(STORES.receipts),
      getOne<Settings>(STORES.settings, 'app_settings'),
      getOne<DraftState>(STORES.draft, 'current_draft'),
    ]);

  const settings = settingsRow || SEED_SETTINGS;
  if (!settingsRow) {
    await putOne(STORES.settings, SEED_SETTINGS);
  }

  // Upgrade untouched demo credentials to the owner's configured login once
  let finalUsers = users;
  const legacyDemoAdmin = users.find(
    (u) =>
      u.id === 'user-admin' &&
      u.username.toLowerCase() === 'admin' &&
      u.passwordHash === hashPassword('admin123')
  );
  if (legacyDemoAdmin) {
    const updatedAdmin: User = {
      ...legacyDemoAdmin,
      name: 'Souban Pharmacy',
      username: 'Soubanpharmacy',
      passwordHash: hashPassword('12345'),
      role: 'Administrator',
      isActive: true,
    };
    await putOne(STORES.users, updatedAdmin);
    finalUsers = users.map((u) => (u.id === 'user-admin' ? updatedAdmin : u));

    const legacyDemoCashier = finalUsers.find(
      (u) =>
        u.id === 'user-cashier' &&
        u.username.toLowerCase() === 'cashier' &&
        u.passwordHash === hashPassword('1234')
    );
    if (legacyDemoCashier) {
      await deleteOne(STORES.users, 'user-cashier');
      finalUsers = finalUsers.filter((u) => u.id !== 'user-cashier');
    }
  }

  return {
    categories: categories.sort((a, b) => a.displayOrder - b.displayOrder),
    products: products.sort((a, b) => a.code.localeCompare(b.code)),
    customers,
    users: finalUsers,
    receipts,
    settings,
    draft: draftRow || null,
  };
}

export async function saveCategory(cat: Category): Promise<void> {
  await putOne(STORES.categories, cat);
}

export async function removeCategory(id: string): Promise<void> {
  await deleteOne(STORES.categories, id);
}

export async function saveProduct(product: Product): Promise<void> {
  await putOne(STORES.products, product);
}

export async function saveProductsBatch(products: Product[]): Promise<void> {
  await putMany(STORES.products, products);
}

export async function saveCustomer(customer: Customer): Promise<void> {
  await putOne(STORES.customers, customer);
}

export async function saveUser(user: User): Promise<void> {
  await putOne(STORES.users, user);
}

export async function saveReceipt(receipt: Receipt): Promise<void> {
  await putOne(STORES.receipts, receipt);
}

export async function deleteReceiptRecord(id: string): Promise<void> {
  await deleteOne(STORES.receipts, id);
}

export async function saveSettings(settings: Settings): Promise<void> {
  await putOne(STORES.settings, settings);
}

export async function getDraft(): Promise<DraftState | null> {
  const row = await getOne<DraftState>(STORES.draft, 'current_draft');
  return row || null;
}

export async function saveDraft(draft: DraftState): Promise<void> {
  await putOne(STORES.draft, draft);
}

export async function getNextReceiptNumber(date: Date = new Date()): Promise<string> {
  const stamp = formatReceiptDateStamp(date);
  const metaKey = `receipt_seq_${stamp}`;
  const existingMeta = await getOne<{ id: string; seq: number }>(STORES.meta, metaKey);
  const allReceipts = await getAll<Receipt>(STORES.receipts);

  let maxFromReceipts = 0;
  const prefix = `FP-${stamp}-`;
  for (const r of allReceipts) {
    if (r.receiptNo.startsWith(prefix)) {
      const tail = Number(r.receiptNo.slice(prefix.length));
      if (!Number.isNaN(tail) && tail > maxFromReceipts) {
        maxFromReceipts = tail;
      }
    }
  }

  const nextSeq = Math.max(existingMeta?.seq || 0, maxFromReceipts) + 1;
  return `${prefix}${String(nextSeq).padStart(4, '0')}`;
}

export async function commitReceiptNumber(receiptNo: string): Promise<void> {
  const parts = receiptNo.split('-');
  if (parts.length !== 3) return;
  const stamp = parts[1];
  const seq = Number(parts[2]);
  if (Number.isNaN(seq)) return;
  const metaKey = `receipt_seq_${stamp}`;
  const existingMeta = await getOne<{ id: string; seq: number }>(STORES.meta, metaKey);
  if (!existingMeta || seq > existingMeta.seq) {
    await putOne(STORES.meta, { id: metaKey, seq });
  }
}

export async function exportFullBackup(): Promise<BackupPayload> {
  const [categories, products, customers, users, receipts, settingsRow] = await Promise.all([
    getAll<Category>(STORES.categories),
    getAll<Product>(STORES.products),
    getAll<Customer>(STORES.customers),
    getAll<User>(STORES.users),
    getAll<Receipt>(STORES.receipts),
    getOne<Settings>(STORES.settings, 'app_settings'),
  ]);

  return {
    version: 1,
    exportedAt: new Date().toISOString(),
    categories,
    products,
    customers,
    users,
    receipts,
    settings: settingsRow || SEED_SETTINGS,
  };
}

export async function importFullBackup(payload: BackupPayload): Promise<void> {
  if (!payload || payload.version !== 1 || !Array.isArray(payload.products)) {
    throw new Error('Invalid backup file structure.');
  }

  await Promise.all([
    clearStore(STORES.categories),
    clearStore(STORES.products),
    clearStore(STORES.customers),
    clearStore(STORES.users),
    clearStore(STORES.receipts),
    clearStore(STORES.settings),
  ]);

  await Promise.all([
    putMany(STORES.categories, payload.categories || SEED_CATEGORIES),
    putMany(STORES.products, payload.products || []),
    putMany(STORES.customers, payload.customers || SEED_CUSTOMERS),
    putMany(STORES.users, payload.users || SEED_USERS),
    putMany(STORES.receipts, payload.receipts || []),
    putOne(STORES.settings, payload.settings || SEED_SETTINGS),
    putOne(STORES.meta, { id: 'seeded_v1', done: true }),
  ]);
}

export async function cacheCloudSnapshot(snapshot: {
  categories: Category[];
  products: Product[];
  customers: Customer[];
  users: User[];
  receipts: Receipt[];
  settings: Settings;
}): Promise<void> {
  await Promise.all([
    clearStore(STORES.categories),
    clearStore(STORES.products),
    clearStore(STORES.customers),
    clearStore(STORES.users),
    clearStore(STORES.receipts),
    clearStore(STORES.settings),
  ]);

  await Promise.all([
    putMany(STORES.categories, snapshot.categories),
    putMany(STORES.products, snapshot.products),
    putMany(STORES.customers, snapshot.customers),
    putMany(STORES.users, snapshot.users),
    putMany(STORES.receipts, snapshot.receipts),
    putOne(STORES.settings, snapshot.settings),
    putOne(STORES.meta, { id: 'seeded_v1', done: true }),
  ]);
}

