/** Pick a suggestion from the week's moods ({ mood_value: 20..100, has_entry }); null without entries. */
export function recommend(stats) {
    const values = (stats || []).filter(day => day.has_entry).map(day => day.mood_value);
    if (!values.length) return null;
    const average = values.reduce((sum, value) => sum + value, 0) / values.length;
    if (average <= 40) return {
        view: 'calmi-chat', icon: '🫂', color: 'bg-[#EBE9FF]', title: 'Tâm sự với Calmi',
        reason: 'Mấy hôm nay có vẻ không dễ dàng. Kể cho Calmi nghe nhé.',
    };
    if (average < 70) return {
        view: 'education', icon: '🧘', color: 'bg-[#D6F1FF]', title: 'Hít thở và thư giãn',
        reason: 'Một bài tập ngắn có thể giúp bạn thấy nhẹ hơn.',
    };
    return {
        view: 'quiz-map', icon: '🚀', color: 'bg-[#E8F5E9]', title: 'Chinh phục cấp độ mới',
        reason: 'Bạn đang có một tuần vui. Thử sức thêm một cấp độ nào!',
    };
}
