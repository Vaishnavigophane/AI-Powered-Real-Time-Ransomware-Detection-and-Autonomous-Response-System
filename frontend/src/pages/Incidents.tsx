import React, { useEffect, useState } from 'react';
import {
  Box, Card, CardContent, Typography, Chip, Table, TableBody, TableCell,
  TableContainer, TableHead, TableRow, IconButton, Tooltip, Button,
  Dialog, DialogTitle, DialogContent, Divider, Grid, LinearProgress,
} from '@mui/material';
import DeleteIcon from '@mui/icons-material/Delete';
import VisibilityIcon from '@mui/icons-material/Visibility';
import RefreshIcon from '@mui/icons-material/Refresh';
import toast from 'react-hot-toast';
import { getIncidents, deleteIncident, getIncidentStats } from '../api/client';

export default function Incidents() {
  const [incidents, setIncidents] = useState<any[]>([]);
  const [stats, setStats] = useState<any>({});
  const [loading, setLoading] = useState(false);
  const [selected, setSelected] = useState<any>(null);

  const fetchData = async () => {
    setLoading(true);
    try {
      const [incRes, statRes] = await Promise.all([getIncidents(50), getIncidentStats()]);
      setIncidents(incRes.data.incidents || []);
      setStats(statRes.data || {});
    } catch {
      toast.error('Could not load incidents. Check backend connection.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchData(); }, []);

  const handleDelete = async (id: string) => {
    try {
      await deleteIncident(id);
      setIncidents((prev) => prev.filter((i: any) => i._id !== id));
      toast.success('Incident deleted');
    } catch {
      toast.error('Delete failed');
    }
  };

  return (
    <Box>
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 3, flexWrap: 'wrap', gap: 2 }}>
        <Box>
          <Typography variant="h5" fontWeight={700}>Incident Log</Typography>
          <Typography variant="body2" color="text.secondary">All detected threats and behavioral analysis results</Typography>
        </Box>
        <Button startIcon={<RefreshIcon />} variant="outlined" onClick={fetchData} disabled={loading}>
          Refresh
        </Button>
      </Box>

      {loading && <LinearProgress sx={{ mb: 2, borderRadius: 1 }} />}

      {/* Stats row */}
      <Grid container spacing={2} sx={{ mb: 3 }}>
        {[
          { label: 'Total', value: stats.total ?? '—', color: '#3b82f6' },
          { label: 'Ransomware', value: stats.ransomware ?? '—', color: '#ef4444' },
          { label: 'Benign', value: stats.benign ?? '—', color: '#22c55e' },
          { label: 'Actions Taken', value: stats.actionsCount ?? '—', color: '#f59e0b' },
        ].map((s) => (
          <Grid item xs={6} sm={3} key={s.label}>
            <Card>
              <CardContent sx={{ p: 2, '&:last-child': { pb: 2 } }}>
                <Typography variant="caption" color="text.secondary">{s.label}</Typography>
                <Typography variant="h5" fontWeight={700} sx={{ color: s.color }}>{s.value}</Typography>
              </CardContent>
            </Card>
          </Grid>
        ))}
      </Grid>

      <Card>
        <TableContainer>
          <Table size="small">
            <TableHead>
              <TableRow sx={{ '& th': { bgcolor: '#1e293b', fontWeight: 700, color: '#94a3b8', fontSize: '0.75rem' } }}>
                <TableCell>TIMESTAMP</TableCell>
                <TableCell>LABEL</TableCell>
                <TableCell>CONFIDENCE</TableCell>
                <TableCell>EVENTS</TableCell>
                <TableCell>EXPLANATION</TableCell>
                <TableCell align="right">ACTIONS</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {incidents.length === 0 && (
                <TableRow>
                  <TableCell colSpan={6} align="center" sx={{ py: 6, color: 'text.secondary' }}>
                    No incidents recorded yet. Start monitoring and analyze events.
                  </TableCell>
                </TableRow>
              )}
              {incidents.map((inc: any) => (
                <TableRow
                  key={inc._id}
                  sx={{
                    bgcolor: inc.is_ransomware ? 'rgba(239,68,68,0.04)' : 'transparent',
                    '&:hover': { bgcolor: 'rgba(255,255,255,0.02)' },
                  }}
                >
                  <TableCell sx={{ fontSize: '0.78rem', color: 'text.secondary' }}>
                    {inc.createdAt ? new Date(inc.createdAt).toLocaleString() : '—'}
                  </TableCell>
                  <TableCell>
                    <Chip
                      label={inc.label?.toUpperCase() || '—'}
                      color={inc.is_ransomware ? 'error' : 'success'}
                      size="small"
                      sx={{ fontWeight: 700, fontSize: '0.7rem' }}
                    />
                  </TableCell>
                  <TableCell>
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                      <LinearProgress
                        variant="determinate"
                        value={(inc.confidence || 0) * 100}
                        color={inc.is_ransomware ? 'error' : 'success'}
                        sx={{ width: 60, height: 6, borderRadius: 3 }}
                      />
                      <Typography variant="caption">{Math.round((inc.confidence || 0) * 100)}%</Typography>
                    </Box>
                  </TableCell>
                  <TableCell sx={{ fontSize: '0.78rem' }}>{inc.event_count ?? 0}</TableCell>
                  <TableCell sx={{ fontSize: '0.78rem', maxWidth: 200, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {inc.explanation?.explanation_text?.split('\n')[0] || '—'}
                  </TableCell>
                  <TableCell align="right">
                    <Tooltip title="View Details">
                      <IconButton size="small" onClick={() => setSelected(inc)} sx={{ color: '#3b82f6' }}>
                        <VisibilityIcon fontSize="small" />
                      </IconButton>
                    </Tooltip>
                    <Tooltip title="Delete">
                      <IconButton size="small" onClick={() => handleDelete(inc._id)} sx={{ color: '#ef4444' }}>
                        <DeleteIcon fontSize="small" />
                      </IconButton>
                    </Tooltip>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableContainer>
      </Card>

      {/* Detail Dialog */}
      <Dialog open={!!selected} onClose={() => setSelected(null)} maxWidth="sm" fullWidth
        PaperProps={{ sx: { bgcolor: '#1e293b', border: '1px solid #334155' } }}>
        <DialogTitle>
          Incident Details
          <Chip
            label={selected?.label?.toUpperCase()}
            color={selected?.is_ransomware ? 'error' : 'success'}
            size="small"
            sx={{ ml: 2 }}
          />
        </DialogTitle>
        <DialogContent>
          <Divider sx={{ mb: 2, borderColor: '#334155' }} />
          <Typography variant="subtitle2" gutterBottom>SHAP Explanation</Typography>
          <Box sx={{ p: 1.5, bgcolor: '#0f172a', borderRadius: 1, mb: 2 }}>
            <Typography variant="caption" sx={{ whiteSpace: 'pre-line', fontFamily: 'monospace', color: '#94a3b8' }}>
              {selected?.explanation?.explanation_text || 'No explanation available.'}
            </Typography>
          </Box>
          <Typography variant="subtitle2" gutterBottom>Model Votes</Typography>
          {selected?.votes && Object.entries(selected.votes).map(([k, v]: any) => (
            <Box key={k} sx={{ display: 'flex', justifyContent: 'space-between', mb: 0.5 }}>
              <Typography variant="caption" color="text.secondary">{k}</Typography>
              <Chip label={`${v.pred === 1 ? 'Ransomware' : 'Benign'} (${Math.round(v.prob * 100)}%)`}
                color={v.pred === 1 ? 'error' : 'success'} size="small" sx={{ fontSize: '0.65rem' }} />
            </Box>
          ))}
        </DialogContent>
      </Dialog>
    </Box>
  );
}
