import axios from 'axios';

const BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:3001/api';

export const api = axios.create({
  baseURL: BASE_URL,
  // Local Llama inference can take longer than a typical HTTP API response.
  timeout: 120000,
  headers: { 'Content-Type': 'application/json' },
});

api.interceptors.response.use(
  (res) => res,
  (err) => {
    console.error('API Error:', err.response?.data || err.message);
    return Promise.reject(err);
  }
);

// Dashboard
export const getDashboardSummary = () => api.get('/dashboard/summary');

// Detection
export const analyzeEvents = (events: any[]) => api.post('/detection/analyze', { events });
export const getDetectionStatus = () => api.get('/detection/status');
export const getDetectionStats = () => api.get('/detection/stats');

// Incidents
export const getIncidents = (limit = 50, skip = 0) =>
  api.get(`/incidents?limit=${limit}&skip=${skip}`);
export const getIncidentStats = () => api.get('/incidents/stats');
export const deleteIncident = (id: string) => api.delete(`/incidents/${id}`);

// Monitor
export const startMonitor = (paths: string[]) => api.post('/monitor/start', { watch_paths: paths });
export const stopMonitor = () => api.post('/monitor/stop');
export const getMonitorStatus = () => api.get('/monitor/status');
export const getMonitorEvents = (limit = 100) => api.get(`/monitor/events?limit=${limit}`);

// Response
export const executeResponse = (detectionResult: any, events: any[]) =>
  api.post('/response/execute', { detection_result: detectionResult, events });
export const killProcess = (pid: number) => api.post('/response/kill', { pid });
export const quarantineFile = (filePath: string) =>
  api.post('/response/quarantine', { file_path: filePath });
export const blockIp = (ip: string) => api.post('/response/block-ip', { ip });
export const isolateNetwork = () => api.post('/response/isolate');
export const getActions = (limit = 50) => api.get(`/response/actions?limit=${limit}`);

// Assistant
export const queryAssistant = (question: string, context?: string) =>
  api.post('/assistant/query', { question, context });
export const initAssistant = () => api.post('/assistant/init');
export const getAssistantStatus = () => api.get('/assistant/status');
