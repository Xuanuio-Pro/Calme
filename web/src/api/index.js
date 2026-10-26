/**
 * API Index - Export all API modules.
 */
export { default as apiClient } from './client';
export { default as authAPI, isAuthenticated, getCurrentUser, setAuthTokens, setCurrentUser } from './auth';
export { default as chatAPI } from './chat';
export { default as reportsAPI } from './reports';
export { default as educationAPI } from './education';
export { default as quizAPI } from './quiz';
