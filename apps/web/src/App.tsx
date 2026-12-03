import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bell,
  CircleDot,
  MessageSquare,
  Moon,
  Pin,
  Plus,
  Search,
  Settings,
  ShieldAlert,
  Sun,
  WifiOff,
} from 'lucide-react';
import type { ConversationDTO, MessageDTO, StatusDTO } from '@realtime/contracts';
import { api, loadSession, saveSession, type StoredSession } from './lib/api';
import { createRealtimeSocket, type RealtimeSocket } from './lib/socket';
import { formatTime, getConversationDisplay } from './lib/helpers';
import { BrandLogo } from './components/BrandLogo';
import { AuthView } from './components/AuthView';
import { ChatPanel } from './components/ChatPanel';
import { NewChatModal } from './components/NewChatModal';
import { SettingsModal } from './components/SettingsModal';

export function App() {
  const [session, setSession] = useState<StoredSession | null>(() => loadSession());
  const [darkMode, setDarkMode] = useState(() => localStorage.getItem('rt_theme') === 'dark');
  const [connected, setConnected] = useState(false);
  const [activeTab, setActiveTab] = useState<'chats' | 'statuses' | 'admin'>('chats');

  const [conversations, setConversations] = useState<ConversationDTO[]>([]);
  const [loadingConvs, setLoadingConvs] = useState(false);
  const [activeConvId, setActiveConvId] = useState<string | null>(null);
  const [messagesByConv, setMessagesByConv] = useState<Record<string, MessageDTO[]>>({});
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [typingByConv, setTypingByConv] = useState<Record<string, string[]>>({});
  const [inboxQuery, setInboxQuery] = useState('');

  const [showNewChat, setShowNewChat] = useState(false);
  const [showSettings, setShowSettings] = useState(false);

  const [statuses, setStatuses] = useState<StatusDTO[]>([]);
  const [statusCaption, setStatusCaption] = useState('');
  const [adminHealth, setAdminHealth] = useState<{
    usersCount: number;
    conversationsCount: number;
    messagesCount: number;
    openReports: number;
  } | null>(null);

  const socketRef = useRef<RealtimeSocket | null>(null);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', darkMode);
    localStorage.setItem('rt_theme', darkMode ? 'dark' : 'light');
  }, [darkMode]);

  useEffect(() => {
    if (!session) return;

    let cancelled = false;
    setLoadingConvs(true);
    api
      .getConversations()
      .then((res) => {
        if (!cancelled) setConversations(res.conversations);
      })
      .catch(() => undefined)
      .finally(() => {
        if (!cancelled) setLoadingConvs(false);
      });

    const socket = createRealtimeSocket(session.accessToken);
    socketRef.current = socket;

    socket.on('connect', () => {
      setConnected(true);
      const cursors: Record<string, number> = {};
      for (const [cid, msgs] of Object.entries(messagesByConv)) {
        const last = msgs[msgs.length - 1];
        if (last) cursors[cid] = last.sequence;
      }
      socket.emit('sync:request', { cursors });
    });

    socket.on('disconnect', () => setConnected(false));

    socket.on('message:new', (msg) => {
      if (msg.senderId !== session.user.id) {
        socket.emit('receipt:delivered', { conversationId: msg.conversationId, messageId: msg.id });
      }
      setMessagesByConv((prev) => {
        const list = prev[msg.conversationId] ?? [];
        const filtered = list.filter(
          (m) => m.id !== msg.id && m.clientMessageId !== msg.clientMessageId,
        );
        return {
          ...prev,
          [msg.conversationId]: [...filtered, msg].sort((a, b) => a.sequence - b.sequence),
        };
      });
      setConversations((prev) => {
        const idx = prev.findIndex((c) => c.id === msg.conversationId);
        if (idx === -1) {
          void api.getConversations().then((r) => setConversations(r.conversations));
          return prev;
        }
        const updated = {
          ...prev[idx],
          lastMessage: msg,
          updatedAt: msg.createdAt,
          unreadCount:
            msg.senderId === session.user.id || activeConvId === msg.conversationId
              ? prev[idx].unreadCount
              : prev[idx].unreadCount + 1,
        };
        const rest = prev.filter((_, i) => i !== idx);
        return [updated, ...rest];
      });
    });

    socket.on('message:updated', (msg) => {
      setMessagesByConv((prev) => ({
        ...prev,
        [msg.conversationId]: (prev[msg.conversationId] ?? []).map((m) =>
          m.id === msg.id ? msg : m,
        ),
      }));
    });

    socket.on('receipt:update', (r) => {
      setMessagesByConv((prev) => {
        const list = prev[r.conversationId];
        if (!list) return prev;
        return {
          ...prev,
          [r.conversationId]: list.map((m) => {
            if (r.messageId && m.id !== r.messageId) return m;
            if (r.upToSequence && m.sequence > r.upToSequence) return m;
            const others = m.receipts.filter((rc) => rc.userId !== r.userId);
            const existing = m.receipts.find((rc) => rc.userId === r.userId);
            return {
              ...m,
              receipts: [
                ...others,
                {
                  userId: r.userId,
                  deliveredAt: existing?.deliveredAt ?? r.timestamp,
                  readAt: r.status === 'READ' ? r.timestamp : (existing?.readAt ?? null),
                },
              ],
            };
          }),
        };
      });
    });

    socket.on('typing:update', (t) => {
      if (t.userId === session.user.id) return;
      setTypingByConv((prev) => {
        const current = new Set(prev[t.conversationId] ?? []);
        if (t.isTyping) current.add(t.userId);
        else current.delete(t.userId);
        return { ...prev, [t.conversationId]: Array.from(current) };
      });
    });

    socket.on('presence:update', (p) => {
      setConversations((prev) =>
        prev.map((c) => ({
          ...c,
          members: c.members.map((m) =>
            m.userId === p.userId ? { ...m, online: p.online, lastSeen: p.lastSeen } : m,
          ),
        })),
      );
    });

    socket.on('conversation:update', (conv) => {
      setConversations((prev) => {
        const exists = prev.some((c) => c.id === conv.id);
        return exists ? prev.map((c) => (c.id === conv.id ? conv : c)) : [conv, ...prev];
      });
    });

    socket.on('sync:result', (res) => {
      setConversations(res.conversations);
      setMessagesByConv((prev) => {
        const next = { ...prev };
        for (const [cid, missed] of Object.entries(res.messagesByConversation)) {
          const existing = next[cid] ?? [];
          const map = new Map(existing.map((m) => [m.id, m]));
          for (const m of missed) map.set(m.id, m);
          next[cid] = Array.from(map.values()).sort((a, b) => a.sequence - b.sequence);
        }
        return next;
      });
    });

    return () => {
      cancelled = true;
      socket.disconnect();
      socketRef.current = null;
    };
  }, [session?.accessToken]);

  const selectConversation = async (convId: string) => {
    setActiveConvId(convId);
    setConversations((prev) =>
      prev.map((c) => (c.id === convId ? { ...c, unreadCount: 0 } : c)),
    );
    if (!messagesByConv[convId]) {
      setLoadingMessages(true);
      try {
        const res = await api.getMessages(convId);
        setMessagesByConv((prev) => ({ ...prev, [convId]: res.messages }));
      } finally {
        setLoadingMessages(false);
      }
    }
  };

  useEffect(() => {
    if (activeTab === 'statuses' && session) {
      api.getStatuses().then(setStatuses).catch(() => undefined);
    }
    if (activeTab === 'admin' && session?.user.role === 'ADMIN') {
      api.getAdminHealth().then(setAdminHealth).catch(() => undefined);
    }
  }, [activeTab, session]);

  const filteredConversations = useMemo(() => {
    if (!session) return [];
    const q = inboxQuery.trim().toLowerCase();
    if (!q) return conversations;
    return conversations.filter((c) =>
      getConversationDisplay(c, session.user.id).title.toLowerCase().includes(q),
    );
  }, [conversations, inboxQuery, session]);

  if (!session) {
    return <AuthView onAuthenticated={setSession} />;
  }

  const activeConv = conversations.find((c) => c.id === activeConvId) ?? null;

  const handleLogout = async () => {
    await api.logout().catch(() => undefined);
    saveSession(null);
    setSession(null);
  };

  const handleLogoutAll = async () => {
    await api.logoutAll().catch(() => undefined);
    saveSession(null);
    setSession(null);
  };

  return (
    <div className="h-screen flex flex-col bg-slate-100 dark:bg-slate-950 text-slate-900 dark:text-slate-100 overflow-hidden">
      {!connected && (
        <div className="bg-amber-500 text-white text-xs font-medium px-4 py-1.5 flex items-center justify-center gap-2">
          <WifiOff className="w-3.5 h-3.5" />
          Reconnecting to REALTIME server... Messages will sync automatically.
        </div>
      )}

      <div className="flex-1 flex overflow-hidden">
        {/* Navigation Rail */}
        <aside className="w-16 bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800 flex flex-col items-center py-4 justify-between shrink-0">
          <div className="flex flex-col items-center gap-5">
            <BrandLogo size={34} />
            <button
              onClick={() => setActiveTab('chats')}
              className={`p-2.5 rounded-xl transition ${
                activeTab === 'chats'
                  ? 'bg-sky-500/15 text-sky-500'
                  : 'text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
              title="Chats"
            >
              <MessageSquare className="w-5 h-5" />
            </button>
            <button
              onClick={() => setActiveTab('statuses')}
              className={`p-2.5 rounded-xl transition ${
                activeTab === 'statuses'
                  ? 'bg-sky-500/15 text-sky-500'
                  : 'text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
              title="Statuses"
            >
              <CircleDot className="w-5 h-5" />
            </button>
            {session.user.role === 'ADMIN' && (
              <button
                onClick={() => setActiveTab('admin')}
                className={`p-2.5 rounded-xl transition ${
                  activeTab === 'admin'
                    ? 'bg-sky-500/15 text-sky-500'
                    : 'text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
                title="Admin Console"
              >
                <ShieldAlert className="w-5 h-5" />
              </button>
            )}
          </div>

          <div className="flex flex-col items-center gap-3">
            <button
              onClick={() => setDarkMode(!darkMode)}
              className="p-2.5 rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
              title="Toggle theme"
            >
              {darkMode ? <Sun className="w-5 h-5" /> : <Moon className="w-5 h-5" />}
            </button>
            <button
              onClick={() => setShowSettings(true)}
              className="p-2.5 rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
              title="Settings"
            >
              <Settings className="w-5 h-5" />
            </button>
          </div>
        </aside>

        {activeTab === 'statuses' ? (
          <main className="flex-1 p-6 overflow-y-auto">
            <div className="max-w-2xl mx-auto space-y-6">
              <h2 className="text-lg font-bold">24-Hour Status Updates</h2>
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (!statusCaption.trim()) return;
                  await api.createStatus({ caption: statusCaption.trim() });
                  setStatusCaption('');
                  setStatuses(await api.getStatuses());
                }}
                className="flex gap-2"
              >
                <input
                  type="text"
                  value={statusCaption}
                  onChange={(e) => setStatusCaption(e.target.value)}
                  placeholder="Share a 24-hour status update..."
                  className="flex-1 px-4 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-sm"
                />
                <button
                  type="submit"
                  className="px-4 py-2.5 rounded-xl bg-sky-500 text-white text-sm font-medium"
                >
                  Post
                </button>
              </form>
              <div className="grid gap-3">
                {statuses.map((s) => (
                  <div
                    key={s.id}
                    className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800"
                  >
                    <div className="flex justify-between items-center mb-1">
                      <span className="font-semibold text-sm">{s.displayName}</span>
                      <span className="text-xs text-slate-400">{formatTime(s.createdAt)}</span>
                    </div>
                    <p className="text-sm text-slate-700 dark:text-slate-300">{s.caption}</p>
                  </div>
                ))}
              </div>
            </div>
          </main>
        ) : activeTab === 'admin' ? (
          <main className="flex-1 p-6 overflow-y-auto">
            <div className="max-w-3xl mx-auto space-y-4">
              <h2 className="text-lg font-bold">Admin Operations Console</h2>
              {adminHealth && (
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                  <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                    <p className="text-xs text-slate-500">Users</p>
                    <p className="text-2xl font-bold">{adminHealth.usersCount}</p>
                  </div>
                  <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                    <p className="text-xs text-slate-500">Conversations</p>
                    <p className="text-2xl font-bold">{adminHealth.conversationsCount}</p>
                  </div>
                  <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                    <p className="text-xs text-slate-500">Messages</p>
                    <p className="text-2xl font-bold">{adminHealth.messagesCount}</p>
                  </div>
                  <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                    <p className="text-xs text-slate-500">Open Reports</p>
                    <p className="text-2xl font-bold">{adminHealth.openReports}</p>
                  </div>
                </div>
              )}
            </div>
          </main>
        ) : (
          <>
            {/* Inbox Sidebar */}
            <section
              className={`${
                activeConv ? 'hidden md:flex' : 'flex'
              } w-full md:w-80 lg:w-96 flex-col bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800`}
            >
              <div className="p-4 border-b border-slate-200 dark:border-slate-800 space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <h1 className="font-bold text-lg tracking-tight">Chats</h1>
                    <p className="text-xs text-slate-500">@{session.user.username}</p>
                  </div>
                  <button
                    onClick={() => setShowNewChat(true)}
                    className="p-2 rounded-xl bg-sky-500 text-white hover:bg-sky-600 transition"
                    title="New chat or group"
                  >
                    <Plus className="w-4 h-4" />
                  </button>
                </div>

                <div className="relative">
                  <Search className="w-4 h-4 absolute left-3 top-2.5 text-slate-400" />
                  <input
                    type="text"
                    value={inboxQuery}
                    onChange={(e) => setInboxQuery(e.target.value)}
                    placeholder="Search conversations..."
                    className="w-full pl-9 pr-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-sm focus:outline-none"
                  />
                </div>
              </div>

              <div className="flex-1 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800/70">
                {loadingConvs ? (
                  <div className="p-4 space-y-3 animate-pulse">
                    {[1, 2, 3].map((i) => (
                      <div key={i} className="h-14 rounded-xl bg-slate-200 dark:bg-slate-800" />
                    ))}
                  </div>
                ) : filteredConversations.length === 0 ? (
                  <div className="p-8 text-center text-sm text-slate-500">
                    No conversations yet. Click <strong>+</strong> to start messaging.
                  </div>
                ) : (
                  filteredConversations.map((c) => {
                    const d = getConversationDisplay(c, session.user.id);
                    const isActive = c.id === activeConvId;
                    return (
                      <button
                        key={c.id}
                        onClick={() => selectConversation(c.id)}
                        className={`w-full flex items-center gap-3 px-4 py-3 text-left transition ${
                          isActive
                            ? 'bg-sky-50 dark:bg-sky-950/40'
                            : 'hover:bg-slate-50 dark:hover:bg-slate-800/50'
                        }`}
                      >
                        <div className="relative w-11 h-11 rounded-full bg-gradient-to-br from-sky-500 to-emerald-500 text-white font-semibold flex items-center justify-center shrink-0">
                          {d.title.slice(0, 2).toUpperCase()}
                          {d.online && (
                            <span className="absolute bottom-0 right-0 w-3 h-3 bg-emerald-500 border-2 border-white dark:border-slate-900 rounded-full" />
                          )}
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center justify-between">
                            <span className="font-semibold text-sm truncate flex items-center gap-1">
                              {c.pinnedAt && <Pin className="w-3 h-3 text-sky-500" />}
                              {d.title}
                            </span>
                            {c.lastMessage && (
                              <span className="text-[11px] text-slate-400">
                                {formatTime(c.lastMessage.createdAt)}
                              </span>
                            )}
                          </div>
                          <div className="flex items-center justify-between mt-0.5">
                            <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                              {c.lastMessage
                                ? c.lastMessage.deletedForEveryoneAt
                                  ? 'Message deleted'
                                  : c.lastMessage.body ?? 'Attachment'
                                : 'No messages yet'}
                            </p>
                            {c.unreadCount > 0 && (
                              <span className="ml-2 px-1.5 py-0.5 text-[10px] font-bold rounded-full bg-sky-500 text-white">
                                {c.unreadCount}
                              </span>
                            )}
                          </div>
                        </div>
                      </button>
                    );
                  })
                )}
              </div>
            </section>

            {/* Active Chat Panel */}
            <main className={`${activeConv ? 'flex' : 'hidden md:flex'} flex-1 flex-col`}>
              {activeConv ? (
                <ChatPanel
                  conversation={activeConv}
                  messages={messagesByConv[activeConv.id] ?? []}
                  currentUserId={session.user.id}
                  socket={socketRef.current}
                  typingUsers={typingByConv[activeConv.id] ?? []}
                  loadingMessages={loadingMessages}
                  onBack={() => setActiveConvId(null)}
                  onOptimisticSend={(msg) =>
                    setMessagesByConv((prev) => ({
                      ...prev,
                      [msg.conversationId]: [...(prev[msg.conversationId] ?? []), msg],
                    }))
                  }
                  onMessageUpdated={(msg) =>
                    setMessagesByConv((prev) => ({
                      ...prev,
                      [msg.conversationId]: (prev[msg.conversationId] ?? []).map((m) =>
                        m.id === msg.id ? msg : m,
                      ),
                    }))
                  }
                  onBlockUser={async (uid) => {
                    await api.blockUser(uid);
                    setActiveConvId(null);
                  }}
                />
              ) : (
                <div className="flex-1 flex flex-col items-center justify-center text-center p-8 text-slate-400">
                  <BrandLogo size={56} />
                  <h2 className="mt-4 text-lg font-semibold text-slate-700 dark:text-slate-200">
                    Welcome to REALTIME
                  </h2>
                  <p className="text-sm max-w-sm mt-1">
                    Select a conversation from the inbox or start a new chat to begin messaging in real time.
                  </p>
                </div>
              )}
            </main>
          </>
        )}
      </div>

      {showNewChat && (
        <NewChatModal
          onClose={() => setShowNewChat(false)}
          onConversationCreated={(conv) => {
            setConversations((prev) =>
              prev.some((c) => c.id === conv.id) ? prev : [conv, ...prev],
            );
            void selectConversation(conv.id);
          }}
        />
      )}

      {showSettings && (
        <SettingsModal
          user={session.user}
          onClose={() => setShowSettings(false)}
          onProfileUpdated={(updatedUser) => {
            const next = { ...session, user: updatedUser };
            saveSession(next);
            setSession(next);
          }}
          onLogout={handleLogout}
          onLogoutAll={handleLogoutAll}
        />
      )}
    </div>
  );
}

export default App;
