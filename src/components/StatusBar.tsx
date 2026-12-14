import React, { useEffect, useState } from 'react';
import { Wifi, WifiOff } from 'lucide-react';
import { User } from '../types/pos';
import { formatClock12, formatPosDate } from '../utils/format';

interface StatusBarProps {
  shopName: string;
  currentUser: User;
}

export function StatusBar({ shopName, currentUser }: StatusBarProps) {
  const [now, setNow] = useState<Date>(() => new Date());
  const [online, setOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 1000);
    const onOnline = () => setOnline(true);
    const onOffline = () => setOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      clearInterval(timer);
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  return (
    <footer className="no-print px-3 sm:px-5 py-1.5 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-[11px] text-[#6E6E73] select-none shrink-0">
      <div className="flex items-center gap-2.5 min-w-0">
        <span className="text-[#98989F] font-medium truncate">{shopName}</span>
        <span aria-hidden="true">·</span>
        <span className="truncate">
          {currentUser.name} ({currentUser.role})
        </span>
      </div>

      <div className="flex items-center gap-3 shrink-0">
        <span className="flex items-center gap-1.5">
          {online ? (
            <Wifi className="w-3 h-3 text-[#30D158]" />
          ) : (
            <WifiOff className="w-3 h-3 text-[#FFD60A]" />
          )}
          <span className="hidden sm:inline">{online ? 'Offline-ready' : 'Offline Mode'}</span>
        </span>
        <span aria-hidden="true" className="hidden sm:inline">·</span>
        <span className="font-mono tabular-nums text-[#98989F]">
          {formatPosDate(now)} · {formatClock12(now)}
        </span>
      </div>
    </footer>
  );
}
