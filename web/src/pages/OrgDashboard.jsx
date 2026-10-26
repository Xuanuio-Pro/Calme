import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { getReports, getStats } from '../services/organizationService';
import OrgReportDetail from './OrgReportDetail';

const OrgDashboard = ({ user, onLogout }) => {
    const [stats, setStats] = useState(null);
    const [reports, setReports] = useState([]);
    const [loading, setLoading] = useState(true);
    const [statusFilter, setStatusFilter] = useState('');
    const [selectedReport, setSelectedReport] = useState(null);

    useEffect(() => {
        loadData();
    }, [statusFilter]);

    const loadData = async () => {
        setLoading(true);
        try {
            const [statsData, reportsData] = await Promise.all([
                getStats(),
                getReports({ status: statusFilter || undefined, limit: 50 })
            ]);
            setStats(statsData);
            setReports(reportsData.reports);
        } catch (error) {
            console.error('Load data error:', error);
        } finally {
            setLoading(false);
        }
    };

    const getSeverityColor = (severity) => {
        const colors = {
            EMERGENCY: 'bg-red-100 text-red-700 border-red-200',
            HIGH: 'bg-orange-100 text-orange-700 border-orange-200',
            MEDIUM: 'bg-yellow-100 text-yellow-700 border-yellow-200',
            LOW: 'bg-blue-100 text-blue-700 border-blue-200',
        };
        return colors[severity] || colors.LOW;
    };

    const getStatusColor = (status) => {
        const colors = {
            NEW: 'bg-purple-100 text-purple-700',
            IN_PROGRESS: 'bg-blue-100 text-blue-700',
            RESOLVED: 'bg-green-100 text-green-700',
            CLOSED: 'bg-gray-100 text-gray-700',
        };
        return colors[status] || colors.NEW;
    };

    const getStatusLabel = (status) => {
        const labels = {
            NEW: 'Mới',
            IN_PROGRESS: 'Đang xử lý',
            RESOLVED: 'Đã giải quyết',
            CLOSED: 'Đã đóng',
        };
        return labels[status] || status;
    };

    const getIncidentIcon = (typeId) => {
        const icons = {
            1: '👊', // PHYSICAL
            2: '💬', // VERBAL
            3: '📱', // CYBERBULLYING
            4: '⚠️', // SEXUAL
            5: '🚫', // EXCLUSION
            6: '📦', // PROPERTY
            7: '💔', // SELF_HARM
            8: '❓', // OTHER
        };
        return icons[typeId] || '📋';
    };

    const formatDate = (dateStr) => {
        const date = new Date(dateStr);
        return date.toLocaleDateString('vi-VN', {
            day: '2-digit',
            month: '2-digit',
            year: 'numeric',
            hour: '2-digit',
            minute: '2-digit',
        });
    };

    const handleReportClick = (report) => {
        setSelectedReport(report);
    };

    const handleCloseDetail = () => {
        setSelectedReport(null);
        loadData(); // Refresh data after potential status update
    };

    const filterButtons = [
        { value: '', label: 'Tất cả', icon: '📋' },
        { value: 'NEW', label: 'Mới', icon: '🆕' },
        { value: 'IN_PROGRESS', label: 'Đang xử lý', icon: '🔄' },
        { value: 'RESOLVED', label: 'Đã xử lý', icon: '✅' },
    ];

    return (
        <div className="min-h-screen bg-[#FFFBF0]">
            {/* Header */}
            <div className="bg-white border-b border-gray-100 sticky top-0 z-40">
                <div className="max-w-6xl mx-auto px-6 py-4 flex items-center justify-between">
                    <div className="flex items-center gap-4">
                        <div className="w-12 h-12 bg-gradient-to-br from-[#9BA0E8] to-[#7B80D6] rounded-2xl flex items-center justify-center text-white text-xl font-bold shadow-lg">
                            🏛️
                        </div>
                        <div>
                            <h1 className="text-xl font-bold text-[#363853]">Tổ chức hỗ trợ</h1>
                            <p className="text-sm text-gray-500">{user?.full_name || 'Dashboard'}</p>
                        </div>
                    </div>
                    <button
                        onClick={onLogout}
                        className="px-4 py-2 bg-gray-100 text-gray-600 rounded-xl font-medium hover:bg-gray-200 transition-colors"
                    >
                        Đăng xuất
                    </button>
                </div>
            </div>

            <div className="max-w-6xl mx-auto px-6 py-8">
                {/* Stats Cards */}
                {stats && (
                    <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-8">
                        <motion.div
                            initial={{ opacity: 0, y: 20 }}
                            animate={{ opacity: 1, y: 0 }}
                            className="bg-white rounded-[24px] p-5 shadow-sm border border-gray-50"
                        >
                            <p className="text-sm text-gray-500 font-medium mb-1">Tổng báo cáo</p>
                            <p className="text-3xl font-bold text-[#363853]">{stats.total_reports}</p>
                        </motion.div>
                        <motion.div
                            initial={{ opacity: 0, y: 20 }}
                            animate={{ opacity: 1, y: 0 }}
                            transition={{ delay: 0.1 }}
                            className="bg-[#FFE2E9] rounded-[24px] p-5 shadow-sm"
                        >
                            <p className="text-sm text-[#FF7D99] font-medium mb-1">Cần xử lý</p>
                            <p className="text-3xl font-bold text-[#FF7D99]">{stats.new_reports}</p>
                        </motion.div>
                        <motion.div
                            initial={{ opacity: 0, y: 20 }}
                            animate={{ opacity: 1, y: 0 }}
                            transition={{ delay: 0.2 }}
                            className="bg-[#D6F1FF] rounded-[24px] p-5 shadow-sm"
                        >
                            <p className="text-sm text-[#5BA3D9] font-medium mb-1">Đang xử lý</p>
                            <p className="text-3xl font-bold text-[#5BA3D9]">{stats.in_progress_reports}</p>
                        </motion.div>
                        <motion.div
                            initial={{ opacity: 0, y: 20 }}
                            animate={{ opacity: 1, y: 0 }}
                            transition={{ delay: 0.3 }}
                            className="bg-[#EBE9FF] rounded-[24px] p-5 shadow-sm"
                        >
                            <p className="text-sm text-[#9BA0E8] font-medium mb-1">Đã xử lý</p>
                            <p className="text-3xl font-bold text-[#9BA0E8]">{stats.resolved_reports}</p>
                        </motion.div>
                    </div>
                )}

                {/* Filter Buttons */}
                <div className="flex gap-2 mb-6 overflow-x-auto pb-2 scrollbar-hide">
                    {filterButtons.map((btn) => (
                        <button
                            key={btn.value}
                            onClick={() => setStatusFilter(btn.value)}
                            className={`flex items-center gap-2 px-4 py-2.5 rounded-xl font-medium whitespace-nowrap transition-all ${statusFilter === btn.value
                                    ? 'bg-[#363853] text-white shadow-lg'
                                    : 'bg-white text-gray-600 hover:bg-gray-50 border border-gray-100'
                                }`}
                        >
                            <span>{btn.icon}</span>
                            <span>{btn.label}</span>
                        </button>
                    ))}
                </div>

                {/* Reports List */}
                <div className="space-y-4">
                    {loading ? (
                        <div className="space-y-4">
                            {[1, 2, 3].map((i) => (
                                <div key={i} className="bg-white rounded-[24px] p-6 animate-pulse">
                                    <div className="flex gap-4">
                                        <div className="w-12 h-12 bg-gray-200 rounded-xl" />
                                        <div className="flex-1">
                                            <div className="h-4 bg-gray-200 rounded w-1/4 mb-2" />
                                            <div className="h-3 bg-gray-100 rounded w-3/4" />
                                        </div>
                                    </div>
                                </div>
                            ))}
                        </div>
                    ) : reports.length === 0 ? (
                        <div className="bg-white rounded-[24px] p-12 text-center">
                            <div className="text-6xl mb-4">📭</div>
                            <p className="text-gray-500 font-medium">Không có báo cáo nào</p>
                        </div>
                    ) : (
                        <AnimatePresence>
                            {reports.map((report, index) => (
                                <motion.div
                                    key={report.id}
                                    initial={{ opacity: 0, y: 20 }}
                                    animate={{ opacity: 1, y: 0 }}
                                    transition={{ delay: index * 0.05 }}
                                    onClick={() => handleReportClick(report)}
                                    className="bg-white rounded-[24px] p-5 shadow-sm border border-gray-50 cursor-pointer hover:shadow-md hover:border-[#9BA0E8]/30 transition-all group"
                                >
                                    <div className="flex gap-4">
                                        {/* Icon */}
                                        <div className="w-12 h-12 bg-gray-50 rounded-xl flex items-center justify-center text-2xl group-hover:bg-[#EBE9FF] transition-colors">
                                            {getIncidentIcon(report.incident_type_id)}
                                        </div>

                                        {/* Content */}
                                        <div className="flex-1 min-w-0">
                                            <div className="flex items-start justify-between gap-2 mb-2">
                                                <div className="flex items-center gap-2 flex-wrap">
                                                    <span className={`px-2.5 py-1 rounded-lg text-xs font-bold ${getSeverityColor(report.severity_level)}`}>
                                                        {report.severity_level}
                                                    </span>
                                                    <span className={`px-2.5 py-1 rounded-lg text-xs font-medium ${getStatusColor(report.status)}`}>
                                                        {getStatusLabel(report.status)}
                                                    </span>
                                                </div>
                                                <span className="text-xs text-gray-400 whitespace-nowrap">
                                                    #{report.id}
                                                </span>
                                            </div>

                                            <h3 className="font-bold text-[#363853] mb-1 truncate">
                                                {report.title || report.incident_type_name || 'Báo cáo ẩn danh'}
                                            </h3>
                                            <p className="text-sm text-gray-500 line-clamp-2 mb-2">
                                                {report.content_preview}
                                            </p>

                                            <div className="flex items-center gap-3 text-xs text-gray-400">
                                                <span>📅 {formatDate(report.submitted_at)}</span>
                                                {report.location_text && (
                                                    <span>📍 {report.location_text}</span>
                                                )}
                                            </div>
                                        </div>

                                        {/* Arrow */}
                                        <div className="flex items-center text-gray-300 group-hover:text-[#9BA0E8] transition-colors">
                                            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                                                <path d="M9 18l6-6-6-6" />
                                            </svg>
                                        </div>
                                    </div>
                                </motion.div>
                            ))}
                        </AnimatePresence>
                    )}
                </div>
            </div>

            {/* Report Detail Modal */}
            <AnimatePresence>
                {selectedReport && (
                    <OrgReportDetail
                        reportId={selectedReport.id}
                        onClose={handleCloseDetail}
                    />
                )}
            </AnimatePresence>
        </div>
    );
};

export default OrgDashboard;
