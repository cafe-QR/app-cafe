import React, { useEffect, useRef, useState } from 'react';
import { doc, serverTimestamp, updateDoc } from 'firebase/firestore';
import QRCode from 'qrcode';
import { Printer, X } from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  buildUpiUri,
  Cafe,
  CafeOrder,
  CafePrivate,
  formatDateTime,
  formatINR,
  getSafeOrderTypeLabel,
  roundMoney,
} from '../types';

export type PrintMode = 'kot' | 'bill';

interface Props {
  cafe: Cafe;
  cafePrivate: CafePrivate | null;
  order: CafeOrder;
  initialMode: PrintMode;
  onClose: () => void;
}

export const ThermalPrintModal: React.FC<Props> = ({
  cafe,
  cafePrivate,
  order,
  initialMode,
  onClose,
}) => {
  const [mode, setMode] = useState<PrintMode>(initialMode);
  const [paper, setPaper] = useState<'58mm' | '80mm'>(cafePrivate?.printerWidth || '80mm');
  const [printing, setPrinting] = useState(false);
  const qrCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const cafeUpi = cafePrivate?.cafeUpiId?.trim() || '';
  const showBillQr = mode === 'bill' && cafeUpi.length > 3 && order.total > 0;

  useEffect(() => {
    if (!showBillQr || !qrCanvasRef.current) return;
    const uri = buildUpiUri({
      pa: cafeUpi,
      pn: cafe.name,
      am: order.total,
      tn: `Bill #${order.orderNumber}`,
    });
    void QRCode.toCanvas(qrCanvasRef.current, uri, {
      width: 112,
      margin: 1,
      color: { dark: '#000000', light: '#FFFFFF' },
    });
  }, [showBillQr, cafeUpi, cafe.name, order.total, order.orderNumber]);

  const handlePrint = async () => {
    setPrinting(true);
    try {
      const path = `cafes/${cafe.id}/orders/${order.id}`;
      if (mode === 'kot' && !order.kotPrinted) {
        await updateDoc(doc(db, 'cafes', cafe.id, 'orders', order.id), {
          kotPrinted: true,
          updatedAt: serverTimestamp(),
        }).catch((err) => handleFirestoreError(err, OperationType.UPDATE, path));
      } else if (mode === 'bill' && !order.billPrinted) {
        await updateDoc(doc(db, 'cafes', cafe.id, 'orders', order.id), {
          billPrinted: true,
          updatedAt: serverTimestamp(),
        }).catch((err) => handleFirestoreError(err, OperationType.UPDATE, path));
      }
      window.setTimeout(() => {
        window.print();
        setPrinting(false);
      }, 100);
    } catch {
      setPrinting(false);
    }
  };

  const cgst = roundMoney(order.gstAmount / 2);
  const sgst = roundMoney(order.gstAmount - cgst);
  const taxableValue = roundMoney(Math.max(0, order.subtotal - order.discount));

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-sm sm:p-4">
      <div className="w-full sm:max-w-lg max-h-[92vh] bg-white rounded-t-3xl sm:rounded-2xl shadow-2xl border border-[#E8DED1] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 border-b border-[#E8DED1] flex items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-lg font-bold text-[#2B1810]">
              Print #{order.orderNumber}
            </h2>
            <p className="text-xs text-[#7A6658]">
              {order.source === 'website' ? 'Website order' : 'Counter POS'} ·{' '}
              {getSafeOrderTypeLabel(order.orderType)}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close print preview"
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-[#7A6658] hover:bg-[#FAF5EE]"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Mode & Paper toggles */}
        <div className="px-5 py-3 border-b border-[#E8DED1] bg-[#FAF5EE] flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-1 p-1 bg-[#EFE5D8] rounded-xl">
            <button
              type="button"
              onClick={() => setMode('kot')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors ${
                mode === 'kot' ? 'bg-[#2B1810] text-white shadow-sm' : 'text-[#5A473C]'
              }`}
            >
              Kitchen Ticket (KOT)
            </button>
            <button
              type="button"
              onClick={() => setMode('bill')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors ${
                mode === 'bill' ? 'bg-[#2B1810] text-white shadow-sm' : 'text-[#5A473C]'
              }`}
            >
              Customer Bill
            </button>
          </div>

          <div className="flex items-center gap-1 p-1 bg-[#EFE5D8] rounded-xl">
            <button
              type="button"
              onClick={() => setPaper('58mm')}
              className={`px-2.5 py-1.5 text-xs font-mono font-semibold rounded-lg transition-colors ${
                paper === '58mm' ? 'bg-white text-[#2B1810] shadow-sm' : 'text-[#5A473C]'
              }`}
            >
              58mm
            </button>
            <button
              type="button"
              onClick={() => setPaper('80mm')}
              className={`px-2.5 py-1.5 text-xs font-mono font-semibold rounded-lg transition-colors ${
                paper === '80mm' ? 'bg-white text-[#2B1810] shadow-sm' : 'text-[#5A473C]'
              }`}
            >
              80mm
            </button>
          </div>
        </div>

        {/* Receipt preview canvas (pure black/white for thermal printers) */}
        <div className="flex-1 overflow-y-auto p-6 bg-[#EDE5DA] flex justify-center">
          <div
            id="thermal-print-target"
            data-paper={paper}
            className={`bg-white text-black font-mono text-[11px] leading-snug border border-slate-300 shadow-sm p-4 ${
              paper === '58mm' ? 'w-[228px]' : 'w-[308px]'
            }`}
          >
            {mode === 'kot' ? (
              <div className="space-y-2">
                <div className="text-center border-b border-dashed border-black pb-2">
                  <p className="text-sm font-bold tracking-wide">*** KOT ***</p>
                  <p className="text-[10px]">{cafe.name}</p>
                </div>
                <div className="flex justify-between text-[11px]">
                  <span className="font-bold">ORDER #{order.orderNumber}</span>
                  <span className="font-bold">
                    {getSafeOrderTypeLabel(order.orderType).toUpperCase()}
                  </span>
                </div>
                <div className="text-[10px] space-y-0.5 border-b border-dashed border-black pb-2">
                  <p>Source: {order.source === 'website' ? 'ONLINE WEBSITE' : 'COUNTER POS'}</p>
                  {order.tableOrRef && <p>Table/Ref: {order.tableOrRef}</p>}
                  <p>Customer: {order.customerName}</p>
                  <p>Time: {formatDateTime(order.createdAt)}</p>
                </div>
                <div className="space-y-1.5 border-b border-dashed border-black pb-2">
                  <div className="flex justify-between font-bold text-[10px]">
                    <span>ITEM</span>
                    <span>QTY</span>
                  </div>
                  {order.items.map((item, idx) => (
                    <div key={`${item.name}-${idx}`}>
                      <div className="flex justify-between gap-2">
                        <span className="flex-1 break-words">{item.name}</span>
                        <span className="font-bold tabular-nums shrink-0">x{item.qty}</span>
                      </div>
                      {item.notes && <p className="text-[10px] pl-2">- {item.notes}</p>}
                    </div>
                  ))}
                </div>
                {order.notes && (
                  <div className="text-[10px] pt-0.5">
                    <span className="font-bold">ORDER NOTE: </span>
                    <span>{order.notes}</span>
                  </div>
                )}
              </div>
            ) : (
              <div className="space-y-2">
                <div className="text-center border-b border-dashed border-black pb-2 space-y-0.5">
                  <p className="text-sm font-bold">{cafe.name}</p>
                  {cafe.address && <p className="text-[10px]">{cafe.address}</p>}
                  {cafe.phone && <p className="text-[10px]">Ph: {cafe.phone}</p>}
                  {cafePrivate?.gstNumber && (
                    <p className="text-[10px]">GSTIN: {cafePrivate.gstNumber}</p>
                  )}
                  <p className="text-[10px] font-bold pt-1">
                    {order.gstRate > 0 ? 'TAX INVOICE' : 'BILL / RECEIPT'}
                  </p>
                </div>

                <div className="text-[10px] space-y-0.5 border-b border-dashed border-black pb-2">
                  <div className="flex justify-between">
                    <span>Bill #{order.orderNumber}</span>
                    <span>{getSafeOrderTypeLabel(order.orderType)}</span>
                  </div>
                  <p>Date: {formatDateTime(order.createdAt)}</p>
                  <p>
                    Guest: {order.customerName}
                    {order.tableOrRef ? ` (${order.tableOrRef})` : ''}
                  </p>
                </div>

                <div className="space-y-1 border-b border-dashed border-black pb-2">
                  <div className="flex justify-between font-bold text-[10px]">
                    <span className="flex-1">ITEM</span>
                    <span className="w-8 text-right">QTY</span>
                    <span className="w-14 text-right">AMT</span>
                  </div>
                  {order.items.map((item, idx) => (
                    <div
                      key={`${item.name}-${idx}`}
                      className="flex justify-between gap-1 tabular-nums"
                    >
                      <span className="flex-1 break-words">{item.name}</span>
                      <span className="w-8 text-right shrink-0">{item.qty}</span>
                      <span className="w-14 text-right shrink-0">
                        {roundMoney(item.price * item.qty).toFixed(2)}
                      </span>
                    </div>
                  ))}
                </div>

                <div className="space-y-0.5 tabular-nums border-b border-dashed border-black pb-2">
                  <div className="flex justify-between">
                    <span>Subtotal</span>
                    <span>{roundMoney(order.subtotal).toFixed(2)}</span>
                  </div>
                  {order.discount > 0 && (
                    <div className="flex justify-between">
                      <span>Discount</span>
                      <span>-{roundMoney(order.discount).toFixed(2)}</span>
                    </div>
                  )}
                  {order.gstRate > 0 && (
                    <>
                      <div className="flex justify-between text-[10px]">
                        <span>Taxable</span>
                        <span>{taxableValue.toFixed(2)}</span>
                      </div>
                      <div className="flex justify-between text-[10px]">
                        <span>CGST ({(order.gstRate / 2).toFixed(1)}%)</span>
                        <span>{cgst.toFixed(2)}</span>
                      </div>
                      <div className="flex justify-between text-[10px]">
                        <span>SGST ({(order.gstRate / 2).toFixed(1)}%)</span>
                        <span>{sgst.toFixed(2)}</span>
                      </div>
                    </>
                  )}
                  <div className="flex justify-between text-xs font-bold pt-1 border-t border-black/40">
                    <span>GRAND TOTAL</span>
                    <span>{formatINR(order.total)}</span>
                  </div>
                  <div className="flex justify-between text-[10px] pt-0.5">
                    <span>Payment: {order.paymentMode.toUpperCase()}</span>
                    <span>{order.paymentStatus === 'paid' ? 'PAID' : 'DUE'}</span>
                  </div>
                </div>

                {showBillQr && (
                  <div className="flex flex-col items-center pt-1">
                    <canvas ref={qrCanvasRef} className="w-24 h-24" />
                    <p className="text-[9px] mt-1">Scan to pay via UPI ({cafeUpi})</p>
                  </div>
                )}

                <p className="text-center text-[10px] pt-1">
                  {cafePrivate?.billFooterNote || 'Thank you for visiting!'}
                </p>
              </div>
            )}
          </div>
        </div>

        {/* Footer actions */}
        <div className="px-5 py-4 border-t border-[#E8DED1] bg-white flex items-center gap-3 pb-safe">
          <button
            type="button"
            onClick={onClose}
            className="flex-1 min-h-[44px] rounded-xl border border-[#DDD0C1] text-sm font-semibold text-[#5A473C] hover:bg-[#FAF5EE]"
          >
            Close
          </button>
          <button
            type="button"
            disabled={printing}
            onClick={() => void handlePrint()}
            className="flex-[2] inline-flex items-center justify-center gap-2 min-h-[44px] rounded-xl bg-[#2B1810] text-white text-sm font-semibold hover:bg-[#3A2217] disabled:opacity-60"
          >
            <Printer className="w-4 h-4" />
            <span>{printing ? 'Preparing...' : mode === 'kot' ? 'Print KOT' : 'Print Bill'}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
