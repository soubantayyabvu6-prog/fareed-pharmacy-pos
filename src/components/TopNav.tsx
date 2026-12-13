import React from 'react';
import { motion } from 'motion/react';
import {
  FileText,
  FolderTree,
  LogOut,
  PackagePlus,
  ReceiptText,
  Settings as SettingsIcon,
} from 'lucide-react';
import { ActiveScreen, User } from '../types/pos';

interface TopNavProps {
  shopName: string;
  activeScreen: ActiveScreen;
  currentUser: User;
  onNavigate: (screen: ActiveScreen) => void;
  onOpenSearchReceipt: () => void;
  onOpenAddProduct: () => void;
  onLogOff: () => void;
}

export function TopNav({
  shopName,
  activeScreen,
  currentUser,
  onNavigate,
  onOpenSearchReceipt,
  onOpenAddProduct,
  onLogOff,
}: TopNavProps) {
  const isAdmin = currentUser.role === 'Administrator';

  const navItems: Array<{
    key: string;
    label: string;
    shortLabel: string;
    icon: React.ComponentType<{ className?: string }>;
    isActive: boolean;
    disabled?: boolean;
    title: string;
    onClick: () => void;
  }> = [
    {
      key: 'sale',
      label: 'Sale & Return',
      shortLabel: 'Sale',
      icon: ReceiptText,
      isActive: activeScreen === 'sale',
      title: 'Sale And Return',
      onClick: () => onNavigate('sale'),
    },
    {
      key: 'receipts',
      label: 'Receipts',
      shortLabel: 'Receipts',
      icon: FileText,
      isActive: false,
      title: 'Saved Receipts & Daily Totals (Ctrl+F)',
      onClick: onOpenSearchReceipt,
    },
    {
      key: 'add-product',
      label: 'Add Product',
      shortLabel: 'Add',
      icon: PackagePlus,
      isActive: false,
      disabled: !isAdmin,
      title: isAdmin ? 'Add Medicine Product' : 'Add Product (Administrator only)',
      onClick: () => isAdmin && onOpenAddProduct(),
    },
    {
      key: 'categories',
      label: 'Categories',
      shortLabel: 'Catalog',
      icon: FolderTree,
      isActive: activeScreen === 'categories',
      title: 'Product Categories',
      onClick: () => onNavigate('categories'),
    },
    {
      key: 'configuration',
      label: 'Configuration',
      shortLabel: 'Config',
      icon: SettingsIcon,
      isActive: activeScreen === 'configuration',
      disabled: !isAdmin,
      title: isAdmin ? 'Store Configuration' : 'Configuration (Administrator only)',
      onClick: () => isAdmin && onNavigate('configuration'),
    },
  ];

  return (
    <div className="no-print px-3 sm:px-5 pt-2.5 shrink-0 z-30">
      <header className="glass-dock rounded-2xl px-3 sm:px-4 h-[52px] flex items-center justify-between gap-3 sm:gap-6">
        {/* Zone 1: Brand Wordmark */}
        <button
          type="button"
          onClick={() => onNavigate('sale')}
          className="flex items-center gap-2 text-left shrink-0 cursor-pointer group"
        >
          <span className="font-display text-[16px] sm:text-[17px] font-semibold tracking-tight silver-banner-text whitespace-nowrap">
            {shopName}
          </span>
        </button>

        {/* Zone 2: Floating Segmented Navigation */}
        <nav
          aria-label="Primary Navigation"
          className="flex items-center gap-1 overflow-x-auto no-scrollbar py-1 min-w-0"
        >
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.key}
                type="button"
                disabled={item.disabled}
                onClick={item.onClick}
                title={item.title}
                className={`relative flex items-center gap-1.5 px-3 h-8 rounded-xl text-[12.5px] font-medium whitespace-nowrap shrink-0 transition-colors ${
                  item.disabled
                    ? 'text-[#5E5E64] cursor-not-allowed'
                    : item.isActive
                    ? 'text-[#F5F5F7] cursor-pointer'
                    : 'text-[#98989F] hover:text-[#F5F5F7] cursor-pointer'
                }`}
              >
                {item.isActive && (
                  <motion.span
                    layoutId="top-nav-active-pill"
                    transition={{ type: 'spring', stiffness: 460, damping: 36, mass: 0.75 }}
                    className="absolute inset-0 rounded-xl bg-white/[0.1] border border-white/[0.08] shadow-sm"
                  />
                )}
                <Icon className="w-3.5 h-3.5 relative z-10 shrink-0" />
                <span className="relative z-10 hidden md:inline">{item.label}</span>
                <span className="relative z-10 md:hidden">{item.shortLabel}</span>
              </button>
            );
          })}
        </nav>

        {/* Zone 3: User & Log Off */}
        <div className="flex items-center gap-3 shrink-0">
          <span className="text-[12px] text-[#98989F] hidden xl:inline whitespace-nowrap">
            {currentUser.name} · {currentUser.role}
          </span>
          <button
            type="button"
            onClick={onLogOff}
            title="Log Off"
            className="flex items-center gap-1.5 px-2.5 h-8 rounded-xl text-[12.5px] font-medium text-[#98989F] hover:text-[#F5F5F7] hover:bg-white/[0.07] whitespace-nowrap shrink-0 transition-colors cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Log Off</span>
          </button>
        </div>
      </header>
    </div>
  );
}
