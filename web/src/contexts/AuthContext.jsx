/**
 * Auth Context - Quản lý authentication state.
 */
import React, { createContext, useContext, useState, useEffect } from 'react';
import { authAPI, isAuthenticated, getCurrentUser, setAuthTokens, setCurrentUser } from '../api';

const AuthContext = createContext(null);

export const AuthProvider = ({ children }) => {
    const [user, setUser] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);

    // Load user on mount
    useEffect(() => {
        const loadUser = async () => {
            if (isAuthenticated()) {
                const savedUser = getCurrentUser();
                if (savedUser) {
                    setUser(savedUser);
                } else {
                    try {
                        const response = await authAPI.getMe();
                        const userData = response.data;
                        setCurrentUser(userData);
                        setUser(userData);
                    } catch (e) {
                        console.error('Failed to load user:', e);
                        authAPI.logout();
                    }
                }
            }
            setLoading(false);
        };
        loadUser();
    }, []);

    const login = async (username, password) => {
        setError(null);
        try {
            const response = await authAPI.login(username, password);
            const { access_token, refresh_token } = response.data;
            setAuthTokens(access_token, refresh_token);

            // Get user profile
            const meResponse = await authAPI.getMe();
            const userData = meResponse.data;
            setCurrentUser(userData);
            setUser(userData);

            return userData;
        } catch (e) {
            setError(e.message);
            throw e;
        }
    };

    const logout = async () => {
        await authAPI.logout();
        setUser(null);
    };

    return (
        <AuthContext.Provider value={{
            user,
            loading,
            error,
            isAuthenticated: !!user,
            login,
            logout,
        }}>
            {children}
        </AuthContext.Provider>
    );
};

export const useAuth = () => {
    const context = useContext(AuthContext);
    if (!context) {
        throw new Error('useAuth must be used within AuthProvider');
    }
    return context;
};

export default AuthContext;
