import React, { useState } from 'react';
import { motion } from 'framer-motion';
import apiClient from '../api/client';

const Register = ({ onRegisterSuccess, onNavigateLogin }) => {
    const [formData, setFormData] = useState({
        fullName: '',
        username: '',
        email: '',
        password: '',
        confirmPassword: '',
        inviteCode: '',
    });
    const [isLoading, setIsLoading] = useState(false);
    const [error, setError] = useState('');
    const [verificationRequired, setVerificationRequired] = useState(false);
    const [success, setSuccess] = useState(false);

    const handleChange = (field, value) => {
        setFormData(prev => ({ ...prev, [field]: value }));
        setError('');
    };

    const handleSubmit = async (e) => {
        e.preventDefault();

        // Validation
        if (!formData.fullName.trim() || !formData.username.trim() || !formData.email.trim() || !formData.password.trim()) {
            setError('Vui lòng nhập đầy đủ thông tin');
            return;
        }

        if (formData.password !== formData.confirmPassword) {
            setError('Mật khẩu xác nhận không khớp');
            return;
        }

        if (formData.password.length < 8 || new TextEncoder().encode(formData.password).length > 72) {
            setError('Mật khẩu cần ít nhất 8 ký tự và tối đa 72 byte UTF-8');
            return;
        }

        setIsLoading(true);
        setError('');

        try {
            const response = await apiClient.post('/api/v1/auth/register', {
                username: formData.username,
                email: formData.email,
                password: formData.password,
                full_name: formData.fullName,
                // Without a code the student can still join a school later, from the account page.
                ...(formData.inviteCode.trim() && { invite_code: formData.inviteCode.trim() }),
            });

            setVerificationRequired(response.data.email_verification_required);
            setSuccess(true);
            setTimeout(() => {
                onRegisterSuccess?.();
                onNavigateLogin?.();
            }, 2000);
        } catch (err) {
            console.error('❌ Register error:', err);
            setError(err.message || 'Đăng ký thất bại');
        } finally {
            setIsLoading(false);
        }
    };

    return (
        <div className="h-full overflow-y-auto bg-gradient-to-b from-[#D6F1FF] to-[#EBE9FF] p-6 flex">
            <motion.div
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.5 }}
                className="w-full max-w-[380px] m-auto"
            >
                {/* Logo Section */}
                <div className="flex flex-col items-center mb-8">
                    <div className="w-24 h-24 bg-white rounded-[28px] shadow-lg overflow-hidden flex items-center justify-center mb-4 border-2 border-white">
                        <img src="/assets/logo-calmi.png" className="w-full" alt="Calmi" />
                    </div>
                    <h1 className="text-[#363853] font-bold text-3xl">Calmi</h1>
                    <p className="text-[#363853]/60 text-sm mt-1">Bạn đồng hành sức khỏe tinh thần</p>
                </div>

                {/* Register Form Card */}
                <div className="bg-white rounded-[32px] p-6 shadow-sm border border-[#363853]/10">
                    {success ? (
                        <motion.div
                            initial={{ scale: 0.8, opacity: 0 }}
                            animate={{ scale: 1, opacity: 1 }}
                            className="text-center py-8"
                        >
                            <div className="w-20 h-20 bg-green-100 rounded-full flex items-center justify-center mx-auto mb-4">
                                <span className="text-4xl">✅</span>
                            </div>
                            <h3 className="text-[#363853] font-bold text-lg">Đăng ký thành công!</h3>
                            <p className="text-[#363853]/60 text-sm mt-2">{verificationRequired ? 'Hãy kiểm tra hộp thư để xác thực email trước khi đăng nhập.' : 'Đang chuyển đến trang đăng nhập…'}</p>
                        </motion.div>
                    ) : (
                        <>
                            {error && (
                                <motion.div
                                    initial={{ opacity: 0, scale: 0.95 }}
                                    animate={{ opacity: 1, scale: 1 }}
                                    className="bg-[#FFE2E9] text-[#FF6B6B] text-sm p-3 rounded-2xl mb-4 text-center font-medium"
                                >
                                    {error}
                                </motion.div>
                            )}

                            <form onSubmit={handleSubmit} className="space-y-3">
                                <div>
                                    <label className="text-[#363853] text-xs font-bold mb-1 block">
                                        Họ và tên
                                    </label>
                                    <input
                                        type="text"
                                        value={formData.fullName}
                                        onChange={(e) => handleChange('fullName', e.target.value)}
                                        placeholder="Nguyễn Văn A"
                                        className="w-full bg-[#F8F9FD] border-2 border-[#EBE9FF] rounded-xl px-4 py-3 text-[#363853] placeholder:text-gray-400 focus:border-[#8FBFFF] focus:outline-none transition-colors text-sm"
                                    />
                                </div>

                                <div>
                                    <label className="text-[#363853] text-xs font-bold mb-1 block">
                                        Tên đăng nhập
                                    </label>
                                    <input
                                        type="text"
                                        value={formData.username}
                                        onChange={(e) => handleChange('username', e.target.value)}
                                        placeholder="student123"
                                        className="w-full bg-[#F8F9FD] border-2 border-[#EBE9FF] rounded-xl px-4 py-3 text-[#363853] placeholder:text-gray-400 focus:border-[#8FBFFF] focus:outline-none transition-colors text-sm"
                                    />
                                </div>

                                <div>
                                    <label className="text-[#363853] text-xs font-bold mb-1 block">
                                        Email
                                    </label>
                                    <input
                                        type="email"
                                        value={formData.email}
                                        onChange={(e) => handleChange('email', e.target.value)}
                                        placeholder="email@example.com"
                                        className="w-full bg-[#F8F9FD] border-2 border-[#EBE9FF] rounded-xl px-4 py-3 text-[#363853] placeholder:text-gray-400 focus:border-[#8FBFFF] focus:outline-none transition-colors text-sm"
                                    />
                                </div>

                                <div className="grid grid-cols-2 gap-3">
                                    <div>
                                        <label className="text-[#363853] text-xs font-bold mb-1 block">
                                            Mật khẩu
                                        </label>
                                        <input
                                            type="password"
                                            value={formData.password}
                                            onChange={(e) => handleChange('password', e.target.value)}
                                            placeholder="••••••"
                                            className="w-full bg-[#F8F9FD] border-2 border-[#EBE9FF] rounded-xl px-4 py-3 text-[#363853] placeholder:text-gray-400 focus:border-[#8FBFFF] focus:outline-none transition-colors text-sm"
                                        />
                                    </div>
                                    <div>
                                        <label className="text-[#363853] text-xs font-bold mb-1 block">
                                            Xác nhận
                                        </label>
                                        <input
                                            type="password"
                                            value={formData.confirmPassword}
                                            onChange={(e) => handleChange('confirmPassword', e.target.value)}
                                            placeholder="••••••"
                                            className="w-full bg-[#F8F9FD] border-2 border-[#EBE9FF] rounded-xl px-4 py-3 text-[#363853] placeholder:text-gray-400 focus:border-[#8FBFFF] focus:outline-none transition-colors text-sm"
                                        />
                                    </div>
                                </div>

                                <div>
                                    <label htmlFor="invite-code" className="text-[#363853] text-xs font-bold mb-1 block">
                                        Mã trường (không bắt buộc)
                                    </label>
                                    <input
                                        id="invite-code"
                                        type="text"
                                        value={formData.inviteCode}
                                        onChange={(e) => handleChange('inviteCode', e.target.value)}
                                        placeholder="Xin mã từ thầy cô"
                                        autoCapitalize="characters"
                                        autoComplete="off"
                                        maxLength={32}
                                        className="w-full bg-[#F8F9FD] border-2 border-[#EBE9FF] rounded-xl px-4 py-3 text-[#363853] placeholder:text-gray-400 focus:border-[#8FBFFF] focus:outline-none transition-colors text-sm"
                                    />
                                </div>

                                <button
                                    type="submit"
                                    disabled={isLoading}
                                    className={`w-full py-4 rounded-2xl text-white font-bold text-base shadow-lg transition-all active:scale-[0.98] mt-2 ${isLoading
                                        ? 'bg-gray-400 cursor-not-allowed'
                                        : 'bg-[#8FBFFF] hover:bg-[#7ab3ff] shadow-[#8FBFFF]/30'
                                        }`}
                                >
                                    {isLoading ? (
                                        <span className="flex items-center justify-center gap-2">
                                            <span className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin"></span>
                                            Đang xử lý...
                                        </span>
                                    ) : (
                                        'Đăng ký'
                                    )}
                                </button>
                            </form>

                            <div className="mt-4 text-center">
                                <p className="text-[#363853]/60 text-sm">
                                    Đã có tài khoản?{' '}
                                    <button
                                        onClick={onNavigateLogin}
                                        className="text-[#8FBFFF] font-bold hover:underline"
                                    >
                                        Đăng nhập
                                    </button>
                                </p>
                            </div>
                        </>
                    )}
                </div>

                {/* Footer */}
                <p className="text-center text-[#363853]/40 text-xs mt-4">
                    © 2026 Calmi - Bảo vệ sức khỏe tinh thần học sinh
                </p>
            </motion.div>
        </div>
    );
};

export default Register;