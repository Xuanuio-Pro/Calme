import React, { useState, useEffect } from 'react';
import {
    letterOptions,
    submitLetter,
    getMyReports,
    getIncidentTypes,
    getDefaultDestinations
} from '../services/letterService';

const AnonymousLetter = ({ onBack }) => {
    const [viewMode, setViewMode] = useState('write'); // 'write' | 'history'
    const [isSending, setIsSending] = useState(false);
    const [isSent, setIsSent] = useState(false);
    const [isAnonymous, setIsAnonymous] = useState(true);

    // History State
    const [letters, setLetters] = useState([]);
    const [isLoadingHistory, setIsLoadingHistory] = useState(false);
    const [selectedLetter, setSelectedLetter] = useState(null);

    // Dynamic Incident Types
    const [incidentTypes, setIncidentTypes] = useState([]);
    const [useDynamicTypes, setUseDynamicTypes] = useState(false);

    // Form Data
    const [formData, setFormData] = useState({
        what: '',
        incidentTypeId: null, // New field for API
        where: '',
        who: '',
        note: ''
    });

    // AI Guidance Received
    const [deliveryStatus, setDeliveryStatus] = useState(null);
    const [aiGuidance, setAiGuidance] = useState(null);

    const options = letterOptions;

    // Load initial data
    useEffect(() => {
        // 1. Fetch History
        const fetchHistory = async () => {
            setIsLoadingHistory(true);
            try {
                const reports = await getMyReports();
                // Map API format to UI format if needed (service already does some mapping)
                const mappedReports = reports.map(r => ({
                    id: r.id,
                    what: r.incident_type_name || r.title || "Báo cáo ẩn danh",
                    where: r.location_text,
                    note: r.content,
                    dateStr: r.createdAt ? new Date(r.createdAt).toLocaleDateString('vi-VN', {
                        day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit'
                    }) : 'Vừa xong',
                    status: r.status === 'NEW' || r.status === 'PENDING' ? 'pending' : 'responded',
                    replyer: r.replyer_name,
                    reply: r.reply_content,
                    isAnonymous: true,
                    ai_guidance: r.ai_guidance,
                }));
                // Sort by date desc
                mappedReports.sort((a, b) => new Date(b.dateStr) - new Date(a.dateStr));
                setLetters(mappedReports);
            } catch (error) {
                console.error("Error fetching history:", error);
            } finally {
                setIsLoadingHistory(false);
            }
        };

        // 2. Fetch Incident Types
        const fetchTypes = async () => {
            try {
                const types = await getIncidentTypes();
                if (types && types.length > 0) {
                    // Map API types to UI format (icon, label)
                    // We try to match existing icons if possible, or use default
                    const mappedTypes = types.map(t => {
                        const existing = options.what.find(opt => opt.label === t.name);
                        return {
                            id: t.id, // Real ID from DB
                            label: t.name,
                            icon: existing ? existing.icon : '📝',
                            description: t.description
                        };
                    });
                    setIncidentTypes(mappedTypes);
                    setUseDynamicTypes(true);
                }
            } catch (error) {
                console.warn("Could not fetch incident types, using local fallback");
            }
        };

        fetchHistory();
        fetchTypes();
    }, []);

    const handleSend = async () => {
        if (!formData.what && !formData.note) return;

        setIsSending(true);
        setAiGuidance(null);

        // Prepare content for API (combine fields if backend expects pure content)
        // Format: "Vấn đề: <what>. Địa điểm: <where>. Liên quan: <who>. Chi tiết: <note>"
        const contentParts = [];
        if (formData.what) contentParts.push(`Vấn đề: ${formData.what}`);
        if (formData.where) contentParts.push(`Địa điểm: ${formData.where}`);
        if (formData.who) contentParts.push(`Liên quan: ${formData.who}`);
        if (formData.note) contentParts.push(`Chi tiết: ${formData.note}`);

        const combinedContent = contentParts.join('\n');

        // Note: Title is stored as "what" in this UI
        const letterData = {
            title: formData.what,
            content: combinedContent || formData.what || 'Báo cáo', // Always ensure content exists
            incidentTypeId: formData.incidentTypeId || 1, // Default ID if not yet mapped
            where: formData.where,
            isAnonymous: isAnonymous,
            destinations: getDefaultDestinations(), // Add default email routing
        };

        try {
            const result = await submitLetter(letterData);

            if (result.success) {
                setDeliveryStatus(result.deliveryStatus);
                // Save guidance FIRST before updating UI state
                const receivedGuidance = result.guidance || "• Cảm ơn bạn đã dũng cảm báo cáo\n• Chúng tớ sẽ hỗ trợ bạn sớm nhất";

                // Update local list (or re-fetch)
                const newLetterUI = {
                    id: result.reportId,
                    what: formData.what,
                    where: formData.where,
                    who: formData.who,
                    note: formData.note,
                    dateStr: new Date().toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }),
                    status: 'pending',
                    isAnonymous,
                    ai_guidance: receivedGuidance
                };

                setLetters(prev => [newLetterUI, ...prev]);

                // Set guidance and wait for it to be ready
                setAiGuidance(receivedGuidance);

                // Small delay to ensure state is updated before showing success modal
                await new Promise(resolve => setTimeout(resolve, 100));

                setIsSent(true);
                setFormData({ what: '', incidentTypeId: null, where: '', who: '', note: '' });
            } else {
                alert("Gửi thất bại: " + (result.error || "Lỗi không xác định"));
            }
        } catch (err) {
            console.error(err);
            alert("Có lỗi xảy ra khi gửi báo cáo.");
        } finally {
            setIsSending(false);
        }
    };

    const handleBackFromSuccess = () => {
        setIsSent(false);
        setViewMode('history');
    }

    // Determine which options to display for 'what'
    const displayWhatOptions = useDynamicTypes ? incidentTypes : options.what;

    if (isSent) {
        return (
            <div className="flex flex-col h-full bg-[#FFE2E9] p-6 relative overflow-hidden items-center justify-center text-center animate-slide-in">
                <div className="bg-white rounded-[32px] p-8 shadow-xl relative z-10 w-full animate-slide-up max-w-md">
                    <div className="w-20 h-20 bg-green-100 rounded-full flex items-center justify-center mx-auto mb-4">
                        <svg width="40" height="40" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                            <path d="M20 6L9 17L4 12" stroke="#4CAF50" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
                        </svg>
                    </div>
                    <h2 className="text-2xl font-bold text-[#363853] mb-2">Đã lưu báo cáo!</h2>
                    <p className="text-gray-500 mb-6">{deliveryStatus === 'SENT' ? 'Báo cáo đã được chuyển đến nơi tiếp nhận.' : deliveryStatus === 'NO_RECIPIENT' ? 'Báo cáo đã được lưu. Quản trị viên cần cấu hình nơi tiếp nhận.' : 'Báo cáo đã được lưu; việc chuyển đến nơi tiếp nhận chưa hoàn tất.'}</p>

                    {/* Display AI Guidance if available */}
                    {aiGuidance && (
                        <div className="bg-blue-50 p-4 rounded-xl text-left mb-6 border border-blue-100">
                            <div className="flex items-center gap-2 mb-2">
                                <span className="text-xl">🤖</span>
                                <span className="font-bold text-blue-800 text-sm">Lời khuyên ngay cho bạn:</span>
                            </div>
                            <div className="text-blue-900 text-sm whitespace-pre-line leading-relaxed">
                                {aiGuidance}
                            </div>
                        </div>
                    )}

                    <button onClick={handleBackFromSuccess} className="w-full py-4 bg-[#FF7D99] text-white rounded-2xl font-bold text-lg shadow-lg shadow-pink-200 active:scale-95 transition-transform">
                        Xem lịch sử gửi
                    </button>
                    <button onClick={() => setIsSent(false)} className="w-full mt-3 py-4 text-[#FF7D99] font-bold">
                        Gửi thư khác
                    </button>
                </div>
                <div className="absolute top-10 left-10 w-16 h-16 bg-white/30 rounded-full blur-xl animate-float"></div>
                <div className="absolute bottom-20 right-10 w-24 h-24 bg-yellow-200/40 rounded-full blur-xl animate-bob"></div>
            </div>
        )
    }

    return (
        <div className="flex flex-col h-full bg-[#FFE2E9] relative overflow-hidden animate-slide-in">
            {/* Background Doodles */}
            <div className="absolute top-[-50px] right-[-50px] w-64 h-64 bg-[#FFB6C1]/20 rounded-full blur-3xl pointer-events-none"></div>

            {/* Header */}
            <div className="px-6 py-6 pb-2 flex items-center gap-4 relative z-10">
                <button onClick={onBack} className="w-10 h-10 bg-white/50 backdrop-blur rounded-full flex items-center justify-center hover:bg-white transition-colors">
                    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#363853" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M15 18l-6-6 6-6" /></svg>
                </button>
                <h1 className="text-2xl font-bold text-[#363853]">Hòm thư ẩn danh</h1>
            </div>

            {/* Tabs */}
            <div className="px-6 py-4 relative z-10">
                <div className="bg-white/50 p-1 rounded-2xl flex relative">
                    <div
                        className="absolute top-1 bottom-1 w-[calc(50%-4px)] bg-white rounded-xl shadow-sm transition-all duration-300 ease-out"
                        style={{ left: viewMode === 'write' ? '4px' : 'calc(50%)' }}
                    ></div>
                    <button
                        onClick={() => setViewMode('write')}
                        className={`flex-1 py-3 text-sm font-bold relative z-10 transition-colors ${viewMode === 'write' ? 'text-[#FF7D99]' : 'text-[#363853]/60'}`}
                    >
                        Viết thư
                    </button>
                    <button
                        onClick={() => setViewMode('history')}
                        className={`flex-1 py-3 text-sm font-bold relative z-10 transition-colors ${viewMode === 'history' ? 'text-[#FF7D99]' : 'text-[#363853]/60'}`}
                    >
                        Lịch sử gửi
                    </button>
                </div>
            </div>

            <div className="flex-1 overflow-y-auto px-6 pb-32 scrollbar-hide relative z-10">


                <div className={`space-y-6 ${viewMode === 'write' ? 'block' : 'hidden'}`}>
                    <p className="text-[#363853]/70 font-medium">Chọn các thẻ bên dưới để kể cho chúng mình nghe nhé.</p>

                    {/* 1. What happened */}
                    <div>
                        <label className="block text-[#363853] font-bold mb-3 text-lg">Điều gì đã xảy ra?</label>
                        <div className="grid grid-cols-2 gap-3">
                            {displayWhatOptions.map((opt) => (
                                <button
                                    key={opt.id}
                                    onClick={() => setFormData({
                                        ...formData,
                                        what: opt.label,
                                        incidentTypeId: useDynamicTypes ? opt.id : null // Store real ID if dynamic
                                    })}
                                    className={`p-4 rounded-xl flex items-center gap-4 transition-all ${formData.what === opt.label ? 'bg-[#FF7D99] text-white shadow-lg scale-[1.02]' : 'bg-white/80 text-[#363853] hover:bg-white'}`}
                                >
                                    {/* <span className="text-2xl">{}</span> */}
                                    <img src={`assets/${opt.icon}.png`} className="w-12" alt="" />
                                    <span className="font-bold text-sm">{opt.label}</span>
                                </button>
                            ))}
                        </div>
                    </div>

                    {/* 2. Where */}
                    <div>
                        <label className="block text-[#363853] font-bold mb-3 text-lg">Nó diễn ra ở đâu?</label>
                        <div className="flex flex-wrap gap-2">
                            {options.where.map((loc) => (
                                <button
                                    key={loc}
                                    onClick={() => setFormData({ ...formData, where: loc })}
                                    className={`px-4 py-2 rounded-full text-sm font-bold transition-all border ${formData.where === loc ? 'bg-[#FF7D99] text-white border-[#FF7D99]' : 'bg-white/60 text-[#363853] border-transparent hover:bg-white'}`}
                                >
                                    {loc}
                                </button>
                            ))}
                        </div>
                    </div>

                    {/* 3. Who */}
                    <div>
                        <label className="block text-[#363853] font-bold mb-3 text-lg">Ai liên quan?</label>
                        <div className="flex flex-wrap gap-2">
                            {options.who.map((who) => (
                                <button
                                    key={who}
                                    onClick={() => setFormData({ ...formData, who: who })}
                                    className={`px-4 py-2 rounded-full text-sm font-bold transition-all border ${formData.who === who ? 'bg-[#FF7D99] text-white border-[#FF7D99]' : 'bg-white/60 text-[#363853] border-transparent hover:bg-white'}`}
                                >
                                    {who}
                                </button>
                            ))}
                        </div>
                    </div>

                    {/* 4. Note (Optional) */}
                    <div>
                        <label className="block text-[#363853] font-bold mb-3 text-lg">Chi tiết thêm (nếu có)</label>
                        <textarea
                            className="w-full h-24 bg-white/80 rounded-xl p-4 text-[#363853] border-none focus:ring-2 focus:ring-[#FF7D99]/50 outline-none resize-none transition-all placeholder:text-gray-400"
                            placeholder="Viết thêm nếu bạn muốn..."
                            value={formData.note}
                            onChange={(e) => setFormData({ ...formData, note: e.target.value })}
                        ></textarea>
                    </div>

                    {/* Toggle */}
                    <div className="bg-[#FFF4F7] rounded-[24px] p-4 flex items-center justify-between border border-[#FF7D99]/20">
                        <div className="flex items-center gap-3">
                            <div className="w-10 h-10 bg-[#FF7D99] rounded-full flex items-center justify-center text-white">
                                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"></path><circle cx="12" cy="7" r="4"></circle></svg>
                            </div>
                            <div>
                                <p className="font-bold text-[#363853]">Gửi ẩn danh</p>
                                <p className="text-xs text-[#363853]/60">Không ai biết tên con</p>
                            </div>
                        </div>
                        <button
                            onClick={() => setIsAnonymous(!isAnonymous)}
                            className={`w-14 h-8 rounded-full p-1 transition-colors duration-300 ${isAnonymous ? 'bg-[#FF7D99]' : 'bg-gray-300'}`}
                        >
                            <div className={`w-6 h-6 bg-white rounded-full shadow-md transition-transform duration-300 ${isAnonymous ? 'translate-x-6' : 'translate-x-0'}`}></div>
                        </button>
                    </div>

                    <div className="h-24"></div> {/* Spacer for fixed button */}
                </div>

                {/* History View */}
                <div className={`space-y-4 ${viewMode === 'history' ? 'block' : 'hidden'}`}>
                    {isLoadingHistory && (
                        <div className="text-center py-4">
                            <div className="text-[#FF7D99]">Đang tải...</div>
                        </div>
                    )}

                    {!isLoadingHistory && letters.length === 0 ? (
                        <div className="text-center py-10 opacity-60 flex flex-col gap-4">
                            <div className="text-4xl mb-2 flex items-center justify-center">
                                <img src="assets/inbox_2864912.png" className="w-28 opacity-50" alt="" srcset="" />
                            </div>
                            <p className="text-[#363853]/60 font-semibold text-xl">Chưa có thư nào được gửi.</p>
                        </div>
                    ) : (
                        letters.map(letter => (
                            <button
                                key={letter.id}
                                onClick={() => setSelectedLetter(letter)}
                                className="w-full bg-white rounded-2xl p-5 shadow-sm text-left relative overflow-hidden active:scale-95 transition-transform"
                            >
                                <div className="flex justify-between items-start mb-2">
                                    <span className="text-gray-400 text-xs font-bold">{letter.dateStr}</span>
                                    <span className={`px-2 py-1 rounded-md text-[10px] uppercase font-bold ${letter.status === 'responded' ? 'bg-green-100 text-green-600' : 'bg-yellow-100 text-yellow-600'}`}>
                                        {letter.status === 'responded' ? 'Đã phản hồi' : 'Đang chờ'}
                                    </span>
                                </div>
                                <h3 className="font-bold text-[#363853] text-lg mb-1">{letter.what || "Thư ẩn danh"}</h3>
                                <p className="text-[#363853]/60 text-sm line-clamp-2">{letter.note || "Không có nội dung chi tiết."}</p>

                                {letter.status === 'responded' && (
                                    <div className="mt-3 pt-3 border-t border-gray-100 flex items-center gap-2">
                                        <div className="w-6 h-6 bg-green-500 rounded-full flex items-center justify-center text-white text-xs">💬</div>
                                        <span className="text-xs font-bold text-green-600">Có tin nhắn mới từ tư vấn viên</span>
                                    </div>
                                )}
                            </button>
                        ))
                    )}
                </div>
            </div>

            {/* Footer Action (Only in write mode) */}
            <div className={`absolute bottom-0 left-0 right-0 p-6 bg-gradient-to-t from-[#FFE2E9] to-transparent z-20 ${viewMode === 'write' ? 'block' : 'hidden'}`}>
                <button
                    onClick={handleSend}
                    disabled={isSending || (!formData.what && !formData.note)}
                    className={`w-full py-4 text-white rounded-[20px] font-bold text-lg shadow-[0_10px_20px_rgba(255,125,153,0.3)] active:scale-95 transition-all flex items-center justify-center gap-2 relative overflow-hidden
                    ${(formData.what || formData.note) ? 'bg-[#FF7D99]' : 'bg-gray-400 cursor-not-allowed'}
                `}
                >
                    {isSending ? (
                        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="animate-fly absolute">
                            <line x1="22" y1="2" x2="11" y2="13"></line>
                            <polygon points="22 2 15 22 11 13 2 9 22 2"></polygon>
                        </svg>
                    ) : (
                        <>
                            <span>Gửi báo cáo</span>
                            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><line x1="22" y1="2" x2="11" y2="13"></line><polygon points="22 2 15 22 11 13 2 9 22 2"></polygon></svg>
                        </>
                    )}
                </button>
            </div>

            {/* Letter Detail Modal */}
            {selectedLetter && (
                <div className="absolute inset-0 z-50 bg-black/40 backdrop-blur-sm flex items-center justify-center p-6 animate-fade-in" onClick={() => setSelectedLetter(null)}>
                    <div className="bg-white w-full max-h-[80%] overflow-y-auto rounded-[32px] p-6 shadow-2xl animate-scale-up" onClick={e => e.stopPropagation()}>
                        <div className="flex justify-between items-center mb-6">
                            <h2 className="text-xl font-bold text-[#363853]">Chi tiết thư</h2>
                            <button onClick={() => setSelectedLetter(null)} className="w-8 h-8 flex items-center justify-center bg-gray-100 rounded-full">✕</button>
                        </div>

                        <div className="space-y-6">
                            {/* Original Letter */}
                            <div className="bg-[#FFF4F7] p-5 rounded-2xl border border-[#FF7D99]/20">
                                <div className="flex gap-2 mb-3">
                                    <span className="text-xs font-bold bg-white text-[#FF7D99] px-2 py-1 rounded-md shadow-sm">{selectedLetter.dateStr}</span>
                                    {selectedLetter.isAnonymous && <span className="text-xs font-bold bg-[#363853] text-white px-2 py-1 rounded-md shadow-sm">Ẩn danh</span>}
                                </div>
                                <h3 className="font-bold text-[#363853] text-lg">{selectedLetter.what}</h3>
                                {selectedLetter.where && <p className="text-sm text-[#363853]/70 mt-1">📍 {selectedLetter.where}</p>}
                                {selectedLetter.who && <p className="text-sm text-[#363853]/70 mt-1">👤 {selectedLetter.who}</p>}
                                <p className="mt-4 text-[#363853] leading-relaxed">{selectedLetter.note}</p>

                                {/* AI Guidance for Student */}
                                {selectedLetter.ai_guidance && (
                                    <div className="mt-4 pt-4 border-t border-[#FF7D99]/20">
                                        <div className="flex items-center gap-2 mb-2">
                                            <span className="text-lg">🤖</span>
                                            <span className="text-xs font-bold text-blue-600 uppercase">Lời khuyên của Calmi</span>
                                        </div>
                                        <p className="text-sm text-blue-800 whitespace-pre-line">{selectedLetter.ai_guidance}</p>
                                    </div>
                                )}
                            </div>

                            {/* Reply Section */}
                            {selectedLetter.status === 'responded' ? (
                                <div className="bg-green-50 p-5 rounded-2xl border border-green-200">
                                    <div className="flex items-center gap-3 mb-3">
                                        <div className="w-10 h-10 bg-white rounded-full flex items-center justify-center text-xl shadow-sm">👩‍🏫</div>
                                        <div>
                                            <p className="font-bold text-green-800">{selectedLetter.replyer || "Tư vấn viên"}</p>
                                            <p className="text-xs text-green-600">Đã phản hồi</p>
                                        </div>
                                    </div>
                                    <p className="text-green-800 leading-relaxed text-sm">
                                        {selectedLetter.reply}
                                    </p>
                                </div>
                            ) : (
                                <div className="bg-gray-50 p-5 rounded-2xl border border-gray-100 flex flex-col items-center text-center">
                                    <div className="w-12 h-12 bg-white rounded-full flex items-center justify-center mb-3 text-2xl animate-pulse">⏳</div>
                                    <p className="font-bold text-gray-400">Đang chờ phản hồi</p>
                                    <p className="text-xs text-gray-400 mt-1">Thầy cô sẽ sớm xem thư của con</p>
                                </div>
                            )}
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

export default AnonymousLetter;
