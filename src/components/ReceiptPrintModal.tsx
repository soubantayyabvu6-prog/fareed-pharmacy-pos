import React from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Printer, X } from 'lucide-react';
import { Receipt, Settings } from '../types/pos';
import { formatClock12, formatMoney, formatPosDate } from '../utils/format';

interface ReceiptPrintModalProps {
  receipt: Receipt | null;
  settings: Settings;
  copies: number;
  onClose: () => void;
}

export function ReceiptPrintModal({
  receipt,
  settings,
  copies,
  onClose,
}: ReceiptPrintModalProps) {
  const isGift = receipt?.receiptFormat === 'Gift Receipt';
  const isRefund = (receipt?.netTotal ?? 0) < 0;

  return (
    <AnimatePresence>
      {receipt && (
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
            transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
            className="no-print glass-modal rounded-2xl w-full max-w-[440px] max-h-[90vh] flex flex-col overflow-hidden"
          >
            <div className="flex items-center justify-between px-5 py-4 border-b border-white/[0.07]">
              <div>
                <h3 className="font-display text-[17px] font-semibold tracking-tight text-[#F5F5F7]">
                  Print Preview ({copies} {copies === 1 ? 'copy' : 'copies'})
                </h3>
                <p className="text-[12px] text-[#8E8E93]">
                  80mm Thermal Receipt · {receipt.receiptFormat}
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

            <div className="flex-1 overflow-y-auto p-4 sm:p-6 bg-black/30 flex justify-center">
              <div className="bg-white text-black w-full max-w-[300px] p-4 rounded-xl font-mono text-[11px] leading-relaxed shadow-2xl h-fit">
                <ReceiptSlip
                  receipt={receipt}
                  settings={settings}
                  isGift={Boolean(isGift)}
                  isRefund={isRefund}
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 px-5 py-3.5 border-t border-white/[0.07]">
              <button
                type="button"
                onClick={onClose}
                className="pos-btn px-4 bg-white/[0.06] text-[#F5F5F7] hover:bg-white/[0.11] cursor-pointer"
              >
                Close
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="pos-btn px-4 bg-[#F5F5F7] text-[#0A0A0B] hover:bg-white flex items-center gap-2 font-semibold cursor-pointer"
              >
                <Printer className="w-4 h-4" />
                <span>Print ({copies})</span>
              </button>
            </div>
          </motion.div>

          {/* Hidden dedicated print area rendered outside modal chrome */}
          <div className="hidden print-only-receipt font-mono text-[11px] leading-snug text-black">
            {Array.from({ length: Math.max(1, copies) }).map((_, idx) => (
              <div
                key={idx}
                className={idx > 0 ? 'mt-8 pt-4 border-t border-dashed border-black' : ''}
              >
                <ReceiptSlip
                  receipt={receipt}
                  settings={settings}
                  isGift={Boolean(isGift)}
                  isRefund={isRefund}
                />
              </div>
            ))}
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

function ReceiptSlip({
  receipt,
  settings,
  isGift,
  isRefund,
}: {
  receipt: Receipt;
  settings: Settings;
  isGift: boolean;
  isRefund: boolean;
}) {
  return (
    <div>
      <div className="text-center border-b border-dashed border-black pb-2 mb-2">
        <div className="text-[15px] font-bold uppercase tracking-wide">{settings.shopName}</div>
        {settings.headerText && <div className="text-[10px]">{settings.headerText}</div>}
        {settings.address && <div className="text-[10px]">{settings.address}</div>}
        {settings.phone && <div className="text-[10px]">Tel: {settings.phone}</div>}
      </div>

      <div className="text-[10px] space-y-0.5 border-b border-dashed border-black pb-2 mb-2">
        <div className="flex justify-between">
          <span>Receipt #:</span>
          <span className="font-bold">{receipt.receiptNo}</span>
        </div>
        {receipt.altInvoiceNo && (
          <div className="flex justify-between">
            <span>Alt Inv #:</span>
            <span>{receipt.altInvoiceNo}</span>
          </div>
        )}
        <div className="flex justify-between">
          <span>Date/Time:</span>
          <span>
            {formatPosDate(receipt.dateTime)} {formatClock12(receipt.dateTime)}
          </span>
        </div>
        <div className="flex justify-between">
          <span>Customer:</span>
          <span>{receipt.customerName}</span>
        </div>
        <div className="flex justify-between">
          <span>Salesperson:</span>
          <span>{receipt.salespersonName}</span>
        </div>
        {receipt.originalReceiptNo && (
          <div className="flex justify-between">
            <span>Orig Receipt:</span>
            <span>{receipt.originalReceiptNo}</span>
          </div>
        )}
        {isGift && (
          <div className="text-center font-bold mt-1 uppercase">*** Gift Receipt ***</div>
        )}
        {receipt.status === 'Voided' && (
          <div className="text-center font-bold mt-1 uppercase">*** VOIDED RECEIPT ***</div>
        )}
      </div>

      <table className="w-full text-[10px] border-b border-dashed border-black pb-2 mb-2">
        <thead>
          <tr className="border-b border-black text-left">
            <th className="py-1">Item</th>
            <th className="py-1 text-right">Qty</th>
            {!isGift && <th className="py-1 text-right">Rate</th>}
            {!isGift && <th className="py-1 text-right">Total</th>}
          </tr>
        </thead>
        <tbody>
          {receipt.lines.map((line) => (
            <tr key={line.id} className="align-top">
              <td className="py-1 pr-1">
                <div>{line.productName}</div>
                <div className="text-[9px] text-neutral-700">
                  {line.productCode} · {line.unit}
                  {line.isReturn ? ` [RET: ${line.returnReason}]` : ''}
                </div>
              </td>
              <td className="py-1 text-right">{line.qty}</td>
              {!isGift && <td className="py-1 text-right">{formatMoney(line.rate)}</td>}
              {!isGift && <td className="py-1 text-right">{formatMoney(line.lineTotal)}</td>}
            </tr>
          ))}
        </tbody>
      </table>

      {!isGift && (
        <div className="space-y-0.5 text-[10px] border-b border-dashed border-black pb-2 mb-2">
          <div className="flex justify-between">
            <span>Gross Total:</span>
            <span>{formatMoney(receipt.grossTotal)}</span>
          </div>
          {receipt.customerDiscount > 0 && (
            <div className="flex justify-between">
              <span>Customer Disc:</span>
              <span>-{formatMoney(receipt.customerDiscount)}</span>
            </div>
          )}
          {receipt.receiptDiscount > 0 && (
            <div className="flex justify-between">
              <span>
                Receipt Disc
                {receipt.receiptDiscountMode === 'pct' && receipt.receiptDiscountPct
                  ? ` (${receipt.receiptDiscountPct}%)`
                  : ''}
                :
              </span>
              <span>-{formatMoney(receipt.receiptDiscount)}</span>
            </div>
          )}
          {receipt.adjustment !== 0 && (
            <div className="flex justify-between">
              <span>Adjustment:</span>
              <span>
                {receipt.adjustment > 0
                  ? `+${formatMoney(receipt.adjustment)}`
                  : formatMoney(receipt.adjustment)}
              </span>
            </div>
          )}
          {receipt.salesTax > 0 && (
            <div className="flex justify-between">
              <span>Sales Tax:</span>
              <span>{formatMoney(receipt.salesTax)}</span>
            </div>
          )}
          <div className="flex justify-between text-[13px] font-bold pt-1 border-t border-black">
            <span>{isRefund ? 'REFUND DUE:' : 'NET TOTAL:'}</span>
            <span>
              {settings.currency} {formatMoney(Math.abs(receipt.netTotal))}
            </span>
          </div>
          <div className="flex justify-between pt-1">
            <span>Payment Mode:</span>
            <span>{receipt.paymentMode}</span>
          </div>
          {receipt.paymentMode === 'Cash' && (
            <>
              <div className="flex justify-between">
                <span>{isRefund ? 'Refund Paid:' : 'Cash Received:'}</span>
                <span>{formatMoney(receipt.cashReceived)}</span>
              </div>
              <div className="flex justify-between">
                <span>Change:</span>
                <span>{formatMoney(receipt.changeGiven)}</span>
              </div>
            </>
          )}
          {receipt.paymentMode === 'Cash/Credit Card' && (
            <>
              <div className="flex justify-between">
                <span>Cash Part:</span>
                <span>{formatMoney(receipt.cashReceived)}</span>
              </div>
              <div className="flex justify-between">
                <span>Card Part ({receipt.cardTerminal}):</span>
                <span>{formatMoney(receipt.cardAmount)}</span>
              </div>
            </>
          )}
          {receipt.paymentMode === 'Credit Card' && (
            <div className="flex justify-between">
              <span>Card ({receipt.cardTerminal}):</span>
              <span>{formatMoney(receipt.cardAmount)}</span>
            </div>
          )}
        </div>
      )}

      {receipt.comments && (
        <div className="text-[10px] mb-2">
          <span className="font-bold">Notes: </span>
          <span>{receipt.comments}</span>
        </div>
      )}

      <div className="text-center text-[10px] pt-1" dir="auto">
        {settings.footerText || 'Thank you for your visit!'}
      </div>
    </div>
  );
}
