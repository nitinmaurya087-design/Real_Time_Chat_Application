import { useState } from 'react';
import { Search, Users, X, Check } from 'lucide-react';
import type { ConversationDTO, PublicUserDTO } from '@realtime/contracts';
import { api } from '../lib/api';

export function NewChatModal({
  onClose,
  onConversationCreated,
}: {
  onClose: () => void;
  onConversationCreated: (conv: ConversationDTO) => void;
}) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<PublicUserDTO[]>([]);
  const [isGroupMode, setIsGroupMode] = useState(false);
  const [groupTitle, setGroupTitle] = useState('');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSearch = async (q: string) => {
    setQuery(q);
    if (!q.trim()) {
      setResults([]);
      return;
    }
    try {
      const res = await api.searchUsers(q);
      setResults(res.users);
    } catch {
      // Ignore search errors
    }
  };

  const startDirect = async (userId: string) => {
    setLoading(true);
    setError(null);
    try {
      const conv = await api.createDirectConversation(userId);
      onConversationCreated(conv);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to start conversation');
    } finally {
      setLoading(false);
    }
  };

  const createGroup = async () => {
    if (!groupTitle.trim() || selectedIds.length === 0) return;
    setLoading(true);
    setError(null);
    try {
      const conv = await api.createGroup({ title: groupTitle.trim(), memberIds: selectedIds });
      onConversationCreated(conv);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create group');
    } finally {
      setLoading(false);
    }
  };

  const toggleMember = (id: string) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 dark:border-slate-800">
          <h2 className="font-semibold text-slate-900 dark:text-white">
            {isGroupMode ? 'Create New Group' : 'New Conversation'}
          </h2>
          <button
            onClick={onClose}
            className="p-1 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
            aria-label="Close modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-4 space-y-3">
          <button
            type="button"
            onClick={() => setIsGroupMode(!isGroupMode)}
            className="w-full flex items-center justify-center gap-2 py-2 px-3 rounded-lg border border-sky-200 dark:border-sky-800 bg-sky-50 dark:bg-sky-950/40 text-sky-700 dark:text-sky-300 text-sm font-medium"
          >
            <Users className="w-4 h-4" />
            {isGroupMode ? 'Switch to 1-to-1 Direct Chat' : 'Create a Group Chat'}
          </button>

          {isGroupMode && (
            <input
              type="text"
              value={groupTitle}
              onChange={(e) => setGroupTitle(e.target.value)}
              placeholder="Group name (e.g., Project Team)"
              className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white"
            />
          )}

          <div className="relative">
            <Search className="w-4 h-4 absolute left-3 top-2.5 text-slate-400" />
            <input
              type="text"
              value={query}
              onChange={(e) => handleSearch(e.target.value)}
              placeholder="Search users by username or name..."
              className="w-full pl-9 pr-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white"
            />
          </div>

          {error && <p className="text-xs text-red-500">{error}</p>}

          <div className="max-h-64 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
            {results.length === 0 ? (
              <p className="text-center text-xs text-slate-500 py-6">
                {query ? 'No matching users found' : 'Type a username to search'}
              </p>
            ) : (
              results.map((u) => {
                const selected = selectedIds.includes(u.id);
                return (
                  <button
                    key={u.id}
                    type="button"
                    disabled={loading}
                    onClick={() => (isGroupMode ? toggleMember(u.id) : startDirect(u.id))}
                    className="w-full flex items-center justify-between py-2.5 px-2 hover:bg-slate-50 dark:hover:bg-slate-800/60 text-left rounded-lg"
                  >
                    <div>
                      <p className="text-sm font-medium text-slate-900 dark:text-white">
                        {u.displayName}
                      </p>
                      <p className="text-xs text-slate-500">@{u.username}</p>
                    </div>
                    {isGroupMode && selected && <Check className="w-4 h-4 text-emerald-500" />}
                  </button>
                );
              })
            )}
          </div>

          {isGroupMode && (
            <button
              type="button"
              disabled={loading || !groupTitle.trim() || selectedIds.length === 0}
              onClick={createGroup}
              className="w-full py-2.5 rounded-lg bg-gradient-to-r from-sky-500 to-emerald-500 text-white text-sm font-semibold disabled:opacity-50"
            >
              Create Group ({selectedIds.length} selected)
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
