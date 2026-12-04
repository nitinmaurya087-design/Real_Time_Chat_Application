import * as SecureStore from 'expo-secure-store';
import type {
  ApiResponse,
  AuthTokensDTO,
  AuthUserDTO,
  ConversationDTO,
  DeviceDTO,
  MessageDTO,
  PublicUserDTO,
  StatusDTO,
} from '@realtime/contracts';

const API_BASE = process.env.EXPO_PUBLIC_API_URL ?? 'http://10.0.2.2:4000/api/v1';
export const SOCKET_URL = process.env.EXPO_PUBLIC_SOCKET_URL ?? 'http://10.0.2.2:4000';
const SESSION_KEY = 'realtime_mobile_session';

export interface MobileSession {
  accessToken: string;
  refreshToken: string;
  deviceId: string;
  user: AuthUserDTO;
}

export async function loadMobileSession(): Promise<MobileSession | null> {
  try {
    const raw = await SecureStore.getItemAsync(SESSION_KEY);
    return raw ? (JSON.parse(raw) as MobileSession) : null;
  } catch {
    return null;
  }
}

export async function saveMobileSession(session: MobileSession | null): Promise<void> {
  if (!session) {
    await SecureStore.deleteItemAsync(SESSION_KEY).catch(() => undefined);
    return;
  }
  await SecureStore.setItemAsync(SESSION_KEY, JSON.stringify(session));
}

async function mobileFetch<T>(path: string, options: RequestInit = {}, retry = true): Promise<T> {
  const session = await loadMobileSession();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string> | undefined),
  };
  if (session?.accessToken) {
    headers.Authorization = `Bearer ${session.accessToken}`;
  }

  const res = await fetch(`${API_BASE}${path}`, { ...options, headers });

  if (res.status === 401 && retry && session?.refreshToken && !path.startsWith('/auth/')) {
    const refreshRes = await fetch(`${API_BASE}/auth/refresh`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refreshToken: session.refreshToken }),
    });
    if (refreshRes.ok) {
      const refreshJson = (await refreshRes.json()) as ApiResponse<AuthTokensDTO>;
      if (refreshJson.success) {
        await saveMobileSession({
          ...session,
          accessToken: refreshJson.data.accessToken,
          refreshToken: refreshJson.data.refreshToken,
        });
        return mobileFetch<T>(path, options, false);
      }
    }
    await saveMobileSession(null);
  }

  const json = (await res.json()) as ApiResponse<T>;
  if (!res.ok || !json.success) {
    throw new Error(!json.success ? json.error.message : `HTTP ${res.status}`);
  }
  return json.data;
}

export const mobileApi = {
  createGuestSession: (deviceName: string) =>
    mobileFetch<{ user: AuthUserDTO; tokens: AuthTokensDTO }>('/auth/guest', {
      method: 'POST',
      body: JSON.stringify({ deviceName, platform: 'ANDROID' }),
    }),
  register: (payload: Record<string, unknown>) =>
    mobileFetch<{ user: AuthUserDTO; tokens: AuthTokensDTO }>('/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  login: (payload: Record<string, unknown>) =>
    mobileFetch<{ user: AuthUserDTO; tokens: AuthTokensDTO }>('/auth/login', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  logout: () => mobileFetch('/auth/logout', { method: 'POST' }),
  searchUsers: (q: string) =>
    mobileFetch<{ users: PublicUserDTO[] }>(`/users/search?q=${encodeURIComponent(q)}`),
  getConversations: () => mobileFetch<{ conversations: ConversationDTO[] }>('/conversations'),
  createDirectConversation: (targetUserId: string) =>
    mobileFetch<ConversationDTO>('/conversations/direct', {
      method: 'POST',
      body: JSON.stringify({ targetUserId }),
    }),
  getMessages: (conversationId: string) =>
    mobileFetch<{ messages: MessageDTO[]; nextCursor: number | null }>(
      `/conversations/${conversationId}/messages`,
    ),
  getDevices: () => mobileFetch<DeviceDTO[]>('/devices'),
  registerPushToken: (pushToken: string) =>
    mobileFetch('/devices/push-token', {
      method: 'POST',
      body: JSON.stringify({ pushToken }),
    }),
  createGroup: (payload: { title: string; memberIds: string[] }) =>
    mobileFetch<ConversationDTO>('/groups', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  editMessage: (messageId: string, body: string) =>
    mobileFetch<MessageDTO>(`/messages/${messageId}`, {
      method: 'PATCH',
      body: JSON.stringify({ body }),
    }),
  deleteMessage: (messageId: string, scope: 'self' | 'everyone') =>
    mobileFetch<MessageDTO>(`/messages/${messageId}?scope=${scope}`, { method: 'DELETE' }),
  toggleReaction: (messageId: string, emoji: string) =>
    mobileFetch<MessageDTO>(`/messages/${messageId}/reactions`, {
      method: 'POST',
      body: JSON.stringify({ emoji }),
    }),
  blockUser: (blockedUserId: string) =>
    mobileFetch('/blocks', { method: 'POST', body: JSON.stringify({ blockedUserId }) }),
  deleteAccount: () => mobileFetch('/auth/account', { method: 'DELETE' }),
  getStatuses: () => mobileFetch<StatusDTO[]>('/statuses'),
  createStatus: (payload: { caption?: string; backgroundColor?: string }) =>
    mobileFetch('/statuses', { method: 'POST', body: JSON.stringify(payload) }),
  viewStatus: (id: string) => mobileFetch(`/statuses/${id}/view`, { method: 'POST' }),
  getCalls: () =>
    mobileFetch<{
      calls: Array<{ id: string; callType: 'VOICE' | 'VIDEO'; status: string; startedAt: string }>;
    }>('/calls'),
};
