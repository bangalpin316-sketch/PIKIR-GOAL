import type { NextFunction, Request, Response } from 'express';
import { getApp, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import fs from 'node:fs';
import path from 'node:path';

interface FirebaseAppletConfig {
  projectId: string;
  firestoreDatabaseId?: string;
}

const configPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
const firebaseConfig: FirebaseAppletConfig = JSON.parse(
  fs.readFileSync(configPath, 'utf8')
);

const adminApp = getApps().length
  ? getApp()
  : initializeApp({ projectId: firebaseConfig.projectId });

const adminAuth = getAuth(adminApp);

export interface VerifiedServerUser {
  uid: string;
  email: string;
  emailVerified: boolean;
  name: string;
  isAdmin: boolean;
}

export interface AuthenticatedRequest extends Request {
  user?: VerifiedServerUser;
}

export async function verifyFirebaseToken(
  idToken: string
): Promise<VerifiedServerUser> {
  const decoded = await adminAuth.verifyIdToken(idToken);
  const email = typeof decoded.email === 'string' ? decoded.email : '';
  const emailVerified = decoded.email_verified === true;
  const name =
    typeof decoded.name === 'string' && decoded.name.trim()
      ? decoded.name.trim()
      : email.split('@')[0] || 'Pemain';

  return {
    uid: decoded.uid,
    email,
    emailVerified,
    name,
    isAdmin: emailVerified && email === 'bangalpin316@gmail.com',
  };
}

export async function requireAuth(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    res.status(401).json({
      error: 'Autentikasi diperlukan. Silakan masuk terlebih dahulu.',
    });
    return;
  }

  const token = header.slice('Bearer '.length).trim();
  if (!token) {
    res.status(401).json({ error: 'Token autentikasi kosong.' });
    return;
  }

  try {
    const user = await verifyFirebaseToken(token);
    if (!user.emailVerified) {
      res.status(403).json({
        error: 'Email akun belum terverifikasi.',
      });
      return;
    }
    req.user = user;
    next();
  } catch {
    res.status(401).json({
      error: 'Sesi login tidak valid atau telah berakhir. Silakan masuk ulang.',
    });
  }
}
