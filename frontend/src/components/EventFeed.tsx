import React from 'react';
import { Box, Typography, Chip, List, ListItem } from '@mui/material';
import FolderIcon from '@mui/icons-material/Folder';
import MemoryIcon from '@mui/icons-material/Memory';
import NetworkCheckIcon from '@mui/icons-material/NetworkCheck';
import AppRegistrationIcon from '@mui/icons-material/AppRegistration';

const TYPE_CONFIG: Record<string, { color: string; icon: React.ReactNode; label: string }> = {
  file_created:     { color: '#22c55e', icon: <FolderIcon sx={{ fontSize: 14 }} />, label: 'FILE CREATED' },
  file_modified:    { color: '#3b82f6', icon: <FolderIcon sx={{ fontSize: 14 }} />, label: 'FILE MODIFIED' },
  file_deleted:     { color: '#f59e0b', icon: <FolderIcon sx={{ fontSize: 14 }} />, label: 'FILE DELETED' },
  file_renamed:     { color: '#f97316', icon: <FolderIcon sx={{ fontSize: 14 }} />, label: 'FILE RENAMED' },
  process_created:  { color: '#8b5cf6', icon: <MemoryIcon sx={{ fontSize: 14 }} />, label: 'PROC CREATED' },
  process_terminated: { color: '#64748b', icon: <MemoryIcon sx={{ fontSize: 14 }} />, label: 'PROC KILLED' },
  new_connection:   { color: '#06b6d4', icon: <NetworkCheckIcon sx={{ fontSize: 14 }} />, label: 'NET CONN' },
  registry_added:   { color: '#ec4899', icon: <AppRegistrationIcon sx={{ fontSize: 14 }} />, label: 'REG ADDED' },
  registry_modified:{ color: '#ef4444', icon: <AppRegistrationIcon sx={{ fontSize: 14 }} />, label: 'REG MODIFIED' },
};

export default function EventFeed({ events }: { events: any[] }) {
  if (!events.length) {
    return (
      <Box sx={{ textAlign: 'center', py: 6, color: 'text.secondary' }}>
        <Typography>No events yet. Start monitoring to see live activity.</Typography>
      </Box>
    );
  }

  return (
    <Box sx={{ maxHeight: 420, overflowY: 'auto' }}>
      <List disablePadding>
        {events.slice(0, 100).map((ev, i) => {
          const cfg = TYPE_CONFIG[ev.type] || { color: '#94a3b8', icon: null, label: ev.type };
          const isSuspicious = ev.suspicious || ev.suspicious_extension;
          return (
            <ListItem
              key={i}
              disablePadding
              sx={{
                py: 0.75,
                px: 1.5,
                borderBottom: '1px solid #1e293b',
                bgcolor: isSuspicious ? 'rgba(239,68,68,0.05)' : 'transparent',
                '&:hover': { bgcolor: 'rgba(255,255,255,0.02)' },
              }}
            >
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, width: '100%', minWidth: 0 }}>
                <Chip
                  label={cfg.label}
                  size="small"
                  icon={cfg.icon as any}
                  sx={{ bgcolor: `${cfg.color}22`, color: cfg.color, fontSize: '0.6rem', height: 20, flexShrink: 0 }}
                />
                <Typography
                  variant="caption"
                  sx={{ color: isSuspicious ? '#fca5a5' : 'text.secondary', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', flex: 1 }}
                >
                  {ev.path || ev.name || ev.remote_addr || ev.key || ev.pid || '—'}
                </Typography>
                <Typography variant="caption" color="text.secondary" sx={{ flexShrink: 0, fontSize: '0.65rem' }}>
                  {ev.timestamp ? new Date(ev.timestamp).toLocaleTimeString() : ''}
                </Typography>
              </Box>
            </ListItem>
          );
        })}
      </List>
    </Box>
  );
}
