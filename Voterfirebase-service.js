// =====================================
// FIREBASE SERVICE & REALTIME DATABASE
// =====================================

import { initializeApp } from "https://www.gstatic.com/firebasejs/12.19.0/firebase-app.js";
import {
  getDatabase,
  ref,
  get,
  update,
  onValue,
  serverTimestamp
} from "https://www.gstatic.com/firebasejs/12.19.0/firebase-database.js";

const firebaseConfig = {
  apiKey: "AIzaSyBsbhH9D-EHAkRu8_MHA8c46uIJvXtkvTs",
  authDomain: "form-359da.firebaseapp.com",
  databaseURL: "https://form-359da-default-rtdb.firebaseio.com",
  projectId: "form-359da",
  storageBucket: "form-359da.firebasestorage.app",
  messagingSenderId: "214530619278",
  appId: "1:214530619278:web:e25beac9d2c023443c96df"
};

const app = initializeApp(firebaseConfig);
const db = getDatabase(app);

let DB_PATH = "voter_directory_records/Sampathnagaram";

export function setFirebaseVillagePath(newPath) {
  DB_PATH = newPath;
}

function parseSnapshotData(rawData) {
  const data = rawData || {};
  const verificationData = {};
  const wardVoteData = {};
  const sarpanchVoteData = {};
  const moneyGivenData = {};

  Object.entries(data).forEach(([voterKey, record]) => {
    if (record && typeof record === "object") {
      if (record.isVerified === true) verificationData[voterKey] = true;
      if (record.isMyWardVote === true || record.isMyParty === true) {
        wardVoteData[voterKey] = true;
      }
      if (record.isMySarpanchVote === true) sarpanchVoteData[voterKey] = true;
      if (record.isMoneyGiven === true) moneyGivenData[voterKey] = true;
    }
  });

  return { verificationData, wardVoteData, sarpanchVoteData, moneyGivenData };
}

export function setupFirebaseListener(onDataUpdated) {
  const recordsRef = ref(db, DB_PATH);

  const unsubscribe = onValue(
    recordsRef,
    snapshot => {
      const parsed = parseSnapshotData(snapshot.val());
      onDataUpdated(parsed);
    },
    error => {
      console.error("Firebase Realtime Database read error:", error);
    }
  );

  return unsubscribe;
}

export async function fetchInitialFirebaseData() {
  try {
    const snapshot = await get(ref(db, DB_PATH));
    if (snapshot.exists()) {
      return parseSnapshotData(snapshot.val());
    }
  } catch (error) {
    console.error("Error fetching initial Firebase data:", error);
  }
  return {
    verificationData: {},
    wardVoteData: {},
    sarpanchVoteData: {},
    moneyGivenData: {}
  };
}

export async function saveVoterField(voterKey, fieldName, value) {
  try {
    const voterRef = ref(db, `${DB_PATH}/${voterKey}`);
    await update(voterRef, {
      [fieldName]: value === true,
      updatedAt: serverTimestamp()
    });
  } catch (error) {
    console.error(`Error updating ${fieldName} in Realtime Database:`, error);
    alert("Failed to sync change to Firebase. Check your internet connection.");
  }
}
