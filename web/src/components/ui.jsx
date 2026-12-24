import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { useBackHandler } from '../hooks/useBackHandler';

export const inputClass = 'w-full bg-[#F8F9FD] border-2 border-[#EBE9FF] rounded-xl px-4 py-3 text-[#363853] text-sm placeholder:text-gray-400 focus:border-[#96A0DF] focus:outline-none transition-colors';

const BUTTONS = {
    primary: 'bg-[#6C7AC9] text-white',
    dark: 'bg-[#363853] text-white',
    light: 'bg-gray-100 text-[#363853]',
    danger: 'bg-red-500 text-white',
};

export const Button = ({ kind = 'primary', busy = false, className = '', children, disabled, type = 'button', ...rest }) => (
    <button type={type} disabled={disabled || busy} aria-busy={busy}
        className={`min-h-[44px] px-4 py-2.5 rounded-xl font-bold text-sm active:scale-[0.98] transition-transform disabled:opacity-50 disabled:cursor-not-allowed ${BUTTONS[kind]} ${className}`} {...rest}>
        {busy ? 'Đang xử lý…' : children}
    </button>
);

export const Field = ({ label, hint, children }) => (
    <label className="block">
        <span className="block text-xs font-bold text-[#363853] mb-1.5">{label}</span>
        {children}
        {hint && <span className="block text-xs text-gray-500 mt-1">{hint}</span>}
    </label>
);

export const Badge = ({ className = 'bg-gray-100 text-gray-600', children }) => (
    <span className={`inline-block px-2.5 py-1 rounded-lg text-xs font-bold ${className}`}>{children}</span>
);

export const Notice = ({ kind = 'info', children }) => {
    if (!children) return null;
    const color = { info: 'bg-blue-50 text-blue-800', error: 'bg-red-50 text-red-700', success: 'bg-green-50 text-green-800' }[kind];
    return <p role={kind === 'error' ? 'alert' : 'status'} className={`text-sm rounded-xl p-3 whitespace-pre-line ${color}`}>{children}</p>;
};

/** Loading, error and empty states of a list, in one place. */
export const ListState = ({ loading, error, empty, emptyText = 'Chưa có dữ liệu', onRetry }) => {
    if (error) return (
        <div className="bg-white rounded-2xl p-6 text-center space-y-3">
            <p role="alert" className="text-sm text-red-600">{error}</p>
            <Button kind="dark" onClick={onRetry}>Thử lại</Button>
        </div>
    );
    if (loading) return (
        <div className="space-y-3" aria-label="Đang tải">
            {[0, 1, 2].map(i => <div key={i} className="h-20 rounded-2xl bg-white animate-pulse" />)}
        </div>
    );
    if (empty) return <p className="bg-white rounded-2xl p-8 text-center text-sm text-gray-500">{emptyText}</p>;
    return null;
};

/** Page header with a back button. */
export const PageHeader = ({ title, onBack, children }) => (
    <div className="px-6 py-5 flex items-center gap-4 bg-white shadow-sm relative z-10 shrink-0">
        <button onClick={onBack} aria-label="Quay lại" className="w-10 h-10 bg-gray-100 rounded-full flex items-center justify-center shrink-0">
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#363853" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M15 18l-6-6 6-6" /></svg>
        </button>
        <h1 className="text-xl font-bold text-[#363853] flex-1 truncate">{title}</h1>
        {children}
    </div>
);

/** Full-height sheet on phones, dialog on larger screens. Android back closes it. */
export const Sheet = ({ open, title, onClose, footer, children }) => {
    useBackHandler(open, onClose);
    // A portal, because pages are animated with transforms that would trap a fixed element.
    return createPortal(
        <AnimatePresence>
            {open && (
                <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
                    className="fixed inset-0 z-[90] bg-black/40 flex items-end sm:items-center justify-center text-[#363853]"
                    onClick={event => event.target === event.currentTarget && onClose()}>
                    <motion.div role="dialog" aria-modal="true" aria-label={typeof title === 'string' ? title : undefined}
                        initial={{ y: 40 }} animate={{ y: 0 }} exit={{ y: 40 }}
                        className="bg-white w-full max-w-[560px] max-h-[92vh] rounded-t-[28px] sm:rounded-[28px] flex flex-col overflow-hidden">
                        <div className="flex items-center gap-3 p-5 pb-3 shrink-0">
                            <h2 className="flex-1 text-lg font-bold min-w-0">{title}</h2>
                            <button onClick={onClose} aria-label="Đóng" className="w-10 h-10 rounded-full bg-gray-100 shrink-0">✕</button>
                        </div>
                        <div className="flex-1 overflow-y-auto px-5 pb-5">{children}</div>
                        {footer && <div className="p-4 border-t border-gray-100 bg-white shrink-0">{footer}</div>}
                    </motion.div>
                </motion.div>
            )}
        </AnimatePresence>,
        document.body);
};

/** Runs one async action at a time and keeps its error. */
export function useAction() {
    const [busy, setBusy] = useState('');
    const [error, setError] = useState('');
    const run = async (name, action) => {
        if (busy) return undefined;
        setBusy(name);
        setError('');
        try { return await action(); }
        catch (err) { setError(err.message || 'Có lỗi xảy ra'); return undefined; }
        finally { setBusy(''); }
    };
    return { busy, error, setError, run };
}
