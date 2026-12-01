import 'dotenv/config';
import express from 'express';
import multer from 'multer';
import { createServer } from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { createServer as createViteServer } from 'vite';
import { generateQuizFromMaterial } from './server/aiQuiz.ts';
import { requireAuth, type AuthenticatedRequest } from './server/auth.ts';
import { extractMaterialFromBuffer } from './server/extractText.ts';
import { attachWebSocketHub } from './server/wsHub.ts';
import type { Difficulty } from './src/types/game.ts';

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

async function bootstrap() {
  const app = express();
  app.use(express.json({ limit: '2mb' }));

  const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 10 * 1024 * 1024 }, // 10 MB
  });

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, service: 'PIKIRGOAL' });
  });

  app.post(
    '/api/materials/extract',
    requireAuth,
    upload.single('file'),
    async (req: AuthenticatedRequest, res) => {
      try {
        if (!req.file) {
          res.status(400).json({ error: 'File dokumen tidak ditemukan.' });
          return;
        }
        const extracted = await extractMaterialFromBuffer(
          req.file.buffer,
          req.file.originalname
        );
        res.json(extracted);
      } catch (err) {
        const message =
          err instanceof Error
            ? err.message
            : 'Gagal mengekstrak teks dari dokumen.';
        res.status(400).json({ error: message });
      }
    }
  );

  app.post(
    '/api/ai/generate-quiz',
    requireAuth,
    async (req: AuthenticatedRequest, res) => {
      try {
        const body = req.body as {
          materialText?: string;
          subjectName?: string;
          title?: string;
          difficulty?: Difficulty;
          questionCount?: number;
        };

        const difficulty: Difficulty =
          body.difficulty === 'mudah' ||
          body.difficulty === 'sedang' ||
          body.difficulty === 'sulit'
            ? body.difficulty
            : 'sedang';

        const result = await generateQuizFromMaterial({
          materialText:
            typeof body.materialText === 'string' ? body.materialText : '',
          subjectName:
            typeof body.subjectName === 'string' ? body.subjectName : 'Umum',
          title:
            typeof body.title === 'string'
              ? body.title
              : 'Materi Pembelajaran',
          difficulty,
          questionCount:
            typeof body.questionCount === 'number' ? body.questionCount : 5,
        });

        res.json(result);
      } catch (err) {
        const message =
          err instanceof Error
            ? err.message
            : 'Terjadi kesalahan saat membuat soal dengan AI.';
        res.status(500).json({ error: message });
      }
    }
  );

  if (!isProduction) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'custom',
    });
    app.use(vite.middlewares);

    app.use(async (req, res, next) => {
      if (req.originalUrl.startsWith('/api')) {
        next();
        return;
      }
      try {
        const indexPath = path.resolve(process.cwd(), 'index.html');
        const template = fs.readFileSync(indexPath, 'utf8');
        const html = await vite.transformIndexHtml(req.originalUrl, template);
        res.status(200).set({ 'Content-Type': 'text/html' }).end(html);
      } catch (err) {
        vite.ssrFixStacktrace(err as Error);
        next(err);
      }
    });
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const httpServer = createServer(app);
  attachWebSocketHub(httpServer);

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`PIKIRGOAL server listening on http://0.0.0.0:${PORT}`);
  });
}

bootstrap().catch((err) => {
  console.error('Failed to start PIKIRGOAL server:', err);
  process.exit(1);
});
