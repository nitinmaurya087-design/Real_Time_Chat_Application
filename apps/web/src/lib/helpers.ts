import type { ConversationDTO, MessageDTO } from '@realtime/contracts';

export function getConversationDisplay(conv: ConversationDTO, currentUserId: string) {
  if (conv.type === 'GROUP') {
    return {
      title: conv.title || 'Untitled Group',
      subtitle: `${conv.members.length} members`,
      online: false,
      otherUserId: null as string | null,
    };
  }
  const other = conv.members.find((m) => m.userId !== currentUserId) ?? conv.members[0];
  return {
    title: other?.displayName || other?.username || 'Unknown',
    subtitle: other?.online
      ? 'Online'
      : other?.lastSeen
        ? `Last seen ${formatTime(other.lastSeen)}`
        : 'Offline',
    online: Boolean(other?.online),
    otherUserId: other?.userId ?? null,
  };
}

export function formatTime(iso: string): string {
  const date = new Date(iso);
  return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

export function getReceiptState(
  msg: MessageDTO,
  currentUserId: string,
): 'sending' | 'sent' | 'delivered' | 'read' {
  if (msg.id.startsWith('temp-')) return 'sending';
  const others = msg.receipts.filter((r) => r.userId !== currentUserId);
  if (others.some((r) => r.readAt)) return 'read';
  if (others.some((r) => r.deliveredAt)) return 'delivered';
  return 'sent';
}
