import React from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import { Box } from '@mui/material';
import Layout from './components/Layout';
import Dashboard from './pages/Dashboard';
import Incidents from './pages/Incidents';
import Monitor from './pages/Monitor';
import Response from './pages/Response';
import Explainability from './pages/Explainability';
import Assistant from './pages/Assistant';

export default function App() {
  return (
    <Box sx={{ display: 'flex', minHeight: '100vh', bgcolor: 'background.default' }}>
      <Layout>
        <Routes>
          <Route path="/" element={<Navigate to="/dashboard" replace />} />
          <Route path="/dashboard" element={<Dashboard />} />
          <Route path="/monitor" element={<Monitor />} />
          <Route path="/incidents" element={<Incidents />} />
          <Route path="/response" element={<Response />} />
          <Route path="/explainability" element={<Explainability />} />
          <Route path="/assistant" element={<Assistant />} />
        </Routes>
      </Layout>
    </Box>
  );
}
