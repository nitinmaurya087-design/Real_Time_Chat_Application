import { useEffect, useState } from 'react';
import { MessageSquare, Search, ShieldBan, UserMinus, UserPlus } from 'lucide-react';
import type { ConversationDTO, PublicUserDTO } from '@realtime/contracts';
import { api } from '@/lib/api';
import { Avatar } from '@/components/ui/avatar';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';

export function ContactsView({
  onStartChat,
}: {
  onStartChat: (conv: ConversationDTO) => void;
}) {
  const [contacts, setContacts] = useState<
    Array<{ userId: string; username: string; displayName: string; bio: string | null }>
  >([]);
  const [query, setQuery] = useState('');
  const [searchResults, setSearchResults] = useState<PublicUserDTO[]>([]);
  const [loading, setLoading] = useState(true);

  const loadContacts = async () => {
    setLoading(true);
    try {
      setContacts(await api.getContacts());
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadContacts();
  }, []);

  const handleSearch = async (q: string) => {
    setQuery(q);
    if (!q.trim()) {
      setSearchResults([]);
      return;
    }
    const res = await api.searchUsers(q).catch(() => ({ users: [] }));
    setSearchResults(res.users);
  };

  const openChat = async (userId: string) => {
    const conv = await api.createDirectConversation(userId);
    onStartChat(conv);
  };

  return (
    <div className="flex-1 p-6 overflow-y-auto bg-slate-50 dark:bg-slate-950">
      <div className="max-w-3xl mx-auto space-y-6">
        <div>
          <h1 className="text-xl font-bold tracking-tight">Contacts & Discovery</h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Find people by username or display name and manage your contacts.
          </p>
        </div>

        <div className="relative">
          <Search className="w-4 h-4 absolute left-3.5 top-3 text-slate-400" />
          <Input
            value={query}
            onChange={(e) => handleSearch(e.target.value)}
            placeholder="Search REALTIME users..."
            className="pl-10"
          />
        </div>

        {query.trim().length > 0 && (
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800">
            <div className="px-4 py-2.5 text-xs font-semibold text-slate-500">Search Results</div>
            {searchResults.length === 0 ? (
              <p className="p-6 text-center text-xs text-slate-400">No users found.</p>
            ) : (
              searchResults.map((u) => {
                const isContact = contacts.some((c) => c.userId === u.id);
                return (
                  <div key={u.id} className="flex items-center justify-between p-4">
                    <div className="flex items-center gap-3">
                      <Avatar name={u.displayName} online={u.online} />
                      <div>
                        <p className="text-sm font-semibold">{u.displayName}</p>
                        <p className="text-xs text-slate-500">@{u.username}</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      {!isContact && (
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={async () => {
                            await api.addContact(u.id);
                            await loadContacts();
                          }}
                        >
                          <UserPlus className="w-3.5 h-3.5" /> Add
                        </Button>
                      )}
                      <Button size="sm" onClick={() => openChat(u.id)}>
                        <MessageSquare className="w-3.5 h-3.5" /> Message
                      </Button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        )}

        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800">
          <div className="px-4 py-2.5 text-xs font-semibold text-slate-500">
            Saved Contacts ({contacts.length})
          </div>
          {loading ? (
            <p className="p-6 text-xs text-slate-400">Loading contacts...</p>
          ) : contacts.length === 0 ? (
            <p className="p-8 text-center text-xs text-slate-400">
              No saved contacts yet. Search for a user above to add them.
            </p>
          ) : (
            contacts.map((c) => (
              <div key={c.userId} className="flex items-center justify-between p-4">
                <div className="flex items-center gap-3">
                  <Avatar name={c.displayName} />
                  <div>
                    <p className="text-sm font-semibold">{c.displayName}</p>
                    <p className="text-xs text-slate-500">@{c.username}</p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <Button size="sm" onClick={() => openChat(c.userId)}>
                    <MessageSquare className="w-3.5 h-3.5" /> Chat
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={async () => {
                      await api.removeContact(c.userId);
                      await loadContacts();
                    }}
                    title="Remove contact"
                  >
                    <UserMinus className="w-3.5 h-3.5 text-slate-500" />
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={async () => {
                      await api.blockUser(c.userId);
                      await api.removeContact(c.userId);
                      await loadContacts();
                    }}
                    title="Block user"
                  >
                    <ShieldBan className="w-3.5 h-3.5 text-red-500" />
                  </Button>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
