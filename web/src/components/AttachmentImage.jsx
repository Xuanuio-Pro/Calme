import React, { useEffect, useState } from 'react';
import { authenticatedFetch } from '../api/client';

/** An image that only the report's participants may load, so it needs the session token. */
const AttachmentImage = ({ fileId, index = 0 }) => {
    const [state, setState] = useState({ url: '', failed: false });
    const [zoom, setZoom] = useState(false);

    useEffect(() => {
        let active = true;
        let url = '';
        authenticatedFetch(`/api/v1/files/${fileId}`)
            .then(response => (response.ok ? response.blob() : Promise.reject(new Error(response.status))))
            .then(blob => {
                if (!active) return;
                url = URL.createObjectURL(blob);
                setState({ url, failed: false });
            })
            .catch(() => active && setState({ url: '', failed: true }));
        return () => { active = false; if (url) URL.revokeObjectURL(url); };
    }, [fileId]);

    if (state.failed) return <div className="h-28 rounded-xl bg-gray-100 text-xs text-gray-500 flex items-center justify-center text-center p-2">Không mở được ảnh</div>;
    if (!state.url) return <div className="h-28 rounded-xl bg-gray-100 animate-pulse" />;
    return (
        <button onClick={() => setZoom(!zoom)} aria-label={zoom ? 'Thu nhỏ ảnh' : 'Phóng to ảnh'} className={zoom ? 'col-span-full' : ''}>
            <img src={state.url} alt={`Ảnh đính kèm ${index + 1}`} className={`w-full rounded-xl ${zoom ? 'object-contain' : 'h-28 object-cover'}`} />
        </button>
    );
};

export default AttachmentImage;
