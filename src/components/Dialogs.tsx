import React, { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Check,
  Plus,
  RotateCcw,
  Search,
  UserPlus,
  X,
} from 'lucide-react';
import {
  Category,
  Customer,
  GridColumnConfig,
  Product,
  User,
} from '../types/pos';
import {
  DEFAULT_GRID_COLUMNS,
  PRODUCT_UNITS,
  RETURN_REASONS,
  formatMoney,
  hashPassword,
} from '../utils/format';

const MODAL_TRANSITION = { duration: 0.18, ease: [0.22, 1, 0.36, 1] as const };

/* 1. PRODUCT FINDER (F3) */
export function ProductFinderDialog({
  open,
  products,
  categories,
  onSelect,
  onClose,
}: {
  open: boolean;
  products: Product[];
  categories: Category[];
  onSelect: (product: Product) => void;
  onClose: () => void;
}) {
  const [query, setQuery] = useState('');
  const [selectedCatId, setSelectedCatId] = useState<string>('ALL');
  const [highlightIdx, setHighlightIdx] = useState(0);

  const activeCategories = useMemo(
    () => categories.filter((c) => c.isActive).sort((a, b) => a.displayOrder - b.displayOrder),
    [categories]
  );

  const catNameMap = useMemo(() => {
    const map = new Map<string, string>();
    categories.forEach((c) => map.set(c.id, c.name));
    return map;
  }, [categories]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return products.filter((p) => {
      if (!p.isActive) return false;
      if (selectedCatId !== 'ALL' && p.categoryId !== selectedCatId) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.code.toLowerCase().includes(q) ||
        p.barcode.toLowerCase().includes(q) ||
        p.genericName.toLowerCase().includes(q)
      );
    });
  }, [products, query, selectedCatId]);

  useEffect(() => {
    if (open) {
      setQuery('');
      setSelectedCatId('ALL');
      setHighlightIdx(0);
    }
  }, [open]);

  useEffect(() => {
    setHighlightIdx(0);
  }, [query, selectedCatId]);

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setHighlightIdx((i) => Math.min(filtered.length - 1, i + 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setHighlightIdx((i) => Math.max(0, i - 1));
    } else if (e.key === 'Enter' && filtered[highlightIdx]) {
      e.preventDefault();
      onSelect(filtered[highlightIdx]);
    } else if (e.key === 'Escape') {
      e.preventDefault();
      onClose();
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16 }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-md p-3 sm:p-4"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.97, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97, y: 6 }}
            transition={MODAL_TRANSITION}
            className="glass-modal rounded-2xl w-full max-w-[880px] h-[78vh] flex flex-col overflow-hidden"
            onKeyDown={handleKeyDown}
          >
            <div className="flex items-center justify-between px-5 sm:px-6 py-4 border-b border-white/[0.07]">
              <div>
                <h2 className="font-display text-[19px] font-semibold tracking-tight text-[#F5F5F7]">
                  Product Finder
                </h2>
                <p className="text-[12px] text-[#8E8E93]">
                  Search by name, code, barcode, or salt · Double-click or press Enter to add
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="p-2 rounded-xl text-[#8E8E93] hover:bg-white/[0.08] hover:text-[#F5F5F7] transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="px-5 sm:px-6 py-3.5 border-b border-white/[0.07] space-y-3">
              <div className="relative">
                <Search className="w-4 h-4 text-[#8E8E93] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  autoFocus
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Type medicine name, code (P-00001), barcode, or generic name..."
                  className="pos-input w-full pl-10 h-10"
                />
              </div>

              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
                <button
                  type="button"
                  onClick={() => setSelectedCatId('ALL')}
                  className={`px-3 py-1.5 rounded-xl text-[12px] font-medium whitespace-nowrap transition-colors cursor-pointer ${
                    selectedCatId === 'ALL'
                      ? 'bg-[#F5F5F7] text-[#0A0A0B]'
                      : 'text-[#8E8E93] hover:bg-white/[0.06] hover:text-[#F5F5F7]'
                  }`}
                >
                  All Categories
                </button>
                {activeCategories.map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setSelectedCatId(cat.id)}
                    className={`px-3 py-1.5 rounded-xl text-[12px] font-medium whitespace-nowrap transition-colors cursor-pointer ${
                      selectedCatId === cat.id
                        ? 'bg-[#F5F5F7] text-[#0A0A0B]'
                        : 'text-[#8E8E93] hover:bg-white/[0.06] hover:text-[#F5F5F7]'
                    }`}
                  >
                    {cat.name}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex-1 overflow-auto">
              <table className="w-full text-[13px] border-collapse min-w-[600px]">
                <thead className="sticky top-0 bg-[#141417]/95 backdrop-blur-md border-b border-white/[0.07] text-[#8E8E93] text-[11px] uppercase tracking-wider text-left">
                  <tr>
                    <th className="py-2.5 px-5 font-medium w-28">Code</th>
                    <th className="py-2.5 px-4 font-medium">Product Name</th>
                    <th className="py-2.5 px-4 font-medium">Category</th>
                    <th className="py-2.5 px-4 font-medium w-24">Unit</th>
                    <th className="py-2.5 px-4 font-medium text-right w-28">Rate (PKR)</th>
                    <th className="py-2.5 px-5 font-medium text-right w-24">Stock</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.05]">
                  {filtered.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-16 text-center text-[#8E8E93]">
                        No active products matched your search.
                      </td>
                    </tr>
                  ) : (
                    filtered.map((p, idx) => {
                      const isHighlighted = idx === highlightIdx;
                      return (
                        <tr
                          key={p.id}
                          onClick={() => setHighlightIdx(idx)}
                          onDoubleClick={() => onSelect(p)}
                          className={`h-11 cursor-pointer transition-colors ${
                            isHighlighted
                              ? 'bg-white/[0.09] text-[#F5F5F7]'
                              : 'hover:bg-white/[0.04]'
                          }`}
                        >
                          <td className="px-5 font-mono text-[12px] text-[#98989F]">{p.code}</td>
                          <td className="px-4 font-medium text-[#F5F5F7]">
                            <div>{p.name}</div>
                            {p.genericName && (
                              <div className="text-[11px] text-[#8E8E93]">{p.genericName}</div>
                            )}
                          </td>
                          <td className="px-4 text-[#98989F]">
                            {catNameMap.get(p.categoryId) || '—'}
                          </td>
                          <td className="px-4 text-[#98989F]">{p.unit}</td>
                          <td className="px-4 text-right font-mono tabular-nums text-[#F5F5F7]">
                            {formatMoney(p.saleRate)}
                          </td>
                          <td className="px-5 text-right font-mono tabular-nums">
                            {p.stockQty === null ? (
                              <span className="text-[#8E8E93]">—</span>
                            ) : p.stockQty <= 0 ? (
                              <span className="text-[#FF453A] font-semibold">{p.stockQty}</span>
                            ) : p.stockQty <= 10 ? (
                              <span className="text-[#FFD60A]">{p.stockQty}</span>
                            ) : (
                              <span className="text-[#30D158]">{p.stockQty}</span>
                            )}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            <div className="px-5 sm:px-6 py-3.5 border-t border-white/[0.07] flex flex-wrap items-center justify-between gap-2">
              <span className="text-[12px] text-[#8E8E93]">
                {filtered.length} product{filtered.length === 1 ? '' : 's'} shown
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="pos-btn px-4 bg-white/[0.06] text-[#F5F5F7] hover:bg-white/[0.11] cursor-pointer"
                >
                  Cancel (Esc)
                </button>
                <button
                  type="button"
                  disabled={!filtered[highlightIdx]}
                  onClick={() => filtered[highlightIdx] && onSelect(filtered[highlightIdx])}
                  className="pos-btn px-4 bg-[#F5F5F7] text-[#0A0A0B] hover:bg-white font-semibold disabled:opacity-35 cursor-pointer"
                >
                  Add Selected
                </button>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

/* 2. RETURN REASON DIALOG (F7) */
export function ReturnReasonDialog({
  open,
  initialReason,
  targetLineName,
  onSave,
  onClose,
}: {
  open: boolean;
  initialReason: string;
  targetLineName?: string;
  onSave: (reason: string) => void;
  onClose: () => void;
}) {
  const [selected, setSelected] = useState<string>('Wrong item');
  const [otherText, setOtherText] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (open) {
      setError('');
      if (initialReason && RETURN_REASONS.includes(initialReason) && initialReason !== 'Other') {
        setSelected(initialReason);
        setOtherText('');
      } else if (initialReason) {
        setSelected('Other');
        setOtherText(initialReason === 'Other' ? '' : initialReason);
      } else {
        setSelected('Wrong item');
        setOtherText('');
      }
    }
  }, [open, initialReason]);

  const handleConfirm = (e: React.FormEvent) => {
    e.preventDefault();
    const finalReason = selected === 'Other' ? otherText.trim() : selected;
    if (!finalReason) {
      setError('Please enter a reason for the return.');
      return;
    }
    onSave(finalReason);
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16 }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-md p-3 sm:p-4"
        >
          <motion.form
            initial={{ opacity: 0, scale: 0.97, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97, y: 6 }}
            transition={MODAL_TRANSITION}
            onSubmit={handleConfirm}
            className="glass-modal rounded-2xl w-full max-w-[420px] overflow-hidden"
          >
            <div className="flex items-center justify-between px-5 sm:px-6 py-4 border-b border-white/[0.07]">
              <div>
                <h3 className="font-display text-[18px] font-semibold tracking-tight text-[#F5F5F7]">
                  Return Reason
                </h3>
                {targetLineName && (
                  <p className="text-[12px] text-[#8E8E93] truncate max-w-[300px]">
                    Item: {targetLineName}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={onClose}
                className="p-2 rounded-xl text-[#8E8E93] hover:bg-white/[0.08] hover:text-[#F5F5F7] transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 sm:p-6 space-y-1.5">
              {RETURN_REASONS.map((reason) => (
                <label
                  key={reason}
                  className={`flex items-center gap-3 px-3.5 py-2.5 rounded-xl cursor-pointer transition-colors ${
                    selected === reason
                      ? 'bg-white/[0.11] text-[#F5F5F7]'
                      : 'text-[#98989F] hover:bg-white/[0.05] hover:text-[#F5F5F7]'
                  }`}
                >
                  <input
                    type="radio"
                    name="returnReason"
                    checked={selected === reason}
                    onChange={() => {
                      setSelected(reason);
                      setError('');
                    }}
                    className="accent-[#F5F5F7]"
                  />
                  <span className="text-[14px]">{reason}</span>
                </label>
              ))}

              {selected === 'Other' && (
                <div className="pt-2">
                  <input
                    type="text"
                    autoFocus
                    value={otherText}
                    onChange={(e) => {
                      setOtherText(e.target.value);
                      setError('');
                    }}
                    placeholder="Specify return reason..."
                    className="pos-input w-full"
                  />
                </div>
              )}

              {error && <p className="text-[12px] text-[#FF453A] pt-1">{error}</p>}
            </div>

            <div className="px-5 sm:px-6 py-3.5 border-t border-white/[0.07] flex justify-end gap-2">
              <button
                type="button"
                onClick={onClose}
                className="pos-btn px-4 bg-white/[0.06] text-[#F5F5F7] hover:bg-white/[0.11] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="pos-btn px-4 bg-[#F5F5F7] text-[#0A0A0B] hover:bg-white font-semibold cursor-pointer"
              >
                Apply Reason
              </button>
            </div>
          </motion.form>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

/* 3. ALT. INVOICE DIALOG (Alt+I) */
export function AltInvoiceDialog({
  open,
  altInvoiceNo,
  altInvoiceDate,
  onSave,
  onClose,
}: {
  open: boolean;
  altInvoiceNo: string;
  altInvoiceDate: string;
  onSave: (invoiceNo: string, invoiceDate: string) => void;
  onClose: () => void;
}) {
  const [invNo, setInvNo] = useState(altInvoiceNo);
  const [invDate, setInvDate] = useState(altInvoiceDate);

  useEffect(() => {
    if (open) {
      setInvNo(altInvoiceNo);
      setInvDate(altInvoiceDate || new Date().toISOString().slice(0, 10));
    }
  }, [open, altInvoiceNo, altInvoiceDate]);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16 }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-md p-3 sm:p-4"
        >
          <motion.form
            initial={{ opacity: 0, scale: 0.97, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97, y: 6 }}
            transition={MODAL_TRANSITION}
            onSubmit={(e) => {
              e.preventDefault();
              onSave(invNo.trim(), invDate);
            }}
            className="glass-modal rounded-2xl w-full max-w-[390px] overflow-hidden"
          >
            <div className="flex items-center justify-between px-5 sm:px-6 py-4 border-b border-white/[0.07]">
              <h3 className="font-display text-[18px] font-semibold tracking-tight text-[#F5F5F7]">
                Alternate / Manual Invoice
              </h3>
              <button
                type="button"
                onClick={onClose}
                className="p-2 rounded-xl text-[#8E8E93] hover:bg-white/[0.08] hover:text-[#F5F5F7] transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 sm:p-6 space-y-4">
              <div>
                <label className="block text-[12px] text-[#8E8E93] mb-1.5">
                  Alternate Invoice Number
                </label>
                <input
                  type="text"
                  autoFocus
                  value={invNo}
                  onChange={(e) => setInvNo(e.target.value)}
                  placeholder="e.g. MAN-2026-041"
                  className="pos-input w-full"
                />
              </div>
              <div>
                <label className="block text-[12px] text-[#8E8E93] mb-1.5">Invoice Date</label>
                <input
                  type="date"
                  value={invDate}
                  onChange={(e) => setInvDate(e.target.value)}
                  className="pos-input w-full"
                />
              </div>
            </div>

            <div className="px-5 sm:px-6 py-3.5 border-t border-white/[0.07] flex justify-end gap-2">
              <button
                type="button"
                onClick={onClose}
                className="pos-btn px-4 bg-white/[0.06] text-[#F5F5F7] hover:bg-white/[0.11] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="pos-btn px-4 bg-[#F5F5F7] text-[#0A0A0B] hover:bg-white font-semibold cursor-pointer"
              >
                Save
              </button>
            </div>
          </motion.form>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

/* 4. GRID SETTINGS DIALOG */
export function GridSettingsDialog({
  open,
  columns,
  onSave,
  onClose,
}: {
  open: boolean;
  columns: GridColumnConfig[];
  onSave: (cols: GridColumnConfig[]) => void;
  onClose: () => void;
}) {
  const [draftCols, setDraftCols] = useState<GridColumnConfig[]>(columns);

  useEffect(() => {
    if (open) setDraftCols(columns);
  }, [open, columns]);

  const move = (idx: number, dir: -1 | 1) => {
    const nextIdx = idx + dir;
    if (nextIdx < 0 || nextIdx >= draftCols.length) return;
    const copy = [...draftCols];
    const [item] = copy.splice(idx, 1);
    copy.splice(nextIdx, 0, item);
    setDraftCols(copy);
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16 }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-md p-3 sm:p-4"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.97, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97, y: 6 }}
            transition={MODAL_TRANSITION}
            className="glass-modal rounded-2xl w-full max-w-[440px] overflow-hidden"
          >
            <div className="flex items-center justify-between px-5 sm:px-6 py-4 border-b border-white/[0.07]">
              <h3 className="font-display text-[18px] font-semibold tracking-tight text-[#F5F5F7]">
                Grid Column Settings
              </h3>
              <button
                type="button"
                onClick={onClose}
                className="p-2 rounded-xl text-[#8E8E93] hover:bg-white/[0.08] hover:text-[#F5F5F7] transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 sm:p-5 max-h-[60vh] overflow-y-auto divide-y divide-white/[0.06]">
              {draftCols.map((col, idx) => (
                <div
                  key={col.key}
                  className="flex items-center justify-between px-2 py-2.5"
                >
                  <label className="flex items-center gap-3 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={col.visible}
                      disabled={col.locked}
                      onChange={() =>
                        setDraftCols((prev) =>
                          prev.map((c, i) => (i === idx ? { ...c, visible: !c.visible } : c))
                        )
                      }
                      className="accent-[#F5F5F7]"
                    />
                    <span className="text-[13px] text-[#F5F5F7]">{col.label}</span>
                    {col.locked && <span className="text-[11px] text-[#8E8E93]">(Required)</span>}
                  </label>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => move(idx, -1)}
                      className="p-1.5 rounded-lg hover:bg-white/[0.08] disabled:opacity-25 transition-colors cursor-pointer"
                    >
                      <ArrowUp className="w-3.5 h-3.5 text-[#D1D1D6]" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === draftCols.length - 1}
                      onClick={() => move(idx, 1)}
                      className="p-1.5 rounded-lg hover:bg-white/[0.08] disabled:opacity-25 transition-colors cursor-pointer"
                    >
                      <ArrowDown className="w-3.5 h-3.5 text-[#D1D1D6]" />
                    </button>
                  </div>
                </div>
              ))}
            </div>

            <div className="px-5 sm:px-6 py-3.5 border-t border-white/[0.07] flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => setDraftCols(DEFAULT_GRID_COLUMNS)}
                className="flex items-center gap-1.5 text-[12px] text-[#8E8E93] hover:text-[#F5F5F7] transition-colors cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset Default</span>
              </button>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="pos-btn px-4 bg-white/[0.06] text-[#F5F5F7] hover:bg-white/[0.11] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => onSave(draftCols)}
                  className="pos-btn px-4 bg-[#F5F5F7] text-[#0A0A0B] hover:bg-white font-semibold cursor-pointer"
                >
                  Apply
                </button>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

/* 5. CUSTOMER LOOKUP & QUICK-ADD */
export function CustomerLookupDialog({
  open,
  customers,
  onSelect,
  onOpenQuickAdd,
  onClose,
}: {
  open: boolean;
  customers: Customer[];
  onSelect: (c: Customer) => void;
  onOpenQuickAdd: () => void;
  onClose: () => void;
}) {
  const [query, setQuery] = useState('');

  useEffect(() => {
    if (open) setQuery('');
  }, [open]);

  const q = query.trim().toLowerCase();
  const filtered = customers.filter(
    (c) =>
      !q ||
      c.name.toLowerCase().includes(q) ||
      c.code.toLowerCase().includes(q) ||
      c.phone.toLowerCase().includes(q)
  );

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16 }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-md p-3 sm:p-4"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.97, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97, y: 6 }}
            transition={MODAL_TRANSITION}
            className="glass-modal rounded-2xl w-full max-w-[680px] max-h-[78vh] flex flex-col overflow-hidden"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 px-5 sm:px-6 py-4 border-b border-white/[0.07]">
              <h3 className="font-display text-[18px] font-semibold tracking-tight text-[#F5F5F7]">
                Select Customer / Member
              </h3>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={onOpenQuickAdd}
                  className="flex items-center gap-1.5 px-3 h-8 rounded-xl bg-white/[0.07] hover:bg-white/[0.12] text-[12px] font-medium text-[#F5F5F7] transition-colors cursor-pointer"
                >
                  <UserPlus className="w-3.5 h-3.5" />
                  <span>Quick Add</span>
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className="p-2 rounded-xl text-[#8E8E93] hover:bg-white/[0.08] hover:text-[#F5F5F7] transition-colors cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="px-5 sm:px-6 py-3.5 border-b border-white/[0.07]">
              <div className="relative">
                <Search className="w-4 h-4 text-[#8E8E93] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  autoFocus
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search by customer name, code, or phone..."
                  className="pos-input w-full pl-10 h-10"
                />
              </div>
            </div>

            <div className="flex-1 overflow-auto">
              <table className="w-full text-[13px] border-collapse min-w-[540px]">
                <thead className="sticky top-0 bg-[#141417]/95 backdrop-blur-md border-b border-white/[0.07] text-[#8E8E93] text-[11px] uppercase tracking-wider text-left">
                  <tr>
                    <th className="py-2.5 px-5 font-medium">Code</th>
                    <th className="py-2.5 px-4 font-medium">Name</th>
                    <th className="py-2.5 px-4 font-medium">Phone</th>
                    <th className="py-2.5 px-4 font-medium text-right">Disc %</th>
                    <th className="py-2.5 px-4 font-medium text-right">Credit Limit</th>
                    <th className="py-2.5 px-5 font-medium text-right">Receivable</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.05]">
                  {filtered.map((c) => (
                    <tr
                      key={c.id}
                      onClick={() => onSelect(c)}
                      className="h-11 cursor-pointer hover:bg-white/[0.05] transition-colors"
                    >
                      <td className="px-5 font-mono text-[12px] text-[#98989F]">{c.code}</td>
                      <td className="px-4 font-medium text-[#F5F5F7]">{c.name}</td>
                      <td className="px-4 text-[#98989F]">{c.phone || '—'}</td>
                      <td className="px-4 text-right font-mono tabular-nums text-[#D1D1D6]">
                        {c.defaultDiscountPct}%
                      </td>
                      <td className="px-4 text-right font-mono tabular-nums text-[#98989F]">
                        {formatMoney(c.creditLimit)}
                      </td>
                      <td className="px-5 text-right font-mono tabular-nums text-[#FFD60A]">
                        {formatMoney(c.receivable)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export function QuickAddCustomerDialog({
  open,
  existingCustomers,
  onCreate,
  onClose,
}: {
  open: boolean;
  existingCustomers: Customer[];
  onCreate: (customer: Customer) => void;
  onClose: () => void;
}) {
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [creditLimit, setCreditLimit] = useState('0');
  const [discountPct, setDiscountPct] = useState('0');
  const [error, setError] = useState('');

  useEffect(() => {
    if (open) {
      setName('');
      setPhone('');
      setCreditLimit('0');
      setDiscountPct('0');
      setError('');
    }
  }, [open]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) {
      setError('Customer name is required.');
      return;
    }
    const nextIdx = existingCustomers.length + 1;
    const customer: Customer = {
      id: `cust-${Date.now()}`,
      code: `C-${String(nextIdx).padStart(3, '0')}`,
      name: trimmed,
      phone: phone.trim(),
      creditLimit: Math.max(0, Number(creditLimit) || 0),
      defaultDiscountPct: Math.min(100, Math.max(0, Number(discountPct) || 0)),
      receivable: 0,
    };
    onCreate(customer);
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16 }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-md p-3 sm:p-4"
        >
          <motion.form
            initial={{ opacity: 0, scale: 0.97, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97, y: 6 }}
            transition={MODAL_TRANSITION}
            onSubmit={handleSubmit}
            className="glass-modal rounded-2xl w-full max-w-[400px] overflow-hidden"
          >
            <div className="flex items-center justify-between px-5 sm:px-6 py-4 border-b border-white/[0.07]">
              <h3 className="font-display text-[18px] font-semibold tracking-tight text-[#F5F5F7]">
                Quick-Add Customer
              </h3>
              <button
                type="button"
                onClick={onClose}
                className="p-2 rounded-xl text-[#8E8E93] hover:bg-white/[0.08] hover:text-[#F5F5F7] transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 sm:p-6 space-y-3.5">
              <div>
                <label className="block text-[12px] text-[#8E8E93] mb-1">Name *</label>
                <input
                  type="text"
                  autoFocus
                  value={name}
                  onChange={(e) => {
                    setName(e.target.value);
                    setError('');
                  }}
                  placeholder="e.g. Muhammad Usman"
                  className="pos-input w-full"
                />
              </div>
              <div>
                <label className="block text-[12px] text-[#8E8E93] mb-1">Phone</label>
                <input
                  type="text"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="e.g. 0300-1234567"
                  className="pos-input w-full"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[12px] text-[#8E8E93] mb-1">Credit Limit (PKR)</label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={creditLimit}
                    onChange={(e) => setCreditLimit(e.target.value)}
                    className="pos-input w-full text-right font-mono tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-[12px] text-[#8E8E93] mb-1">
                    Default Discount %
                  </label>
                  <input
                    type="number"
                    min="0"
                    max="100"
                    step="0.1"
                    value={discountPct}
                    onChange={(e) => setDiscountPct(e.target.value)}
                    className="pos-input w-full text-right font-mono tabular-nums"
                  />
                </div>
              </div>
              {error && <p className="text-[12px] text-[#FF453A]">{error}</p>}
            </div>

            <div className="px-5 sm:px-6 py-3.5 border-t border-white/[0.07] flex justify-end gap-2">
              <button
                type="button"
                onClick={onClose}
                className="pos-btn px-4 bg-white/[0.06] text-[#F5F5F7] hover:bg-white/[0.11] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="pos-btn px-4 bg-[#F5F5F7] text-[#0A0A0B] hover:bg-white font-semibold cursor-pointer"
              >
                Add & Select
              </button>
            </div>
          </motion.form>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

/* 6. SALESPERSON LOOKUP & QUICK-ADD */
export function SalespersonLookupDialog({
  open,
  users,
  isAdmin = false,
  onSelect,
  onQuickAddStaff,
  onClose,
}: {
  open: boolean;
  users: User[];
  isAdmin?: boolean;
  onSelect: (user: User) => void;
  onQuickAddStaff: (user: User) => void;
  onClose: () => void;
}) {
  const [newName, setNewName] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (open) {
      setNewName('');
      setError('');
    }
  }, [open]);

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newName.trim();
    if (!trimmed) {
      setError('Enter salesperson name.');
      return;
    }
    const nextCode = `SP-${String(users.length + 1).padStart(2, '0')}`;
    const staff: User = {
      id: `user-${Date.now()}`,
      code: nextCode,
      name: trimmed,
      username: trimmed.toLowerCase().replace(/\s+/g, '') + users.length,
      role: 'Cashier',
      passwordHash: hashPassword('1234'),
      isActive: true,
    };
    onQuickAddStaff(staff);
    setNewName('');
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16 }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-md p-3 sm:p-4"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.97, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97, y: 6 }}
            transition={MODAL_TRANSITION}
            className="glass-modal rounded-2xl w-full max-w-[460px] overflow-hidden"
          >
            <div className="flex items-center justify-between px-5 sm:px-6 py-4 border-b border-white/[0.07]">
              <h3 className="font-display text-[18px] font-semibold tracking-tight text-[#F5F5F7]">
                Select Salesperson
              </h3>
              <button
                type="button"
                onClick={onClose}
                className="p-2 rounded-xl text-[#8E8E93] hover:bg-white/[0.08] hover:text-[#F5F5F7] transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="px-4 py-2 max-h-[300px] overflow-y-auto divide-y divide-white/[0.06]">
              {users
                .filter((u) => u.isActive)
                .map((u) => (
                  <button
                    key={u.id}
                    type="button"
                    onClick={() => onSelect(u)}
                    className="w-full flex items-center justify-between px-3 py-3 rounded-xl hover:bg-white/[0.06] text-left transition-colors cursor-pointer"
                  >
                    <div>
                      <div className="text-[14px] font-medium text-[#F5F5F7]">{u.name}</div>
                      <div className="text-[12px] text-[#8E8E93]">
                        {u.code} · {u.role}
                      </div>
                    </div>
                    <Check className="w-4 h-4 text-[#8E8E93]" />
                  </button>
                ))}
            </div>

            {isAdmin && (
              <form
                onSubmit={handleAdd}
                className="px-5 sm:px-6 py-4 border-t border-white/[0.07] space-y-2"
              >
                <label className="block text-[12px] text-[#8E8E93]">
                  Quick-add new salesperson
                </label>
                <div className="flex flex-wrap gap-2">
                  <input
                    type="text"
                    value={newName}
                    onChange={(e) => {
                      setNewName(e.target.value);
                      setError('');
                    }}
                    placeholder="Staff full name"
                    className="pos-input flex-1 min-w-[160px]"
                  />
                  <button
                    type="submit"
                    className="pos-btn px-4 bg-[#F5F5F7] text-[#0A0A0B] hover:bg-white flex items-center gap-1.5 font-semibold cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Add</span>
                  </button>
                </div>
                {error && <p className="text-[12px] text-[#FF453A]">{error}</p>}
              </form>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

/* 7. CONFIRM DIALOG */
export function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel = 'Confirm',
  danger = false,
  onConfirm,
  onCancel,
}: {
  open: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  danger?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16 }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-md p-3 sm:p-4"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.97, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97, y: 6 }}
            transition={MODAL_TRANSITION}
            className="glass-modal rounded-2xl w-full max-w-[390px] overflow-hidden"
          >
            <div className="p-6 flex gap-3.5">
              <AlertTriangle
                className={`w-5 h-5 shrink-0 mt-0.5 ${
                  danger ? 'text-[#FF453A]' : 'text-[#FFD60A]'
                }`}
              />
              <div>
                <h3 className="font-display text-[17px] font-semibold tracking-tight text-[#F5F5F7]">
                  {title}
                </h3>
                <p className="text-[13px] text-[#98989F] mt-1.5 leading-relaxed">{message}</p>
              </div>
            </div>
            <div className="px-6 py-3.5 border-t border-white/[0.07] flex justify-end gap-2">
              <button
                type="button"
                onClick={onCancel}
                className="pos-btn px-4 bg-white/[0.06] text-[#F5F5F7] hover:bg-white/[0.11] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={onConfirm}
                className={`pos-btn px-4 font-semibold cursor-pointer ${
                  danger
                    ? 'bg-[#FF453A] text-white hover:bg-[#FF453A]/90'
                    : 'bg-[#F5F5F7] text-[#0A0A0B] hover:bg-white'
                }`}
              >
                {confirmLabel}
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

/* 8. VOID RECEIPT REASON DIALOG */
export function VoidReceiptDialog({
  open,
  receiptNo,
  onConfirm,
  onCancel,
}: {
  open: boolean;
  receiptNo: string;
  onConfirm: (reason: string) => void;
  onCancel: () => void;
}) {
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (open) {
      setReason('');
      setError('');
    }
  }, [open]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!reason.trim()) {
      setError('A void reason is required.');
      return;
    }
    onConfirm(reason.trim());
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16 }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-md p-3 sm:p-4"
        >
          <motion.form
            initial={{ opacity: 0, scale: 0.97, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97, y: 6 }}
            transition={MODAL_TRANSITION}
            onSubmit={handleSubmit}
            className="glass-modal rounded-2xl w-full max-w-[400px] overflow-hidden"
          >
            <div className="px-6 py-4 border-b border-white/[0.07]">
              <h3 className="font-display text-[18px] font-semibold tracking-tight text-[#F5F5F7]">
                Void Receipt {receiptNo}
              </h3>
              <p className="text-[12px] text-[#8E8E93] mt-1">
                Voided receipts stay numbered in history and are excluded from daily totals.
              </p>
            </div>
            <div className="p-6 space-y-2">
              <label className="block text-[12px] text-[#8E8E93]">Reason for Void *</label>
              <input
                type="text"
                autoFocus
                value={reason}
                onChange={(e) => {
                  setReason(e.target.value);
                  setError('');
                }}
                placeholder="e.g. Duplicate entry or wrong payment mode"
                className="pos-input w-full"
              />
              {error && <p className="text-[12px] text-[#FF453A]">{error}</p>}
            </div>
            <div className="px-6 py-3.5 border-t border-white/[0.07] flex justify-end gap-2">
              <button
                type="button"
                onClick={onCancel}
                className="pos-btn px-4 bg-white/[0.06] text-[#F5F5F7] hover:bg-white/[0.11] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="pos-btn px-4 bg-[#FF453A] text-white hover:bg-[#FF453A]/90 font-semibold cursor-pointer"
              >
                Void Receipt
              </button>
            </div>
          </motion.form>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

/* 9. OUTSIDE / ZERO-STOCK MEDICINE DIALOG (Bill without adding to inventory) */
function inferOutsideUnit(name: string): string {
  const lower = name.toLowerCase();
  if (/syrup|susp|drops|liquid|tonic|solution|elixir/.test(lower)) return 'Bottle';
  if (/cream|gel|oint|ointment|paste|lotion/.test(lower)) return 'Tube';
  if (/inj|injection|vial|amp|ampoule/.test(lower)) return 'Vial';
  if (/sachet|powder|ors/.test(lower)) return 'Sachet';
  if (/tab|tablet|cap|capsule|strip/.test(lower)) return 'Strip';
  if (/box/.test(lower)) return 'Box';
  if (/pack/.test(lower)) return 'Pack';
  return 'Piece';
}

export function OutsideMedicineDialog({
  open,
  initialName,
  defaultQty,
  isReturnMode,
  onAdd,
  onClose,
}: {
  open: boolean;
  initialName: string;
  defaultQty: number;
  isReturnMode: boolean;
  onAdd: (item: { name: string; rate: number; qty: number; unit: string }) => void;
  onClose: () => void;
}) {
  const [name, setName] = useState('');
  const [rate, setRate] = useState('');
  const [qty, setQty] = useState('1');
  const [unit, setUnit] = useState('Piece');
  const [error, setError] = useState('');

  const hasInitialName = initialName.trim().length > 0;

  useEffect(() => {
    if (open) {
      const trimmed = initialName.trim();
      setName(trimmed);
      setRate('');
      setQty(String(Math.max(1, defaultQty || 1)));
      setUnit(trimmed ? inferOutsideUnit(trimmed) : 'Piece');
      setError('');
    }
  }, [open, initialName, defaultQty]);

  const parsedRate = Number(rate);
  const parsedQty = Number(qty);
  const previewTotal =
    Number.isFinite(parsedRate) &&
    parsedRate > 0 &&
    Number.isFinite(parsedQty) &&
    parsedQty > 0
      ? Math.round(parsedRate * parsedQty * 100) / 100
      : 0;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = name.trim();
    if (!cleanName) {
      setError('Enter the medicine or item name.');
      return;
    }
    if (!Number.isFinite(parsedRate) || parsedRate <= 0) {
      setError('Enter a valid price greater than 0.');
      return;
    }
    if (!Number.isFinite(parsedQty) || parsedQty <= 0) {
      setError('Quantity must be at least 1.');
      return;
    }
    onAdd({
      name: cleanName,
      rate: Math.round(parsedRate * 100) / 100,
      qty: Math.round(parsedQty * 100) / 100,
      unit,
    });
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16 }}
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              e.stopPropagation();
              onClose();
            }
          }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-md p-3 sm:p-4"
        >
          <motion.form
            initial={{ opacity: 0, scale: 0.97, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97, y: 6 }}
            transition={MODAL_TRANSITION}
            onSubmit={handleSubmit}
            className="glass-modal rounded-2xl w-full max-w-[430px] overflow-hidden"
          >
            <div className="flex items-center justify-between gap-2 px-5 sm:px-6 py-4 border-b border-white/[0.07]">
              <div>
                <h3 className="font-display text-[18px] font-semibold tracking-tight text-[#F5F5F7]">
                  Bill Outside Medicine
                </h3>
                <p className="text-[12px] text-[#FFD60A] mt-0.5">
                  Bills with price only · Not added to stock or catalog
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="p-2 rounded-xl text-[#8E8E93] hover:bg-white/[0.08] hover:text-[#F5F5F7] transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 sm:p-6 space-y-4">
              <div>
                <label className="block text-[12px] text-[#8E8E93] mb-1.5">
                  Medicine / Item Name *
                </label>
                <input
                  type="text"
                  autoFocus={!hasInitialName}
                  value={name}
                  onChange={(e) => {
                    setName(e.target.value);
                    setError('');
                  }}
                  placeholder="e.g. Panadol Syrup"
                  className="pos-input w-full"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-1">
                  <label className="block text-[12px] text-[#8E8E93] mb-1.5">Qty *</label>
                  <input
                    type="number"
                    min="1"
                    step="any"
                    value={qty}
                    onChange={(e) => {
                      setQty(e.target.value);
                      setError('');
                    }}
                    className="pos-input w-full text-right font-mono tabular-nums"
                  />
                </div>

                <div className="sm:col-span-1">
                  <label className="block text-[12px] text-[#8E8E93] mb-1.5">Unit</label>
                  <select
                    value={unit}
                    onChange={(e) => setUnit(e.target.value)}
                    className="pos-input w-full"
                  >
                    {PRODUCT_UNITS.map((u) => (
                      <option key={u} value={u}>
                        {u}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="sm:col-span-1">
                  <label className="block text-[12px] text-[#8E8E93] mb-1.5">Price (PKR) *</label>
                  <input
                    type="number"
                    autoFocus={hasInitialName}
                    min="0.01"
                    step="0.01"
                    value={rate}
                    onChange={(e) => {
                      setRate(e.target.value);
                      setError('');
                    }}
                    placeholder="0.00"
                    className="pos-input w-full text-right font-mono tabular-nums font-semibold"
                  />
                </div>
              </div>

              <div className="flex items-center justify-between text-[12.5px] rounded-xl bg-white/[0.04] px-3.5 py-2.5">
                <span className="text-[#98989F]">
                  {isReturnMode ? 'Refund Line Total' : 'Bill Line Total'}
                </span>
                <span className="font-mono tabular-nums font-semibold text-[#F5F5F7]">
                  PKR {formatMoney(isReturnMode ? -previewTotal : previewTotal)}
                </span>
              </div>

              <p className="text-[11.5px] text-[#8E8E93] leading-relaxed">
                Store stock remains untouched (0 stays 0, never goes negative) and no product is
                added to Categories until you explicitly add stock.
              </p>

              {error && <p className="text-[12px] text-[#FF453A]">{error}</p>}
            </div>

            <div className="px-5 sm:px-6 py-3.5 border-t border-white/[0.07] flex flex-wrap justify-end gap-2">
              <button
                type="button"
                onClick={onClose}
                className="pos-btn px-4 bg-white/[0.06] text-[#F5F5F7] hover:bg-white/[0.11] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="pos-btn px-4 bg-[#F5F5F7] text-[#0A0A0B] hover:bg-white font-semibold cursor-pointer"
              >
                Add to Bill
              </button>
            </div>
          </motion.form>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
