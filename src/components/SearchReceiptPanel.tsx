import React, { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Ban, Edit3, Eye, Printer, RotateCcw, X } from 'lucide-react';
import { Customer, PaymentMode, Receipt, ReceiptType, User } from '../types/pos';
import { formatClock12, formatInputDate, formatMoney } from '../utils/format';

interface SearchReceiptPanelProps {
  open: boolean;
  receipts: Receipt[];
  customers: Customer[];
  currentUser: User;
  returnPickMode?: boolean;
  onOpenReceipt: (receipt: Receipt) => void;
  onEditReceipt: (receipt: Receipt) => void;
  onReprintReceipt: (receipt: Receipt) => void;
  onVoidReceipt: (receipt: Receipt) => void;
  onUseAsOriginalReceipt: (receipt: Receipt) => void;
  onLoadOriginalToReturn?: (receipt: Receipt) => void;
  onClose: () => void;
}

export function SearchReceiptPanel({
  open,
  receipts,
  customers,
  currentUser,
  returnPickMode = false,
  onOpenReceipt,
  onEditReceipt,
  onReprintReceipt,
  onVoidReceipt,
  onUseAsOriginalReceipt,
  onLoadOriginalToReturn,
  onClose,
}: SearchReceiptPanelProps) {
  const [dateFilter, setDateFilter] = useState(() => formatInputDate(new Date()));
  const [receiptNoFilter, setReceiptNoFilter] = useState('');
  const [customerFilter, setCustomerFilter] = useState('ALL');
  const [typeFilter, setTypeFilter] = useState<'ALL' | ReceiptType>('ALL');
  const [paymentFilter, setPaymentFilter] = useState<'ALL' | PaymentMode>('ALL');

  const isAdmin = currentUser.role === 'Administrator';

  useEffect(() => {
    if (open) {
      setDateFilter(returnPickMode ? '' : formatInputDate(new Date()));
    }
  }, [open, returnPickMode]);

  const savedReceipts = useMemo(() => {
    return receipts
      .filter((r) => r.status !== 'Held')
      .filter((r) => {
        if (dateFilter && formatInputDate(r.dateTime) !== dateFilter) return false;
        const q = receiptNoFilter.trim().toLowerCase();
        if (
          q &&
          !r.receiptNo.toLowerCase().includes(q) &&
          !r.altInvoiceNo.toLowerCase().includes(q) &&
          !r.customerName.toLowerCase().includes(q)
        ) {
          return false;
        }
        if (customerFilter !== 'ALL' && r.customerId !== customerFilter) return false;
        if (typeFilter !== 'ALL' && r.type !== typeFilter) return false;
        if (paymentFilter !== 'ALL' && r.paymentMode !== paymentFilter) return false;
        return true;
      })
      .sort((a, b) => new Date(b.dateTime).getTime() - new Date(a.dateTime).getTime());
  }, [receipts, dateFilter, receiptNoFilter, customerFilter, typeFilter, paymentFilter]);

  const dailyTotals = useMemo(() => {
    const forDate = receipts.filter(
      (r) => r.status === 'Saved' && (!dateFilter || formatInputDate(r.dateTime) === dateFilter)
    );

    let totalSales = 0;
    let totalReturns = 0;
    let cashTotal = 0;
    let creditTotal = 0;
    let cardTotal = 0;

    for (const r of forDate) {
      for (const line of r.lines) {
        if (line.lineTotal >= 0) totalSales += line.lineTotal;
        else totalReturns += Math.abs(line.lineTotal);
      }

      if (r.paymentMode === 'Cash') {
        cashTotal += r.netTotal;
      } else if (r.paymentMode === 'Credit') {
        creditTotal += r.netTotal;
      } else if (r.paymentMode === 'Credit Card') {
        cardTotal += r.netTotal;
      } else if (r.paymentMode === 'Cash/Credit Card') {
        cashTotal += r.cashReceived;
        cardTotal += r.cardAmount;
      }
    }

    const netSales = forDate.reduce((sum, r) => sum + r.netTotal, 0);

    return {
      totalSales: Math.round(totalSales * 100) / 100,
      totalReturns: Math.round(totalReturns * 100) / 100,
      netSales: Math.round(netSales * 100) / 100,
      count: forDate.length,
      cashTotal: Math.round(cashTotal * 100) / 100,
      creditTotal: Math.round(creditTotal * 100) / 100,
      cardTotal: Math.round(cardTotal * 100) / 100,
    };
  }, [receipts, dateFilter]);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16 }}
          className="fixed inset-0 z-50 flex justify-end bg-black/70 backdrop-blur-sm p-0 sm:p-4"
        >
          <motion.div
            initial={{ opacity: 0, x: 28 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: 28 }}
            transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
            className="w-full max-w-[1120px] h-full glass-modal rounded-none sm:rounded-2xl flex flex-col overflow-hidden"
          >
            {/* Header */}
            <div className="flex items-center justify-between gap-3 px-4 sm:px-6 py-3.5 sm:py-4 border-b border-white/[0.07]">
              <div>
                <h2 className="font-display text-[19px] font-semibold text-[#F5F5F7]">
                  Saved Receipts &amp; Daily Totals
                </h2>
                <p className="text-[12px] text-[#98989F]">
                  {returnPickMode
                    ? 'Select an existing receipt to link as Original Receipt #'
                    : 'Inspect saved transactions, reprint 80mm slips, or review counter totals'}
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="p-2 rounded-xl text-[#98989F] hover:bg-white/[0.08] hover:text-[#F5F5F7] cursor-pointer transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Unboxed Filters */}
            <div className="px-4 sm:px-6 py-3.5 sm:py-4 border-b border-white/[0.07] grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-5 gap-3">
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-[11px] text-[#98989F]">Date</label>
                  <button
                    type="button"
                    onClick={() =>
                      setDateFilter((prev) => (prev ? '' : formatInputDate(new Date())))
                    }
                    className="text-[10.5px] text-[#D1D1D6] hover:text-white underline-offset-2 hover:underline cursor-pointer transition-colors"
                  >
                    {dateFilter ? 'All Dates' : 'Today'}
                  </button>
                </div>
                <input
                  type="date"
                  value={dateFilter}
                  onChange={(e) => setDateFilter(e.target.value)}
                  className="pos-input w-full"
                />
              </div>

              <div>
                <label className="block text-[11px] text-[#98989F] mb-1">Receipt # / Name</label>
                <input
                  type="text"
                  autoFocus
                  value={receiptNoFilter}
                  onChange={(e) => setReceiptNoFilter(e.target.value)}
                  placeholder="FP-..., Alt #, or Customer"
                  className="pos-input w-full font-mono"
                />
              </div>

              <div>
                <label className="block text-[11px] text-[#98989F] mb-1">Customer</label>
                <select
                  value={customerFilter}
                  onChange={(e) => setCustomerFilter(e.target.value)}
                  className="pos-input w-full"
                >
                  <option value="ALL">All Customers</option>
                  {customers.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] text-[#98989F] mb-1">Type</label>
                <select
                  value={typeFilter}
                  onChange={(e) => setTypeFilter(e.target.value as 'ALL' | ReceiptType)}
                  className="pos-input w-full"
                >
                  <option value="ALL">All Types</option>
                  <option value="Sale">Sale</option>
                  <option value="Return">Return</option>
                  <option value="Mixed">Mixed</option>
                </select>
              </div>

              <div>
                <label className="block text-[11px] text-[#98989F] mb-1">Payment Mode</label>
                <select
                  value={paymentFilter}
                  onChange={(e) => setPaymentFilter(e.target.value as 'ALL' | PaymentMode)}
                  className="pos-input w-full"
                >
                  <option value="ALL">All Modes</option>
                  <option value="Cash">Cash</option>
                  <option value="Credit">Credit</option>
                  <option value="Cash/Credit Card">Cash/Credit Card</option>
                  <option value="Credit Card">Credit Card</option>
                </select>
              </div>
            </div>

            {/* Results Table */}
            <div className="flex-1 overflow-auto">
              <table className="w-full text-[13px] border-collapse min-w-[780px]">
                <thead className="sticky top-0 bg-[#141417]/95 backdrop-blur-md border-b border-white/[0.07] text-[#98989F] text-left">
                  <tr>
                    <th className="py-2.5 px-5 font-medium text-[11.5px]">Receipt #</th>
                    <th className="py-2.5 px-3 font-medium text-[11.5px]">Time</th>
                    <th className="py-2.5 px-3 font-medium text-[11.5px]">Customer</th>
                    <th className="py-2.5 px-3 font-medium text-[11.5px]">Type</th>
                    <th className="py-2.5 px-3 font-medium text-right text-[11.5px]">Items</th>
                    <th className="py-2.5 px-3 font-medium text-right text-[11.5px]">Net Total (PKR)</th>
                    <th className="py-2.5 px-3 font-medium text-[11.5px]">Payment</th>
                    <th className="py-2.5 px-3 font-medium text-[11.5px]">Salesperson</th>
                    <th className="py-2.5 px-5 font-medium text-right text-[11.5px]">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.045]">
                  {savedReceipts.length === 0 ? (
                    <tr>
                      <td colSpan={9} className="py-16 text-center text-[#98989F]">
                        No receipts found for the selected filters.
                      </td>
                    </tr>
                  ) : (
                    savedReceipts.map((r) => {
                      const isVoid = r.status === 'Voided';
                      const rowStrike = isVoid ? 'line-through text-[#5E5E64]' : '';
                      return (
                        <tr
                          key={r.id}
                          className="min-h-11 hover:bg-white/[0.04] transition-colors duration-100"
                        >
                          <td className={`px-5 py-2 font-mono text-[12px] whitespace-nowrap ${rowStrike || 'text-[#F5F5F7]'}`}>
                            <div>{r.receiptNo}</div>
                            {isVoid && (
                              <div className="no-underline text-[10px] text-[#FF453A]">
                                VOIDED{r.voidReason ? `: ${r.voidReason}` : ''}
                              </div>
                            )}
                          </td>
                          <td className={`px-3 font-mono text-[12px] tabular-nums ${rowStrike}`}>
                            {formatClock12(r.dateTime)}
                          </td>
                          <td className={`px-3 ${rowStrike}`}>{r.customerName}</td>
                          <td className={`px-3 ${rowStrike}`}>
                            <span
                              className={
                                isVoid
                                  ? 'text-[#5E5E64]'
                                  : r.type === 'Return'
                                  ? 'text-[#FF453A]'
                                  : r.type === 'Mixed'
                                  ? 'text-[#FFD60A]'
                                  : 'text-[#30D158]'
                              }
                            >
                              {r.type}
                            </span>
                          </td>
                          <td className={`px-3 text-right font-mono tabular-nums ${rowStrike}`}>
                            {r.lines.length}
                          </td>
                          <td
                            className={`px-3 text-right font-mono tabular-nums font-medium ${
                              rowStrike || (r.netTotal < 0 ? 'text-[#FF453A]' : 'text-[#F5F5F7]')
                            }`}
                          >
                            {formatMoney(r.netTotal)}
                          </td>
                          <td className={`px-3 ${rowStrike}`}>{r.paymentMode}</td>
                          <td className={`px-3 text-[#98989F] ${rowStrike}`}>{r.salespersonName}</td>
                          <td className="px-5 py-2 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => onOpenReceipt(r)}
                                title="Open in View Mode"
                                className="p-1.5 rounded-lg bg-white/[0.05] hover:bg-white/[0.12] text-[#D1D1D6] cursor-pointer transition-colors"
                              >
                                <Eye className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => onReprintReceipt(r)}
                                title="Reprint Receipt"
                                className="p-1.5 rounded-lg bg-white/[0.05] hover:bg-white/[0.12] text-[#D1D1D6] cursor-pointer transition-colors"
                              >
                                <Printer className="w-3.5 h-3.5" />
                              </button>
                              {!isVoid && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => onUseAsOriginalReceipt(r)}
                                    title="Link as Original Receipt # (for Returns)"
                                    className="px-2 py-1 rounded-lg bg-white/[0.05] hover:bg-white/[0.12] text-[11px] text-[#D1D1D6] flex items-center gap-1 cursor-pointer transition-colors whitespace-nowrap"
                                  >
                                    <RotateCcw className="w-3 h-3" />
                                    <span>Use Orig</span>
                                  </button>
                                  {onLoadOriginalToReturn &&
                                    r.lines.some((l) => !l.isReturn && l.qty > 0) && (
                                      <button
                                        type="button"
                                        onClick={() => onLoadOriginalToReturn(r)}
                                        title="Add items from this receipt to Return"
                                        className="px-2 py-1 rounded-lg bg-[#FF453A]/15 hover:bg-[#FF453A]/25 text-[11px] text-[#FF453A] font-medium cursor-pointer transition-colors whitespace-nowrap"
                                      >
                                        + Return
                                      </button>
                                    )}
                                </>
                              )}
                              {isAdmin && !isVoid && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => onEditReceipt(r)}
                                    title="Edit Receipt (Admin)"
                                    className="p-1.5 rounded-lg bg-white/[0.05] hover:bg-white/[0.12] text-[#D1D1D6] cursor-pointer transition-colors"
                                  >
                                    <Edit3 className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => onVoidReceipt(r)}
                                    title="Void Receipt (Admin)"
                                    className="p-1.5 rounded-lg bg-white/[0.05] hover:bg-[#FF453A]/20 text-[#FF453A] cursor-pointer transition-colors"
                                  >
                                    <Ban className="w-3.5 h-3.5" />
                                  </button>
                                </>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            {/* Daily Totals Strip */}
            <div className="px-4 sm:px-6 py-3.5 sm:py-4 border-t border-white/[0.07] grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3 sm:gap-4">
              <div>
                <div className="text-[11px] text-[#98989F]">Total Sales</div>
                <div className="text-[15px] font-semibold font-mono tabular-nums text-[#30D158]">
                  {formatMoney(dailyTotals.totalSales)}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-[#98989F]">Total Returns</div>
                <div className="text-[15px] font-semibold font-mono tabular-nums text-[#FF453A]">
                  {formatMoney(dailyTotals.totalReturns)}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-[#98989F]">Net Sales</div>
                <div className="text-[15px] font-semibold font-mono tabular-nums text-[#F5F5F7]">
                  {formatMoney(dailyTotals.netSales)}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-[#98989F]">Receipts</div>
                <div className="text-[15px] font-semibold font-mono tabular-nums text-[#F5F5F7]">
                  {dailyTotals.count}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-[#98989F]">Cash</div>
                <div className="text-[15px] font-semibold font-mono tabular-nums text-[#D1D1D6]">
                  {formatMoney(dailyTotals.cashTotal)}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-[#98989F]">Credit</div>
                <div className="text-[15px] font-semibold font-mono tabular-nums text-[#FFD60A]">
                  {formatMoney(dailyTotals.creditTotal)}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-[#98989F]">Card</div>
                <div className="text-[15px] font-semibold font-mono tabular-nums text-[#D1D1D6]">
                  {formatMoney(dailyTotals.cardTotal)}
                </div>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
