import { describe, expect, it } from 'vitest';
import type { ConversationDTO, MessageDTO } from '@realtime/contracts';
import { getConversationDisplay, getReceiptState } from './helpers';

describe('web helpers', () => {
  it('resolves direct conversation title and online status', () => {
    const conv: ConversationDTO = {
      id: 'c1',
      type: 'DIRECT',
      title: null,
      description: null,
      avatarKey: null,
      createdBy: 'u1',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      lastMessage: null,
      unreadCount: 0,
      mutedUntil: null,
      archivedAt: null,
      pinnedAt: null,
      members: [
        {
          userId: 'u1',
          username: 'alice',
          displayName: 'Alice',
          avatarKey: null,
          role: 'MEMBER',
          joinedAt: new Date().toISOString(),
          lastReadSequence: 0,
        },
        {
          userId: 'u2',
          username: 'bob',
          displayName: 'Bob Builder',
          avatarKey: null,
          role: 'MEMBER',
          joinedAt: new Date().toISOString(),
          lastReadSequence: 0,
          online: true,
        },
      ],
    };

    const display = getConversationDisplay(conv, 'u1');
    expect(display.title).toBe('Bob Builder');
    expect(display.online).toBe(true);
    expect(display.subtitle).toBe('Online');
  });

  it('computes message receipt states accurately', () => {
    const baseMsg: MessageDTO = {
      id: 'm1',
      conversationId: 'c1',
      senderId: 'u1',
      clientMessageId: 'cm1',
      type: 'TEXT',
      body: 'Hi',
      replyToId: null,
      forwardedFromId: null,
      sequence: 1,
      editedAt: null,
      deletedForEveryoneAt: null,
      createdAt: new Date().toISOString(),
      attachments: [],
      reactions: [],
      receipts: [],
    };
    expect(getReceiptState(baseMsg, 'u1')).toBe('sent');
    expect(
      getReceiptState(
        { ...baseMsg, receipts: [{ userId: 'u2', deliveredAt: '2026-01-01', readAt: null }] },
        'u1',
      ),
    ).toBe('delivered');
    expect(
      getReceiptState(
        { ...baseMsg, receipts: [{ userId: 'u2', deliveredAt: '2026-01-01', readAt: '2026-01-01' }] },
        'u1',
      ),
    ).toBe('read');
  });
});
