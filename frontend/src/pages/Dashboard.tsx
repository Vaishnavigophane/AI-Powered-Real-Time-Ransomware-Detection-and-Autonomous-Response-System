import React, { useEffect, useState, useCallback } from 'react';
import { Box, Grid, Card, CardContent, Typography, Button, Divider } from '@mui/material';
import {
  AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, PieChart, Pie, Cell, Legend,
} from 'recharts';
import ShieldIcon from '@mui/icons-material/Shield';
import BugReportIcon from '@mui/icons-material/BugReport';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import SpeedIcon from '@mui/icons-material/Speed';
import PlayArrowIcon from '@mui/icons-material/PlayArrow';
import StopIcon from '@mui/icons-material/Stop';
import toast from 'react-hot-toast';
import StatCard from '../components/StatCard';
import AlertBanner from '../components/AlertBanner';
import { getDashboardSummary, startMonitor, stopMonitor } from '../api/client';
import { useStore } from '../store/useStore';

const PIE_COLORS = ['#22c55e', '#ef4444'];

export default function Dashboard() {
  const { isMonitoring, setMonitoring, stats, setStats, chartData, setChartData, lastDetection, alertActive, setAlertActive } = useStore();
  const [loading, setLoading] = useState(false);

  const fetchSummary = useCallback(async () => {
    try {
      const { data } = await getDashboardSummary();
      setStats(data.stats);
      setChartData(data.chart_data || []);
    } catch {
      // AI engine may not be running yet
    }
  }, [setStats, setChartData]);

  useEffect(() => {
    fetchSummary();
    const interval = setInterval(fetchSummary, 10000);
    return () => clearInterval(interval);
  }, [fetchSummary]);

  const handleToggleMonitor = async () => {
    setLoading(true);
    try {
      if (isMonitoring) {
        try {
          await stopMonitor();
        } catch {
          // ignore stop errors — still update UI
        }
        setMonitoring(false);
        toast('Monitoring stopped', { icon: '⏹' });
      } else {
        await startMonitor(['C:\\Users', 'C:\\Windows\\Temp']);
        setMonitoring(true);
        toast.success('Monitoring started — watching files, processes, network & registry');
      }
    } catch {
      toast.error('Could not connect to AI Engine. Make sure it is running.');
    } finally {
      setLoading(false);
    }
  };

  const pieData = [
    { name: 'Benign', value: stats.benign || 0 },
    { name: 'Ransomware', value: stats.ransomware || 0 },
  ];

  return (
    <Box>
      {/* Header */}
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 3, flexWrap: 'wrap', gap: 2 }}>
        <Box>
          <Typography variant="h5" fontWeight={700}>Security Dashboard</Typography>
          <Typography variant="body2" color="text.secondary">Real-time ransomware detection overview</Typography>
        </Box>
        <Button
          variant="contained"
          color={isMonitoring ? 'error' : 'success'}
          startIcon={isMonitoring ? <StopIcon /> : <PlayArrowIcon />}
          onClick={handleToggleMonitor}
          disabled={loading}
          className={isMonitoring ? 'pulse-green' : ''}
          sx={{ fontWeight: 700 }}
        >
          {isMonitoring ? 'Stop Monitoring' : 'Start Monitoring'}
        </Button>
      </Box>

      {/* Alert Banner */}
      {alertActive && lastDetection && (
        <AlertBanner detection={lastDetection} onDismiss={() => setAlertActive(false)} />
      )}

      {/* Stat Cards */}
      <Grid container spacing={2.5} sx={{ mb: 3 }}>
        <Grid item xs={12} sm={6} md={3}>
          <StatCard
            title="Total Detections"
            value={stats.total}
            icon={<ShieldIcon />}
            color="#3b82f6"
            subtitle="All time"
          />
        </Grid>
        <Grid item xs={12} sm={6} md={3}>
          <StatCard
            title="Ransomware Detected"
            value={stats.ransomware}
            icon={<BugReportIcon />}
            color="#ef4444"
            subtitle="Threats blocked"
            badge={stats.ransomware > 0 ? 'ALERT' : undefined}
            badgeColor="error"
          />
        </Grid>
        <Grid item xs={12} sm={6} md={3}>
          <StatCard
            title="Benign Activity"
            value={stats.benign}
            icon={<CheckCircleIcon />}
            color="#22c55e"
            subtitle="Safe events"
          />
        </Grid>
        <Grid item xs={12} sm={6} md={3}>
          <StatCard
            title="Detection Rate"
            value={`${stats.detectionRate}%`}
            icon={<SpeedIcon />}
            color="#f59e0b"
            subtitle="Ransomware ratio"
          />
        </Grid>
      </Grid>

      {/* Charts */}
      <Grid container spacing={2.5}>
        <Grid item xs={12} md={8}>
          <Card>
            <CardContent>
              <Typography variant="h6" gutterBottom>Ransomware Detections — Last 7 Days</Typography>
              <Divider sx={{ mb: 2, borderColor: '#334155' }} />
              <ResponsiveContainer width="100%" height={220}>
                <AreaChart data={chartData.length ? chartData : generateDemoChart()}>
                  <defs>
                    <linearGradient id="redGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#ef4444" stopOpacity={0.3} />
                      <stop offset="95%" stopColor="#ef4444" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                  <XAxis dataKey="date" tick={{ fill: '#64748b', fontSize: 12 }} />
                  <YAxis tick={{ fill: '#64748b', fontSize: 12 }} allowDecimals={false} />
                  <Tooltip contentStyle={{ background: '#1e293b', border: '1px solid #334155', borderRadius: 8 }} />
                  <Area type="monotone" dataKey="ransomware" stroke="#ef4444" fill="url(#redGrad)" strokeWidth={2} />
                </AreaChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>
        </Grid>

        <Grid item xs={12} md={4}>
          <Card sx={{ height: '100%' }}>
            <CardContent>
              <Typography variant="h6" gutterBottom>Detection Distribution</Typography>
              <Divider sx={{ mb: 2, borderColor: '#334155' }} />
              <ResponsiveContainer width="100%" height={220}>
                <PieChart>
                  <Pie data={pieData.every(d => d.value === 0) ? [{ name: 'No data', value: 1 }] : pieData}
                    cx="50%" cy="50%" innerRadius={55} outerRadius={80}
                    dataKey="value" paddingAngle={3}
                  >
                    {(pieData.every(d => d.value === 0)
                      ? [{ name: 'No data', value: 1 }]
                      : pieData
                    ).map((_, i) => (
                      <Cell key={i} fill={pieData.every(d => d.value === 0) ? '#334155' : PIE_COLORS[i % PIE_COLORS.length]} />
                    ))}
                  </Pie>
                  <Legend iconType="circle" wrapperStyle={{ fontSize: 13 }} />
                  <Tooltip contentStyle={{ background: '#1e293b', border: '1px solid #334155', borderRadius: 8 }} />
                </PieChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>
        </Grid>

        {/* System Info */}
        <Grid item xs={12}>
          <Card>
            <CardContent>
              <Typography variant="h6" gutterBottom>System Pipeline Status</Typography>
              <Divider sx={{ mb: 2, borderColor: '#334155' }} />
              <Grid container spacing={2}>
                {[
                  { label: 'Continuous Monitoring', desc: 'File, Process, Registry, Network', ok: isMonitoring },
                  { label: 'Behavioral ML Detection', desc: 'PyTorch + Scikit-learn Ensemble', ok: true },
                  { label: 'Intelligent Firewall', desc: 'Windows Defender Firewall API', ok: true },
                  { label: 'Autonomous Response', desc: 'Kill, Quarantine, Isolate', ok: true },
                  { label: 'SHAP Explainability', desc: 'Feature impact analysis', ok: true },
                  { label: 'LLM + RAG Assistant', desc: 'Llama 3.1 + LangChain + FAISS', ok: false },
                ].map((item) => (
                  <Grid item xs={12} sm={6} md={4} key={item.label}>
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, p: 1.5, border: '1px solid #1e293b', borderRadius: 2 }}>
                      <Box sx={{ width: 10, height: 10, borderRadius: '50%', bgcolor: item.ok ? '#22c55e' : '#64748b', flexShrink: 0 }} />
                      <Box>
                        <Typography variant="body2" fontWeight={600}>{item.label}</Typography>
                        <Typography variant="caption" color="text.secondary">{item.desc}</Typography>
                      </Box>
                    </Box>
                  </Grid>
                ))}
              </Grid>
            </CardContent>
          </Card>
        </Grid>
      </Grid>
    </Box>
  );
}

function generateDemoChart() {
  const days = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    days.push({ date: d.toISOString().split('T')[0], ransomware: 0 });
  }
  return days;
}
