import { useState } from 'react';
import { Eye, EyeOff, Lock, MessageSquareText, ShieldCheck, Smartphone } from 'lucide-react';
import { BrandLogo } from './BrandLogo';
import { api, saveSession, type StoredSession } from '../lib/api';
import { Button } from './ui/button';
import { Input } from './ui/input';

export function AuthView({ onAuthenticated }: { onAuthenticated: (session: StoredSession) => void }) {
  const [mode, setMode] = useState<'login' | 'register' | 'forgot' | 'reset'>('login');
  const [identifier, setIdentifier] = useState('');
  const [username, setUsername] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [resetToken, setResetToken] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfo(null);

    if (mode === 'register' && password !== confirmPassword) {
      setError('Passwords do not match');
      return;
    }

    setLoading(true);
    try {
      if (mode === 'forgot') {
        const res = await api.forgotPassword(email.trim());
        setInfo(res.message);
        setMode('reset');
        return;
      }
      if (mode === 'reset') {
        await api.resetPassword(resetToken.trim(), password);
        setInfo('Password updated. You can now sign in.');
        setMode('login');
        return;
      }

      const platformLabel = (navigator.platform || 'Web').trim().slice(0, 60) || 'Web';
      const deviceName = `${platformLabel} Browser`;
      const data =
        mode === 'login'
          ? await api.login({ identifier: identifier.trim(), password, deviceName, platform: 'WEB' })
          : await api.register({
              username: username.trim(),
              displayName: displayName.trim(),
              email: email.trim(),
              password,
              deviceName,
              platform: 'WEB',
            });

      const session: StoredSession = {
        accessToken: data.tokens.accessToken,
        refreshToken: data.tokens.refreshToken,
        deviceId: data.tokens.deviceId,
        user: data.user,
      };
      saveSession(session);
      onAuthenticated(session);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen grid lg:grid-cols-2 bg-slate-50 dark:bg-slate-950">
      {/* Left Brand Showcase */}
      <div className="hidden lg:flex flex-col justify-between p-12 bg-slate-900 text-white relative overflow-hidden">
        <div className="flex items-center gap-3 z-10">
          <BrandLogo size={40} />
          <span className="text-xl font-bold tracking-tight">REALTIME</span>
        </div>

        <div className="space-y-6 max-w-md z-10">
          <h1 className="text-4xl font-bold tracking-tight leading-tight">
            Messaging built for speed, clarity, and multi-device sync.
          </h1>
          <p className="text-slate-400 text-sm leading-relaxed">
            Connect seamlessly across your browser and Android phone with real-time delivery receipts,
            group chats, status updates, and offline recovery.
          </p>
          <div className="space-y-3 pt-2 text-sm text-slate-300">
            <div className="flex items-center gap-3">
              <MessageSquareText className="w-4 h-4 text-sky-400" />
              <span>Instant 1:1 & group messaging with persistent history</span>
            </div>
            <div className="flex items-center gap-3">
              <Smartphone className="w-4 h-4 text-emerald-400" />
              <span>Synchronized sessions across Web and Android</span>
            </div>
            <div className="flex items-center gap-3">
              <ShieldCheck className="w-4 h-4 text-sky-400" />
              <span>Argon2id authentication & rotating refresh tokens</span>
            </div>
          </div>
        </div>

        <p className="text-xs text-slate-500 z-10">
          REALTIME Messaging Platform • TLS Encrypted in Transit
        </p>
      </div>

      {/* Right Auth Form */}
      <div className="flex items-center justify-center p-6 sm:p-10">
        <div className="w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-sm p-7 sm:p-8">
          <div className="flex lg:hidden items-center gap-3 mb-6">
            <BrandLogo size={36} />
            <div>
              <h1 className="text-lg font-bold text-slate-900 dark:text-white tracking-tight">
                REALTIME
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Instant cross-device messaging
              </p>
            </div>
          </div>

          <h2 className="text-xl font-semibold text-slate-900 dark:text-white">
            {mode === 'login'
              ? 'Welcome back'
              : mode === 'register'
                ? 'Create your account'
                : mode === 'forgot'
                  ? 'Reset your password'
                  : 'Enter reset token'}
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 mb-5">
            {mode === 'login'
              ? 'Sign in to continue to your conversations.'
              : mode === 'register'
                ? 'Join REALTIME with a unique username.'
                : 'Recover access to your account.'}
          </p>

          {(mode === 'login' || mode === 'register') && (
            <div className="flex rounded-xl bg-slate-100 dark:bg-slate-800 p-1 mb-5">
              <button
                type="button"
                onClick={() => {
                  setMode('login');
                  setError(null);
                  setInfo(null);
                }}
                className={`flex-1 py-2 text-xs font-semibold rounded-lg transition ${
                  mode === 'login'
                    ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('register');
                  setError(null);
                  setInfo(null);
                }}
                className={`flex-1 py-2 text-xs font-semibold rounded-lg transition ${
                  mode === 'register'
                    ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                Create Account
              </button>
            </div>
          )}

          {error && (
            <div className="mb-4 p-3 rounded-xl bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 text-red-700 dark:text-red-300 text-xs font-medium">
              {error}
            </div>
          )}
          {info && (
            <div className="mb-4 p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 text-xs font-medium">
              {info}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-3.5">
            {mode === 'login' && (
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Username or Email
                </label>
                <Input
                  type="text"
                  required
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  placeholder="alice_01 or alice@example.com"
                />
              </div>
            )}

            {mode === 'register' && (
              <>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Full Name
                  </label>
                  <Input
                    type="text"
                    required
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder="Alice Johnson"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Username
                  </label>
                  <Input
                    type="text"
                    required
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="alice_01 (letters, numbers, _)"
                  />
                </div>
              </>
            )}

            {(mode === 'register' || mode === 'forgot') && (
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Email
                </label>
                <Input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="alice@example.com"
                />
              </div>
            )}

            {mode === 'reset' && (
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Reset Token
                </label>
                <Input
                  type="text"
                  required
                  value={resetToken}
                  onChange={(e) => setResetToken(e.target.value)}
                  placeholder="Paste reset token"
                />
              </div>
            )}

            {mode !== 'forgot' && (
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  {mode === 'reset' ? 'New Password' : 'Password'}
                </label>
                <div className="relative">
                  <Input
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={8}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Minimum 8 characters"
                    className="pr-10"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    className="absolute right-3 top-2.5 text-slate-400 hover:text-slate-600"
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>
            )}

            {mode === 'register' && (
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Confirm Password
                </label>
                <Input
                  type={showPassword ? 'text' : 'password'}
                  required
                  minLength={8}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Re-enter password"
                />
              </div>
            )}

            <Button type="submit" disabled={loading} className="w-full mt-2">
              <Lock className="w-3.5 h-3.5" />
              {loading
                ? 'Please wait...'
                : mode === 'login'
                  ? 'Sign In'
                  : mode === 'register'
                    ? 'Create Account'
                    : mode === 'forgot'
                      ? 'Send Reset Link'
                      : 'Reset Password'}
            </Button>

            {mode === 'login' ? (
              <button
                type="button"
                onClick={() => setMode('forgot')}
                className="w-full text-xs text-sky-600 dark:text-sky-400 hover:underline pt-1"
              >
                Forgot password?
              </button>
            ) : (
              (mode === 'forgot' || mode === 'reset') && (
                <button
                  type="button"
                  onClick={() => setMode('login')}
                  className="w-full text-xs text-slate-500 hover:underline pt-1"
                >
                  Back to Sign In
                </button>
              )
            )}
          </form>
        </div>
      </div>
    </div>
  );
}
