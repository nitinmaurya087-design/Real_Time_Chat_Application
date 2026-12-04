import { useEffect, useState } from 'react';
import { X, Laptop, Smartphone, LogOut, Shield } from 'lucide-react';
import type { AuthUserDTO, DeviceDTO, PrivacyVisibility } from '@realtime/contracts';
import { api } from '../lib/api';

export function SettingsModal({
  user,
  onClose,
  onProfileUpdated,
  onLogout,
  onLogoutAll,
  onDeleteAccount,
}: {
  user: AuthUserDTO;
  onClose: () => void;
  onProfileUpdated: (user: AuthUserDTO) => void;
  onLogout: () => void;
  onLogoutAll: () => void;
  onDeleteAccount: () => void;
}) {
  const [displayName, setDisplayName] = useState(user.profile.displayName);
  const [bio, setBio] = useState(user.profile.bio ?? '');
  const [lastSeenVisibility, setLastSeenVisibility] = useState<PrivacyVisibility>(
    user.profile.lastSeenVisibility,
  );
  const [readReceiptsEnabled, setReadReceiptsEnabled] = useState(user.profile.readReceiptsEnabled);
  const [devices, setDevices] = useState<DeviceDTO[]>([]);
  const [saving, setSaving] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  useEffect(() => {
    api.getDevices().then(setDevices).catch(() => undefined);
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setStatusMsg(null);
    try {
      const updated = await api.updateProfile({
        displayName,
        bio: bio || null,
        lastSeenVisibility,
        readReceiptsEnabled,
      });
      onProfileUpdated({ ...user, profile: updated });
      setStatusMsg('Profile & privacy settings saved.');
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Save failed');
    } finally {
      setSaving(false);
    }
  };

  const handleRevokeDevice = async (id: string) => {
    await api.revokeDevice(id);
    setDevices((prev) => prev.filter((d) => d.id !== id));
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
      <div className="w-full max-w-lg max-h-[90vh] overflow-y-auto bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xl">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 dark:border-slate-800">
          <h2 className="font-semibold text-slate-900 dark:text-white">Profile, Privacy & Devices</h2>
          <button onClick={onClose} className="p-1 text-slate-500 hover:text-slate-900 dark:hover:text-white">
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSave} className="p-5 space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
              Display Name
            </label>
            <input
              type="text"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
              Bio / About
            </label>
            <input
              type="text"
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              placeholder="Available on REALTIME"
              className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white"
            />
          </div>

          <div className="pt-2 border-t border-slate-200 dark:border-slate-800 space-y-3">
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-300">
              <Shield className="w-4 h-4 text-sky-500" /> Privacy Controls
            </div>
            <div className="flex items-center justify-between">
              <span className="text-sm text-slate-700 dark:text-slate-300">Last Seen Visibility</span>
              <select
                value={lastSeenVisibility}
                onChange={(e) => setLastSeenVisibility(e.target.value as PrivacyVisibility)}
                className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white"
              >
                <option value="EVERYONE">Everyone</option>
                <option value="CONTACTS">Contacts</option>
                <option value="NOBODY">Nobody</option>
              </select>
            </div>
            <label className="flex items-center justify-between cursor-pointer">
              <span className="text-sm text-slate-700 dark:text-slate-300">Send Read Receipts</span>
              <input
                type="checkbox"
                checked={readReceiptsEnabled}
                onChange={(e) => setReadReceiptsEnabled(e.target.checked)}
                className="w-4 h-4 accent-sky-500"
              />
            </label>
          </div>

          {statusMsg && <p className="text-xs text-emerald-600 dark:text-emerald-400">{statusMsg}</p>}

          <button
            type="submit"
            disabled={saving}
            className="w-full py-2 rounded-lg bg-sky-500 hover:bg-sky-600 text-white text-sm font-medium transition"
          >
            {saving ? 'Saving...' : 'Save Changes'}
          </button>
        </form>

        <div className="px-5 pb-5 space-y-3 border-t border-slate-200 dark:border-slate-800 pt-4">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            Active Linked Devices ({devices.length})
          </h3>
          <div className="space-y-2 max-h-40 overflow-y-auto">
            {devices.map((d) => (
              <div
                key={d.id}
                className="flex items-center justify-between p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/70"
              >
                <div className="flex items-center gap-2.5">
                  {d.platform === 'ANDROID' ? (
                    <Smartphone className="w-4 h-4 text-emerald-500" />
                  ) : (
                    <Laptop className="w-4 h-4 text-sky-500" />
                  )}
                  <div>
                    <p className="text-xs font-medium text-slate-900 dark:text-white">
                      {d.deviceName} {d.isCurrent ? '(This device)' : ''}
                    </p>
                    <p className="text-[11px] text-slate-500">{d.platform}</p>
                  </div>
                </div>
                {!d.isCurrent && (
                  <button
                    onClick={() => handleRevokeDevice(d.id)}
                    className="text-xs text-red-500 hover:underline"
                  >
                    Revoke
                  </button>
                )}
              </div>
            ))}
          </div>

          <div className="flex gap-2 pt-2">
            <button
              onClick={onLogout}
              className="flex-1 flex items-center justify-center gap-1.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <LogOut className="w-3.5 h-3.5" /> Log Out
            </button>
            <button
              onClick={onLogoutAll}
              className="flex-1 py-2 rounded-lg bg-red-500/10 text-red-600 dark:text-red-400 text-xs font-medium hover:bg-red-500/20"
            >
              Log Out All Devices
            </button>
          </div>
          <button
            onClick={() => {
              if (window.confirm('Permanently delete your account? This cannot be undone.')) {
                onDeleteAccount();
              }
            }}
            className="w-full py-2 rounded-lg border border-red-300 dark:border-red-900 text-red-600 dark:text-red-400 text-xs font-medium hover:bg-red-50 dark:hover:bg-red-950/40"
          >
            Delete Account
          </button>
        </div>
      </div>
    </div>
  );
}
