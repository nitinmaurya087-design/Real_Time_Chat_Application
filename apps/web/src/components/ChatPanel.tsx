import { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Check,
  CheckCheck,
  Mic,
  Paperclip,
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
import { formatTime, getConversationDisplay, getReceiptState } from '../lib/helpers';
import type { RealtimeSocket } from '../lib/socket';

export function ChatPanel({
  conversation,
  messages,
  currentUserId,
  socket,
  typingUsers,
  loadingMessages,
  onBack,
  onOptimisticSend,
  onMessageUpdated,
  onBlockUser,
}: {
  conversation: ConversationDTO;
  messages: MessageDTO[];
  currentUserId: string;
  socket: RealtimeSocket | null;
  typingUsers: string[];
  loadingMessages: boolean;
  onBack: () => void;
  onOptimisticSend: (msg: MessageDTO) => void;
  onMessageUpdated: (msg: MessageDTO) => void;
  onBlockUser: (userId: string) => void;
}) {
  const [text, setText] = useState('');
  const [replyTo, setReplyTo] = useState<MessageDTO | null>(null);
  const [editingMsg, setEditingMsg] = useState<MessageDTO | null>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<MessageDTO[] | null>(null);
  const [recording, setRecording] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);

  const bottomRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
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

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    setErrorBanner(null);
    try {
      const uploaded = await api.uploadMedia(file);
      const msgType = file.type.startsWith('image/')
        ? 'IMAGE'
        : file.type.startsWith('video/')
          ? 'VIDEO'
          : file.type.startsWith('audio/')
            ? 'AUDIO'
            : 'DOCUMENT';
      await sendMessage(file.name, msgType, [uploaded.id]);
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : 'Upload failed');
    } finally {
      setUploading(false);
      e.target.value = '';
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
        const uploaded = await api.uploadMedia(file, Date.now() - startedAt);
        await sendMessage('Voice message', 'VOICE', [uploaded.id]);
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

  return (
    <div className="flex flex-col h-full bg-slate-50 dark:bg-slate-950">
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-3 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800">
        <div className="flex items-center gap-3">
          <button
            onClick={onBack}
            className="md:hidden p-1.5 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
            aria-label="Back to chats"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div className="relative w-10 h-10 rounded-full bg-gradient-to-br from-sky-500 to-emerald-500 text-white font-semibold flex items-center justify-center">
            {display.title.slice(0, 2).toUpperCase()}
            {display.online && (
              <span className="absolute bottom-0 right-0 w-3 h-3 bg-emerald-500 border-2 border-white dark:border-slate-900 rounded-full" />
            )}
          </div>
          <div>
            <h2 className="font-semibold text-sm text-slate-900 dark:text-white">{display.title}</h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {typingUsers.length > 0 ? (
                <span className="text-emerald-500 font-medium">Typing...</span>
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
            title="Search in conversation"
          >
            <Search className="w-4 h-4" />
          </button>
          <button
            onClick={() =>
              socket?.emit('call:signal', {
                conversationId: conversation.id,
                callId: crypto.randomUUID(),
                callType: 'VOICE',
                signalType: 'RINGING',
              })
            }
            className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
            title="Start voice call"
          >
            <Phone className="w-4 h-4" />
          </button>
          <button
            onClick={() =>
              socket?.emit('call:signal', {
                conversationId: conversation.id,
                callId: crypto.randomUUID(),
                callType: 'VIDEO',
                signalType: 'RINGING',
              })
            }
            className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
            title="Start video call"
          >
            <Video className="w-4 h-4" />
          </button>
          {display.otherUserId && (
            <button
              onClick={() => onBlockUser(display.otherUserId!)}
              className="px-2.5 py-1 text-xs text-red-500 hover:bg-red-50 dark:hover:bg-red-950/40 rounded-lg"
            >
              Block
            </button>
          )}
        </div>
      </div>

      {searchOpen && (
        <div className="px-4 py-2 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 flex items-center gap-2">
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => runSearch(e.target.value)}
            placeholder="Search messages..."
            className="flex-1 px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-sm text-slate-900 dark:text-white focus:outline-none"
          />
          <button
            onClick={() => {
              setSearchOpen(false);
              setSearchResults(null);
            }}
            className="text-xs text-slate-500"
          >
            Close
          </button>
        </div>
      )}

      {errorBanner && (
        <div className="px-4 py-2 bg-red-50 dark:bg-red-950/60 text-red-600 dark:text-red-300 text-xs flex justify-between">
          <span>{errorBanner}</span>
          <button onClick={() => setErrorBanner(null)}>Dismiss</button>
        </div>
      )}

      {/* Timeline */}
      <div className="flex-1 overflow-y-auto p-4 space-y-2.5">
        {loadingMessages ? (
          <div className="space-y-3 animate-pulse">
            {[1, 2, 3, 4].map((i) => (
              <div
                key={i}
                className={`h-12 rounded-2xl w-2/3 ${
                  i % 2 === 0
                    ? 'ml-auto bg-sky-200/40 dark:bg-sky-900/30'
                    : 'bg-slate-200 dark:bg-slate-800'
                }`}
              />
            ))}
          </div>
        ) : displayedMessages.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-slate-400 text-sm">
            No messages yet. Say hello!
          </div>
        ) : (
          displayedMessages.map((m) => {
            const isMine = m.senderId === currentUserId;
            const receipt = isMine ? getReceiptState(m, currentUserId) : null;
            const isDeleted = Boolean(m.deletedForEveryoneAt);

            return (
              <div key={m.id} className={`flex flex-col ${isMine ? 'items-end' : 'items-start'}`}>
                <div
                  className={`group relative max-w-[78%] rounded-2xl px-3.5 py-2 shadow-sm ${
                    isMine
                      ? 'bg-gradient-to-br from-sky-500 to-sky-600 text-white rounded-br-sm'
                      : 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-200/80 dark:border-slate-700 rounded-bl-sm'
                  }`}
                >
                  {conversation.type === 'GROUP' && !isMine && (
                    <p className="text-[11px] font-semibold text-sky-500 mb-0.5">
                      {m.senderDisplayName || m.senderUsername}
                    </p>
                  )}

                  {m.replyTo && (
                    <div className="mb-1.5 pl-2 border-l-2 border-white/60 dark:border-sky-400 text-xs opacity-80 truncate">
                      {m.replyTo.body ?? 'Attachment'}
                    </div>
                  )}

                  {isDeleted ? (
                    <p className="text-xs italic opacity-75">This message was deleted</p>
                  ) : (
                    <>
                      {m.attachments.map((att) => (
                        <div key={att.id} className="mb-1.5">
                          {att.mimeType.startsWith('image/') ? (
                            <img
                              src={mediaUrlWithAuth(att.url)}
                              alt={att.originalName}
                              className="max-h-56 rounded-lg object-cover"
                            />
                          ) : att.mimeType.startsWith('audio/') ? (
                            <audio controls src={mediaUrlWithAuth(att.url)} className="max-w-full" />
                          ) : (
                            <a
                              href={mediaUrlWithAuth(att.url)}
                              target="_blank"
                              rel="noreferrer"
                              className="underline text-xs"
                            >
                              📎 {att.originalName}
                            </a>
                          )}
                        </div>
                      ))}
                      {m.body && <p className="text-sm whitespace-pre-wrap break-words">{m.body}</p>}
                    </>
                  )}

                  <div className="flex items-center justify-end gap-1.5 mt-1 text-[10px] opacity-75">
                    {m.editedAt && <span>edited</span>}
                    <span>{formatTime(m.createdAt)}</span>
                    {isMine && receipt === 'read' && <CheckCheck className="w-3.5 h-3.5 text-emerald-200" />}
                    {isMine && receipt === 'delivered' && <CheckCheck className="w-3.5 h-3.5" />}
                    {isMine && (receipt === 'sent' || receipt === 'sending') && <Check className="w-3.5 h-3.5" />}
                  </div>

                  {!isDeleted && (
                    <div className="hidden group-hover:flex items-center gap-1 absolute -top-3 right-2 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-full px-1.5 py-0.5 shadow text-slate-600 dark:text-slate-300">
                      <button onClick={() => setReplyTo(m)} title="Reply" className="p-0.5 hover:text-sky-500">
                        <Reply className="w-3 h-3" />
                      </button>
                      <button
                        onClick={() => api.toggleReaction(m.id, '👍').then(onMessageUpdated)}
                        title="React 👍"
                        className="p-0.5 hover:text-sky-500"
                      >
                        <Smile className="w-3 h-3" />
                      </button>
                      {isMine && (
                        <button
                          onClick={() =>
                            api.deleteMessage(m.id, 'everyone').then(onMessageUpdated)
                          }
                          title="Delete for everyone"
                          className="p-0.5 hover:text-red-500"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                  )}
                </div>

                {m.reactions.length > 0 && (
                  <div className="flex gap-1 mt-0.5 px-1">
                    {m.reactions.map((r, idx) => (
                      <span
                        key={idx}
                        className="text-xs bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-full px-1.5 py-0.5 shadow-sm"
                      >
                        {r.emoji}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            );
          })
        )}
        <div ref={bottomRef} />
      </div>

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

      {/* Composer */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (text.trim()) void sendMessage(text.trim());
        }}
        className="p-3 bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 flex items-center gap-2"
      >
        <input
          ref={fileInputRef}
          type="file"
          className="hidden"
          onChange={handleFileChange}
        />
        <button
          type="button"
          disabled={uploading}
          onClick={() => fileInputRef.current?.click()}
          className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
          title="Attach file"
        >
          <Paperclip className="w-5 h-5" />
        </button>

        <button
          type="button"
          onClick={toggleVoiceRecording}
          className={`p-2 rounded-lg transition ${
            recording
              ? 'bg-red-500 text-white animate-pulse'
              : 'text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800'
          }`}
          title={recording ? 'Stop recording' : 'Record voice note'}
        >
          {recording ? <Square className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
        </button>

        <input
          type="text"
          value={text}
          onChange={(e) => handleTyping(e.target.value)}
          placeholder={uploading ? 'Uploading attachment...' : 'Type a message...'}
          className="flex-1 px-4 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-sky-500"
        />

        <button
          type="submit"
          disabled={!text.trim()}
          className="p-2.5 rounded-xl bg-gradient-to-r from-sky-500 to-emerald-500 text-white disabled:opacity-40 transition"
          aria-label="Send message"
        >
          <Send className="w-4 h-4" />
        </button>
      </form>
    </div>
  );
}
