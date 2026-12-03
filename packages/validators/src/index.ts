import { z } from 'zod';

export const usernameSchema = z
  .string()
  .trim()
  .min(3, 'Username must be at least 3 characters')
  .max(32, 'Username must be at most 32 characters')
  .regex(/^[a-zA-Z0-9_]+$/, 'Username can only contain letters, numbers, and underscores')
  .transform((v) => v.toLowerCase());

export const passwordSchema = z
  .string()
  .min(8, 'Password must be at least 8 characters')
  .max(128, 'Password must be at most 128 characters');

export const devicePlatformSchema = z.enum(['WEB', 'ANDROID', 'OTHER']);

export const registerSchema = z.object({
  username: usernameSchema,
  displayName: z.string().trim().min(1, 'Display name is required').max(64),
  email: z.string().trim().email('Valid email is required').transform((v) => v.toLowerCase()),
  password: passwordSchema,
  deviceName: z.string().trim().min(1).max(80).default('Browser'),
  platform: devicePlatformSchema.default('WEB'),
});

export const loginSchema = z.object({
  identifier: z.string().trim().min(1, 'Username or email is required'),
  password: z.string().min(1, 'Password is required'),
  deviceName: z.string().trim().min(1).max(80).default('Browser'),
  platform: devicePlatformSchema.default('WEB'),
});

export const refreshSchema = z.object({
  refreshToken: z.string().min(10, 'Refresh token is required'),
});

export const forgotPasswordSchema = z.object({
  email: z.string().trim().email().transform((v) => v.toLowerCase()),
});

export const resetPasswordSchema = z.object({
  token: z.string().min(10),
  newPassword: passwordSchema,
});

export const privacyVisibilitySchema = z.enum(['EVERYONE', 'CONTACTS', 'NOBODY']);

export const updateProfileSchema = z.object({
  displayName: z.string().trim().min(1).max(64).optional(),
  bio: z.string().trim().max(200).nullable().optional(),
  avatarKey: z.string().trim().max(255).nullable().optional(),
  lastSeenVisibility: privacyVisibilitySchema.optional(),
  avatarVisibility: privacyVisibilitySchema.optional(),
  aboutVisibility: privacyVisibilitySchema.optional(),
  readReceiptsEnabled: z.boolean().optional(),
});

export const createDirectConversationSchema = z.object({
  targetUserId: z.string().uuid('Valid targetUserId is required'),
});

export const updateConversationMetaSchema = z.object({
  muted: z.boolean().optional(),
  archived: z.boolean().optional(),
  pinned: z.boolean().optional(),
});

export const messageTypeSchema = z.enum([
  'TEXT',
  'IMAGE',
  'VIDEO',
  'DOCUMENT',
  'AUDIO',
  'VOICE',
  'SYSTEM',
]);

export const sendMessageSchema = z
  .object({
    clientMessageId: z.string().trim().min(4).max(100),
    type: messageTypeSchema.default('TEXT'),
    body: z.string().max(4000).nullable().optional(),
    attachmentIds: z.array(z.string().uuid()).max(10).optional(),
    replyToId: z.string().uuid().nullable().optional(),
    forwardedFromId: z.string().uuid().nullable().optional(),
  })
  .refine(
    (data) =>
      (typeof data.body === 'string' && data.body.trim().length > 0) ||
      (data.attachmentIds && data.attachmentIds.length > 0),
    { message: 'Message must have text body or attachments' },
  );

export const socketSendMessageSchema = z.object({
  conversationId: z.string().uuid(),
  clientMessageId: z.string().trim().min(4).max(100),
  type: messageTypeSchema.default('TEXT'),
  body: z.string().max(4000).nullable().optional(),
  attachmentIds: z.array(z.string().uuid()).max(10).optional(),
  replyToId: z.string().uuid().nullable().optional(),
  forwardedFromId: z.string().uuid().nullable().optional(),
});

export const editMessageSchema = z.object({
  body: z.string().trim().min(1).max(4000),
});

export const reactionSchema = z.object({
  emoji: z.string().trim().min(1).max(16),
});

export const createGroupSchema = z.object({
  title: z.string().trim().min(1, 'Group name is required').max(100),
  description: z.string().trim().max(300).optional(),
  memberIds: z.array(z.string().uuid()).min(1, 'At least one member required').max(100),
});

export const updateGroupSchema = z.object({
  title: z.string().trim().min(1).max(100).optional(),
  description: z.string().trim().max(300).nullable().optional(),
  avatarKey: z.string().trim().max(255).nullable().optional(),
});

export const addGroupMembersSchema = z.object({
  memberIds: z.array(z.string().uuid()).min(1).max(50),
});

export const updateMemberRoleSchema = z.object({
  role: z.enum(['ADMIN', 'MEMBER']),
});

export const createReportSchema = z.object({
  targetUserId: z.string().uuid().optional(),
  targetMessageId: z.string().uuid().optional(),
  reason: z.string().trim().min(3).max(500),
}).refine((d) => Boolean(d.targetUserId || d.targetMessageId), {
  message: 'targetUserId or targetMessageId is required',
});

export const registerPushTokenSchema = z.object({
  deviceId: z.string().uuid().optional(),
  pushToken: z.string().trim().min(5).max(512),
});

export const createStatusSchema = z.object({
  mediaKey: z.string().trim().max(255).nullable().optional(),
  caption: z.string().trim().max(500).nullable().optional(),
  backgroundColor: z.string().trim().max(20).nullable().optional(),
}).refine((d) => Boolean(d.mediaKey || d.caption), {
  message: 'Status must include caption or media',
});
