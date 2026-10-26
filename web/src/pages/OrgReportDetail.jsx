import React, { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { getReportDetail, updateReportStatus } from '../services/organizationService';

const OrgReportDetail = ({ reportId, onClose }) => {
    const [report, setReport] = useState(null);
    const [loading, setLoading] = useState(true);
    const [updating, setUpdating] = useState(false);
    const [newStatus, setNewStatus] = useState('');
    const [note, setNote] = useState('');
    const [showStatusForm, setShowStatusForm] = useState(false);

    useEffect(() => {
        loadReport();
    }, [reportId]);

    const loadReport = async () => {
        setLoading(true);
        try {
            const data = await getReportDetail(reportId);
            setReport(data);
            setNewStatus(data?.status || '');
        } catch (error) {
            console.error('Load report error:', error);
        } finally {
            setLoading(false);
        }
    };

    const handleUpdateStatus = async () => {
        if (!newStatus || newStatus === report.status) return;

        setUpdating(true);
        try {
            const result = await updateReportStatus(reportId, newStatus, note || null);
            if (result.success) {
                await loadReport();
                setShowStatusForm(false);
                setNote('');
            }
        } catch (error) {
            console.error('Update status error:', error);
        } finally {
            setUpdating(false);
        }
    };

    const getSeverityInfo = (severity) => {
        const info = {
            EMERGENCY: { color: 'bg-red-100 text-red-700 border-red-200', icon: '🚨', label: 'Khẩn cấp' },
            HIGH: { color: 'bg-orange-100 text-orange-700 border-orange-200', icon: '⚠️', label: 'Cao' },
            MEDIUM: { color: 'bg-yellow-100 text-yellow-700 border-yellow-200', icon: '⚡', label: 'Trung bình' },
            LOW: { color: 'bg-blue-100 text-blue-700 border-blue-200', icon: '📋', label: 'Thấp' },
        };
        return info[severity] || info.LOW;
    };

    const getStatusInfo = (status) => {
        const info = {
            NEW: { color: 'bg-purple-500', label: 'Mới', icon: '🆕' },
            IN_PROGRESS: { color: 'bg-blue-500', label: 'Đang xử lý', icon: '🔄' },
            RESOLVED: { color: 'bg-green-500', label: 'Đã giải quyết', icon: '✅' },
            CLOSED: { color: 'bg-gray-500', label: 'Đã đóng', icon: '🔒' },
        };
        return info[status] || info.NEW;
    };

    const formatDate = (dateStr) => {
        if (!dateStr) return '';
        const date = new Date(dateStr);
        return date.toLocaleDateString('vi-VN', {
            weekday: 'long',
            day: '2-digit',
            month: '2-digit',
            year: 'numeric',
            hour: '2-digit',
            minute: '2-digit',
        });
    };

    const statusOptions = [
        { value: 'IN_PROGRESS', label: 'Đang xử lý', icon: '🔄' },
        { value: 'RESOLVED', label: 'Đã giải quyết', icon: '✅' },
        { value: 'CLOSED', label: 'Đóng báo cáo', icon: '🔒' },
    ];

    if (loading) {
        return (
            <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm"
            >
                <div className="bg-white rounded-[32px] p-8 w-full max-w-2xl mx-4">
                    <div className="animate-pulse space-y-4">
                        <div className="h-8 bg-gray-200 rounded w-1/3" />
                        <div className="h-4 bg-gray-100 rounded w-full" />
                        <div className="h-4 bg-gray-100 rounded w-3/4" />
                    </div>
                </div>
            </motion.div>
        );
    }

    if (!report) {
        return null;
    }

    const severityInfo = getSeverityInfo(report.severity_level);
    const statusInfo = getStatusInfo(report.status);

    return (
        <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm p-4"
            onClick={(e) => e.target === e.currentTarget && onClose()}
        >
            <motion.div
                initial={{ scale: 0.95, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                exit={{ scale: 0.95, opacity: 0 }}
                className="bg-white rounded-[32px] w-full max-w-2xl max-h-[90vh] overflow-hidden flex flex-col shadow-2xl"
            >
                {/* Header */}
                <div className="p-6 border-b border-gray-100 flex items-center justify-between">
                    <div className="flex items-center gap-3">
                        <span className="text-2xl">{severityInfo.icon}</span>
                        <div>
                            <h2 className="text-xl font-bold text-[#363853]">
                                Báo cáo #{report.id}
                            </h2>
                            <div className="flex items-center gap-2 mt-1">
                                <span className={`px-2.5 py-1 rounded-lg text-xs font-bold border ${severityInfo.color}`}>
                                    {severityInfo.label}
                                </span>
                                <span className={`px-2.5 py-1 rounded-lg text-xs font-medium text-white ${statusInfo.color}`}>
                                    {statusInfo.icon} {statusInfo.label}
                                </span>
                            </div>
                        </div>
                    </div>
                    <button
                        onClick={onClose}
                        className="w-10 h-10 rounded-full bg-gray-100 flex items-center justify-center hover:bg-gray-200 transition-colors"
                    >
                        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#363853" strokeWidth="2">
                            <path d="M18 6L6 18M6 6l12 12" />
                        </svg>
                    </button>
                </div>

                {/* Content */}
                <div className="flex-1 overflow-y-auto p-6 space-y-6">
                    {/* Report Info */}
                    <div className="bg-[#F8F9FD] rounded-2xl p-5">
                        <h3 className="font-bold text-[#363853] mb-3">
                            {report.title || report.incident_type_name || 'Nội dung báo cáo'}
                        </h3>
                        <p className="text-gray-700 whitespace-pre-wrap leading-relaxed">
                            {report.content}
                        </p>
                    </div>

                    {/* Meta Info */}
                    <div className="grid grid-cols-2 gap-4">
                        <div className="bg-white border border-gray-100 rounded-xl p-4">
                            <p className="text-xs text-gray-400 font-medium mb-1">Thời gian gửi</p>
                            <p className="text-sm text-[#363853] font-medium">
                                {formatDate(report.submitted_at)}
                            </p>
                        </div>
                        {report.location_text && (
                            <div className="bg-white border border-gray-100 rounded-xl p-4">
                                <p className="text-xs text-gray-400 font-medium mb-1">Địa điểm</p>
                                <p className="text-sm text-[#363853] font-medium">
                                    📍 {report.location_text}
                                </p>
                            </div>
                        )}
                    </div>

                    {/* AI Guidance */}
                    {report.ai_guidance && (
                        <div className="bg-[#EBE9FF] rounded-2xl p-5">
                            <div className="flex items-center gap-2 mb-3">
                                <span className="text-xl">🤖</span>
                                <h4 className="font-bold text-[#363853]">Hướng dẫn AI</h4>
                            </div>
                            <p className="text-sm text-gray-700 leading-relaxed">
                                {report.ai_guidance}
                            </p>
                        </div>
                    )}

                    {/* Status History Timeline */}
                    {report.status_history && report.status_history.length > 0 && (
                        <div>
                            <h4 className="font-bold text-[#363853] mb-4">Lịch sử xử lý</h4>
                            <div className="space-y-4">
                                {report.status_history.map((item, index) => (
                                    <div key={index} className="flex gap-4">
                                        <div className="flex flex-col items-center">
                                            <div className={`w-3 h-3 rounded-full ${getStatusInfo(item.to_status).color}`} />
                                            {index < report.status_history.length - 1 && (
                                                <div className="w-0.5 h-full bg-gray-200 my-1" />
                                            )}
                                        </div>
                                        <div className="flex-1 pb-4">
                                            <div className="flex items-center gap-2">
                                                <span className="font-medium text-[#363853]">
                                                    {getStatusInfo(item.to_status).label}
                                                </span>
                                                {item.from_status && (
                                                    <span className="text-xs text-gray-400">
                                                        (từ {getStatusInfo(item.from_status).label})
                                                    </span>
                                                )}
                                            </div>
                                            <p className="text-xs text-gray-400 mt-1">
                                                {formatDate(item.changed_at)}
                                            </p>
                                            {item.note && (
                                                <p className="text-sm text-gray-600 mt-2 bg-gray-50 rounded-lg p-2">
                                                    "{item.note}"
                                                </p>
                                            )}
                                        </div>
                                    </div>
                                ))}
                            </div>
                        </div>
                    )}
                </div>

                {/* Action Footer */}
                <div className="p-6 border-t border-gray-100 bg-gray-50">
                    {!showStatusForm ? (
                        <button
                            onClick={() => setShowStatusForm(true)}
                            className="w-full py-4 bg-[#363853] text-white rounded-2xl font-bold shadow-lg hover:bg-[#2b2d42] transition-colors"
                        >
                            Cập nhật trạng thái
                        </button>
                    ) : (
                        <div className="space-y-4">
                            <div className="grid grid-cols-3 gap-2">
                                {statusOptions
                                    .filter(opt => opt.value !== report.status)
                                    .map((opt) => (
                                        <button
                                            key={opt.value}
                                            onClick={() => setNewStatus(opt.value)}
                                            className={`py-3 px-4 rounded-xl font-medium text-sm transition-all ${newStatus === opt.value
                                                    ? 'bg-[#363853] text-white'
                                                    : 'bg-white text-gray-700 border border-gray-200 hover:border-[#363853]'
                                                }`}
                                        >
                                            {opt.icon} {opt.label}
                                        </button>
                                    ))}
                            </div>
                            <textarea
                                value={note}
                                onChange={(e) => setNote(e.target.value)}
                                placeholder="Ghi chú (tùy chọn)..."
                                className="w-full p-4 border border-gray-200 rounded-xl resize-none focus:outline-none focus:ring-2 focus:ring-[#9BA0E8] focus:border-transparent"
                                rows={3}
                            />
                            <div className="flex gap-3">
                                <button
                                    onClick={() => {
                                        setShowStatusForm(false);
                                        setNote('');
                                        setNewStatus(report.status);
                                    }}
                                    className="flex-1 py-3 bg-gray-200 text-gray-700 rounded-xl font-medium"
                                >
                                    Hủy
                                </button>
                                <button
                                    onClick={handleUpdateStatus}
                                    disabled={updating || newStatus === report.status}
                                    className={`flex-1 py-3 rounded-xl font-bold ${updating || newStatus === report.status
                                            ? 'bg-gray-300 text-gray-500'
                                            : 'bg-[#FF7D99] text-white shadow-lg hover:bg-[#ff6b8a]'
                                        }`}
                                >
                                    {updating ? 'Đang cập nhật...' : 'Lưu thay đổi'}
                                </button>
                            </div>
                        </div>
                    )}
                </div>
            </motion.div>
        </motion.div>
    );
};

export default OrgReportDetail;
