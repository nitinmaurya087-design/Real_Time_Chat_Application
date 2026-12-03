import type { ConversationDTO, MessageDTO } from '@realtime/contracts';

export function getConversationDisplay(conv: ConversationDTO, currentUserId: string) {
  if (conv.type === 'GROUP') {
    return {
      title: conv.title || 'Untitled Group',
      subtitle: `${conv.members.length} members`,
      bio: conv.description || 'Group conversation',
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
    bio: other?.username ? `@${other.username}` : '',
    online: Boolean(other?.online),
    otherUserId: other?.userId ?? null,
  };
}

export function formatTime(iso: string): string {
  const date = new Date(iso);
  return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

export function formatDateSeparator(iso: string): string {
  const d = new Date(iso);
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const target = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const diffDays = Math.round((today.getTime() - target.getTime()) / (1000 * 60 * 60 * 24));
  if (diffDays === 0) return 'Today';
  if (diffDays === 1) return 'Yesterday';
  return d.toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' });
}

export function isSameDay(a: string, b: string): boolean {
  const da = new Date(a);
  const db = new Date(b);
  return (
    da.getFullYear() === db.getFullYear() &&
    da.getMonth() === db.getMonth() &&
    da.getDate() === db.getDate()
  );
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
