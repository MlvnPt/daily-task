import { firebaseConfig } from "./firebase-config.js";
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js";
import {
  getAuth,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signOut,
  sendPasswordResetEmail,
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";
import {
  getFirestore,
  enableIndexedDbPersistence,
  collection,
  doc,
  setDoc,
  addDoc,
  updateDoc,
  deleteDoc,
  onSnapshot,
  query,
  where,
  serverTimestamp,
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";

const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const dbase = getFirestore(app);

try {
  await enableIndexedDbPersistence(dbase);
} catch (e) {
  console.warn("Offline-Speicher nicht verfügbar:", e.code);
}

let currentUid = null;

export function watchAuth(onUser) {
  onAuthStateChanged(auth, (user) => {
    currentUid = user ? user.uid : null;
    onUser(user);
  });
}

export function login(email, password) {
  return signInWithEmailAndPassword(auth, email, password);
}

export function logout() {
  return signOut(auth);
}

export function resetPassword(email) {
  return sendPasswordResetEmail(auth, email);
}

function uidOrThrow() {
  if (!currentUid) throw new Error("Nicht angemeldet");
  return currentUid;
}

function userCol(name) {
  return collection(dbase, "users", uidOrThrow(), name);
}

// ---------- Templates (wiederkehrende Vorlagen pro Wochentag) ----------

export function listenTemplates(cb) {
  return onSnapshot(userCol("templates"), (snap) => {
    cb(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
  });
}

export function addTemplate(data) {
  return addDoc(userCol("templates"), { ...data, createdAt: serverTimestamp() });
}

export function updateTemplate(id, data) {
  return updateDoc(doc(userCol("templates"), id), data);
}

export function deleteTemplate(id) {
  return deleteDoc(doc(userCol("templates"), id));
}

// ---------- Day extras (einmalige Zusätze für ein bestimmtes Datum) ----------

export function listenExtrasRange(fromKey, toKey, cb) {
  const q = query(
    userCol("dayExtras"),
    where("date", ">=", fromKey),
    where("date", "<=", toKey)
  );
  return onSnapshot(q, (snap) => {
    cb(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
  });
}

export function addExtra(data) {
  return addDoc(userCol("dayExtras"), { ...data, createdAt: serverTimestamp() });
}

export function updateExtra(id, data) {
  return updateDoc(doc(userCol("dayExtras"), id), data);
}

export function deleteExtra(id) {
  return deleteDoc(doc(userCol("dayExtras"), id));
}

// ---------- Entries (Status je Tag/Aufgabe: erledigt, Ist-Zeit, verpasst) ----------

export function listenEntriesRange(fromKey, toKey, cb) {
  const q = query(
    userCol("entries"),
    where("date", ">=", fromKey),
    where("date", "<=", toKey)
  );
  return onSnapshot(q, (snap) => {
    cb(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
  });
}

export function setEntry(entryId, data) {
  return setDoc(
    doc(userCol("entries"), entryId),
    { ...data, updatedAt: serverTimestamp() },
    { merge: true }
  );
}

// ---------- Termine (freie Einträge, abhakbar, markierbar) ----------

export function listenAppointmentsRange(fromKey, toKey, cb) {
  const q = query(
    userCol("appointments"),
    where("date", ">=", fromKey),
    where("date", "<=", toKey)
  );
  return onSnapshot(q, (snap) => {
    cb(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
  });
}

export function addAppointment(data) {
  return addDoc(userCol("appointments"), { ...data, createdAt: serverTimestamp() });
}

export function updateAppointment(id, data) {
  return updateDoc(doc(userCol("appointments"), id), data);
}

export function deleteAppointment(id) {
  return deleteDoc(doc(userCol("appointments"), id));
}
