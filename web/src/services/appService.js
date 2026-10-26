
export const appData = {
    features: [
        {
            id: 'anonymous-letter',
            title: "Hòm thư",
            subtitle: "Thư ẩn danh",
            icon: "/assets/mailbox.svg",
            bgIcon: "/assets/quote_mark.svg",
            bgColor: "bg-[#FFE2E9]",
            path: 'anonymous-letter'
        },
        {
            id: 'calmi-chat',
            title: "Calmi AI",
            subtitle: "Hỗ trợ & Tâm sự",
            icon: "/assets/comments.svg",
            bgIcon: "/assets/fi-sr-hand-holding-heart.svg",
            bgColor: "bg-[#EBE9FF]",
            path: 'calmi-chat'
        },
        {
            id: 'education',
            title: "Học tập",
            subtitle: "Giữ an toàn",
            icon: "/assets/book.svg",
            bgIcon: "/assets/fi-sr-book.svg",
            bgColor: "bg-[#D6F1FF]",
            path: 'education'
        },
        {
            id: 'profile',
            title: "Cảm xúc",
            subtitle: "Nhật ký cảm xúc",
            icon: "/assets/heart.svg",
            bgIcon: "/assets/fi-sr-smile.svg",
            bgColor: "bg-[#FFECC8]",
            path: 'mood-detail'
        },
        {
            id: 'quiz-map',
            title: "Bài tập",
            subtitle: "Quiz Candy Crush",
            icon: "/assets/trophy.svg",
            bgIcon: "/assets/fi-sr-book.svg",
            bgColor: "bg-[#E8F5E9]",
            path: 'quiz-map'
        },
        {
            id: 'news',
            title: "Tin tức",
            subtitle: "Góc tin tức",
            icon: "/assets/compass.svg",
            bgIcon: "/assets/fi-sr-book.svg",
            bgColor: "bg-[#F5E8F3]",
            path: 'news'
        },
    ],
    emergencyContacts: [
        { id: 1, name: "Tổng đài Quốc gia", number: "111", desc: "Bảo vệ trẻ em (24/7)", icon: "🛡️" },
        { id: 2, name: "Cảnh sát (Công an)", number: "113", desc: "Khẩn cấp, nguy hiểm", icon: "👮" },
        { id: 3, name: "Cứu thương", number: "115", desc: "Vấn đề sức khỏe gấp", icon: "🚑" },
        { id: 4, name: "Cô Lan (Tâm lý)", number: "0905 123 456", desc: "Tư vấn trường học", icon: "👩‍🏫" },
        { id: 5, name: "Bố (Mẹ)", number: "0987 654 321", desc: "Gia đình", icon: "🏠" }
    ]
};

export const getFeatures = () => Promise.resolve(appData.features);
export const getEmergencyContacts = () => Promise.resolve(appData.emergencyContacts);
