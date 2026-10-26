import React, { createContext, useState, useEffect, useContext, useRef } from 'react';
import { getMoodStats, getStreak, getMoodHistory as getHistory } from '../services/moodService';

export const MoodContext = createContext();

export const MoodProvider = ({ children }) => {
    const [moodStats, setMoodStats] = useState([]);
    const [moodHistory, setMoodHistory] = useState([]);
    const [streak, setStreak] = useState({ count: 0, active: false, frozen: false, checkedInToday: false });
    const [loading, setLoading] = useState(true);
    const fetchedRef = useRef(false);

    useEffect(() => {
        if (fetchedRef.current) return;
        fetchedRef.current = true;
        refreshMoods();
    }, []);

    const refreshMoods = async () => {
        setLoading(true);
        try {
            const [stats, history, s] = await Promise.all([getMoodStats(), getHistory(), getStreak()]);
            setMoodStats(stats);
            setMoodHistory(history);
            setStreak(s);
        } catch (error) {
            console.error("Failed to load mood data", error);
        } finally {
            setLoading(false);
        }
    };

    // Helper to just update without setting loading state (for background refreshes)
    const silentRefresh = async () => {
        try {
            const [stats, history, s] = await Promise.all([getMoodStats(), getHistory(), getStreak()]);
            setMoodStats(stats);
            setMoodHistory(history);
            setStreak(s);
        } catch (error) {
            console.error("Failed to silently refresh mood data", error);
        }
    };

    return (
        <MoodContext.Provider value={{ moodStats, moodHistory, streak, loading, refreshMoods, silentRefresh }}>
            {children}
        </MoodContext.Provider>
    );
};

export const useMood = () => useContext(MoodContext);
