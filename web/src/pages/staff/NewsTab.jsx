import React, { useState } from 'react';
import { newsAPI } from '../../api/manage';
import ConfirmModal from '../../components/ConfirmModal';
import NewsList from '../../components/NewsList';
import { Badge, Button, Field, ListState, Notice, Sheet, inputClass, useAction } from '../../components/ui';
import { useLoad } from '../../hooks/useLoad';
import { NEWS_CATEGORIES, formatDate } from '../../utils/format';

const EMPTY = { title: '', summary: '', content: '', category: 'GENERAL', emoji: '📰', source: '', status: 'DRAFT' };
const EDITORS = ['SYSTEM_ADMIN', 'SCHOOL_ADMIN', 'COUNSELOR'];

const Editor = ({ articleId, onClose, onSaved }) => {
    const isNew = articleId === 'new';
    const article = useLoad(() => (articleId && !isNew ? newsAPI.get(articleId).then(r => ({ ...r.data, source: r.data.source || '' })) : Promise.resolve(articleId ? EMPTY : null)), [articleId]);
    const [confirm, setConfirm] = useState(false);
    const { busy, error, run } = useAction();
    const form = article.data;
    const set = key => event => article.setData(prev => ({ ...prev, [key]: event.target.value }));
    const save = status => run(status, async () => {
        const data = Object.fromEntries(Object.keys(EMPTY).map(key => [key, form[key]]));
        await newsAPI.save(isNew ? null : articleId, { ...data, emoji: data.emoji.trim() || '📰', source: data.source.trim() || null, status });
        onSaved(status === 'PUBLISHED' ? 'Bài viết đang hiển thị cho người đọc.' : 'Đã lưu bản nháp.');
    });

    return (
        <Sheet open={!!articleId} title={isNew ? 'Bài viết mới' : 'Sửa bài viết'} onClose={onClose}>
            {!form ? <ListState loading={article.loading} error={article.error} onRetry={article.reload} /> : (
                <form className="space-y-4" onSubmit={e => { e.preventDefault(); save(e.nativeEvent.submitter?.value || 'DRAFT'); }}>
                    <div className="grid grid-cols-[80px,1fr] gap-3">
                        <Field label="Biểu tượng"><input className={`${inputClass} text-center text-xl px-1`} maxLength={16} value={form.emoji} onChange={set('emoji')} /></Field>
                        <Field label="Chủ đề"><select className={inputClass} value={form.category} onChange={set('category')}>{Object.entries(NEWS_CATEGORIES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></Field>
                    </div>
                    <Field label="Tiêu đề"><input className={inputClass} required minLength={3} maxLength={200} value={form.title} onChange={set('title')} /></Field>
                    <Field label="Tóm tắt"><textarea className={inputClass} rows={2} maxLength={500} value={form.summary} onChange={set('summary')} /></Field>
                    <Field label="Nội dung"><textarea className={inputClass} rows={10} required minLength={10} maxLength={20000} value={form.content} onChange={set('content')} /></Field>
                    <Field label="Nguồn (không bắt buộc)"><input className={inputClass} maxLength={255} value={form.source} onChange={set('source')} /></Field>
                    <Notice kind="error">{error}</Notice>
                    <div className="grid grid-cols-2 gap-2">
                        <Button type="submit" kind="light" value="DRAFT" busy={busy === 'DRAFT'}>{form.status === 'PUBLISHED' ? 'Gỡ về nháp' : 'Lưu nháp'}</Button>
                        <Button type="submit" value="PUBLISHED" busy={busy === 'PUBLISHED'}>{form.status === 'PUBLISHED' ? 'Lưu' : 'Đăng bài'}</Button>
                    </div>
                    {!isNew && <Button kind="light" className="w-full text-red-600" busy={busy === 'delete'} onClick={() => setConfirm(true)}>Xóa bài viết</Button>}
                </form>
            )}
            <ConfirmModal isOpen={confirm} onClose={() => setConfirm(false)} title="Xóa bài viết?" confirmText="Xóa" message="Bài viết sẽ mất hẳn và không khôi phục được."
                onConfirm={() => run('delete', async () => { await newsAPI.remove(articleId); onSaved('Đã xóa bài viết.'); })} />
        </Sheet>
    );
};

const Managed = ({ user }) => {
    const articles = useLoad(() => newsAPI.managed().then(r => r.data || []), []);
    const [editing, setEditing] = useState(null);
    const [message, setMessage] = useState('');
    return (
        <div className="space-y-4">
            <p className="text-sm text-gray-600">{user.role === 'SYSTEM_ADMIN' ? 'Bài bạn đăng sẽ hiển thị cho mọi trường.' : 'Bài bạn đăng chỉ hiển thị cho trường của bạn.'}</p>
            <Button className="w-full" onClick={() => { setMessage(''); setEditing('new'); }}>Viết bài mới</Button>
            <Notice kind="success">{message}</Notice>
            <ListState loading={articles.loading && !articles.data} error={articles.error} empty={!articles.data?.length} emptyText="Bạn chưa có bài viết nào." onRetry={articles.reload} />
            {!articles.error && (articles.data || []).map(item => (
                <button key={item.id} onClick={() => { setMessage(''); setEditing(item.id); }} className="w-full text-left bg-white rounded-2xl p-4 shadow-sm flex gap-3">
                    <span className="text-2xl" aria-hidden="true">{item.emoji}</span>
                    <span className="flex-1 min-w-0">
                        <span className="block font-bold">{item.title}</span>
                        <span className="block text-xs text-gray-500">{NEWS_CATEGORIES[item.category]} · {formatDate(item.published_at || item.updated_at)}</span>
                    </span>
                    <span><Badge className={item.status === 'PUBLISHED' ? 'bg-green-100 text-green-700' : undefined}>{item.status === 'PUBLISHED' ? 'Đã đăng' : 'Nháp'}</Badge></span>
                </button>
            ))}
            <Editor articleId={editing} onClose={() => setEditing(null)} onSaved={text => { setEditing(null); setMessage(text); articles.reload(); }} />
        </div>
    );
};

const NewsTab = ({ user }) => {
    const canEdit = EDITORS.includes(user.role);
    const [managing, setManaging] = useState(false);
    if (!canEdit) return <NewsList />;
    return (
        <div className="space-y-4">
            <div className="grid grid-cols-2 bg-white rounded-xl p-1">
                {[[false, 'Đọc tin'], [true, 'Quản lý bài viết']].map(([value, label]) => (
                    <button key={label} onClick={() => setManaging(value)} aria-pressed={managing === value} className={`min-h-[40px] rounded-lg text-sm font-bold ${managing === value ? 'bg-[#363853] text-white' : 'text-gray-600'}`}>{label}</button>
                ))}
            </div>
            {managing ? <Managed user={user} /> : <NewsList />}
        </div>
    );
};

export default NewsTab;
