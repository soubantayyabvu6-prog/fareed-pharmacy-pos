import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  FilePlus,
  FileText,
  ListFilter,
  Minus,
  PauseCircle,
  Plus,
  Printer,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  Settings2,
  ShoppingBag,
  Trash2,
  Unlock,
  UserPlus,
  X,
  XCircle,
} from 'lucide-react';
import {
  Category,
  Customer,
  DraftState,
  GridColumnConfig,
  PaymentMode,
  PrintReceiptFormat,
  Product,
  Receipt,
  ReceiptLine,
  Settings,
  User,
  ViewDensity,
} from '../types/pos';
import {
  CARD_TERMINALS,
  calculateReceiptTotals,
  computeLineTotal,
  formatClock12,
  formatInputDate,
  formatMoney,
  formatPosDate,
  isOutsideLine,
} from '../utils/format';
import { OutsideMedicineDialog } from './Dialogs';

interface SaleAndReturnScreenProps {
  currentUser: User;
  settings: Settings;
  categories: Category[];
  products: Product[];
  customers: Customer[];
  users: User[];
  receipts: Receipt[];
  draft: DraftState;
  columns: GridColumnConfig[];
  viewDensity: ViewDensity;
  isViewOnlySaved: boolean;
  loadedSavedReceipt: Receipt | null;
  onUpdateDraft: (updater: (prev: DraftState) => DraftState) => void;
  onToggleViewDensity: () => void;
  onOpenGridSettings: () => void;
  onOpenAltInvoice: () => void;
  onOpenProductFinder: () => void;
  onOpenReturnReason: (lineId?: string) => void;
  onOpenCustomerLookup: () => void;
  onOpenQuickAddCustomer: () => void;
  onOpenSalespersonLookup: () => void;
  onOpenSearchReceipt: (pickOriginalMode?: boolean) => void;
  onHoldReceipt: () => void;
  onRecallHeldByIndex: (index: number) => void;
  onCancelCurrentReceipt: () => void;
  onSaveReceipt: (shouldPrint: boolean) => void;
  onNewReceipt: () => void;
  onRefresh: () => void;
  onBrowseSavedReceipt: (direction: 'first' | 'prev' | 'next' | 'last') => void;
  onUnlockSavedForEdit: () => void;
  onVoidLoadedReceipt: () => void;
  onPrintCurrentOrLast: () => void;
  productSearchInputRef: React.RefObject<HTMLInputElement | null>;
}

const PAYMENT_MODES: Array<{ value: PaymentMode; short: string }> = [
  { value: 'Cash', short: 'Cash' },
  { value: 'Credit', short: 'Credit' },
  { value: 'Cash/Credit Card', short: 'Cash / Card' },
  { value: 'Credit Card', short: 'Card' },
];

export function SaleAndReturnScreen({
  currentUser,
  settings,
  categories,
  products,
  customers,
  users,
  receipts,
  draft,
  columns,
  viewDensity,
  isViewOnlySaved,
  loadedSavedReceipt,
  onUpdateDraft,
  onToggleViewDensity,
  onOpenGridSettings,
  onOpenAltInvoice,
  onOpenProductFinder,
  onOpenReturnReason,
  onOpenCustomerLookup,
  onOpenQuickAddCustomer,
  onOpenSalespersonLookup,
  onOpenSearchReceipt,
  onHoldReceipt,
  onRecallHeldByIndex,
  onCancelCurrentReceipt,
  onSaveReceipt,
  onNewReceipt,
  onRefresh,
  onBrowseSavedReceipt,
  onUnlockSavedForEdit,
  onVoidLoadedReceipt,
  onPrintCurrentOrLast,
  productSearchInputRef,
}: SaleAndReturnScreenProps) {
  const isAdmin = currentUser.role === 'Administrator';
  const [liveNow, setLiveNow] = useState<Date>(() => new Date());
  const [selectedLineId, setSelectedLineId] = useState<string | null>(null);

  // Single Product Search Bar autocomplete state
  const [skuQuery, setSkuQuery] = useState('');
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [dropdownIdx, setDropdownIdx] = useState(0);
  const [outsideModal, setOutsideModal] = useState<{ open: boolean; initialName: string }>({
    open: false,
    initialName: '',
  });
  const skuWrapperRef = useRef<HTMLDivElement>(null);

  // Adjustment text state so users can freely type +, -, decimals, or +/- math
  const [adjFocused, setAdjFocused] = useState(false);
  const [adjText, setAdjText] = useState('0');

  const formatAdjDisplay = (val: number) => {
    const clean = Math.round((Number(val) || 0) * 100) / 100;
    if (clean === 0) return '0';
    return clean > 0 ? `+${clean}` : `${clean}`;
  };

  useEffect(() => {
    if (!adjFocused) {
      setAdjText(formatAdjDisplay(draft.adjustment));
    }
  }, [draft.adjustment, draft.receiptNo, adjFocused]);

  const parseAdjExpression = (raw: string, baseAmount: number): number | null => {
    const compact = raw.replace(/\s+/g, '');
    if (!compact) return 0;
    if (!/^[+-]?(?:\d+\.?\d*|\.\d+)%?(?:[+-](?:\d+\.?\d*|\.\d+)%?)*$/.test(compact)) {
      return null;
    }
    const tokens = compact.match(/[+-]?(?:\d+\.?\d*|\.\d+)%?/g);
    if (!tokens) return null;
    const sum = tokens.reduce((acc, tok) => {
      if (tok.endsWith('%')) {
        const pct = parseFloat(tok.slice(0, -1));
        return acc + baseAmount * (pct / 100);
      }
      return acc + parseFloat(tok);
    }, 0);
    if (!Number.isFinite(sum)) return null;
    return Math.round(sum * 100) / 100;
  };

  useEffect(() => {
    const t = setInterval(() => setLiveNow(new Date()), 1000);
    return () => clearInterval(t);
  }, []);

  const selectedSalesperson = useMemo(
    () => users.find((u) => u.id === draft.salespersonId) || currentUser,
    [users, draft.salespersonId, currentUser]
  );

  const selectedCustomer = useMemo(
    () => customers.find((c) => c.id === draft.customerId) || customers[0],
    [customers, draft.customerId]
  );

  useEffect(() => {
    if (draft.lines.length === 0) {
      setSelectedLineId(null);
    } else if (!selectedLineId || !draft.lines.some((l) => l.id === selectedLineId)) {
      setSelectedLineId(draft.lines[draft.lines.length - 1].id);
    }
  }, [draft.lines, selectedLineId]);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (skuWrapperRef.current && !skuWrapperRef.current.contains(e.target as Node)) {
        setDropdownOpen(false);
      }
    };
    window.addEventListener('mousedown', handleOutside);
    return () => window.removeEventListener('mousedown', handleOutside);
  }, []);

  const catNameMap = useMemo(() => {
    const map = new Map<string, string>();
    categories.forEach((c) => map.set(c.id, c.name));
    return map;
  }, [categories]);

  const suggestions = useMemo(() => {
    const raw = skuQuery.trim().toLowerCase();
    const active = products.filter((p) => p.isActive);
    if (!raw) return active.slice(0, 8);

    const tokens = raw.split(/\s+/).filter(Boolean);
    const exactMatches: Product[] = [];
    const partialMatches: Product[] = [];
    for (let i = 0; i < active.length; i++) {
      const p = active[i];
      const code = p.code.toLowerCase();
      const barcode = p.barcode.toLowerCase();
      if (code === raw || barcode === raw) {
        exactMatches.push(p);
        continue;
      }
      const haystack = `${code} ${barcode} ${p.name.toLowerCase()} ${p.genericName.toLowerCase()}`;
      if (tokens.every((t) => haystack.includes(t))) {
        partialMatches.push(p);
      }
    }
    return [...exactMatches, ...partialMatches].slice(0, 8);
  }, [products, skuQuery]);

  useEffect(() => {
    setDropdownIdx(0);
  }, [skuQuery]);

  const totals = useMemo(
    () =>
      calculateReceiptTotals({
        lines: draft.lines,
        customerDefaultDiscountPct: selectedCustomer?.defaultDiscountPct || 0,
        receiptDiscountEnabled: draft.receiptDiscountEnabled,
        receiptDiscount: draft.receiptDiscount,
        receiptDiscountMode: draft.receiptDiscountMode,
        receiptDiscountPct: draft.receiptDiscountPct,
        adjustment: draft.adjustment,
        taxPct: settings.taxPct,
        rounding: settings.rounding,
        taxOverride: draft.taxOverride,
      }),
    [
      draft.lines,
      selectedCustomer,
      draft.receiptDiscountEnabled,
      draft.receiptDiscount,
      draft.receiptDiscountMode,
      draft.receiptDiscountPct,
      draft.adjustment,
      settings.taxPct,
      settings.rounding,
      draft.taxOverride,
    ]
  );

  const adjPercentBase = Math.abs(totals.netGrossTotal) || Math.abs(totals.grossTotal);

  const heldReceipts = useMemo(
    () =>
      receipts
        .filter((r) => r.status === 'Held')
        .sort((a, b) => new Date(a.dateTime).getTime() - new Date(b.dateTime).getTime()),
    [receipts]
  );

  const todayStamp = formatInputDate(liveNow);
  const todaySavedReceipts = useMemo(() => {
    const today = receipts.filter(
      (r) => r.status !== 'Held' && formatInputDate(r.dateTime) === todayStamp
    );
    const pool = today.length > 0 ? today : receipts.filter((r) => r.status !== 'Held');
    return pool.sort((a, b) => new Date(a.dateTime).getTime() - new Date(b.dateTime).getTime());
  }, [receipts, todayStamp]);

  const currentHeldIndex = draft.recallingHeldId
    ? heldReceipts.findIndex((r) => r.id === draft.recallingHeldId)
    : -1;

  const isRefund = totals.netTotal < 0;
  const absNetTotal = Math.abs(totals.netTotal);
  const cashShortBy =
    !isRefund &&
    draft.paymentMode === 'Cash' &&
    draft.lines.length > 0 &&
    draft.cashReceived > 0 &&
    draft.cashReceived < totals.netTotal
      ? Math.max(0, Math.round((totals.netTotal - draft.cashReceived) * 100) / 100)
      : 0;

  const refundShortBy =
    isRefund &&
    draft.paymentMode === 'Cash' &&
    draft.lines.length > 0 &&
    draft.cashReceived > 0 &&
    draft.cashReceived < absNetTotal
      ? Math.max(0, Math.round((absNetTotal - draft.cashReceived) * 100) / 100)
      : 0;

  const changeDue =
    draft.paymentMode === 'Cash'
      ? Math.max(0, Math.round((draft.cashReceived - absNetTotal) * 100) / 100)
      : 0;

  const cardSplitRemainder =
    draft.paymentMode === 'Cash/Credit Card'
      ? Math.max(0, Math.round((absNetTotal - draft.cashReceived) * 100) / 100)
      : draft.paymentMode === 'Credit Card'
      ? absNetTotal
      : 0;

  const hasReturnLines = draft.lines.some((l) => l.isReturn);
  const missingReturnReason = draft.lines.some((l) => l.isReturn && !l.returnReason.trim());

  const addProductToGrid = (product: Product) => {
    if (isViewOnlySaved) return;
    const rawQty = Math.max(1, Math.abs(Number(draft.qtyInput) || 1));
    const isReturn = draft.returnMode;
    const signedQty = isReturn ? -rawQty : rawQty;

    onUpdateDraft((prev) => {
      const existingIdx = prev.lines.findIndex(
        (l) => l.productId === product.id && l.isReturn === isReturn
      );
      let nextLines: ReceiptLine[];
      if (existingIdx >= 0) {
        nextLines = prev.lines.map((l, idx) => {
          if (idx !== existingIdx) return l;
          const updatedQty = l.qty + signedQty;
          return {
            ...l,
            qty: updatedQty,
            lineTotal: computeLineTotal(l.rate, l.unitDiscount, updatedQty, l.discountPct),
          };
        });
      } else {
        const newLine: ReceiptLine = {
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
          lineTotal: computeLineTotal(product.saleRate, 0, signedQty, 0),
          isReturn,
          returnReason: isReturn ? prev.activeReturnReason || '' : '',
          pictureUrl: product.pictureUrl,
        };
        nextLines = [...prev.lines, newLine];
      }

      return {
        ...prev,
        lines: nextLines.map((l, i) => ({ ...l, srNo: i + 1 })),
        qtyInput: prev.holdQtyCheckbox ? prev.qtyInput : 1,
      };
    });

    setSkuQuery('');
    setDropdownOpen(false);
    setTimeout(() => productSearchInputRef.current?.focus(), 0);
  };

  const addOutsideItemToGrid = (item: {
    name: string;
    rate: number;
    qty: number;
    unit: string;
  }) => {
    if (isViewOnlySaved) return;
    const isReturn = draft.returnMode;
    const absQty = Math.max(1, Number(item.qty) || 1);
    const signedQty = isReturn ? -absQty : absQty;

    onUpdateDraft((prev) => {
      const existingIdx = prev.lines.findIndex(
        (l) =>
          isOutsideLine(l) &&
          l.productName.toLowerCase() === item.name.trim().toLowerCase() &&
          l.rate === item.rate &&
          l.unit === item.unit &&
          l.isReturn === isReturn
      );
      let nextLines: ReceiptLine[];
      if (existingIdx >= 0) {
        nextLines = prev.lines.map((l, idx) => {
          if (idx !== existingIdx) return l;
          const updatedQty = l.qty + signedQty;
          return {
            ...l,
            qty: updatedQty,
            lineTotal: computeLineTotal(l.rate, l.unitDiscount, updatedQty, l.discountPct),
          };
        });
      } else {
        const newLine: ReceiptLine = {
          id: `line-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          receiptId: prev.receiptNo,
          srNo: prev.lines.length + 1,
          productId: `outside-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          productCode: 'OUTSIDE',
          productName: item.name.trim(),
          unit: item.unit,
          rate: item.rate,
          originalRate: item.rate,
          rateOverridden: false,
          qty: signedQty,
          unitDiscount: 0,
          discountPct: 0,
          lineTotal: computeLineTotal(item.rate, 0, signedQty, 0),
          isReturn,
          returnReason: isReturn ? prev.activeReturnReason || '' : '',
        };
        nextLines = [...prev.lines, newLine];
      }

      return {
        ...prev,
        lines: nextLines.map((l, i) => ({ ...l, srNo: i + 1 })),
        qtyInput: prev.holdQtyCheckbox ? prev.qtyInput : 1,
      };
    });

    setOutsideModal({ open: false, initialName: '' });
    setSkuQuery('');
    setDropdownOpen(false);
    setTimeout(() => productSearchInputRef.current?.focus(), 20);
  };

  const handleSkuKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setDropdownOpen(true);
      setDropdownIdx((i) => Math.min(Math.max(suggestions.length - 1, 0), i + 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setDropdownIdx((i) => Math.max(0, i - 1));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const q = skuQuery.trim().toLowerCase();
      if (!q) {
        if (dropdownOpen && suggestions[dropdownIdx]) {
          addProductToGrid(suggestions[dropdownIdx]);
        } else {
          setDropdownOpen(true);
        }
        return;
      }
      const exact = products.find(
        (p) => p.isActive && (p.code.toLowerCase() === q || p.barcode.toLowerCase() === q)
      );
      if (exact) {
        addProductToGrid(exact);
      } else if (suggestions[dropdownIdx]) {
        addProductToGrid(suggestions[dropdownIdx]);
      } else {
        setDropdownOpen(false);
        setOutsideModal({ open: true, initialName: skuQuery.trim() });
      }
    } else if (e.key === 'Escape') {
      setDropdownOpen(false);
    }
  };

  const updateLineField = (
    lineId: string,
    field: 'rate' | 'qty' | 'unitDiscount' | 'discountPct',
    rawValue: string
  ) => {
    if (isViewOnlySaved) return;
    const num = Number(rawValue);
    if (Number.isNaN(num)) return;

    onUpdateDraft((prev) => ({
      ...prev,
      lines: prev.lines.map((l) => {
        if (l.id !== lineId) return l;
        let nextRate = l.rate;
        let nextOriginalRate = l.originalRate;
        let nextQty = l.qty;
        let nextUnitDist = l.unitDiscount;
        let nextDiscPct = l.discountPct;
        let rateOverridden = l.rateOverridden;

        if (field === 'rate' && (isAdmin || isOutsideLine(l))) {
          nextRate = Math.max(0, num);
          if (isOutsideLine(l)) {
            nextOriginalRate = nextRate;
            rateOverridden = false;
          } else {
            rateOverridden = nextRate !== l.originalRate;
          }
        } else if (field === 'qty') {
          if (num === 0) return l;
          nextQty = l.isReturn ? -Math.abs(num) : Math.abs(num);
        } else if (field === 'unitDiscount') {
          nextUnitDist = Math.min(l.rate, Math.max(0, num));
        } else if (field === 'discountPct') {
          nextDiscPct = Math.min(100, Math.max(0, num));
        }

        return {
          ...l,
          rate: nextRate,
          originalRate: nextOriginalRate,
          rateOverridden,
          qty: nextQty,
          unitDiscount: nextUnitDist,
          discountPct: nextDiscPct,
          lineTotal: computeLineTotal(nextRate, nextUnitDist, nextQty, nextDiscPct),
        };
      }),
    }));
  };

  const removeLine = (lineId: string) => {
    if (isViewOnlySaved) return;
    onUpdateDraft((prev) => ({
      ...prev,
      lines: prev.lines
        .filter((l) => l.id !== lineId)
        .map((l, idx) => ({ ...l, srNo: idx + 1 })),
    }));
    productSearchInputRef.current?.focus();
  };

  useEffect(() => {
    const handleDel = (e: KeyboardEvent) => {
      if (e.key !== 'Delete' || isViewOnlySaved || !selectedLineId) return;
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      e.preventDefault();
      removeLine(selectedLineId);
    };
    window.addEventListener('keydown', handleDel);
    return () => window.removeEventListener('keydown', handleDel);
  }, [selectedLineId, isViewOnlySaved]);

  const selectedLine = draft.lines.find((l) => l.id === selectedLineId) || null;
  const selectedLineProduct = selectedLine
    ? products.find((p) => p.id === selectedLine.productId) || null
    : null;
  const displayPictureUrl =
    draft.showPictureCheckbox && (selectedLine?.pictureUrl || selectedLineProduct?.pictureUrl);

  const visibleColumns = columns.filter((c) => c.visible);
  const holdLimitReached = heldReceipts.length >= settings.holdLimit;

  const hasBillLines = !isViewOnlySaved && draft.lines.length > 0;
  const readyToSave =
    hasBillLines && cashShortBy === 0 && refundShortBy === 0 && !missingReturnReason;

  const isGiftBill = draft.receiptFormat === 'Gift Receipt';
  const billDateTime = isViewOnlySaved && loadedSavedReceipt ? loadedSavedReceipt.dateTime : liveNow;

  return (
    <div className="flex-1 flex flex-col min-h-0 px-3 sm:px-5 pt-3 pb-4 lg:pb-2 gap-3.5 lg:overflow-y-auto">
      {/* OPEN TOP HEADER & SINGLE SEARCH STRIP (No outer card box) */}
      <div className="space-y-3 shrink-0">
        {/* Title + Quiet Unboxed Metadata + Subtle Actions */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-0.5">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 min-w-0">
            <h1 className="font-display text-[19px] sm:text-[21px] font-semibold text-[#F5F5F7] whitespace-nowrap">
              Sale &amp; Return
            </h1>

            <span className="text-[12px] font-mono tabular-nums text-[#98989F]">
              {draft.receiptNo}
            </span>

            <span aria-hidden="true" className="text-[#5E5E64] hidden sm:inline">
              ·
            </span>

            <div className="flex items-center gap-1.5 text-[12px] text-[#98989F]">
              {isAdmin && !isViewOnlySaved ? (
                <input
                  type="date"
                  value={formatInputDate(draft.dateTime)}
                  onChange={(e) => {
                    if (!e.target.value) return;
                    const [y, m, d] = e.target.value.split('-').map(Number);
                    if (!y || !m || !d) return;
                    const base = new Date(draft.dateTime);
                    const nextDate = Number.isNaN(base.getTime()) ? new Date() : base;
                    nextDate.setFullYear(y, m - 1, d);
                    onUpdateDraft((prev) => ({ ...prev, dateTime: nextDate.toISOString() }));
                  }}
                  aria-label="Receipt date"
                  className="bg-transparent text-[12px] font-mono text-[#D1D1D6] hover:text-white focus:outline-none cursor-pointer"
                />
              ) : (
                <span className="font-mono">{formatPosDate(draft.dateTime)}</span>
              )}
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums text-[#D1D1D6]">
                {formatClock12(billDateTime)}
              </span>
            </div>

            {draft.recallingHeldId && (
              <span className="text-[11px] font-semibold text-[#FFD60A] uppercase tracking-wider">
                · Held
              </span>
            )}
            {isViewOnlySaved && loadedSavedReceipt && (
              <span
                className={`text-[11px] font-semibold uppercase tracking-wider ${
                  loadedSavedReceipt.status === 'Voided' ? 'text-[#FF453A]' : 'text-[#D1D1D6]'
                }`}
              >
                · {loadedSavedReceipt.status === 'Voided' ? 'Voided' : 'View Mode'}
              </span>
            )}
            {draft.editingReceiptId && !isViewOnlySaved && (
              <span className="text-[11px] font-semibold text-[#30D158] uppercase tracking-wider">
                · Editing
              </span>
            )}
            {draft.returnMode && (
              <span className="text-[11px] font-semibold text-[#FF453A] uppercase tracking-wider flex items-center gap-1">
                · Return Mode
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] text-[#98989F]">
            <button
              type="button"
              onClick={onOpenAltInvoice}
              title="Alt. Invoice (Alt+I)"
              className="hover:text-[#F5F5F7] transition-colors cursor-pointer whitespace-nowrap"
            >
              Alt. Invoice{draft.altInvoiceNo ? `: ${draft.altInvoiceNo}` : ''}
            </button>
            <span aria-hidden="true" className="text-white/15">
              |
            </span>
            <button
              type="button"
              onClick={onOpenGridSettings}
              className="flex items-center gap-1 hover:text-[#F5F5F7] transition-colors cursor-pointer whitespace-nowrap"
            >
              <Settings2 className="w-3.5 h-3.5" />
              <span>Columns</span>
            </button>
            <span aria-hidden="true" className="text-white/15 hidden sm:inline">
              |
            </span>
            <button
              type="button"
              onClick={onToggleViewDensity}
              className="hover:text-[#F5F5F7] transition-colors cursor-pointer whitespace-nowrap hidden sm:inline"
            >
              {viewDensity === 'comfortable' ? 'Comfortable' : 'Compact'}
            </button>
          </div>
        </div>

        {/* Open Input Row: Qty | SINGLE SEARCH BAR | Customer | Salesperson | Return & Reason */}
        <div className="grid grid-cols-12 gap-2.5 sm:gap-3 items-start">
          {/* Qty */}
          <div className="col-span-3 sm:col-span-2 xl:col-span-1">
            <label htmlFor="pos-qty" className="block text-[11px] text-[#98989F] mb-1">
              Qty
            </label>
            <input
              id="pos-qty"
              type="number"
              min="1"
              disabled={isViewOnlySaved}
              value={draft.qtyInput}
              onChange={(e) =>
                onUpdateDraft((prev) => ({
                  ...prev,
                  qtyInput: Math.max(1, Number(e.target.value) || 1),
                }))
              }
              className="pos-input w-full h-10 text-right font-mono tabular-nums"
            />
          </div>

          {/* THE SINGLE FLOATING SEARCH BAR */}
          <div className="col-span-9 sm:col-span-10 xl:col-span-5 relative" ref={skuWrapperRef}>
            <label htmlFor="pos-product-sku" className="block text-[11px] text-[#98989F] mb-1">
              Search Medicine / Barcode <span className="text-[#5E5E64]">· F2</span>
            </label>
            <div className="flex items-center gap-2">
              <div className="relative flex-1 min-w-0">
                <Search className="w-4 h-4 text-[#98989F] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="pos-product-sku"
                  ref={productSearchInputRef}
                  type="text"
                  autoFocus
                  autoComplete="off"
                  disabled={isViewOnlySaved}
                  value={skuQuery}
                  onClick={() => !isViewOnlySaved && setDropdownOpen(true)}
                  onChange={(e) => {
                    setSkuQuery(e.target.value);
                    setDropdownOpen(true);
                  }}
                  onKeyDown={handleSkuKeyDown}
                  placeholder="Scan barcode or type medicine name / code..."
                  className="pos-input w-full h-10 pl-10 pr-8 text-[13.5px]"
                />
                {skuQuery && !isViewOnlySaved && (
                  <button
                    type="button"
                    aria-label="Clear product search"
                    onMouseDown={(e) => {
                      e.preventDefault();
                      setSkuQuery('');
                      setDropdownOpen(true);
                      productSearchInputRef.current?.focus();
                    }}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-md hover:bg-white/10 text-[#98989F] hover:text-[#F5F5F7] cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}

                <AnimatePresence>
                  {dropdownOpen && !isViewOnlySaved && (
                    <motion.div
                      initial={{ opacity: 0, y: -4, scale: 0.99 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: -4, scale: 0.99 }}
                      transition={{ duration: 0.14, ease: [0.22, 1, 0.36, 1] }}
                      className="glass-modal absolute left-0 right-0 top-full mt-2 rounded-2xl z-40 overflow-hidden"
                    >
                      {!skuQuery.trim() && suggestions.length > 0 && (
                        <div className="px-3.5 py-2 border-b border-white/[0.06] text-[11px] text-[#98989F] flex items-center justify-between">
                          <span>Quick Medicines</span>
                          <span className="font-mono text-[#5E5E64]">Enter to add</span>
                        </div>
                      )}
                      {suggestions.length === 0 ? (
                        <div className="px-4 py-3.5 text-[12.5px] text-[#98989F] flex flex-wrap items-center justify-between gap-2">
                          <span>No medicine found for "{skuQuery.trim()}"</span>
                          <div className="flex flex-wrap items-center gap-2 shrink-0">
                            <button
                              type="button"
                              onMouseDown={(e) => {
                                e.preventDefault();
                                setDropdownOpen(false);
                                setOutsideModal({ open: true, initialName: skuQuery.trim() });
                              }}
                              className="px-3 py-1.5 rounded-lg bg-[#F5F5F7] hover:bg-white text-[12px] font-semibold text-[#08080A] shrink-0 cursor-pointer transition-colors"
                            >
                              + Bill Outside (No Stock)
                            </button>
                            <button
                              type="button"
                              onMouseDown={(e) => {
                                e.preventDefault();
                                setDropdownOpen(false);
                                onOpenProductFinder();
                              }}
                              className="px-3 py-1.5 rounded-lg bg-white/[0.08] hover:bg-white/[0.14] text-[12px] text-[#F5F5F7] shrink-0 cursor-pointer transition-colors"
                            >
                              Catalog (F3)
                            </button>
                          </div>
                        </div>
                      ) : (
                        <>
                          {suggestions.map((p, idx) => (
                            <button
                              key={p.id}
                              type="button"
                              onMouseDown={(e) => {
                                e.preventDefault();
                                addProductToGrid(p);
                              }}
                              className={`w-full px-3.5 py-2.5 text-left flex items-center justify-between gap-3 text-[13px] border-b border-white/[0.04] last:border-b-0 transition-colors cursor-pointer ${
                                idx === dropdownIdx ? 'bg-white/[0.1]' : 'hover:bg-white/[0.06]'
                              }`}
                            >
                              <div className="min-w-0">
                                <div className="font-medium text-[#F5F5F7] truncate">
                                  <span className="font-mono text-[11.5px] text-[#98989F] mr-2">
                                    {p.code}
                                  </span>
                                  {p.name}
                                </div>
                                <div className="text-[11px] text-[#98989F] truncate mt-0.5">
                                  {catNameMap.get(p.categoryId) || 'General'} · {p.unit}
                                  {p.genericName ? ` · ${p.genericName}` : ''}
                                  {p.stockQty !== null && (
                                    <span className={p.stockQty <= 0 ? 'text-[#FFD60A]' : ''}>
                                      {p.stockQty <= 0
                                        ? ' · Stock: 0 (Stays 0)'
                                        : ` · Stock: ${p.stockQty}`}
                                    </span>
                                  )}
                                </div>
                              </div>
                              <div className="font-mono tabular-nums text-[13px] font-semibold text-[#F5F5F7] shrink-0">
                                {formatMoney(p.saleRate)}
                              </div>
                            </button>
                          ))}
                          {skuQuery.trim() && (
                            <button
                              type="button"
                              onMouseDown={(e) => {
                                e.preventDefault();
                                setDropdownOpen(false);
                                setOutsideModal({ open: true, initialName: skuQuery.trim() });
                              }}
                              className="w-full px-3.5 py-2 text-left flex items-center justify-between gap-2 text-[12px] text-[#FFD60A] bg-white/[0.02] hover:bg-white/[0.06] border-t border-white/[0.07] cursor-pointer transition-colors"
                            >
                              <span>+ Bill "{skuQuery.trim()}" from Outside (No Stock Added)</span>
                              <span className="text-[11px] text-[#98989F] shrink-0">Enter price</span>
                            </button>
                          )}
                        </>
                      )}
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>

              <button
                type="button"
                disabled={isViewOnlySaved}
                onClick={() => {
                  setDropdownOpen(false);
                  setOutsideModal({ open: true, initialName: skuQuery.trim() });
                }}
                title="Bill an outside / non-stock medicine at its price without adding to stock"
                className="h-10 px-2.5 sm:px-3 rounded-xl bg-white/[0.05] hover:bg-white/[0.09] border border-white/[0.08] flex items-center gap-1.5 text-[12.5px] text-[#FFD60A] shrink-0 disabled:opacity-40 cursor-pointer transition-colors"
              >
                <ShoppingBag className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Outside</span>
              </button>

              <button
                type="button"
                disabled={isViewOnlySaved}
                onClick={onOpenProductFinder}
                title="Browse Product Catalog (F3)"
                className="h-10 px-2.5 sm:px-3 rounded-xl bg-white/[0.05] hover:bg-white/[0.09] border border-white/[0.08] flex items-center gap-1.5 text-[12.5px] text-[#D1D1D6] shrink-0 disabled:opacity-40 cursor-pointer transition-colors"
              >
                <ListFilter className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Catalog</span>
              </button>
            </div>
          </div>

          {/* Customer / Member + Unboxed Credit Metadata */}
          <div className="col-span-12 md:col-span-6 xl:col-span-3">
            <div className="flex items-center justify-between mb-1">
              <label className="block text-[11px] text-[#98989F]">
                Customer <span className="text-[#5E5E64]">· F4</span>
              </label>
              <button
                type="button"
                disabled={isViewOnlySaved}
                onClick={onOpenCustomerLookup}
                title="Search Customer Directory (F4)"
                className="text-[10.5px] text-[#98989F] hover:text-[#F5F5F7] disabled:opacity-40 cursor-pointer transition-colors"
              >
                Lookup
              </button>
            </div>
            <div className="flex items-center gap-1.5">
              <select
                disabled={isViewOnlySaved}
                value={selectedCustomer?.id || 'cust-walkin'}
                onChange={(e) =>
                  onUpdateDraft((prev) => ({ ...prev, customerId: e.target.value }))
                }
                className="pos-input flex-1 min-w-0 h-10 text-[13px]"
                aria-label="Customer"
              >
                {customers.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.code} · {c.name}
                    {c.defaultDiscountPct > 0 ? ` (${c.defaultDiscountPct}% disc)` : ''}
                  </option>
                ))}
              </select>
              <button
                type="button"
                disabled={isViewOnlySaved}
                onClick={onOpenQuickAddCustomer}
                title="Quick-Add Customer"
                className="h-10 w-10 rounded-xl bg-white/[0.05] hover:bg-white/[0.09] border border-white/[0.08] flex items-center justify-center shrink-0 disabled:opacity-40 cursor-pointer transition-colors"
              >
                <Plus className="w-4 h-4 text-[#D1D1D6]" />
              </button>
            </div>
            {(selectedCustomer?.creditLimit > 0 || selectedCustomer?.receivable > 0) && (
              <div className="mt-1 px-0.5 text-[11px] font-mono tabular-nums text-[#98989F] flex items-center gap-2">
                <span>Limit: {formatMoney(selectedCustomer.creditLimit)}</span>
                <span aria-hidden="true">·</span>
                <span className={selectedCustomer.receivable > 0 ? 'text-[#FFD60A]' : ''}>
                  Due: {formatMoney(selectedCustomer.receivable)}
                </span>
              </div>
            )}
          </div>

          {/* Salesperson + Quick Return Controls */}
          <div className="col-span-12 md:col-span-6 xl:col-span-3">
            <label className="block text-[11px] text-[#98989F] mb-1">Salesperson &amp; Mode</label>
            <div className="flex flex-wrap items-center gap-1.5">
              <div className="flex items-center gap-1.5 flex-1 min-w-[165px]">
                <select
                  disabled={isViewOnlySaved}
                  value={selectedSalesperson?.id || ''}
                  onChange={(e) =>
                    onUpdateDraft((prev) => ({ ...prev, salespersonId: e.target.value }))
                  }
                  className="pos-input flex-1 min-w-0 h-10 text-[13px]"
                  aria-label="Salesperson"
                >
                  {users
                    .filter((u) => u.isActive)
                    .map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.name}
                      </option>
                    ))}
                </select>
                <button
                  type="button"
                  disabled={isViewOnlySaved}
                  onClick={onOpenSalespersonLookup}
                  title="Manage / quick-add salesperson"
                  className="h-10 w-9 rounded-xl bg-white/[0.05] hover:bg-white/[0.09] border border-white/[0.08] flex items-center justify-center shrink-0 disabled:opacity-40 cursor-pointer transition-colors"
                >
                  <UserPlus className="w-3.5 h-3.5 text-[#D1D1D6]" />
                </button>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  disabled={isViewOnlySaved}
                  onClick={() =>
                    onUpdateDraft((prev) => ({ ...prev, returnMode: !prev.returnMode }))
                  }
                  title="Toggle Return Mode (F6)"
                  className={`h-10 px-2.5 rounded-xl text-[12px] font-medium border transition-colors cursor-pointer disabled:opacity-40 shrink-0 ${
                    draft.returnMode
                      ? 'bg-[#FF453A]/20 border-[#FF453A]/70 text-[#FF453A]'
                      : 'bg-white/[0.05] border-white/[0.08] text-[#D1D1D6] hover:bg-white/[0.09]'
                  }`}
                >
                  Return
                </button>
                <button
                  type="button"
                  disabled={isViewOnlySaved}
                  onClick={() =>
                    onOpenReturnReason(selectedLine?.isReturn ? selectedLine.id : undefined)
                  }
                  title="Return Reason (F7)"
                  className="h-10 px-2.5 rounded-xl text-[12px] bg-white/[0.05] border border-white/[0.08] text-[#D1D1D6] hover:bg-white/[0.09] disabled:opacity-40 cursor-pointer transition-colors shrink-0"
                >
                  Reason
                </button>
              </div>
            </div>
            <div className="mt-1 px-0.5 flex items-center justify-between gap-3 text-[11px] text-[#98989F]">
              <div className="flex items-center gap-3">
                <label className="flex items-center gap-1.5 cursor-pointer select-none hover:text-[#F5F5F7]">
                  <input
                    type="checkbox"
                    checked={draft.holdQtyCheckbox}
                    onChange={(e) =>
                      onUpdateDraft((prev) => ({ ...prev, holdQtyCheckbox: e.target.checked }))
                    }
                    className="accent-[#F5F5F7]"
                  />
                  <span>Hold Qty</span>
                </label>
                <label className="flex items-center gap-1.5 cursor-pointer select-none hover:text-[#F5F5F7]">
                  <input
                    type="checkbox"
                    checked={draft.showPictureCheckbox}
                    onChange={(e) =>
                      onUpdateDraft((prev) => ({ ...prev, showPictureCheckbox: e.target.checked }))
                    }
                    className="accent-[#F5F5F7]"
                  />
                  <span>Photo</span>
                </label>
              </div>
              {displayPictureUrl && (
                <img
                  src={displayPictureUrl}
                  alt={selectedLine?.productName || 'Medicine'}
                  className="h-5 w-5 rounded object-cover border border-white/20"
                />
              )}
            </div>
          </div>
        </div>

        {/* Return Mode Original Receipt Bar (Smoothly animated) */}
        <AnimatePresence>
          {(draft.returnMode || hasReturnLines || draft.originalReceiptNo) && (
            <motion.div
              initial={{ opacity: 0, y: -6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
              className="pt-2 border-t border-white/[0.07] flex flex-wrap items-center justify-between gap-3"
            >
              <div className="flex flex-wrap items-center gap-2.5">
                <span className="text-[12px] text-[#98989F]">Original Receipt #</span>
                <input
                  type="text"
                  disabled={isViewOnlySaved}
                  value={draft.originalReceiptNo}
                  onChange={(e) =>
                    onUpdateDraft((prev) => ({ ...prev, originalReceiptNo: e.target.value }))
                  }
                  placeholder="FP-YYYYMMDD-0001"
                  className="pos-input w-full sm:w-44 font-mono text-[12px] h-8"
                />
                <button
                  type="button"
                  disabled={isViewOnlySaved}
                  onClick={() => onOpenSearchReceipt(true)}
                  className="h-8 px-3 rounded-lg bg-white/[0.05] hover:bg-white/[0.09] border border-white/[0.08] text-[12px] text-[#D1D1D6] cursor-pointer transition-colors"
                >
                  Pick Receipt
                </button>
                {(() => {
                  const origQuery = draft.originalReceiptNo.trim().toLowerCase();
                  const matchedOrig = origQuery
                    ? receipts.find(
                        (r) =>
                          r.status !== 'Held' &&
                          r.status !== 'Voided' &&
                          r.receiptNo.toLowerCase() === origQuery &&
                          r.lines.some((l) => !l.isReturn && l.qty > 0)
                      )
                    : undefined;
                  if (!matchedOrig) return null;
                  return (
                    <button
                      type="button"
                      disabled={isViewOnlySaved}
                      onClick={() => {
                        const saleLines = matchedOrig.lines.filter(
                          (l) => !l.isReturn && l.qty > 0
                        );
                        onUpdateDraft((prev) => {
                          const reasonToApply =
                            prev.activeReturnReason || 'Customer changed mind';
                          const returnLines: ReceiptLine[] = saleLines.map((l, idx) => {
                            const negQty = -Math.abs(l.qty);
                            return {
                              ...l,
                              id: `line-${Date.now()}-${idx}-${Math.random()
                                .toString(36)
                                .slice(2, 6)}`,
                              receiptId: prev.receiptNo,
                              srNo: prev.lines.length + idx + 1,
                              qty: negQty,
                              lineTotal: computeLineTotal(
                                l.rate,
                                l.unitDiscount,
                                negQty,
                                l.discountPct
                              ),
                              isReturn: true,
                              returnReason: reasonToApply,
                            };
                          });
                          return {
                            ...prev,
                            returnMode: true,
                            activeReturnReason: reasonToApply,
                            customerId: matchedOrig.customerId,
                            lines: [...prev.lines, ...returnLines].map((l, i) => ({
                              ...l,
                              srNo: i + 1,
                            })),
                          };
                        });
                      }}
                      className="h-8 px-3 rounded-lg bg-[#FF453A]/15 hover:bg-[#FF453A]/25 border border-[#FF453A]/30 text-[12px] text-[#FF453A] font-medium cursor-pointer transition-colors"
                    >
                      Load Items ({matchedOrig.lines.filter((l) => !l.isReturn && l.qty > 0).length})
                    </button>
                  );
                })()}
              </div>
              {missingReturnReason && (
                <span className="text-[12px] text-[#FF453A] font-medium">
                  Return reason required — click Reason (F7) before saving.
                </span>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* MAIN WORKSPACE SPLIT: LEFT (GRID + UNBOXED PAYMENT) | RIGHT (FLOATING BILL PREVIEW) */}
      <div className="flex-1 grid grid-cols-1 lg:grid-cols-12 gap-5 min-h-0 lg:min-h-[460px]">
        {/* LEFT COLUMN (8 cols) */}
        <div className="lg:col-span-8 flex flex-col gap-4 min-h-0">
          {/* ITEM GRID — Single clean surface */}
          <div className="flex-1 surface-soft rounded-2xl flex flex-col min-h-[220px] max-h-[55vh] lg:max-h-none overflow-hidden">
            {draft.returnMode && (
              <div className="px-4 py-1.5 bg-[#FF453A]/12 border-b border-[#FF453A]/30 flex flex-wrap items-center justify-between gap-2 shrink-0">
                <span className="text-[12px] font-medium text-[#FF453A] flex items-center gap-1.5">
                  <RotateCcw className="w-3.5 h-3.5" />
                  Return Mode — next scanned items are added with negative quantity
                </span>
                {draft.activeReturnReason && (
                  <span className="text-[12px] text-[#F5F5F7]">
                    Reason: {draft.activeReturnReason}
                  </span>
                )}
              </div>
            )}

            <div className="flex-1 overflow-auto">
              <table className="w-full text-[13px] border-collapse">
                <thead className="sticky top-0 z-10 bg-[#121215]/95 backdrop-blur-md border-b border-white/[0.07] text-[#98989F]">
                  <tr>
                    {visibleColumns.map((col) => {
                      const isNumeric = [
                        'rate',
                        'qty',
                        'unitDiscount',
                        'discountPct',
                        'lineTotal',
                      ].includes(col.key);
                      return (
                        <th
                          key={col.key}
                          className={`py-2.5 px-3 font-medium whitespace-nowrap text-[11.5px] ${
                            isNumeric
                              ? 'text-right'
                              : col.key === 'delete' || col.key === 'srNo'
                              ? 'text-center'
                              : 'text-left'
                          }`}
                        >
                          {col.label}
                        </th>
                      );
                    })}
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.045]">
                  {draft.lines.length === 0 ? (
                    <tr>
                      <td colSpan={visibleColumns.length} className="py-16 px-4 text-center">
                        <p className="text-[14px] font-medium text-[#D1D1D6]">
                          Scan or search a medicine to begin
                        </p>
                        <p className="text-[12px] text-[#6E6E73] mt-1">
                          Press F2 to focus the search bar or F3 to browse the catalog
                        </p>
                      </td>
                    </tr>
                  ) : (
                    draft.lines.map((line) => {
                      const isSelected = line.id === selectedLineId;
                      const rowHeight = viewDensity === 'compact' ? 'h-9' : 'h-11';
                      return (
                        <tr
                          key={line.id}
                          onClick={() => setSelectedLineId(line.id)}
                          className={`${rowHeight} transition-colors duration-100 cursor-pointer ${
                            line.isReturn
                              ? 'bg-[#FF453A]/[0.07] hover:bg-[#FF453A]/[0.12]'
                              : isSelected
                              ? 'bg-white/[0.07]'
                              : 'hover:bg-white/[0.035]'
                          }`}
                        >
                          {visibleColumns.map((col) => {
                            if (col.key === 'srNo') {
                              return (
                                <td
                                  key={col.key}
                                  className="px-3 text-center font-mono text-[12px] text-[#6E6E73] w-10"
                                >
                                  {line.srNo}
                                </td>
                              );
                            }
                            if (col.key === 'productCode') {
                              return (
                                <td
                                  key={col.key}
                                  className="px-3 font-mono text-[12px] text-[#98989F] whitespace-nowrap"
                                >
                                  {line.productCode}
                                </td>
                              );
                            }
                            if (col.key === 'productName') {
                              const outsideItem = isOutsideLine(line);
                              const catalogProd = outsideItem
                                ? null
                                : products.find((p) => p.id === line.productId) || null;
                              const isZeroStockSale =
                                !outsideItem &&
                                !line.isReturn &&
                                catalogProd !== null &&
                                catalogProd.stockQty !== null &&
                                catalogProd.stockQty <= 0;

                              return (
                                <td key={col.key} className="px-3 min-w-[160px]">
                                  <div className="flex flex-wrap items-center gap-1.5">
                                    <span
                                      className={`font-medium ${
                                        line.isReturn ? 'text-[#FF453A]' : 'text-[#F5F5F7]'
                                      }`}
                                    >
                                      {line.productName}
                                    </span>
                                    <span className="text-[11px] text-[#6E6E73]">{line.unit}</span>
                                    {outsideItem && (
                                      <span className="text-[10.5px] font-medium text-[#FFD60A]">
                                        Outside · No stock
                                      </span>
                                    )}
                                    {isZeroStockSale && (
                                      <span className="text-[10.5px] text-[#FFD60A]">
                                        0 stock · stays 0
                                      </span>
                                    )}
                                  </div>
                                  {line.isReturn && (
                                    <div className="text-[11px] text-[#FF453A] flex items-center gap-1.5">
                                      <span>
                                        Return:{' '}
                                        {line.returnReason || (
                                          <span className="underline">Reason required</span>
                                        )}
                                      </span>
                                      {!isViewOnlySaved && (
                                        <button
                                          type="button"
                                          onClick={(e) => {
                                            e.stopPropagation();
                                            onOpenReturnReason(line.id);
                                          }}
                                          className="text-[11px] underline text-[#D1D1D6] hover:text-white cursor-pointer"
                                        >
                                          Edit
                                        </button>
                                      )}
                                    </div>
                                  )}
                                </td>
                              );
                            }
                            if (col.key === 'unit') {
                              return (
                                <td
                                  key={col.key}
                                  className="px-3 text-[#98989F] whitespace-nowrap text-[12px]"
                                >
                                  {line.unit}
                                </td>
                              );
                            }
                            if (col.key === 'rate') {
                              const canEditRate = (isAdmin || isOutsideLine(line)) && !isViewOnlySaved;
                              return (
                                <td key={col.key} className="px-2 text-right w-20">
                                  {canEditRate ? (
                                    <input
                                      type="number"
                                      step="0.01"
                                      min="0"
                                      value={line.rate}
                                      onChange={(e) =>
                                        updateLineField(line.id, 'rate', e.target.value)
                                      }
                                      className="w-18 h-7 px-2 rounded-lg bg-white/[0.05] border border-white/[0.08] text-right font-mono tabular-nums text-[12px] text-[#F5F5F7] focus:outline-none focus:border-white/30"
                                    />
                                  ) : (
                                    <span className="font-mono tabular-nums text-[#F5F5F7]">
                                      {formatMoney(line.rate)}
                                    </span>
                                  )}
                                </td>
                              );
                            }
                            if (col.key === 'qty') {
                              return (
                                <td key={col.key} className="px-2 text-right w-16">
                                  {isViewOnlySaved ? (
                                    <span
                                      className={`font-mono tabular-nums ${
                                        line.isReturn ? 'text-[#FF453A]' : 'text-[#F5F5F7]'
                                      }`}
                                    >
                                      {line.qty}
                                    </span>
                                  ) : (
                                    <input
                                      type="number"
                                      value={line.qty}
                                      onChange={(e) =>
                                        updateLineField(line.id, 'qty', e.target.value)
                                      }
                                      className={`w-14 h-7 px-2 rounded-lg bg-white/[0.05] border border-white/[0.08] text-right font-mono tabular-nums text-[12px] focus:outline-none focus:border-white/30 ${
                                        line.isReturn ? 'text-[#FF453A]' : 'text-[#F5F5F7]'
                                      }`}
                                    />
                                  )}
                                </td>
                              );
                            }
                            if (col.key === 'unitDiscount') {
                              return (
                                <td key={col.key} className="px-2 text-right w-16">
                                  {isViewOnlySaved ? (
                                    <span className="font-mono tabular-nums text-[#98989F]">
                                      {formatMoney(line.unitDiscount)}
                                    </span>
                                  ) : (
                                    <input
                                      type="number"
                                      step="0.01"
                                      min="0"
                                      max={line.rate}
                                      value={line.unitDiscount}
                                      onChange={(e) =>
                                        updateLineField(line.id, 'unitDiscount', e.target.value)
                                      }
                                      className="w-14 h-7 px-2 rounded-lg bg-white/[0.05] border border-white/[0.08] text-right font-mono tabular-nums text-[12px] text-[#F5F5F7] focus:outline-none focus:border-white/30"
                                    />
                                  )}
                                </td>
                              );
                            }
                            if (col.key === 'discountPct') {
                              return (
                                <td key={col.key} className="px-2 text-right w-16">
                                  {isViewOnlySaved ? (
                                    <span className="font-mono tabular-nums text-[#98989F]">
                                      {line.discountPct}%
                                    </span>
                                  ) : (
                                    <input
                                      type="number"
                                      step="0.1"
                                      min="0"
                                      max="100"
                                      value={line.discountPct}
                                      onChange={(e) =>
                                        updateLineField(line.id, 'discountPct', e.target.value)
                                      }
                                      className="w-14 h-7 px-2 rounded-lg bg-white/[0.05] border border-white/[0.08] text-right font-mono tabular-nums text-[12px] text-[#F5F5F7] focus:outline-none focus:border-white/30"
                                    />
                                  )}
                                </td>
                              );
                            }
                            if (col.key === 'lineTotal') {
                              return (
                                <td
                                  key={col.key}
                                  className={`px-3 text-right font-mono tabular-nums font-medium whitespace-nowrap ${
                                    line.lineTotal < 0 ? 'text-[#FF453A]' : 'text-[#F5F5F7]'
                                  }`}
                                >
                                  {formatMoney(line.lineTotal)}
                                </td>
                              );
                            }
                            return (
                              <td key={col.key} className="px-2 text-center w-10">
                                <button
                                  type="button"
                                  disabled={isViewOnlySaved}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    removeLine(line.id);
                                  }}
                                  title="Remove line"
                                  className="p-1.5 rounded-lg text-[#98989F] hover:bg-[#FF453A]/15 hover:text-[#FF453A] disabled:opacity-30 cursor-pointer transition-colors"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </td>
                            );
                          })}
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            {/* Quiet Grid Footer */}
            <div className="px-4 py-2 border-t border-white/[0.06] flex items-center justify-between text-[12px] text-[#98989F] shrink-0">
              <span className="font-mono tabular-nums">
                Record{' '}
                {draft.lines.length === 0
                  ? 0
                  : draft.lines.findIndex((l) => l.id === selectedLineId) + 1}{' '}
                of {draft.lines.length}
              </span>
              <span className="font-mono tabular-nums">
                Total Qty: <strong className="text-[#F5F5F7]">{totals.totalQty}</strong>
              </span>
            </div>
          </div>

          {/* UNBOXED PAYMENT & HOLDING STRIP (Whitespace + Hairline Dividers, Zero Nested Boxes) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-12 gap-4 pt-3 border-t border-white/[0.07] xl:divide-x xl:divide-white/[0.07] shrink-0">
            {/* Payment Mode & Holding */}
            <div className="sm:col-span-2 xl:col-span-5 xl:pr-4 min-w-0 flex flex-col justify-between gap-3">
              <div>
                <div className="flex items-center justify-between text-[11px] text-[#98989F] mb-1.5">
                  <span>Payment Mode</span>
                  <span className="font-mono text-[#5E5E64]">F10</span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-1 p-1 rounded-xl bg-white/[0.04] border border-white/[0.06]">
                  {PAYMENT_MODES.map((m) => {
                    const active = draft.paymentMode === m.value;
                    return (
                      <button
                        key={m.value}
                        type="button"
                        disabled={isViewOnlySaved}
                        onClick={() =>
                          onUpdateDraft((prev) => ({
                            ...prev,
                            paymentMode: m.value,
                            cashReceived:
                              m.value === 'Credit Card' || m.value === 'Credit'
                                ? 0
                                : prev.cashReceived,
                          }))
                        }
                        className={`h-7 rounded-lg text-[11.5px] font-medium transition-colors whitespace-nowrap truncate px-1.5 cursor-pointer disabled:opacity-45 ${
                          active
                            ? 'bg-white/[0.14] text-[#F5F5F7] shadow-sm'
                            : 'text-[#98989F] hover:text-[#F5F5F7]'
                        }`}
                      >
                        {m.short}
                      </button>
                    );
                  })}
                </div>
                {(draft.paymentMode === 'Credit Card' ||
                  draft.paymentMode === 'Cash/Credit Card') && (
                  <select
                    disabled={isViewOnlySaved}
                    value={draft.cardTerminal}
                    onChange={(e) =>
                      onUpdateDraft((prev) => ({ ...prev, cardTerminal: e.target.value }))
                    }
                    className="pos-input w-full h-8 mt-2 text-[12px]"
                  >
                    {CARD_TERMINALS.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                )}
              </div>

              {/* Compact Holding Row */}
              <div className="flex flex-wrap items-center justify-between gap-2 text-[12px]">
                <div className="flex items-center gap-1.5">
                  <span className="text-[#98989F]">Hold</span>
                  <span
                    className={`font-mono tabular-nums font-medium ${
                      heldReceipts.length > 0 ? 'text-[#FFD60A]' : 'text-[#98989F]'
                    }`}
                  >
                    [{heldReceipts.length}/{settings.holdLimit}]
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-1">
                  <button
                    type="button"
                    disabled={heldReceipts.length === 0}
                    onClick={() => onRecallHeldByIndex(0)}
                    title="First Held Receipt"
                    className="h-7 w-7 rounded-lg bg-white/[0.04] hover:bg-white/[0.09] flex items-center justify-center disabled:opacity-30 cursor-pointer"
                  >
                    <ChevronsLeft className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={heldReceipts.length === 0}
                    onClick={() =>
                      onRecallHeldByIndex(
                        currentHeldIndex <= 0 ? heldReceipts.length - 1 : currentHeldIndex - 1
                      )
                    }
                    title="Previous Held Receipt"
                    className="h-7 w-7 rounded-lg bg-white/[0.04] hover:bg-white/[0.09] flex items-center justify-center disabled:opacity-30 cursor-pointer"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={heldReceipts.length === 0}
                    onClick={() =>
                      onRecallHeldByIndex(
                        currentHeldIndex < 0 || currentHeldIndex >= heldReceipts.length - 1
                          ? 0
                          : currentHeldIndex + 1
                      )
                    }
                    title="Next Held Receipt"
                    className="h-7 w-7 rounded-lg bg-white/[0.04] hover:bg-white/[0.09] flex items-center justify-center disabled:opacity-30 cursor-pointer"
                  >
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={heldReceipts.length === 0}
                    onClick={() => onRecallHeldByIndex(heldReceipts.length - 1)}
                    title="Last Held Receipt"
                    className="h-7 w-7 rounded-lg bg-white/[0.04] hover:bg-white/[0.09] flex items-center justify-center disabled:opacity-30 cursor-pointer"
                  >
                    <ChevronsRight className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={isViewOnlySaved || draft.lines.length === 0 || holdLimitReached}
                    onClick={onHoldReceipt}
                    title={
                      holdLimitReached
                        ? `Hold limit of ${settings.holdLimit} reached`
                        : 'Hold Receipt (F8)'
                    }
                    className="h-7 px-2.5 rounded-lg bg-[#FFD60A]/12 hover:bg-[#FFD60A]/20 text-[#FFD60A] text-[11.5px] font-medium flex items-center gap-1 disabled:opacity-30 cursor-pointer ml-1 transition-colors"
                  >
                    <PauseCircle className="w-3 h-3" />
                    <span>Hold</span>
                  </button>
                </div>
              </div>
            </div>

            {/* Notes & Print Options */}
            <div className="xl:col-span-3 xl:px-4 min-w-0 flex flex-col justify-between gap-2.5">
              <textarea
                rows={2}
                disabled={isViewOnlySaved}
                value={draft.comments}
                onChange={(e) =>
                  onUpdateDraft((prev) => ({ ...prev, comments: e.target.value }))
                }
                placeholder="Receipt notes..."
                className="w-full flex-1 rounded-xl bg-white/[0.04] border border-white/[0.07] text-[#F5F5F7] placeholder:text-[#5E5E64] px-3 py-2 text-[12.5px] resize-none focus:outline-none focus:border-white/25 transition-colors"
              />
              <div className="flex flex-wrap items-center justify-between gap-2 text-[12px]">
                <div className="flex items-center gap-1.5">
                  <span className="text-[#98989F]">Copies</span>
                  <input
                    type="number"
                    min="1"
                    max="10"
                    title="No. of Print Copies"
                    value={draft.copies}
                    onChange={(e) =>
                      onUpdateDraft((prev) => ({
                        ...prev,
                        copies: Math.max(1, Math.min(10, Number(e.target.value) || 1)),
                      }))
                    }
                    className="w-11 h-7 px-1.5 rounded-lg bg-white/[0.05] border border-white/[0.08] text-center font-mono text-[12px] text-[#F5F5F7]"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => onOpenSearchReceipt(false)}
                  title="Saved Receipts & Daily Totals (Ctrl+F)"
                  className="h-7 px-2.5 rounded-lg bg-white/[0.05] hover:bg-white/[0.09] text-[12px] text-[#D1D1D6] flex items-center gap-1.5 shrink-0 cursor-pointer transition-colors"
                >
                  <FileText className="w-3.5 h-3.5" />
                  <span>Receipts</span>
                </button>
              </div>
            </div>

            {/* Receipt Cash & Change */}
            <div className="xl:col-span-4 xl:pl-4 min-w-0 flex flex-col justify-between gap-2">
              <div>
                <div className="flex items-center justify-between gap-2 text-[11.5px] mb-1.5">
                  <label htmlFor="pos-receipt-cash" className="text-[#98989F]">
                    {draft.paymentMode === 'Cash/Credit Card'
                      ? 'Cash Part'
                      : isRefund
                      ? 'Refund Paid'
                      : 'Receipt Cash'}
                  </label>
                  <div className="flex items-center gap-2">
                    {(cashShortBy > 0 || refundShortBy > 0) && (
                      <span className="text-[11px] text-[#FFD60A] font-mono tabular-nums">
                        Short {formatMoney(cashShortBy || refundShortBy)}
                      </span>
                    )}
                    {!isViewOnlySaved &&
                      draft.paymentMode === 'Cash' &&
                      absNetTotal > 0 &&
                      draft.cashReceived !== absNetTotal && (
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateDraft((prev) => ({ ...prev, cashReceived: absNetTotal }))
                          }
                          title="Fill exact bill amount"
                          className="px-2 py-0.5 rounded-md bg-white/[0.1] hover:bg-white/[0.18] text-[11px] font-medium text-[#F5F5F7] cursor-pointer transition-colors"
                        >
                          Exact
                        </button>
                      )}
                  </div>
                </div>
                <input
                  id="pos-receipt-cash"
                  type="number"
                  step="0.01"
                  min="0"
                  disabled={
                    isViewOnlySaved ||
                    draft.paymentMode === 'Credit' ||
                    draft.paymentMode === 'Credit Card'
                  }
                  value={draft.cashReceived === 0 ? '' : draft.cashReceived}
                  placeholder={
                    draft.paymentMode === 'Credit' || draft.paymentMode === 'Credit Card'
                      ? '0.00'
                      : 'Blank = Exact cash'
                  }
                  onChange={(e) =>
                    onUpdateDraft((prev) => ({
                      ...prev,
                      cashReceived: Math.max(0, Number(e.target.value) || 0),
                    }))
                  }
                  className={`w-full h-10 px-3 rounded-xl bg-white/[0.05] border text-right font-mono tabular-nums text-[19px] font-semibold text-[#F5F5F7] placeholder:text-[13px] placeholder:font-sans placeholder:font-normal placeholder:text-[#5E5E64] focus:outline-none disabled:opacity-40 transition-colors ${
                    cashShortBy > 0 || refundShortBy > 0
                      ? 'border-[#FFD60A]/60 focus:border-[#FFD60A]'
                      : 'border-white/[0.08] focus:border-white/30'
                  }`}
                />
              </div>

              <div className="flex items-center justify-between text-[12px]">
                <span className="text-[#98989F]">
                  {draft.paymentMode === 'Cash/Credit Card'
                    ? 'Card Balance'
                    : draft.paymentMode === 'Credit Card'
                    ? 'Card Total'
                    : draft.paymentMode === 'Credit'
                    ? 'To Receivable'
                    : 'Change'}
                </span>
                <span className="font-mono tabular-nums text-[17px] font-semibold text-[#30D158]">
                  {draft.paymentMode === 'Cash'
                    ? formatMoney(changeDue)
                    : draft.paymentMode === 'Credit'
                    ? formatMoney(absNetTotal)
                    : formatMoney(cardSplitRemainder)}
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* RIGHT COLUMN (4 cols): FLOATING CUSTOMER BILL PREVIEW + INLINE ADJUSTMENTS */}
        <div className="lg:col-span-4 flex flex-col gap-3 min-h-0">
          {/* FLOATING LIVE BILL PREVIEW */}
          <div className="flex-1 surface-soft rounded-2xl flex flex-col min-h-[260px] max-h-[55vh] lg:max-h-none overflow-hidden">
            <div className="px-4 py-2.5 border-b border-white/[0.06] flex items-center justify-between shrink-0">
              <div>
                <div className="text-[13px] font-medium text-[#F5F5F7]">
                  Customer Bill Preview
                </div>
                <div className="text-[11px] text-[#98989F] font-mono">
                  {draft.receiptNo} · {draft.receiptFormat}
                </div>
              </div>
              <button
                type="button"
                onClick={onPrintCurrentOrLast}
                title="Preview / Print Bill (Ctrl+P)"
                className="h-8 px-3 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] text-[12px] font-medium text-[#F5F5F7] flex items-center gap-1.5 cursor-pointer transition-colors"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>Print</span>
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-4 flex justify-center">
              <div className="w-full max-w-[330px] bg-[#F7F7F9] text-[#09090B] rounded-xl p-4 font-mono text-[11px] leading-relaxed shadow-[0_20px_50px_-14px_rgba(0,0,0,0.85)] h-fit">
                <div className="text-center border-b border-dashed border-neutral-400 pb-2 mb-2">
                  <div className="text-[14px] font-bold uppercase tracking-wide">
                    {settings.shopName}
                  </div>
                  {settings.headerText && (
                    <div className="text-[10px] text-neutral-600">{settings.headerText}</div>
                  )}
                  {settings.address && (
                    <div className="text-[10px] text-neutral-600">{settings.address}</div>
                  )}
                  {settings.phone && (
                    <div className="text-[10px] text-neutral-600">Tel: {settings.phone}</div>
                  )}
                </div>

                <div className="text-[10px] space-y-0.5 border-b border-dashed border-neutral-400 pb-2 mb-2">
                  <div className="flex justify-between">
                    <span>Bill #:</span>
                    <span className="font-bold">{draft.receiptNo}</span>
                  </div>
                  {draft.altInvoiceNo && (
                    <div className="flex justify-between">
                      <span>Alt Inv #:</span>
                      <span>{draft.altInvoiceNo}</span>
                    </div>
                  )}
                  <div className="flex justify-between">
                    <span>Date:</span>
                    <span>
                      {formatPosDate(draft.dateTime)} {formatClock12(billDateTime)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span>Customer:</span>
                    <span className="truncate max-w-[180px]">
                      {selectedCustomer?.name || 'Walk-in Customer'}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span>Cashier:</span>
                    <span>{selectedSalesperson?.name || currentUser.name}</span>
                  </div>
                  {draft.originalReceiptNo && (
                    <div className="flex justify-between">
                      <span>Orig Bill #:</span>
                      <span>{draft.originalReceiptNo}</span>
                    </div>
                  )}
                  {isGiftBill && (
                    <div className="text-center font-bold pt-1">*** GIFT RECEIPT ***</div>
                  )}
                  {loadedSavedReceipt?.status === 'Voided' && (
                    <div className="text-center font-bold text-red-600 pt-1">
                      *** VOIDED BILL ***
                    </div>
                  )}
                </div>

                <table className="w-full text-[10px] border-b border-dashed border-neutral-400 pb-2 mb-2">
                  <thead>
                    <tr className="border-b border-neutral-500 text-left">
                      <th className="py-1">Item</th>
                      <th className="py-1 text-right">Qty</th>
                      {!isGiftBill && <th className="py-1 text-right">Rate</th>}
                      {!isGiftBill && <th className="py-1 text-right">Amt</th>}
                    </tr>
                  </thead>
                  <tbody>
                    {draft.lines.length === 0 ? (
                      <tr>
                        <td
                          colSpan={isGiftBill ? 2 : 4}
                          className="py-6 text-center text-neutral-500 italic"
                        >
                          No items on bill yet
                        </td>
                      </tr>
                    ) : (
                      draft.lines.map((line) => (
                        <tr
                          key={line.id}
                          className="align-top border-b border-neutral-200/70 last:border-b-0"
                        >
                          <td className="py-1 pr-1">
                            <div className="font-semibold">
                              {line.productName}
                              {line.isReturn ? ' [RET]' : ''}
                            </div>
                            <div className="text-[9px] text-neutral-600">
                              {line.unit}
                              {line.unitDiscount > 0 ? ` · U.Dist ${formatMoney(line.unitDiscount)}` : ''}
                              {line.discountPct > 0 ? ` · ${line.discountPct}% off` : ''}
                            </div>
                          </td>
                          <td className="py-1 text-right tabular-nums">{line.qty}</td>
                          {!isGiftBill && (
                            <td className="py-1 text-right tabular-nums">
                              {formatMoney(line.rate)}
                            </td>
                          )}
                          {!isGiftBill && (
                            <td className="py-1 text-right tabular-nums font-semibold">
                              {formatMoney(line.lineTotal)}
                            </td>
                          )}
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>

                {!isGiftBill && (
                  <div className="space-y-0.5 text-[10px] border-b border-dashed border-neutral-400 pb-2 mb-2">
                    {(totals.customerDiscount > 0 ||
                      totals.receiptDiscount > 0 ||
                      totals.adjustment !== 0 ||
                      totals.salesTax > 0) && (
                      <div className="flex justify-between">
                        <span>Gross Total:</span>
                        <span className="tabular-nums">{formatMoney(totals.grossTotal)}</span>
                      </div>
                    )}
                    {totals.customerDiscount > 0 && (
                      <div className="flex justify-between">
                        <span>Customer Disc:</span>
                        <span className="tabular-nums">-{formatMoney(totals.customerDiscount)}</span>
                      </div>
                    )}
                    {totals.receiptDiscount > 0 && (
                      <div className="flex justify-between">
                        <span>
                          Receipt Disc
                          {draft.receiptDiscountMode === 'pct' && (draft.receiptDiscountPct || 0) > 0
                            ? ` (${draft.receiptDiscountPct}%)`
                            : ''}
                          :
                        </span>
                        <span className="tabular-nums">-{formatMoney(totals.receiptDiscount)}</span>
                      </div>
                    )}
                    {totals.adjustment !== 0 && (
                      <div className="flex justify-between">
                        <span>Adjustment:</span>
                        <span className="tabular-nums">
                          {totals.adjustment > 0
                            ? `+${formatMoney(totals.adjustment)}`
                            : formatMoney(totals.adjustment)}
                        </span>
                      </div>
                    )}
                    {totals.salesTax > 0 && (
                      <div className="flex justify-between">
                        <span>Sales Tax ({settings.taxPct}%):</span>
                        <span className="tabular-nums">{formatMoney(totals.salesTax)}</span>
                      </div>
                    )}
                    <div className="flex justify-between text-[14px] font-bold pt-1 mt-1 border-t border-neutral-800">
                      <span>{isRefund ? 'REFUND DUE:' : 'NET BILL:'}</span>
                      <span className="tabular-nums">
                        {settings.currency} {formatMoney(absNetTotal)}
                      </span>
                    </div>
                    <div className="flex justify-between pt-1">
                      <span>Payment:</span>
                      <span>{draft.paymentMode}</span>
                    </div>
                    {draft.paymentMode === 'Cash' && (
                      <>
                        <div className="flex justify-between">
                          <span>{isRefund ? 'Refund Paid:' : 'Cash Paid:'}</span>
                          <span className="tabular-nums">
                            {formatMoney(
                              draft.cashReceived === 0 && draft.lines.length > 0
                                ? absNetTotal
                                : draft.cashReceived
                            )}
                          </span>
                        </div>
                        <div className="flex justify-between">
                          <span>Change:</span>
                          <span className="tabular-nums">{formatMoney(changeDue)}</span>
                        </div>
                      </>
                    )}
                    {draft.paymentMode === 'Cash/Credit Card' && (
                      <>
                        <div className="flex justify-between">
                          <span>Cash Paid:</span>
                          <span className="tabular-nums">{formatMoney(draft.cashReceived)}</span>
                        </div>
                        <div className="flex justify-between">
                          <span>Card ({draft.cardTerminal}):</span>
                          <span className="tabular-nums">{formatMoney(cardSplitRemainder)}</span>
                        </div>
                      </>
                    )}
                    {draft.paymentMode === 'Credit Card' && (
                      <div className="flex justify-between">
                        <span>Card ({draft.cardTerminal}):</span>
                        <span className="tabular-nums">{formatMoney(absNetTotal)}</span>
                      </div>
                    )}
                  </div>
                )}

                {draft.comments && (
                  <div className="text-[10px] mb-2 text-neutral-800">
                    <span className="font-bold">Notes: </span>
                    <span>{draft.comments}</span>
                  </div>
                )}

                <div className="text-center text-[10px] text-neutral-600" dir="auto">
                  {settings.footerText || 'Thank you for visiting!'}
                </div>
              </div>
            </div>
          </div>

          {/* INLINE UNBOXED ADJUSTMENTS ROW */}
          <div className="flex flex-wrap items-center justify-between gap-2.5 px-1 text-[12px] shrink-0">
            <div className="flex items-center gap-2">
              <label className="flex items-center gap-1.5 text-[#98989F] hover:text-[#F5F5F7] cursor-pointer select-none">
                <input
                  type="checkbox"
                  disabled={isViewOnlySaved}
                  checked={draft.receiptDiscountEnabled}
                  onChange={(e) =>
                    onUpdateDraft((prev) => ({
                      ...prev,
                      receiptDiscountEnabled: e.target.checked,
                    }))
                  }
                  className="accent-[#F5F5F7]"
                />
                <span>Bill Disc</span>
              </label>
              {draft.receiptDiscountEnabled && (
                <div className="inline-flex items-center gap-1">
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    max={draft.receiptDiscountMode === 'pct' ? 100 : undefined}
                    disabled={isViewOnlySaved}
                    value={
                      draft.receiptDiscountMode === 'pct'
                        ? draft.receiptDiscountPct || 0
                        : draft.receiptDiscount
                    }
                    onChange={(e) => {
                      const val = Math.max(0, Number(e.target.value) || 0);
                      onUpdateDraft((prev) =>
                        prev.receiptDiscountMode === 'pct'
                          ? { ...prev, receiptDiscountPct: Math.min(100, val) }
                          : { ...prev, receiptDiscount: val }
                      );
                    }}
                    aria-label="Whole Bill Discount"
                    className="w-16 h-7 px-2 rounded-lg bg-white/[0.05] border border-white/[0.08] text-right font-mono tabular-nums text-[12px] text-[#F5F5F7] focus:outline-none focus:border-white/30"
                  />
                  <div className="inline-flex h-7 p-0.5 rounded-lg bg-white/[0.05] border border-white/[0.08] text-[10.5px]">
                    <button
                      type="button"
                      disabled={isViewOnlySaved}
                      onClick={() =>
                        onUpdateDraft((prev) => ({ ...prev, receiptDiscountMode: 'pkr' }))
                      }
                      className={`px-1.5 rounded-md font-medium transition-colors cursor-pointer ${
                        (draft.receiptDiscountMode || 'pkr') === 'pkr'
                          ? 'bg-white/[0.16] text-[#F5F5F7]'
                          : 'text-[#8E8E93] hover:text-[#F5F5F7]'
                      }`}
                    >
                      Rs
                    </button>
                    <button
                      type="button"
                      disabled={isViewOnlySaved}
                      onClick={() =>
                        onUpdateDraft((prev) => ({ ...prev, receiptDiscountMode: 'pct' }))
                      }
                      className={`px-1.5 rounded-md font-medium transition-colors cursor-pointer ${
                        draft.receiptDiscountMode === 'pct'
                          ? 'bg-white/[0.16] text-[#F5F5F7]'
                          : 'text-[#8E8E93] hover:text-[#F5F5F7]'
                      }`}
                    >
                      %
                    </button>
                  </div>
                </div>
              )}
            </div>

            <div className="flex items-center gap-2">
              <span className="text-[#98989F]">Adj</span>
              <input
                type="text"
                inputMode="text"
                disabled={isViewOnlySaved}
                value={adjFocused ? adjText : formatAdjDisplay(draft.adjustment)}
                aria-label="Bill Adjustment (+, -, or %)"
                title="Type +50, -20, 10+5, or -10% / +10% (Up/Down arrows ±1)"
                placeholder="±Rs / ±%"
                onFocus={(e) => {
                  setAdjFocused(true);
                  setAdjText(formatAdjDisplay(draft.adjustment));
                  e.currentTarget.select();
                }}
                onChange={(e) => {
                  const cleaned = e.target.value.replace(/[^0-9.+\-%\s]/g, '');
                  setAdjText(cleaned);
                  const compact = cleaned.replace(/\s+/g, '');
                  if (!compact) {
                    onUpdateDraft((prev) => ({ ...prev, adjustment: 0 }));
                    return;
                  }
                  const parsed = parseAdjExpression(compact, adjPercentBase);
                  if (parsed !== null) {
                    onUpdateDraft((prev) => ({ ...prev, adjustment: parsed }));
                  }
                }}
                onBlur={() => {
                  const parsed = parseAdjExpression(adjText, adjPercentBase);
                  const finalVal = parsed !== null ? parsed : draft.adjustment;
                  onUpdateDraft((prev) => ({ ...prev, adjustment: finalVal }));
                  setAdjText(formatAdjDisplay(finalVal));
                  setAdjFocused(false);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.currentTarget.blur();
                  } else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
                    e.preventDefault();
                    const step = (e.shiftKey ? 10 : 1) * (e.key === 'ArrowUp' ? 1 : -1);
                    const next = Math.round((draft.adjustment + step) * 100) / 100;
                    onUpdateDraft((prev) => ({ ...prev, adjustment: next }));
                    setAdjText(formatAdjDisplay(next));
                  }
                }}
                className={`w-24 h-7 px-2.5 rounded-lg bg-white/[0.05] border border-white/[0.08] text-right font-mono tabular-nums text-[12px] focus:outline-none focus:border-white/30 transition-colors ${
                  draft.adjustment < 0
                    ? 'text-[#FF453A]'
                    : draft.adjustment > 0
                    ? 'text-[#30D158]'
                    : 'text-[#F5F5F7]'
                }`}
              />
              {settings.taxPct > 0 && (
                <button
                  type="button"
                  disabled={isViewOnlySaved}
                  onClick={() => onUpdateDraft((prev) => ({ ...prev, taxOverride: null }))}
                  title="Recalculate Tax"
                  className="p-1.5 rounded-lg hover:bg-white/[0.08] text-[#98989F] hover:text-[#F5F5F7] cursor-pointer transition-colors"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* FLOATING BOTTOM ACTION DOCK */}
      <div className="glass-dock lg:sticky lg:bottom-1 z-20 rounded-2xl px-3 sm:px-4 py-2.5 lg:py-2 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-2.5 shrink-0">
        {/* Left: Saved Receipt Browsing & Secondary Actions */}
        <div className="flex flex-wrap items-center gap-1 sm:gap-1.5">
          <div className="flex items-center gap-0.5 mr-1">
            <button
              type="button"
              disabled={todaySavedReceipts.length === 0}
              onClick={() => onBrowseSavedReceipt('first')}
              title="First saved receipt today"
              className="h-8 w-8 rounded-lg hover:bg-white/[0.08] flex items-center justify-center text-[#98989F] hover:text-[#F5F5F7] disabled:opacity-30 cursor-pointer transition-colors"
            >
              <ChevronsLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              disabled={todaySavedReceipts.length === 0}
              onClick={() => onBrowseSavedReceipt('prev')}
              title="Previous saved receipt"
              className="h-8 w-8 rounded-lg hover:bg-white/[0.08] flex items-center justify-center text-[#98989F] hover:text-[#F5F5F7] disabled:opacity-30 cursor-pointer transition-colors"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              disabled={todaySavedReceipts.length === 0}
              onClick={() => onBrowseSavedReceipt('next')}
              title="Next saved receipt"
              className="h-8 w-8 rounded-lg hover:bg-white/[0.08] flex items-center justify-center text-[#98989F] hover:text-[#F5F5F7] disabled:opacity-30 cursor-pointer transition-colors"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
            <button
              type="button"
              disabled={todaySavedReceipts.length === 0}
              onClick={() => onBrowseSavedReceipt('last')}
              title="Last saved receipt today"
              className="h-8 w-8 rounded-lg hover:bg-white/[0.08] flex items-center justify-center text-[#98989F] hover:text-[#F5F5F7] disabled:opacity-30 cursor-pointer transition-colors"
            >
              <ChevronsRight className="w-4 h-4" />
            </button>
          </div>

          <button
            type="button"
            onClick={onRefresh}
            title="Refresh (F5)"
            className="h-8 px-2.5 rounded-lg hover:bg-white/[0.08] text-[12px] text-[#D1D1D6] flex items-center gap-1.5 cursor-pointer transition-colors"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Refresh</span>
          </button>

          <button
            type="button"
            onClick={onNewReceipt}
            title="New Receipt (Ctrl+N)"
            className="h-8 px-2.5 rounded-lg hover:bg-white/[0.08] text-[12px] text-[#D1D1D6] flex items-center gap-1.5 cursor-pointer transition-colors"
          >
            <FilePlus className="w-3.5 h-3.5" />
            <span>New</span>
          </button>

          <button
            type="button"
            disabled={
              !isAdmin ||
              !isViewOnlySaved ||
              !loadedSavedReceipt ||
              loadedSavedReceipt.status === 'Voided'
            }
            onClick={onUnlockSavedForEdit}
            title={
              isAdmin
                ? 'Unlock saved receipt for editing'
                : 'Edit saved receipt (Administrator only)'
            }
            className="h-8 px-2.5 rounded-lg hover:bg-white/[0.08] text-[12px] text-[#D1D1D6] flex items-center gap-1.5 disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer transition-colors"
          >
            <Unlock className="w-3.5 h-3.5" />
            <span className="hidden md:inline">Edit</span>
          </button>

          <button
            type="button"
            disabled={
              !isAdmin ||
              !loadedSavedReceipt ||
              loadedSavedReceipt.status === 'Voided'
            }
            onClick={onVoidLoadedReceipt}
            title={
              isAdmin
                ? 'Void loaded saved receipt'
                : 'Delete / Void receipt (Administrator only)'
            }
            className="h-8 px-2.5 rounded-lg hover:bg-[#FF453A]/15 text-[12px] text-[#FF453A] flex items-center gap-1.5 disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer transition-colors"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span className="hidden md:inline">Void</span>
          </button>

          <button
            type="button"
            disabled={isViewOnlySaved || !selectedLineId}
            onClick={() => selectedLineId && removeLine(selectedLineId)}
            title="Remove selected grid line (Del)"
            className="h-8 px-2.5 rounded-lg hover:bg-white/[0.08] text-[12px] text-[#D1D1D6] flex items-center gap-1.5 disabled:opacity-30 cursor-pointer transition-colors"
          >
            <Minus className="w-3.5 h-3.5" />
            <span className="hidden md:inline">Remove</span>
          </button>

          <button
            type="button"
            disabled={isViewOnlySaved}
            onClick={onCancelCurrentReceipt}
            title="Discard current receipt"
            className="h-8 px-2.5 rounded-lg hover:bg-white/[0.08] text-[12px] text-[#98989F] hover:text-[#F5F5F7] flex items-center gap-1.5 disabled:opacity-30 cursor-pointer transition-colors"
          >
            <XCircle className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Discard</span>
          </button>
        </div>

        {/* Right: Receipt Format, Print Only, Save (F9), Save & Print */}
        <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2 w-full lg:w-auto">
          <select
            value={draft.receiptFormat}
            onChange={(e) =>
              onUpdateDraft((prev) => ({
                ...prev,
                receiptFormat: e.target.value as PrintReceiptFormat,
              }))
            }
            aria-label="Receipt Type"
            className="h-9 px-2.5 rounded-xl bg-white/[0.05] border border-white/[0.08] text-[12px] text-[#D1D1D6] focus:outline-none focus:border-white/30 w-full sm:w-auto"
          >
            <option value="Primary Receipt">Primary Receipt</option>
            <option value="Gift Receipt">Gift Receipt</option>
          </select>

          <button
            type="button"
            onClick={onPrintCurrentOrLast}
            title="Print Receipt Only (Ctrl+P)"
            className="pos-btn h-9 px-3 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] text-[12px] text-[#F5F5F7] cursor-pointer flex items-center justify-center"
          >
            Print Only
          </button>

          <button
            type="button"
            disabled={!hasBillLines}
            onClick={() => onSaveReceipt(false)}
            title={
              !hasBillLines
                ? 'Add at least one medicine first'
                : readyToSave
                ? 'Save Bill without Printing (F9)'
                : 'Click to validate & save bill (F9)'
            }
            className="pos-btn h-9 px-4 rounded-xl bg-[#30D158] hover:bg-[#28bd4e] text-[#08080A] text-[12.5px] font-semibold flex items-center gap-1.5 disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer"
          >
            <Save className="w-3.5 h-3.5" />
            <span>Save (F9)</span>
          </button>

          <button
            type="button"
            disabled={!hasBillLines}
            onClick={() => onSaveReceipt(true)}
            title={
              !hasBillLines
                ? 'Add at least one medicine first'
                : readyToSave
                ? 'Save Bill and Open Print Slip'
                : 'Click to validate, save & print bill'
            }
            className="pos-btn h-9 px-4 rounded-xl bg-[#F5F5F7] hover:bg-white text-[#08080A] text-[12.5px] font-semibold flex items-center gap-1.5 disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Save &amp; Print</span>
          </button>
        </div>
      </div>

      <OutsideMedicineDialog
        open={outsideModal.open}
        initialName={outsideModal.initialName}
        defaultQty={draft.qtyInput}
        isReturnMode={draft.returnMode}
        onAdd={addOutsideItemToGrid}
        onClose={() => {
          setOutsideModal({ open: false, initialName: '' });
          setTimeout(() => productSearchInputRef.current?.focus(), 20);
        }}
      />
    </div>
  );
}
