import { create } from 'zustand';

interface MonitoringState {
  isMonitoring: boolean;
  events: any[];
  lastDetection: any | null;
  alertActive: boolean;
  stats: {
    total: number;
    ransomware: number;
    benign: number;
    actionsCount: number;
    detectionRate: number;
  };
  chartData: any[];
  setMonitoring: (v: boolean) => void;
  addEvents: (evs: any[]) => void;
  setLastDetection: (d: any) => void;
  setAlertActive: (v: boolean) => void;
  setStats: (s: any) => void;
  setChartData: (d: any[]) => void;
  clearEvents: () => void;
}

export const useStore = create<MonitoringState>((set) => ({
  isMonitoring: false,
  events: [],
  lastDetection: null,
  alertActive: false,
  stats: { total: 0, ransomware: 0, benign: 0, actionsCount: 0, detectionRate: 0 },
  chartData: [],
  setMonitoring: (v) => set({ isMonitoring: v }),
  addEvents: (evs) => set((s) => ({ events: [...evs, ...s.events].slice(0, 500) })),
  setLastDetection: (d) => set({ lastDetection: d }),
  setAlertActive: (v) => set({ alertActive: v }),
  setStats: (stats) => set({ stats }),
  setChartData: (chartData) => set({ chartData }),
  clearEvents: () => set({ events: [] }),
}));
