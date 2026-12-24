import React, { useCallback, useEffect, useState } from 'react';
import {
    FiActivity,
    FiBell,
    FiBookOpen,
    FiBarChart2,
    FiGrid,
    FiHome,
    FiInbox,
    FiList,
    FiMenu,
    FiSettings,
    FiUser,
    FiUsers,
    FiX,
} from 'react-icons/fi';
import { useBackHandler } from '../../hooks/useBackHandler';
import { ROLES, initial } from '../../utils/format';
import notificationsAPI from '../../api/notifications';
import AccountSettings from '../AccountSettings';
import Notifications from '../Notifications';
import ReportsTab from './ReportsTab';
import SchoolsTab from './SchoolsTab';
import SchoolTab from './SchoolTab';
import MembersTab from './MembersTab';
import NewsTab from './NewsTab';
import OrganizationsTab from './OrganizationsTab';
import Dashboard from './Dashboard';
import Students from './Students';
import { Audit, Configuration } from './Admin';
import './portal.css';

const schoolMenu = {
    home: ['Tổng quan', FiGrid],
    monitor: ['Giám sát cảm xúc', FiActivity],
    reports: ['Hòm thư ẩn danh', FiInbox],
    students: ['Quản lý học sinh', FiUsers],
    export: ['Báo cáo và xuất dữ liệu', FiBarChart2],
    school: ['Trường và lớp', FiHome],
    news: ['Tin tức', FiBookOpen],
    notifications: ['Thông báo', FiBell],
    account: ['Thông tin tài khoản', FiUser],
};
const adminMenu = {
    home: ['Dashboard toàn hệ thống', FiGrid],
    schools: ['Quản lý trường học', FiHome],
    members: ['Quản lý tài khoản', FiUsers],
    monitor: schoolMenu.monitor,
    reports: ['Quản lý thư phản ánh', FiInbox],
    export: ['Báo cáo thống kê', FiBarChart2],
    content: ['Quản lý nội dung', FiBookOpen],
    settings: ['Cấu hình hệ thống', FiSettings],
    audit: ['Nhật ký hoạt động', FiList],
};

function Section({ tabs }) {
    const [current, setCurrent] = useState(Object.keys(tabs)[0]);
    return (
        <div className="space-y-4">
            <div className="flex gap-2 flex-wrap">
                {Object.keys(tabs).map((k) => (
                    <button
                        className="rounded-xl bg-white p-3 aria-pressed:bg-indigo-800 aria-pressed:text-white"
                        key={k}
                        aria-pressed={k === current}
                        onClick={() => setCurrent(k)}
                    >
                        {k}
                    </button>
                ))}
            </div>
            {tabs[current]}
        </div>
    );
}

export default function Portal({ user, onLogout }) {
    const system = user.role === 'SYSTEM_ADMIN';
    const menu = system ? adminMenu : schoolMenu;
    const [history, setHistory] = useState(['home']);
    const page = history.at(-1);
    const [drawer, setDrawer] = useState(false);
    const [report, setReport] = useState(null);
    const [unread, setUnread] = useState(null);
    const [atRisk, setAtRisk] = useState(false);
    const refresh = useCallback(async () => {
        try {
            const { unread_count, student_at_risk } = (await notificationsAPI.unreadCount(user.id)).data;
            setUnread(unread_count);
            setAtRisk(!!student_at_risk);
        } catch {
            // Keep the red banner: a lost connection does not mean that the student is safe.
            setUnread(null);
        }
    }, [user.id]);
    useEffect(() => {
        refresh();
        const timer = setInterval(() => document.visibilityState === 'visible' && refresh(), 60000);
        return () => clearInterval(timer);
    }, [refresh, page]);
    function navigate(key) {
        setDrawer(false);
        setHistory((h) => (key === 'home' ? ['home'] : h.includes(key) ? h.slice(0, h.indexOf(key) + 1) : [...h, key]));
    }
    const back = () => setHistory((h) => (h.length > 1 ? h.slice(0, -1) : h));
    useBackHandler(history.length > 1, back);
    useBackHandler(drawer, () => setDrawer(false));
    const profile = page === 'account' || page === 'notifications';
    const students = <Students system={system} />;
    const members = <MembersTab user={user} />;
    const news = <NewsTab user={user} />;
    return (
        <div className="calmi-portal">
            {drawer && (
                <button
                    className="fixed inset-0 bg-black/30 z-30 lg:hidden"
                    aria-label="Đóng menu"
                    onClick={() => setDrawer(false)}
                />
            )}
            <aside className={(drawer ? 'flex' : 'hidden') + ' lg:flex flex-col'}>
                <div className="flex items-center justify-between p-4 mb-3">
                    <b className="text-3xl tracking-tight text-indigo-800">Calmi</b>
                    <button className="lg:hidden p-2" aria-label="Đóng menu" onClick={() => setDrawer(false)}>
                        <FiX size={22} />
                    </button>
                </div>
                <nav aria-label="Quản trị">
                    {Object.entries(menu).map(([key, [label, Icon]]) => (
                        <button
                            key={key}
                            aria-current={page === key ? 'page' : undefined}
                            onClick={() => navigate(key)}
                        >
                            <Icon size={19} />
                            {label}
                        </button>
                    ))}
                </nav>
            </aside>
            <div className="min-w-0 flex-1 flex flex-col">
                <header>
                    <button
                        className="lg:hidden p-2"
                        aria-label="Mở menu"
                        aria-expanded={drawer}
                        onClick={() => setDrawer(true)}
                    >
                        <FiMenu size={22} />
                    </button>
                    <h1 className="flex-1 font-bold text-base sm:text-xl">{(menu[page] || schoolMenu[page])[0]}</h1>
                    <button
                        className="relative p-2"
                        aria-label={'Thông báo' + (unread ? ' · ' + unread + ' chưa đọc' : '')}
                        onClick={() => navigate('notifications')}
                    >
                        <FiBell size={22} />
                        {unread > 0 && (
                            <span className="absolute top-0 right-0 bg-rose-600 text-white text-xs px-1 rounded-full">
                                {unread}
                            </span>
                        )}
                    </button>
                    <button
                        className="flex items-center gap-3 text-left"
                        aria-label="Thông tin tài khoản"
                        onClick={() => navigate('account')}
                    >
                        <span className="rounded-full bg-indigo-100 text-indigo-900 w-10 h-10 grid place-items-center font-bold">
                            {initial(user.full_name)}
                        </span>
                        <span className="hidden sm:block">
                            <b className="block max-w-52 truncate">{user.full_name}</b>
                            {ROLES[user.role]}
                        </span>
                    </button>
                </header>
                {atRisk && page !== 'notifications' && (
                    <button
                        role="alert"
                        className="bg-red-700 text-white font-bold text-left px-4 sm:px-6 py-3 print:hidden"
                        onClick={() => navigate('notifications')}
                    >
                        Có học sinh cần hỗ trợ ngay. Bấm để xem là em nào.
                    </button>
                )}
                <main key={page} className="safe-area-bottom">
                    <div className={profile ? 'h-full max-w-2xl mx-auto' : 'mx-auto max-w-[1480px] p-3 sm:p-6'}>
                        {['home', 'monitor', 'export'].includes(page) && <Dashboard mode={page} system={system} />}
                        {page === 'reports' && (
                            <ReportsTab user={user} openReport={report} onReportOpened={() => setReport(null)} />
                        )}
                        {page === 'schools' && <SchoolsTab />}
                        {page === 'school' && (
                            <Section
                                tabs={{
                                    'Thông tin trường và lớp': <SchoolTab schoolId={user.school_id} />,
                                    'Tài khoản': members,
                                }}
                            />
                        )}
                        {page === 'students' && students}
                        {page === 'members' && (
                            <Section tabs={{ 'Tài khoản': members, 'Học sinh và nhập Excel': students }} />
                        )}
                        {page === 'news' && news}
                        {page === 'content' && (
                            <Section tabs={{ 'Tin tức': news, 'Tổ chức hỗ trợ': <OrganizationsTab /> }} />
                        )}
                        {page === 'settings' && <Configuration />}
                        {page === 'audit' && <Audit />}
                        {page === 'account' && <AccountSettings onBack={back} onLogout={onLogout} />}
                        {page === 'notifications' && (
                            <Notifications
                                onBack={back}
                                onRead={refresh}
                                onOpenReport={(id) => {
                                    setReport(id);
                                    navigate('reports');
                                }}
                            />
                        )}
                    </div>
                </main>
            </div>
        </div>
    );
}
