import React, { useState } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import {
  Box, Drawer, List, ListItem, ListItemButton, ListItemIcon, ListItemText,
  AppBar, Toolbar, Typography, IconButton, Chip, Divider, Avatar, Tooltip,
} from '@mui/material';
import DashboardIcon from '@mui/icons-material/Dashboard';
import MonitorHeartIcon from '@mui/icons-material/MonitorHeart';
import BugReportIcon from '@mui/icons-material/BugReport';
import SecurityIcon from '@mui/icons-material/Security';
import PsychologyIcon from '@mui/icons-material/Psychology';
import SmartToyIcon from '@mui/icons-material/SmartToy';
import ShieldIcon from '@mui/icons-material/Shield';
import NotificationsActiveIcon from '@mui/icons-material/NotificationsActive';
import MenuIcon from '@mui/icons-material/Menu';
import { useStore } from '../store/useStore';

const DRAWER_WIDTH = 240;

const NAV_ITEMS = [
  { label: 'Dashboard', path: '/dashboard', icon: <DashboardIcon /> },
  { label: 'Live Monitor', path: '/monitor', icon: <MonitorHeartIcon /> },
  { label: 'Incidents', path: '/incidents', icon: <BugReportIcon /> },
  { label: 'Response', path: '/response', icon: <SecurityIcon /> },
  { label: 'Explainability', path: '/explainability', icon: <PsychologyIcon /> },
  { label: 'AI Assistant', path: '/assistant', icon: <SmartToyIcon /> },
];

export default function Layout({ children }: { children: React.ReactNode }) {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const { isMonitoring, alertActive } = useStore();
  const [mobileOpen, setMobileOpen] = useState(false);

  const drawer = (
    <Box sx={{ height: '100%', display: 'flex', flexDirection: 'column', bgcolor: '#0f172a' }}>
      {/* Logo */}
      <Box sx={{ p: 2.5, display: 'flex', alignItems: 'center', gap: 1.5 }}>
        <Avatar sx={{ bgcolor: '#3b82f6', width: 36, height: 36 }}>
          <ShieldIcon fontSize="small" />
        </Avatar>
        <Box>
          <Typography variant="subtitle1" fontWeight={700} color="primary.light" lineHeight={1.2}>
            RansomShield
          </Typography>
          <Typography variant="caption" color="text.secondary">AI Detection System</Typography>
        </Box>
      </Box>

      <Divider sx={{ borderColor: '#1e293b' }} />

      {/* Status */}
      <Box sx={{ px: 2, py: 1.5 }}>
        <Chip
          size="small"
          label={isMonitoring ? 'Monitoring Active' : 'Monitor Off'}
          color={isMonitoring ? 'success' : 'default'}
          className={isMonitoring ? 'pulse-green' : ''}
          sx={{ fontSize: '0.7rem', width: '100%' }}
        />
      </Box>

      <List sx={{ flex: 1, px: 1 }}>
        {NAV_ITEMS.map((item) => {
          const active = pathname === item.path;
          return (
            <ListItem key={item.path} disablePadding sx={{ mb: 0.5 }}>
              <ListItemButton
                onClick={() => { navigate(item.path); setMobileOpen(false); }}
                sx={{
                  borderRadius: 2,
                  bgcolor: active ? 'rgba(59,130,246,0.15)' : 'transparent',
                  color: active ? 'primary.light' : 'text.secondary',
                  '&:hover': { bgcolor: 'rgba(59,130,246,0.08)', color: 'primary.light' },
                }}
              >
                <ListItemIcon sx={{ color: 'inherit', minWidth: 36 }}>
                  {item.icon}
                </ListItemIcon>
                <ListItemText
                  primary={item.label}
                  primaryTypographyProps={{ fontSize: '0.875rem', fontWeight: active ? 600 : 400 }}
                />
                {item.label === 'Incidents' && alertActive && (
                  <Box sx={{ width: 8, height: 8, borderRadius: '50%', bgcolor: 'error.main' }} />
                )}
              </ListItemButton>
            </ListItem>
          );
        })}
      </List>

      <Divider sx={{ borderColor: '#1e293b' }} />
      <Box sx={{ p: 2 }}>
        <Typography variant="caption" color="text.secondary">
          v1.0.0 · VKBIET 2026-27
        </Typography>
      </Box>
    </Box>
  );

  return (
    <Box sx={{ display: 'flex', width: '100%' }}>
      {/* Mobile AppBar */}
      <AppBar
        position="fixed"
        sx={{ display: { md: 'none' }, bgcolor: '#0f172a', borderBottom: '1px solid #1e293b', boxShadow: 'none' }}
      >
        <Toolbar>
          <IconButton color="inherit" onClick={() => setMobileOpen(true)} sx={{ mr: 1 }}>
            <MenuIcon />
          </IconButton>
          <ShieldIcon sx={{ color: '#3b82f6', mr: 1 }} />
          <Typography variant="h6" fontWeight={700}>RansomShield</Typography>
          {alertActive && (
            <Tooltip title="Ransomware Alert!">
              <NotificationsActiveIcon sx={{ ml: 'auto', color: 'error.main' }} className="pulse-red" />
            </Tooltip>
          )}
        </Toolbar>
      </AppBar>

      {/* Mobile Drawer */}
      <Drawer
        variant="temporary"
        open={mobileOpen}
        onClose={() => setMobileOpen(false)}
        sx={{ display: { md: 'none' }, '& .MuiDrawer-paper': { width: DRAWER_WIDTH, bgcolor: '#0f172a', borderRight: '1px solid #1e293b' } }}
      >
        {drawer}
      </Drawer>

      {/* Desktop Drawer */}
      <Drawer
        variant="permanent"
        sx={{
          display: { xs: 'none', md: 'block' },
          width: DRAWER_WIDTH,
          flexShrink: 0,
          '& .MuiDrawer-paper': { width: DRAWER_WIDTH, bgcolor: '#0f172a', borderRight: '1px solid #1e293b' },
        }}
      >
        {drawer}
      </Drawer>

      {/* Main content */}
      <Box
        component="main"
        sx={{
          flex: 1,
          ml: { md: `${DRAWER_WIDTH}px` },
          mt: { xs: '64px', md: 0 },
          p: { xs: 2, md: 3 },
          minHeight: '100vh',
          bgcolor: 'background.default',
          overflow: 'auto',
        }}
      >
        {children}
      </Box>
    </Box>
  );
}
