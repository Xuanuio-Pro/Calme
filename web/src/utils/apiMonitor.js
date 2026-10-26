/**
 * API Performance Monitor - Đo thời gian mọi API call từ frontend.
 * 
 * Sử dụng:
 *   import { apiMonitor } from './utils/apiMonitor';
 * 
 *   // Bật/tắt monitor
 *   apiMonitor.enable();
 *   apiMonitor.disable();
 * 
 *   // Xem báo cáo hiện tại
 *   apiMonitor.report();
 * 
 *   // Reset dữ liệu
 *   apiMonitor.reset();
 * 
 *   // Export JSON để so sánh
 *   apiMonitor.export();
 * 
 *   // So sánh với snapshot trước
 *   apiMonitor.compare(previousSnapshot);
 * 
 * Monitor tự động gắn vào Axios interceptor khi enable().
 */

class APIPerformanceMonitor {
    constructor() {
        this.enabled = false;
        this.calls = [];
        this.interceptorIds = { request: null, response: null };
        this._startTimes = new Map();
    }

    /**
     * Bật monitor - gắn interceptor vào apiClient
     */
    enable() {
        if (this.enabled) return;
        this.enabled = true;

        // Dynamic import to avoid circular deps
        import('../api/client').then(({ apiClient }) => {
            // Request interceptor - ghi thời gian bắt đầu
            this.interceptorIds.request = apiClient.interceptors.request.use(
                (config) => {
                    const id = `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
                    config._perfId = id;
                    config._perfStart = performance.now();
                    this._startTimes.set(id, {
                        start: performance.now(),
                        method: config.method?.toUpperCase(),
                        url: config.url,
                    });
                    return config;
                }
            );

            // Response interceptor - tính thời gian
            this.interceptorIds.response = apiClient.interceptors.response.use(
                (response) => {
                    this._recordCall(response.config, response.status || 200, true, response);
                    return response;
                },
                (error) => {
                    const status = error.response?.status || 0;
                    this._recordCall(error.config, status, false);
                    return Promise.reject(error);
                }
            );

            console.log('📊 API Performance Monitor: ON');
            console.log('   Dùng apiMonitor.report() để xem báo cáo');
        });
    }

    /**
     * Tắt monitor - gỡ interceptor
     */
    disable() {
        if (!this.enabled) return;
        this.enabled = false;

        import('../api/client').then(({ apiClient }) => {
            if (this.interceptorIds.request !== null) {
                apiClient.interceptors.request.eject(this.interceptorIds.request);
            }
            if (this.interceptorIds.response !== null) {
                apiClient.interceptors.response.eject(this.interceptorIds.response);
            }
            this.interceptorIds = { request: null, response: null };
            console.log('📊 API Performance Monitor: OFF');
        });
    }

    /**
     * Ghi lại kết quả call
     */
    _recordCall(config, status, success, response) {
        if (!config?._perfId) return;

        const startData = this._startTimes.get(config._perfId);
        if (!startData) return;

        const duration = performance.now() - startData.start;
        const serverTime = response?.headers?.['x-process-time'] || null;

        const entry = {
            timestamp: new Date().toISOString(),
            method: startData.method,
            url: startData.url,
            path: startData.url?.replace(/^https?:\/\/[^/]+/, '') || startData.url,
            status,
            success,
            client_ms: Math.round(duration * 10) / 10,
            server_ms: serverTime ? parseFloat(serverTime) : null,
            network_ms: serverTime ? Math.round((duration - parseFloat(serverTime)) * 10) / 10 : null,
        };

        this.calls.push(entry);
        this._startTimes.delete(config._perfId);

        // Console output
        const icon = duration < 200 ? '🟢' : duration < 1000 ? '🟡' : '🔴';
        console.log(
            `${icon} ${entry.method} ${entry.path} | ${status} | ${entry.client_ms}ms` +
            (entry.server_ms ? ` (server: ${entry.server_ms}ms, network: ${entry.network_ms}ms)` : '')
        );
    }

    /**
     * In báo cáo hiệu năng
     */
    report() {
        if (this.calls.length === 0) {
            console.log('📊 Chưa có API call nào được ghi nhận.');
            return;
        }

        // Nhóm theo path
        const grouped = {};
        for (const call of this.calls) {
            const key = `${call.method} ${call.path}`;
            if (!grouped[key]) {
                grouped[key] = { calls: [], method: call.method, path: call.path };
            }
            grouped[key].calls.push(call);
        }

        console.log('\n' + '='.repeat(90));
        console.log('  📊 API PERFORMANCE REPORT');
        console.log('  📅', new Date().toLocaleString());
        console.log('  📞 Total calls:', this.calls.length);
        console.log('='.repeat(90));

        console.log(
            `${'Endpoint'.padEnd(45)} ${'Calls'.padStart(5)} ${'Avg(ms)'.padStart(10)} ${'Min'.padStart(8)} ${'Max'.padStart(8)} ${'Server'.padStart(10)}`
        );
        console.log('─'.repeat(90));

        const rows = Object.values(grouped).map(g => {
            const durations = g.calls.map(c => c.client_ms);
            const serverTimes = g.calls.filter(c => c.server_ms).map(c => c.server_ms);
            const avg = durations.reduce((a, b) => a + b, 0) / durations.length;
            const min = Math.min(...durations);
            const max = Math.max(...durations);
            const serverAvg = serverTimes.length > 0
                ? serverTimes.reduce((a, b) => a + b, 0) / serverTimes.length
                : null;

            return { name: `${g.method} ${g.path}`, count: g.calls.length, avg, min, max, serverAvg };
        });

        // Sort by avg time descending (slowest first)
        rows.sort((a, b) => b.avg - a.avg);

        for (const r of rows) {
            const icon = r.avg < 200 ? '🟢' : r.avg < 1000 ? '🟡' : '🔴';
            const server = r.serverAvg ? `${r.serverAvg.toFixed(1)}ms` : 'N/A';
            console.log(
                `${icon} ${r.name.padEnd(43)} ${String(r.count).padStart(5)} ${(r.avg.toFixed(1) + 'ms').padStart(10)} ${(r.min.toFixed(1) + 'ms').padStart(8)} ${(r.max.toFixed(1) + 'ms').padStart(8)} ${server.padStart(10)}`
            );
        }

        // Tổng kết
        const allDurations = this.calls.map(c => c.client_ms);
        const overallAvg = allDurations.reduce((a, b) => a + b, 0) / allDurations.length;
        const successRate = this.calls.filter(c => c.success).length / this.calls.length * 100;

        console.log('─'.repeat(90));
        console.log(`  ⏱️  Overall avg: ${overallAvg.toFixed(1)}ms | ✅ Success rate: ${successRate.toFixed(0)}%`);
        console.log('='.repeat(90) + '\n');
    }

    /**
     * Export dữ liệu dưới dạng JSON (để so sánh sau)
     */
    export() {
        const grouped = {};
        for (const call of this.calls) {
            const key = `${call.method} ${call.path}`;
            if (!grouped[key]) grouped[key] = [];
            grouped[key].push(call.client_ms);
        }

        const snapshot = {
            timestamp: new Date().toISOString(),
            total_calls: this.calls.length,
            endpoints: {},
        };

        for (const [key, durations] of Object.entries(grouped)) {
            snapshot.endpoints[key] = {
                count: durations.length,
                avg_ms: Math.round(durations.reduce((a, b) => a + b, 0) / durations.length * 10) / 10,
                min_ms: Math.round(Math.min(...durations) * 10) / 10,
                max_ms: Math.round(Math.max(...durations) * 10) / 10,
            };
        }

        const json = JSON.stringify(snapshot, null, 2);
        console.log('📋 Snapshot (copy this for comparison):\n');
        console.log(json);

        // Also copy to clipboard if available
        if (navigator.clipboard) {
            navigator.clipboard.writeText(json).then(() => {
                console.log('\n✅ Copied to clipboard!');
            }).catch(() => { });
        }

        return snapshot;
    }

    /**
     * So sánh với snapshot trước
     */
    compare(previousSnapshot) {
        const current = this.export();

        console.log('\n📊 COMPARISON:');
        console.log(`   Before: ${previousSnapshot.timestamp}`);
        console.log(`   After:  ${current.timestamp}\n`);
        console.log(
            `${'Endpoint'.padEnd(45)} ${'Before'.padStart(10)} ${'After'.padStart(10)} ${'Δ(ms)'.padStart(8)} ${'Δ(%)'.padStart(8)}`
        );
        console.log('─'.repeat(85));

        for (const [key, curr] of Object.entries(current.endpoints)) {
            const prev = previousSnapshot.endpoints[key];
            if (!prev) {
                console.log(`🆕 ${key.padEnd(43)} ${'N/A'.padStart(10)} ${(curr.avg_ms + 'ms').padStart(10)}`);
                continue;
            }

            const delta = curr.avg_ms - prev.avg_ms;
            const pct = prev.avg_ms > 0 ? (delta / prev.avg_ms * 100) : 0;
            const icon = delta < -10 ? '✅' : delta > 10 ? '❌' : '➖';

            console.log(
                `${icon} ${key.padEnd(43)} ${(prev.avg_ms + 'ms').padStart(10)} ${(curr.avg_ms + 'ms').padStart(10)} ${(delta > 0 ? '+' : '') + delta.toFixed(1).padStart(6)} ${(pct > 0 ? '+' : '') + pct.toFixed(1).padStart(6)}%`
            );
        }
    }

    /**
     * Reset dữ liệu
     */
    reset() {
        this.calls = [];
        this._startTimes.clear();
        console.log('📊 Monitor data reset.');
    }
}

// Singleton instance
export const apiMonitor = new APIPerformanceMonitor();

// Expose to window for console access
if (typeof window !== 'undefined') {
    window.apiMonitor = apiMonitor;
}

export default apiMonitor;
