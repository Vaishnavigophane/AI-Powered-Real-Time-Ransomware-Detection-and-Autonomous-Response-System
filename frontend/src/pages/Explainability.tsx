import React, { useState } from 'react';
import {
  Box, Card, CardContent, Typography, Button, Grid,
  Divider, Chip, LinearProgress,
} from '@mui/material';
import PsychologyIcon from '@mui/icons-material/Psychology';
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid,
  Tooltip as RTooltip, ResponsiveContainer, Cell,
} from 'recharts';
import toast from 'react-hot-toast';
import { useStore } from '../store/useStore';
import { analyzeEvents } from '../api/client';

export default function Explainability() {
  const { events } = useStore();
  const [explanation, setExplanation] = useState<any>(null);
  const [detection, setDetection] = useState<any>(null);
  const [loading, setLoading] = useState(false);

  const runAnalysis = async () => {
    if (!events.length) {
      toast.error('No events to analyze. Start monitoring first.');
      return;
    }
    setLoading(true);
    try {
      const { data } = await analyzeEvents(events.slice(0, 100));
      setExplanation(data.explanation);
      setDetection(data.detection);
    } catch {
      toast.error('Analysis failed. Ensure AI Engine is running.');
    } finally {
      setLoading(false);
    }
  };

  const chartData = (explanation?.all_features ?? [])
    .map((f: any) => ({
      name: f.feature.replace(/_/g, ' '),
      value: Math.abs(f.shap_value),
      raw: f.shap_value,
      feature_value: f.value,
      direction: f.direction,
    }))
    .sort((a: any, b: any) => b.value - a.value)
    .slice(0, 12);

  return (
    <Box>
      {/* Title */}
      <Box sx={{ display: 'flex', gap: 1.5, alignItems: 'center', mb: 3 }}>
        <PsychologyIcon sx={{ color: '#8b5cf6', fontSize: 32 }} />
        <Box>
          <Typography variant="h5" fontWeight={700}>Explainable AI (SHAP)</Typography>
          <Typography variant="body2" color="text.secondary">
            Understand why a detection was made
          </Typography>
        </Box>
      </Box>

      {/* Controls */}
      <Box sx={{ mb: 2, display: 'flex', gap: 2, flexWrap: 'wrap', alignItems: 'center' }}>
        <Button
          variant="contained"
          color="secondary"
          onClick={runAnalysis}
          disabled={loading || !events.length}
        >
          {loading ? 'Analyzing…' : `Analyze Current Events (${events.length})`}
        </Button>
        {detection && (
          <Chip
            label={`${detection.label?.toUpperCase()} — ${Math.round(detection.confidence * 100)}% confidence`}
            color={detection.is_ransomware ? 'error' : 'success'}
            sx={{ fontWeight: 700 }}
          />
        )}
      </Box>

      {loading && <LinearProgress color="secondary" sx={{ mb: 2, borderRadius: 1 }} />}

      {/* Empty state */}
      {!explanation && (
        <Card sx={{ textAlign: 'center', py: 8 }}>
          <PsychologyIcon sx={{ fontSize: 64, color: '#334155', mb: 2 }} />
          <Typography color="text.secondary">
            Click "Analyze Current Events" to generate a SHAP explanation.
          </Typography>
          <Typography variant="caption" color="text.secondary" sx={{ mt: 1, display: 'block' }}>
            Go to Live Monitor first to collect system events.
          </Typography>
        </Card>
      )}

      {/* Results */}
      {explanation && (
        <Grid container spacing={2.5}>
          {/* Explanation text */}
          <Grid item xs={12}>
            <Card
              sx={{
                border: detection?.is_ransomware
                  ? '1px solid #991b1b'
                  : '1px solid #166534',
              }}
            >
              <CardContent>
                <Typography variant="h6" gutterBottom>
                  Detection Explanation
                </Typography>
                <Divider sx={{ mb: 2, borderColor: '#334155' }} />
                <Box
                  sx={{
                    p: 2,
                    bgcolor: '#0f172a',
                    borderRadius: 2,
                    fontFamily: 'monospace',
                  }}
                >
                  <Typography
                    variant="body2"
                    sx={{ whiteSpace: 'pre-line', color: '#94a3b8', lineHeight: 2 }}
                  >
                    {explanation.explanation_text}
                  </Typography>
                </Box>
              </CardContent>
            </Card>
          </Grid>

          {/* SHAP Bar Chart */}
          <Grid item xs={12} md={7}>
            <Card>
              <CardContent>
                <Typography variant="h6" gutterBottom>
                  Feature Impact (SHAP Values)
                </Typography>
                <Typography variant="caption" color="text.secondary">
                  Larger bars = stronger influence on the detection decision
                </Typography>
                <Divider sx={{ my: 1.5, borderColor: '#334155' }} />
                <ResponsiveContainer width="100%" height={320}>
                  <BarChart
                    data={chartData}
                    layout="vertical"
                    margin={{ left: 10, right: 20 }}
                  >
                    <CartesianGrid
                      strokeDasharray="3 3"
                      stroke="#1e293b"
                      horizontal={false}
                    />
                    <XAxis
                      type="number"
                      tick={{ fill: '#64748b', fontSize: 11 }}
                    />
                    <YAxis
                      type="category"
                      dataKey="name"
                      tick={{ fill: '#94a3b8', fontSize: 11 }}
                      width={160}
                    />
                    <RTooltip
                      contentStyle={{
                        background: '#1e293b',
                        border: '1px solid #334155',
                        borderRadius: 8,
                      }}
                      formatter={(v: any, _: any, props: any) => [
                        `SHAP: ${props.payload.raw.toFixed(4)} | Value: ${props.payload.feature_value.toFixed(2)}`,
                        props.payload.direction === 'increases_risk'
                          ? '↑ Increases Risk'
                          : '↓ Decreases Risk',
                      ]}
                    />
                    <Bar dataKey="value" radius={[0, 4, 4, 0]}>
                      {chartData.map((entry: any, i: number) => (
                        <Cell
                          key={i}
                          fill={
                            entry.direction === 'increases_risk'
                              ? '#ef4444'
                              : '#22c55e'
                          }
                        />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
                <Box sx={{ display: 'flex', gap: 2, mt: 1 }}>
                  {[
                    { color: '#ef4444', label: 'Increases ransomware risk' },
                    { color: '#22c55e', label: 'Decreases ransomware risk' },
                  ].map((item) => (
                    <Box
                      key={item.label}
                      sx={{ display: 'flex', gap: 0.5, alignItems: 'center' }}
                    >
                      <Box
                        sx={{
                          width: 12,
                          height: 12,
                          bgcolor: item.color,
                          borderRadius: 1,
                        }}
                      />
                      <Typography variant="caption" color="text.secondary">
                        {item.label}
                      </Typography>
                    </Box>
                  ))}
                </Box>
              </CardContent>
            </Card>
          </Grid>

          {/* Top Features */}
          <Grid item xs={12} md={5}>
            <Card>
              <CardContent>
                <Typography variant="h6" gutterBottom>
                  Top 5 Contributing Features
                </Typography>
                <Divider sx={{ mb: 2, borderColor: '#334155' }} />
                {(explanation.top_features ?? []).map((f: any, i: number) => (
                  <Box key={i} sx={{ mb: 2 }}>
                    <Box
                      sx={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        mb: 0.5,
                      }}
                    >
                      <Typography variant="body2" fontWeight={600}>
                        {f.feature.replace(/_/g, ' ')}
                      </Typography>
                      <Chip
                        label={
                          f.direction === 'increases_risk' ? '↑ Risk' : '↓ Risk'
                        }
                        size="small"
                        color={
                          f.direction === 'increases_risk' ? 'error' : 'success'
                        }
                        sx={{ fontSize: '0.65rem', height: 20 }}
                      />
                    </Box>
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                      <LinearProgress
                        variant="determinate"
                        value={Math.min(Math.abs(f.shap_value) * 200, 100)}
                        color={
                          f.direction === 'increases_risk' ? 'error' : 'success'
                        }
                        sx={{ flex: 1, height: 6, borderRadius: 3 }}
                      />
                      <Typography
                        variant="caption"
                        color="text.secondary"
                        sx={{ minWidth: 60 }}
                      >
                        val={f.value?.toFixed(1)}
                      </Typography>
                    </Box>
                  </Box>
                ))}
              </CardContent>
            </Card>
          </Grid>
        </Grid>
      )}
    </Box>
  );
}
