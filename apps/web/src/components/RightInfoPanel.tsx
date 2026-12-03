import { Bell, BellOff, FileText, Flag, Pin, ShieldBan, Users, X } from 'lucide-react';
import type { ConversationDTO, MessageDTO } from '@realtime/contracts';
import { mediaUrlWithAuth } from '../lib/api';
import { getConversationDisplay } from '../lib/helpers';

export function RightInfoPanel({
  conversation,
  messages,
  currentUserId,
  onClose,
  onToggleMute,
  onTogglePin,
  onBlockUser,
  onReportUser,
}: {
  conversation: ConversationDTO;
  messages: MessageDTO[];
  currentUserId: string;
  onClose: () => void;
  onToggleMute: () => void;
  onTogglePin: () => void;
  onBlockUser: (userId: string) => void;
  onReportUser: (userId: string) => void;
}) {
  const display = getConversationDisplay(conversation, currentUserId);
  const allAttachments = messages.flatMap((m) => m.attachments);
  const mediaAttachments = allAttachments.filter(
    (a) => a.mimeType.startsWith('image/') || a.mimeType.startsWith('video/'),
  );
  const docAttachments = allAttachments.filter(
    (a) => !a.mimeType.startsWith('image/') && !a.mimeType.startsWith('video/'),
  );

  return (
    <aside className="fixed inset-0 z-40 lg:static lg:z-auto w-full lg:w-80 bg-white dark:bg-slate-900 border-l border-slate-200 dark:border-slate-800 flex flex-col h-full overflow-y-auto shrink-0">
      <div className="flex items-center justify-between px-4 py-3.5 border-b border-slate-200 dark:border-slate-800">
        <h3 className="font-semibold text-sm text-slate-900 dark:text-white">
          {conversation.type === 'GROUP' ? 'Group Info' : 'Contact Info'}
        </h3>
        <button
          onClick={onClose}
          className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
          aria-label="Close info panel"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Profile Header */}
      <div className="p-6 flex flex-col items-center text-center border-b border-slate-100 dark:border-slate-800">
        <div className="w-20 h-20 rounded-full bg-gradient-to-br from-sky-500 to-emerald-500 text-white text-2xl font-bold flex items-center justify-center shadow-md">
          {display.title.slice(0, 2).toUpperCase()}
        </div>
        <h4 className="mt-3 font-bold text-base text-slate-900 dark:text-white">{display.title}</h4>
        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{display.subtitle}</p>
        {display.bio && (
          <p className="text-xs text-slate-600 dark:text-slate-300 mt-2 bg-slate-50 dark:bg-slate-800/70 px-3 py-1.5 rounded-lg">
            {display.bio}
          </p>
        )}
      </div>

      {/* Quick Actions */}
      <div className="p-4 space-y-2 border-b border-slate-100 dark:border-slate-800">
        <button
          onClick={onToggleMute}
          className="w-full flex items-center justify-between px-3 py-2.5 rounded-xl hover:bg-slate-50 dark:hover:bg-slate-800 text-sm"
        >
          <span className="flex items-center gap-2.5 text-slate-700 dark:text-slate-200">
            {conversation.mutedUntil ? (
              <BellOff className="w-4 h-4 text-amber-500" />
            ) : (
              <Bell className="w-4 h-4 text-slate-500" />
            )}
            Mute Notifications
          </span>
          <span className="text-xs text-slate-400">
            {conversation.mutedUntil ? 'Muted' : 'Off'}
          </span>
        </button>

        <button
          onClick={onTogglePin}
          className="w-full flex items-center justify-between px-3 py-2.5 rounded-xl hover:bg-slate-50 dark:hover:bg-slate-800 text-sm"
        >
          <span className="flex items-center gap-2.5 text-slate-700 dark:text-slate-200">
            <Pin className="w-4 h-4 text-sky-500" />
            Pin Conversation
          </span>
          <span className="text-xs text-slate-400">
            {conversation.pinnedAt ? 'Pinned' : 'Off'}
          </span>
        </button>
      </div>

      {/* Shared Media */}
      <div className="p-4 border-b border-slate-100 dark:border-slate-800">
        <h5 className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-2.5">
          Shared Media ({mediaAttachments.length})
        </h5>
        {mediaAttachments.length === 0 ? (
          <p className="text-xs text-slate-400">No shared photos or videos yet.</p>
        ) : (
          <div className="grid grid-cols-3 gap-1.5">
            {mediaAttachments.slice(0, 6).map((a) => (
              <a
                key={a.id}
                href={mediaUrlWithAuth(a.url)}
                target="_blank"
                rel="noreferrer"
                className="aspect-square rounded-lg overflow-hidden bg-slate-100 dark:bg-slate-800"
              >
                <img
                  src={mediaUrlWithAuth(a.url)}
                  alt={a.originalName}
                  className="w-full h-full object-cover"
                />
              </a>
            ))}
          </div>
        )}
      </div>

      {/* Shared Documents */}
      <div className="p-4 border-b border-slate-100 dark:border-slate-800">
        <h5 className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-2.5">
          Documents & Audio ({docAttachments.length})
        </h5>
        {docAttachments.length === 0 ? (
          <p className="text-xs text-slate-400">No shared documents.</p>
        ) : (
          <div className="space-y-1.5">
            {docAttachments.slice(0, 5).map((d) => (
              <a
                key={d.id}
                href={mediaUrlWithAuth(d.url)}
                target="_blank"
                rel="noreferrer"
                className="flex items-center gap-2 p-2 rounded-lg bg-slate-50 dark:bg-slate-800/70 text-xs text-sky-600 dark:text-sky-400 hover:underline truncate"
              >
                <FileText className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">{d.originalName}</span>
              </a>
            ))}
          </div>
        )}
      </div>

      {/* Group Members */}
      {conversation.type === 'GROUP' && (
        <div className="p-4 border-b border-slate-100 dark:border-slate-800">
          <h5 className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-2.5 flex items-center gap-1.5">
            <Users className="w-3.5 h-3.5" /> Members ({conversation.members.length})
          </h5>
          <div className="space-y-2">
            {conversation.members.map((m) => (
              <div key={m.userId} className="flex items-center justify-between text-xs">
                <div>
                  <p className="font-medium text-slate-800 dark:text-slate-200">{m.displayName}</p>
                  <p className="text-slate-400">@{m.username}</p>
                </div>
                <span className="px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-[10px] font-medium text-slate-500">
                  {m.role}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Safety Actions */}
      {display.otherUserId && (
        <div className="p-4 space-y-2 mt-auto">
          <button
            onClick={() => onBlockUser(display.otherUserId!)}
            className="w-full flex items-center gap-2 px-3 py-2.5 rounded-xl text-xs font-medium text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30"
          >
            <ShieldBan className="w-4 h-4" /> Block {display.title}
          </button>
          <button
            onClick={() => onReportUser(display.otherUserId!)}
            className="w-full flex items-center gap-2 px-3 py-2.5 rounded-xl text-xs font-medium text-amber-600 dark:text-amber-400 hover:bg-amber-50 dark:hover:bg-amber-950/30"
          >
            <Flag className="w-4 h-4" /> Report User
          </button>
        </div>
      )}
    </aside>
  );
}
