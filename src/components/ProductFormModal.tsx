import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ChevronDown, ChevronRight, Plus, Upload, X } from 'lucide-react';
import { Category, Product } from '../types/pos';
import { PRODUCT_UNITS } from '../utils/format';

interface ProductFormModalProps {
  open: boolean;
  editingProduct: Product | null;
  categories: Category[];
  existingProducts: Product[];
  defaultCategoryId?: string;
  onOpenNewCategory: () => void;
  onSave: (product: Product, addAnother: boolean) => void;
  onClose: () => void;
}

function generateNextProductCode(products: Product[]): string {
  let maxNum = 0;
  for (const p of products) {
    const match = /^P-(\d+)$/i.exec(p.code.trim());
    if (match) {
      const n = parseInt(match[1], 10);
      if (n > maxNum) maxNum = n;
    }
  }
  return `P-${String(maxNum + 1).padStart(5, '0')}`;
}

export function ProductFormModal({
  open,
  editingProduct,
  categories,
  existingProducts,
  defaultCategoryId,
  onOpenNewCategory,
  onSave,
  onClose,
}: ProductFormModalProps) {
  const [name, setName] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [unit, setUnit] = useState('Strip');
  const [saleRate, setSaleRate] = useState('');
  const [code, setCode] = useState('');
  const [barcode, setBarcode] = useState('');
  const [packSize, setPackSize] = useState('');
  const [stockQty, setStockQty] = useState('');
  const [stockEditMode, setStockEditMode] = useState<'add' | 'set'>('add');
  const [addStockQty, setAddStockQty] = useState('');
  const [pictureUrl, setPictureUrl] = useState('');
  const [isActive, setIsActive] = useState(true);

  const [moreOpen, setMoreOpen] = useState(false);
  const [genericName, setGenericName] = useState('');
  const [usedFor, setUsedFor] = useState('');
  const [shelfLocation, setShelfLocation] = useState('');
  const [supplierName, setSupplierName] = useState('');
  const [error, setError] = useState('');

  const activeCategories = categories
    .filter((c) => c.isActive || (editingProduct && c.id === editingProduct.categoryId))
    .sort((a, b) => a.displayOrder - b.displayOrder);

  const resetForNew = () => {
    setName('');
    setCategoryId(defaultCategoryId || activeCategories[0]?.id || '');
    setUnit('Strip');
    setSaleRate('');
    setCode(generateNextProductCode(existingProducts));
    setBarcode('');
    setPackSize('');
    setStockQty('');
    setStockEditMode('add');
    setAddStockQty('');
    setPictureUrl('');
    setIsActive(true);
    setMoreOpen(false);
    setGenericName('');
    setUsedFor('');
    setShelfLocation('');
    setSupplierName('');
    setError('');
  };

  useEffect(() => {
    if (!open) return;
    if (editingProduct) {
      setName(editingProduct.name);
      setCategoryId(editingProduct.categoryId);
      setUnit(editingProduct.unit);
      setSaleRate(editingProduct.saleRate.toFixed(2));
      setCode(editingProduct.code);
      setBarcode(editingProduct.barcode);
      setPackSize(editingProduct.packSize);
      setStockQty(editingProduct.stockQty === null ? '' : String(editingProduct.stockQty));
      setStockEditMode('add');
      setAddStockQty('');
      setPictureUrl(editingProduct.pictureUrl);
      setIsActive(editingProduct.isActive);
      setGenericName(editingProduct.genericName);
      setUsedFor(editingProduct.usedFor);
      setShelfLocation(editingProduct.shelfLocation);
      setSupplierName(editingProduct.supplierName);
      setMoreOpen(
        Boolean(
          editingProduct.genericName ||
            editingProduct.usedFor ||
            editingProduct.shelfLocation ||
            editingProduct.supplierName
        )
      );
      setError('');
    } else {
      resetForNew();
    }
  }, [open, editingProduct]);

  useEffect(() => {
    if (open && !categoryId && activeCategories.length > 0) {
      setCategoryId(activeCategories[0].id);
    }
  }, [open, activeCategories, categoryId]);

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setPictureUrl(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSave = (addAnother: boolean) => {
    setError('');
    const trimmedName = name.trim();
    const trimmedCode = code.trim();
    const rateNum = Number(saleRate);

    if (!trimmedName) {
      setError('Product Name is required.');
      return;
    }
    if (!categoryId) {
      setError('Please select a Category.');
      return;
    }
    if (!unit) {
      setError('Unit is required.');
      return;
    }
    if (!Number.isFinite(rateNum) || rateNum <= 0) {
      setError('Sale Rate (PKR) must be greater than zero.');
      return;
    }
    if (!trimmedCode) {
      setError('Product Code is required.');
      return;
    }

    const dupCode = existingProducts.find(
      (p) => p.code.toLowerCase() === trimmedCode.toLowerCase() && p.id !== editingProduct?.id
    );
    if (dupCode) {
      setError(`Product Code "${trimmedCode}" already exists.`);
      return;
    }

    const dupName = existingProducts.find(
      (p) => p.name.toLowerCase() === trimmedName.toLowerCase() && p.id !== editingProduct?.id
    );
    if (dupName) {
      setError(`A product named "${trimmedName}" already exists.`);
      return;
    }

    let parsedStock: number | null;
    if (editingProduct && stockEditMode === 'add') {
      const trimmedAdd = addStockQty.trim();
      if (trimmedAdd === '') {
        parsedStock = editingProduct.stockQty;
      } else {
        const addNum = Number(trimmedAdd);
        if (!Number.isFinite(addNum) || addNum < 1) {
          setError('Please enter at least 1 unit to add (or leave blank).');
          return;
        }
        const baseStock = editingProduct.stockQty ?? 0;
        parsedStock = Math.round((baseStock + addNum) * 100) / 100;
      }
    } else {
      parsedStock = stockQty.trim() === '' ? null : Math.max(0, Number(stockQty) || 0);
    }

    const product: Product = {
      id: editingProduct ? editingProduct.id : `prod-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      code: trimmedCode,
      barcode: barcode.trim(),
      name: trimmedName,
      categoryId,
      unit,
      packSize: packSize.trim(),
      saleRate: Math.round(rateNum * 100) / 100,
      stockQty: parsedStock,
      pictureUrl,
      isActive,
      genericName: genericName.trim(),
      usedFor: usedFor.trim(),
      shelfLocation: shelfLocation.trim(),
      supplierName: supplierName.trim(),
      createdAt: editingProduct ? editingProduct.createdAt : new Date().toISOString(),
    };

    onSave(product, addAnother);
    if (addAnother) {
      setTimeout(() => resetForNew(), 0);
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
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-3 sm:p-4"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 10 }}
            transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
            className="glass-modal rounded-2xl w-full max-w-[640px] max-h-[90vh] flex flex-col overflow-hidden"
          >
            <div className="flex items-center justify-between px-5 py-4 border-b border-white/[0.07]">
              <div>
                <h2 className="font-display text-[18px] font-semibold text-[#F5F5F7]">
                  {editingProduct ? 'Edit Medicine Product' : 'Add Medicine Product'}
                </h2>
                <p className="text-[12px] text-[#98989F]">
                  Saved products become immediately searchable on the Sale &amp; Return screen.
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="p-1.5 rounded-lg text-[#98989F] hover:bg-white/[0.08] hover:text-[#F5F5F7] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="sm:col-span-2">
                  <label className="block text-[12px] text-[#98989F] mb-1">Product Name *</label>
                  <input
                    type="text"
                    autoFocus
                    value={name}
                    onChange={(e) => {
                      setName(e.target.value);
                      setError('');
                    }}
                    placeholder="e.g. Paracetamol 500 mg Tablets"
                    className="pos-input w-full"
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-[12px] text-[#98989F]">Category *</label>
                    <button
                      type="button"
                      onClick={onOpenNewCategory}
                      className="text-[12px] text-[#D1D1D6] hover:text-white flex items-center gap-0.5 underline underline-offset-2 cursor-pointer"
                    >
                      <Plus className="w-3 h-3" />
                      <span>New category</span>
                    </button>
                  </div>
                  <select
                    value={categoryId}
                    onChange={(e) => setCategoryId(e.target.value)}
                    className="pos-input w-full"
                  >
                    {activeCategories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[12px] text-[#98989F] mb-1">Unit *</label>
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

                <div>
                  <label className="block text-[12px] text-[#98989F] mb-1">Sale Rate (PKR) *</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0.01"
                    value={saleRate}
                    onChange={(e) => {
                      setSaleRate(e.target.value);
                      setError('');
                    }}
                    placeholder="0.00"
                    className="pos-input w-full text-right font-mono tabular-nums"
                  />
                </div>

                <div>
                  <label className="block text-[12px] text-[#98989F] mb-1">Product Code *</label>
                  <input
                    type="text"
                    value={code}
                    onChange={(e) => {
                      setCode(e.target.value);
                      setError('');
                    }}
                    placeholder="P-00001"
                    className="pos-input w-full font-mono"
                  />
                </div>

                <div>
                  <label className="block text-[12px] text-[#98989F] mb-1">Barcode / SKU</label>
                  <input
                    type="text"
                    value={barcode}
                    onChange={(e) => setBarcode(e.target.value)}
                    placeholder="Scan or type barcode"
                    className="pos-input w-full font-mono"
                  />
                </div>

                <div>
                  <label className="block text-[12px] text-[#98989F] mb-1">Pack Size</label>
                  <input
                    type="text"
                    value={packSize}
                    onChange={(e) => setPackSize(e.target.value)}
                    placeholder="e.g. 10 tablets per strip"
                    className="pos-input w-full"
                  />
                </div>

                {editingProduct ? (
                  <div className="sm:col-span-2 rounded-xl bg-white/[0.03] border border-white/[0.07] p-3.5 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <div className="text-[12px] font-medium text-[#F5F5F7]">Stock Management</div>
                        <div className="text-[11px] text-[#98989F]">
                          Current Remaining:{' '}
                          <span className="font-mono tabular-nums font-semibold text-[#F5F5F7]">
                            {editingProduct.stockQty === null ? 'Not tracked' : editingProduct.stockQty}
                          </span>
                        </div>
                      </div>
                      <div className="inline-flex items-center p-0.5 rounded-xl bg-white/[0.05] border border-white/[0.07]">
                        <button
                          type="button"
                          onClick={() => {
                            setStockEditMode('add');
                            setError('');
                          }}
                          className={`px-2.5 py-1 rounded-lg text-[11.5px] font-medium cursor-pointer transition-colors ${
                            stockEditMode === 'add'
                              ? 'bg-[#F5F5F7] text-[#08080A]'
                              : 'text-[#98989F] hover:text-[#F5F5F7]'
                          }`}
                        >
                          + Add New Stock
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setStockEditMode('set');
                            setError('');
                          }}
                          className={`px-2.5 py-1 rounded-lg text-[11.5px] font-medium cursor-pointer transition-colors ${
                            stockEditMode === 'set'
                              ? 'bg-[#F5F5F7] text-[#08080A]'
                              : 'text-[#98989F] hover:text-[#F5F5F7]'
                          }`}
                        >
                          Set Exact Total
                        </button>
                      </div>
                    </div>

                    {stockEditMode === 'add' ? (
                      <div className="space-y-1.5">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center">
                          <div>
                            <div className="flex flex-wrap items-center justify-between gap-1.5 mb-1">
                              <label className="block text-[11px] text-[#98989F]">
                                New Stock Received (+) · Min 1
                              </label>
                              <div className="inline-flex items-center gap-1">
                                {[1, 10, 100].map((preset) => (
                                  <button
                                    key={preset}
                                    type="button"
                                    onClick={() => {
                                      setAddStockQty(String(preset));
                                      setError('');
                                    }}
                                    className={`px-1.5 py-0.5 rounded-md text-[10.5px] font-mono tabular-nums transition-colors cursor-pointer ${
                                      Number(addStockQty) === preset
                                        ? 'bg-[#30D158]/20 text-[#30D158]'
                                        : 'bg-white/[0.05] text-[#98989F] hover:bg-white/[0.1] hover:text-[#F5F5F7]'
                                    }`}
                                  >
                                    +{preset}
                                  </button>
                                ))}
                              </div>
                            </div>
                            <input
                              type="number"
                              min="1"
                              step="1"
                              value={addStockQty}
                              onChange={(e) => {
                                setAddStockQty(e.target.value);
                                setError('');
                              }}
                              placeholder="Min 1 (e.g. 1, 10, 100)"
                              className="pos-input w-full text-right font-mono tabular-nums"
                            />
                          </div>
                          <div className="text-[12px] font-mono tabular-nums pt-4 sm:text-right">
                            <span className="text-[#98989F]">
                              {editingProduct.stockQty ?? 0} + {Math.max(0, Number(addStockQty) || 0)} ={' '}
                            </span>
                            <span className="text-[#30D158] font-semibold">
                              {Math.round(
                                ((editingProduct.stockQty ?? 0) +
                                  Math.max(0, Number(addStockQty) || 0)) *
                                  100
                              ) / 100}
                            </span>
                          </div>
                        </div>
                        <p className="text-[11px] text-[#8E8E93]">
                          Only the newly entered stock is added to remaining balance. Previously sold
                          units stay deducted.
                        </p>
                      </div>
                    ) : (
                      <div>
                        <label className="block text-[11px] text-[#98989F] mb-1">
                          Exact Remaining Stock (leave empty to untrack)
                        </label>
                        <input
                          type="number"
                          min="0"
                          step="any"
                          value={stockQty}
                          onChange={(e) => setStockQty(e.target.value)}
                          placeholder="Not tracked"
                          className="pos-input w-full text-right font-mono tabular-nums"
                        />
                      </div>
                    )}
                  </div>
                ) : (
                  <div>
                    <label className="block text-[12px] text-[#98989F] mb-1">Opening Stock</label>
                    <input
                      type="number"
                      min="0"
                      step="any"
                      value={stockQty}
                      onChange={(e) => setStockQty(e.target.value)}
                      placeholder="Optional"
                      className="pos-input w-full text-right font-mono tabular-nums"
                    />
                  </div>
                )}

                <div className={`flex items-center justify-between ${editingProduct ? 'sm:col-span-2 pt-1' : 'pt-5'}`}>
                  <span className="text-[13px] text-[#F5F5F7]">Active (Searchable in POS)</span>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={isActive}
                    onClick={() => setIsActive((v) => !v)}
                    className={`w-11 h-6 rounded-full transition-colors p-0.5 cursor-pointer ${
                      isActive ? 'bg-[#30D158]' : 'bg-white/[0.15]'
                    }`}
                  >
                    <div
                      className={`w-5 h-5 rounded-full bg-[#F5F5F7] transition-transform ${
                        isActive ? 'translate-x-5' : 'translate-x-0'
                      }`}
                    />
                  </button>
                </div>
              </div>

              {/* Picture Upload */}
              <div className="pt-1">
                <label className="block text-[12px] text-[#98989F] mb-1.5">Product Picture</label>
                <div className="flex flex-wrap items-center gap-3 sm:gap-4">
                  <div className="w-16 h-16 rounded-xl bg-white/[0.04] border border-white/[0.08] flex items-center justify-center overflow-hidden shrink-0">
                    {pictureUrl ? (
                      <img
                        src={pictureUrl}
                        alt={name || 'Product preview'}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <span className="text-[11px] text-[#5E5E64]">No image</span>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <label className="pos-btn px-3.5 bg-white/[0.06] hover:bg-white/[0.12] border border-white/[0.08] text-[#F5F5F7] flex items-center gap-2 cursor-pointer">
                      <Upload className="w-3.5 h-3.5" />
                      <span>Upload Image</span>
                      <input
                        type="file"
                        accept="image/*"
                        onChange={handleImageUpload}
                        className="hidden"
                      />
                    </label>
                    {pictureUrl && (
                      <button
                        type="button"
                        onClick={() => setPictureUrl('')}
                        className="pos-btn px-3 bg-white/[0.04] hover:bg-white/[0.1] text-[#98989F] cursor-pointer"
                      >
                        Remove
                      </button>
                    )}
                  </div>
                </div>
              </div>

              {/* Collapsible More Details */}
              <div className="border-t border-white/[0.07] pt-3">
                <button
                  type="button"
                  onClick={() => setMoreOpen((v) => !v)}
                  className="flex items-center gap-1.5 text-[13px] font-medium text-[#D1D1D6] hover:text-white cursor-pointer"
                >
                  {moreOpen ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
                  <span>More details (optional)</span>
                </button>

                {moreOpen && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 mt-3">
                    <div>
                      <label className="block text-[12px] text-[#98989F] mb-1">
                        Generic / Salt Name
                      </label>
                      <input
                        type="text"
                        value={genericName}
                        onChange={(e) => setGenericName(e.target.value)}
                        placeholder="e.g. Paracetamol"
                        className="pos-input w-full"
                      />
                    </div>
                    <div>
                      <label className="block text-[12px] text-[#98989F] mb-1">Used For</label>
                      <input
                        type="text"
                        value={usedFor}
                        onChange={(e) => setUsedFor(e.target.value)}
                        placeholder="e.g. Fever & pain relief"
                        className="pos-input w-full"
                      />
                    </div>
                    <div>
                      <label className="block text-[12px] text-[#98989F] mb-1">
                        Shelf / Rack Location
                      </label>
                      <input
                        type="text"
                        value={shelfLocation}
                        onChange={(e) => setShelfLocation(e.target.value)}
                        placeholder="e.g. Rack A-01"
                        className="pos-input w-full"
                      />
                    </div>
                    <div>
                      <label className="block text-[12px] text-[#98989F] mb-1">Supplier Name</label>
                      <input
                        type="text"
                        value={supplierName}
                        onChange={(e) => setSupplierName(e.target.value)}
                        placeholder="e.g. GSK Pakistan"
                        className="pos-input w-full"
                      />
                    </div>
                  </div>
                )}
              </div>

              {error && <p className="text-[13px] text-[#FF453A]">{error}</p>}
            </div>

            <div className="px-5 py-3.5 border-t border-white/[0.07] flex flex-wrap items-center justify-end gap-2">
              <button
                type="button"
                onClick={onClose}
                className="pos-btn px-4 bg-white/[0.06] text-[#F5F5F7] hover:bg-white/[0.11] cursor-pointer"
              >
                Cancel
              </button>
              {!editingProduct && (
                <button
                  type="button"
                  onClick={() => handleSave(true)}
                  className="pos-btn px-4 bg-white/[0.08] text-[#F5F5F7] hover:bg-white/[0.14] cursor-pointer"
                >
                  Save &amp; Add Another
                </button>
              )}
              <button
                type="button"
                onClick={() => handleSave(false)}
                className="pos-btn px-5 bg-[#F5F5F7] text-[#08080A] hover:bg-white font-semibold cursor-pointer"
              >
                Save
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
