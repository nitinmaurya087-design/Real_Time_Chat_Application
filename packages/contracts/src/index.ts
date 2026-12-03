export type UserRole = 'USER' | 'ADMIN';
export type UserStatus = 'ACTIVE' | 'SUSPENDED' | 'DELETED';
export type DevicePlatform = 'WEB' | 'ANDROID' | 'OTHER';
export type PrivacyVisibility = 'EVERYONE' | 'CONTACTS' | 'NOBODY';
export type ConversationType = 'DIRECT' | 'GROUP';
export type MemberRole = 'OWNER' | 'ADMIN' | 'MEMBER';
export type MessageType =
  | 'TEXT'
  | 'IMAGE'
  | 'VIDEO'
  | 'DOCUMENT'
  | 'AUDIO'
  | 'VOICE'
  | 'SYSTEM';
export type CallType = 'VOICE' | 'VIDEO';
export type CallStatus = 'RINGING' | 'ACTIVE' | 'ENDED' | 'MISSED' | 'REJECTED';
export type ReportStatus = 'OPEN' | 'REVIEWING' | 'RESOLVED' | 'DISMISSED';

export interface ApiSuccessEnvelope<T> {
  success: true;
  data: T;
}

export interface ApiErrorEnvelope {
  success: false;
  error: {
    code: string;
    message: string;
    details?: unknown;
  };
}

export type ApiResponse<T> = ApiSuccessEnvelope<T> | ApiErrorEnvelope;

export interface UserProfileDTO {
  userId: string;
  displayName: string;
  avatarKey: string | null;
  bio: string | null;
  lastSeenVisibility: PrivacyVisibility;
  avatarVisibility: PrivacyVisibility;
  aboutVisibility: PrivacyVisibility;
  readReceiptsEnabled: boolean;
}

export interface PublicUserDTO {
  id: string;
  username: string;
  displayName: string;
  avatarKey: string | null;
  bio: string | null;
  online?: boolean;
  lastSeen?: string | null;
}

export interface AuthUserDTO {
  id: string;
  username: string;
  email: string | null;
  role: UserRole;
  status: UserStatus;
  emailVerified: boolean;
  profile: UserProfileDTO;
}

export interface AuthTokensDTO {
  accessToken: string;
  refreshToken: string;
  expiresInSeconds: number;
  deviceId: string;
}

export interface DeviceDTO {
  id: string;
  deviceName: string;
  platform: DevicePlatform;
  hasPushToken: boolean;
  lastActiveAt: string;
  revokedAt: string | null;
  isCurrent?: boolean;
}

export interface AttachmentDTO {
  id: string;
  storageKey: string;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
  durationMs: number | null;
  url: string;
}

export interface ReactionDTO {
  emoji: string;
  userId: string;
  createdAt: string;
}

export interface MessageReceiptDTO {
  userId: string;
  deliveredAt: string | null;
  readAt: string | null;
}

export interface MessageDTO {
  id: string;
  conversationId: string;
  senderId: string;
  senderUsername?: string;
  senderDisplayName?: string;
  clientMessageId: string;
  type: MessageType;
  body: string | null;
  replyToId: string | null;
  replyTo?: {
    id: string;
    senderId: string;
    senderDisplayName?: string;
    type: MessageType;
    body: string | null;
  } | null;
  forwardedFromId: string | null;
  sequence: number;
  editedAt: string | null;
  deletedForEveryoneAt: string | null;
  createdAt: string;
  attachments: AttachmentDTO[];
  reactions: ReactionDTO[];
  receipts: MessageReceiptDTO[];
}

export interface ConversationMemberDTO {
  userId: string;
  username: string;
  displayName: string;
  avatarKey: string | null;
  role: MemberRole;
  joinedAt: string;
  lastReadSequence: number;
  online?: boolean;
  lastSeen?: string | null;
}

export interface ConversationDTO {
  id: string;
  type: ConversationType;
  title: string | null;
  description: string | null;
  avatarKey: string | null;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
  lastMessage: MessageDTO | null;
  unreadCount: number;
  mutedUntil: string | null;
  archivedAt: string | null;
  pinnedAt: string | null;
  members: ConversationMemberDTO[];
}

export interface NotificationDTO {
  id: string;
  type: string;
  title: string;
  body: string;
  metadata: Record<string, unknown> | null;
  readAt: string | null;
  createdAt: string;
}

export interface StatusDTO {
  id: string;
  userId: string;
  username: string;
  displayName: string;
  avatarKey: string | null;
  mediaKey: string | null;
  caption: string | null;
  backgroundColor: string | null;
  expiresAt: string;
  createdAt: string;
  viewCount: number;
  viewedByMe: boolean;
}

export interface CallDTO {
  id: string;
  conversationId: string;
  callerId: string;
  callType: CallType;
  status: CallStatus;
  startedAt: string;
  endedAt: string | null;
}

// Socket.IO Typed Event Contracts
export interface SocketMessageSendPayload {
  conversationId: string;
  clientMessageId: string;
  type: MessageType;
  body?: string | null;
  attachmentIds?: string[];
  replyToId?: string | null;
  forwardedFromId?: string | null;
}

export interface SocketMessageAckPayload {
  clientMessageId: string;
  messageId: string;
  conversationId: string;
  sequence: number;
  createdAt: string;
}

export interface SocketReceiptUpdatePayload {
  conversationId: string;
  messageId?: string;
  upToSequence?: number;
  userId: string;
  status: 'DELIVERED' | 'READ';
  timestamp: string;
}

export interface SocketTypingPayload {
  conversationId: string;
  userId: string;
  isTyping: boolean;
}

export interface SocketPresencePayload {
  userId: string;
  online: boolean;
  lastSeen: string | null;
}

export interface SocketSyncRequestPayload {
  cursors: Record<string, number>;
}

export interface SocketSyncResultPayload {
  conversations: ConversationDTO[];
  messagesByConversation: Record<string, MessageDTO[]>;
}

export interface SocketCallSignalPayload {
  callId: string;
  conversationId: string;
  targetUserId?: string;
  fromUserId?: string;
  callType: CallType;
  signalType: 'OFFER' | 'ANSWER' | 'ICE_CANDIDATE' | 'RINGING' | 'ACCEPT' | 'REJECT' | 'END';
  payload?: unknown;
}

export interface SocketErrorPayload {
  code: string;
  message: string;
  correlationId?: string;
}

export interface ClientToServerEvents {
  'conversation:join': (payload: { conversationId: string }) => void;
  'message:send': (payload: SocketMessageSendPayload) => void;
  'receipt:delivered': (payload: { conversationId: string; messageId: string }) => void;
  'receipt:read': (payload: { conversationId: string; upToSequence: number }) => void;
  'typing:start': (payload: { conversationId: string }) => void;
  'typing:stop': (payload: { conversationId: string }) => void;
  'sync:request': (payload: SocketSyncRequestPayload) => void;
  'presence:heartbeat': () => void;
  'call:signal': (payload: SocketCallSignalPayload) => void;
}

export interface ServerToClientEvents {
  'message:ack': (payload: SocketMessageAckPayload) => void;
  'message:new': (payload: MessageDTO) => void;
  'message:updated': (payload: MessageDTO) => void;
  'receipt:update': (payload: SocketReceiptUpdatePayload) => void;
  'typing:update': (payload: SocketTypingPayload) => void;
  'presence:update': (payload: SocketPresencePayload) => void;
  'conversation:update': (payload: ConversationDTO) => void;
  'sync:result': (payload: SocketSyncResultPayload) => void;
  'call:signal': (payload: SocketCallSignalPayload) => void;
  error: (payload: SocketErrorPayload) => void;
}
