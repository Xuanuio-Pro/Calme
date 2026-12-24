import React, { useCallback, useEffect, useState } from 'react';
import { ROLES, initial } from '../../utils/format';
import { useBackHandler } from '../../hooks/useBackHandler';
import notificationsAPI from '../../api/notifications';
import { accountAPI } from '../../api/manage';
import AccountSettings from '../AccountSettings';
import Notifications from '../Notifications';
import ReportsTab from './ReportsTab';
import MembersTab from './MembersTab';
import SchoolTab from './SchoolTab';
import SchoolsTab from './SchoolsTab';
import OrganizationsTab from './OrganizationsTab';
import NewsTab from './NewsTab';

const TABS = {
    reports: { label: 'Báo cáo', icon: '📨' },
    members: { label: 'Tài khoản', icon: '👥' },
    school: { label: 'Trường', icon: '🏫' },
    schools: { label: 'Trường', icon: '🏫' },
    organizations: { label: 'Tổ chức', icon: '🤝' },
    news: { label: 'Tin tức', icon: '📰' },
};

const TABS_BY_ROLE = {
    TEACHER: ['reports', 'news'],
    COUNSELOR: ['reports', 'news'],
    ORGANIZATION: ['reports', 'news'],
    SCHOOL_ADMIN: ['reports', 'members', 'school', 'news'],
    SYSTEM_ADMIN: ['reports', 'schools', 'organizations', 'members', 'news'],
};

export const isStaff = role => role in TABS_BY_ROLE;

/** Everything except the student app: report handling, administration and news. */
const StaffApp = ({ user, onLogout }) => {
    const tabs = TABS_BY_ROLE[user.role];
    const [tab, setTab] = useState(tabs[0]);
    const [page, setPage] = useState(null); // null | 'account' | 'notifications'
    const [openReport, setOpenReport] = useState(null);
    const [unread, setUnread] = useState(0);
    const [place, setPlace] = useState('');

    const refreshUnread = useCallback(async () => {
        try { setUnread((await notificationsAPI.unreadCount(user.id)).data?.unread_count || 0); }
        catch { /* The badge is only a hint; the list itself reports errors. */ }
    }, [user.id]);

    useEffect(() => {
        refreshUnread();
        const timer = setInterval(() => document.visibilityState === 'visible' && refreshUnread(), 60000);
        return () => clearInterval(timer);
    }, [refreshUnread]);

    useEffect(() => {
        accountAPI.profile().then(r => setPlace(r.data.school?.name || r.data.organization || '')).catch(() => {});
    }, [user.id, user.school_id]);

    const closePage = () => { setPage(null); refreshUnread(); };
    useBackHandler(page === null && tab !== tabs[0], () => setTab(tabs[0]));
    useBackHandler(page !== null, closePage);

    if (page) {
        return (
            <div className="min-h-screen bg-[#eef1f6] flex justify-center text-[#363853]">
                <div className="w-full max-w-[720px] h-screen bg-[#F8F9FD] relative overflow-hidden">
                    {page === 'account'
                        ? <AccountSettings onBack={closePage} onLogout={onLogout} />
                        : <Notifications onBack={closePage} onOpenReport={id => { closePage(); setTab('reports'); setOpenReport(id); }} />}
                </div>
            </div>
        );
    }

    return (
        <div className="min-h-screen bg-[#eef1f6] flex justify-center text-[#363853]">
            <div className="w-full max-w-[720px] h-screen bg-[#F8F9FD] flex flex-col relative overflow-hidden shadow-xl">
                <header className="flex items-center gap-3 px-5 py-4 bg-white shadow-sm shrink-0">
                    <button onClick={() => setPage('account')} className="flex items-center gap-3 flex-1 min-w-0 text-left">
                        <span className="w-11 h-11 rounded-full bg-gradient-to-tr from-[#96A0DF] to-[#D6F1FF] flex items-center justify-center text-white font-bold shrink-0">{initial(user.full_name)}</span>
                        <span className="min-w-0">
                            <span className="block font-bold truncate">{user.full_name}</span>
                            <span className="block text-xs text-gray-500 truncate">{ROLES[user.role]}{place ? ` · ${place}` : ''}</span>
                        </span>
                    </button>
                    <button onClick={() => setPage('notifications')} aria-label={unread ? `Thông báo, ${unread} chưa đọc` : 'Thông báo'} className="relative w-11 h-11 rounded-full bg-gray-50 flex items-center justify-center">
                        <img src="/assets/COCO/Bold/Notification%20-%202.svg" alt="" className="w-6 h-6" />
                        {unread > 0 && <span className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-red-500 text-white text-[10px] font-bold flex items-center justify-center">{unread > 99 ? '99+' : unread}</span>}
                    </button>
                    <button onClick={() => setPage('account')} aria-label="Tài khoản" className="w-11 h-11 rounded-full bg-gray-50 flex items-center justify-center">
                        <img src="/assets/COCO/Bold/Setting%20-%203.svg" alt="" className="w-6 h-6" />
                    </button>
                </header>

                <main className="flex-1 overflow-y-auto p-4 sm:p-5">
                    {tab === 'reports' && <ReportsTab user={user} openReport={openReport} onReportOpened={() => setOpenReport(null)} />}
                    {tab === 'members' && <MembersTab user={user} />}
                    {tab === 'school' && <SchoolTab schoolId={user.school_id} />}
                    {tab === 'schools' && <SchoolsTab />}
                    {tab === 'organizations' && <OrganizationsTab />}
                    {tab === 'news' && <NewsTab user={user} />}
                </main>

                <nav className="flex bg-white border-t border-gray-100 shrink-0 safe-area-bottom">
                    {tabs.map(key => (
                        <button key={key} onClick={() => setTab(key)} aria-current={tab === key ? 'page' : undefined}
                            className={`flex-1 min-w-0 py-2.5 flex flex-col items-center gap-0.5 text-[11px] font-bold border-t-2 ${tab === key ? 'border-[#6C7AC9] text-[#6C7AC9]' : 'border-transparent text-gray-500'}`}>
                            <span className="text-xl leading-6" aria-hidden="true">{TABS[key].icon}</span>
                            <span className="truncate max-w-full px-1">{TABS[key].label}</span>
                        </button>
                    ))}
                </nav>
            </div>
        </div>
    );
};

export default StaffApp;
