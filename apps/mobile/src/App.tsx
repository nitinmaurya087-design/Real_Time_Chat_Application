import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  KeyboardAvoidingView,
  Platform,
  SafeAreaView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { io, type Socket } from 'socket.io-client';
import type {
  ClientToServerEvents,
  ConversationDTO,
  MessageDTO,
  PublicUserDTO,
  ServerToClientEvents,
} from '@realtime/contracts';
import {
  SOCKET_URL,
  loadMobileSession,
  mobileApi,
  saveMobileSession,
  type MobileSession,
} from './api';

type MobileSocket = Socket<ServerToClientEvents, ClientToServerEvents>;

export default function App() {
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
  const [conversations, setConversations] = useState<ConversationDTO[]>([]);
  const [activeConv, setActiveConv] = useState<ConversationDTO | null>(null);
  const [messages, setMessages] = useState<MessageDTO[]>([]);
  const [draft, setDraft] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<PublicUserDTO[]>([]);
  const [typing, setTyping] = useState(false);

  const socketRef = useRef<MobileSocket | null>(null);

  useEffect(() => {
    loadMobileSession()
      .then((s) => setSession(s))
      .finally(() => setBooting(false));
  }, []);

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
    const res = await mobileApi.getMessages(conv.id);
    setMessages(res.messages);
    const lastSeq = res.messages[res.messages.length - 1]?.sequence ?? 0;
    if (lastSeq > 0) {
      socketRef.current?.emit('receipt:read', { conversationId: conv.id, upToSequence: lastSeq });
    }
  };

  const sendMessage = () => {
    if (!activeConv || !draft.trim() || !session) return;
    const clientMessageId = `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
    const body = draft.trim();
    setDraft('');

    setMessages((prev) => [
      ...prev,
      {
        id: `temp-${clientMessageId}`,
        conversationId: activeConv.id,
        senderId: session.user.id,
        clientMessageId,
        type: 'TEXT',
        body,
        replyToId: null,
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

  if (booting) {
    return (
      <SafeAreaView style={styles.center}>
        <ActivityIndicator size="large" color="#0EA5E9" />
      </SafeAreaView>
    );
  }

  if (!session) {
    return (
      <SafeAreaView style={styles.container}>
        <StatusBar style="auto" />
        <View style={styles.authBox}>
          <Text style={styles.brand}>REALTIME</Text>
          <Text style={styles.subtitle}>Android Messaging Client</Text>

          <View style={styles.toggleRow}>
            <TouchableOpacity
              onPress={() => setAuthMode('login')}
              style={[styles.toggleBtn, authMode === 'login' && styles.toggleActive]}
            >
              <Text style={styles.toggleText}>Sign In</Text>
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() => setAuthMode('register')}
              style={[styles.toggleBtn, authMode === 'register' && styles.toggleActive]}
            >
              <Text style={styles.toggleText}>Register</Text>
            </TouchableOpacity>
          </View>

          {authError && <Text style={styles.errorText}>{authError}</Text>}

          {authMode === 'login' ? (
            <TextInput
              style={styles.input}
              placeholder="Username or email"
              autoCapitalize="none"
              value={identifier}
              onChangeText={setIdentifier}
            />
          ) : (
            <>
              <TextInput
                style={styles.input}
                placeholder="Username"
                autoCapitalize="none"
                value={username}
                onChangeText={setUsername}
              />
              <TextInput
                style={styles.input}
                placeholder="Display Name"
                value={displayName}
                onChangeText={setDisplayName}
              />
              <TextInput
                style={styles.input}
                placeholder="Email"
                autoCapitalize="none"
                keyboardType="email-address"
                value={email}
                onChangeText={setEmail}
              />
            </>
          )}

          <TextInput
            style={styles.input}
            placeholder="Password (min 8 chars)"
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

  if (activeConv) {
    const other = activeConv.members.find((m) => m.userId !== session.user.id);
    const title = activeConv.type === 'GROUP' ? (activeConv.title ?? 'Group') : (other?.displayName ?? 'Chat');

    return (
      <SafeAreaView style={styles.container}>
        <StatusBar style="auto" />
        <View style={styles.header}>
          <TouchableOpacity onPress={() => setActiveConv(null)} style={styles.backBtn}>
            <Text style={styles.backText}>← Back</Text>
          </TouchableOpacity>
          <View>
            <Text style={styles.headerTitle}>{title}</Text>
            <Text style={styles.headerSub}>{typing ? 'Typing...' : connected ? 'Connected' : 'Reconnecting...'}</Text>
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
              return (
                <View style={[styles.bubble, mine ? styles.bubbleMine : styles.bubbleTheirs]}>
                  <Text style={mine ? styles.bubbleTextMine : styles.bubbleTextTheirs}>
                    {item.deletedForEveryoneAt ? 'Message deleted' : (item.body ?? 'Attachment')}
                  </Text>
                </View>
              );
            }}
          />

          <View style={styles.composer}>
            <TextInput
              style={styles.composerInput}
              placeholder="Type a message..."
              value={draft}
              onChangeText={(t) => {
                setDraft(t);
                socketRef.current?.emit('typing:start', { conversationId: activeConv.id });
              }}
            />
            <TouchableOpacity style={styles.sendBtn} onPress={sendMessage}>
              <Text style={{ color: '#fff', fontWeight: '600' }}>Send</Text>
            </TouchableOpacity>
          </View>
        </KeyboardAvoidingView>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar style="auto" />
      <View style={styles.header}>
        <View>
          <Text style={styles.headerTitle}>REALTIME</Text>
          <Text style={styles.headerSub}>
            @{session.user.username} • {connected ? 'Online' : 'Offline'}
          </Text>
        </View>
        <TouchableOpacity
          onPress={async () => {
            await mobileApi.logout().catch(() => undefined);
            await saveMobileSession(null);
            setSession(null);
          }}
        >
          <Text style={{ color: '#EF4444', fontWeight: '600' }}>Logout</Text>
        </TouchableOpacity>
      </View>

      <View style={{ padding: 12 }}>
        <TextInput
          style={styles.input}
          placeholder="Search users to start a chat..."
          value={searchQuery}
          onChangeText={handleSearch}
        />
        {searchResults.map((u) => (
          <TouchableOpacity
            key={u.id}
            style={styles.convRow}
            onPress={async () => {
              const conv = await mobileApi.createDirectConversation(u.id);
              setSearchQuery('');
              setSearchResults([]);
              await openConversation(conv);
            }}
          >
            <Text style={styles.convTitle}>{u.displayName}</Text>
            <Text style={styles.convSub}>@{u.username} — Tap to chat</Text>
          </TouchableOpacity>
        ))}
      </View>

      <FlatList
        data={conversations}
        keyExtractor={(c) => c.id}
        renderItem={({ item }) => {
          const other = item.members.find((m) => m.userId !== session.user.id);
          const title = item.type === 'GROUP' ? (item.title ?? 'Group') : (other?.displayName ?? 'Chat');
          return (
            <TouchableOpacity style={styles.convRow} onPress={() => openConversation(item)}>
              <Text style={styles.convTitle}>{title}</Text>
              <Text style={styles.convSub} numberOfLines={1}>
                {item.lastMessage?.body ?? 'No messages yet'}
              </Text>
            </TouchableOpacity>
          );
        }}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F8FAFC' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  authBox: { flex: 1, justifyContent: 'center', padding: 24 },
  brand: { fontSize: 28, fontWeight: '800', color: '#0EA5E9', textAlign: 'center' },
  subtitle: { fontSize: 13, color: '#64748B', textAlign: 'center', marginBottom: 24 },
  toggleRow: { flexDirection: 'row', backgroundColor: '#E2E8F0', borderRadius: 10, padding: 4, marginBottom: 16 },
  toggleBtn: { flex: 1, paddingVertical: 8, alignItems: 'center', borderRadius: 8 },
  toggleActive: { backgroundColor: '#FFFFFF' },
  toggleText: { fontWeight: '600', color: '#0F172A' },
  errorText: { color: '#EF4444', fontSize: 13, marginBottom: 12, textAlign: 'center' },
  input: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBD5E1',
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
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
  },
  backBtn: { marginRight: 12 },
  backText: { color: '#0EA5E9', fontWeight: '600', fontSize: 15 },
  headerTitle: { fontSize: 17, fontWeight: '700', color: '#0F172A' },
  headerSub: { fontSize: 12, color: '#64748B' },
  convRow: {
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  convTitle: { fontSize: 15, fontWeight: '600', color: '#0F172A' },
  convSub: { fontSize: 13, color: '#64748B', marginTop: 2 },
  bubble: { maxWidth: '78%', paddingHorizontal: 14, paddingVertical: 10, borderRadius: 16, marginBottom: 8 },
  bubbleMine: { alignSelf: 'flex-end', backgroundColor: '#0EA5E9' },
  bubbleTheirs: { alignSelf: 'flex-start', backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#E2E8F0' },
  bubbleTextMine: { color: '#FFFFFF', fontSize: 14 },
  bubbleTextTheirs: { color: '#0F172A', fontSize: 14 },
  composer: {
    flexDirection: 'row',
    padding: 10,
    backgroundColor: '#FFFFFF',
    borderTopWidth: 1,
    borderTopColor: '#E2E8F0',
    alignItems: 'center',
    gap: 8,
  },
  composerInput: {
    flex: 1,
    backgroundColor: '#F1F5F9',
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
});
