import { initializeApp, getApps, cert, type App } from "firebase-admin/app";
import { getFirestore, type Firestore } from "firebase-admin/firestore";
import fs from "fs";
import path from "path";

let adminApp: App | null = null;
let adminDb: Firestore | null = null;

export function getAdminFirestore(): Firestore | null {
  if (adminDb) return adminDb;

  try {
    if (getApps().length > 0) {
      adminApp = getApps()[0];
      adminDb = getFirestore(adminApp);
      return adminDb;
    }

    // 1. Check raw JSON or base64 env variable
    if (process.env.FIREBASE_SERVICE_ACCOUNT_KEY) {
      const raw = process.env.FIREBASE_SERVICE_ACCOUNT_KEY.trim();
      const parsed = raw.startsWith("{")
        ? JSON.parse(raw)
        : JSON.parse(Buffer.from(raw, "base64").toString("utf8"));
      adminApp = initializeApp({ credential: cert(parsed) });
      adminDb = getFirestore(adminApp);
      return adminDb;
    }

    // 2. Check individual env variables
    if (process.env.FIREBASE_CLIENT_EMAIL && process.env.FIREBASE_PRIVATE_KEY) {
      adminApp = initializeApp({
        credential: cert({
          projectId: process.env.FIREBASE_PROJECT_ID || "management-web-porto",
          clientEmail: process.env.FIREBASE_CLIENT_EMAIL,
          privateKey: process.env.FIREBASE_PRIVATE_KEY.replace(/\\n/g, "\n"),
        }),
      });
      adminDb = getFirestore(adminApp);
      return adminDb;
    }

    // 3. Check local serviceAccountKey.json file in scripts/
    const serviceAccountPath = path.join(process.cwd(), "scripts", "serviceAccountKey.json");
    if (fs.existsSync(serviceAccountPath)) {
      const sa = JSON.parse(fs.readFileSync(serviceAccountPath, "utf8"));
      adminApp = initializeApp({ credential: cert(sa) });
      adminDb = getFirestore(adminApp);
      return adminDb;
    }
  } catch (err) {
    console.error("[firebase-admin] Failed to initialize Firebase Admin:", err);
  }

  return null;
}

