import { useEffect, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  Check,
  CheckCheck,
  FileText,
  Forward,
  Image as ImageIcon,
  Info,
  Mic,
  Paperclip,
  Pencil,
  Phone,
  Reply,
  Search,
  Send,
  Smile,
  Square,
  Trash2,
  Video,
  X,
} from 'lucide-react';
import type { ConversationDTO, MessageDTO } from '@realtime/contracts';
import { api, mediaUrlWithAuth } from '../lib/api';
import {
  formatDateSeparator,
  formatTime,
  getConversationDisplay,
  getReceiptState,
  isSameDay,
} from '../lib/helpers';
import type { RealtimeSocket } from '../lib/socket';

const QUICK_EMOJIS = ['👍', '❤️', '😂', '😮', '😢', '🙏', '🔥', '🎉', '👏', '✅', '🚀', '💯'];

export function ChatPanel({
  conversation,
  messages,
  currentUserId,
  socket,
  typingUsers,
  loadingMessages,
  infoOpen,
  onToggleInfo,
  onBack,
  onOptimisticSend,
  onMessageUpdated,
  onStartCall,
  onForwardMessage,
}: {
  conversation: ConversationDTO;
  messages: MessageDTO[];
  currentUserId: string;
  socket: RealtimeSocket | null;
  typingUsers: string[];
  loadingMessages: boolean;
  infoOpen: boolean;
  onToggleInfo: () => void;
  onBack: () => void;
  onOptimisticSend: (msg: MessageDTO) => void;
  onMessageUpdated: (msg: MessageDTO) => void;
  onStartCall: (callType: 'VOICE' | 'VIDEO') => void;
  onForwardMessage: (msg: MessageDTO) => void;
}) {
  const [text, setText] = useState('');
  const [replyTo, setReplyTo] = useState<MessageDTO | null>(null);
  const [editingMsg, setEditingMsg] = useState<MessageDTO | null>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<MessageDTO[] | null>(null);
  const [recording, setRecording] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const [pendingFile, setPendingFile] = useState<{ file: File; previewUrl: string | null } | null>(
    null,
  );
  const [showEmojiPicker, setShowEmojiPicker] = useState(false);
  const [showAttachMenu, setShowAttachMenu] = useState(false);
  const [showScrollBottom, setShowScrollBottom] = useState(false);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);

  const timelineRef = useRef<HTMLDivElement>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  const mediaInputRef = useRef<HTMLInputElement>(null);
  const docInputRef = useRef<HTMLInputElement>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const typingTimeoutRef = useRef<number | null>(null);

  const display = getConversationDisplay(conversation, currentUserId);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, conversation.id]);

  useEffect(() => {
    const maxSeq = messages[messages.length - 1]?.sequence ?? 0;
    if (maxSeq > 0 && socket?.connected) {
      socket.emit('receipt:read', { conversationId: conversation.id, upToSequence: maxSeq });
    }
  }, [conversation.id, messages, socket]);

  const handleScroll = () => {
    const el = timelineRef.current;
    if (!el) return;
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    setShowScrollBottom(distanceFromBottom > 240);
  };

  const handleTyping = (val: string) => {
    setText(val);
    if (!socket?.connected) return;
    socket.emit('typing:start', { conversationId: conversation.id });
    if (typingTimeoutRef.current) window.clearTimeout(typingTimeoutRef.current);
    typingTimeoutRef.current = window.setTimeout(() => {
      socket.emit('typing:stop', { conversationId: conversation.id });
    }, 1800);
  };

  const sendMessage = async (
    body: string | null,
    type: MessageDTO['type'] = 'TEXT',
    attachmentIds?: string[],
  ) => {
    setErrorBanner(null);
    if (editingMsg && body) {
      try {
        const updated = await api.editMessage(editingMsg.id, body);
        onMessageUpdated(updated);
        setEditingMsg(null);
        setText('');
      } catch (err) {
        setErrorBanner(err instanceof Error ? err.message : 'Failed to edit message');
      }
      return;
    }

    const clientMessageId = crypto.randomUUID();
    const optimistic: MessageDTO = {
      id: `temp-${clientMessageId}`,
      conversationId: conversation.id,
      senderId: currentUserId,
      clientMessageId,
      type,
      body,
      replyToId: replyTo?.id ?? null,
      replyTo: replyTo
        ? { id: replyTo.id, senderId: replyTo.senderId, type: replyTo.type, body: replyTo.body }
        : null,
      forwardedFromId: null,
      sequence: (messages[messages.length - 1]?.sequence ?? 0) + 1,
      editedAt: null,
      deletedForEveryoneAt: null,
      createdAt: new Date().toISOString(),
      attachments: [],
      reactions: [],
      receipts: [],
    };
    onOptimisticSend(optimistic);
    setText('');
    setReplyTo(null);
    setShowEmojiPicker(false);

    if (socket?.connected) {
      socket.emit('message:send', {
        conversationId: conversation.id,
        clientMessageId,
        type,
        body,
        attachmentIds,
        replyToId: replyTo?.id ?? null,
      });
    } else {
      try {
        const res = await api.sendMessageRest(conversation.id, {
          clientMessageId,
          type,
          body,
          attachmentIds,
          replyToId: replyTo?.id ?? null,
        });
        onMessageUpdated(res.message);
      } catch (err) {
        setErrorBanner(err instanceof Error ? err.message : 'Send failed');
      }
    }
  };

  const handleFileSelected = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const previewUrl = file.type.startsWith('image/') ? URL.createObjectURL(file) : null;
    setPendingFile({ file, previewUrl });
    setShowAttachMenu(false);
    e.target.value = '';
  };

  const sendPendingFile = async () => {
    if (!pendingFile) return;
    const { file, previewUrl } = pendingFile;
    setUploadProgress(25);
    setErrorBanner(null);
    try {
      const uploaded = await api.uploadMedia(file);
      setUploadProgress(90);
      const msgType = file.type.startsWith('image/')
        ? 'IMAGE'
        : file.type.startsWith('video/')
          ? 'VIDEO'
          : file.type.startsWith('audio/')
            ? 'AUDIO'
            : 'DOCUMENT';
      await sendMessage(text.trim() || file.name, msgType, [uploaded.id]);
      if (previewUrl) URL.revokeObjectURL(previewUrl);
      setPendingFile(null);
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : 'Upload failed');
    } finally {
      setUploadProgress(null);
    }
  };

  const toggleVoiceRecording = async () => {
    if (recording && mediaRecorderRef.current) {
      mediaRecorderRef.current.stop();
      setRecording(false);
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      audioChunksRef.current = [];
      const startedAt = Date.now();
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) audioChunksRef.current.push(ev.data);
      };
      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(audioChunksRef.current, { type: 'audio/webm' });
        const file = new File([blob], `voice-${Date.now()}.webm`, { type: 'audio/webm' });
        setUploadProgress(50);
        try {
          const uploaded = await api.uploadMedia(file, Date.now() - startedAt);
          await sendMessage('Voice message', 'VOICE', [uploaded.id]);
        } finally {
          setUploadProgress(null);
        }
      };
      mediaRecorderRef.current = recorder;
      recorder.start();
      setRecording(true);
    } catch {
      setErrorBanner('Microphone permission denied or unavailable');
    }
  };

  const runSearch = async (q: string) => {
    setSearchQuery(q);
    if (!q.trim()) {
      setSearchResults(null);
      return;
    }
    const res = await api.searchMessages(conversation.id, q);
    setSearchResults(res.messages);
  };

  const displayedMessages = searchResults ?? messages;
  const myMember = conversation.members.find((m) => m.userId === currentUserId);
  const lastReadSeq = myMember?.lastReadSequence ?? 0;

  return (
    <div className="flex flex-col h-full bg-[#efeae2] dark:bg-[#0b141a] relative">
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-2.5 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 shrink-0">
        <div
          onClick={onToggleInfo}
          className="flex items-center gap-3 cursor-pointer min-w-0"
          role="button"
          tabIndex={0}
          onKeyDown={(e) => e.key === 'Enter' && onToggleInfo()}
        >
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onBack();
            }}
            className="md:hidden p-1.5 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
            aria-label="Back to chats"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div className="relative w-10 h-10 rounded-full bg-gradient-to-br from-sky-500 to-emerald-500 text-white font-semibold flex items-center justify-center shrink-0">
            {display.title.slice(0, 2).toUpperCase()}
            {display.online && (
              <span className="absolute bottom-0 right-0 w-2.5 h-2.5 bg-emerald-500 border-2 border-white dark:border-slate-900 rounded-full" />
            )}
          </div>
          <div className="min-w-0">
            <h2 className="font-semibold text-sm text-slate-900 dark:text-white truncate">
              {display.title}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
              {typingUsers.length > 0 ? (
                <span className="text-emerald-600 dark:text-emerald-400 font-medium">typing...</span>
              ) : (
                display.subtitle
              )}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1">
          <button
            onClick={() => {
              setSearchOpen(!searchOpen);
              setSearchResults(null);
            }}
            className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
            title="Search messages"
          >
            <Search className="w-4 h-4" />
          </button>
          <button
            onClick={() => onStartCall('VOICE')}
            className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
            title="Voice call"
          >
            <Phone className="w-4 h-4" />
          </button>
          <button
            onClick={() => onStartCall('VIDEO')}
            className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
            title="Video call"
          >
            <Video className="w-4 h-4" />
          </button>
          <button
            onClick={onToggleInfo}
            className={`p-2 rounded-lg transition ${
              infoOpen
                ? 'bg-sky-500/15 text-sky-600 dark:text-sky-400'
                : 'text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
            title="Conversation info"
          >
            <Info className="w-4 h-4" />
          </button>
        </div>
      </div>

      {searchOpen && (
        <div className="px-4 py-2 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 flex items-center gap-2">
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => runSearch(e.target.value)}
            placeholder="Search in conversation..."
            className="flex-1 px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-sm text-slate-900 dark:text-white focus:outline-none"
          />
          <button
            onClick={() => {
              setSearchOpen(false);
              setSearchResults(null);
            }}
            className="text-xs text-slate-500 hover:text-slate-800"
          >
            Close
          </button>
        </div>
      )}

      {errorBanner && (
        <div className="px-4 py-2 bg-red-50 dark:bg-red-950/70 text-red-600 dark:text-red-300 text-xs flex justify-between items-center">
          <span>{errorBanner}</span>
          <button onClick={() => setErrorBanner(null)} className="font-semibold">
            Dismiss
          </button>
        </div>
      )}

      {/* Message Timeline */}
      <div
        ref={timelineRef}
        onScroll={handleScroll}
        className="flex-1 overflow-y-auto px-4 py-3 space-y-2"
      >
        {loadingMessages ? (
          <div className="space-y-3 animate-pulse">
            {[1, 2, 3, 4].map((i) => (
              <div
                key={i}
                className={`h-12 rounded-2xl w-2/3 ${
                  i % 2 === 0 ? 'ml-auto bg-sky-200/50 dark:bg-sky-900/30' : 'bg-white/70 dark:bg-slate-800'
                }`}
              />
            ))}
          </div>
        ) : displayedMessages.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-slate-500 dark:text-slate-400 text-sm">
            <div className="px-4 py-2 rounded-full bg-white/80 dark:bg-slate-900/80 shadow-sm text-xs">
              No messages yet. Say hello!
            </div>
          </div>
        ) : (
          displayedMessages.map((m, idx) => {
            const prev = displayedMessages[idx - 1];
            const showDate = !prev || !isSameDay(prev.createdAt, m.createdAt);
            const showUnreadDivider =
              lastReadSeq > 0 &&
              m.senderId !== currentUserId &&
              m.sequence > lastReadSeq &&
              (!prev || prev.sequence <= lastReadSeq);

            const isMine = m.senderId === currentUserId;
            const receipt = isMine ? getReceiptState(m, currentUserId) : null;
            const isDeleted = Boolean(m.deletedForEveryoneAt);

            return (
              <div key={m.id}>
                {showDate && (
                  <div className="flex justify-center my-3">
                    <span className="px-3 py-1 rounded-lg bg-white/90 dark:bg-slate-800/90 text-[11px] font-medium text-slate-600 dark:text-slate-300 shadow-sm">
                      {formatDateSeparator(m.createdAt)}
                    </span>
                  </div>
                )}

                {showUnreadDivider && (
                  <div className="flex items-center gap-2 my-3">
                    <div className="flex-1 h-px bg-sky-400/50" />
                    <span className="text-[11px] font-semibold text-sky-600 dark:text-sky-400 px-2 py-0.5 rounded-full bg-white/80 dark:bg-slate-900/80">
                      Unread messages
                    </span>
                    <div className="flex-1 h-px bg-sky-400/50" />
                  </div>
                )}

                <div className={`flex flex-col ${isMine ? 'items-end' : 'items-start'}`}>
                  <div
                    className={`group relative max-w-[78%] sm:max-w-[65%] rounded-2xl px-3.5 py-2 shadow-sm ${
                      isMine
                        ? 'bg-[#d9fdd3] dark:bg-[#005c4b] text-slate-900 dark:text-slate-50 rounded-tr-xs'
                        : 'bg-white dark:bg-[#202c33] text-slate-900 dark:text-slate-100 rounded-tl-xs'
                    }`}
                  >
                    {conversation.type === 'GROUP' && !isMine && (
                      <p className="text-[11px] font-semibold text-sky-600 dark:text-sky-400 mb-0.5">
                        {m.senderDisplayName || m.senderUsername}
                      </p>
                    )}

                    {m.replyTo && (
                      <div className="mb-1.5 pl-2.5 py-1 pr-2 rounded bg-black/5 dark:bg-white/5 border-l-4 border-sky-500 text-xs opacity-85 truncate">
                        {m.replyTo.body ?? 'Attachment'}
                      </div>
                    )}

                    {isDeleted ? (
                      <p className="text-xs italic opacity-70">This message was deleted</p>
                    ) : (
                      <>
                        {m.attachments.map((att) => (
                          <div key={att.id} className="mb-1.5">
                            {att.mimeType.startsWith('image/') ? (
                              <img
                                src={mediaUrlWithAuth(att.url)}
                                alt={att.originalName}
                                className="max-h-60 rounded-lg object-cover"
                              />
                            ) : att.mimeType.startsWith('audio/') ? (
                              <audio controls src={mediaUrlWithAuth(att.url)} className="max-w-full" />
                            ) : (
                              <a
                                href={mediaUrlWithAuth(att.url)}
                                target="_blank"
                                rel="noreferrer"
                                className="flex items-center gap-1.5 underline text-xs"
                              >
                                <FileText className="w-4 h-4" />
                                {att.originalName}
                              </a>
                            )}
                          </div>
                        ))}
                        {m.body && <p className="text-sm whitespace-pre-wrap break-words">{m.body}</p>}
                      </>
                    )}

                    <div className="flex items-center justify-end gap-1 mt-1 text-[10px] text-slate-500 dark:text-slate-300/80">
                      {m.editedAt && <span>edited</span>}
                      <span>{formatTime(m.createdAt)}</span>
                      {isMine && receipt === 'read' && (
                        <CheckCheck className="w-3.5 h-3.5 text-sky-500 dark:text-sky-300" />
                      )}
                      {isMine && receipt === 'delivered' && <CheckCheck className="w-3.5 h-3.5" />}
                      {isMine && (receipt === 'sent' || receipt === 'sending') && (
                        <Check className="w-3.5 h-3.5" />
                      )}
                    </div>

                    {!isDeleted && (
                      <div className="hidden group-hover:flex items-center gap-1 absolute -top-3.5 right-2 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-full px-2 py-0.5 shadow text-slate-600 dark:text-slate-300 z-10">
                        <button onClick={() => setReplyTo(m)} title="Reply" className="p-0.5 hover:text-sky-500">
                          <Reply className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => onForwardMessage(m)}
                          title="Forward"
                          className="p-0.5 hover:text-sky-500"
                        >
                          <Forward className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => api.toggleReaction(m.id, '👍').then(onMessageUpdated)}
                          title="React 👍"
                          className="p-0.5 hover:text-sky-500"
                        >
                          <Smile className="w-3.5 h-3.5" />
                        </button>
                        {isMine && (
                          <>
                            <button
                              onClick={() => {
                                setEditingMsg(m);
                                setText(m.body ?? '');
                              }}
                              title="Edit"
                              className="p-0.5 hover:text-sky-500"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <button
                              onClick={() => api.deleteMessage(m.id, 'everyone').then(onMessageUpdated)}
                              title="Delete for everyone"
                              className="p-0.5 hover:text-red-500"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </>
                        )}
                      </div>
                    )}
                  </div>

                  {m.reactions.length > 0 && (
                    <div className="flex gap-1 mt-0.5 px-1">
                      {m.reactions.map((r, rIdx) => (
                        <span
                          key={rIdx}
                          className="text-xs bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-full px-1.5 py-0.5 shadow-sm"
                        >
                          {r.emoji}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            );
          })
        )}
        <div ref={bottomRef} />
      </div>

      {showScrollBottom && (
        <button
          onClick={() => bottomRef.current?.scrollIntoView({ behavior: 'smooth' })}
          className="absolute bottom-20 right-5 p-2.5 rounded-full bg-white dark:bg-slate-800 shadow-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:text-sky-500"
          aria-label="Scroll to latest"
        >
          <ArrowDown className="w-4 h-4" />
        </button>
      )}

      {/* File Preview Before Sending */}
      {pendingFile && (
        <div className="px-4 py-3 bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            {pendingFile.previewUrl ? (
              <img
                src={pendingFile.previewUrl}
                alt="Preview"
                className="w-12 h-12 rounded-lg object-cover"
              />
            ) : (
              <div className="w-12 h-12 rounded-lg bg-sky-500/10 text-sky-600 flex items-center justify-center">
                <FileText className="w-6 h-6" />
              </div>
            )}
            <div className="min-w-0">
              <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                {pendingFile.file.name}
              </p>
              <p className="text-[11px] text-slate-500">
                {(pendingFile.file.size / 1024).toFixed(1)} KB
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => {
                if (pendingFile.previewUrl) URL.revokeObjectURL(pendingFile.previewUrl);
                setPendingFile(null);
              }}
              className="px-2.5 py-1.5 text-xs text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg"
            >
              Cancel
            </button>
            <button
              onClick={sendPendingFile}
              className="px-3 py-1.5 text-xs font-semibold bg-sky-500 text-white rounded-lg"
            >
              Send File
            </button>
          </div>
        </div>
      )}

      {uploadProgress !== null && (
        <div className="h-1 bg-slate-200 dark:bg-slate-800">
          <div
            className="h-full bg-gradient-to-r from-sky-500 to-emerald-500 transition-all"
            style={{ width: `${uploadProgress}%` }}
          />
        </div>
      )}

      {/* Reply / Edit Banner */}
      {(replyTo || editingMsg) && (
        <div className="px-4 py-2 bg-slate-100 dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs">
          <span className="truncate text-slate-600 dark:text-slate-300">
            {editingMsg ? `Editing: ${editingMsg.body}` : `Replying to: ${replyTo?.body ?? 'Attachment'}`}
          </span>
          <button
            onClick={() => {
              setReplyTo(null);
              setEditingMsg(null);
            }}
          >
            <X className="w-4 h-4 text-slate-500" />
          </button>
        </div>
      )}

      {/* Emoji Picker Popover */}
      {showEmojiPicker && (
        <div className="absolute bottom-16 left-4 z-20 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl shadow-xl p-2.5 grid grid-cols-6 gap-1.5">
          {QUICK_EMOJIS.map((em) => (
            <button
              key={em}
              type="button"
              onClick={() => {
                setText((prev) => prev + em);
                setShowEmojiPicker(false);
              }}
              className="text-xl p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              {em}
            </button>
          ))}
        </div>
      )}

      {/* Attachment Menu Popover */}
      {showAttachMenu && (
        <div className="absolute bottom-16 left-14 z-20 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl shadow-xl p-2 w-48 space-y-1">
          <button
            type="button"
            onClick={() => mediaInputRef.current?.click()}
            className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-medium text-slate-700 dark:text-slate-200"
          >
            <ImageIcon className="w-4 h-4 text-sky-500" /> Photo or Video
          </button>
          <button
            type="button"
            onClick={() => docInputRef.current?.click()}
            className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-medium text-slate-700 dark:text-slate-200"
          >
            <FileText className="w-4 h-4 text-emerald-500" /> Document / Audio
          </button>
        </div>
      )}

      {/* Composer */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (pendingFile) void sendPendingFile();
          else if (text.trim()) void sendMessage(text.trim());
        }}
        className="px-3 py-2.5 bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 flex items-end gap-2 shrink-0"
      >
        <input
          ref={mediaInputRef}
          type="file"
          accept="image/*,video/*"
          className="hidden"
          onChange={handleFileSelected}
        />
        <input
          ref={docInputRef}
          type="file"
          accept=".pdf,.txt,audio/*"
          className="hidden"
          onChange={handleFileSelected}
        />

        <button
          type="button"
          onClick={() => {
            setShowEmojiPicker(!showEmojiPicker);
            setShowAttachMenu(false);
          }}
          className="p-2.5 rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
          title="Emoji"
        >
          <Smile className="w-5 h-5" />
        </button>

        <button
          type="button"
          onClick={() => {
            setShowAttachMenu(!showAttachMenu);
            setShowEmojiPicker(false);
          }}
          className="p-2.5 rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
          title="Attach"
        >
          <Paperclip className="w-5 h-5" />
        </button>

        <textarea
          rows={1}
          value={text}
          onChange={(e) => handleTyping(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault();
              if (text.trim()) void sendMessage(text.trim());
            }
          }}
          placeholder="Type a message (Enter to send, Shift+Enter for new line)..."
          className="flex-1 max-h-28 resize-none px-4 py-2.5 rounded-2xl bg-slate-100 dark:bg-slate-800 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-sky-500"
        />

        {text.trim() || pendingFile ? (
          <button
            type="submit"
            className="p-2.5 rounded-full bg-gradient-to-r from-sky-500 to-emerald-500 text-white shadow-sm hover:opacity-95 transition"
            aria-label="Send message"
          >
            <Send className="w-4 h-4" />
          </button>
        ) : (
          <button
            type="button"
            onClick={toggleVoiceRecording}
            className={`p-2.5 rounded-full transition ${
              recording
                ? 'bg-red-500 text-white animate-pulse'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
            }`}
            title={recording ? 'Stop recording' : 'Record voice note'}
          >
            {recording ? <Square className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
          </button>
        )}
      </form>
    </div>
  );
}
