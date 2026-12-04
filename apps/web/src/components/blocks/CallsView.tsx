import { useEffect, useState } from 'react';
import { Phone, Video } from 'lucide-react';
import { api } from '@/lib/api';
import { formatTime } from '@/lib/helpers';

export function CallsView() {
  const [calls, setCalls] = useState<
    Array<{
      id: string;
      conversationId: string;
      callerId: string;
      callType: 'VOICE' | 'VIDEO';
      status: string;
      startedAt: string;
    }>
  >([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api
      .getCalls()
      .then((res) => setCalls(res.calls))
      .catch(() => undefined)
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="flex-1 p-6 overflow-y-auto bg-slate-50 dark:bg-slate-950">
      <div className="max-w-2xl mx-auto space-y-5">
        <div>
          <h1 className="text-xl font-bold tracking-tight">Calls</h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Recent voice and video call history (WebRTC signaling; TURN relay optional).
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800">
          {loading ? (
            <p className="p-6 text-xs text-slate-400">Loading call history...</p>
          ) : calls.length === 0 ? (
            <div className="p-10 text-center">
              <Phone className="w-8 h-8 text-slate-300 dark:text-slate-700 mx-auto mb-3" />
              <p className="text-sm font-medium text-slate-600 dark:text-slate-300">
                No calls yet
              </p>
              <p className="text-xs text-slate-400 mt-1">
                Open any conversation and tap the Voice or Video icon to start a call.
              </p>
            </div>
          ) : (
            calls.map((c) => (
              <div key={c.id} className="flex items-center justify-between p-4">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-full bg-sky-500/10 text-sky-600 flex items-center justify-center">
                    {c.callType === 'VIDEO' ? (
                      <Video className="w-4 h-4" />
                    ) : (
                      <Phone className="w-4 h-4" />
                    )}
                  </div>
                  <div>
                    <p className="text-sm font-semibold">{c.callType} Call</p>
                    <p className="text-xs text-slate-500">
                      Status: {c.status} • {formatTime(c.startedAt)}
                    </p>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
