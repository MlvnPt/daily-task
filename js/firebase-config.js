// Öffentliche Firebase-Web-Konfiguration – das ist KEIN Geheimnis,
// der Zugriff auf die Daten wird über Firestore Security Rules + Login geschützt.
export const firebaseConfig = {
  apiKey: "AIzaSyAjh743I0dg3ylgH2cigg2MQHUx3fX00E0",
  authDomain: "daily-task-mp.firebaseapp.com",
  projectId: "daily-task-mp",
  storageBucket: "daily-task-mp.firebasestorage.app",
  messagingSenderId: "567016712647",
  appId: "1:567016712647:web:e2b368b4260360670f51e2",
};

// Nur diese Email darf sich anmelden und auf Daten zugreifen (siehe firestore.rules)
export const ALLOWED_EMAIL = "melvin.pittner@gmail.com";
