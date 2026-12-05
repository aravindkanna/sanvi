import { initializeApp, type FirebaseApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider, type Auth } from 'firebase/auth';
import { getFirestore, type Firestore } from 'firebase/firestore';

export const firebaseConfig = {
  projectId: 'olympiad-prep-studio-2026',
  appId: '1:265461040760:web:80d04395c288fd65ae4f8d',
  storageBucket: 'olympiad-prep-studio-2026.firebasestorage.app',
  apiKey: 'AIzaSyDaDVigyRGWIW_WkqtHiDV2sO-ggAJ12ZI',
  authDomain: 'olympiad-prep-studio-2026.firebaseapp.com',
  messagingSenderId: '265461040760',
};

const app: FirebaseApp = initializeApp(firebaseConfig);
export const auth: Auth = getAuth(app);
export const db: Firestore = getFirestore(app);
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

