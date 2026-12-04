import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  BackHandler,
  FlatList,
  KeyboardAvoidingView,
  Platform,
  SafeAreaView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
  useColorScheme,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { io, type Socket } from 'socket.io-client';
import type {
  ClientToServerEvents,
  ConversationDTO,
  DeviceDTO,
  MessageDTO,
  PublicUserDTO,
  ServerToClientEvents,
  StatusDTO,
} from '@realtime/contracts';
import {
  SOCKET_URL,
  loadMobileSession,
  mobileApi,
  saveMobileSession,
  type MobileSession,
} from './api';

type MobileSocket = Socket<ServerToClientEvents, ClientToServerEvents>;

function formatShortTime(iso: string) {
  return new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

export default function App() {
  const systemScheme = useColorScheme();
  const [darkMode, setDarkMode] = useState(systemScheme === 'dark');
  const [session, setSession] = useState<MobileSession | null>(null);
  const [booting, setBooting] = useState(true);
  const [authMode, setAuthMode] = useState<'login' | 'register'>('login');
  const [identifier, setIdentifier] = useState('');
  const [username, setUsername] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);

  const [connected, setConnected] = useState(false);
  const [mainTab, setMainTab] = useState<'chats' | 'status' | 'calls'>('chats');
  const [statuses, setStatuses] = useState<StatusDTO[]>([]);
  const [statusCaption, setStatusCaption] = useState('');
  const [viewingStatus, setViewingStatus] = useState<StatusDTO | null>(null);
  const [calls, setCalls] = useState<
    Array<{ id: string; callType: 'VOICE' | 'VIDEO'; status: string; startedAt: string }>
  >([]);
  const [conversations, setConversations] = useState<ConversationDTO[]>([]);
  const [filter, setFilter] = useState<'ALL' | 'UNREAD' | 'GROUPS'>('ALL');
  const [activeConv, setActiveConv] = useState<ConversationDTO | null>(null);
  const [showSettings, setShowSettings] = useState(false);
  const [devices, setDevices] = useState<DeviceDTO[]>([]);
  const [messages, setMessages] = useState<MessageDTO[]>([]);
  const [draft, setDraft] = useState('');
  const [replyTo, setReplyTo] = useState<MessageDTO | null>(null);
  const [selectedMsg, setSelectedMsg] = useState<MessageDTO | null>(null);
  const [editingMsg, setEditingMsg] = useState<MessageDTO | null>(null);
  const [showNewGroup, setShowNewGroup] = useState(false);
  const [groupTitle, setGroupTitle] = useState('');
  const [groupMemberIds, setGroupMemberIds] = useState<string[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<PublicUserDTO[]>([]);
  const [typing, setTyping] = useState(false);

  const socketRef = useRef<MobileSocket | null>(null);

  const theme = useMemo(
    () => ({
      bg: darkMode ? '#0B141A' : '#F8FAFC',
      card: darkMode ? '#111B21' : '#FFFFFF',
      chatBg: darkMode ? '#0B141A' : '#EFEAE2',
      bubbleMine: darkMode ? '#005C4B' : '#D9FDD3',
      bubbleTheirs: darkMode ? '#202C33' : '#FFFFFF',
      text: darkMode ? '#E9EDEF' : '#0F172A',
      subtext: darkMode ? '#8696A0' : '#64748B',
      border: darkMode ? '#222E35' : '#E2E8F0',
      inputBg: darkMode ? '#2A3942' : '#F1F5F9',
    }),
    [darkMode],
  );

  useEffect(() => {
    loadMobileSession()
      .then(async (s) => {
        if (s) {
          setSession(s);
          return;
        }
        const res = await mobileApi.createGuestSession(`Android (${Platform.OS})`).catch(() => null);
        if (res) {
          const guest: MobileSession = {
            accessToken: res.tokens.accessToken,
            refreshToken: res.tokens.refreshToken,
            deviceId: res.tokens.deviceId,
            user: res.user,
          };
          await saveMobileSession(guest);
          setSession(guest);
        }
      })
      .finally(() => setBooting(false));
  }, []);

  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (showSettings) {
        setShowSettings(false);
        return true;
      }
      if (activeConv) {
        setActiveConv(null);
        return true;
      }
      return false;
    });
    return () => sub.remove();
  }, [activeConv, showSettings]);

  useEffect(() => {
    if (!session) return;

    mobileApi
      .getConversations()
      .then((res) => setConversations(res.conversations))
      .catch(() => undefined);

    const socket: MobileSocket = io(SOCKET_URL, {
      auth: { token: session.accessToken },
      transports: ['websocket', 'polling'],
    });
    socketRef.current = socket;

    socket.on('connect', () => {
      setConnected(true);
      socket.emit('sync:request', { cursors: {} });
    });
    socket.on('disconnect', () => setConnected(false));

    socket.on('message:new', (msg) => {
      if (msg.senderId !== session.user.id) {
        socket.emit('receipt:delivered', { conversationId: msg.conversationId, messageId: msg.id });
      }
      setMessages((prev) => {
        if (activeConv?.id !== msg.conversationId) return prev;
        const filtered = prev.filter(
          (m) => m.id !== msg.id && m.clientMessageId !== msg.clientMessageId,
        );
        return [...filtered, msg].sort((a, b) => a.sequence - b.sequence);
      });
      mobileApi
        .getConversations()
        .then((r) => setConversations(r.conversations))
        .catch(() => undefined);
    });

    socket.on('typing:update', (t) => {
      if (t.userId !== session.user.id && t.conversationId === activeConv?.id) {
        setTyping(t.isTyping);
      }
    });

    socket.on('sync:result', (res) => {
      setConversations(res.conversations);
    });

    return () => {
      socket.disconnect();
      socketRef.current = null;
    };
  }, [session?.accessToken, activeConv?.id]);

  const handleAuth = async () => {
    setAuthError(null);
    try {
      const deviceName = `Android (${Platform.OS})`;
      const res =
        authMode === 'login'
          ? await mobileApi.login({ identifier, password, deviceName, platform: 'ANDROID' })
          : await mobileApi.register({
              username,
              displayName,
              email,
              password,
              deviceName,
              platform: 'ANDROID',
            });

      const nextSession: MobileSession = {
        accessToken: res.tokens.accessToken,
        refreshToken: res.tokens.refreshToken,
        deviceId: res.tokens.deviceId,
        user: res.user,
      };
      await saveMobileSession(nextSession);
      setSession(nextSession);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Authentication failed');
    }
  };

  const openConversation = async (conv: ConversationDTO) => {
    setActiveConv(conv);
    setTyping(false);
    setReplyTo(null);
    const res = await mobileApi.getMessages(conv.id);
    setMessages(res.messages);
    const lastSeq = res.messages[res.messages.length - 1]?.sequence ?? 0;
    if (lastSeq > 0) {
      socketRef.current?.emit('receipt:read', { conversationId: conv.id, upToSequence: lastSeq });
    }
  };

  const sendMessage = async () => {
    if (!activeConv || !draft.trim() || !session) return;
    if (editingMsg) {
      const updated = await mobileApi.editMessage(editingMsg.id, draft.trim()).catch(() => null);
      if (updated) {
        setMessages((prev) => prev.map((m) => (m.id === updated.id ? updated : m)));
      }
      setEditingMsg(null);
      setDraft('');
      return;
    }
    const clientMessageId = `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
    const body = draft.trim();
    const currentReply = replyTo;
    setDraft('');
    setReplyTo(null);

    setMessages((prev) => [
      ...prev,
      {
        id: `temp-${clientMessageId}`,
        conversationId: activeConv.id,
        senderId: session.user.id,
        clientMessageId,
        type: 'TEXT',
        body,
        replyToId: currentReply?.id ?? null,
        replyTo: currentReply
          ? { id: currentReply.id, senderId: currentReply.senderId, type: currentReply.type, body: currentReply.body }
          : null,
        forwardedFromId: null,
        sequence: (prev[prev.length - 1]?.sequence ?? 0) + 1,
        editedAt: null,
        deletedForEveryoneAt: null,
        createdAt: new Date().toISOString(),
        attachments: [],
        reactions: [],
        receipts: [],
      },
    ]);

    socketRef.current?.emit('message:send', {
      conversationId: activeConv.id,
      clientMessageId,
      type: 'TEXT',
      body,
      replyToId: currentReply?.id ?? null,
    });
  };

  const handleSearch = async (q: string) => {
    setSearchQuery(q);
    if (!q.trim()) {
      setSearchResults([]);
      return;
    }
    const res = await mobileApi.searchUsers(q).catch(() => ({ users: [] }));
    setSearchResults(res.users);
  };

  const filteredConversations = useMemo(() => {
    return conversations.filter((c) => {
      if (filter === 'UNREAD' && c.unreadCount === 0) return false;
      if (filter === 'GROUPS' && c.type !== 'GROUP') return false;
      return true;
    });
  }, [conversations, filter]);

  if (booting) {
    return (
      <SafeAreaView style={[styles.center, { backgroundColor: theme.bg }]}>
        <ActivityIndicator size="large" color="#0EA5E9" />
      </SafeAreaView>
    );
  }

  if (!session) {
    return (
      <SafeAreaView style={[styles.container, { backgroundColor: theme.bg }]}>
        <StatusBar style={darkMode ? 'light' : 'dark'} />
        <View style={styles.authBox}>
          <Text style={styles.brand}>REALTIME</Text>
          <Text style={[styles.subtitle, { color: theme.subtext }]}>
            Fast, reliable cross-device messaging
          </Text>

          <View style={[styles.toggleRow, { backgroundColor: theme.inputBg }]}>
            <TouchableOpacity
              onPress={() => setAuthMode('login')}
              style={[styles.toggleBtn, authMode === 'login' && { backgroundColor: theme.card }]}
            >
              <Text style={[styles.toggleText, { color: theme.text }]}>Sign In</Text>
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() => setAuthMode('register')}
              style={[styles.toggleBtn, authMode === 'register' && { backgroundColor: theme.card }]}
            >
              <Text style={[styles.toggleText, { color: theme.text }]}>Register</Text>
            </TouchableOpacity>
          </View>

          {authError && <Text style={styles.errorText}>{authError}</Text>}

          {authMode === 'login' ? (
            <TextInput
              style={[styles.input, { backgroundColor: theme.card, borderColor: theme.border, color: theme.text }]}
              placeholder="Username or email"
              placeholderTextColor={theme.subtext}
              autoCapitalize="none"
              value={identifier}
              onChangeText={setIdentifier}
            />
          ) : (
            <>
              <TextInput
                style={[styles.input, { backgroundColor: theme.card, borderColor: theme.border, color: theme.text }]}
                placeholder="Username"
                placeholderTextColor={theme.subtext}
                autoCapitalize="none"
                value={username}
                onChangeText={setUsername}
              />
              <TextInput
                style={[styles.input, { backgroundColor: theme.card, borderColor: theme.border, color: theme.text }]}
                placeholder="Display Name"
                placeholderTextColor={theme.subtext}
                value={displayName}
                onChangeText={setDisplayName}
              />
              <TextInput
                style={[styles.input, { backgroundColor: theme.card, borderColor: theme.border, color: theme.text }]}
                placeholder="Email"
                placeholderTextColor={theme.subtext}
                autoCapitalize="none"
                keyboardType="email-address"
                value={email}
                onChangeText={setEmail}
              />
            </>
          )}

          <TextInput
            style={[styles.input, { backgroundColor: theme.card, borderColor: theme.border, color: theme.text }]}
            placeholder="Password (min 8 chars)"
            placeholderTextColor={theme.subtext}
            secureTextEntry
            value={password}
            onChangeText={setPassword}
          />

          <TouchableOpacity style={styles.primaryBtn} onPress={handleAuth}>
            <Text style={styles.primaryBtnText}>
              {authMode === 'login' ? 'Sign In' : 'Create Account'}
            </Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  if (showSettings) {
    return (
      <SafeAreaView style={[styles.container, { backgroundColor: theme.bg }]}>
        <StatusBar style={darkMode ? 'light' : 'dark'} />
        <View style={[styles.header, { backgroundColor: theme.card, borderBottomColor: theme.border }]}>
          <TouchableOpacity onPress={() => setShowSettings(false)} style={styles.backBtn}>
            <Text style={styles.backText}>← Back</Text>
          </TouchableOpacity>
          <Text style={[styles.headerTitle, { color: theme.text }]}>Settings</Text>
          <View style={{ width: 48 }} />
        </View>

        <View style={{ padding: 16, gap: 14 }}>
          <View style={[styles.cardBox, { backgroundColor: theme.card, borderColor: theme.border }]}>
            <Text style={[styles.convTitle, { color: theme.text }]}>
              {session.user.profile.displayName}
            </Text>
            <Text style={{ color: theme.subtext, fontSize: 13 }}>@{session.user.username}</Text>
          </View>

          <TouchableOpacity
            onPress={() => setDarkMode(!darkMode)}
            style={[styles.cardBox, { backgroundColor: theme.card, borderColor: theme.border }]}
          >
            <Text style={[styles.convTitle, { color: theme.text }]}>
              Theme: {darkMode ? 'Dark Mode' : 'Light Mode'} (Tap to switch)
            </Text>
          </TouchableOpacity>

          <View style={[styles.cardBox, { backgroundColor: theme.card, borderColor: theme.border }]}>
            <Text style={[styles.convTitle, { color: theme.text, marginBottom: 8 }]}>
              Linked Devices ({devices.length})
            </Text>
            {devices.map((d) => (
              <Text key={d.id} style={{ color: theme.subtext, fontSize: 12, marginBottom: 4 }}>
                • {d.deviceName} ({d.platform}) {d.isCurrent ? '(This device)' : ''}
              </Text>
            ))}
          </View>

          <TouchableOpacity
            style={[styles.primaryBtn, { backgroundColor: '#EF4444' }]}
            onPress={async () => {
              await mobileApi.logout().catch(() => undefined);
              await saveMobileSession(null);
              setShowSettings(false);
              setSession(null);
            }}
          >
            <Text style={styles.primaryBtnText}>Log Out</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  if (activeConv) {
    const other = activeConv.members.find((m) => m.userId !== session.user.id);
    const title = activeConv.type === 'GROUP' ? (activeConv.title ?? 'Group') : (other?.displayName ?? 'Chat');

    return (
      <SafeAreaView style={[styles.container, { backgroundColor: theme.chatBg }]}>
        <StatusBar style={darkMode ? 'light' : 'dark'} />
        <View style={[styles.header, { backgroundColor: theme.card, borderBottomColor: theme.border }]}>
          <TouchableOpacity onPress={() => setActiveConv(null)} style={styles.backBtn}>
            <Text style={styles.backText}>←</Text>
          </TouchableOpacity>
          <View style={styles.avatarSmall}>
            <Text style={styles.avatarText}>{title.slice(0, 2).toUpperCase()}</Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={[styles.headerTitle, { color: theme.text }]} numberOfLines={1}>
              {title}
            </Text>
            <Text style={[styles.headerSub, { color: typing ? '#10B981' : theme.subtext }]}>
              {typing ? 'typing...' : connected ? (other?.online ? 'Online' : 'Connected') : 'Reconnecting...'}
            </Text>
          </View>
        </View>

        <KeyboardAvoidingView
          style={{ flex: 1 }}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <FlatList
            data={messages}
            keyExtractor={(item) => item.id}
            contentContainerStyle={{ padding: 12 }}
            renderItem={({ item }) => {
              const mine = item.senderId === session.user.id;
              const isRead = mine && item.receipts.some((r) => r.userId !== session.user.id && r.readAt);
              const isDelivered =
                mine && item.receipts.some((r) => r.userId !== session.user.id && r.deliveredAt);

              return (
                <TouchableOpacity
                  onLongPress={() => setSelectedMsg(item)}
                  activeOpacity={0.85}
                  style={[
                    styles.bubble,
                    { backgroundColor: mine ? theme.bubbleMine : theme.bubbleTheirs },
                    mine ? styles.bubbleMineAlign : styles.bubbleTheirsAlign,
                  ]}
                >
                  {item.replyTo && (
                    <View style={styles.replyBox}>
                      <Text style={{ fontSize: 11, color: theme.subtext }} numberOfLines={1}>
                        {item.replyTo.body ?? 'Attachment'}
                      </Text>
                    </View>
                  )}
                  <Text style={{ color: theme.text, fontSize: 15 }}>
                    {item.deletedForEveryoneAt ? 'This message was deleted' : (item.body ?? 'Attachment')}
                  </Text>
                  <View style={styles.metaRow}>
                    {item.reactions.length > 0 && (
                      <Text style={{ fontSize: 12, marginRight: 6 }}>
                        {item.reactions.map((r) => r.emoji).join(' ')}
                      </Text>
                    )}
                    <Text style={{ fontSize: 10, color: theme.subtext }}>
                      {formatShortTime(item.createdAt)}
                    </Text>
                    {mine && (
                      <Text style={{ fontSize: 11, color: isRead ? '#0EA5E9' : theme.subtext, marginLeft: 4 }}>
                        {isRead || isDelivered ? '✓✓' : '✓'}
                      </Text>
                    )}
                  </View>
                </TouchableOpacity>
              );
            }}
          />

          {selectedMsg && (
            <View style={[styles.replyBanner, { backgroundColor: theme.card, borderTopColor: theme.border, gap: 12 }]}>
              <TouchableOpacity
                onPress={() => {
                  setReplyTo(selectedMsg);
                  setSelectedMsg(null);
                }}
              >
                <Text style={{ color: '#0EA5E9', fontWeight: '600', fontSize: 12 }}>Reply</Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={async () => {
                  const updated = await mobileApi.toggleReaction(selectedMsg.id, '👍').catch(() => null);
                  if (updated) setMessages((prev) => prev.map((m) => (m.id === updated.id ? updated : m)));
                  setSelectedMsg(null);
                }}
              >
                <Text style={{ fontSize: 14 }}>👍</Text>
              </TouchableOpacity>
              {selectedMsg.senderId === session.user.id && (
                <>
                  <TouchableOpacity
                    onPress={() => {
                      setEditingMsg(selectedMsg);
                      setDraft(selectedMsg.body ?? '');
                      setSelectedMsg(null);
                    }}
                  >
                    <Text style={{ color: '#10B981', fontWeight: '600', fontSize: 12 }}>Edit</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    onPress={async () => {
                      const updated = await mobileApi.deleteMessage(selectedMsg.id, 'everyone').catch(() => null);
                      if (updated) setMessages((prev) => prev.map((m) => (m.id === updated.id ? updated : m)));
                      setSelectedMsg(null);
                    }}
                  >
                    <Text style={{ color: '#EF4444', fontWeight: '600', fontSize: 12 }}>Delete</Text>
                  </TouchableOpacity>
                </>
              )}
              <TouchableOpacity onPress={() => setSelectedMsg(null)} style={{ marginLeft: 'auto' }}>
                <Text style={{ color: theme.subtext, fontSize: 12 }}>Close</Text>
              </TouchableOpacity>
            </View>
          )}

          {replyTo && (
            <View style={[styles.replyBanner, { backgroundColor: theme.card, borderTopColor: theme.border }]}>
              <Text style={{ color: theme.subtext, fontSize: 12, flex: 1 }} numberOfLines={1}>
                Replying to: {replyTo.body ?? 'Attachment'}
              </Text>
              <TouchableOpacity onPress={() => setReplyTo(null)}>
                <Text style={{ color: '#0EA5E9', fontWeight: '600' }}>Cancel</Text>
              </TouchableOpacity>
            </View>
          )}

          <View style={[styles.composer, { backgroundColor: theme.card, borderTopColor: theme.border }]}>
            <TextInput
              style={[styles.composerInput, { backgroundColor: theme.inputBg, color: theme.text }]}
              placeholder="Message"
              placeholderTextColor={theme.subtext}
              value={draft}
              onChangeText={(t) => {
                setDraft(t);
                socketRef.current?.emit('typing:start', { conversationId: activeConv.id });
              }}
            />
            <TouchableOpacity style={styles.sendBtn} onPress={sendMessage}>
              <Text style={{ color: '#fff', fontWeight: '700' }}>Send</Text>
            </TouchableOpacity>
          </View>
        </KeyboardAvoidingView>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: theme.bg }]}>
      <StatusBar style={darkMode ? 'light' : 'dark'} />
      <View style={[styles.header, { backgroundColor: theme.card, borderBottomColor: theme.border }]}>
        <View>
          <Text style={[styles.headerTitle, { color: '#0EA5E9', fontSize: 20 }]}>REALTIME</Text>
          <Text style={[styles.headerSub, { color: theme.subtext }]}>
            @{session.user.username} • {connected ? 'Online' : 'Offline'}
          </Text>
        </View>
        <View style={{ flexDirection: 'row', gap: 14 }}>
          <TouchableOpacity onPress={() => setShowNewGroup((v) => !v)}>
            <Text style={{ color: '#10B981', fontWeight: '600' }}>
              {showNewGroup ? 'Cancel Group' : '+ Group'}
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            onPress={() => {
              mobileApi.getDevices().then(setDevices).catch(() => undefined);
              setShowSettings(true);
            }}
          >
            <Text style={{ color: '#0EA5E9', fontWeight: '600' }}>Settings</Text>
          </TouchableOpacity>
        </View>
      </View>

      <View style={{ padding: 12, backgroundColor: theme.card, borderBottomWidth: 1, borderBottomColor: theme.border }}>
        {showNewGroup && (
          <View style={{ marginBottom: 10, gap: 8 }}>
            <TextInput
              style={[styles.input, { backgroundColor: theme.inputBg, borderColor: theme.border, color: theme.text, marginBottom: 0 }]}
              placeholder="New group name..."
              placeholderTextColor={theme.subtext}
              value={groupTitle}
              onChangeText={setGroupTitle}
            />
            {groupMemberIds.length > 0 && groupTitle.trim().length > 0 && (
              <TouchableOpacity
                style={styles.primaryBtn}
                onPress={async () => {
                  const grp = await mobileApi.createGroup({
                    title: groupTitle.trim(),
                    memberIds: groupMemberIds,
                  });
                  setShowNewGroup(false);
                  setGroupTitle('');
                  setGroupMemberIds([]);
                  setSearchQuery('');
                  setSearchResults([]);
                  await openConversation(grp);
                }}
              >
                <Text style={styles.primaryBtnText}>
                  Create Group ({groupMemberIds.length} members)
                </Text>
              </TouchableOpacity>
            )}
          </View>
        )}
        <TextInput
          style={[styles.input, { backgroundColor: theme.inputBg, borderColor: theme.border, color: theme.text, marginBottom: 8 }]}
          placeholder="Search users to start a chat..."
          placeholderTextColor={theme.subtext}
          value={searchQuery}
          onChangeText={handleSearch}
        />
        <View style={{ flexDirection: 'row', gap: 8 }}>
          {(['ALL', 'UNREAD', 'GROUPS'] as const).map((f) => (
            <TouchableOpacity
              key={f}
              onPress={() => setFilter(f)}
              style={[
                styles.filterChip,
                { backgroundColor: filter === f ? '#0EA5E920' : theme.inputBg },
              ]}
            >
              <Text style={{ fontSize: 12, fontWeight: '600', color: filter === f ? '#0EA5E9' : theme.subtext }}>
                {f === 'ALL' ? 'All' : f === 'UNREAD' ? 'Unread' : 'Groups'}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        {searchResults.map((u) => (
          <TouchableOpacity
            key={u.id}
            style={[styles.convRow, { backgroundColor: theme.card, borderBottomColor: theme.border }]}
            onPress={async () => {
              if (showNewGroup) {
                setGroupMemberIds((prev) =>
                  prev.includes(u.id) ? prev.filter((id) => id !== u.id) : [...prev, u.id],
                );
                return;
              }
              const conv = await mobileApi.createDirectConversation(u.id);
              setSearchQuery('');
              setSearchResults([]);
              await openConversation(conv);
            }}
          >
            <Text style={[styles.convTitle, { color: theme.text }]}>
              {u.displayName} {showNewGroup && groupMemberIds.includes(u.id) ? '✓' : ''}
            </Text>
            <Text style={[styles.convSub, { color: theme.subtext }]}>
              @{u.username} — {showNewGroup ? 'Tap to select' : 'Tap to chat'}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      <FlatList
        data={mainTab === 'chats' ? filteredConversations : []}
        keyExtractor={(c) => c.id}
        renderItem={({ item }) => {
          const other = item.members.find((m) => m.userId !== session.user.id);
          const title = item.type === 'GROUP' ? (item.title ?? 'Group') : (other?.displayName ?? 'Chat');
          return (
            <TouchableOpacity
              style={[styles.convRow, { backgroundColor: theme.card, borderBottomColor: theme.border }]}
              onPress={() => openConversation(item)}
            >
              <View style={styles.avatar}>
                <Text style={styles.avatarText}>{title.slice(0, 2).toUpperCase()}</Text>
              </View>
              <View style={{ flex: 1 }}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                  <Text style={[styles.convTitle, { color: theme.text }]}>{title}</Text>
                  {item.lastMessage && (
                    <Text style={{ fontSize: 11, color: theme.subtext }}>
                      {formatShortTime(item.lastMessage.createdAt)}
                    </Text>
                  )}
                </View>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 2 }}>
                  <Text style={[styles.convSub, { color: theme.subtext, flex: 1 }]} numberOfLines={1}>
                    {item.lastMessage?.body ?? 'No messages yet'}
                  </Text>
                  {item.unreadCount > 0 && (
                    <View style={styles.unreadBadge}>
                      <Text style={{ color: '#fff', fontSize: 10, fontWeight: '700' }}>
                        {item.unreadCount}
                      </Text>
                    </View>
                  )}
                </View>
              </View>
            </TouchableOpacity>
          );
        }}
      />

      {mainTab === 'status' && (
        <View style={{ flex: 1, padding: 14 }}>
          <View style={{ flexDirection: 'row', gap: 8, marginBottom: 12 }}>
            <TextInput
              style={[styles.input, { flex: 1, backgroundColor: theme.card, borderColor: theme.border, color: theme.text, marginBottom: 0 }]}
              placeholder="Share a 24h status update..."
              placeholderTextColor={theme.subtext}
              value={statusCaption}
              onChangeText={setStatusCaption}
            />
            <TouchableOpacity
              style={styles.sendBtn}
              onPress={async () => {
                if (!statusCaption.trim()) return;
                await mobileApi.createStatus({ caption: statusCaption.trim() });
                setStatusCaption('');
                setStatuses(await mobileApi.getStatuses());
              }}
            >
              <Text style={{ color: '#fff', fontWeight: '700' }}>Post</Text>
            </TouchableOpacity>
          </View>

          {viewingStatus && (
            <TouchableOpacity
              onPress={() => setViewingStatus(null)}
              style={[styles.cardBox, { backgroundColor: viewingStatus.backgroundColor ?? '#0EA5E9', marginBottom: 12, padding: 20 }]}
            >
              <Text style={{ color: '#fff', fontWeight: '700', marginBottom: 6 }}>
                {viewingStatus.displayName} • {formatShortTime(viewingStatus.createdAt)}
              </Text>
              <Text style={{ color: '#fff', fontSize: 18, fontWeight: '600' }}>
                {viewingStatus.caption}
              </Text>
              <Text style={{ color: '#ffffffaa', fontSize: 11, marginTop: 8 }}>Tap to close</Text>
            </TouchableOpacity>
          )}

          <FlatList
            data={statuses}
            keyExtractor={(s) => s.id}
            renderItem={({ item }) => (
              <TouchableOpacity
                style={[styles.convRow, { backgroundColor: theme.card, borderBottomColor: theme.border }]}
                onPress={() => {
                  setViewingStatus(item);
                  void mobileApi.viewStatus(item.id).catch(() => undefined);
                }}
              >
                <View style={[styles.avatar, { borderWidth: 2, borderColor: item.viewedByMe ? '#94A3B8' : '#10B981' }]}>
                  <Text style={styles.avatarText}>{item.displayName.slice(0, 2).toUpperCase()}</Text>
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.convTitle, { color: theme.text }]}>{item.displayName}</Text>
                  <Text style={[styles.convSub, { color: theme.subtext }]} numberOfLines={1}>
                    {item.caption ?? 'Media status'} • {formatShortTime(item.createdAt)}
                  </Text>
                </View>
              </TouchableOpacity>
            )}
          />
        </View>
      )}

      {mainTab === 'calls' && (
        <FlatList
          data={calls}
          keyExtractor={(c) => c.id}
          ListEmptyComponent={
            <Text style={{ textAlign: 'center', color: theme.subtext, marginTop: 40 }}>
              No recent calls.
            </Text>
          }
          renderItem={({ item }) => (
            <View style={[styles.convRow, { backgroundColor: theme.card, borderBottomColor: theme.border }]}>
              <Text style={[styles.convTitle, { color: theme.text }]}>
                {item.callType} Call • {item.status}
              </Text>
              <Text style={{ color: theme.subtext, fontSize: 12, marginLeft: 'auto' }}>
                {formatShortTime(item.startedAt)}
              </Text>
            </View>
          )}
        />
      )}

      {/* Bottom Tab Bar */}
      <View style={[styles.bottomTabs, { backgroundColor: theme.card, borderTopColor: theme.border }]}>
        <TouchableOpacity
          onPress={() => setMainTab('chats')}
          style={styles.bottomTabBtn}
        >
          <Text style={{ fontWeight: '700', color: mainTab === 'chats' ? '#0EA5E9' : theme.subtext }}>
            Chats
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          onPress={() => {
            setMainTab('status');
            mobileApi.getStatuses().then(setStatuses).catch(() => undefined);
          }}
          style={styles.bottomTabBtn}
        >
          <Text style={{ fontWeight: '700', color: mainTab === 'status' ? '#0EA5E9' : theme.subtext }}>
            Status
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          onPress={() => {
            setMainTab('calls');
            mobileApi.getCalls().then((r) => setCalls(r.calls)).catch(() => undefined);
          }}
          style={styles.bottomTabBtn}
        >
          <Text style={{ fontWeight: '700', color: mainTab === 'calls' ? '#0EA5E9' : theme.subtext }}>
            Calls
          </Text>
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  authBox: { flex: 1, justifyContent: 'center', padding: 24 },
  brand: { fontSize: 30, fontWeight: '800', color: '#0EA5E9', textAlign: 'center' },
  subtitle: { fontSize: 13, textAlign: 'center', marginBottom: 24 },
  toggleRow: { flexDirection: 'row', borderRadius: 10, padding: 4, marginBottom: 16 },
  toggleBtn: { flex: 1, paddingVertical: 8, alignItems: 'center', borderRadius: 8 },
  toggleText: { fontWeight: '600' },
  errorText: { color: '#EF4444', fontSize: 13, marginBottom: 12, textAlign: 'center' },
  input: {
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 11,
    marginBottom: 12,
    fontSize: 14,
  },
  primaryBtn: {
    backgroundColor: '#0EA5E9',
    borderRadius: 10,
    paddingVertical: 13,
    alignItems: 'center',
  },
  primaryBtnText: { color: '#FFFFFF', fontWeight: '700', fontSize: 15 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderBottomWidth: 1,
  },
  backBtn: { marginRight: 10, paddingRight: 4 },
  backText: { color: '#0EA5E9', fontWeight: '700', fontSize: 18 },
  headerTitle: { fontSize: 16, fontWeight: '700' },
  headerSub: { fontSize: 12 },
  filterChip: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 16 },
  convRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderBottomWidth: 1,
  },
  avatar: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: '#0EA5E9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarSmall: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#0EA5E9',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 10,
  },
  avatarText: { color: '#FFFFFF', fontWeight: '700', fontSize: 14 },
  convTitle: { fontSize: 15, fontWeight: '600' },
  convSub: { fontSize: 13 },
  unreadBadge: {
    backgroundColor: '#10B981',
    borderRadius: 10,
    paddingHorizontal: 6,
    paddingVertical: 2,
    marginLeft: 8,
  },
  bubble: { maxWidth: '80%', paddingHorizontal: 12, paddingVertical: 8, borderRadius: 14, marginBottom: 8 },
  bubbleMineAlign: { alignSelf: 'flex-end' },
  bubbleTheirsAlign: { alignSelf: 'flex-start' },
  replyBox: { borderLeftWidth: 3, borderLeftColor: '#0EA5E9', paddingLeft: 8, marginBottom: 4 },
  metaRow: { flexDirection: 'row', justifyContent: 'flex-end', alignItems: 'center', marginTop: 3 },
  replyBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderTopWidth: 1,
  },
  composer: {
    flexDirection: 'row',
    padding: 10,
    borderTopWidth: 1,
    alignItems: 'center',
    gap: 8,
  },
  composerInput: {
    flex: 1,
    borderRadius: 20,
    paddingHorizontal: 16,
    paddingVertical: 10,
    fontSize: 14,
  },
  sendBtn: {
    backgroundColor: '#0EA5E9',
    borderRadius: 20,
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  cardBox: { padding: 14, borderRadius: 12, borderWidth: 1 },
  bottomTabs: {
    flexDirection: 'row',
    borderTopWidth: 1,
    paddingVertical: 10,
  },
  bottomTabBtn: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
