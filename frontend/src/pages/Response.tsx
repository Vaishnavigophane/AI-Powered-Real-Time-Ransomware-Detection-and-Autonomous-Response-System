import React, { useEffect, useState } from 'react';
import {
  Box, Card, CardContent, Typography, Button, Grid, Chip,
  TextField, Divider, List, ListItem, ListItemText, ListItemIcon,
  Alert, LinearProgress,
} from '@mui/material';
import BlockIcon from '@mui/icons-material/Block';
import FolderOffIcon from '@mui/icons-material/FolderOff';
import PowerOffIcon from '@mui/icons-material/PowerOff';
import WifiOffIcon from '@mui/icons-material/WifiOff';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import ErrorIcon from '@mui/icons-material/Error';
import RefreshIcon from '@mui/icons-material/Refresh';
import toast from 'react-hot-toast';
import { killProcess, quarantineFile, blockIp, isolateNetwork, getActions } from '../api/client';

export default function Response() {
  const [actions, setActions] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [pid, setPid] = useState('');
  const [filePath, setFilePath] = useState('');
  const [ip, setIp] = useState('');

  const fetchActions = async () => {
    setLoading(true);
    try {
      const { data } = await getActions(50);
      setActions(Array.isArray(data) ? data : data.actions || []);
    } catch { /* backend may not be connected */ }
    finally { setLoading(false); }
  };

  useEffect(() => { fetchActions(); }, []);

  const run = async (fn: () => Promise<any>, label: string) => {
    setLoading(true);
    try {
      const { data } = await fn();
      toast.success(`${label}: ${data.status}`);
      fetchActions();
    } catch {
      toast.error(`${label} failed — is AI Engine running?`);
    } finally {
      setLoading(false);
    }
  };

  const actionIcon = (a: any) =>
    a.status === 'success' ? <CheckCircleIcon color="success" /> : <ErrorIcon color="error" />;

  return (
    <Box>
      <Typography variant="h5" fontWeight={700} gutterBottom>Autonomous Response</Typography>
      <Typography variant="body2" color="text.secondary" sx={{ mb: 3 }}>
        Manual controls for containment actions. These are also executed automatically on detection.
      </Typography>

      {loading && <LinearProgress sx={{ mb: 2, borderRadius: 1 }} />}

      <Alert severity="warning" sx={{ mb: 3, bgcolor: 'rgba(245,158,11,0.1)', color: '#fcd34d', border: '1px solid #92400e' }}>
        ⚠️ Response actions modify your system. Firewall rules require Administrator privileges.
      </Alert>

      <Grid container spacing={2.5}>
        {/* Kill Process */}
        <Grid item xs={12} md={6}>
          <Card>
            <CardContent>
              <Box sx={{ display: 'flex', gap: 1, alignItems: 'center', mb: 1.5 }}>
                <PowerOffIcon sx={{ color: '#ef4444' }} />
                <Typography variant="h6">Kill Process</Typography>
              </Box>
              <Divider sx={{ mb: 2, borderColor: '#334155' }} />
              <TextField
                fullWidth size="small" label="Process ID (PID)"
                value={pid} onChange={(e) => setPid(e.target.value)}
                type="number" sx={{ mb: 2 }}
              />
              <Button
                fullWidth variant="contained" color="error"
                disabled={!pid || loading}
                onClick={() => run(() => killProcess(parseInt(pid)), 'Kill Process')}
              >
                Terminate Process
              </Button>
            </CardContent>
          </Card>
        </Grid>

        {/* Quarantine File */}
        <Grid item xs={12} md={6}>
          <Card>
            <CardContent>
              <Box sx={{ display: 'flex', gap: 1, alignItems: 'center', mb: 1.5 }}>
                <FolderOffIcon sx={{ color: '#f59e0b' }} />
                <Typography variant="h6">Quarantine File</Typography>
              </Box>
              <Divider sx={{ mb: 2, borderColor: '#334155' }} />
              <TextField
                fullWidth size="small" label="File Path"
                value={filePath} onChange={(e) => setFilePath(e.target.value)}
                placeholder="C:\Users\...\suspicious.exe"
                sx={{ mb: 2 }}
              />
              <Button
                fullWidth variant="contained" color="warning"
                disabled={!filePath || loading}
                onClick={() => run(() => quarantineFile(filePath), 'Quarantine File')}
              >
                Move to Quarantine
              </Button>
            </CardContent>
          </Card>
        </Grid>

        {/* Block IP */}
        <Grid item xs={12} md={6}>
          <Card>
            <CardContent>
              <Box sx={{ display: 'flex', gap: 1, alignItems: 'center', mb: 1.5 }}>
                <BlockIcon sx={{ color: '#8b5cf6' }} />
                <Typography variant="h6">Block IP Address</Typography>
              </Box>
              <Divider sx={{ mb: 2, borderColor: '#334155' }} />
              <TextField
                fullWidth size="small" label="IP Address"
                value={ip} onChange={(e) => setIp(e.target.value)}
                placeholder="192.168.x.x or 10.0.x.x"
                sx={{ mb: 2 }}
              />
              <Button
                fullWidth variant="contained" color="secondary"
                disabled={!ip || loading}
                onClick={() => run(() => blockIp(ip), 'Block IP')}
              >
                Add Firewall Block Rule
              </Button>
            </CardContent>
          </Card>
        </Grid>

        {/* Network Isolation */}
        <Grid item xs={12} md={6}>
          <Card sx={{ border: '1px solid #7f1d1d' }}>
            <CardContent>
              <Box sx={{ display: 'flex', gap: 1, alignItems: 'center', mb: 1.5 }}>
                <WifiOffIcon sx={{ color: '#ef4444' }} />
                <Typography variant="h6" color="error">Network Isolation</Typography>
              </Box>
              <Divider sx={{ mb: 2, borderColor: '#334155' }} />
              <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
                Blocks ALL outbound network connections. Use in emergency situations. Requires admin privileges.
              </Typography>
              <Button
                fullWidth variant="contained" color="error"
                disabled={loading}
                onClick={() => run(() => isolateNetwork(), 'Network Isolation')}
              >
                ⚠️ ISOLATE SYSTEM NOW
              </Button>
            </CardContent>
          </Card>
        </Grid>

        {/* Action Log */}
        <Grid item xs={12}>
          <Card>
            <CardContent sx={{ p: 0 }}>
              <Box sx={{ p: 2, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <Typography variant="h6">Action History</Typography>
                <Button startIcon={<RefreshIcon />} size="small" onClick={fetchActions}>Refresh</Button>
              </Box>
              <Divider sx={{ borderColor: '#1e293b' }} />
              {actions.length === 0 ? (
                <Box sx={{ py: 4, textAlign: 'center' }}>
                  <Typography color="text.secondary">No actions recorded yet.</Typography>
                </Box>
              ) : (
                <List disablePadding>
                  {actions.map((a: any, i) => (
                    <ListItem key={i} divider sx={{ py: 1 }}>
                      <ListItemIcon sx={{ minWidth: 36 }}>{actionIcon(a)}</ListItemIcon>
                      <ListItemText
                        primary={
                          <Box sx={{ display: 'flex', gap: 1, alignItems: 'center' }}>
                            <Chip label={a.action || a.type || '—'} size="small" sx={{ fontSize: '0.7rem' }} />
                            <Chip
                              label={a.status}
                              size="small"
                              color={a.status === 'success' ? 'success' : 'error'}
                              sx={{ fontSize: '0.7rem' }}
                            />
                          </Box>
                        }
                        secondary={a.detail || a.ip || a.pid || a.original || ''}
                      />
                      <Typography variant="caption" color="text.secondary">
                        {a.createdAt ? new Date(a.createdAt).toLocaleTimeString() : ''}
                      </Typography>
                    </ListItem>
                  ))}
                </List>
              )}
            </CardContent>
          </Card>
        </Grid>
      </Grid>
    </Box>
  );
}
