import React from 'react';
import { Box, Typography, Button, Chip } from '@mui/material';
import WarningAmberIcon from '@mui/icons-material/WarningAmber';
import { useNavigate } from 'react-router-dom';

interface AlertBannerProps {
  detection: any;
  onDismiss: () => void;
}

export default function AlertBanner({ detection, onDismiss }: AlertBannerProps) {
  const navigate = useNavigate();

  return (
    <Box sx={{
      background: 'linear-gradient(135deg, #7f1d1d, #991b1b)',
      border: '1px solid #ef4444',
      borderRadius: 2,
      p: 2,
      mb: 3,
      display: 'flex',
      alignItems: 'center',
      gap: 2,
      flexWrap: 'wrap',
    }}>
      <WarningAmberIcon sx={{ color: '#fca5a5', fontSize: 32 }} className="pulse-red" />
      <Box sx={{ flex: 1 }}>
        <Typography variant="subtitle1" fontWeight={700} color="#fca5a5">
          🚨 RANSOMWARE DETECTED
        </Typography>
        <Typography variant="body2" color="#fecaca">
          Confidence: {Math.round((detection?.confidence || 0) * 100)}% &nbsp;|&nbsp;
          Label: {detection?.label} &nbsp;|&nbsp;
          Autonomous response initiated
        </Typography>
      </Box>
      <Box sx={{ display: 'flex', gap: 1 }}>
        <Button
          size="small"
          variant="contained"
          color="error"
          onClick={() => navigate('/response')}
        >
          View Actions
        </Button>
        <Button size="small" variant="outlined" color="inherit" onClick={onDismiss} sx={{ color: '#fca5a5', borderColor: '#fca5a5' }}>
          Dismiss
        </Button>
      </Box>
    </Box>
  );
}
