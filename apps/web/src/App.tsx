import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bell,
  BellOff,
  CircleDot,
  Contact,
  MessageSquare,
  Moon,
  Phone,
  Pin,
  Plus,
  Search,
  Settings,
  ShieldAlert,
  Sun,
  Users,
  WifiOff,
  X,
} from 'lucide-react';
import type { ConversationDTO, MessageDTO, NotificationDTO } from '@realtime/contracts';
import { api, loadSession, saveSession, type StoredSession } from './lib/api';
import { createRealtimeSocket, type RealtimeSocket } from './lib/socket';
import { formatTime, getConversationDisplay } from './lib/helpers';
import { BrandLogo } from './components/BrandLogo';
import { ChatPanel } from './components/ChatPanel';
import { NewChatModal } from './components/NewChatModal';
import { SettingsModal } from './components/SettingsModal';
import { RightInfoPanel } from './components/RightInfoPanel';
import { CallModal, type ActiveCallState } from './components/CallModal';
import { StatusPage } from './components/blocks/StatusPage';
import { ContactsView } from './components/blocks/ContactsView';
import { CallsView } from './components/blocks/CallsView';

type InboxFilter = 'ALL' | 'UNREAD' | 'FAVORITES' | 'GROUPS';

export function App() {
  const [session, setSession] = useState<StoredSession | null>(() => loadSession());
  const [sessionError, setSessionError] = useState<string | null>(null);
  const [darkMode, setDarkMode] = useState(() => localStorage.getItem('rt_theme') === 'dark');
  const [connected, setConnected] = useState(false);
  const [activeTab, setActiveTab] = useState<'chats' | 'calls' | 'statuses' | 'contacts' | 'admin'>('chats');
  const [inboxFilter, setInboxFilter] = useState<InboxFilter>('ALL');

  const [conversations, setConversations] = useState<ConversationDTO[]>([]);
  const [loadingConvs, setLoadingConvs] = useState(false);
  const [activeConvId, setActiveConvId] = useState<string | null>(null);
  const [infoOpen, setInfoOpen] = useState(false);
  const [messagesByConv, setMessagesByConv] = useState<Record<string, MessageDTO[]>>({});
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [typingByConv, setTypingByConv] = useState<Record<string, string[]>>({});
  const [inboxQuery, setInboxQuery] = useState('');

  const [showNewChat, setShowNewChat] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [showNotifications, setShowNotifications] = useState(false);
  const [notifications, setNotifications] = useState<NotificationDTO[]>([]);
  const [activeCall, setActiveCall] = useState<ActiveCallState | null>(null);
  const [forwardMsg, setForwardMsg] = useState<MessageDTO | null>(null);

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
    if (session) return;
    let cancelled = false;
    setSessionError(null);
    const platformLabel = (navigator.platform || 'Web').trim().slice(0, 60) || 'Web';
    api
      .createGuestSession(`${platformLabel} Browser`)
      .then((data) => {
        if (cancelled) return;
        const next: StoredSession = {
          accessToken: data.tokens.accessToken,
          refreshToken: data.tokens.refreshToken,
          deviceId: data.tokens.deviceId,
          user: data.user,
        };
        saveSession(next);
        setSession(next);
      })
      .catch((err) => {
        if (!cancelled) {
          setSessionError(err instanceof Error ? err.message : 'Unable to initialize session');
        }
      });
    return () => {
      cancelled = true;
    };
  }, [session]);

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

    socket.on('call:signal', (sig) => {
      if (sig.signalType === 'RINGING' && sig.fromUserId !== session.user.id) {
        setActiveCall({
          callId: sig.callId,
          conversationId: sig.conversationId,
          peerName: 'Incoming Call',
          callType: sig.callType,
          direction: 'incoming',
          status: 'ringing',
        });
      }
    });

    return () => {
      cancelled = true;
      socket.disconnect();
      socketRef.current = null;
    };
  }, [session?.accessToken]);

  const selectConversation = async (convId: string) => {
    setActiveConvId(convId);
    setInfoOpen(false);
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
    if (activeTab === 'admin' && session?.user.role === 'ADMIN') {
      api.getAdminHealth().then(setAdminHealth).catch(() => undefined);
    }
  }, [activeTab, session]);

  const filteredConversations = useMemo(() => {
    if (!session) return [];
    const q = inboxQuery.trim().toLowerCase();
    return conversations.filter((c) => {
      if (inboxFilter === 'UNREAD' && c.unreadCount === 0) return false;
      if (inboxFilter === 'FAVORITES' && !c.pinnedAt) return false;
      if (inboxFilter === 'GROUPS' && c.type !== 'GROUP') return false;
      if (!q) return true;
      return getConversationDisplay(c, session.user.id).title.toLowerCase().includes(q);
    });
  }, [conversations, inboxFilter, inboxQuery, session]);

  const activeConv = conversations.find((c) => c.id === activeConvId) ?? null;
  const currentUserId = session?.user.id ?? '';

  const resetToFreshGuest = async () => {
    saveSession(null);
    setConversations([]);
    setMessagesByConv({});
    setActiveConvId(null);
    setSession(null);
  };

  const handleLogout = async () => {
    await api.logout().catch(() => undefined);
    await resetToFreshGuest();
  };

  const handleLogoutAll = async () => {
    await api.logoutAll().catch(() => undefined);
    await resetToFreshGuest();
  };

  return (
    <div className="h-screen flex flex-col bg-slate-100 dark:bg-slate-950 text-slate-900 dark:text-slate-100 overflow-hidden">
      {sessionError && (
        <div className="bg-red-600 text-white text-xs font-medium px-4 py-1.5 flex items-center justify-center gap-2 shrink-0">
          <span>{sessionError}</span>
        </div>
      )}
      {!connected && !sessionError && (
        <div className="bg-amber-500 text-white text-xs font-medium px-4 py-1.5 flex items-center justify-center gap-2 shrink-0">
          <WifiOff className="w-3.5 h-3.5" />
          Connecting to REALTIME server... Messages will sync automatically.
        </div>
      )}

      <div className="flex-1 flex overflow-hidden">
        {/* Far-Left Navigation Rail */}
        <aside className="w-16 bg-slate-50 dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800 flex flex-col items-center py-4 justify-between shrink-0">
          <div className="flex flex-col items-center gap-4">
            <button
              onClick={() => session && setShowSettings(true)}
              className="w-10 h-10 rounded-full bg-gradient-to-br from-sky-500 to-emerald-500 text-white font-bold text-xs flex items-center justify-center shadow"
              title={
                session
                  ? `${session.user.profile.displayName} (@${session.user.username})`
                  : 'Initializing session...'
              }
            >
              {(session?.user.profile.displayName ?? 'RT').slice(0, 2).toUpperCase()}
            </button>
            <button
              onClick={() => setActiveTab('chats')}
              className={`p-2.5 rounded-xl transition ${
                activeTab === 'chats'
                  ? 'bg-sky-500/15 text-sky-600 dark:text-sky-400'
                  : 'text-slate-500 hover:bg-slate-200/70 dark:hover:bg-slate-800'
              }`}
              title="Messages"
            >
              <MessageSquare className="w-5 h-5" />
            </button>
            <button
              onClick={() => setActiveTab('calls')}
              className={`p-2.5 rounded-xl transition ${
                activeTab === 'calls'
                  ? 'bg-sky-500/15 text-sky-600 dark:text-sky-400'
                  : 'text-slate-500 hover:bg-slate-200/70 dark:hover:bg-slate-800'
              }`}
              title="Calls"
            >
              <Phone className="w-5 h-5" />
            </button>
            <button
              onClick={() => setActiveTab('statuses')}
              className={`p-2.5 rounded-xl transition ${
                activeTab === 'statuses'
                  ? 'bg-sky-500/15 text-sky-600 dark:text-sky-400'
                  : 'text-slate-500 hover:bg-slate-200/70 dark:hover:bg-slate-800'
              }`}
              title="Status"
            >
              <CircleDot className="w-5 h-5" />
            </button>
            <button
              onClick={() => setActiveTab('contacts')}
              className={`p-2.5 rounded-xl transition ${
                activeTab === 'contacts'
                  ? 'bg-sky-500/15 text-sky-600 dark:text-sky-400'
                  : 'text-slate-500 hover:bg-slate-200/70 dark:hover:bg-slate-800'
              }`}
              title="Contacts"
            >
              <Contact className="w-5 h-5" />
            </button>
            {session?.user.role === 'ADMIN' && (
              <button
                onClick={() => setActiveTab('admin')}
                className={`p-2.5 rounded-xl transition ${
                  activeTab === 'admin'
                    ? 'bg-sky-500/15 text-sky-600 dark:text-sky-400'
                    : 'text-slate-500 hover:bg-slate-200/70 dark:hover:bg-slate-800'
                }`}
                title="Admin Console"
              >
                <ShieldAlert className="w-5 h-5" />
              </button>
            )}
          </div>

          <div className="flex flex-col items-center gap-3">
            <button
              onClick={() => {
                setShowNotifications((v) => !v);
                api.getNotifications().then((r) => setNotifications(r.notifications)).catch(() => undefined);
              }}
              className="p-2.5 rounded-xl text-slate-500 hover:bg-slate-200/70 dark:hover:bg-slate-800"
              title="Notifications"
            >
              <Bell className="w-5 h-5" />
            </button>
            <button
              onClick={() => setDarkMode(!darkMode)}
              className="p-2.5 rounded-xl text-slate-500 hover:bg-slate-200/70 dark:hover:bg-slate-800"
              title="Toggle theme"
            >
              {darkMode ? <Sun className="w-5 h-5" /> : <Moon className="w-5 h-5" />}
            </button>
            <button
              onClick={() => setShowSettings(true)}
              className="p-2.5 rounded-xl text-slate-500 hover:bg-slate-200/70 dark:hover:bg-slate-800"
              title="Settings"
            >
              <Settings className="w-5 h-5" />
            </button>
          </div>
        </aside>

        {activeTab === 'statuses' ? (
          <StatusPage
            currentUserId={currentUserId}
            displayName={session?.user.profile.displayName ?? 'Guest'}
          />
        ) : activeTab === 'calls' ? (
          <CallsView />
        ) : activeTab === 'contacts' ? (
          <ContactsView
            onStartChat={(conv) => {
              setConversations((prev) =>
                prev.some((c) => c.id === conv.id) ? prev : [conv, ...prev],
              );
              setActiveTab('chats');
              void selectConversation(conv.id);
            }}
          />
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
            {/* Left Chat List Sidebar */}
            <section
              className={`${
                activeConv ? 'hidden md:flex' : 'flex'
              } w-full md:w-80 lg:w-96 flex-col bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800 shrink-0`}
            >
              <div className="px-4 pt-3.5 pb-2.5 border-b border-slate-200 dark:border-slate-800 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <BrandLogo size={28} />
                    <h1 className="font-bold text-lg tracking-tight">REALTIME</h1>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      onClick={() => setShowNewChat(true)}
                      className="p-2 rounded-xl bg-sky-500 text-white hover:bg-sky-600 transition"
                      title="New chat or group"
                    >
                      <Plus className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                <div className="relative">
                  <Search className="w-4 h-4 absolute left-3 top-2.5 text-slate-400" />
                  <input
                    type="text"
                    value={inboxQuery}
                    onChange={(e) => setInboxQuery(e.target.value)}
                    placeholder="Search or start new chat..."
                    className="w-full pl-9 pr-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-sm focus:outline-none"
                  />
                </div>

                {/* Filter Tabs */}
                <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
                  {(
                    [
                      ['ALL', 'All'],
                      ['UNREAD', 'Unread'],
                      ['FAVORITES', 'Favorites'],
                      ['GROUPS', 'Groups'],
                    ] as const
                  ).map(([key, label]) => (
                    <button
                      key={key}
                      onClick={() => setInboxFilter(key)}
                      className={`px-3 py-1 rounded-full text-xs font-medium transition whitespace-nowrap ${
                        inboxFilter === key
                          ? 'bg-sky-500/15 text-sky-600 dark:text-sky-400'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-700'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex-1 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800/70">
                {loadingConvs ? (
                  <div className="p-4 space-y-3 animate-pulse">
                    {[1, 2, 3, 4].map((i) => (
                      <div key={i} className="h-14 rounded-xl bg-slate-200 dark:bg-slate-800" />
                    ))}
                  </div>
                ) : filteredConversations.length === 0 ? (
                  <div className="p-8 text-center text-sm text-slate-500">
                    {inboxFilter === 'ALL'
                      ? 'No conversations yet. Click + to start messaging.'
                      : `No ${inboxFilter.toLowerCase()} conversations.`}
                  </div>
                ) : (
                  filteredConversations.map((c) => {
                    const d = getConversationDisplay(c, currentUserId);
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
                        <div className="relative w-12 h-12 rounded-full bg-gradient-to-br from-sky-500 to-emerald-500 text-white font-semibold flex items-center justify-center shrink-0">
                          {c.type === 'GROUP' ? (
                            <Users className="w-5 h-5" />
                          ) : (
                            d.title.slice(0, 2).toUpperCase()
                          )}
                          {d.online && (
                            <span className="absolute bottom-0 right-0 w-3 h-3 bg-emerald-500 border-2 border-white dark:border-slate-900 rounded-full" />
                          )}
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center justify-between">
                            <span className="font-semibold text-sm truncate flex items-center gap-1">
                              {d.title}
                            </span>
                            {c.lastMessage && (
                              <span
                                className={`text-[11px] ${
                                  c.unreadCount > 0
                                    ? 'text-sky-600 dark:text-sky-400 font-semibold'
                                    : 'text-slate-400'
                                }`}
                              >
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
                            <div className="flex items-center gap-1.5 ml-2 shrink-0">
                              {c.mutedUntil && <BellOff className="w-3.5 h-3.5 text-slate-400" />}
                              {c.pinnedAt && <Pin className="w-3.5 h-3.5 text-sky-500" />}
                              {c.unreadCount > 0 && (
                                <span className="px-1.5 py-0.5 text-[10px] font-bold rounded-full bg-emerald-500 text-white">
                                  {c.unreadCount}
                                </span>
                              )}
                            </div>
                          </div>
                        </div>
                      </button>
                    );
                  })
                )}
              </div>
            </section>

            {/* Main Chat Area */}
            <main className={`${activeConv ? 'flex' : 'hidden md:flex'} flex-1 flex-col min-w-0`}>
              {activeConv ? (
                <ChatPanel
                  conversation={activeConv}
                  messages={messagesByConv[activeConv.id] ?? []}
                  currentUserId={currentUserId}
                  socket={socketRef.current}
                  typingUsers={typingByConv[activeConv.id] ?? []}
                  loadingMessages={loadingMessages}
                  infoOpen={infoOpen}
                  onToggleInfo={() => setInfoOpen((v) => !v)}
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
                  onStartCall={(callType) => {
                    const callId = crypto.randomUUID();
                    const peerName = getConversationDisplay(activeConv, currentUserId).title;
                    void api.createCall(activeConv.id, callType).catch(() => undefined);
                    socketRef.current?.emit('call:signal', {
                      conversationId: activeConv.id,
                      callId,
                      callType,
                      signalType: 'RINGING',
                    });
                    setActiveCall({
                      callId,
                      conversationId: activeConv.id,
                      peerName,
                      callType,
                      direction: 'outgoing',
                      status: 'ringing',
                    });
                  }}
                  onForwardMessage={(msg) => setForwardMsg(msg)}
                />
              ) : (
                <div className="flex-1 flex flex-col items-center justify-center text-center p-8 bg-slate-50 dark:bg-slate-950">
                  <div className="p-5 rounded-3xl bg-white dark:bg-slate-900 shadow-lg border border-slate-200/80 dark:border-slate-800 mb-5">
                    <BrandLogo size={64} />
                  </div>
                  <h2 className="text-2xl font-bold text-slate-800 dark:text-white tracking-tight">
                    REALTIME for Web
                  </h2>
                  <p className="text-sm text-slate-500 dark:text-slate-400 max-w-md mt-2">
                    Send and receive persistent messages across Web and Android in real time with
                    delivery receipts, media sharing, and offline sync.
                  </p>
                  <p className="mt-6 text-xs font-medium px-4 py-2 rounded-full bg-sky-500/10 text-sky-600 dark:text-sky-400">
                    Select a conversation to start messaging
                  </p>
                </div>
              )}
            </main>

            {/* Right Conversation Info Panel */}
            {activeConv && infoOpen && (
              <RightInfoPanel
                conversation={activeConv}
                messages={messagesByConv[activeConv.id] ?? []}
                currentUserId={currentUserId}
                onClose={() => setInfoOpen(false)}
                onToggleMute={async () => {
                  const updated = await api.updateConversationMeta(activeConv.id, {
                    muted: !activeConv.mutedUntil,
                  });
                  setConversations((prev) =>
                    prev.map((c) => (c.id === updated.id ? updated : c)),
                  );
                }}
                onTogglePin={async () => {
                  const updated = await api.updateConversationMeta(activeConv.id, {
                    pinned: !activeConv.pinnedAt,
                  });
                  setConversations((prev) =>
                    prev.map((c) => (c.id === updated.id ? updated : c)),
                  );
                }}
                onBlockUser={async (uid) => {
                  await api.blockUser(uid);
                  setInfoOpen(false);
                  setActiveConvId(null);
                }}
                onReportUser={async (uid) => {
                  await api.reportUser(uid, 'Reported from conversation info');
                }}
              />
            )}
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

      {showSettings && session && (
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
          onDeleteAccount={async () => {
            await api.deleteAccount().catch(() => undefined);
            await resetToFreshGuest();
            setShowSettings(false);
          }}
        />
      )}

      {showNotifications && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-200 dark:border-slate-800">
              <h3 className="font-semibold text-sm">Notifications</h3>
              <button onClick={() => setShowNotifications(false)}>
                <X className="w-4 h-4 text-slate-500" />
              </button>
            </div>
            <div className="max-h-80 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
              {notifications.length === 0 ? (
                <p className="p-6 text-center text-xs text-slate-500">No notifications yet.</p>
              ) : (
                notifications.map((n) => (
                  <button
                    key={n.id}
                    onClick={async () => {
                      await api.markNotificationRead(n.id);
                      setNotifications((prev) =>
                        prev.map((x) =>
                          x.id === n.id ? { ...x, readAt: new Date().toISOString() } : x,
                        ),
                      );
                    }}
                    className={`w-full text-left px-4 py-3 text-xs ${
                      n.readAt ? 'opacity-60' : 'bg-sky-50/50 dark:bg-sky-950/20'
                    }`}
                  >
                    <p className="font-semibold">{n.title}</p>
                    <p className="text-slate-500 mt-0.5">{n.body}</p>
                  </button>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {forwardMsg && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <div className="w-full max-w-sm bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-200 dark:border-slate-800">
              <h3 className="font-semibold text-sm">Forward message to...</h3>
              <button onClick={() => setForwardMsg(null)}>
                <X className="w-4 h-4 text-slate-500" />
              </button>
            </div>
            <div className="max-h-72 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
              {conversations.map((c) => {
                const d = getConversationDisplay(c, currentUserId);
                return (
                  <button
                    key={c.id}
                    onClick={async () => {
                      await api.sendMessageRest(c.id, {
                        clientMessageId: crypto.randomUUID(),
                        type: forwardMsg.type,
                        body: forwardMsg.body,
                        forwardedFromId: forwardMsg.id,
                      });
                      setForwardMsg(null);
                    }}
                    className="w-full text-left px-4 py-3 text-sm hover:bg-slate-50 dark:hover:bg-slate-800"
                  >
                    {d.title}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {activeCall && (
        <CallModal
          call={activeCall}
          socket={socketRef.current}
          onClose={() => setActiveCall(null)}
        />
      )}
    </div>
  );
}

export default App;
