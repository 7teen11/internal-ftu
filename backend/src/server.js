import http from 'node:http';
import express from 'express';
import cors from 'cors';
import { Server as SocketIOServer } from 'socket.io';
import { initDatabase } from './config/database.js';
import { UPLOADS_DIR, PUBLIC_DIR } from './config/paths.js';
import { authenticate } from './middleware/auth.js';
import { getFullDirectory } from './services/userService.js';
import { setupChatSockets } from './sockets/chatSocket.js';

import authRoutes from './routes/auth.js';
import messageRoutes from './routes/messages.js';
import groupRoutes from './routes/groups.js';
import fileRoutes from './routes/files.js';
import mustreadRoutes from './routes/mustread.js';
import adminRoutes from './routes/admin.js';
import conversationRoutes from './routes/conversations.js';

initDatabase();

const app = express();
const server = http.createServer(app);

const allowedOrigin = process.env.CORS_ORIGIN || true;

const io = new SocketIOServer(server, {
  cors: {
    origin: allowedOrigin,
    methods: ['GET', 'POST'],
    credentials: true
  },
  maxHttpBufferSize: 5e7 // 50MB
});

app.set('io', io);
setupChatSockets(io);

app.use(cors({ origin: allowedOrigin, credentials: true }));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Authenticated access to uploaded chat attachments
app.use('/uploads', authenticate, express.static(UPLOADS_DIR));

// API Routes
app.use('/api/auth', authRoutes);
app.get('/api/users/directory', authenticate, (req, res) => {
  try {
    res.json(getFullDirectory());
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});
app.use('/api/messages', messageRoutes);
app.use('/api/conversations', conversationRoutes);
app.use('/api/groups', groupRoutes);
app.use('/api', fileRoutes);
app.use('/api/mustread', mustreadRoutes);
app.use('/api/admin', adminRoutes);

app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

app.use(express.static(PUBLIC_DIR));

app.get('*', (req, res, next) => {
  if (req.path.startsWith('/api') || req.path.startsWith('/uploads')) {
    return next();
  }
  res.sendFile('index.html', { root: PUBLIC_DIR }, (err) => {
    if (err) {
      res.status(200).send('Internal FTU Chat Monolith API running. Build frontend with `npm run build` in frontend directory.');
    }
  });
});

const entryArg = process.env.pm_exec_path || process.argv[1] || '';
const isMainModule = entryArg.endsWith('server.js') || entryArg.endsWith('server');
const PORT = process.env.PORT || 3000;
const HOST = process.env.HOST || '0.0.0.0';
if (isMainModule) {
  server.listen(PORT, HOST, () => {
    console.log(`[FTU Chat Server] Monolith running at http://${HOST}:${PORT}`);
  });
}

export { app, server };
