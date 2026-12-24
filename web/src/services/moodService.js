import { MoodGreat, MoodGood, MoodNormal, MoodSad, MoodAngry } from '../components/MoodIcons';
import moodsAPI from '../api/moods';
import { buildMoodNote } from './moodNote.js';

// Mood data lives on the server only. Failures are thrown so the UI can tell the student,
// instead of silently writing to a device-wide localStorage copy that never syncs.

export const moodOptions = [
    { value: 100, label: 'Tuyệt vời', emoji: 'excellent', Icon: MoodGreat, color: '#FFD700' }, // Gold
    { value: 80, label: 'Vui vẻ', emoji: 'happy', Icon: MoodGood, color: '#FFB6C1' },    // Pink
    { value: 60, label: 'Bình thường', emoji: 'normal', Icon: MoodNormal, color: '#96A0DF' }, // Purple
    { value: 40, label: 'Buồn', emoji: 'sad', Icon: MoodSad, color: '#8FBFFF' },    // Blue
    { value: 20, label: 'Tức giận', emoji: 'angry', Icon: MoodAngry, color: '#FF6B6B' },  // Red
];

const PICTURES = { excellent: 'e9', happy: 'e2', normal: 'e8', sad: 'e5', angry: 'e7' };
export const moodImage = option => `/assets/${PICTURES[option?.emoji] || 'e8'}.png`;

export const getMoodHistory = async () => {
    const response = await moodsAPI.getMyMoods();
    // Backend returns: { status_code, success, data: [...], total, message }
    const moods = response.data || [];

    return moods.map(m => ({
        date: m.mood_date + 'T00:00:00.000Z',
        value: m.mood_value,
        note: m.note || ''
    }));
};

// moodData: { value: number, label: string, survey?: { reason, company, sleep } }
export const saveMood = async (moodData) => {
    // mood_date is omitted - backend uses Vietnam timezone
    await moodsAPI.saveMood({
        mood_value: moodData.value,
        note: buildMoodNote(moodData.label, moodData.survey),
    });
};

export const getMoodStats = async () => {
    const response = await moodsAPI.getStats(7);
    // Backend returns: { status_code, success, data: { stats: [...], average: X }, message }
    const statsData = response.data?.stats || [];
    const days = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];

    return statsData.map(stat => ({
        date: stat.date,
        dayName: days[new Date(stat.date).getDay()],
        value: stat.mood_value || 0,
        hasEntry: stat.has_entry
    }));
};

export const getStreak = async () => {
    const response = await moodsAPI.getStreak();
    // Backend returns: { status_code, success, data: { count, active, checked_in_today }, message }
    const streakData = response.data || { count: 0, active: false, checked_in_today: false };

    return {
        count: streakData.count,
        active: streakData.active,
        checkedInToday: streakData.checked_in_today,
        frozen: false
    };
};
