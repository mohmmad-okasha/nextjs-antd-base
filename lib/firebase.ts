import { initializeApp, getApps } from "firebase/app";
import { getAuth } from "firebase/auth";

const firebaseConfig = {
  apiKey: "AIzaSyC0G-CJsDZ8CFDo3_X2oDp0YMU9WK1M7Rs",
  authDomain: "arsheef-b7526.firebaseapp.com",
  projectId: "arsheef-b7526",
  storageBucket: "arsheef-b7526.firebasestorage.app",
  messagingSenderId: "1088130726095",
  appId: "1:1088130726095:web:50ca3e741dd217a5035fba",
  measurementId: "G-TTTWQNK68D"
};

const app = !getApps().length ? initializeApp(firebaseConfig) : getApps()[0];
const auth = getAuth(app);

export { auth };
