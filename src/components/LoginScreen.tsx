import React, { useMemo, useState } from 'react';
import { motion } from 'motion/react';
import { ArrowRight, Eye, EyeOff, Lock, ShieldCheck, User as UserIcon } from 'lucide-react';
import { User } from '../types/pos';
import { hashPassword } from '../utils/format';

interface LoginScreenProps {
  shopName: string;
  users: User[];
  onLogin: (user: User) => void;
  onSetupAdmin: (adminUser: User) => Promise<void>;
}

export function LoginScreen({ shopName, users, onLogin, onSetupAdmin }: LoginScreenProps) {
  const defaultSeededAdmin = useMemo(
    () =>
      users.find(
        (u) =>
          u.id === 'user-admin' &&
          u.role === 'Administrator' &&
          u.username.toLowerCase() === 'admin' &&
          u.passwordHash === hashPassword('admin123')
      ) || null,
    [users]
  );

  const hasCustomAdmin = useMemo(
    () =>
      users.some(
        (u) => u.isActive && u.role === 'Administrator' && u.id !== defaultSeededAdmin?.id
      ),
    [users, defaultSeededAdmin]
  );

  const noActiveAdmin = useMemo(
    () => !users.some((u) => u.isActive && u.role === 'Administrator'),
    [users]
  );

  const canCreateInitialAdmin = noActiveAdmin || (Boolean(defaultSeededAdmin) && !hasCustomAdmin);

  const [mode, setMode] = useState<'login' | 'setup'>(() => (noActiveAdmin ? 'setup' : 'login'));
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');

  // First-time Admin setup state
  const [adminName, setAdminName] = useState('');
  const [adminUsername, setAdminUsername] = useState('');
  const [adminPassword, setAdminPassword] = useState('');
  const [adminConfirm, setAdminConfirm] = useState('');
  const [showSetupPassword, setShowSetupPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const trimmed = username.trim().toLowerCase();
    if (!trimmed || !password) {
      setError('Enter your username and password.');
      return;
    }
    const user = users.find((u) => u.username.toLowerCase() === trimmed && u.isActive);
    if (!user) {
      setError('Invalid username or inactive account.');
      return;
    }
    if (user.passwordHash !== hashPassword(password)) {
      setError('Incorrect password. Please try again.');
      return;
    }
    onLogin(user);
  };

  const handleCreateAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting || !canCreateInitialAdmin) return;
    setError('');

    const cleanName = adminName.trim();
    const cleanUsername = adminUsername.trim();
    if (!cleanName || !cleanUsername || !adminPassword) {
      setError('Name, username, and password are required.');
      return;
    }
    if (cleanUsername.includes(' ')) {
      setError('Username cannot contain spaces.');
      return;
    }
    if (adminPassword.length < 4) {
      setError('Password must be at least 4 characters.');
      return;
    }
    if (adminPassword !== adminConfirm) {
      setError('Passwords do not match.');
      return;
    }

    const conflictingUser = users.find(
      (u) =>
        u.username.toLowerCase() === cleanUsername.toLowerCase() &&
        u.id !== defaultSeededAdmin?.id
    );
    if (conflictingUser) {
      setError('That username is already used by another account.');
      return;
    }

    const adminUser: User = {
      id: defaultSeededAdmin ? defaultSeededAdmin.id : `user-admin-${Date.now()}`,
      code: defaultSeededAdmin ? defaultSeededAdmin.code : 'SP-01',
      name: cleanName,
      username: cleanUsername,
      role: 'Administrator',
      passwordHash: hashPassword(adminPassword),
      isActive: true,
    };

    setSubmitting(true);
    try {
      await onSetupAdmin(adminUser);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create administrator account.');
    } finally {
      setSubmitting(false);
    }
  };

  const activeMode = canCreateInitialAdmin ? mode : 'login';

  return (
    <div className="min-h-screen app-ambient-canvas flex items-center justify-center p-6">
      <motion.div
        initial={{ opacity: 0, y: 14, scale: 0.985 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
        className="w-full max-w-[420px] glass-modal rounded-3xl p-8"
      >
        <div className="mb-6">
          <p className="text-[12px] text-[#98989F] tracking-wide mb-1.5">
            Hafizabad · Pharmacy Counter
          </p>
          <h1 className="text-[30px] font-semibold leading-tight silver-banner-text">
            {shopName}
          </h1>
          <p className="text-[13px] text-[#98989F] mt-1.5">
            {activeMode === 'setup'
              ? 'Create your private Administrator login before going live.'
              : 'Sign in with your counter or administrator account.'}
          </p>
        </div>

        {canCreateInitialAdmin && (
          <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-white/[0.04] border border-white/[0.06] mb-5">
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setError('');
              }}
              className={`h-9 rounded-lg text-[12.5px] font-medium transition-colors cursor-pointer ${
                activeMode === 'login'
                  ? 'bg-[#F5F5F7] text-[#08080A]'
                  : 'text-[#98989F] hover:text-[#F5F5F7]'
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('setup');
                setError('');
              }}
              className={`h-9 rounded-lg text-[12.5px] font-medium transition-colors flex items-center justify-center gap-1.5 cursor-pointer ${
                activeMode === 'setup'
                  ? 'bg-[#F5F5F7] text-[#08080A]'
                  : 'text-[#98989F] hover:text-[#F5F5F7]'
              }`}
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>Create Admin Login</span>
            </button>
          </div>
        )}

        {activeMode === 'login' ? (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label htmlFor="login-username" className="block text-[12px] text-[#98989F] mb-1.5">
                Username
              </label>
              <div className="relative">
                <UserIcon className="w-4 h-4 text-[#98989F] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="login-username"
                  type="text"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  autoFocus
                  autoComplete="username"
                  className="pos-input w-full h-11 pl-10"
                  placeholder="Enter username"
                />
              </div>
            </div>

            <div>
              <label htmlFor="login-password" className="block text-[12px] text-[#98989F] mb-1.5">
                Password
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-[#98989F] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="login-password"
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  autoComplete="current-password"
                  className="pos-input w-full h-11 pl-10 pr-10"
                  placeholder="Enter password"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((s) => !s)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-[#98989F] hover:text-[#F5F5F7] cursor-pointer"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {error && (
              <motion.p
                initial={{ opacity: 0, y: -4 }}
                animate={{ opacity: 1, y: 0 }}
                className="text-[13px] text-[#FF453A] px-1"
              >
                {error}
              </motion.p>
            )}

            <button
              type="submit"
              className="pos-btn w-full h-11 bg-[#F5F5F7] text-[#08080A] hover:bg-white font-semibold mt-2 flex items-center justify-center gap-2 cursor-pointer"
            >
              <span>Open Register</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>
        ) : (
          <form onSubmit={handleCreateAdmin} className="space-y-3.5">
            <div>
              <label htmlFor="setup-admin-name" className="block text-[12px] text-[#98989F] mb-1">
                Admin Full Name
              </label>
              <input
                id="setup-admin-name"
                type="text"
                value={adminName}
                onChange={(e) => setAdminName(e.target.value)}
                autoFocus
                className="pos-input w-full h-10"
                placeholder="e.g. Fareed Ahmad"
              />
            </div>

            <div>
              <label
                htmlFor="setup-admin-username"
                className="block text-[12px] text-[#98989F] mb-1"
              >
                Admin Username
              </label>
              <input
                id="setup-admin-username"
                type="text"
                value={adminUsername}
                onChange={(e) => setAdminUsername(e.target.value)}
                autoComplete="username"
                className="pos-input w-full h-10"
                placeholder="e.g. fareed_admin"
              />
            </div>

            <div>
              <label
                htmlFor="setup-admin-password"
                className="block text-[12px] text-[#98989F] mb-1"
              >
                Password
              </label>
              <div className="relative">
                <input
                  id="setup-admin-password"
                  type={showSetupPassword ? 'text' : 'password'}
                  value={adminPassword}
                  onChange={(e) => setAdminPassword(e.target.value)}
                  autoComplete="new-password"
                  className="pos-input w-full h-10 pr-10"
                  placeholder="Minimum 4 characters"
                />
                <button
                  type="button"
                  onClick={() => setShowSetupPassword((s) => !s)}
                  aria-label={showSetupPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-[#98989F] hover:text-[#F5F5F7] cursor-pointer"
                >
                  {showSetupPassword ? (
                    <EyeOff className="w-4 h-4" />
                  ) : (
                    <Eye className="w-4 h-4" />
                  )}
                </button>
              </div>
            </div>

            <div>
              <label
                htmlFor="setup-admin-confirm"
                className="block text-[12px] text-[#98989F] mb-1"
              >
                Confirm Password
              </label>
              <input
                id="setup-admin-confirm"
                type={showSetupPassword ? 'text' : 'password'}
                value={adminConfirm}
                onChange={(e) => setAdminConfirm(e.target.value)}
                autoComplete="new-password"
                className="pos-input w-full h-10"
                placeholder="Re-enter password"
              />
            </div>

            {error && (
              <motion.p
                initial={{ opacity: 0, y: -4 }}
                animate={{ opacity: 1, y: 0 }}
                className="text-[13px] text-[#FF453A] px-1"
              >
                {error}
              </motion.p>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="pos-btn w-full h-11 bg-[#F5F5F7] text-[#08080A] hover:bg-white font-semibold mt-1 flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
            >
              <ShieldCheck className="w-4 h-4" />
              <span>{submitting ? 'Creating Admin...' : 'Create Admin & Open Register'}</span>
            </button>
          </form>
        )}
      </motion.div>
    </div>
  );
}
