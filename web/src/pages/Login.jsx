import React, { useState } from 'react';
import { motion } from 'framer-motion';
import { authAPI, setAuthTokens, setCurrentUser } from '../api';

const Login = ({ onLoginSuccess, onNavigateRegister, onRecovery }) => {
    const [username, setUsername] = useState('');
    const [password, setPassword] = useState('');
    const [isLoading, setIsLoading] = useState(false);
    const [error, setError] = useState('');

    const handleSubmit = async (e) => {
        e.preventDefault();
        if (!username.trim() || !password.trim()) {
            setError('Vui lòng nhập đầy đủ thông tin');
            return;
        }

        setIsLoading(true);
        setError('');

        try {

            const response = await authAPI.login(username, password);

            const { access_token, refresh_token } = response.data;
            setAuthTokens(access_token, refresh_token);

            // Get user profile
            const meResponse = await authAPI.getMe();
            setCurrentUser(meResponse.data);

            onLoginSuccess?.(meResponse.data);
        } catch (err) {
            console.error('❌ Login error:', err);
            setError(err.message || 'Đăng nhập thất bại');
        } finally {
            setIsLoading(false);
        }
    };

    return (
        <div className="h-full overflow-y-auto bg-gradient-to-b from-[#EBE9FF] to-[#D6F1FF] p-6 flex">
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

                {/* Login Form Card */}
                <div className="bg-white rounded-[32px] p-8 shadow-sm border border-[#363853]/10">
                    <h2 className="text-[#363853] font-bold text-xl mb-6 text-center">Đăng nhập</h2>

                    {error && (
                        <motion.div
                            initial={{ opacity: 0, scale: 0.95 }}
                            animate={{ opacity: 1, scale: 1 }}
                            className="bg-[#FFE2E9] text-[#FF6B6B] text-sm p-4 rounded-2xl mb-4 text-center font-medium"
                        >
                            {error}
                        </motion.div>
                    )}

                    <form onSubmit={handleSubmit} className="space-y-4">
                        <div>
                            <label className="text-[#363853] text-sm font-bold mb-2 block">
                                Tên đăng nhập hoặc email
                            </label>
                            <input
                                type="text"
                                value={username}
                                onChange={(e) => setUsername(e.target.value)}
                                placeholder="Nhập tên đăng nhập hoặc email"
                                autoCapitalize="none"
                                autoComplete="username"
                                className="w-full bg-[#F8F9FD] border-2 border-[#EBE9FF] rounded-2xl px-5 py-4 text-[#363853] placeholder:text-gray-400 focus:border-[#96A0DF] focus:outline-none transition-colors text-sm font-medium"
                            />
                        </div>

                        <div>
                            <label className="text-[#363853] text-sm font-bold mb-2 block">
                                Mật khẩu
                            </label>
                            <input
                                type="password"
                                value={password}
                                onChange={(e) => setPassword(e.target.value)}
                                placeholder="Nhập mật khẩu"
                                className="w-full bg-[#F8F9FD] border-2 border-[#EBE9FF] rounded-2xl px-5 py-4 text-[#363853] placeholder:text-gray-400 focus:border-[#96A0DF] focus:outline-none transition-colors text-sm font-medium"
                            />
                        </div>

                        <button
                            type="submit"
                            disabled={isLoading}
                            className={`w-full py-4 rounded-2xl text-white font-bold text-base shadow-lg transition-all active:scale-[0.98] ${isLoading
                                ? 'bg-gray-400 cursor-not-allowed'
                                : 'bg-[#96A0DF] hover:bg-[#7b86d4] shadow-[#96A0DF]/30'
                                }`}
                        >
                            {isLoading ? (
                                <span className="flex items-center justify-center gap-2">
                                    <span className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin"></span>
                                    Đang xử lý...
                                </span>
                            ) : (
                                'Đăng nhập'
                            )}
                        </button>
                    </form>
                    <div className="flex flex-col gap-3 mt-5 text-sm text-[#6C7AC9]">
                        <button onClick={() => onRecovery('forgot')}>Quên mật khẩu?</button>
                        <button onClick={() => onRecovery('resend')}>Gửi lại email xác thực</button>
                        {/* Only inside the Android app, which provides this channel */}
                        {window.CalmiApp && <button onClick={() => window.CalmiApp.postMessage('change-server')}>Đổi máy chủ</button>}
                    </div>

                    <div className="mt-6 text-center">
                        <p className="text-[#363853]/60 text-sm">
                            Chưa có tài khoản?{' '}
                            <button
                                onClick={onNavigateRegister}
                                className="text-[#96A0DF] font-bold hover:underline"
                            >
                                Đăng ký ngay
                            </button>
                        </p>
                    </div>
                </div>

                {/* Footer */}
                <p className="text-center text-[#363853]/40 text-xs mt-6">
                    © 2026 Calmi - Bảo vệ sức khỏe tinh thần học sinh
                </p>
            </motion.div>
        </div>
    );
};

export default Login;