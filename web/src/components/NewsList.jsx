import React, { useEffect, useState } from 'react';
import { newsAPI } from '../api/manage';
import { useLoad } from '../hooks/useLoad';
import { NEWS_CATEGORIES, formatDate } from '../utils/format';
import { Button, ListState, Notice, Sheet, useAction } from './ui';

const PAGE = 20;

/** Published articles with search, topics and a reader. */
const NewsList = () => {
    const [category, setCategory] = useState('');
    const [search, setSearch] = useState('');
    const [q, setQ] = useState('');
    const [open, setOpen] = useState(null);
    const { busy, error, run } = useAction();
    useEffect(() => {
        const timer = setTimeout(() => setQ(search.trim()), 300);
        return () => clearTimeout(timer);
    }, [search]);
    const news = useLoad(() => newsAPI.list({ category, q, limit: PAGE }).then(r => ({ items: r.data || [], total: r.total || 0 })), [category, q]);
    const article = useLoad(() => (open ? newsAPI.get(open).then(r => r.data) : Promise.resolve(null)), [open]);
    const items = news.data?.items || [];

    return (
        <div className="space-y-4">
            <input type="search" aria-label="Tìm tin tức" placeholder="Tìm bài viết" className="w-full bg-white rounded-xl px-4 min-h-[44px] text-sm outline-none focus:ring-2 focus:ring-[#96A0DF]" value={search} onChange={e => setSearch(e.target.value)} />
            <div className="flex gap-2 overflow-x-auto scrollbar-hide pb-1">
                {[['', 'Tất cả'], ...Object.entries(NEWS_CATEGORIES)].map(([value, label]) => (
                    <button key={value} onClick={() => setCategory(value)} aria-pressed={category === value}
                        className={`px-4 min-h-[40px] rounded-full text-sm font-bold whitespace-nowrap ${category === value ? 'bg-[#363853] text-white' : 'bg-white text-gray-600'}`}>{label}</button>
                ))}
            </div>
            <ListState loading={news.loading && !items.length} error={news.error} empty={!items.length} emptyText={q || category ? 'Không tìm thấy bài viết nào.' : 'Chưa có bài viết nào.'} onRetry={news.reload} />
            {!news.error && items.map(item => (
                <button key={item.id} onClick={() => setOpen(item.id)} className="w-full text-left bg-white rounded-2xl p-4 shadow-sm flex gap-4 active:scale-[0.99] transition-transform">
                    <span className="w-14 h-14 rounded-xl bg-[#F5E8F3] flex items-center justify-center text-3xl shrink-0" aria-hidden="true">{item.emoji}</span>
                    <span className="min-w-0">
                        <span className="block font-bold leading-snug">{item.title}</span>
                        <span className="block text-sm text-gray-600 line-clamp-2 mt-1">{item.summary}</span>
                        <span className="block text-xs text-gray-500 mt-1">{NEWS_CATEGORIES[item.category]} · {formatDate(item.published_at)}</span>
                    </span>
                </button>
            ))}
            {news.data && !news.error && items.length < news.data.total && (
                <Button kind="light" className="w-full" busy={busy === 'more'} onClick={() => run('more', async () => {
                    const response = await newsAPI.list({ category, q, limit: PAGE, skip: items.length });
                    news.setData(prev => ({ items: [...prev.items, ...(response.data || [])], total: response.total || 0 }));
                })}>Xem thêm</Button>
            )}
            <Notice kind="error">{error}</Notice>
            <Sheet open={!!open} title={article.data?.id === open ? article.data?.title : 'Tin tức'} onClose={() => setOpen(null)}>
                {article.data?.id !== open ? <ListState loading={article.loading} error={article.error} onRetry={article.reload} /> : article.data && (
                    <article className="space-y-3">
                        <p className="text-xs text-gray-500">{NEWS_CATEGORIES[article.data.category]} · {formatDate(article.data.published_at)}{article.data.source ? ` · ${article.data.source}` : ''}</p>
                        <p className="whitespace-pre-line break-words leading-relaxed">{article.data.content}</p>
                    </article>
                )}
            </Sheet>
        </div>
    );
};

export default NewsList;
