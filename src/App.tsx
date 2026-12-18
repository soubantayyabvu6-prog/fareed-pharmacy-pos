import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, MotionConfig } from 'motion/react';
import { CheckCircle2, AlertCircle } from 'lucide-react';
import {
  ActiveScreen,
  BackupPayload,
  Category,
  Customer,
  DraftState,
  GridColumnConfig,
  PaymentMode,
  Product,
  Receipt,
  ReceiptLine,
  ReceiptType,
  Settings,
  User,
  ViewDensity,
} from './types/pos';
import { posRepository } from './db/repository';
import { SEED_SETTINGS } from './db/seedData';
import {
  CARD_TERMINALS,
  DEFAULT_GRID_COLUMNS,
  calculateReceiptTotals,
  encodeSaleStockDeducted,
  formatInputDate,
  getSaleLineDeductedQty,
  isOutsideLine,
} from './utils/format';
import { LoginScreen } from './components/LoginScreen';
import { TopNav } from './components/TopNav';
import { StatusBar } from './components/StatusBar';
import { SaleAndReturnScreen } from './components/SaleAndReturnScreen';
import { CategoriesScreen, CategorySheetModal } from './components/CategoriesScreen';
import { ProductFormModal } from './components/ProductFormModal';
import { SearchReceiptPanel } from './components/SearchReceiptPanel';
import { ConfigurationScreen } from './components/ConfigurationScreen';
import { ReceiptPrintModal } from './components/ReceiptPrintModal';
import {
  AltInvoiceDialog,
  ConfirmDialog,
  CustomerLookupDialog,
  GridSettingsDialog,
  ProductFinderDialog,
  QuickAddCustomerDialog,
  ReturnReasonDialog,
  SalespersonLookupDialog,
  VoidReceiptDialog,
} from './components/Dialogs';

interface ToastMessage {
  id: number;
  text: string;
  tone: 'success' | 'warning' | 'danger';
}

function makeFreshDraft(params: {
  receiptNo: string;
  salespersonId: string;
  defaultCustomerId: string;
  defaultCopies: number;
}): DraftState {
  return {
    id: 'current_draft',
    editingReceiptId: null,
    recallingHeldId: null,
    receiptNo: params.receiptNo,
    altInvoiceNo: '',
    altInvoiceDate: '',
    dateTime: new Date().toISOString(),
    salespersonId: params.salespersonId,
    customerId: params.defaultCustomerId,
    qtyInput: 1,
    holdQtyCheckbox: true,
    showPictureCheckbox: true,
    returnMode: false,
    activeReturnReason: '',
    originalReceiptNo: '',
    lines: [],
    receiptDiscountEnabled: false,
    receiptDiscount: 0,
    receiptDiscountMode: 'pkr',
    receiptDiscountPct: 0,
    adjustment: 0,
    taxOverride: null,
    paymentMode: 'Cash',
    cardTerminal: CARD_TERMINALS[0],
    cashReceived: 0,
    comments: '',
    printReceipt: true,
    copies: params.defaultCopies,
    receiptFormat: 'Primary Receipt',
  };
}

export default function App() {
  const [loading, setLoading] = useState(true);
  const [categories, setCategories] = useState<Category[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [users, setUsers] = useState<User[]>([]);
  const [receipts, setReceipts] = useState<Receipt[]>([]);
  const [settings, setSettings] = useState<Settings>(SEED_SETTINGS);

  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [activeScreen, setActiveScreen] = useState<ActiveScreen>('sale');
  const [draft, setDraft] = useState<DraftState | null>(null);

  // Saved receipt browsing / view mode
  const [loadedSavedReceipt, setLoadedSavedReceipt] = useState<Receipt | null>(null);
  const [isViewOnlySaved, setIsViewOnlySaved] = useState(false);

  // Grid preferences (persisted in localStorage)
  const [columns, setColumns] = useState<GridColumnConfig[]>(() => {
    try {
      const saved = localStorage.getItem('fp_grid_columns');
      return saved ? (JSON.parse(saved) as GridColumnConfig[]) : DEFAULT_GRID_COLUMNS;
    } catch {
      return DEFAULT_GRID_COLUMNS;
    }
  });
  const [viewDensity, setViewDensity] = useState<ViewDensity>(() => {
    const saved = localStorage.getItem('fp_view_density');
    return saved === 'compact' ? 'compact' : 'comfortable';
  });

  // Modals & Drawers
  const [productFinderOpen, setProductFinderOpen] = useState(false);
  const [returnReasonModal, setReturnReasonModal] = useState<{
    open: boolean;
    lineId?: string;
  }>({ open: false });
  const [altInvoiceOpen, setAltInvoiceOpen] = useState(false);
  const [gridSettingsOpen, setGridSettingsOpen] = useState(false);
  const [customerLookupOpen, setCustomerLookupOpen] = useState(false);
  const [quickAddCustomerOpen, setQuickAddCustomerOpen] = useState(false);
  const [salespersonLookupOpen, setSalespersonLookupOpen] = useState(false);
  const [searchReceiptState, setSearchReceiptState] = useState<{
    open: boolean;
    pickOriginalMode: boolean;
  }>({ open: false, pickOriginalMode: false });

  const [productFormState, setProductFormState] = useState<{
    open: boolean;
    editing: Product | null;
    defaultCategoryId?: string;
  }>({ open: false, editing: null });

  const [categorySheetState, setCategorySheetState] = useState<{
    open: boolean;
    editing: Category | null;
  }>({ open: false, editing: null });

  const [confirmDiscardOpen, setConfirmDiscardOpen] = useState(false);
  const [creditOverrideState, setCreditOverrideState] = useState<{
    open: boolean;
    shouldPrint?: boolean;
  }>({ open: false });
  const [voidModalReceipt, setVoidModalReceipt] = useState<Receipt | null>(null);
  const [printPreview, setPrintPreview] = useState<{
    receipt: Receipt;
    copies: number;
  } | null>(null);

  const [toast, setToast] = useState<ToastMessage | null>(null);
  const productSearchInputRef = useRef<HTMLInputElement | null>(null);
  const savingReceiptRef = useRef(false);
  const customDateEditedRef = useRef(false);

  const showToast = useCallback(
    (text: string, tone: 'success' | 'warning' | 'danger' = 'success') => {
      const id = Date.now();
      setToast({ id, text, tone });
      setTimeout(() => {
        setToast((curr) => (curr?.id === id ? null : curr));
      }, 3200);
    },
    []
  );

  // Initialize repository (IndexedDB locally, or remote backend when configured) on mount
  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const data = await posRepository.initialize();
        if (!mounted) return;
        setCategories(data.categories);
        setProducts(data.products);
        setCustomers(data.customers);
        setUsers(data.users);
        setReceipts(data.receipts);
        setSettings(data.settings);

        const now = new Date();
        const todayStamp = formatInputDate(now);
        const nextNo = await posRepository.getNextReceiptNumber(now);
        customDateEditedRef.current = false;

        if (data.draft && !data.draft.editingReceiptId && data.draft.lines.length > 0) {
          const isStaleDay =
            !data.draft.recallingHeldId && formatInputDate(data.draft.dateTime) !== todayStamp;
          setDraft(
            isStaleDay
              ? {
                  ...data.draft,
                  dateTime: now.toISOString(),
                  receiptNo: nextNo,
                }
              : data.draft
          );
        } else {
          setDraft(
            makeFreshDraft({
              receiptNo: nextNo,
              salespersonId: data.users[0]?.id || '',
              defaultCustomerId: data.customers[0]?.id || 'cust-walkin',
              defaultCopies: data.settings.copies,
            })
          );
        }
      } catch (err) {
        console.error('POS initialization failed:', err);
        if (mounted) {
          showToast('Could not initialize local POS store.', 'danger');
        }
      } finally {
        if (mounted) setLoading(false);
      }
    })();
    return () => {
      mounted = false;
    };
  }, [showToast]);

  // Auto-save current draft locally so refresh never loses work
  useEffect(() => {
    if (!draft || isViewOnlySaved) return;
    posRepository.saveDraft(draft).catch(() => {});
  }, [draft, isViewOnlySaved]);

  // Live Supabase multi-terminal sync (realtime changes + tab focus refresh)
  const cloudSyncTimerRef = useRef<number | null>(null);
  useEffect(() => {
    if (loading || posRepository.mode !== 'supabase' || !posRepository.subscribeChanges) {
      return;
    }

    const syncFromCloud = async () => {
      try {
        const data = await posRepository.initialize();
        setCategories(data.categories);
        setProducts(data.products);
        setCustomers(data.customers);
        setUsers(data.users);
        setReceipts(data.receipts);
        setSettings(data.settings);

        const nextNo = await posRepository.getNextReceiptNumber(new Date());
        setDraft((prev) => {
          if (
            !prev ||
            prev.editingReceiptId ||
            prev.recallingHeldId ||
            prev.lines.length > 0 ||
            customDateEditedRef.current
          ) {
            return prev;
          }
          return {
            ...prev,
            receiptNo: nextNo,
          };
        });
      } catch {
        // Ignore transient background sync errors
      }
    };

    const scheduleSync = () => {
      if (cloudSyncTimerRef.current !== null) {
        window.clearTimeout(cloudSyncTimerRef.current);
      }
      cloudSyncTimerRef.current = window.setTimeout(() => {
        cloudSyncTimerRef.current = null;
        void syncFromCloud();
      }, 900);
    };

    const unsubscribe = posRepository.subscribeChanges(scheduleSync);
    const onFocusSync = () => scheduleSync();
    window.addEventListener('focus', onFocusSync);

    return () => {
      unsubscribe();
      window.removeEventListener('focus', onFocusSync);
      if (cloudSyncTimerRef.current !== null) {
        window.clearTimeout(cloudSyncTimerRef.current);
      }
    };
  }, [loading]);

  // Auto-sync empty draft if the calendar day rolls over while tab remains open
  useEffect(() => {
    const syncRolloverIfNeeded = async () => {
      if (
        !draft ||
        isViewOnlySaved ||
        draft.editingReceiptId ||
        draft.recallingHeldId ||
        customDateEditedRef.current ||
        draft.lines.length > 0
      ) {
        return;
      }
      const now = new Date();
      if (formatInputDate(draft.dateTime) === formatInputDate(now)) return;
      try {
        const nextNo = await posRepository.getNextReceiptNumber(now);
        setDraft((prev) => {
          if (
            !prev ||
            prev.editingReceiptId ||
            prev.recallingHeldId ||
            prev.lines.length > 0 ||
            customDateEditedRef.current ||
            formatInputDate(prev.dateTime) === formatInputDate(now)
          ) {
            return prev;
          }
          return {
            ...prev,
            dateTime: now.toISOString(),
            receiptNo: nextNo,
          };
        });
      } catch {
        // Ignore transient offline errors during background rollover check
      }
    };

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        void syncRolloverIfNeeded();
      }
    };

    window.addEventListener('focus', syncRolloverIfNeeded);
    document.addEventListener('visibilitychange', handleVisibility);
    const intervalId = window.setInterval(syncRolloverIfNeeded, 30_000);
    return () => {
      window.removeEventListener('focus', syncRolloverIfNeeded);
      document.removeEventListener('visibilitychange', handleVisibility);
      window.clearInterval(intervalId);
    };
  }, [draft, isViewOnlySaved]);

  const handleLogin = async (user: User) => {
    setCurrentUser(user);
    setActiveScreen('sale');
    if (draft && !draft.editingReceiptId && !draft.recallingHeldId) {
      const now = new Date();
      const todayStamp = formatInputDate(now);
      const isStaleDay = formatInputDate(draft.dateTime) !== todayStamp;
      if (draft.lines.length === 0 || isStaleDay) {
        customDateEditedRef.current = false;
        const nextNo = await posRepository.getNextReceiptNumber(now);
        setDraft((prev) =>
          prev
            ? {
                ...prev,
                receiptNo: nextNo,
                dateTime: now.toISOString(),
                ...(prev.lines.length === 0
                  ? { salespersonId: user.id, copies: settings.copies }
                  : {}),
              }
            : prev
        );
      }
    }
    setTimeout(() => productSearchInputRef.current?.focus(), 60);
  };

  const handleLogOff = () => {
    setCurrentUser(null);
    setSearchReceiptState({ open: false, pickOriginalMode: false });
  };

  const startFreshReceipt = useCallback(
    async (overrideUser?: User) => {
      customDateEditedRef.current = false;
      const nextNo = await posRepository.getNextReceiptNumber(new Date());
      const spId = overrideUser?.id || currentUser?.id || users[0]?.id || '';
      const fresh = makeFreshDraft({
        receiptNo: nextNo,
        salespersonId: spId,
        defaultCustomerId: customers[0]?.id || 'cust-walkin',
        defaultCopies: settings.copies,
      });
      setLoadedSavedReceipt(null);
      setIsViewOnlySaved(false);
      setDraft(fresh);
      setActiveScreen('sale');
      setTimeout(() => productSearchInputRef.current?.focus(), 30);
    },
    [currentUser, users, customers, settings.copies]
  );

  // Switch payment mode to Cash automatically when netTotal becomes negative
  const prevNetTotalRef = useRef<number>(0);
  useEffect(() => {
    if (!draft || isViewOnlySaved) return;
    const customer = customers.find((c) => c.id === draft.customerId) || customers[0];
    const totals = calculateReceiptTotals({
      lines: draft.lines,
      customerDefaultDiscountPct: customer?.defaultDiscountPct || 0,
      receiptDiscountEnabled: draft.receiptDiscountEnabled,
      receiptDiscount: draft.receiptDiscount,
      receiptDiscountMode: draft.receiptDiscountMode,
      receiptDiscountPct: draft.receiptDiscountPct,
      adjustment: draft.adjustment,
      taxPct: settings.taxPct,
      rounding: settings.rounding,
      taxOverride: draft.taxOverride,
    });
    if (totals.netTotal < 0 && prevNetTotalRef.current >= 0 && draft.paymentMode !== 'Cash') {
      setDraft((prev) => (prev ? { ...prev, paymentMode: 'Cash' } : prev));
    }
    prevNetTotalRef.current = totals.netTotal;
  }, [draft, customers, settings, isViewOnlySaved]);

  // Execute Save Receipt
  const executeSaveReceipt = useCallback(
    async (allowCreditOverride = false, shouldPrintOverride?: boolean) => {
      if (!draft || !currentUser || isViewOnlySaved || savingReceiptRef.current) return;
      if (draft.lines.length === 0) {
        showToast('Cannot save an empty receipt.', 'danger');
        return;
      }

      const missingReason = draft.lines.some((l) => l.isReturn && !l.returnReason.trim());
      if (missingReason) {
        showToast('Every return line requires a return reason (F7).', 'danger');
        setReturnReasonModal({ open: true });
        return;
      }

      const customer = customers.find((c) => c.id === draft.customerId) || customers[0];
      const salesperson = users.find((u) => u.id === draft.salespersonId) || currentUser;

      const totals = calculateReceiptTotals({
        lines: draft.lines,
        customerDefaultDiscountPct: customer?.defaultDiscountPct || 0,
        receiptDiscountEnabled: draft.receiptDiscountEnabled,
        receiptDiscount: draft.receiptDiscount,
        receiptDiscountMode: draft.receiptDiscountMode,
        receiptDiscountPct: draft.receiptDiscountPct,
        adjustment: draft.adjustment,
        taxPct: settings.taxPct,
        rounding: settings.rounding,
        taxOverride: draft.taxOverride,
      });

      const isRefund = totals.netTotal < 0;
      const absNet = Math.abs(totals.netTotal);

      // Payment mode validation (PRD Section 11)
      // If cashReceived is left blank (0) in Cash mode, treat as exact cash paid/refunded.
      // If user explicitly enters a smaller non-zero partial amount, warn & focus the cash input.
      const effectiveCashReceived =
        draft.paymentMode === 'Cash' && draft.cashReceived === 0 ? absNet : draft.cashReceived;

      if (draft.paymentMode === 'Cash' && effectiveCashReceived < absNet) {
        showToast(
          `Enter Receipt Cash (or click Exact) — short by PKR ${(absNet - effectiveCashReceived).toFixed(2)}.`,
          'warning'
        );
        const cashEl = document.getElementById('pos-receipt-cash') as HTMLInputElement | null;
        if (cashEl) {
          cashEl.focus();
          cashEl.select();
        }
        return;
      }

      const existingPrior = draft.editingReceiptId
        ? receipts.find((r) => r.id === draft.editingReceiptId)
        : undefined;

      if (draft.paymentMode === 'Cash/Credit Card' && draft.cashReceived > absNet) {
        showToast(
          `Cash part (${draft.cashReceived.toFixed(2)}) cannot exceed net bill (${absNet.toFixed(2)}).`,
          'warning'
        );
        const cashEl = document.getElementById('pos-receipt-cash') as HTMLInputElement | null;
        if (cashEl) {
          cashEl.focus();
          cashEl.select();
        }
        return;
      }

      if (draft.paymentMode === 'Credit') {
        if (!customer || customer.id === 'cust-walkin') {
          showToast('Credit payment requires selecting a registered customer.', 'danger');
          setCustomerLookupOpen(true);
          return;
        }
        const priorCredit =
          existingPrior &&
          existingPrior.status === 'Saved' &&
          existingPrior.paymentMode === 'Credit' &&
          existingPrior.customerId === customer.id
            ? existingPrior.netTotal
            : 0;
        const projectedReceivable = customer.receivable - priorCredit + totals.netTotal;
        if (projectedReceivable > customer.creditLimit && !allowCreditOverride) {
          if (currentUser.role === 'Administrator') {
            setCreditOverrideState({ open: true, shouldPrint: shouldPrintOverride });
            return;
          } else {
            showToast(
              `Credit limit exceeded (${customer.creditLimit.toFixed(2)} PKR). Administrator override required.`,
              'danger'
            );
            return;
          }
        }
      }

      // Determine Receipt Type (Sale, Return, Mixed)
      const hasSale = draft.lines.some((l) => !l.isReturn);
      const hasReturn = draft.lines.some((l) => l.isReturn);
      const receiptType: ReceiptType =
        hasSale && hasReturn ? 'Mixed' : hasReturn ? 'Return' : 'Sale';

      // Ensure new non-custom-date receipts never accidentally save with a stale prior-day timestamp
      const now = new Date();
      const effectiveDateTime =
        !draft.editingReceiptId &&
        !draft.recallingHeldId &&
        !customDateEditedRef.current &&
        formatInputDate(draft.dateTime) !== formatInputDate(now)
          ? now.toISOString()
          : draft.dateTime;

      let cashReceived = effectiveCashReceived;
      let changeGiven = 0;
      let cardAmount = 0;

      if (draft.paymentMode === 'Cash') {
        changeGiven = Math.max(0, Math.round((cashReceived - absNet) * 100) / 100);
      } else if (draft.paymentMode === 'Credit') {
        cashReceived = 0;
        changeGiven = 0;
      } else if (draft.paymentMode === 'Credit Card') {
        cashReceived = 0;
        cardAmount = totals.netTotal;
      } else if (draft.paymentMode === 'Cash/Credit Card') {
        cardAmount = Math.max(0, Math.round((absNet - cashReceived) * 100) / 100);
      }

      const finalId =
        draft.editingReceiptId ||
        draft.recallingHeldId ||
        `rcpt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

      const rateEditedByAdmin = draft.lines.some((l) => l.rateOverridden);

      savingReceiptRef.current = true;
      try {
        // Determine final Receipt #
        let finalReceiptNo = draft.receiptNo;
        if (draft.recallingHeldId || !draft.editingReceiptId) {
          finalReceiptNo = await posRepository.getNextReceiptNumber(new Date(effectiveDateTime));
        }

        // Track exact store stock deducted so zero-stock & outside purchases stay at 0 and never add phantom stock
        const priorRestoreMap = new Map<string, number>();
        if (existingPrior && existingPrior.status === 'Saved') {
          for (const oldLine of existingPrior.lines) {
            if (isOutsideLine(oldLine)) continue;
            priorRestoreMap.set(
              oldLine.productId,
              (priorRestoreMap.get(oldLine.productId) || 0) + getSaleLineDeductedQty(oldLine)
            );
          }
        }

        const runningAvailable = new Map<string, number>();
        products.forEach((p) => {
          if (p.stockQty !== null) {
            runningAvailable.set(
              p.id,
              Math.max(0, Math.round((p.stockQty + (priorRestoreMap.get(p.id) || 0)) * 100) / 100)
            );
          }
        });

        const newDeltaMap = new Map<string, number>();
        const normalizedLines = draft.lines.map((l) => {
          const lineWithId = { ...l, receiptId: finalReceiptNo };
          if (isOutsideLine(lineWithId)) {
            return lineWithId;
          }
          if (lineWithId.isReturn) {
            const addedBack = Math.abs(lineWithId.qty);
            if (runningAvailable.has(lineWithId.productId)) {
              runningAvailable.set(
                lineWithId.productId,
                (runningAvailable.get(lineWithId.productId) || 0) + addedBack
              );
            }
            newDeltaMap.set(
              lineWithId.productId,
              (newDeltaMap.get(lineWithId.productId) || 0) + addedBack
            );
            return lineWithId;
          }

          if (!runningAvailable.has(lineWithId.productId)) {
            return lineWithId;
          }
          const avail = Math.max(0, runningAvailable.get(lineWithId.productId) || 0);
          const deducted = Math.min(avail, Math.max(0, lineWithId.qty));
          runningAvailable.set(lineWithId.productId, Math.max(0, avail - deducted));
          newDeltaMap.set(
            lineWithId.productId,
            (newDeltaMap.get(lineWithId.productId) || 0) - deducted
          );
          return {
            ...lineWithId,
            returnReason: encodeSaleStockDeducted(deducted),
          };
        });

        let savedRecord: Receipt = {
          id: finalId,
          receiptNo: finalReceiptNo,
          altInvoiceNo: draft.altInvoiceNo,
          altInvoiceDate: draft.altInvoiceDate,
          dateTime: effectiveDateTime,
          type: receiptType,
          customerId: customer?.id || 'cust-walkin',
          customerName: customer?.name || 'Walk-in Customer',
          salespersonId: salesperson.id,
          salespersonName: salesperson.name,
          grossTotal: totals.grossTotal,
          customerDiscount: totals.customerDiscount,
          receiptDiscountEnabled: draft.receiptDiscountEnabled,
          receiptDiscount: totals.receiptDiscount,
          receiptDiscountMode: draft.receiptDiscountMode,
          receiptDiscountPct: draft.receiptDiscountPct,
          netGrossTotal: totals.netGrossTotal,
          adjustment: totals.adjustment,
          salesTax: totals.salesTax,
          netTotal: totals.netTotal,
          paymentMode: draft.paymentMode,
          cardTerminal: draft.cardTerminal,
          cashReceived,
          changeGiven,
          cardAmount,
          comments: draft.comments,
          status: 'Saved',
          originalReceiptNo: draft.originalReceiptNo,
          voidReason: '',
          editedBy: draft.editingReceiptId ? currentUser.name : existingPrior?.editedBy,
          editedAt: draft.editingReceiptId ? new Date().toISOString() : existingPrior?.editedAt,
          rateEditedByAdmin,
          receiptFormat: draft.receiptFormat,
          lines: normalizedLines,
        };

        try {
          await posRepository.saveReceipt(savedRecord);
        } catch (saveErr) {
          const msg = saveErr instanceof Error ? saveErr.message : String(saveErr);
          const isDupReceiptNo =
            !draft.editingReceiptId &&
            !draft.recallingHeldId &&
            /23505|duplicate key|receipts_receipt_no_key|receipt_no/i.test(msg);

          if (!isDupReceiptNo) {
            throw saveErr;
          }

          let retryNo = await posRepository.getNextReceiptNumber(new Date(effectiveDateTime));
          if (retryNo === finalReceiptNo) {
            const parts = finalReceiptNo.split('-');
            if (parts.length === 3) {
              const nextSeq = (Number(parts[2]) || 0) + 1;
              retryNo = `${parts[0]}-${parts[1]}-${String(nextSeq).padStart(4, '0')}`;
            }
          }
          finalReceiptNo = retryNo;
          savedRecord = {
            ...savedRecord,
            receiptNo: finalReceiptNo,
            lines: savedRecord.lines.map((l) => ({ ...l, receiptId: finalReceiptNo })),
          };
          await posRepository.saveReceipt(savedRecord);
        }

        await posRepository.commitReceiptNumber(finalReceiptNo);

        const updatedProducts = products.map((p) => {
          if (p.stockQty === null) return p;
          const netDelta = (priorRestoreMap.get(p.id) || 0) + (newDeltaMap.get(p.id) || 0);
          if (!netDelta) return p;
          return {
            ...p,
            stockQty: Math.max(0, Math.round((p.stockQty + netDelta) * 100) / 100),
          };
        });
        const changedProducts = updatedProducts.filter((p, idx) => p !== products[idx]);
        if (changedProducts.length > 0) {
          await posRepository.saveProductsBatch(changedProducts);
        }
        setProducts(updatedProducts);

        // Update Customer Receivable if Credit mode (undo prior if editing)
        let nextCustomers = [...customers];
        if (existingPrior && existingPrior.status === 'Saved' && existingPrior.paymentMode === 'Credit') {
          nextCustomers = nextCustomers.map((c) =>
            c.id === existingPrior.customerId
              ? { ...c, receivable: Math.max(0, Math.round((c.receivable - existingPrior.netTotal) * 100) / 100) }
              : c
          );
        }
        if (savedRecord.paymentMode === 'Credit' && customer) {
          nextCustomers = nextCustomers.map((c) =>
            c.id === customer.id
              ? { ...c, receivable: Math.max(0, Math.round((c.receivable + savedRecord.netTotal) * 100) / 100) }
              : c
          );
        }
        for (const c of nextCustomers) {
          const orig = customers.find((oc) => oc.id === c.id);
          if (orig && orig.receivable !== c.receivable) {
            await posRepository.saveCustomer(c);
          }
        }
        setCustomers(nextCustomers);

        setReceipts((prev) => {
          const filtered = prev.filter((r) => r.id !== savedRecord.id);
          return [...filtered, savedRecord];
        });

        const copiesToPrint = draft.copies || settings.copies;
        const shouldPrint =
          shouldPrintOverride !== undefined ? shouldPrintOverride : draft.printReceipt;

        await startFreshReceipt();
        showToast(isRefund ? 'Refund receipt saved' : 'Receipt saved', 'success');

        if (shouldPrint) {
          setPrintPreview({ receipt: savedRecord, copies: copiesToPrint });
        }
      } catch (err) {
        console.error('Failed to save receipt:', err);
        showToast(
          err instanceof Error ? `Could not save receipt: ${err.message}` : 'Could not save receipt. Please try again.',
          'danger'
        );
      } finally {
        savingReceiptRef.current = false;
      }
    },
    [
      draft,
      currentUser,
      isViewOnlySaved,
      customers,
      users,
      settings,
      receipts,
      products,
      startFreshReceipt,
      showToast,
    ]
  );

  // Hold Receipt (F8)
  const handleHoldReceipt = useCallback(async () => {
    if (!draft || !currentUser || isViewOnlySaved || draft.lines.length === 0) return;
    const heldList = receipts.filter((r) => r.status === 'Held');
    if (!draft.recallingHeldId && heldList.length >= settings.holdLimit) {
      showToast(`Hold limit (${settings.holdLimit}) reached.`, 'warning');
      return;
    }

    const customer = customers.find((c) => c.id === draft.customerId) || customers[0];
    const salesperson = users.find((u) => u.id === draft.salespersonId) || currentUser;
    const totals = calculateReceiptTotals({
      lines: draft.lines,
      customerDefaultDiscountPct: customer?.defaultDiscountPct || 0,
      receiptDiscountEnabled: draft.receiptDiscountEnabled,
      receiptDiscount: draft.receiptDiscount,
      receiptDiscountMode: draft.receiptDiscountMode,
      receiptDiscountPct: draft.receiptDiscountPct,
      adjustment: draft.adjustment,
      taxPct: settings.taxPct,
      rounding: settings.rounding,
      taxOverride: draft.taxOverride,
    });

    const heldId = draft.recallingHeldId || `held-${Date.now()}`;
    const heldRecord: Receipt = {
      id: heldId,
      receiptNo: draft.receiptNo,
      altInvoiceNo: draft.altInvoiceNo,
      altInvoiceDate: draft.altInvoiceDate,
      dateTime: draft.dateTime,
      type: draft.lines.some((l) => l.isReturn) ? 'Return' : 'Sale',
      customerId: customer?.id || 'cust-walkin',
      customerName: customer?.name || 'Walk-in Customer',
      salespersonId: salesperson.id,
      salespersonName: salesperson.name,
      grossTotal: totals.grossTotal,
      customerDiscount: totals.customerDiscount,
      receiptDiscountEnabled: draft.receiptDiscountEnabled,
      receiptDiscount: totals.receiptDiscount,
      receiptDiscountMode: draft.receiptDiscountMode,
      receiptDiscountPct: draft.receiptDiscountPct,
      netGrossTotal: totals.netGrossTotal,
      adjustment: totals.adjustment,
      salesTax: totals.salesTax,
      netTotal: totals.netTotal,
      paymentMode: draft.paymentMode,
      cardTerminal: draft.cardTerminal,
      cashReceived: draft.cashReceived,
      changeGiven: 0,
      cardAmount: 0,
      comments: draft.comments,
      status: 'Held',
      originalReceiptNo: draft.originalReceiptNo,
      voidReason: '',
      receiptFormat: draft.receiptFormat,
      lines: draft.lines,
    };

    try {
      await posRepository.saveReceipt(heldRecord);
      setReceipts((prev) => [...prev.filter((r) => r.id !== heldId), heldRecord]);
      await startFreshReceipt();
      showToast('Receipt parked on Hold', 'warning');
    } catch (err) {
      showToast(
        err instanceof Error ? `Could not hold receipt: ${err.message}` : 'Could not hold receipt.',
        'danger'
      );
    }
  }, [draft, currentUser, isViewOnlySaved, receipts, settings, customers, users, startFreshReceipt, showToast]);

  // Recall Held Receipt
  const handleRecallHeldByIndex = useCallback(
    (index: number) => {
      const heldList = receipts
        .filter((r) => r.status === 'Held')
        .sort((a, b) => new Date(a.dateTime).getTime() - new Date(b.dateTime).getTime());
      const target = heldList[index];
      if (!target) return;

      customDateEditedRef.current = false;
      setLoadedSavedReceipt(null);
      setIsViewOnlySaved(false);
      setDraft({
        id: 'current_draft',
        editingReceiptId: null,
        recallingHeldId: target.id,
        receiptNo: target.receiptNo,
        altInvoiceNo: target.altInvoiceNo,
        altInvoiceDate: target.altInvoiceDate,
        dateTime: target.dateTime,
        salespersonId: target.salespersonId,
        customerId: target.customerId,
        qtyInput: 1,
        holdQtyCheckbox: true,
        showPictureCheckbox: true,
        returnMode: target.lines.some((l) => l.isReturn),
        activeReturnReason: target.lines.find((l) => l.isReturn)?.returnReason || '',
        originalReceiptNo: target.originalReceiptNo,
        lines: target.lines,
        receiptDiscountEnabled: target.receiptDiscountEnabled,
        receiptDiscount: target.receiptDiscount,
        receiptDiscountMode: target.receiptDiscountMode || 'pkr',
        receiptDiscountPct: target.receiptDiscountPct || 0,
        adjustment: target.adjustment,
        taxOverride: null,
        paymentMode: target.paymentMode,
        cardTerminal: target.cardTerminal,
        cashReceived: target.cashReceived,
        comments: target.comments,
        printReceipt: true,
        copies: settings.copies,
        receiptFormat: target.receiptFormat,
      });
      setActiveScreen('sale');
      setTimeout(() => productSearchInputRef.current?.focus(), 40);
    },
    [receipts, settings.copies]
  );

  // Load saved receipt in View Mode
  const loadSavedReceiptInViewMode = useCallback(
    (rcpt: Receipt) => {
      customDateEditedRef.current = false;
      setLoadedSavedReceipt(rcpt);
      setIsViewOnlySaved(true);
      setDraft({
        id: 'current_draft',
        editingReceiptId: rcpt.id,
        recallingHeldId: null,
        receiptNo: rcpt.receiptNo,
        altInvoiceNo: rcpt.altInvoiceNo,
        altInvoiceDate: rcpt.altInvoiceDate,
        dateTime: rcpt.dateTime,
        salespersonId: rcpt.salespersonId,
        customerId: rcpt.customerId,
        qtyInput: 1,
        holdQtyCheckbox: true,
        showPictureCheckbox: true,
        returnMode: false,
        activeReturnReason: '',
        originalReceiptNo: rcpt.originalReceiptNo,
        lines: rcpt.lines,
        receiptDiscountEnabled: rcpt.receiptDiscountEnabled,
        receiptDiscount: rcpt.receiptDiscount,
        receiptDiscountMode: rcpt.receiptDiscountMode || 'pkr',
        receiptDiscountPct: rcpt.receiptDiscountPct || 0,
        adjustment: rcpt.adjustment,
        taxOverride: rcpt.salesTax,
        paymentMode: rcpt.paymentMode,
        cardTerminal: rcpt.cardTerminal,
        cashReceived: rcpt.cashReceived,
        comments: rcpt.comments,
        printReceipt: true,
        copies: settings.copies,
        receiptFormat: rcpt.receiptFormat,
      });
      setActiveScreen('sale');
    },
    [settings.copies]
  );

  // Browse saved receipts (today first; falls back to all saved receipts if none today)
  const handleBrowseSavedReceipt = (dir: 'first' | 'prev' | 'next' | 'last') => {
    const todayStamp = formatInputDate(new Date());
    const todaySaved = receipts
      .filter((r) => r.status !== 'Held' && formatInputDate(r.dateTime) === todayStamp)
      .sort((a, b) => new Date(a.dateTime).getTime() - new Date(b.dateTime).getTime());
    const pool =
      todaySaved.length > 0
        ? todaySaved
        : receipts
            .filter((r) => r.status !== 'Held')
            .sort((a, b) => new Date(a.dateTime).getTime() - new Date(b.dateTime).getTime());
    if (pool.length === 0) return;

    const currIdx = loadedSavedReceipt
      ? pool.findIndex((r) => r.id === loadedSavedReceipt.id)
      : -1;

    let targetIdx = 0;
    if (dir === 'first') targetIdx = 0;
    else if (dir === 'last') targetIdx = pool.length - 1;
    else if (dir === 'prev') targetIdx = currIdx <= 0 ? pool.length - 1 : currIdx - 1;
    else if (dir === 'next')
      targetIdx = currIdx < 0 || currIdx >= pool.length - 1 ? 0 : currIdx + 1;

    loadSavedReceiptInViewMode(pool[targetIdx]);
  };

  // Void a saved receipt (Admin only)
  const handleConfirmVoid = async (reason: string) => {
    if (!voidModalReceipt || !currentUser || currentUser.role !== 'Administrator') return;

    const updated: Receipt = {
      ...voidModalReceipt,
      status: 'Voided',
      voidReason: reason,
      voidedBy: currentUser.name,
      voidedAt: new Date().toISOString(),
    };
    try {
      await posRepository.saveReceipt(updated);

      // Reverse only actually-deducted store stock & customer receivable if it was previously Saved
      if (voidModalReceipt.status === 'Saved') {
        const updatedProducts = products.map((p) => {
          if (p.stockQty === null) return p;
          const lineSum = voidModalReceipt.lines
            .filter((l) => l.productId === p.id && !isOutsideLine(l))
            .reduce((s, l) => s + getSaleLineDeductedQty(l), 0);
          if (!lineSum) return p;
          return { ...p, stockQty: Math.max(0, Math.round((p.stockQty + lineSum) * 100) / 100) };
        });
        const changedProducts = updatedProducts.filter((p, idx) => p !== products[idx]);
        if (changedProducts.length > 0) {
          await posRepository.saveProductsBatch(changedProducts);
        }
        setProducts(updatedProducts);

        if (voidModalReceipt.paymentMode === 'Credit') {
          const targetCust = customers.find((c) => c.id === voidModalReceipt.customerId);
          if (targetCust) {
            const nextCust = {
              ...targetCust,
              receivable: Math.max(
                0,
                Math.round((targetCust.receivable - voidModalReceipt.netTotal) * 100) / 100
              ),
            };
            await posRepository.saveCustomer(nextCust);
            setCustomers((prev) => prev.map((c) => (c.id === nextCust.id ? nextCust : c)));
          }
        }
      }

      setReceipts((prev) => prev.map((r) => (r.id === updated.id ? updated : r)));
      if (loadedSavedReceipt?.id === updated.id) {
        loadSavedReceiptInViewMode(updated);
      }
      setVoidModalReceipt(null);
      showToast(`Receipt ${updated.receiptNo} voided`, 'danger');
    } catch (err) {
      showToast(
        err instanceof Error ? `Could not void receipt: ${err.message}` : 'Could not void receipt.',
        'danger'
      );
    }
  };

  // Discard current draft / held receipt
  const handleConfirmDiscard = async () => {
    try {
      if (draft?.recallingHeldId) {
        await posRepository.deleteReceipt(draft.recallingHeldId);
        setReceipts((prev) => prev.filter((r) => r.id !== draft.recallingHeldId));
      }
      setConfirmDiscardOpen(false);
      await startFreshReceipt();
      showToast('Draft discarded', 'warning');
    } catch (err) {
      showToast(
        err instanceof Error ? `Could not discard receipt: ${err.message}` : 'Could not discard receipt.',
        'danger'
      );
    }
  };

  // Print current or last receipt (Ctrl+P)
  const handlePrintCurrentOrLast = useCallback(() => {
    if (loadedSavedReceipt) {
      setPrintPreview({ receipt: loadedSavedReceipt, copies: draft?.copies || settings.copies });
      return;
    }
    if (draft && draft.lines.length > 0) {
      const customer = customers.find((c) => c.id === draft.customerId) || customers[0];
      const salesperson = users.find((u) => u.id === draft.salespersonId) || currentUser;
      const totals = calculateReceiptTotals({
        lines: draft.lines,
        customerDefaultDiscountPct: customer?.defaultDiscountPct || 0,
        receiptDiscountEnabled: draft.receiptDiscountEnabled,
        receiptDiscount: draft.receiptDiscount,
        receiptDiscountMode: draft.receiptDiscountMode,
        receiptDiscountPct: draft.receiptDiscountPct,
        adjustment: draft.adjustment,
        taxPct: settings.taxPct,
        rounding: settings.rounding,
        taxOverride: draft.taxOverride,
      });
      const previewReceipt: Receipt = {
        id: 'preview',
        receiptNo: draft.receiptNo,
        altInvoiceNo: draft.altInvoiceNo,
        altInvoiceDate: draft.altInvoiceDate,
        dateTime: draft.dateTime,
        type: draft.lines.some((l) => l.isReturn) ? 'Return' : 'Sale',
        customerId: customer?.id || 'cust-walkin',
        customerName: customer?.name || 'Walk-in Customer',
        salespersonId: salesperson?.id || '',
        salespersonName: salesperson?.name || '',
        grossTotal: totals.grossTotal,
        customerDiscount: totals.customerDiscount,
        receiptDiscountEnabled: draft.receiptDiscountEnabled,
        receiptDiscount: totals.receiptDiscount,
        receiptDiscountMode: draft.receiptDiscountMode,
        receiptDiscountPct: draft.receiptDiscountPct,
        netGrossTotal: totals.netGrossTotal,
        adjustment: totals.adjustment,
        salesTax: totals.salesTax,
        netTotal: totals.netTotal,
        paymentMode: draft.paymentMode,
        cardTerminal: draft.cardTerminal,
        cashReceived: draft.cashReceived,
        changeGiven: Math.max(0, draft.cashReceived - Math.abs(totals.netTotal)),
        cardAmount:
          draft.paymentMode === 'Credit Card'
            ? Math.abs(totals.netTotal)
            : draft.paymentMode === 'Cash/Credit Card'
            ? Math.max(0, Math.abs(totals.netTotal) - draft.cashReceived)
            : 0,
        comments: draft.comments,
        status: 'Saved',
        originalReceiptNo: draft.originalReceiptNo,
        voidReason: '',
        receiptFormat: draft.receiptFormat,
        lines: draft.lines,
      };
      setPrintPreview({ receipt: previewReceipt, copies: draft.copies });
      return;
    }
    const saved = receipts
      .filter((r) => r.status === 'Saved')
      .sort((a, b) => new Date(b.dateTime).getTime() - new Date(a.dateTime).getTime());
    if (saved[0]) {
      setPrintPreview({ receipt: saved[0], copies: settings.copies });
    } else {
      showToast('No receipt available to print yet.', 'warning');
    }
  }, [loadedSavedReceipt, draft, customers, users, currentUser, settings, receipts, showToast]);

  // Global Keyboard Shortcuts (PRD Section 19)
  useEffect(() => {
    if (!currentUser) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      // Esc closes any open modal/panel
      if (e.key === 'Escape') {
        if (printPreview) {
          setPrintPreview(null);
          return;
        }
        if (voidModalReceipt) {
          setVoidModalReceipt(null);
          return;
        }
        if (confirmDiscardOpen) {
          setConfirmDiscardOpen(false);
          return;
        }
        if (creditOverrideState.open) {
          setCreditOverrideState({ open: false });
          return;
        }
        if (categorySheetState.open) {
          setCategorySheetState({ open: false, editing: null });
          return;
        }
        if (productFormState.open) {
          setProductFormState({ open: false, editing: null });
          return;
        }
        if (searchReceiptState.open) {
          setSearchReceiptState({ open: false, pickOriginalMode: false });
          return;
        }
        if (productFinderOpen) {
          setProductFinderOpen(false);
          return;
        }
        if (returnReasonModal.open) {
          setReturnReasonModal({ open: false });
          return;
        }
        if (altInvoiceOpen) {
          setAltInvoiceOpen(false);
          return;
        }
        if (gridSettingsOpen) {
          setGridSettingsOpen(false);
          return;
        }
        if (quickAddCustomerOpen) {
          setQuickAddCustomerOpen(false);
          return;
        }
        if (customerLookupOpen) {
          setCustomerLookupOpen(false);
          return;
        }
        if (salespersonLookupOpen) {
          setSalespersonLookupOpen(false);
          return;
        }
      }

      const anyDialogOpen =
        productFinderOpen ||
        returnReasonModal.open ||
        altInvoiceOpen ||
        gridSettingsOpen ||
        customerLookupOpen ||
        quickAddCustomerOpen ||
        salespersonLookupOpen ||
        searchReceiptState.open ||
        productFormState.open ||
        categorySheetState.open ||
        confirmDiscardOpen ||
        creditOverrideState.open ||
        Boolean(voidModalReceipt) ||
        Boolean(printPreview);

      if (e.ctrlKey && e.key.toLowerCase() === 'f') {
        e.preventDefault();
        setSearchReceiptState({ open: true, pickOriginalMode: false });
        return;
      }

      if (e.ctrlKey && e.key.toLowerCase() === 'p') {
        e.preventDefault();
        handlePrintCurrentOrLast();
        return;
      }

      if (anyDialogOpen) return;

      if (e.ctrlKey && e.key.toLowerCase() === 'n') {
        e.preventDefault();
        startFreshReceipt();
        return;
      }

      if (e.altKey && e.key.toLowerCase() === 'i') {
        e.preventDefault();
        if (activeScreen === 'sale') setAltInvoiceOpen(true);
        return;
      }

      if (activeScreen !== 'sale') return;

      if (e.key === 'F2') {
        e.preventDefault();
        productSearchInputRef.current?.focus();
      } else if (e.key === 'F3') {
        e.preventDefault();
        if (!isViewOnlySaved) setProductFinderOpen(true);
      } else if (e.key === 'F4') {
        e.preventDefault();
        if (!isViewOnlySaved) setCustomerLookupOpen(true);
      } else if (e.key === 'F5') {
        e.preventDefault();
        if (!isViewOnlySaved) {
          customDateEditedRef.current = false;
          const now = new Date();
          void posRepository
            .getNextReceiptNumber(now)
            .then((nextNo) => {
              setDraft((prev) =>
                prev && !prev.editingReceiptId && !prev.recallingHeldId
                  ? { ...prev, dateTime: now.toISOString(), receiptNo: nextNo }
                  : prev
              );
            })
            .catch(() => {
              setDraft((prev) =>
                prev && !prev.editingReceiptId && !prev.recallingHeldId
                  ? { ...prev, dateTime: now.toISOString() }
                  : prev
              );
            });
        }
        productSearchInputRef.current?.focus();
      } else if (e.key === 'F6') {
        e.preventDefault();
        if (!isViewOnlySaved) {
          setDraft((prev) => (prev ? { ...prev, returnMode: !prev.returnMode } : prev));
        }
      } else if (e.key === 'F7') {
        e.preventDefault();
        if (!isViewOnlySaved) setReturnReasonModal({ open: true });
      } else if (e.key === 'F8') {
        e.preventDefault();
        handleHoldReceipt();
      } else if (e.key === 'F9') {
        e.preventDefault();
        executeSaveReceipt(false, false);
      } else if (e.key === 'F10') {
        e.preventDefault();
        if (!isViewOnlySaved) {
          const modes: PaymentMode[] = ['Cash', 'Credit', 'Cash/Credit Card', 'Credit Card'];
          setDraft((prev) => {
            if (!prev) return prev;
            const next = modes[(modes.indexOf(prev.paymentMode) + 1) % modes.length];
            return {
              ...prev,
              paymentMode: next,
              cashReceived: next === 'Credit Card' || next === 'Credit' ? 0 : prev.cashReceived,
            };
          });
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    currentUser,
    activeScreen,
    isViewOnlySaved,
    productFinderOpen,
    returnReasonModal,
    altInvoiceOpen,
    gridSettingsOpen,
    customerLookupOpen,
    quickAddCustomerOpen,
    salespersonLookupOpen,
    searchReceiptState,
    productFormState,
    categorySheetState,
    confirmDiscardOpen,
    creditOverrideState,
    voidModalReceipt,
    printPreview,
    handlePrintCurrentOrLast,
    startFreshReceipt,
    handleHoldReceipt,
    executeSaveReceipt,
  ]);

  if (loading || !draft) {
    return (
      <div className="min-h-screen bg-[#0A0A0B] flex items-center justify-center text-[#A1A1A6] text-[14px]">
        Loading Fareed Pharmacy POS...
      </div>
    );
  }

  if (!currentUser) {
    return (
      <MotionConfig reducedMotion="user">
        <LoginScreen
          shopName={settings.shopName}
          users={users}
          onLogin={handleLogin}
        />
      </MotionConfig>
    );
  }

  const addProductFromFinder = (product: Product) => {
    if (isViewOnlySaved) return;
    const rawQty = Math.max(1, Math.abs(Number(draft.qtyInput) || 1));
    const isReturn = draft.returnMode;
    const signedQty = isReturn ? -rawQty : rawQty;

    setDraft((prev) => {
      if (!prev) return prev;
      const existingIdx = prev.lines.findIndex(
        (l) => l.productId === product.id && l.isReturn === isReturn
      );
      let nextLines: ReceiptLine[];
      if (existingIdx >= 0) {
        nextLines = prev.lines.map((l, idx) => {
          if (idx !== existingIdx) return l;
          const nextQty = l.qty + signedQty;
          const lineTotal =
            Math.round(
              (l.rate - l.unitDiscount) * nextQty * (1 - l.discountPct / 100) * 100
            ) / 100;
          return { ...l, qty: nextQty, lineTotal };
        });
      } else {
        const lineTotal = Math.round(product.saleRate * signedQty * 100) / 100;
        nextLines = [
          ...prev.lines,
          {
            id: `line-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            receiptId: prev.receiptNo,
            srNo: prev.lines.length + 1,
            productId: product.id,
            productCode: product.code,
            productName: product.name,
            unit: product.unit,
            rate: product.saleRate,
            originalRate: product.saleRate,
            rateOverridden: false,
            qty: signedQty,
            unitDiscount: 0,
            discountPct: 0,
            lineTotal,
            isReturn,
            returnReason: isReturn ? prev.activeReturnReason || '' : '',
            pictureUrl: product.pictureUrl,
          },
        ];
      }
      return {
        ...prev,
        lines: nextLines.map((l, i) => ({ ...l, srNo: i + 1 })),
        qtyInput: prev.holdQtyCheckbox ? prev.qtyInput : 1,
      };
    });

    setProductFinderOpen(false);
    setTimeout(() => productSearchInputRef.current?.focus(), 30);
  };

  return (
    <MotionConfig reducedMotion="user">
      <div className="min-h-dvh lg:h-dvh flex flex-col app-ambient-canvas text-[#F5F5F7] overflow-x-hidden lg:overflow-hidden">
        <TopNav
          shopName={settings.shopName}
          activeScreen={activeScreen}
          currentUser={currentUser}
          onNavigate={(screen) => {
            setActiveScreen(screen);
            if (screen === 'sale') {
              setTimeout(() => productSearchInputRef.current?.focus(), 40);
            }
          }}
          onOpenSearchReceipt={() => setSearchReceiptState({ open: true, pickOriginalMode: false })}
          onOpenAddProduct={() =>
            setProductFormState({ open: true, editing: null })
          }
          onLogOff={handleLogOff}
        />

        <AnimatePresence mode="wait">
          {activeScreen === 'sale' && (
            <motion.div
              key="screen-sale"
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
              className="flex-1 flex flex-col min-h-0"
            >
              <SaleAndReturnScreen
                currentUser={currentUser}
                settings={settings}
                categories={categories}
                products={products}
                customers={customers}
                users={users}
                receipts={receipts}
                draft={draft}
                columns={columns}
                viewDensity={viewDensity}
                isViewOnlySaved={isViewOnlySaved}
                loadedSavedReceipt={loadedSavedReceipt}
                onUpdateDraft={(updater) =>
                  setDraft((prev) => {
                    if (!prev) return prev;
                    const next = updater(prev);
                    if (next.dateTime !== prev.dateTime) {
                      customDateEditedRef.current = true;
                    }
                    return next;
                  })
                }
                onToggleViewDensity={() => {
                  const next = viewDensity === 'comfortable' ? 'compact' : 'comfortable';
                  setViewDensity(next);
                  localStorage.setItem('fp_view_density', next);
                }}
                onOpenGridSettings={() => setGridSettingsOpen(true)}
                onOpenAltInvoice={() => setAltInvoiceOpen(true)}
                onOpenProductFinder={() => setProductFinderOpen(true)}
                onOpenReturnReason={(lineId) => setReturnReasonModal({ open: true, lineId })}
                onOpenCustomerLookup={() => setCustomerLookupOpen(true)}
                onOpenQuickAddCustomer={() => setQuickAddCustomerOpen(true)}
                onOpenSalespersonLookup={() => setSalespersonLookupOpen(true)}
                onOpenSearchReceipt={(pickOrig = false) =>
                  setSearchReceiptState({ open: true, pickOriginalMode: pickOrig })
                }
                onHoldReceipt={handleHoldReceipt}
                onRecallHeldByIndex={handleRecallHeldByIndex}
                onCancelCurrentReceipt={() => {
                  if (draft.lines.length > 0 || draft.recallingHeldId) {
                    setConfirmDiscardOpen(true);
                  } else {
                    startFreshReceipt();
                  }
                }}
                onSaveReceipt={(shouldPrint) => executeSaveReceipt(false, shouldPrint)}
                onNewReceipt={() => startFreshReceipt()}
                onRefresh={() => {
                  if (!isViewOnlySaved && !draft.editingReceiptId && !draft.recallingHeldId) {
                    customDateEditedRef.current = false;
                    const now = new Date();
                    void posRepository
                      .getNextReceiptNumber(now)
                      .then((nextNo) => {
                        setDraft((prev) =>
                          prev
                            ? { ...prev, dateTime: now.toISOString(), receiptNo: nextNo }
                            : prev
                        );
                      })
                      .catch(() => {
                        setDraft((prev) =>
                          prev ? { ...prev, dateTime: now.toISOString() } : prev
                        );
                      });
                  }
                  productSearchInputRef.current?.focus();
                }}
                onBrowseSavedReceipt={handleBrowseSavedReceipt}
                onUnlockSavedForEdit={() => {
                  if (currentUser.role !== 'Administrator') return;
                  setIsViewOnlySaved(false);
                  showToast('Receipt unlocked for Administrator editing', 'warning');
                }}
                onVoidLoadedReceipt={() => {
                  if (loadedSavedReceipt && currentUser.role === 'Administrator') {
                    setVoidModalReceipt(loadedSavedReceipt);
                  }
                }}
                onPrintCurrentOrLast={handlePrintCurrentOrLast}
                productSearchInputRef={productSearchInputRef}
              />
            </motion.div>
          )}

          {activeScreen === 'categories' && (
            <motion.div
              key="screen-categories"
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
              className="flex-1 flex flex-col min-h-0"
            >
              <CategoriesScreen
                categories={categories}
                products={products}
                currentUser={currentUser}
                onOpenAddCategory={() => setCategorySheetState({ open: true, editing: null })}
                onOpenEditCategory={(cat) => setCategorySheetState({ open: true, editing: cat })}
                onOpenAddProduct={(defaultCategoryId) =>
                  setProductFormState({ open: true, editing: null, defaultCategoryId })
                }
                onEditProduct={(prod) => setProductFormState({ open: true, editing: prod })}
                onAddStock={async (prod, addQty) => {
                  try {
                    const baseStock = prod.stockQty ?? 0;
                    const nextStock = Math.round((baseStock + addQty) * 100) / 100;
                    const updated = { ...prod, stockQty: nextStock };
                    await posRepository.saveProduct(updated);
                    setProducts((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
                    showToast(`Added +${addQty} to ${prod.name} (Stock: ${nextStock})`, 'success');
                  } catch (err) {
                    showToast(
                      err instanceof Error ? err.message : 'Could not update stock.',
                      'danger'
                    );
                  }
                }}
                onToggleProductActive={async (prod) => {
                  try {
                    const updated = { ...prod, isActive: !prod.isActive };
                    await posRepository.saveProduct(updated);
                    setProducts((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
                    showToast(
                      updated.isActive ? `${updated.name} activated` : `${updated.name} deactivated`,
                      'success'
                    );
                  } catch (err) {
                    showToast(
                      err instanceof Error ? err.message : 'Could not update product status.',
                      'danger'
                    );
                  }
                }}
                onDeleteCustomCategory={async (cat, moveToCategoryId) => {
                  try {
                    if (moveToCategoryId) {
                      const moved = products
                        .filter((p) => p.categoryId === cat.id)
                        .map((p) => ({ ...p, categoryId: moveToCategoryId }));
                      await posRepository.saveProductsBatch(moved);
                      setProducts((prev) =>
                        prev.map((p) =>
                          p.categoryId === cat.id ? { ...p, categoryId: moveToCategoryId } : p
                        )
                      );
                    }
                    await posRepository.removeCategory(cat.id);
                    setCategories((prev) => prev.filter((c) => c.id !== cat.id));
                    showToast(`Category "${cat.name}" deleted`, 'success');
                  } catch (err) {
                    showToast(
                      err instanceof Error ? err.message : 'Could not delete category.',
                      'danger'
                    );
                  }
                }}
              />
            </motion.div>
          )}

          {activeScreen === 'configuration' && currentUser.role === 'Administrator' && (
            <motion.div
              key="screen-configuration"
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
              className="flex-1 flex flex-col min-h-0"
            >
              <ConfigurationScreen
                settings={settings}
                users={users}
                currentUserId={currentUser.id}
                onSaveSettings={async (next) => {
                  try {
                    await posRepository.saveSettings(next);
                    setSettings(next);
                    showToast('Configuration saved', 'success');
                  } catch (err) {
                    showToast(
                      err instanceof Error ? err.message : 'Could not save settings.',
                      'danger'
                    );
                  }
                }}
                onAddUser={async (newUser) => {
                  try {
                    await posRepository.saveUser(newUser);
                    setUsers((prev) => [...prev, newUser]);
                    showToast(`User "${newUser.name}" added`, 'success');
                  } catch (err) {
                    showToast(
                      err instanceof Error ? err.message : 'Could not add user.',
                      'danger'
                    );
                  }
                }}
                onUpdateUser={async (updatedUser) => {
                  try {
                    await posRepository.saveUser(updatedUser);
                    setUsers((prev) =>
                      prev.map((u) => (u.id === updatedUser.id ? updatedUser : u))
                    );
                    if (currentUser?.id === updatedUser.id) {
                      setCurrentUser(updatedUser);
                    }
                    showToast(`Updated account "${updatedUser.username}"`, 'success');
                  } catch (err) {
                    showToast(
                      err instanceof Error ? err.message : 'Could not update user.',
                      'danger'
                    );
                  }
                }}
                onExportBackup={() => posRepository.exportBackup()}
                onImportBackup={async (payload: BackupPayload) => {
                  await posRepository.importBackup(payload);
                  const data = await posRepository.initialize();
                  setCategories(data.categories);
                  setProducts(data.products);
                  setCustomers(data.customers);
                  setUsers(data.users);
                  setReceipts(data.receipts);
                  setSettings(data.settings);
                  await startFreshReceipt();
                  showToast('Backup restored successfully', 'success');
                }}
              />
            </motion.div>
          )}
        </AnimatePresence>

        <StatusBar shopName={settings.shopName} currentUser={currentUser} />

      {/* DIALOGS & DRAWERS */}
      <ProductFinderDialog
        open={productFinderOpen}
        products={products}
        categories={categories}
        onSelect={addProductFromFinder}
        onClose={() => {
          setProductFinderOpen(false);
          setTimeout(() => productSearchInputRef.current?.focus(), 20);
        }}
      />

      <ReturnReasonDialog
        open={returnReasonModal.open}
        initialReason={
          returnReasonModal.lineId
            ? draft.lines.find((l) => l.id === returnReasonModal.lineId)?.returnReason || ''
            : draft.activeReturnReason
        }
        targetLineName={
          returnReasonModal.lineId
            ? draft.lines.find((l) => l.id === returnReasonModal.lineId)?.productName
            : undefined
        }
        onSave={(reason) => {
          setDraft((prev) => {
            if (!prev) return prev;
            if (returnReasonModal.lineId) {
              return {
                ...prev,
                lines: prev.lines.map((l) =>
                  l.id === returnReasonModal.lineId ? { ...l, returnReason: reason } : l
                ),
              };
            }
            return {
              ...prev,
              activeReturnReason: reason,
              lines: prev.lines.map((l) =>
                l.isReturn && !l.returnReason ? { ...l, returnReason: reason } : l
              ),
            };
          });
          setReturnReasonModal({ open: false });
          setTimeout(() => productSearchInputRef.current?.focus(), 20);
        }}
        onClose={() => setReturnReasonModal({ open: false })}
      />

      <AltInvoiceDialog
        open={altInvoiceOpen}
        altInvoiceNo={draft.altInvoiceNo}
        altInvoiceDate={draft.altInvoiceDate}
        onSave={(invNo, invDate) => {
          setDraft((prev) =>
            prev ? { ...prev, altInvoiceNo: invNo, altInvoiceDate: invDate } : prev
          );
          setAltInvoiceOpen(false);
        }}
        onClose={() => setAltInvoiceOpen(false)}
      />

      <GridSettingsDialog
        open={gridSettingsOpen}
        columns={columns}
        onSave={(nextCols) => {
          setColumns(nextCols);
          localStorage.setItem('fp_grid_columns', JSON.stringify(nextCols));
          setGridSettingsOpen(false);
        }}
        onClose={() => setGridSettingsOpen(false)}
      />

      <CustomerLookupDialog
        open={customerLookupOpen}
        customers={customers}
        onSelect={(c) => {
          setDraft((prev) => (prev ? { ...prev, customerId: c.id } : prev));
          setCustomerLookupOpen(false);
          setTimeout(() => productSearchInputRef.current?.focus(), 20);
        }}
        onOpenQuickAdd={() => {
          setCustomerLookupOpen(false);
          setQuickAddCustomerOpen(true);
        }}
        onClose={() => setCustomerLookupOpen(false)}
      />

      <QuickAddCustomerDialog
        open={quickAddCustomerOpen}
        existingCustomers={customers}
        onCreate={async (customer) => {
          try {
            await posRepository.saveCustomer(customer);
            setCustomers((prev) => [...prev, customer]);
            setDraft((prev) => (prev ? { ...prev, customerId: customer.id } : prev));
            setQuickAddCustomerOpen(false);
            showToast(`Customer "${customer.name}" added`, 'success');
          } catch (err) {
            showToast(
              err instanceof Error ? err.message : 'Could not save customer.',
              'danger'
            );
          }
        }}
        onClose={() => setQuickAddCustomerOpen(false)}
      />

      <SalespersonLookupDialog
        open={salespersonLookupOpen}
        users={users}
        isAdmin={currentUser.role === 'Administrator'}
        onSelect={(u) => {
          setDraft((prev) => (prev ? { ...prev, salespersonId: u.id } : prev));
          setSalespersonLookupOpen(false);
        }}
        onQuickAddStaff={async (staff) => {
          try {
            await posRepository.saveUser(staff);
            setUsers((prev) => [...prev, staff]);
            setDraft((prev) => (prev ? { ...prev, salespersonId: staff.id } : prev));
            setSalespersonLookupOpen(false);
            showToast(`Salesperson "${staff.name}" added`, 'success');
          } catch (err) {
            showToast(
              err instanceof Error ? err.message : 'Could not save salesperson.',
              'danger'
            );
          }
        }}
        onClose={() => setSalespersonLookupOpen(false)}
      />

      <SearchReceiptPanel
        open={searchReceiptState.open}
        receipts={receipts}
        customers={customers}
        currentUser={currentUser}
        returnPickMode={searchReceiptState.pickOriginalMode}
        onOpenReceipt={(rcpt) => {
          loadSavedReceiptInViewMode(rcpt);
          setSearchReceiptState({ open: false, pickOriginalMode: false });
        }}
        onEditReceipt={(rcpt) => {
          loadSavedReceiptInViewMode(rcpt);
          setIsViewOnlySaved(false);
          setSearchReceiptState({ open: false, pickOriginalMode: false });
          showToast(`Editing ${rcpt.receiptNo}`, 'warning');
        }}
        onReprintReceipt={(rcpt) => {
          setPrintPreview({ receipt: rcpt, copies: settings.copies });
        }}
        onVoidReceipt={(rcpt) => setVoidModalReceipt(rcpt)}
        onUseAsOriginalReceipt={async (rcpt) => {
          if (isViewOnlySaved || loadedSavedReceipt || draft.editingReceiptId) {
            const nextNo = await posRepository.getNextReceiptNumber(new Date());
            const spId = currentUser?.id || users[0]?.id || '';
            const fresh = makeFreshDraft({
              receiptNo: nextNo,
              salespersonId: spId,
              defaultCustomerId: rcpt.customerId || customers[0]?.id || 'cust-walkin',
              defaultCopies: settings.copies,
            });
            setLoadedSavedReceipt(null);
            setIsViewOnlySaved(false);
            setDraft({
              ...fresh,
              returnMode: true,
              originalReceiptNo: rcpt.receiptNo,
            });
          } else {
            setDraft((prev) =>
              prev
                ? {
                    ...prev,
                    returnMode: true,
                    originalReceiptNo: rcpt.receiptNo,
                    customerId: rcpt.customerId,
                  }
                : prev
            );
          }
          setActiveScreen('sale');
          setSearchReceiptState({ open: false, pickOriginalMode: false });
          showToast(`Linked Original Receipt ${rcpt.receiptNo}`, 'success');
        }}
        onLoadOriginalToReturn={async (rcpt) => {
          const saleLines = rcpt.lines.filter((l) => !l.isReturn && l.qty > 0);
          if (saleLines.length === 0) {
            showToast(`Receipt ${rcpt.receiptNo} has no sold items to return.`, 'warning');
            return;
          }
          const nextNo = await posRepository.getNextReceiptNumber(new Date());
          const spId = currentUser?.id || users[0]?.id || '';
          const baseDraft =
            isViewOnlySaved || loadedSavedReceipt || draft.editingReceiptId || draft.lines.length === 0
              ? makeFreshDraft({
                  receiptNo: nextNo,
                  salespersonId: spId,
                  defaultCustomerId: rcpt.customerId || customers[0]?.id || 'cust-walkin',
                  defaultCopies: settings.copies,
                })
              : draft;

          const reasonToApply = baseDraft.activeReturnReason || 'Customer changed mind';
          const returnLines: ReceiptLine[] = saleLines.map((l, idx) => {
            const negQty = -Math.abs(l.qty);
            const lineTotal =
              Math.round((l.rate - l.unitDiscount) * negQty * (1 - l.discountPct / 100) * 100) /
              100;
            return {
              ...l,
              id: `line-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
              receiptId: baseDraft.receiptNo,
              srNo: baseDraft.lines.length + idx + 1,
              qty: negQty,
              lineTotal,
              isReturn: true,
              returnReason: reasonToApply,
            };
          });

          setLoadedSavedReceipt(null);
          setIsViewOnlySaved(false);
          setDraft({
            ...baseDraft,
            returnMode: true,
            activeReturnReason: reasonToApply,
            originalReceiptNo: rcpt.receiptNo,
            customerId: rcpt.customerId,
            lines: [...baseDraft.lines, ...returnLines].map((l, i) => ({ ...l, srNo: i + 1 })),
          });
          setActiveScreen('sale');
          setSearchReceiptState({ open: false, pickOriginalMode: false });
          showToast(`Added ${returnLines.length} item(s) from ${rcpt.receiptNo} to Return`, 'success');
        }}
        onClose={() => setSearchReceiptState({ open: false, pickOriginalMode: false })}
      />

      <ProductFormModal
        open={productFormState.open}
        editingProduct={productFormState.editing}
        categories={categories}
        existingProducts={products}
        defaultCategoryId={productFormState.defaultCategoryId}
        onOpenNewCategory={() => setCategorySheetState({ open: true, editing: null })}
        onSave={async (prod, addAnother) => {
          try {
            await posRepository.saveProduct(prod);
            setProducts((prev) => {
              const exists = prev.some((p) => p.id === prod.id);
              const next = exists
                ? prev.map((p) => (p.id === prod.id ? prod : p))
                : [...prev, prod];
              return next.sort((a, b) => a.code.localeCompare(b.code));
            });
            showToast(
              productFormState.editing ? `Updated ${prod.name}` : `Added ${prod.name}`,
              'success'
            );
            if (!addAnother) {
              setProductFormState({ open: false, editing: null });
            }
          } catch (err) {
            showToast(
              err instanceof Error ? err.message : 'Could not save product.',
              'danger'
            );
          }
        }}
        onClose={() => setProductFormState({ open: false, editing: null })}
      />

      <CategorySheetModal
        open={categorySheetState.open}
        editingCategory={categorySheetState.editing}
        existingCategories={categories}
        onSave={async (cat) => {
          try {
            await posRepository.saveCategory(cat);
            setCategories((prev) => {
              const exists = prev.some((c) => c.id === cat.id);
              const next = exists
                ? prev.map((c) => (c.id === cat.id ? cat : c))
                : [...prev, cat];
              return next.sort((a, b) => a.displayOrder - b.displayOrder);
            });
            if (productFormState.open) {
              setProductFormState((prev) => ({ ...prev, defaultCategoryId: cat.id }));
            }
            setCategorySheetState({ open: false, editing: null });
            showToast(`Category "${cat.name}" saved`, 'success');
          } catch (err) {
            showToast(
              err instanceof Error ? err.message : 'Could not save category.',
              'danger'
            );
          }
        }}
        onClose={() => setCategorySheetState({ open: false, editing: null })}
      />

      <ConfirmDialog
        open={confirmDiscardOpen}
        title="Discard this receipt?"
        message="This will clear all items on the current screen. Cancelled drafts are not saved."
        confirmLabel="Discard"
        danger
        onConfirm={handleConfirmDiscard}
        onCancel={() => setConfirmDiscardOpen(false)}
      />

      <ConfirmDialog
        open={creditOverrideState.open}
        title="Credit Limit Exceeded"
        message="This sale exceeds the customer's configured Credit Limit. As Administrator, do you want to override and save on credit?"
        confirmLabel="Override & Save"
        onConfirm={() => {
          const printAfter = creditOverrideState.shouldPrint;
          setCreditOverrideState({ open: false });
          executeSaveReceipt(true, printAfter);
        }}
        onCancel={() => setCreditOverrideState({ open: false })}
      />

      <VoidReceiptDialog
        open={Boolean(voidModalReceipt)}
        receiptNo={voidModalReceipt?.receiptNo || ''}
        onConfirm={handleConfirmVoid}
        onCancel={() => setVoidModalReceipt(null)}
      />

      <ReceiptPrintModal
        receipt={printPreview?.receipt || null}
        settings={settings}
        copies={printPreview?.copies || 1}
        onClose={() => setPrintPreview(null)}
      />

        {/* Floating Glass Toast Notification */}
        <AnimatePresence>
          {toast && (
            <motion.div
              key={toast.id}
              initial={{ opacity: 0, y: 12, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 8, scale: 0.96 }}
              transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
              className={`no-print fixed bottom-20 right-4 sm:right-6 z-[70] glass-dock flex items-center gap-2.5 px-4 py-2.5 rounded-2xl text-[13px] font-medium ${
                toast.tone === 'success'
                  ? 'border-[#30D158]/40 text-[#30D158]'
                  : toast.tone === 'warning'
                  ? 'border-[#FFD60A]/40 text-[#FFD60A]'
                  : 'border-[#FF453A]/40 text-[#FF453A]'
              }`}
            >
              {toast.tone === 'success' ? (
                <CheckCircle2 className="w-4 h-4 shrink-0" />
              ) : (
                <AlertCircle className="w-4 h-4 shrink-0" />
              )}
              <span className="text-[#F5F5F7]">{toast.text}</span>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </MotionConfig>
  );
}
