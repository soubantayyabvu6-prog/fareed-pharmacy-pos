import React, { useState } from 'react';
import { motion } from 'motion/react';
import { ArrowRight, Eye, EyeOff, Lock, User as UserIcon } from 'lucide-react';
import { User } from '../types/pos';
import { hashPassword } from '../utils/format';

interface LoginScreenProps {
  shopName: string;
  users: User[];
  onLogin: (user: User) => void;
}

export function LoginScreen({ shopName, users, onLogin }: LoginScreenProps) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const trimmed = username.trim().toLowerCase();
    if (!trimmed || !password) {
      setError('Enter your email / username and password.');
      return;
    }
    const user = users.find((u) => u.username.toLowerCase() === trimmed && u.isActive);
    if (!user) {
      setError('Invalid email / username or inactive account.');
      return;
    }
    if (user.passwordHash !== hashPassword(password)) {
      setError('Incorrect password. Please try again.');
      return;
    }
    onLogin(user);
  };

  return (
    <div className="min-h-dvh app-ambient-canvas flex items-center justify-center p-4 sm:p-6">
      <motion.div
        initial={{ opacity: 0, y: 14, scale: 0.985 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
        className="w-full max-w-[400px] glass-modal rounded-3xl p-6 sm:p-8"
      >
        <div className="mb-8">
          <p className="text-[12px] text-[#98989F] tracking-wide mb-1.5">
            Hafizabad · Pharmacy Counter
          </p>
          <h1 className="text-[30px] font-semibold leading-tight silver-banner-text">
            {shopName}
          </h1>
          <p className="text-[13px] text-[#98989F] mt-1.5">
            Sign in to open your counter workspace.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="login-username" className="block text-[12px] text-[#98989F] mb-1.5">
              Email or Username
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
                placeholder="Enter email or username"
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
            <span>Sign In</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </form>
      </motion.div>
    </div>
  );
}
