import React, { useState, useRef, useEffect } from 'react';
import {
  Box, Card, CardContent, Typography, TextField, Button,
  Avatar, Chip, Divider, CircularProgress, IconButton,
} from '@mui/material';
import SmartToyIcon from '@mui/icons-material/SmartToy';
import PersonIcon from '@mui/icons-material/Person';
import SendIcon from '@mui/icons-material/Send';
import RefreshIcon from '@mui/icons-material/Refresh';
import toast from 'react-hot-toast';
import { queryAssistant, initAssistant, getAssistantStatus } from '../api/client';
import { useStore } from '../store/useStore';

interface Message {
  role: 'user' | 'assistant';
  text: string;
  sources?: string[];
  timestamp: Date;
}

const SUGGESTIONS = [
  'What are the signs of ransomware activity?',
  'How do I recover from a ransomware attack?',
  'What is double extortion ransomware?',
  'Explain MITRE ATT&CK technique T1486',
  'What should I do immediately after ransomware detection?',
  'How does SHAP explain AI detections?',
];

export default function Assistant() {
  const { lastDetection } = useStore();
  const [messages, setMessages] = useState<Message[]>([
    {
      role: 'assistant',
      text: "Hello! I'm your AI Security Assistant powered by Llama 3.1 and RAG. I can help you understand ransomware threats, explain detections, and guide incident response. What would you like to know?",
      timestamp: new Date(),
    },
  ]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [status, setStatus] = useState<any>(null);
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  useEffect(() => {
    getAssistantStatus().then(({ data }) => setStatus(data)).catch(() => {});
  }, []);

  const send = async (question?: string) => {
    const q = question || input.trim();
    if (!q) return;

    const userMsg: Message = { role: 'user', text: q, timestamp: new Date() };
    setMessages((prev) => [...prev, userMsg]);
    setInput('');
    setLoading(true);

    try {
      const context = lastDetection
        ? `Latest detection: ${lastDetection.label}, confidence: ${lastDetection.confidence}`
        : undefined;

      const { data } = await queryAssistant(q, context);

      setMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          text: data.answer || 'No response generated.',
          sources: data.sources || [],
          timestamp: new Date(),
        },
      ]);
    } catch {
      setMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          text: '⚠️ Could not connect to the AI assistant. Make sure the AI Engine is running and Ollama with Llama 3.1 is installed.\n\nInstall Ollama: https://ollama.com\nThen run: ollama pull llama3.1',
          timestamp: new Date(),
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  const handleInit = async () => {
    try {
      await initAssistant();
      toast.success('Assistant initialization started in background…');
    } catch {
      toast.error('Failed to initialize. Is AI Engine running?');
    }
  };

  return (
    <Box sx={{ height: 'calc(100vh - 80px)', display: 'flex', flexDirection: 'column' }}>
      {/* Header */}
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 2, flexWrap: 'wrap', gap: 1 }}>
        <Box sx={{ display: 'flex', gap: 1.5, alignItems: 'center' }}>
          <SmartToyIcon sx={{ color: '#3b82f6', fontSize: 32 }} />
          <Box>
            <Typography variant="h5" fontWeight={700}>AI Security Assistant</Typography>
            <Typography variant="body2" color="text.secondary">Llama 3.1 + LangChain + FAISS RAG</Typography>
          </Box>
        </Box>
        <Box sx={{ display: 'flex', gap: 1, alignItems: 'center' }}>
          {status && (
            <Chip
              label={status.initialized ? 'LLM Ready' : 'LLM Not Loaded'}
              color={status.initialized ? 'success' : 'warning'}
              size="small"
            />
          )}
          <Button size="small" variant="outlined" startIcon={<RefreshIcon />} onClick={handleInit}>
            Init LLM
          </Button>
        </Box>
      </Box>

      {/* Chat area */}
      <Card sx={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
        {/* Messages */}
        <Box sx={{ flex: 1, overflowY: 'auto', p: 2 }}>
          {messages.map((msg, i) => (
            <Box key={i} sx={{ display: 'flex', gap: 1.5, mb: 2.5, flexDirection: msg.role === 'user' ? 'row-reverse' : 'row' }}>
              <Avatar
                sx={{
                  bgcolor: msg.role === 'assistant' ? '#1d4ed8' : '#334155',
                  width: 34, height: 34, flexShrink: 0,
                }}
              >
                {msg.role === 'assistant' ? <SmartToyIcon fontSize="small" /> : <PersonIcon fontSize="small" />}
              </Avatar>
              <Box sx={{ maxWidth: '78%' }}>
                <Box sx={{
                  p: 1.5,
                  borderRadius: msg.role === 'user' ? '12px 2px 12px 12px' : '2px 12px 12px 12px',
                  bgcolor: msg.role === 'user' ? '#1d4ed8' : '#1e293b',
                  border: '1px solid',
                  borderColor: msg.role === 'user' ? '#2563eb' : '#334155',
                }}>
                  <Typography variant="body2" sx={{ whiteSpace: 'pre-wrap', lineHeight: 1.7 }}>
                    {msg.text}
                  </Typography>
                </Box>
                {msg.sources && msg.sources.length > 0 && (
                  <Box sx={{ mt: 0.5, display: 'flex', gap: 0.5, flexWrap: 'wrap' }}>
                    {msg.sources.map((s, si) => (
                      <Chip key={si} label={s.split('/').pop() || s} size="small"
                        sx={{ fontSize: '0.65rem', height: 18, bgcolor: '#0f172a', color: '#64748b' }} />
                    ))}
                  </Box>
                )}
                <Typography variant="caption" color="text.secondary" sx={{ mt: 0.25, display: 'block' }}>
                  {msg.timestamp.toLocaleTimeString()}
                </Typography>
              </Box>
            </Box>
          ))}
          {loading && (
            <Box sx={{ display: 'flex', gap: 1.5, alignItems: 'center', mb: 2 }}>
              <Avatar sx={{ bgcolor: '#1d4ed8', width: 34, height: 34 }}>
                <SmartToyIcon fontSize="small" />
              </Avatar>
              <Box sx={{ p: 1.5, bgcolor: '#1e293b', border: '1px solid #334155', borderRadius: '2px 12px 12px 12px', display: 'flex', gap: 1, alignItems: 'center' }}>
                <CircularProgress size={14} />
                <Typography variant="body2" color="text.secondary">Thinking…</Typography>
              </Box>
            </Box>
          )}
          <div ref={bottomRef} />
        </Box>

        <Divider sx={{ borderColor: '#1e293b' }} />

        {/* Suggestions */}
        <Box sx={{ px: 2, pt: 1.5, display: 'flex', gap: 0.75, flexWrap: 'wrap' }}>
          {SUGGESTIONS.slice(0, 3).map((s) => (
            <Chip
              key={s}
              label={s}
              size="small"
              onClick={() => send(s)}
              sx={{ cursor: 'pointer', fontSize: '0.7rem', '&:hover': { bgcolor: 'rgba(59,130,246,0.2)' } }}
            />
          ))}
        </Box>

        {/* Input */}
        <Box sx={{ p: 1.5, display: 'flex', gap: 1 }}>
          <TextField
            fullWidth
            size="small"
            placeholder="Ask about ransomware, incidents, mitigations…"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); } }}
            disabled={loading}
            multiline
            maxRows={3}
          />
          <IconButton
            onClick={() => send()}
            disabled={!input.trim() || loading}
            sx={{ bgcolor: '#3b82f6', color: '#fff', borderRadius: 2, '&:hover': { bgcolor: '#2563eb' }, '&:disabled': { bgcolor: '#1e293b' } }}
          >
            <SendIcon fontSize="small" />
          </IconButton>
        </Box>
      </Card>
    </Box>
  );
}
