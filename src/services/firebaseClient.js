/**
 * Modular Firebase Web SDK initializer (Firestore only).
 *
 * Reads Vite `VITE_FIREBASE_*` environment variables and initializes lazily
 * so local Phase 1 mock mode works with zero Firebase credentials configured.
 */

import { initializeApp, getApps, getApp } from 'firebase/app';
import { getFirestore } from 'firebase/firestore';

function readFirebaseConfig() {
  const env = import.meta.env ?? {};
  return {
    apiKey: env.VITE_FIREBASE_API_KEY || '',
    authDomain: env.VITE_FIREBASE_AUTH_DOMAIN || '',
    projectId: env.VITE_FIREBASE_PROJECT_ID || '',
    storageBucket: env.VITE_FIREBASE_STORAGE_BUCKET || '',
    messagingSenderId: env.VITE_FIREBASE_MESSAGING_SENDER_ID || '',
    appId: env.VITE_FIREBASE_APP_ID || '',
  };
}

export function isFirebaseConfigured() {
  const cfg = readFirebaseConfig();
  return Boolean(cfg.apiKey && cfg.projectId && cfg.appId);
}

let cachedDb = null;

export function getFirestoreDb() {
  if (cachedDb) return cachedDb;

  const cfg = readFirebaseConfig();
  if (!cfg.apiKey || !cfg.projectId || !cfg.appId) {
    return null;
  }

  const app = getApps().length > 0 ? getApp() : initializeApp(cfg);
  cachedDb = getFirestore(app);
  return cachedDb;
}
