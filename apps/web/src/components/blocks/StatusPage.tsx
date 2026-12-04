import { useEffect, useMemo, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Eye,
  Image as ImageIcon,
  Pause,
  Play,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import type { StatusDTO } from '@realtime/contracts';
import { api, mediaUrlWithAuth } from '@/lib/api';
import { formatTime } from '@/lib/helpers';
import { Avatar } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

const STATUS_COLORS = ['#0EA5E9', '#10B981', '#6366F1', '#EC4899', '#F59E0B', '#1E293B'];

export function StatusPage({ currentUserId, displayName }: { currentUserId: string; displayName: string }) {
  const [statuses, setStatuses] = useState<StatusDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [viewerGroup, setViewerGroup] = useState<{ items: StatusDTO[]; index: number } | null>(null);
  const [paused, setPaused] = useState(false);

  const [showCreate, setShowCreate] = useState(false);
  const [caption, setCaption] = useState('');
  const [bgColor, setBgColor] = useState(STATUS_COLORS[0]);
  const [mediaFile, setMediaFile] = useState<File | null>(null);
  const [publishing, setPublishing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadStatuses = async () => {
    setLoading(true);
    try {
      const list = await api.getStatuses();
      setStatuses(list);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadStatuses();
  }, []);

  const grouped = useMemo(() => {
    const q = search.trim().toLowerCase();
    const myItems: StatusDTO[] = [];
    const byUser = new Map<string, StatusDTO[]>();

    for (const s of statuses) {
      if (s.userId === currentUserId) {
        myItems.push(s);
        continue;
      }
      if (q && !s.displayName.toLowerCase().includes(q) && !s.username.toLowerCase().includes(q)) {
        continue;
      }
      const arr = byUser.get(s.userId) ?? [];
      arr.push(s);
      byUser.set(s.userId, arr);
    }

    const recent: StatusDTO[][] = [];
    const viewed: StatusDTO[][] = [];
    for (const items of byUser.values()) {
      const hasUnviewed = items.some((i) => !i.viewedByMe);
      if (hasUnviewed) recent.push(items);
      else viewed.push(items);
    }

    return { myItems, recent, viewed };
  }, [statuses, currentUserId, search]);

  useEffect(() => {
    if (!viewerGroup || paused) return;
    const current = viewerGroup.items[viewerGroup.index];
    if (current && !current.viewedByMe && current.userId !== currentUserId) {
      void api.viewStatus(current.id).catch(() => undefined);
      setStatuses((prev) =>
        prev.map((s) => (s.id === current.id ? { ...s, viewedByMe: true } : s)),
      );
    }
    const timer = window.setTimeout(() => {
      if (viewerGroup.index + 1 < viewerGroup.items.length) {
        setViewerGroup({ ...viewerGroup, index: viewerGroup.index + 1 });
      } else {
        setViewerGroup(null);
      }
    }, 5000);
    return () => window.clearTimeout(timer);
  }, [viewerGroup, paused, currentUserId]);

  const handlePublish = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!caption.trim() && !mediaFile) return;
    setPublishing(true);
    setError(null);
    try {
      let mediaKey: string | null = null;
      if (mediaFile) {
        const uploaded = await api.uploadMedia(mediaFile);
        mediaKey = uploaded.url;
      }
      await api.createStatus({
        caption: caption.trim() || undefined,
        backgroundColor: bgColor,
        mediaKey,
      });
      setCaption('');
      setMediaFile(null);
      setShowCreate(false);
      await loadStatuses();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to publish status');
    } finally {
      setPublishing(false);
    }
  };

  return (
    <div className="flex-1 flex flex-col md:flex-row h-full bg-slate-50 dark:bg-slate-950 overflow-hidden">
      {/* Left Status List */}
      <aside className="w-full md:w-96 bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800 flex flex-col h-full">
        <div className="p-4 border-b border-slate-200 dark:border-slate-800 space-y-3">
          <div className="flex items-center justify-between">
            <h1 className="text-lg font-bold tracking-tight">Status</h1>
            <Button size="sm" onClick={() => setShowCreate(true)}>
              <Plus className="w-4 h-4" /> Add Status
            </Button>
          </div>
          <div className="relative">
            <Search className="w-4 h-4 absolute left-3 top-3 text-slate-400" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search status updates..."
              className="pl-9"
            />
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-3 space-y-5">
          {/* My Status */}
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 px-2 mb-2">
              My Status
            </p>
            <button
              onClick={() =>
                grouped.myItems.length > 0
                  ? setViewerGroup({ items: grouped.myItems, index: 0 })
                  : setShowCreate(true)
              }
              className="w-full flex items-center gap-3 p-2.5 rounded-xl hover:bg-slate-50 dark:hover:bg-slate-800/60 text-left"
            >
              <Avatar
                name={displayName}
                ring={grouped.myItems.length > 0 ? 'unviewed' : 'none'}
              />
              <div className="flex-1 min-w-0">
                <p className="text-sm font-semibold text-slate-900 dark:text-white">My Status</p>
                <p className="text-xs text-slate-500">
                  {grouped.myItems.length > 0
                    ? `${grouped.myItems.length} active update(s) • ${formatTime(grouped.myItems[0].createdAt)}`
                    : 'Tap to add a 24-hour status update'}
                </p>
              </div>
            </button>
          </div>

          {loading ? (
            <p className="text-xs text-slate-400 px-2">Loading updates...</p>
          ) : grouped.recent.length === 0 && grouped.viewed.length === 0 ? (
            <div className="text-center py-10 px-4">
              <p className="text-sm font-medium text-slate-600 dark:text-slate-300">
                No recent updates
              </p>
              <p className="text-xs text-slate-400 mt-1">
                Status updates from your contacts expire automatically after 24 hours.
              </p>
            </div>
          ) : (
            <>
              {grouped.recent.length > 0 && (
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-emerald-600 dark:text-emerald-400 px-2 mb-2">
                    Recent Updates
                  </p>
                  {grouped.recent.map((items) => (
                    <button
                      key={items[0].userId}
                      onClick={() => setViewerGroup({ items, index: 0 })}
                      className="w-full flex items-center gap-3 p-2.5 rounded-xl hover:bg-slate-50 dark:hover:bg-slate-800/60 text-left"
                    >
                      <Avatar name={items[0].displayName} ring="unviewed" />
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-semibold truncate">{items[0].displayName}</p>
                        <p className="text-xs text-slate-500">{formatTime(items[0].createdAt)}</p>
                      </div>
                    </button>
                  ))}
                </div>
              )}

              {grouped.viewed.length > 0 && (
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 px-2 mb-2">
                    Viewed Updates
                  </p>
                  {grouped.viewed.map((items) => (
                    <button
                      key={items[0].userId}
                      onClick={() => setViewerGroup({ items, index: 0 })}
                      className="w-full flex items-center gap-3 p-2.5 rounded-xl hover:bg-slate-50 dark:hover:bg-slate-800/60 text-left"
                    >
                      <Avatar name={items[0].displayName} ring="viewed" />
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-semibold truncate">{items[0].displayName}</p>
                        <p className="text-xs text-slate-500">{formatTime(items[0].createdAt)}</p>
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </>
          )}
        </div>
      </aside>

      {/* Desktop Status Empty / Preview Pane */}
      <main className="hidden md:flex flex-1 flex-col items-center justify-center p-8 text-center">
        <div className="w-16 h-16 rounded-full bg-emerald-500/10 text-emerald-600 flex items-center justify-center mb-4">
          <Eye className="w-8 h-8" />
        </div>
        <h2 className="text-lg font-semibold text-slate-800 dark:text-white">
          Share 24-hour updates
        </h2>
        <p className="text-sm text-slate-500 max-w-sm mt-1">
          Select a contact on the left to view their status, or publish your own photo, video, or
          text update.
        </p>
      </main>

      {/* Full-Screen Status Viewer */}
      {viewerGroup && (
        <div className="fixed inset-0 z-50 bg-slate-950 flex flex-col items-center justify-center text-white">
          <div className="w-full max-w-lg h-full sm:h-[85vh] sm:rounded-3xl overflow-hidden relative flex flex-col justify-between bg-slate-900">
            {/* Progress Bars */}
            <div className="p-4 z-20 space-y-3 bg-gradient-to-b from-black/70 to-transparent">
              <div className="flex gap-1.5">
                {viewerGroup.items.map((item, idx) => (
                  <div key={item.id} className="flex-1 h-1 rounded-full bg-white/30 overflow-hidden">
                    <div
                      className={`h-full bg-white transition-all ${
                        idx <= viewerGroup.index ? 'w-full' : 'w-0'
                      }`}
                    />
                  </div>
                ))}
              </div>
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <Avatar name={viewerGroup.items[viewerGroup.index].displayName} size="sm" />
                  <div>
                    <p className="text-sm font-semibold">
                      {viewerGroup.items[viewerGroup.index].displayName}
                    </p>
                    <p className="text-[11px] text-white/70">
                      {formatTime(viewerGroup.items[viewerGroup.index].createdAt)}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => setPaused((p) => !p)}
                    className="p-2 rounded-full hover:bg-white/10"
                    title={paused ? 'Resume' : 'Pause'}
                  >
                    {paused ? <Play className="w-4 h-4" /> : <Pause className="w-4 h-4" />}
                  </button>
                  {viewerGroup.items[viewerGroup.index].userId === currentUserId && (
                    <button
                      onClick={async () => {
                        await api.deleteStatus(viewerGroup.items[viewerGroup.index].id);
                        setViewerGroup(null);
                        await loadStatuses();
                      }}
                      className="p-2 rounded-full hover:bg-white/10 text-red-400"
                      title="Delete status"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                  <button
                    onClick={() => setViewerGroup(null)}
                    className="p-2 rounded-full hover:bg-white/10"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>
              </div>
            </div>

            {/* Content */}
            <div
              className="flex-1 flex items-center justify-center p-8 text-center"
              style={{
                backgroundColor:
                  viewerGroup.items[viewerGroup.index].mediaKey
                    ? '#000'
                    : (viewerGroup.items[viewerGroup.index].backgroundColor ?? '#0EA5E9'),
              }}
            >
              {viewerGroup.items[viewerGroup.index].mediaKey ? (
                <img
                  src={mediaUrlWithAuth(viewerGroup.items[viewerGroup.index].mediaKey!)}
                  alt="Status media"
                  className="max-h-full max-w-full object-contain rounded-xl"
                />
              ) : (
                <p className="text-2xl font-bold leading-snug">
                  {viewerGroup.items[viewerGroup.index].caption}
                </p>
              )}
            </div>

            {/* Footer Caption + Nav */}
            <div className="p-4 z-20 flex items-center justify-between bg-gradient-to-t from-black/70 to-transparent">
              <button
                disabled={viewerGroup.index === 0}
                onClick={() => setViewerGroup({ ...viewerGroup, index: viewerGroup.index - 1 })}
                className="p-2 rounded-full bg-white/10 disabled:opacity-30"
              >
                <ChevronLeft className="w-5 h-5" />
              </button>
              <div className="text-center px-3">
                {viewerGroup.items[viewerGroup.index].mediaKey &&
                  viewerGroup.items[viewerGroup.index].caption && (
                    <p className="text-sm">{viewerGroup.items[viewerGroup.index].caption}</p>
                  )}
                <p className="text-[11px] text-white/70 mt-1">
                  <Eye className="w-3 h-3 inline mr-1" />
                  {viewerGroup.items[viewerGroup.index].viewCount} view(s)
                </p>
              </div>
              <button
                onClick={() =>
                  viewerGroup.index + 1 < viewerGroup.items.length
                    ? setViewerGroup({ ...viewerGroup, index: viewerGroup.index + 1 })
                    : setViewerGroup(null)
                }
                className="p-2 rounded-full bg-white/10"
              >
                <ChevronRight className="w-5 h-5" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Create Status Modal */}
      {showCreate && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form
            onSubmit={handlePublish}
            className="w-full max-w-md bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-semibold text-sm">Create 24-Hour Status</h3>
              <button type="button" onClick={() => setShowCreate(false)}>
                <X className="w-4 h-4 text-slate-500" />
              </button>
            </div>

            <div
              className="h-44 rounded-2xl p-4 flex items-center justify-center text-white text-center font-semibold"
              style={{ backgroundColor: bgColor }}
            >
              {mediaFile ? mediaFile.name : caption || 'Preview your status...'}
            </div>

            <div className="flex items-center gap-2">
              {STATUS_COLORS.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setBgColor(c)}
                  className={`w-6 h-6 rounded-full ${bgColor === c ? 'ring-2 ring-offset-2 ring-sky-500' : ''}`}
                  style={{ backgroundColor: c }}
                />
              ))}
            </div>

            <Input
              value={caption}
              onChange={(e) => setCaption(e.target.value)}
              placeholder="Write a status caption..."
            />

            <label className="flex items-center gap-2 text-xs text-sky-600 cursor-pointer">
              <ImageIcon className="w-4 h-4" />
              <span>{mediaFile ? mediaFile.name : 'Attach photo or video (optional)'}</span>
              <input
                type="file"
                accept="image/*,video/*"
                className="hidden"
                onChange={(e) => setMediaFile(e.target.files?.[0] ?? null)}
              />
            </label>

            {error && <p className="text-xs text-red-500">{error}</p>}

            <Button type="submit" disabled={publishing} className="w-full">
              {publishing ? 'Publishing...' : 'Publish Status'}
            </Button>
          </form>
        </div>
      )}
    </div>
  );
}
