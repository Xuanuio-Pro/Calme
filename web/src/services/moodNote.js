// Backend MoodCreate.note allows at most 500 characters.
export const MOOD_NOTE_MAX = 500;

// Keep the survey answers the student typed; they were previously collected and dropped.
export const buildMoodNote = (label, survey = {}) => {
    const parts = [label];
    if (survey.reason?.trim()) parts.push(`Lý do: ${survey.reason.trim()}`);
    if (survey.company?.trim()) parts.push(`Chơi với: ${survey.company.trim()}`);
    if (survey.sleep) parts.push(`Giấc ngủ: ${survey.sleep}`);
    return parts.join(' · ').slice(0, MOOD_NOTE_MAX);
};
