import React from 'react';
import { getCurrentUser } from '../api/auth';
import notificationsAPI from '../api/notifications';
import { ListState, Notice, PageHeader, useAction } from '../components/ui';
import { useLoad } from '../hooks/useLoad';
import { formatDateTime } from '../utils/format';

const STYLES = {
    REPORT_RECEIVED: { icon: '💌', color: 'bg-pink-100' },
    REPORT_STATUS: { icon: '💬', color: 'bg-green-100' },
    CHAT_RISK: { icon: '🆘', color: 'bg-red-100', urgent: true },
};
const DEFAULT_STYLE = { icon: '🔔', color: 'bg-blue-100' };

/**
 * In-app notifications. `onOpenReport(id)` opens the letter a notification is about;
 * `onRead()` runs once the server has stored what was read, so a badge can count again.
 */
const Notifications = ({ onBack, onOpenReport, onRead }) => {
    const userId = getCurrentUser()?.id;
    const { data, error, loading, reload, setData } = useLoad(() => notificationsAPI.list(userId).then(r => r.data || []), [userId]);
    const [expanded, setExpanded] = React.useState(null);
    const action = useAction();
    const items = data || [];
    const markLocal = ids => setData(prev => prev.map(n => (ids.includes(n.id) ? { ...n, is_read: true } : n)));

    const open = item => {
        if (!item.is_read) {
            markLocal([item.id]);
            // Reading still works offline; the badge returns with the next load.
            notificationsAPI.markRead(userId, [item.id]).then(() => onRead?.()).catch(() => {});
        }
        if (item.report_id && onOpenReport) onOpenReport(item.report_id);
        else setExpanded(expanded === item.id ? null : item.id);
    };

    return (
        <div className="flex flex-col h-full bg-[#F8F9FD] text-[#363853] relative overflow-hidden animate-slide-in">
            <PageHeader title="Thông báo" onBack={onBack}>
                {items.some(n => !n.is_read) && (
                    <button disabled={!!action.busy} className="text-sm font-bold text-[#5661B3] min-h-[44px] px-2"
                        onClick={() => action.run('all', async () => { await notificationsAPI.markAllRead(userId); markLocal(items.map(n => n.id)); onRead?.(); })}>Đọc hết</button>
                )}
            </PageHeader>
            <div className="flex-1 overflow-y-auto px-5 py-4 space-y-3">
                <Notice kind="error">{action.error}</Notice>
                <ListState loading={loading && !items.length} error={error} empty={!items.length} emptyText="Bạn chưa có thông báo nào." onRetry={reload} />
                {!error && items.map(item => {
                    const style = STYLES[item.type] || DEFAULT_STYLE;
                    return (
                        <button key={item.id} onClick={() => open(item)} className={`w-full text-left p-4 rounded-2xl shadow-sm flex gap-3 ${style.urgent ? 'border-2 border-red-300 ' : ''}${item.is_read ? 'bg-white' : style.urgent ? 'bg-red-50' : 'bg-blue-50'}`}>
                            <span className={`w-11 h-11 rounded-full flex items-center justify-center text-xl shrink-0 ${style.color}`} aria-hidden="true">{style.icon}</span>
                            <span className="flex-1 min-w-0">
                                <span className="block font-bold">{item.title || 'Thông báo'}{!item.is_read && <span className="ml-2 inline-block w-2 h-2 rounded-full bg-blue-500 align-middle" aria-label="Chưa đọc" />}</span>
                                <span className={`block text-sm text-gray-600 whitespace-pre-line break-words ${style.urgent || expanded === item.id ? '' : 'line-clamp-3'}`}>{item.content}</span>
                                <span className="block text-xs text-gray-500 mt-1">{formatDateTime(item.created_at)}</span>
                            </span>
                        </button>
                    );
                })}
            </div>
        </div>
    );
};

export default Notifications;
