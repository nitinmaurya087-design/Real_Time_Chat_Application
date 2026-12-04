import type {
  ApiResponse,
  AuthTokensDTO,
  AuthUserDTO,
  ConversationDTO,
  DeviceDTO,
  MessageDTO,
  NotificationDTO,
  PublicUserDTO,
  StatusDTO,
  UserProfileDTO,
} from '@realtime/contracts';

const API_BASE =
  import.meta.env.VITE_API_URL || (import.meta.env.PROD ? '' : 'http://localhost:4000/api/v1');
const STORAGE_KEY = 'realtime_session';

export interface StoredSession {
  accessToken: string;
  refreshToken: string;
  deviceId: string;
  user: AuthUserDTO;
}

export function loadSession(): StoredSession | null {
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY) || localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as StoredSession;
  } catch {
    return null;
  }
}

export function saveSession(session: StoredSession | null) {
  if (!session) {
    sessionStorage.removeItem(STORAGE_KEY);
    localStorage.removeItem(STORAGE_KEY);
    return;
  }
  const serialized = JSON.stringify(session);
  sessionStorage.setItem(STORAGE_KEY, serialized);
}

let refreshPromise: Promise<string | null> | null = null;

async function refreshAccessToken(): Promise<string | null> {
  if (refreshPromise) return refreshPromise;
  refreshPromise = (async () => {
    const current = loadSession();
    if (!current?.refreshToken) return null;
    try {
      const res = await fetch(`${API_BASE}/auth/refresh`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refreshToken: current.refreshToken }),
      });
      if (!res.ok) {
        saveSession(null);
        return null;
      }
      const json = (await res.json()) as ApiResponse<AuthTokensDTO>;
      if (!json.success) {
        saveSession(null);
        return null;
      }
      saveSession({
        ...current,
        accessToken: json.data.accessToken,
        refreshToken: json.data.refreshToken,
      });
      return json.data.accessToken;
    } catch {
      return null;
    } finally {
      refreshPromise = null;
    }
  })();
  return refreshPromise;
}

export async function apiFetch<T>(
  path: string,
  options: RequestInit = {},
  retry = true,
): Promise<T> {
  if (!API_BASE) {
    throw new Error(
      'Production backend is not configured: set VITE_API_URL in Vercel Environment Variables and redeploy.',
    );
  }
  const session = loadSession();
  const headers = new Headers(options.headers);
  if (!(options.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  if (session?.accessToken) {
    headers.set('Authorization', `Bearer ${session.accessToken}`);
  }

  let res: Response;
  try {
    res = await fetch(`${API_BASE}${path}`, { ...options, headers });
  } catch {
    throw new Error(
      `Cannot reach REALTIME backend (${API_BASE}). Verify VITE_API_URL is configured and the backend service is running.`,
    );
  }

  if (res.status === 401 && retry && session?.refreshToken && !path.startsWith('/auth/')) {
    const newToken = await refreshAccessToken();
    if (newToken) {
      return apiFetch<T>(path, options, false);
    }
  }

  const json = (await res.json()) as ApiResponse<T>;
  if (!res.ok || !json.success) {
    const message = !json.success ? json.error.message : `Request failed (${res.status})`;
    throw new Error(message);
  }
  return json.data;
}

export const api = {
  createGuestSession: (deviceName: string) =>
    apiFetch<{ user: AuthUserDTO; tokens: AuthTokensDTO }>('/auth/guest', {
      method: 'POST',
      body: JSON.stringify({ deviceName, platform: 'WEB' }),
    }),
  register: (payload: Record<string, unknown>) =>
    apiFetch<{ user: AuthUserDTO; tokens: AuthTokensDTO }>('/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  login: (payload: Record<string, unknown>) =>
    apiFetch<{ user: AuthUserDTO; tokens: AuthTokensDTO }>('/auth/login', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  logout: () => apiFetch('/auth/logout', { method: 'POST' }),
  logoutAll: () => apiFetch('/auth/logout-all', { method: 'POST' }),
  forgotPassword: (email: string) =>
    apiFetch<{ message: string; providerConfigured: boolean }>('/auth/forgot-password', {
      method: 'POST',
      body: JSON.stringify({ email }),
    }),
  resetPassword: (token: string, newPassword: string) =>
    apiFetch('/auth/reset-password', {
      method: 'POST',
      body: JSON.stringify({ token, newPassword }),
    }),
  deleteAccount: () => apiFetch('/auth/account', { method: 'DELETE' }),
  getMe: () => apiFetch<AuthUserDTO>('/users/me'),
  updateProfile: (payload: Partial<UserProfileDTO>) =>
    apiFetch<UserProfileDTO>('/users/me', {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),
  searchUsers: (q: string) =>
    apiFetch<{ users: PublicUserDTO[] }>(`/users/search?q=${encodeURIComponent(q)}`),
  getConversations: () => apiFetch<{ conversations: ConversationDTO[] }>('/conversations'),
  createDirectConversation: (targetUserId: string) =>
    apiFetch<ConversationDTO>('/conversations/direct', {
      method: 'POST',
      body: JSON.stringify({ targetUserId }),
    }),
  updateConversationMeta: (id: string, data: { muted?: boolean; archived?: boolean; pinned?: boolean }) =>
    apiFetch<ConversationDTO>(`/conversations/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(data),
    }),
  getMessages: (conversationId: string, cursor?: number) =>
    apiFetch<{ messages: MessageDTO[]; nextCursor: number | null }>(
      `/conversations/${conversationId}/messages${cursor ? `?cursor=${cursor}` : ''}`,
    ),
  searchMessages: (conversationId: string, q: string) =>
    apiFetch<{ messages: MessageDTO[] }>(
      `/conversations/${conversationId}/messages/search?q=${encodeURIComponent(q)}`,
    ),
  sendMessageRest: (conversationId: string, payload: Record<string, unknown>) =>
    apiFetch<{ message: MessageDTO; deduplicated: boolean }>(
      `/conversations/${conversationId}/messages`,
      { method: 'POST', body: JSON.stringify(payload) },
    ),
  editMessage: (messageId: string, body: string) =>
    apiFetch<MessageDTO>(`/messages/${messageId}`, {
      method: 'PATCH',
      body: JSON.stringify({ body }),
    }),
  deleteMessage: (messageId: string, scope: 'self' | 'everyone') =>
    apiFetch<MessageDTO>(`/messages/${messageId}?scope=${scope}`, { method: 'DELETE' }),
  toggleReaction: (messageId: string, emoji: string) =>
    apiFetch<MessageDTO>(`/messages/${messageId}/reactions`, {
      method: 'POST',
      body: JSON.stringify({ emoji }),
    }),
  createGroup: (payload: { title: string; description?: string; memberIds: string[] }) =>
    apiFetch<ConversationDTO>('/groups', { method: 'POST', body: JSON.stringify(payload) }),
  uploadMedia: (file: File, durationMs?: number) => {
    const form = new FormData();
    form.append('file', file);
    if (durationMs !== undefined) form.append('durationMs', String(durationMs));
    return apiFetch<{ id: string; url: string; originalName: string; mimeType: string; sizeBytes: number }>(
      '/media/upload',
      { method: 'POST', body: form },
    );
  },
  getDevices: () => apiFetch<DeviceDTO[]>('/devices'),
  revokeDevice: (id: string) => apiFetch(`/devices/${id}`, { method: 'DELETE' }),
  getNotifications: () => apiFetch<{ notifications: NotificationDTO[] }>('/notifications'),
  markNotificationRead: (id: string) =>
    apiFetch(`/notifications/${id}/read`, { method: 'POST' }),
  createCall: (conversationId: string, callType: 'VOICE' | 'VIDEO') =>
    apiFetch('/calls', { method: 'POST', body: JSON.stringify({ conversationId, callType }) }),
  leaveGroup: (groupId: string, userId: string) =>
    apiFetch(`/groups/${groupId}/members/${userId}`, { method: 'DELETE' }),
  getStatuses: () => apiFetch<StatusDTO[]>('/statuses'),
  createStatus: (payload: { caption?: string; backgroundColor?: string; mediaKey?: string | null }) =>
    apiFetch('/statuses', { method: 'POST', body: JSON.stringify(payload) }),
  viewStatus: (id: string) => apiFetch(`/statuses/${id}/view`, { method: 'POST' }),
  deleteStatus: (id: string) => apiFetch(`/statuses/${id}`, { method: 'DELETE' }),
  getContacts: () =>
    apiFetch<Array<{ userId: string; username: string; displayName: string; bio: string | null }>>(
      '/contacts',
    ),
  addContact: (contactUserId: string) =>
    apiFetch('/contacts', { method: 'POST', body: JSON.stringify({ contactUserId }) }),
  removeContact: (userId: string) => apiFetch(`/contacts/${userId}`, { method: 'DELETE' }),
  getCalls: () =>
    apiFetch<{
      calls: Array<{
        id: string;
        conversationId: string;
        callerId: string;
        callType: 'VOICE' | 'VIDEO';
        status: string;
        startedAt: string;
      }>;
    }>('/calls'),
  getBlocks: () => apiFetch<Array<{ userId: string; username: string; displayName: string }>>('/blocks'),
  blockUser: (blockedUserId: string) =>
    apiFetch('/blocks', { method: 'POST', body: JSON.stringify({ blockedUserId }) }),
  unblockUser: (userId: string) => apiFetch(`/blocks/${userId}`, { method: 'DELETE' }),
  reportUser: (targetUserId: string, reason: string) =>
    apiFetch('/reports', { method: 'POST', body: JSON.stringify({ targetUserId, reason }) }),
  getAdminHealth: () =>
    apiFetch<{ usersCount: number; conversationsCount: number; messagesCount: number; openReports: number }>(
      '/admin/health',
    ),
  getAdminReports: () =>
    apiFetch<{ reports: Array<{ id: string; reason: string; status: string; createdAt: string }> }>(
      '/admin/reports',
    ),
};

export function mediaUrlWithAuth(path: string): string {
  const base = API_BASE.replace(/\/api\/v1$/, '');
  return `${base}${path}`;
}
