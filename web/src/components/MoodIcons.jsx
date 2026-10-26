import React from 'react';

export const MoodThinking = ({ className = "w-12 h-12" }) => (
    <svg viewBox="0 0 100 100" className={className} fill="none" xmlns="http://www.w3.org/2000/svg">
        <circle cx="50" cy="50" r="45" fill="#FFD93D" stroke="#F4C724" strokeWidth="2" />
        <g transform="translate(0, 5)">
            <circle cx="35" cy="40" r="5" fill="#363853" />
            <circle cx="65" cy="40" r="5" fill="#363853" />
            <path d="M30 30 Q35 25 40 30" stroke="#363853" strokeWidth="3" strokeLinecap="round" />
            <path d="M60 25 Q65 20 70 25" stroke="#363853" strokeWidth="3" strokeLinecap="round" />
            <path d="M45 65 Q50 70 55 65" stroke="#363853" strokeWidth="3" strokeLinecap="round" />
            <path d="M75 15 L85 25 M80 10 L95 15" stroke="#363853" strokeWidth="3" strokeLinecap="round" />
        </g>
        <path d="M25 75 Q35 85 55 80" stroke="#E0E0E0" strokeWidth="3" strokeLinecap="round" opacity="0.5" />
    </svg>
);

export const MoodGreat = ({ className = "w-12 h-12" }) => (
    <svg viewBox="0 0 100 100" className={className} fill="none" xmlns="http://www.w3.org/2000/svg">
        <defs>
            <linearGradient id="gradGreat" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" style={{ stopColor: '#FFD700', stopOpacity: 1 }} />
                <stop offset="100%" style={{ stopColor: '#FFA500', stopOpacity: 1 }} />
            </linearGradient>
        </defs>
        <circle cx="50" cy="50" r="45" fill="url(#gradGreat)" />
        {/* Star Eyes */}
        <path d="M30 40 L35 28 L40 40 L52 40 L42 48 L46 60 L35 52 L24 60 L28 48 L18 40 Z" fill="#FFFFFF" />
        <path d="M70 40 L75 28 L80 40 L92 40 L82 48 L86 60 L75 52 L64 60 L68 48 L58 40 Z" fill="#FFFFFF" />
        <path d="M30 65 Q50 85 70 65" stroke="#FFFFFF" strokeWidth="5" strokeLinecap="round" />
    </svg>
);

export const MoodGood = ({ className = "w-12 h-12" }) => (
    <svg viewBox="0 0 100 100" className={className} fill="none" xmlns="http://www.w3.org/2000/svg">
        <defs>
            <linearGradient id="gradGood" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" style={{ stopColor: '#FFB6C1', stopOpacity: 1 }} />
                <stop offset="100%" style={{ stopColor: '#FF69B4', stopOpacity: 1 }} />
            </linearGradient>
        </defs>
        <circle cx="50" cy="50" r="45" fill="url(#gradGood)" />
        <path d="M30 40 Q35 30 40 40" stroke="#FFFFFF" strokeWidth="4" strokeLinecap="round" />
        <path d="M60 40 Q65 30 70 40" stroke="#FFFFFF" strokeWidth="4" strokeLinecap="round" />
        <path d="M30 60 Q50 80 70 60" stroke="#FFFFFF" strokeWidth="4" strokeLinecap="round" />
        <circle cx="25" cy="55" r="5" fill="#FF69B4" opacity="0.6" />
        <circle cx="75" cy="55" r="5" fill="#FF69B4" opacity="0.6" />
    </svg>
);

export const MoodNormal = ({ className = "w-12 h-12" }) => (
    <svg viewBox="0 0 100 100" className={className} fill="none" xmlns="http://www.w3.org/2000/svg">
        <defs>
            <linearGradient id="gradNormal" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" style={{ stopColor: '#96A0DF', stopOpacity: 1 }} />
                <stop offset="100%" style={{ stopColor: '#6C7AC9', stopOpacity: 1 }} />
            </linearGradient>
        </defs>
        <circle cx="50" cy="50" r="45" fill="url(#gradNormal)" />
        <circle cx="35" cy="40" r="5" fill="#FFFFFF" />
        <circle cx="65" cy="40" r="5" fill="#FFFFFF" />
        <line x1="30" y1="65" x2="70" y2="65" stroke="#FFFFFF" strokeWidth="4" strokeLinecap="round" />
    </svg>
);

export const MoodSad = ({ className = "w-12 h-12" }) => (
    <svg viewBox="0 0 100 100" className={className} fill="none" xmlns="http://www.w3.org/2000/svg">
        <defs>
            <linearGradient id="gradSad" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" style={{ stopColor: '#8FBFFF', stopOpacity: 1 }} />
                <stop offset="100%" style={{ stopColor: '#4A90E2', stopOpacity: 1 }} />
            </linearGradient>
        </defs>
        <circle cx="50" cy="50" r="45" fill="url(#gradSad)" />
        <path d="M30 40 Q35 35 40 40" stroke="#FFFFFF" strokeWidth="4" strokeLinecap="round" />
        <path d="M60 40 Q65 35 70 40" stroke="#FFFFFF" strokeWidth="4" strokeLinecap="round" />
        <path d="M35 70 Q50 60 65 70" stroke="#FFFFFF" strokeWidth="4" strokeLinecap="round" />
        <path d="M70 50 Q65 60 70 70" stroke="#A9D0FF" strokeWidth="2" fill="#A9D0FF" />
    </svg>
);

export const MoodAngry = ({ className = "w-12 h-12" }) => (
    <svg viewBox="0 0 100 100" className={className} fill="none" xmlns="http://www.w3.org/2000/svg">
        <defs>
            <linearGradient id="gradAngry" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" style={{ stopColor: '#FF6B6B', stopOpacity: 1 }} />
                <stop offset="100%" style={{ stopColor: '#FF4545', stopOpacity: 1 }} />
            </linearGradient>
        </defs>
        <circle cx="50" cy="50" r="45" fill="url(#gradAngry)" />
        <path d="M30 35 L45 40" stroke="#FFFFFF" strokeWidth="4" strokeLinecap="round" />
        <path d="M70 35 L55 40" stroke="#FFFFFF" strokeWidth="4" strokeLinecap="round" />
        <circle cx="35" cy="45" r="4" fill="#FFFFFF" />
        <circle cx="65" cy="45" r="4" fill="#FFFFFF" />
        <path d="M35 65 Q50 55 65 65" stroke="#FFFFFF" strokeWidth="4" strokeLinecap="round" />
    </svg>
);
