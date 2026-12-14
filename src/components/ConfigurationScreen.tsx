import React, { useEffect, useRef, useState } from 'react';
import { Download, Edit3, KeyRound, Plus, Save, Upload, UserPlus } from 'lucide-react';
import { BackupPayload, RoundingRule, Settings, User, UserRole } from '../types/pos';
import { hashPassword } from '../utils/format';

interface ConfigurationScreenProps {
  settings: Settings;
  users: User[];
  currentUserId: string;
  onSaveSettings: (settings: Settings) => void;
  onAddUser: (user: User) => Promise<void> | void;
  onUpdateUser: (user: User) => Promise<void> | void;
  onExportBackup: () => Promise<BackupPayload>;
  onImportBackup: (payload: BackupPayload) => Promise<void>;
}

export function ConfigurationScreen({
  settings,
  users,
  currentUserId,
  onSaveSettings,
  onAddUser,
  onUpdateUser,
  onExportBackup,
  onImportBackup,
}: ConfigurationScreenProps) {
  const [form, setForm] = useState<Settings>(settings);
  const [savedMsg, setSavedMsg] = useState('');

  useEffect(() => {
    setForm(settings);
  }, [settings]);

  const [newName, setNewName] = useState('');
  const [newUsername, setNewUsername] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [newRole, setNewRole] = useState<UserRole>('Cashier');
  const [userError, setUserError] = useState('');
  const [editingPasswordUserId, setEditingPasswordUserId] = useState<string | null>(null);
  const [resetPasswordValue, setResetPasswordValue] = useState('');
  const [editingAccountUserId, setEditingAccountUserId] = useState<string | null>(null);
  const [editAccountName, setEditAccountName] = useState('');
  const [editAccountUsername, setEditAccountUsername] = useState('');

  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.shopName.trim()) return;
    onSaveSettings({
      ...form,
      shopName: form.shopName.trim(),
      taxPct: Math.max(0, Math.min(100, Number(form.taxPct) || 0)),
      holdLimit: Math.max(1, Math.min(99, Number(form.holdLimit) || 18)),
      copies: Math.max(1, Math.min(10, Number(form.copies) || 1)),
    });
    setSavedMsg('Configuration saved.');
    setTimeout(() => setSavedMsg(''), 2500);
  };

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setUserError('');
    if (!newName.trim() || !newUsername.trim() || !newPassword.trim()) {
      setUserError('Name, username, and password are required.');
      return;
    }
    if (newPassword.trim().length < 4) {
      setUserError('Password must be at least 4 characters.');
      return;
    }
    const exists = users.find(
      (u) => u.username.toLowerCase() === newUsername.trim().toLowerCase()
    );
    if (exists) {
      setUserError('That username is already taken.');
      return;
    }
    const user: User = {
      id: `user-${Date.now()}`,
      code: `SP-${String(users.length + 1).padStart(2, '0')}`,
      name: newName.trim(),
      username: newUsername.trim(),
      role: newRole,
      passwordHash: hashPassword(newPassword),
      isActive: true,
    };
    await onAddUser(user);
    setNewName('');
    setNewUsername('');
    setNewPassword('');
    setNewRole('Cashier');
  };

  const handleSaveResetPassword = async (target: User) => {
    setUserError('');
    if (resetPasswordValue.trim().length < 4) {
      setUserError('New password must be at least 4 characters.');
      return;
    }
    await onUpdateUser({
      ...target,
      passwordHash: hashPassword(resetPasswordValue),
    });
    setEditingPasswordUserId(null);
    setResetPasswordValue('');
  };

  const handleSaveAccountDetails = async (target: User) => {
    setUserError('');
    const cleanName = editAccountName.trim();
    const cleanUsername = editAccountUsername.trim();
    if (!cleanName || !cleanUsername) {
      setUserError('Name and email / username are required.');
      return;
    }
    if (cleanUsername.includes(' ')) {
      setUserError('Email / username cannot contain spaces.');
      return;
    }
    const duplicate = users.find(
      (u) => u.id !== target.id && u.username.toLowerCase() === cleanUsername.toLowerCase()
    );
    if (duplicate) {
      setUserError('That email / username is already used by another account.');
      return;
    }
    await onUpdateUser({
      ...target,
      name: cleanName,
      username: cleanUsername,
    });
    setEditingAccountUserId(null);
  };

  const handleToggleUserActive = async (target: User) => {
    setUserError('');
    if (target.id === currentUserId) {
      setUserError('You cannot disable the currently signed-in account.');
      return;
    }
    if (target.isActive && target.role === 'Administrator') {
      const otherActiveAdmins = users.filter(
        (u) => u.id !== target.id && u.isActive && u.role === 'Administrator'
      );
      if (otherActiveAdmins.length === 0) {
        setUserError('At least one active Administrator account is required.');
        return;
      }
    }
    await onUpdateUser({
      ...target,
      isActive: !target.isActive,
    });
  };

  const handleExport = async () => {
    setUserError('');
    try {
      const payload = await onExportBackup();
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `fareed-pharmacy-backup-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
    } catch {
      setUserError('Could not export JSON backup.');
    }
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUserError('');
    setSavedMsg('');
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as BackupPayload;
      await onImportBackup(parsed);
      setSavedMsg('Backup restored successfully.');
    } catch {
      setUserError('Could not restore backup: invalid JSON file.');
    } finally {
      e.target.value = '';
    }
  };

  return (
    <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-5">
      <div className="max-w-[980px] mx-auto divide-y divide-white/[0.08] space-y-8">
        {/* Store Settings Section (Open canvas, zero heavy outer card) */}
        <form onSubmit={handleSave} className="pb-8 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h1 className="font-display text-[22px] font-semibold text-[#F5F5F7]">
                Store Configuration
              </h1>
              <p className="text-[13px] text-[#98989F] mt-0.5">
                Manage pharmacy identity, tax, rounding, holding limits, and thermal receipts.
              </p>
            </div>
            <button
              type="submit"
              className="pos-btn px-5 bg-[#F5F5F7] text-[#08080A] hover:bg-white font-semibold flex items-center gap-2 cursor-pointer"
            >
              <Save className="w-4 h-4" />
              <span>Save Settings</span>
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <div>
              <label className="block text-[12px] text-[#98989F] mb-1.5">Shop Name *</label>
              <input
                type="text"
                value={form.shopName}
                onChange={(e) => setForm({ ...form, shopName: e.target.value })}
                className="pos-input w-full"
              />
            </div>
            <div>
              <label className="block text-[12px] text-[#98989F] mb-1.5">Phone</label>
              <input
                type="text"
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                className="pos-input w-full"
              />
            </div>
            <div>
              <label className="block text-[12px] text-[#98989F] mb-1.5">Address</label>
              <input
                type="text"
                value={form.address}
                onChange={(e) => setForm({ ...form, address: e.target.value })}
                className="pos-input w-full"
              />
            </div>

            <div className="sm:col-span-2 lg:col-span-3">
              <label className="block text-[12px] text-[#98989F] mb-1.5">Receipt Header Text</label>
              <input
                type="text"
                value={form.headerText}
                onChange={(e) => setForm({ ...form, headerText: e.target.value })}
                className="pos-input w-full"
              />
            </div>

            <div className="sm:col-span-2 lg:col-span-3">
              <label className="block text-[12px] text-[#98989F] mb-1.5">
                Receipt Footer Text (Supports Urdu &amp; English)
              </label>
              <textarea
                rows={2}
                dir="auto"
                value={form.footerText}
                onChange={(e) => setForm({ ...form, footerText: e.target.value })}
                className="w-full rounded-xl bg-white/[0.045] border border-white/[0.08] text-[#F5F5F7] p-3 text-[13.5px] focus:outline-none focus:border-white/30 transition-colors"
              />
            </div>

            <div>
              <label className="block text-[12px] text-[#98989F] mb-1.5">Default Tax %</label>
              <input
                type="number"
                step="0.1"
                min="0"
                max="100"
                value={form.taxPct}
                onChange={(e) => setForm({ ...form, taxPct: Number(e.target.value) })}
                className="pos-input w-full text-right font-mono tabular-nums"
              />
            </div>

            <div>
              <label className="block text-[12px] text-[#98989F] mb-1.5">
                Maximum Held Receipts
              </label>
              <input
                type="number"
                min="1"
                max="99"
                value={form.holdLimit}
                onChange={(e) => setForm({ ...form, holdLimit: Number(e.target.value) })}
                className="pos-input w-full text-right font-mono tabular-nums"
              />
            </div>

            <div>
              <label className="block text-[12px] text-[#98989F] mb-1.5">Default Print Copies</label>
              <input
                type="number"
                min="1"
                max="10"
                value={form.copies}
                onChange={(e) => setForm({ ...form, copies: Number(e.target.value) })}
                className="pos-input w-full text-right font-mono tabular-nums"
              />
            </div>

            <div>
              <label className="block text-[12px] text-[#98989F] mb-1.5">Date Format</label>
              <input type="text" readOnly value={form.dateFormat} className="pos-input w-full" />
            </div>

            <div>
              <label className="block text-[12px] text-[#98989F] mb-1.5">Currency</label>
              <input type="text" readOnly value={form.currency} className="pos-input w-full" />
            </div>

            <div>
              <label className="block text-[12px] text-[#98989F] mb-1.5">Net Total Rounding</label>
              <select
                value={form.rounding}
                onChange={(e) => setForm({ ...form, rounding: e.target.value as RoundingRule })}
                className="pos-input w-full"
              >
                <option value="none">None (Exact Paisa)</option>
                <option value="nearest_1">Nearest 1 PKR</option>
                <option value="nearest_5">Nearest 5 PKR</option>
              </select>
            </div>
          </div>

          {savedMsg && <p className="text-[13px] text-[#30D158]">{savedMsg}</p>}
        </form>

        {/* Bottom Open Split: Backup & Counter Users */}
        <div className="pt-8 grid grid-cols-1 lg:grid-cols-2 gap-8">
          {/* Backup and Restore */}
          <div className="space-y-4">
            <div>
              <h2 className="font-display text-[17px] font-semibold text-[#F5F5F7]">
                Data Backup &amp; Restore
              </h2>
              <p className="text-[12.5px] text-[#98989F] mt-1">
                Products, categories, receipts, and settings are cached locally in IndexedDB and
                sync to Supabase when configured. Export a JSON backup regularly.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="button"
                onClick={handleExport}
                className="pos-btn px-4 bg-white/[0.06] hover:bg-white/[0.12] border border-white/[0.08] text-[#F5F5F7] flex items-center gap-2 cursor-pointer"
              >
                <Download className="w-4 h-4 text-[#D1D1D6]" />
                <span>Backup JSON</span>
              </button>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="pos-btn px-4 bg-white/[0.06] hover:bg-white/[0.12] border border-white/[0.08] text-[#F5F5F7] flex items-center gap-2 cursor-pointer"
              >
                <Upload className="w-4 h-4 text-[#D1D1D6]" />
                <span>Restore JSON</span>
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept="application/json"
                onChange={handleImportFile}
                className="hidden"
              />
            </div>
          </div>

          {/* Counter Users */}
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="font-display text-[17px] font-semibold text-[#F5F5F7]">POS Users</h2>
                <p className="text-[12.5px] text-[#98989F]">
                  Add cashiers or administrators for counter login.
                </p>
              </div>
              <UserPlus className="w-4 h-4 text-[#98989F]" />
            </div>

            <div className="divide-y divide-white/[0.06] max-h-64 overflow-y-auto">
              {users.map((u) => (
                <div key={u.id} className="py-2.5 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[13px]">
                    <div className="min-w-0">
                      <span className={`font-medium ${u.isActive ? 'text-[#F5F5F7]' : 'text-[#71717A] line-through'}`}>
                        {u.name}
                      </span>
                      <span className="text-[#98989F] font-mono text-[12px] ml-2">
                        ({u.username})
                      </span>
                      <span className="text-[11px] text-[#98989F] ml-2">· {u.role}</span>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          setUserError('');
                          setEditingPasswordUserId(null);
                          if (editingAccountUserId === u.id) {
                            setEditingAccountUserId(null);
                          } else {
                            setEditingAccountUserId(u.id);
                            setEditAccountName(u.name);
                            setEditAccountUsername(u.username);
                          }
                        }}
                        className="h-7 px-2.5 rounded-lg bg-white/[0.05] hover:bg-white/[0.11] text-[11.5px] text-[#D1D1D6] flex items-center gap-1 cursor-pointer"
                      >
                        <Edit3 className="w-3 h-3" />
                        <span>Edit</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setUserError('');
                          setEditingAccountUserId(null);
                          if (editingPasswordUserId === u.id) {
                            setEditingPasswordUserId(null);
                            setResetPasswordValue('');
                          } else {
                            setEditingPasswordUserId(u.id);
                            setResetPasswordValue('');
                          }
                        }}
                        className="h-7 px-2.5 rounded-lg bg-white/[0.05] hover:bg-white/[0.11] text-[11.5px] text-[#D1D1D6] flex items-center gap-1 cursor-pointer"
                      >
                        <KeyRound className="w-3 h-3" />
                        <span>Password</span>
                      </button>
                      {u.id !== currentUserId && (
                        <button
                          type="button"
                          onClick={() => handleToggleUserActive(u)}
                          className={`h-7 px-2.5 rounded-lg text-[11.5px] cursor-pointer ${
                            u.isActive
                              ? 'bg-white/[0.05] hover:bg-[#FF453A]/20 text-[#98989F] hover:text-[#FF453A]'
                              : 'bg-[#30D158]/15 hover:bg-[#30D158]/25 text-[#30D158]'
                          }`}
                        >
                          {u.isActive ? 'Disable' : 'Enable'}
                        </button>
                      )}
                    </div>
                  </div>
                  {editingAccountUserId === u.id && (
                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <input
                        type="text"
                        value={editAccountName}
                        onChange={(e) => setEditAccountName(e.target.value)}
                        placeholder="Full name"
                        className="pos-input h-8 text-[12px] flex-1 min-w-[120px]"
                      />
                      <input
                        type="text"
                        value={editAccountUsername}
                        onChange={(e) => setEditAccountUsername(e.target.value)}
                        placeholder="Email or username"
                        className="pos-input h-8 text-[12px] flex-1 min-w-[150px]"
                      />
                      <button
                        type="button"
                        onClick={() => handleSaveAccountDetails(u)}
                        className="h-8 px-3 rounded-lg bg-[#F5F5F7] text-[#08080A] text-[12px] font-semibold hover:bg-white cursor-pointer"
                      >
                        Save
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingAccountUserId(null)}
                        className="h-8 px-2.5 rounded-lg bg-white/[0.05] text-[#98989F] text-[12px] hover:text-white cursor-pointer"
                      >
                        Cancel
                      </button>
                    </div>
                  )}
                  {editingPasswordUserId === u.id && (
                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <input
                        type="password"
                        value={resetPasswordValue}
                        onChange={(e) => setResetPasswordValue(e.target.value)}
                        placeholder={`New password for ${u.username}`}
                        className="pos-input h-8 text-[12px] flex-1 min-w-[160px]"
                      />
                      <button
                        type="button"
                        onClick={() => handleSaveResetPassword(u)}
                        className="h-8 px-3 rounded-lg bg-[#F5F5F7] text-[#08080A] text-[12px] font-semibold hover:bg-white cursor-pointer"
                      >
                        Save
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingPasswordUserId(null);
                          setResetPasswordValue('');
                        }}
                        className="h-8 px-2.5 rounded-lg bg-white/[0.05] text-[#98989F] text-[12px] hover:text-white cursor-pointer"
                      >
                        Cancel
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>

            <form onSubmit={handleCreateUser} className="space-y-3 pt-3 border-t border-white/[0.07]">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <input
                  type="text"
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="Full name"
                  className="pos-input"
                />
                <input
                  type="text"
                  value={newUsername}
                  onChange={(e) => setNewUsername(e.target.value)}
                  placeholder="Email or username"
                  className="pos-input"
                />
                <input
                  type="password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Password"
                  className="pos-input"
                />
                <select
                  value={newRole}
                  onChange={(e) => setNewRole(e.target.value as UserRole)}
                  className="pos-input"
                >
                  <option value="Cashier">Cashier</option>
                  <option value="Administrator">Administrator</option>
                </select>
              </div>
              {userError && <p className="text-[12px] text-[#FF453A]">{userError}</p>}
              <button
                type="submit"
                className="pos-btn px-4 bg-[#F5F5F7] text-[#08080A] hover:bg-white font-semibold flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Add User</span>
              </button>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
}
