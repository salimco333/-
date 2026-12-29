import { Plus, Trash2, X } from 'lucide-react';
import type { CompanionSession } from '../types';
import { formatDateAr } from '../utils/audio';

interface HistoryDrawerProps {
  open: boolean;
  sessions: CompanionSession[];
  activeSessionId: string;
  onClose: () => void;
  onSelectSession: (id: string) => void;
  onNewSession: () => void;
  onDeleteSession: (id: string) => void;
}

export function HistoryDrawer({
  open,
  sessions,
  activeSessionId,
  onClose,
  onSelectSession,
  onNewSession,
  onDeleteSession,
}: HistoryDrawerProps) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-start"
      role="dialog"
      aria-modal="true"
      aria-label="سجل المحادثات"
    >
      {/* Backdrop */}
      <button
        type="button"
        aria-label="إغلاق السجل"
        onClick={onClose}
        className="absolute inset-0 bg-black/65 backdrop-blur-sm cursor-default"
      />

      {/* RTL Drawer Panel (slides from right edge) */}
      <aside className="relative z-10 w-[86vw] max-w-[340px] h-full bg-[#110f1d] border-l border-violet-300/15 flex flex-col shadow-2xl">
        <div className="flex items-center justify-between px-5 py-4 border-b border-violet-300/12">
          <h2 className="font-display text-base font-semibold text-white">سجل المحادثات</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق"
            className="min-h-[40px] min-w-[40px] rounded-lg flex items-center justify-center text-[#b7b1cb] hover:text-white hover:bg-white/5 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-4 border-b border-violet-300/10">
          <button
            type="button"
            onClick={() => {
              onNewSession();
              onClose();
            }}
            className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-violet-600 hover:bg-violet-500 text-white text-sm font-medium flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>محادثة جديدة</span>
          </button>
        </div>

        <div className="flex-1 overflow-y-auto chat-scroll p-3 space-y-1.5">
          {sessions.length === 0 ? (
            <p className="text-center text-xs text-[#7f7896] py-10">لا توجد محادثات محفوظة بعد.</p>
          ) : (
            sessions.map((session) => {
              const isActive = session.id === activeSessionId;
              return (
                <div
                  key={session.id}
                  className={`group flex items-center gap-2 rounded-xl px-3 py-2.5 transition-colors ${
                    isActive
                      ? 'bg-violet-600/20 border border-violet-400/35'
                      : 'hover:bg-white/[0.04] border border-transparent'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => {
                      onSelectSession(session.id);
                      onClose();
                    }}
                    className="flex-1 text-right min-w-0 cursor-pointer"
                  >
                    <p className="text-sm font-medium text-white truncate">
                      {session.title || 'محادثة جديدة'}
                    </p>
                    <p className="mt-0.5 text-[11px] text-[#8f88a8] tabular-nums">
                      {formatDateAr(session.updatedAt)}
                      <span aria-hidden="true" className="mx-1.5">·</span>
                      {session.messages.length} رسالة
                    </p>
                  </button>

                  {sessions.length > 1 && (
                    <button
                      type="button"
                      onClick={() => onDeleteSession(session.id)}
                      aria-label={`حذف ${session.title}`}
                      className="min-h-[36px] min-w-[36px] rounded-lg flex items-center justify-center text-[#7f7896] hover:text-rose-300 hover:bg-rose-500/10 transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              );
            })
          )}
        </div>

        <div className="px-5 py-3.5 border-t border-violet-300/10 text-[11px] text-[#7f7896]">
          تُحفظ الجلسات محلياً في متصفحك خلال استخدامك للتطبيق.
        </div>
      </aside>
    </div>
  );
}
