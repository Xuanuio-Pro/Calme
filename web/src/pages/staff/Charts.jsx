import React, { useState } from 'react';
import { hiddenText, metric, moods, percent, show } from '../../utils/dashboard';
import { formatDate } from '../../utils/format';

const colors = ['#14796e', '#4578be', '#9672b3', '#cb7826', '#bd4962'];
const levels = Object.keys(moods).reverse();
const axis = [0, 25, 50, 75, 100];

function interactive(label, setTip) {
    return {
        tabIndex: 0,
        role: 'img',
        'aria-label': label,
        onFocus: () => setTip(label),
        onBlur: () => setTip(''),
        onMouseEnter: () => setTip(label),
        onMouseLeave: () => setTip(''),
        onClick: () => setTip(label),
    };
}

export function Series({ title, rows, level, line = false }) {
    const [tip, setTip] = useState('');
    const unit = level ? '%' : '';
    const legend = level ? 'Tỷ lệ ' + moods[level].toLowerCase() + ' (%)' : 'Điểm trung bình (0–100)';
    const points = rows.map((row, i) => {
        const value = metric(row, level);
        const label = line ? formatDate(row.date) : row.label;
        const display = row.hidden ? hiddenText : show(value, unit);
        return { label, display, value, description: label + ' · ' + display, i };
    });
    const width = Math.max(320, points.length * (line ? 10 : 100) + 44);
    const step = (width - 44) / Math.max(1, points.length);
    const x = (i) => 36 + step * (i + 0.5);
    const y = (v) => 164 - v * 1.5;
    return (
        <section className="panel">
            <h2>{title}</h2>
            <p>{legend}</p>
            {!rows.length ? (
                <p>Chưa có dữ liệu</p>
            ) : (
                <>
                    <div className="overflow-x-auto plot">
                        <svg
                            width="100%"
                            viewBox={'0 0 ' + width + ' 200'}
                            style={{ minWidth: width, maxHeight: 280 }}
                            aria-label={title}
                            role="group"
                        >
                            {axis.map((v) => (
                                <g key={v}>
                                    <text x="28" y={y(v) + 4} textAnchor="end">
                                        {v}
                                    </text>
                                    <path d={'M34 ' + y(v) + ' H' + width} stroke="#dce3ee" />
                                </g>
                            ))}
                            {points.map(({ i, label, description, value }) => {
                                const prev = points[i - 1]?.value;
                                return (
                                    <g key={i} {...interactive(description, setTip)}>
                                        <title>{description}</title>
                                        <rect x={x(i) - step / 2} y="0" width={step} height="194" fill="transparent" />
                                        {value == null ? (
                                            <text x={x(i)} y="95" textAnchor="middle">
                                                —
                                            </text>
                                        ) : line ? (
                                            <>
                                                {prev != null && (
                                                    <line
                                                        x1={x(i - 1)}
                                                        y1={y(prev)}
                                                        x2={x(i)}
                                                        y2={y(value)}
                                                        stroke="#5160b2"
                                                        strokeWidth="2"
                                                    />
                                                )}
                                                <circle cx={x(i)} cy={y(value)} r="4" fill="#5160b2" />
                                            </>
                                        ) : (
                                            <>
                                                <rect
                                                    x={x(i) - 20}
                                                    y={y(value)}
                                                    width="40"
                                                    height={value * 1.5}
                                                    rx="4"
                                                    fill="#247e75"
                                                />
                                                <text x={x(i)} y={y(value) - 4} textAnchor="middle">
                                                    {value}
                                                    {unit}
                                                </text>
                                            </>
                                        )}
                                        {(!line || i % Math.ceil(55 / step) === 0) && (
                                            <text x={x(i)} y="185" textAnchor="middle">
                                                {line
                                                    ? label.slice(0, 5)
                                                    : label.length > 12
                                                      ? label.slice(0, 11) + '…'
                                                      : label}
                                            </text>
                                        )}
                                    </g>
                                );
                            })}
                        </svg>
                    </div>
                    <p className="tip" role="status">
                        {tip || 'Chạm hoặc nhấn Tab để xem chi tiết'}
                    </p>
                    {points.length > 0 && points.every((p) => p.value == null) && !rows.some((r) => r.hidden) && (
                        <p>Chưa có dữ liệu</p>
                    )}
                    {rows.some((r) => r.hidden) && <p>{hiddenText}</p>}
                    <details className="series-data">
                        <summary>Chi tiết số liệu</summary>
                        <table>
                            <thead>
                                <tr>
                                    <th>{line ? 'Ngày' : 'Nhóm'}</th>
                                    <th>{legend}</th>
                                    <th>Lượt ghi nhận</th>
                                </tr>
                            </thead>
                            <tbody>
                                {points.map(({ i, label, display }) => (
                                    <tr key={i}>
                                        <td>{label}</td>
                                        <td>{display}</td>
                                        <td>{rows[i].hidden ? '—' : show(rows[i].entries)}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </details>
                </>
            )}
        </section>
    );
}

export function Distribution({ overview, level }) {
    const [tip, setTip] = useState('');
    const mood = overview.hidden ? null : overview.mood;
    const total = mood?.entries;
    let offset = 0;
    const slices = levels.map((key, i) => {
        const count = mood?.counts?.[key];
        const size = count != null && total > 0 ? (count * 100) / total : 0;
        const label = moods[key] + ' · ' + show(count) + ' lượt · ' + show(percent(count, total), '%');
        const slice = { key, color: colors[i], size, offset, label };
        offset += size;
        return slice;
    });
    return (
        <section className="panel">
            <h2>Phân bố cảm xúc</h2>
            {!(total > 0) ? (
                <p>{overview.hidden ? hiddenText : 'Chưa có dữ liệu'}</p>
            ) : (
                <>
                    <div className="flex flex-wrap gap-3 items-center justify-around">
                        <svg
                            width="168"
                            height="168"
                            viewBox="0 0 120 120"
                            role="group"
                            aria-label="Tỷ lệ theo mức cảm xúc"
                        >
                            {slices.map(({ key, size, offset, color, label }, i) => {
                                const a = ((offset + size / 2) * Math.PI) / 50;
                                return (
                                    size > 0 && (
                                        <g key={key} {...interactive(label, setTip)}>
                                            <title>{label}</title>
                                            <circle
                                                cx="60"
                                                cy="60"
                                                r="46"
                                                pathLength="100"
                                                fill="none"
                                                stroke={color}
                                                strokeWidth="22"
                                                transform="rotate(-90 60 60)"
                                                strokeDasharray={size + ' ' + (100 - size)}
                                                strokeDashoffset={-offset}
                                                opacity={!level || key === level ? 1 : 0.35}
                                            />
                                            {size > 6 && (
                                                <text
                                                    x={60 + 46 * Math.sin(a)}
                                                    y={64 - 46 * Math.cos(a)}
                                                    fill="white"
                                                    textAnchor="middle"
                                                >
                                                    {i + 1}
                                                </text>
                                            )}
                                        </g>
                                    )
                                );
                            })}
                            <text x="60" y="64" textAnchor="middle">
                                {total} lượt
                            </text>
                        </svg>
                        <ol>
                            {slices.map(({ key, color, label }, i) => (
                                <li className="py-1 text-xs" key={key} {...interactive(label, setTip)}>
                                    <b
                                        className="inline-block text-center text-white w-5 rounded mr-1"
                                        style={{ backgroundColor: color }}
                                    >
                                        {i + 1}
                                    </b>
                                    {label}
                                </li>
                            ))}
                        </ol>
                    </div>
                    <p className="tip" role="status">
                        {tip || 'Tỷ lệ trên tổng số lượt ghi nhận'}
                    </p>
                </>
            )}
        </section>
    );
}
