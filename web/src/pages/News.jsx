import React from 'react';
import NewsList from '../components/NewsList';
import { PageHeader } from '../components/ui';

const News = ({ onBack }) => (
    <div className="flex flex-col h-full bg-[#fae8f3] relative overflow-hidden animate-slide-in">
        <PageHeader title="Tin tức" onBack={onBack} />
        <div className="flex-1 overflow-y-auto px-6 py-5 scrollbar-hide"><NewsList /></div>
    </div>
);

export default News;
