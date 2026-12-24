import React, { useState, useEffect, useRef } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import Home from './pages/Home';
import CalmiChat from './pages/CalmiChat';
import AnonymousLetter from './pages/AnonymousLetter';
import Education from './pages/Education';
import Profile from './pages/Profile';
import EmergencyContacts from './pages/EmergencyContacts';
import AccountSettings from './pages/AccountSettings';
import MoodHistory from './pages/MoodHistory';
import Notifications from './pages/Notifications';
import Login from './pages/Login';
import Register from './pages/Register';
import AccountRecovery from './pages/AccountRecovery';
import { authAPI } from './api/auth';
import VoiceChat from './pages/VoiceChat';
import QuizMap from './pages/QuizMap';
import Privacy from './pages/Privacy';
import StaffApp, { isStaff } from './pages/staff/StaffApp';
import News from './pages/News';
import BottomNav from './components/BottomNav';
import AnimatedPage from './components/AnimatedPage';
import { NavigationContext } from './contexts/NavigationContext';
import { MoodProvider } from './contexts/MoodContext.jsx';

// Dev-only: API Performance Monitor (access via console: apiMonitor.report())
if (import.meta.env.DEV) {
    import('./utils/apiMonitor').then(({ apiMonitor }) => apiMonitor.enable());
}
import { isAuthenticated, getCurrentUser, setCurrentUser } from './api';
import { runBackHandler } from './utils/backStack';

function App() {
    const [recovery, setRecovery] = useState(() => {
        const params = new URLSearchParams(window.location.hash.slice(1));
        return ['reset', 'verify'].includes(params.get('auth')) ? { mode: params.get('auth'), token: params.get('token') || '' } : null;
    });
    const [viewStack, setViewStack] = useState([{ view: 'home' }]);
    // The Android back button can be pressed again before React has rendered the last press.
    const stack = useRef(viewStack);
    const show = next => { stack.current = next; setViewStack(next); };
    const [user, setUser] = useState(null);
    const [authView, setAuthView] = useState('login'); // 'login' or 'register'
    const [isCheckingAuth, setIsCheckingAuth] = useState(true);
    const { view: currentView, params } = viewStack[viewStack.length - 1];

    useEffect(() => {
        let active = true;
        const ended = () => { setUser(null); show([{ view: 'home' }]); };
        const changed = () => setUser(prev => (prev ? getCurrentUser() : prev));
        window.addEventListener('calmi:session-ended', ended);
        window.addEventListener('calmi:user-changed', changed);
        async function checkAuth() {
            try {
                if (isAuthenticated()) {
                    const response = await authAPI.getMe();
                    if (active) { setCurrentUser(response.data); setUser(response.data); }
                }
            } catch { if (active) setUser(null); }
            finally { if (active) setIsCheckingAuth(false); }
        }
        checkAuth();
        return () => { active = false; window.removeEventListener('calmi:session-ended', ended); window.removeEventListener('calmi:user-changed', changed); };
    }, []);

    const navigate = (view, params = {}) => {
        if (view === stack.current[stack.current.length - 1].view) return;
        show([...stack.current, { view, params }]);
    };

    const goBack = () => {
        if (stack.current.length <= 1) return false;
        show(stack.current.slice(0, -1));
        return true;
    };

    // Android back button bridge for the Flutter WebView: returns true when the web handled it,
    // false when the app should exit.
    useEffect(() => {
        window.calmiGoBack = () => {
            if (runBackHandler()) return true;
            if (recovery) { setRecovery(null); setAuthView('login'); return true; }
            if (!user) {
                if (authView !== 'login') { setAuthView('login'); return true; }
                return false;
            }
            return goBack();
        };
        return () => { delete window.calmiGoBack; };
    }, [recovery, user, authView]);

    const handleLoginSuccess = (userData) => {
        setUser(userData);
        show([{ view: 'home' }]);
    };

    const handleLogout = async () => {
        try { await authAPI.logout(); }
        catch { window.alert('Đã đăng xuất trên thiết bị này. Chưa xác nhận được việc thu hồi phiên trên máy chủ; hãy thử lại khi có mạng.'); }
        setUser(null);
    };

    if (recovery) return <AccountRecovery {...recovery} onBack={() => { setRecovery(null); setAuthView('login'); }} />;

    // Loading state
    if (isCheckingAuth) {
        return (
            <div className="min-h-screen bg-gradient-to-b from-[#EBE9FF] to-[#D6F1FF] flex items-center justify-center">
                <div className="flex flex-col items-center gap-4">
                    <div className="w-16 h-16 bg-white rounded-2xl shadow-lg flex items-center justify-center animate-pulse">
                        <img src="/assets/comments.svg" className="w-8 h-8" alt="Calmi" />
                    </div>
                    <p className="text-[#363853]/60 text-sm">Đang tải...</p>
                </div>
            </div>
        );
    }

    // Not logged in - show auth pages
    if (!user) {
        return (
            <div className="min-h-screen bg-[#eef1f6] flex justify-center">
                <div className="w-full max-w-[430px] bg-[#F8F9FD] h-screen relative shadow-xl overflow-hidden">
                    <AnimatePresence mode="wait">
                        {authView === 'login' ? (
                            <motion.div
                                key="login"
                                initial={{ opacity: 0, x: -20 }}
                                animate={{ opacity: 1, x: 0 }}
                                exit={{ opacity: 0, x: 20 }}
                                className="h-full"
                            >
                                <Login
                                    onLoginSuccess={handleLoginSuccess}
                                    onNavigateRegister={() => setAuthView('register')}
                                    onRecovery={mode => setRecovery({ mode })}
                                />
                            </motion.div>
                        ) : (
                            <motion.div
                                key="register"
                                initial={{ opacity: 0, x: 20 }}
                                animate={{ opacity: 1, x: 0 }}
                                exit={{ opacity: 0, x: -20 }}
                                className="h-full"
                            >
                                <Register
                                    onRegisterSuccess={() => setAuthView('login')}
                                    onNavigateLogin={() => setAuthView('login')}
                                />
                            </motion.div>
                        )}
                    </AnimatePresence>
                </div>
            </div>
        );
    }

    if (isStaff(user.role)) return <StaffApp user={user} onLogout={handleLogout} />;

    // Students
    return (
        <div className="min-h-screen bg-[#eef1f6] flex justify-center text-[#363853] font-sans">
            <div className="w-full max-w-[430px] bg-[#F8F9FD] h-screen flex flex-col relative shadow-xl overflow-hidden">
                <NavigationContext.Provider value={navigate}>
                    <MoodProvider>
                        <div className="flex-1 relative overflow-hidden flex flex-col">
                            <AnimatePresence initial={false}>
                                {currentView === 'home' && (
                                    <AnimatedPage key="home">
                                        <Home />
                                    </AnimatedPage>
                                )}
                                {currentView === 'calmi-chat' && (
                                    <AnimatedPage key="chat">
                                        <CalmiChat onBack={goBack} />
                                    </AnimatedPage>
                                )}
                                {currentView === 'anonymous-letter' && (
                                    <AnimatedPage key="letter">
                                        <AnonymousLetter onBack={goBack} reportId={params?.reportId} />
                                    </AnimatedPage>
                                )}
                                {currentView === 'education' && (
                                    <AnimatedPage key="edu">
                                        <Education onBack={goBack} />
                                    </AnimatedPage>
                                )}
                                {currentView === 'profile' && (
                                    <AnimatedPage key="profile">
                                        <Profile onBack={goBack} onLogout={handleLogout} />
                                    </AnimatedPage>
                                )}
                                {currentView === 'emergency-contacts' && (
                                    <AnimatedPage key="emergency">
                                        <EmergencyContacts onBack={goBack} />
                                    </AnimatedPage>
                                )}
                                {currentView === 'account-settings' && (
                                    <AnimatedPage key="account">
                                        <AccountSettings onBack={goBack} onLogout={handleLogout} onPrivacy={() => navigate('privacy')} />
                                    </AnimatedPage>
                                )}
                                {currentView === 'mood-detail' && (
                                    <AnimatedPage key="mood-detail">
                                        <MoodHistory onBack={goBack} />
                                    </AnimatedPage>
                                )}
                                {currentView === 'notifications' && (
                                    <AnimatedPage key="notifications">
                                        <Notifications onBack={goBack} onOpenReport={reportId => navigate('anonymous-letter', { reportId })} />
                                    </AnimatedPage>
                                )}
                                {currentView === 'voice-chat' && (
                                    <AnimatedPage key="voice-chat">
                                        <VoiceChat onBack={goBack} />
                                    </AnimatedPage>
                                )}
                                {currentView === 'quiz-map' && (
                                    <AnimatedPage key="quiz-map">
                                        <QuizMap onBack={goBack} />
                                    </AnimatedPage>
                                )}
                                {currentView === 'privacy' && (
                                    <AnimatedPage key="privacy">
                                        <Privacy onBack={goBack} />
                                    </AnimatedPage>
                                )}
                                {currentView === 'news' && (
                                    <AnimatedPage key="news">
                                        <News onBack={goBack} />
                                    </AnimatedPage>
                                )}
                            </AnimatePresence>
                        </div>

                        {/* BottomNav is outside AnimatePresence so it stays fixed */}
                        <AnimatePresence>
                            {currentView === 'home' && (
                                <motion.div
                                    initial={{ y: 200, opacity: 0 }}
                                    animate={{ y: 0, opacity: 1 }}
                                    exit={{ y: 200, opacity: 0 }}
                                    transition={{ type: "spring", damping: 30, stiffness: 150, mass: 1 }}
                                    className="absolute bottom-3 left-6 right-6 z-50"
                                >
                                    <BottomNav currentView={currentView} />
                                </motion.div>
                            )}
                        </AnimatePresence>
                    </MoodProvider>
                </NavigationContext.Provider>
            </div>
        </div>
    );
}

export default App;
