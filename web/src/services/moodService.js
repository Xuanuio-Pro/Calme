import { getFromStorage, saveToStorage } from './storage';
import { MoodGreat, MoodGood, MoodNormal, MoodSad, MoodAngry } from '../components/MoodIcons';
import moodsAPI from '../api/moods';

const STORAGE_KEY = 'user_moods';
const USE_API = true; // Toggle between API and localStorage

export const moodOptions = [
    { value: 100, label: 'Tuyệt vời', emoji: 'excellent', Icon: MoodGreat, color: '#FFD700' }, // Gold
    { value: 80, label: 'Vui vẻ', emoji: 'happy', Icon: MoodGood, color: '#FFB6C1' },    // Pink
    { value: 60, label: 'Bình thường', emoji: 'normal', Icon: MoodNormal, color: '#96A0DF' }, // Purple
    { value: 40, label: 'Buồn', emoji: 'sad', Icon: MoodSad, color: '#8FBFFF' },    // Blue
    { value: 20, label: 'Tức giận', emoji: 'angry', Icon: MoodAngry, color: '#FF6B6B' },  // Red
];

// ===== API Mode Functions =====
const getMoodHistoryFromAPI = async () => {
    try {
        const response = await moodsAPI.getMyMoods();
        // Backend returns: { status_code, success, data: [...], total, message }
        // data is the array directly, NOT data.moods
        const moods = response.data || [];

        return moods.map(m => ({
            date: m.mood_date + 'T00:00:00.000Z', // Add time to match localStorage format
            value: m.mood_value,
            note: m.note || ''
        }));
    } catch (error) {
        console.error('Failed to get mood history from API, falling back to localStorage:', error);
        return await getFromStorage(STORAGE_KEY, []);
    }
};

const getMoodHistoryFromStorage = async () => {
    return await getFromStorage(STORAGE_KEY, []);
};

export const getMoodHistory = USE_API ? getMoodHistoryFromAPI : getMoodHistoryFromStorage;

// ===== Save Mood =====
const saveMoodToAPI = async (moodData) => {
    try {
        // moodData: { date: string (ISO), value: number, note: string }
        // DON'T send mood_date - let backend determine it using Vietnam timezone
        await moodsAPI.saveMood({
            mood_value: moodData.value,
            note: moodData.note || ''
            // mood_date is omitted - backend will use Vietnam timezone
        });

        // Return updated history
        return await getMoodHistoryFromAPI();
    } catch (error) {
        console.error('Failed to save mood to API, falling back to localStorage:', error);
        return await saveMoodToStorage(moodData);
    }
};

const saveMoodToStorage = async (moodData) => {
    // moodData: { date: string (ISO), value: number, note: string }
    const history = await getMoodHistoryFromStorage();
    // Check if entry for today exists, if so update it
    const today = new Date().toISOString().split('T')[0];
    const existingIndex = history.findIndex(m => m.date.startsWith(today));

    if (existingIndex >= 0) {
        history[existingIndex] = { ...history[existingIndex], ...moodData, date: new Date().toISOString() };
    } else {
        history.push({ ...moodData, date: new Date().toISOString() });
    }

    // Sort by date descending
    history.sort((a, b) => new Date(b.date) - new Date(a.date));

    await saveToStorage(STORAGE_KEY, history);
    return history;
};

export const saveMood = USE_API ? saveMoodToAPI : saveMoodToStorage;

// ===== Get Mood Stats =====
const getMoodStatsFromAPI = async () => {
    try {
        const response = await moodsAPI.getStats(7);
        // Backend returns: { status_code, success, data: { stats: [...], average: X }, message }
        const statsData = response.data?.stats || [];

        // Transform stats to frontend format
        const last7Days = statsData.map(stat => {
            // Get day name in Vietnamese
            const days = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];
            const dateObj = new Date(stat.date);
            const dayName = days[dateObj.getDay()];

            return {
                date: stat.date,
                dayName: dayName,
                value: stat.mood_value || 0,
                hasEntry: stat.has_entry
            };
        });

        return last7Days;
    } catch (error) {
        console.error('Failed to get stats from API, falling back to localStorage:', error);
        return await getMoodStatsFromStorage();
    }
};

const getMoodStatsFromStorage = async () => {
    const history = await getMoodHistoryFromStorage();
    // Process data for charts - get last 7 days
    const last7Days = [];
    for (let i = 6; i >= 0; i--) {
        const d = new Date();
        d.setDate(d.getDate() - i);
        const dateStr = d.toISOString().split('T')[0]; // YYYY-MM-DD

        // Find mood for this day
        // Note: history date is ISO string full timestamp
        const entry = history.find(h => h.date.startsWith(dateStr));

        // Get day name
        const days = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];
        const dayName = days[d.getDay()];

        last7Days.push({
            date: dateStr,
            dayName: dayName,
            value: entry ? entry.value : 0, // 0 means no record
            hasEntry: !!entry
        });
    }
    return last7Days;
};

export const getMoodStats = USE_API ? getMoodStatsFromAPI : getMoodStatsFromStorage;

// ===== Get Streak =====
const getStreakFromAPI = async () => {
    try {
        const response = await moodsAPI.getStreak();
        // Backend returns: { status_code, success, data: { count, active, checked_in_today }, message }
        const streakData = response.data || { count: 0, active: false, checked_in_today: false };

        return {
            count: streakData.count,
            active: streakData.active,
            checkedInToday: streakData.checked_in_today,  // Use backend data
            frozen: false
        };
    } catch (error) {
        console.error('Failed to get streak from API, falling back to localStorage:', error);
        return await getStreakFromStorage();
    }
};

const getStreakFromStorage = async () => {
    const history = await getMoodHistoryFromStorage();
    if (!history || history.length === 0) return { count: 0, active: false };

    // Get unique sorted dates (just in case)
    const uniqueDates = [...new Set(history.map(h => h.date.split('T')[0]))].sort((a, b) => new Date(b) - new Date(a));

    if (uniqueDates.length === 0) return { count: 0, active: false };

    const today = new Date().toISOString().split('T')[0];
    const yesterday = new Date(Date.now() - 86400000).toISOString().split('T')[0];

    // Check if the latest entry is today or yesterday
    const latestDate = uniqueDates[0];

    if (latestDate !== today && latestDate !== yesterday) {
        // Streak broken
        return { count: 0, active: false };
    }

    let currentCount = 0;

    // We align our check pointer to latestDate
    let pointer = new Date(latestDate);

    for (let i = 0; i < uniqueDates.length; i++) {
        const dateString = pointer.toISOString().split('T')[0];
        if (uniqueDates[i] === dateString) {
            currentCount++;
            // Move pointer back 1 day
            pointer.setDate(pointer.getDate() - 1);
        } else {
            // Break in continuity
            break;
        }
    }

    return {
        count: currentCount,
        active: latestDate === today, // Active means "checked in today"
        frozen: latestDate === yesterday // Frozen means "streak safe, but need to check in today"
    };
};

export const getStreak = USE_API ? getStreakFromAPI : getStreakFromStorage;
