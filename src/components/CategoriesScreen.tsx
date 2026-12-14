import React, { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Edit2, FolderPlus, PackagePlus, Plus, Search, Trash2, X } from 'lucide-react';
import { Category, Product, User } from '../types/pos';
import { formatMoney } from '../utils/format';
import { CATEGORY_ICON_KEYS, CategoryIcon } from './IconPicker';

interface CategoriesScreenProps {
  categories: Category[];
  products: Product[];
  currentUser: User;
  onOpenAddCategory: () => void;
  onOpenEditCategory: (category: Category) => void;
  onOpenAddProduct: (defaultCategoryId?: string) => void;
  onEditProduct: (product: Product) => void;
  onAddStock: (product: Product, addQty: number) => Promise<void>;
  onToggleProductActive: (product: Product) => void;
  onDeleteCustomCategory: (category: Category, moveToCategoryId?: string) => void;
}

export function CategoriesScreen({
  categories,
  products,
  currentUser,
  onOpenAddCategory,
  onOpenEditCategory,
  onOpenAddProduct,
  onEditProduct,
  onAddStock,
  onToggleProductActive,
  onDeleteCustomCategory,
}: CategoriesScreenProps) {
  const [catSearch, setCatSearch] = useState('');
  const [selectedCatId, setSelectedCatId] = useState<string>(categories[0]?.id || '');
  const [moveModalCat, setMoveModalCat] = useState<Category | null>(null);
  const [targetMoveCatId, setTargetMoveCatId] = useState<string>('');
  const [restockProduct, setRestockProduct] = useState<Product | null>(null);
  const [restockQty, setRestockQty] = useState('');
  const [restockError, setRestockError] = useState('');
  const [restockSaving, setRestockSaving] = useState(false);

  const isAdmin = currentUser.role === 'Administrator';

  const sortedCategories = useMemo(() => {
    const q = catSearch.trim().toLowerCase();
    return [...categories]
      .sort((a, b) => a.displayOrder - b.displayOrder)
      .filter((c) => !q || c.name.toLowerCase().includes(q));
  }, [categories, catSearch]);

  useEffect(() => {
    if (!categories.find((c) => c.id === selectedCatId) && sortedCategories[0]) {
      setSelectedCatId(sortedCategories[0].id);
    }
  }, [categories, selectedCatId, sortedCategories]);

  const productCounts = useMemo(() => {
    const map = new Map<string, number>();
    products.forEach((p) => {
      map.set(p.categoryId, (map.get(p.categoryId) || 0) + 1);
    });
    return map;
  }, [products]);

  const selectedCategory = categories.find((c) => c.id === selectedCatId) || sortedCategories[0];

  const categoryProducts = useMemo(() => {
    if (!selectedCategory) return [];
    return products
      .filter((p) => p.categoryId === selectedCategory.id)
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [products, selectedCategory]);

  const handleRequestDeleteCategory = (cat: Category) => {
    if (cat.isDefault) return;
    const count = productCounts.get(cat.id) || 0;
    if (count > 0) {
      const other = categories.find((c) => c.id !== cat.id);
      setTargetMoveCatId(other?.id || '');
      setMoveModalCat(cat);
    } else {
      onDeleteCustomCategory(cat);
    }
  };

  return (
    <div className="flex-1 flex flex-col min-h-0 px-3 sm:px-5 py-3 gap-4 lg:overflow-y-auto">
      {/* Unboxed Open Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-0.5 shrink-0">
        <div>
          <h1 className="font-display text-[20px] font-semibold text-[#F5F5F7]">
            Product Categories
          </h1>
          <p className="text-[12px] text-[#98989F]">
            {categories.length} categories · {products.length} total medicine products
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            disabled={!isAdmin}
            onClick={onOpenAddCategory}
            title={isAdmin ? 'Create custom category' : 'Administrator role required'}
            className="pos-btn px-4 bg-white/[0.06] hover:bg-white/[0.11] border border-white/[0.08] text-[#F5F5F7] flex items-center gap-2 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
          >
            <FolderPlus className="w-4 h-4 text-[#D1D1D6]" />
            <span>Add Category</span>
          </button>
          <button
            type="button"
            disabled={!isAdmin}
            onClick={() => onOpenAddProduct(selectedCategory?.id)}
            title={isAdmin ? 'Create new medicine product' : 'Administrator role required'}
            className="pos-btn px-4 bg-[#F5F5F7] hover:bg-white text-[#08080A] font-semibold flex items-center gap-2 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
          >
            <PackagePlus className="w-4 h-4" />
            <span>Add Product</span>
          </button>
        </div>
      </div>

      {/* Responsive Split Content: Unboxed Categories Sidebar + Single Clean Product Surface */}
      <div className="flex-1 grid grid-cols-1 lg:grid-cols-12 gap-5 lg:min-h-[420px]">
        {/* Left: Categories Sidebar (Open with hairline dividers, not nested card boxes) */}
        <div className="lg:col-span-4 flex flex-col max-h-[300px] lg:max-h-none lg:min-h-0 lg:border-r lg:border-white/[0.07] lg:pr-4">
          <div className="pb-3">
            <div className="relative">
              <Search className="w-4 h-4 text-[#98989F] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={catSearch}
                onChange={(e) => setCatSearch(e.target.value)}
                placeholder="Filter categories..."
                className="pos-input w-full pl-10"
              />
            </div>
          </div>

          <div className="flex-1 overflow-y-auto space-y-1 pr-1">
            {sortedCategories.map((cat) => {
              const count = productCounts.get(cat.id) || 0;
              const isSelected = selectedCategory?.id === cat.id;
              return (
                <div
                  key={cat.id}
                  onClick={() => setSelectedCatId(cat.id)}
                  className={`flex items-center justify-between px-3 py-2.5 rounded-xl cursor-pointer transition-colors ${
                    isSelected
                      ? 'bg-white/[0.09] text-[#F5F5F7]'
                      : 'hover:bg-white/[0.04] text-[#98989F]'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <CategoryIcon
                      name={cat.icon}
                      className={`w-4 h-4 shrink-0 ${
                        isSelected ? 'text-[#F5F5F7]' : 'text-[#98989F]'
                      }`}
                    />
                    <div className="min-w-0">
                      <div className="text-[13.5px] font-medium truncate flex items-center gap-2 text-[#F5F5F7]">
                        <span className={!cat.isActive ? 'line-through text-[#5E5E64]' : ''}>
                          {cat.name}
                        </span>
                      </div>
                      <div className="text-[11px] text-[#98989F]">
                        {count} {count === 1 ? 'item' : 'items'} ·{' '}
                        {cat.isActive ? 'Active' : 'Inactive'}
                        {!cat.isDefault ? ' · Custom' : ''}
                      </div>
                    </div>
                  </div>

                  {isAdmin && (
                    <div
                      className="flex items-center gap-1 shrink-0"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <button
                        type="button"
                        onClick={() => onOpenEditCategory(cat)}
                        title="Rename or edit category"
                        className="p-1.5 rounded-lg text-[#98989F] hover:bg-white/[0.08] hover:text-[#F5F5F7] cursor-pointer transition-colors"
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                      </button>
                      {!cat.isDefault && (
                        <button
                          type="button"
                          onClick={() => handleRequestDeleteCategory(cat)}
                          title="Delete custom category"
                          className="p-1.5 rounded-lg text-[#98989F] hover:bg-[#FF453A]/15 hover:text-[#FF453A] cursor-pointer transition-colors"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* Right: Single Soft Surface Table */}
        <div className="lg:col-span-8 surface-soft rounded-2xl flex flex-col min-h-[300px] lg:min-h-0 overflow-hidden">
          <div className="px-4 sm:px-5 py-3.5 border-b border-white/[0.07] flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              {selectedCategory && (
                <CategoryIcon name={selectedCategory.icon} className="w-4 h-4 text-[#D1D1D6] shrink-0" />
              )}
              <h2 className="font-display text-[16px] font-semibold text-[#F5F5F7] truncate">
                {selectedCategory ? selectedCategory.name : 'Select a Category'}
              </h2>
            </div>
            <span className="text-[12px] text-[#98989F] font-mono tabular-nums">
              {categoryProducts.length} items
            </span>
          </div>

          <div className="flex-1 overflow-auto">
            <table className="w-full text-[13px] border-collapse min-w-[640px]">
              <thead className="sticky top-0 bg-[#121215]/95 backdrop-blur-md border-b border-white/[0.07] text-[#98989F] text-left">
                <tr>
                  <th className="py-2.5 px-4 font-medium w-28 text-[11.5px]">Code</th>
                  <th className="py-2.5 px-4 font-medium text-[11.5px]">Product Name</th>
                  <th className="py-2.5 px-4 font-medium w-24 text-[11.5px]">Unit</th>
                  <th className="py-2.5 px-4 font-medium text-right w-28 text-[11.5px]">Rate (PKR)</th>
                  <th className="py-2.5 px-4 font-medium text-right w-24 text-[11.5px]">Stock</th>
                  <th className="py-2.5 px-4 font-medium w-24 text-[11.5px]">Status</th>
                  {isAdmin && <th className="py-2.5 px-4 font-medium text-right w-48 text-[11.5px]">Actions</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.045]">
                {categoryProducts.length === 0 ? (
                  <tr>
                    <td colSpan={isAdmin ? 7 : 6} className="py-16 text-center">
                      <p className="text-[14px] text-[#98989F]">
                        No products in this category yet.
                      </p>
                      {isAdmin && selectedCategory && (
                        <button
                          type="button"
                          onClick={() => onOpenAddProduct(selectedCategory.id)}
                          className="pos-btn mt-3 px-4 bg-white/[0.06] hover:bg-white/[0.11] border border-white/[0.08] text-[#F5F5F7] cursor-pointer"
                        >
                          Add Product to {selectedCategory.name}
                        </button>
                      )}
                    </td>
                  </tr>
                ) : (
                  categoryProducts.map((p) => (
                    <tr
                      key={p.id}
                      className="min-h-11 hover:bg-white/[0.04] transition-colors duration-100"
                    >
                      <td className="px-4 py-2 font-mono text-[12px] text-[#98989F] whitespace-nowrap">{p.code}</td>
                      <td className="px-4 py-2 font-medium text-[#F5F5F7]">
                        <div>{p.name}</div>
                        {p.genericName && (
                          <div className="text-[11px] text-[#98989F]">{p.genericName}</div>
                        )}
                      </td>
                      <td className="px-4 py-2 text-[#98989F] whitespace-nowrap">{p.unit}</td>
                      <td className="px-4 py-2 text-right font-mono tabular-nums text-[#F5F5F7] whitespace-nowrap">
                        {formatMoney(p.saleRate)}
                      </td>
                      <td className="px-4 py-2 text-right font-mono tabular-nums whitespace-nowrap">
                        {p.stockQty === null ? (
                          <span className="text-[#5E5E64]">—</span>
                        ) : p.stockQty <= 0 ? (
                          <span className="text-[#FF453A] font-semibold">{p.stockQty}</span>
                        ) : p.stockQty <= 10 ? (
                          <span className="text-[#FFD60A] font-medium">{p.stockQty}</span>
                        ) : (
                          <span className="text-[#30D158]">{p.stockQty}</span>
                        )}
                      </td>
                      <td className="px-4 py-2 whitespace-nowrap">
                        <span
                          className={`text-[12px] font-medium ${
                            p.isActive ? 'text-[#30D158]' : 'text-[#5E5E64]'
                          }`}
                        >
                          {p.isActive ? 'Active' : 'Inactive'}
                        </span>
                      </td>
                      {isAdmin && (
                        <td className="px-4 py-2 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                setRestockProduct(p);
                                setRestockQty('1');
                                setRestockError('');
                              }}
                              title="Add newly arrived stock (min 1) on top of remaining balance"
                              className="px-2.5 py-1 rounded-lg bg-[#30D158]/15 hover:bg-[#30D158]/25 text-[12px] text-[#30D158] font-medium inline-flex items-center gap-1 cursor-pointer transition-colors whitespace-nowrap"
                            >
                              <Plus className="w-3 h-3" />
                              <span>Stock</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => onEditProduct(p)}
                              className="px-2.5 py-1 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] text-[12px] text-[#F5F5F7] cursor-pointer transition-colors whitespace-nowrap"
                            >
                              Edit
                            </button>
                            <button
                              type="button"
                              onClick={() => onToggleProductActive(p)}
                              className="px-2.5 py-1 rounded-lg bg-white/[0.04] hover:bg-white/[0.1] text-[12px] text-[#98989F] cursor-pointer transition-colors whitespace-nowrap"
                            >
                              {p.isActive ? 'Disable' : 'Enable'}
                            </button>
                          </div>
                        </td>
                      )}
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Move Products Before Deleting Custom Category */}
      <AnimatePresence>
        {moveModalCat && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 8 }}
              transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
              className="glass-modal rounded-2xl w-full max-w-[420px] overflow-hidden"
            >
              <div className="px-5 py-4 border-b border-white/[0.07]">
                <h3 className="text-[16px] font-semibold text-[#F5F5F7]">
                  Move Products Before Deleting
                </h3>
                <p className="text-[12px] text-[#98989F] mt-0.5">
                  "{moveModalCat.name}" has {productCounts.get(moveModalCat.id) || 0} product(s).
                  Choose a destination category first.
                </p>
              </div>
              <div className="p-5">
                <label className="block text-[12px] text-[#98989F] mb-1.5">
                  Move all products to:
                </label>
                <select
                  value={targetMoveCatId}
                  onChange={(e) => setTargetMoveCatId(e.target.value)}
                  className="pos-input w-full"
                >
                  {categories
                    .filter((c) => c.id !== moveModalCat.id)
                    .map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                </select>
              </div>
              <div className="px-5 py-3.5 border-t border-white/[0.07] flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setMoveModalCat(null)}
                  className="pos-btn px-4 bg-white/[0.06] text-[#F5F5F7] hover:bg-white/[0.11] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={!targetMoveCatId}
                  onClick={() => {
                    onDeleteCustomCategory(moveModalCat, targetMoveCatId);
                    setMoveModalCat(null);
                  }}
                  className="pos-btn px-4 bg-[#FF453A] text-white hover:bg-[#FF453A]/90 font-semibold cursor-pointer"
                >
                  Move &amp; Delete
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
      {/* Quick Add New Stock Modal */}
      <AnimatePresence>
        {restockProduct && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4"
          >
            <motion.form
              initial={{ opacity: 0, scale: 0.96, y: 8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 8 }}
              transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
              onSubmit={async (e) => {
                e.preventDefault();
                setRestockError('');
                const addNum = Number(restockQty);
                if (!Number.isFinite(addNum) || addNum < 1) {
                  setRestockError('Please enter at least 1 unit to add to stock.');
                  return;
                }
                setRestockSaving(true);
                try {
                  await onAddStock(restockProduct, Math.round(addNum * 100) / 100);
                  setRestockProduct(null);
                  setRestockQty('');
                } finally {
                  setRestockSaving(false);
                }
              }}
              className="glass-modal rounded-2xl w-full max-w-[430px] overflow-hidden"
            >
              <div className="flex items-center justify-between px-5 py-4 border-b border-white/[0.07]">
                <div className="min-w-0">
                  <h3 className="text-[16px] font-semibold text-[#F5F5F7] truncate">
                    Add New Stock
                  </h3>
                  <p className="text-[12px] text-[#98989F] truncate mt-0.5">
                    {restockProduct.code} · {restockProduct.name} ({restockProduct.unit})
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setRestockProduct(null)}
                  className="p-1.5 rounded-lg text-[#98989F] hover:bg-white/[0.08] hover:text-[#F5F5F7] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-5 space-y-4">
                <div className="flex items-center justify-between text-[13px] pb-3 border-b border-white/[0.07]">
                  <span className="text-[#98989F]">Current Remaining Stock</span>
                  <span className="font-mono tabular-nums font-semibold text-[#F5F5F7]">
                    {restockProduct.stockQty === null ? '0 (Untracked)' : restockProduct.stockQty}
                  </span>
                </div>

                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                    <label className="block text-[12px] text-[#98989F]">
                      New Stock Arrived (+) * <span className="text-[#5E5E64]">· Min 1</span>
                    </label>
                    <div className="inline-flex items-center gap-1">
                      {[1, 10, 50, 100].map((preset) => (
                        <button
                          key={preset}
                          type="button"
                          onClick={() => {
                            setRestockQty(String(preset));
                            setRestockError('');
                          }}
                          className={`px-2 py-0.5 rounded-md text-[11px] font-mono tabular-nums transition-colors cursor-pointer ${
                            Number(restockQty) === preset
                              ? 'bg-[#30D158]/20 text-[#30D158] border border-[#30D158]/40'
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
                    autoFocus
                    min="1"
                    step="1"
                    value={restockQty}
                    onFocus={(e) => e.currentTarget.select()}
                    onChange={(e) => {
                      setRestockQty(e.target.value);
                      setRestockError('');
                    }}
                    placeholder="Min 1 (e.g. 1, 10, 100)"
                    className="pos-input w-full text-right font-mono tabular-nums text-[15px]"
                  />
                </div>

                <div className="flex items-center justify-between text-[13px] rounded-xl bg-white/[0.04] px-3.5 py-2.5 font-mono tabular-nums">
                  <span className="text-[#98989F]">Updated Stock Total</span>
                  <span className="text-[#30D158] font-semibold">
                    {restockProduct.stockQty ?? 0} + {Math.max(0, Number(restockQty) || 0)} ={' '}
                    {Math.round(
                      ((restockProduct.stockQty ?? 0) + Math.max(0, Number(restockQty) || 0)) * 100
                    ) / 100}
                  </span>
                </div>

                <p className="text-[11.5px] text-[#8E8E93] leading-relaxed">
                  Only the newly arrived quantity entered above is added to your current remaining
                  stock. Previously sold items stay deducted and will not be re-added.
                </p>

                {restockError && <p className="text-[12.5px] text-[#FF453A]">{restockError}</p>}
              </div>

              <div className="px-5 py-3.5 border-t border-white/[0.07] flex flex-wrap justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setRestockProduct(null)}
                  className="pos-btn px-4 bg-white/[0.06] text-[#F5F5F7] hover:bg-white/[0.11] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={restockSaving}
                  className="pos-btn px-5 bg-[#30D158] text-[#08080A] hover:bg-[#30D158]/90 font-semibold disabled:opacity-50 cursor-pointer"
                >
                  {restockSaving ? 'Adding...' : 'Add to Stock'}
                </button>
              </div>
            </motion.form>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

/* Add / Edit Category Floating Side Sheet */
export function CategorySheetModal({
  open,
  editingCategory,
  existingCategories,
  onSave,
  onClose,
}: {
  open: boolean;
  editingCategory: Category | null;
  existingCategories: Category[];
  onSave: (category: Category) => void;
  onClose: () => void;
}) {
  const [name, setName] = useState('');
  const [icon, setIcon] = useState('Pill');
  const [displayOrder, setDisplayOrder] = useState('13');
  const [isActive, setIsActive] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    if (editingCategory) {
      setName(editingCategory.name);
      setIcon(editingCategory.icon);
      setDisplayOrder(String(editingCategory.displayOrder));
      setIsActive(editingCategory.isActive);
      setError('');
    } else {
      setName('');
      setIcon('Pill');
      const maxOrder = existingCategories.reduce((m, c) => Math.max(m, c.displayOrder), 0);
      setDisplayOrder(String(maxOrder + 1));
      setIsActive(true);
      setError('');
    }
  }, [open, editingCategory, existingCategories]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const trimmed = name.trim();
    if (!trimmed) {
      setError('Category Name is required.');
      return;
    }
    const duplicate = existingCategories.find(
      (c) => c.name.toLowerCase() === trimmed.toLowerCase() && c.id !== editingCategory?.id
    );
    if (duplicate) {
      setError(`Category "${trimmed}" already exists.`);
      return;
    }

    const cat: Category = {
      id: editingCategory
        ? editingCategory.id
        : `cat-custom-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      name: trimmed,
      icon,
      displayOrder: Math.max(1, Number(displayOrder) || 1),
      isActive,
      isDefault: editingCategory ? editingCategory.isDefault : false,
    };
    onSave(cat);
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16 }}
          className="fixed inset-0 z-[60] flex justify-end bg-black/70 backdrop-blur-sm p-3 sm:p-4"
        >
          <motion.form
            initial={{ opacity: 0, x: 24 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: 24 }}
            transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
            onSubmit={handleSubmit}
            className="w-full max-w-[420px] h-full glass-modal rounded-2xl flex flex-col overflow-hidden"
          >
            <div className="flex items-center justify-between px-5 py-4 border-b border-white/[0.07]">
              <div>
                <h2 className="text-[18px] font-semibold text-[#F5F5F7]">
                  {editingCategory ? 'Edit Category' : 'Add Custom Category'}
                </h2>
                <p className="text-[12px] text-[#98989F]">
                  Organize medicines for quick lookup in POS.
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

            <div className="flex-1 overflow-y-auto p-5 space-y-5">
              <div>
                <label className="block text-[12px] text-[#98989F] mb-1.5">Category Name *</label>
                <input
                  type="text"
                  autoFocus
                  value={name}
                  onChange={(e) => {
                    setName(e.target.value);
                    setError('');
                  }}
                  placeholder="e.g. Herbal & Unani"
                  className="pos-input w-full"
                />
              </div>

              <div>
                <label className="block text-[12px] text-[#98989F] mb-2">Icon</label>
                <div className="grid grid-cols-6 gap-2">
                  {CATEGORY_ICON_KEYS.map((key) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setIcon(key)}
                      title={key}
                      className={`h-10 rounded-xl flex items-center justify-center transition-colors cursor-pointer ${
                        icon === key
                          ? 'bg-[#F5F5F7] text-[#08080A]'
                          : 'bg-white/[0.05] text-[#D1D1D6] hover:bg-white/[0.1]'
                      }`}
                    >
                      <CategoryIcon name={key} className="w-4 h-4" />
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center">
                <div>
                  <label className="block text-[12px] text-[#98989F] mb-1.5">Display Order</label>
                  <input
                    type="number"
                    min="1"
                    value={displayOrder}
                    onChange={(e) => setDisplayOrder(e.target.value)}
                    className="pos-input w-full text-right font-mono tabular-nums"
                  />
                </div>

                <div className="pt-5 flex items-center justify-between">
                  <span className="text-[13px] text-[#F5F5F7]">Active</span>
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

              {error && <p className="text-[13px] text-[#FF453A]">{error}</p>}
            </div>

            <div className="px-5 py-3.5 border-t border-white/[0.07] flex justify-end gap-2">
              <button
                type="button"
                onClick={onClose}
                className="pos-btn px-4 bg-white/[0.06] text-[#F5F5F7] hover:bg-white/[0.11] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="pos-btn px-5 bg-[#F5F5F7] text-[#08080A] hover:bg-white font-semibold cursor-pointer"
              >
                {editingCategory ? 'Update Category' : 'Save Category'}
              </button>
            </div>
          </motion.form>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
