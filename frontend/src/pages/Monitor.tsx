import React, { useEffect, useRef, useState } from 'react';
import {
  Box, Card, CardContent, Typography, Button, Grid, Chip,
  TextField, Divider, LinearProgress, Badge,
} from '@mui/material';
import PlayArrowIcon from '@mui/icons-material/PlayArrow';
import StopIcon from '@mui/icons-material/Stop';
import DeleteSweepIcon from '@mui/icons-material/DeleteSweep';
import toast from 'react-hot-toast';
import EventFeed from '../components/EventFeed';
import { startMonitor, stopMonitor, getMonitorEvents, analyzeEvents } from '../api/client';
import { useStore } from '../store/useStore';

export default function Monitor() {
  const { isMonitoring, setMonitoring, events, addEvents, clearEvents, setLastDetection, setAlertActive } = useStore();
  const [paths, setPaths] = useState('C:\\Users\\Vaishnavi\\OneDrive\\Desktop\\RANSOM\\data');
  const [loading, setLoading] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const pollEvents = async () => {
    try {
      const { data } = await getMonitorEvents(100);
      if (data.events?.length) addEvents(data.events);
    } catch {}
  };

  const analyzeCurrentEvents = async () => {
    if (!events.length) return;
    setAnalyzing(true);
    try {
      const { data } = await analyzeEvents(events.slice(0, 100));
      if (data.detection?.is_ransomware) {
        setLastDetection(data.detection);
        setAlertActive(true);
        toast.error(`🚨 RANSOMWARE DETECTED! Confidence: ${Math.round(data.detection.confidence * 100)}%`, { duration: 8000 });
      } else {
        toast.success(`Activity analyzed: ${data.detection?.label} (${Math.round((data.detection?.confidence || 0) * 100)}% confidence)`);
      }
    } catch {
      toast.error('Analysis failed. Ensure AI Engine is running.');
    } finally {
      setAnalyzing(false);
    }
  };

  const handleStart = async () => {
    setLoading(true);
    try {
      const watchPaths = paths.split(',').map((p) => p.trim()).filter(Boolean);
      await startMonitor(watchPaths);
      setMonitoring(true);
      toast.success('Monitoring started!');
      pollRef.current = setInterval(pollEvents, 2000);
    } catch {
      toast.error('Failed to start monitor. Is the AI Engine running?');
    } finally {
      setLoading(false);
    }
  };

  const handleStop = async () => {
    setLoading(true);
    try {
      await stopMonitor();
      setMonitoring(false);
      if (pollRef.current) clearInterval(pollRef.current);
      toast('Monitoring stopped', { icon: '⏹' });
    } catch {
      // Even if the call fails, update the UI state — the monitor is effectively stopped
      setMonitoring(false);
      if (pollRef.current) clearInterval(pollRef.current);
      toast('Monitoring stopped', { icon: '⏹' });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isMonitoring) {
      pollRef.current = setInterval(pollEvents, 2000);
    }
    return () => { if (pollRef.current) clearInterval(pollRef.current); };
  }, [isMonitoring]);

  // Event type counts
  const counts = events.reduce((acc: Record<string, number>, ev) => {
    acc[ev.type] = (acc[ev.type] || 0) + 1;
    return acc;
  }, {});

  return (
    <Box>
      <Typography variant="h5" fontWeight={700} gutterBottom>Live System Monitor</Typography>
      <Typography variant="body2" color="text.secondary" sx={{ mb: 3 }}>
        Real-time monitoring of files, processes, registry, and network activity
      </Typography>

      {isMonitoring && <LinearProgress color="success" sx={{ mb: 2, borderRadius: 1 }} />}

      <Grid container spacing={2.5}>
        {/* Controls */}
        <Grid item xs={12} md={4}>
          <Card>
            <CardContent>
              <Typography variant="h6" gutterBottom>Monitor Controls</Typography>
              <Divider sx={{ mb: 2, borderColor: '#334155' }} />

              <TextField
                fullWidth
                label="Watch Paths (comma separated)"
                value={paths}
                onChange={(e) => setPaths(e.target.value)}
                disabled={isMonitoring}
                size="small"
                sx={{ mb: 2 }}
                multiline
                rows={2}
              />

              <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
                <Button
                  variant="contained"
                  color="success"
                  startIcon={<PlayArrowIcon />}
                  onClick={handleStart}
                  disabled={isMonitoring || loading}
                  fullWidth
                  sx={{ mb: 1 }}
                >
                  Start Monitoring
                </Button>
                <Button
                  variant="contained"
                  color="error"
                  startIcon={<StopIcon />}
                  onClick={handleStop}
                  disabled={!isMonitoring || loading}
                  fullWidth
                  sx={{ mb: 1 }}
                >
                  Stop Monitoring
                </Button>
                <Button
                  variant="outlined"
                  color="warning"
                  onClick={analyzeCurrentEvents}
                  disabled={!events.length || analyzing}
                  fullWidth
                  sx={{ mb: 1 }}
                >
                  {analyzing ? 'Analyzing…' : `Analyze ${events.length} Events`}
                </Button>
                <Button
                  variant="text"
                  color="inherit"
                  startIcon={<DeleteSweepIcon />}
                  onClick={clearEvents}
                  fullWidth
                >
                  Clear Events
                </Button>
              </Box>
            </CardContent>
          </Card>

          {/* Event Stats */}
          <Card sx={{ mt: 2 }}>
            <CardContent>
              <Typography variant="h6" gutterBottom>Event Breakdown</Typography>
              <Divider sx={{ mb: 2, borderColor: '#334155' }} />
              {Object.entries(counts).length === 0 ? (
                <Typography variant="body2" color="text.secondary">No events yet.</Typography>
              ) : (
                Object.entries(counts).map(([type, count]) => (
                  <Box key={type} sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 1 }}>
                    <Typography variant="caption" color="text.secondary">{type}</Typography>
                    <Chip label={count} size="small" sx={{ fontSize: '0.7rem', height: 20 }} />
                  </Box>
                ))
              )}
            </CardContent>
          </Card>
        </Grid>

        {/* Event Feed */}
        <Grid item xs={12} md={8}>
          <Card>
            <CardContent sx={{ p: 0 }}>
              <Box sx={{ p: 2, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <Typography variant="h6">
                  Live Event Feed &nbsp;
                  <Badge badgeContent={events.length} color="primary" max={999}>
                    <span />
                  </Badge>
                </Typography>
                <Chip
                  label={isMonitoring ? 'LIVE' : 'STOPPED'}
                  color={isMonitoring ? 'success' : 'default'}
                  size="small"
                  className={isMonitoring ? 'pulse-green' : ''}
                />
              </Box>
              <Divider sx={{ borderColor: '#1e293b' }} />
              <EventFeed events={events} />
            </CardContent>
          </Card>
        </Grid>
      </Grid>
    </Box>
  );
}
