import { initializeApp, getApps } from "firebase/app";
import { getAuth, connectAuthEmulator } from "firebase/auth";
import { getFirestore, connectFirestoreEmulator } from "firebase/firestore";

const PROJECT_ID = "waiter-assist-demo";
const API_KEY = "demo-api-key"; // Emulator only - no production credentials needed.

function createApp() {
  if (getApps().length > 0) {
    return getApps()[0];
  }
  return initializeApp({
    projectId: PROJECT_ID,
    apiKey: API_KEY,
    authDomain: `${PROJECT_ID}.firebaseapp.com`,
  });
}

export const app = createApp();
export const auth = getAuth(app);
export const db = getFirestore(app);

// Always connect to local emulators - this project only runs locally.
connectFirestoreEmulator(db, "127.0.0.1", 8080);
connectAuthEmulator(auth, "http://127.0.0.1:9099", { disableWarnings: true });