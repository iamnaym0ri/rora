import { Capacitor } from '@capacitor/core';
import axios from '../../axios.jsx';
import { nativeSessionBoundary } from '../../platform/sessionBoundary.js';
import { confirmRora } from '../../platform/confirmRora.js';
import { failureReportPayload } from './failureReport.js';

const flights = new Map(), reported = new Set();
nativeSessionBoundary.onReset(() => { flights.clear(); reported.clear(); });
export function reportCommentFailure(row, surface) {
  const generation = nativeSessionBoundary.capture();
  const key = `${generation}:${row?.id || row?.operationId}`;
  if (flights.has(key)) return flights.get(key);
  if (reported.has(key)) { confirmRora('Reported'); return Promise.resolve(); }
  const request = (async () => {
    const response = await axios.post('/rora/main/moderation/bug-report', failureReportPayload(row, {
      surface, platform: Capacitor.getPlatform(), appVersion: import.meta.env.VITE_APP_VERSION,
      buildId: import.meta.env.VITE_BUILD_SHA,
    }));
    if (![200, 201].includes(response.status) || !response.data?.reportId) throw new Error('Report not confirmed');
    if (nativeSessionBoundary.current(generation)) { reported.add(key); confirmRora('Reported'); }
  })().finally(() => flights.delete(key));
  flights.set(key, request); return request;
}
