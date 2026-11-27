import {
  setupFirebaseListener,
  fetchInitialFirebaseData,
  saveVoterField,
  setFirebaseVillagePath
} from "./Voterfirebase-service.js";

// =====================================
// VILLAGE JSON FILE MAPPING
// =====================================
const VILLAGE_JSON_MAP = {
  "Sampathnagaram": "data/sampathnagaram.json",
  "Pathathungapadu": "data/pathathungapadu.json",
};

const POPUP_FILTER_LABELS = {
  ALL: "All Voters",
  MY_WARD: "My Ward Vote",
  ANOTHER_WARD: "Another Ward Vote",
  MY_SARPANCH: "My Sarpanch Vote",
  ANOTHER_SARPANCH: "Another Sarpanch Vote",
  MONEY_GIVEN: "Money Given",
  MONEY_NOT_GIVEN: "Money Not Given",
  VERIFIED: "Verified",
  PENDING: "Pending"
};

// =====================================
// HTML ELEMENTS
// =====================================

const villageSelect = document.getElementById("villageSelect");
const activeVillageTitle = document.getElementById("activeVillageTitle");
const wardSelect = document.getElementById("wardSelect");
const searchInput = document.getElementById("searchInput");
const clearBtn = document.getElementById("clearBtn");
const voterTable = document.getElementById("voterTable");

const count = document.getElementById("count");
const emptyMessage = document.getElementById("emptyMessage");
const status = document.getElementById("status");

const familyContainer = document.getElementById("familyContainer");
const familyCount = document.getElementById("familyCount");
const wardSurnameCardsContainer = document.getElementById("wardSurnameCardsContainer");

const surnameModalOverlay = document.getElementById("surnameModalOverlay");
const surnameModalTitle = document.getElementById("surnameModalTitle");
const surnameModalSubtitle = document.getElementById("surnameModalSubtitle");
const surnameModalTableBody = document.getElementById("surnameModalTableBody");
const closeSurnameModalBtn = document.getElementById("closeSurnameModalBtn");

const downloadPdfBtn = document.getElementById("downloadPdfBtn");
const downloadVerificationPdfBtn =
  document.getElementById("downloadVerificationPdfBtn");

// =====================================
// STORE DATA
// =====================================

let currentVillage = villageSelect ? villageSelect.value : "Sampathnagaram";
let allWards = {};
let allVoters = [];
let voters = [];

let activeModalWard = null;
let activeModalSurname = null;
let activeModalFilter = "ALL";

let verificationData = {};
let wardVoteData = {};
let sarpanchVoteData = {};
let moneyGivenData = {};
let unsubscribeFirebaseListener = null;

// =====================================
// UNIQUE VOTER IDENTIFICATION & HELPERS
// =====================================

function getVoterKey(voter) {
  const ward = String(voter.ward_number ?? "").trim();
  const voterId = String(voter.voter_id_no ?? "").trim().toUpperCase();
  const voterNo = String(voter.voter_no ?? "").trim();

  let rawKey = "";
  if (voterId) {
    rawKey = "ID_" + voterId;
  } else if (voterNo) {
    rawKey = "WARD_" + ward + "_NO_" + voterNo;
  } else {
    rawKey = [
      "WARD_" + ward,
      "NAME_" + String(voter.voter_name ?? "").trim().toUpperCase(),
      "HOUSE_" + String(voter.house_no ?? "").trim().toUpperCase()
    ].join("_");
  }

  return rawKey.replace(/[^a-zA-Z0-9_\-]/g, "_");
}

function extractSurname(voter) {
  const voterName = String(voter.voter_name || "").trim();
  if (!voterName) return "";
  const parts = voterName.split(/\s+/);
  return parts[parts.length - 1].toUpperCase();
}

function isVerified(voter) {
  return verificationData[getVoterKey(voter)] === true;
}

function isMyWardVote(voter) {
  return wardVoteData[getVoterKey(voter)] === true;
}

function isMySarpanchVote(voter) {
  return sarpanchVoteData[getVoterKey(voter)] === true;
}

function isMoneyGiven(voter) {
  return moneyGivenData[getVoterKey(voter)] === true;
}

function normalizeGender(genderValue) {
  const gender = String(genderValue || "").trim().toLowerCase();
  if (gender === "male" || gender === "m") return "male";
  if (gender === "female" || gender === "f") return "female";
  return "other";
}

function matchesPopupFilter(voter, filterType) {
  switch (filterType) {
    case "MY_WARD":
      return isMyWardVote(voter);
    case "ANOTHER_WARD":
      return !isMyWardVote(voter);
    case "MY_SARPANCH":
      return isMySarpanchVote(voter);
    case "ANOTHER_SARPANCH":
      return !isMySarpanchVote(voter);
    case "MONEY_GIVEN":
      return isMoneyGiven(voter);
    case "MONEY_NOT_GIVEN":
      return !isMoneyGiven(voter);
    case "VERIFIED":
      return isVerified(voter);
    case "PENDING":
      return !isVerified(voter);
    case "ALL":
    default:
      return true;
  }
}

function buildVoterRowHtml(voter, index) {
  const voterKey = getVoterKey(voter);
  const myWardVote = isMyWardVote(voter);
  const mySarpanchVote = isMySarpanchVote(voter);
  const moneyGiven = isMoneyGiven(voter);
  const verified = isVerified(voter);

  return `
    <td>${index + 1}</td>
    <td>${voter.ward_number ?? "-"}</td>
    <td>${voter.voter_no ?? "-"}</td>
    <td>${voter.voter_id_no ?? "-"}</td>
    <td>${voter.voter_name ?? "-"}</td>
    <td>${voter.relation_type ?? "-"}</td>
    <td>${voter.relation_name ?? "-"}</td>
    <td>${voter.age ?? "-"}</td>
    <td>${voter.gender ?? "-"}</td>
    <td>${voter.house_no ?? "-"}</td>
    <td class="no-print">
      <button type="button" class="ward-vote-btn ${myWardVote ? "my-ward-vote" : "another-ward-vote"}" data-action="toggle-ward-vote" data-voter-key="${voterKey}">
        ${myWardVote ? "★ My Ward Vote" : "Another Ward Vote"}
      </button>
    </td>
    <td class="no-print">
      <button type="button" class="sarpanch-vote-btn ${mySarpanchVote ? "my-sarpanch-vote" : "another-sarpanch-vote"}" data-action="toggle-sarpanch-vote" data-voter-key="${voterKey}">
        ${mySarpanchVote ? "★ My Sarpanch Vote" : "Another Sarpanch Vote"}
      </button>
    </td>
    <td class="no-print">
      <button type="button" class="money-btn ${moneyGiven ? "money-given" : "money-not-given"}" data-action="toggle-money" data-voter-key="${voterKey}">
        ${moneyGiven ? "✓ Money Given" : "Money Not Given"}
      </button>
    </td>
    <td class="no-print">
      <button type="button" class="verification-btn ${verified ? "verified" : "pending"}" data-action="toggle-verify" data-voter-key="${voterKey}">
        ${verified ? "✓ Verified" : "Pending"}
      </button>
    </td>
  `;
}

// =====================================
// POPUP MODAL FOR WARD + SURNAME + FILTER
// =====================================

function openSurnamePopup(ward, surname, filterType = "ALL") {
  activeModalWard = String(ward);
  activeModalSurname = String(surname).toUpperCase();
  activeModalFilter = filterType || "ALL";
  renderSurnamePopup();
  surnameModalOverlay?.classList.remove("hidden");
}

function closeSurnamePopup() {
  activeModalWard = null;
  activeModalSurname = null;
  activeModalFilter = "ALL";
  surnameModalOverlay?.classList.add("hidden");
  if (surnameModalTableBody) {
    surnameModalTableBody.innerHTML = "";
  }
}

function renderSurnamePopup() {
  if (!activeModalWard || !activeModalSurname || !surnameModalTableBody) return;

  const filterLabel = POPUP_FILTER_LABELS[activeModalFilter] || "All Voters";

  const matchingVoters = allVoters
    .filter(voter => {
      const voterWard = String(voter.ward_number ?? "Unknown");
      const voterSurname = extractSurname(voter) || "UNKNOWN";
      return (
        voterWard === activeModalWard &&
        voterSurname === activeModalSurname &&
        matchesPopupFilter(voter, activeModalFilter)
      );
    })
    .sort((a, b) =>
      String(a.voter_no || "").localeCompare(String(b.voter_no || ""), undefined, { numeric: true })
    );

  if (surnameModalTitle) {
    surnameModalTitle.textContent = `${activeModalSurname} — Ward ${activeModalWard} (${filterLabel})`;
  }
  if (surnameModalSubtitle) {
    surnameModalSubtitle.textContent = `${currentVillage} • Showing ${matchingVoters.length.toLocaleString("en-IN")} voters (${filterLabel}) for ${activeModalSurname} in Ward ${activeModalWard}`;
  }

  surnameModalTableBody.innerHTML = "";

  if (matchingVoters.length === 0) {
    surnameModalTableBody.innerHTML = `<tr><td colspan="14" style="text-align:center;color:#8491a4;">No voters found for "${filterLabel}" in ${activeModalSurname} (Ward ${activeModalWard}).</td></tr>`;
    return;
  }

  matchingVoters.forEach((voter, index) => {
    const row = document.createElement("tr");
    row.innerHTML = buildVoterRowHtml(voter, index);
    surnameModalTableBody.appendChild(row);
  });
}

// =====================================
// LOAD JSON & INIT FIREBASE BY VILLAGE
// =====================================

async function loadVotersForVillage(villageName) {
  try {
    currentVillage = villageName;
    closeSurnamePopup();
    status.hidden = true;
    count.textContent = "Loading...";
    if (activeVillageTitle) {
      activeVillageTitle.textContent = `${villageName} — Ward Wise Voter Directory`;
    }

    allWards = {};
    allVoters = [];
    voters = [];
    verificationData = {};
    wardVoteData = {};
    sarpanchVoteData = {};
    moneyGivenData = {};
    voterTable.innerHTML = "";

    if (typeof unsubscribeFirebaseListener === "function") {
      unsubscribeFirebaseListener();
      unsubscribeFirebaseListener = null;
    }

    const firebaseNodePath = `voter_directory_records/${villageName}`;
    setFirebaseVillagePath(firebaseNodePath);

    unsubscribeFirebaseListener = setupFirebaseListener(parsed => {
      verificationData = parsed.verificationData;
      wardVoteData = parsed.wardVoteData;
      sarpanchVoteData = parsed.sarpanchVoteData;
      moneyGivenData = parsed.moneyGivenData;
      if (allVoters.length > 0) {
        displayVoters();
        if (activeModalWard && activeModalSurname) {
          renderSurnamePopup();
        }
      }
    });

    const jsonFilePath =
      VILLAGE_JSON_MAP[villageName] || `data/${villageName.toLowerCase()}.json`;

    const [response, initialFirebase] = await Promise.all([
      fetch(jsonFilePath),
      fetchInitialFirebaseData()
    ]);

    verificationData = initialFirebase.verificationData;
    wardVoteData = initialFirebase.wardVoteData;
    sarpanchVoteData = initialFirebase.sarpanchVoteData;
    moneyGivenData = initialFirebase.moneyGivenData;

    if (!response.ok) {
      throw new Error(`Unable to load ${jsonFilePath}`);
    }

    const data = await response.json();
    if (!data || typeof data !== "object" || Array.isArray(data)) {
      throw new Error("Invalid JSON structure");
    }

    allWards = data;
    allVoters = [];

    Object.entries(allWards).forEach(([wardKey, records]) => {
      if (!Array.isArray(records)) return;
      records.forEach(voter => {
        if (!voter || typeof voter !== "object") return;
        allVoters.push({
          ...voter,
          ward_number: voter.ward_number ?? Number(wardKey)
        });
      });
    });

    createWardOptions();
    wardSelect.value = "ALL";
    searchInput.value = "";
    filterRecords();

  } catch (error) {
    console.error(error);
    allWards = {};
    allVoters = [];
    voters = [];
    voterTable.innerHTML = "";
    count.textContent = "0 Records";
    status.hidden = false;
    status.textContent = `Unable to load voter data for ${villageName}. Ensure ${VILLAGE_JSON_MAP[villageName] || "the JSON file"} exists.`;
    emptyMessage.hidden = false;
    emptyMessage.textContent = "Unable to load voter records.";

    updateStatistics([]);
    updateVerificationDashboard([]);
    updateWardVoteDashboard([]);
    updateSarpanchVoteDashboard([]);
    updateMoneyGivenDashboard([]);
    updateWardSurnameCards([]);
    updateFamilyGroups([]);
  }
}

// =====================================
// UI RENDERING & EVENT HANDLERS
// =====================================

function createWardOptions() {
  wardSelect.innerHTML = "";
  const allOption = document.createElement("option");
  allOption.value = "ALL";
  allOption.textContent = "All Wards";
  wardSelect.appendChild(allOption);

  Object.keys(allWards)
    .sort((a, b) => Number(a) - Number(b))
    .forEach(ward => {
      const option = document.createElement("option");
      option.value = ward;
      option.textContent = "Ward " + ward;
      wardSelect.appendChild(option);
    });
}

function filterRecords() {
  const selectedWard = wardSelect.value;
  voters = selectedWard === "ALL"
    ? [...allVoters]
    : allVoters.filter(v => String(v.ward_number) === selectedWard);
  displayVoters();
}

function updateStatistics(records) {
  const total = records.length;
  const male = records.filter(v => normalizeGender(v.gender) === "male").length;
  const female = records.filter(v => normalizeGender(v.gender) === "female").length;

  document.getElementById("totalVoters").textContent = total.toLocaleString("en-IN");
  document.getElementById("maleCount").textContent = male.toLocaleString("en-IN");
  document.getElementById("femaleCount").textContent = female.toLocaleString("en-IN");
}

function updateVerificationDashboard(records) {
  const total = records.length;
  let verified = 0, maleTotal = 0, maleVerified = 0, femaleTotal = 0, femaleVerified = 0;

  records.forEach(voter => {
    const gender = normalizeGender(voter.gender);
    const isVer = isVerified(voter);
    if (isVer) verified++;
    if (gender === "male") {
      maleTotal++;
      if (isVer) maleVerified++;
    } else if (gender === "female") {
      femaleTotal++;
      if (isVer) femaleVerified++;
    }
  });

  const pending = total - verified;
  const percentage = total > 0 ? (verified / total) * 100 : 0;

  document.getElementById("verifiedCount").textContent = verified.toLocaleString("en-IN");
  document.getElementById("pendingCount").textContent = pending.toLocaleString("en-IN");
  document.getElementById("verificationPercentage").textContent = percentage.toFixed(1) + "%";
  document.getElementById("verificationProgress").style.width = percentage + "%";

  document.getElementById("maleVerifiedCount").textContent = `${maleVerified.toLocaleString("en-IN")} / ${maleTotal.toLocaleString("en-IN")}`;
  document.getElementById("malePendingText").textContent = `${(maleTotal - maleVerified).toLocaleString("en-IN")} Pending`;

  document.getElementById("femaleVerifiedCount").textContent = `${femaleVerified.toLocaleString("en-IN")} / ${femaleTotal.toLocaleString("en-IN")}`;
  document.getElementById("femalePendingText").textContent = `${(femaleTotal - femaleVerified).toLocaleString("en-IN")} Pending`;
}

function updateWardVoteDashboard(records) {
  const total = records.length;
  let myTotal = 0, maleTotal = 0, maleMy = 0, femaleTotal = 0, femaleMy = 0;

  records.forEach(voter => {
    const gender = normalizeGender(voter.gender);
    const myVote = isMyWardVote(voter);
    if (myVote) myTotal++;
    if (gender === "male") {
      maleTotal++;
      if (myVote) maleMy++;
    } else if (gender === "female") {
      femaleTotal++;
      if (myVote) femaleMy++;
    }
  });

  const otherTotal = total - myTotal;
  const percentage = total > 0 ? (myTotal / total) * 100 : 0;

  document.getElementById("myWardVoteCount").textContent = myTotal.toLocaleString("en-IN");
  document.getElementById("anotherWardVoteCount").textContent = otherTotal.toLocaleString("en-IN");
  document.getElementById("wardVotePercentage").textContent = percentage.toFixed(1) + "%";
  document.getElementById("wardVoteProgress").style.width = percentage + "%";

  document.getElementById("maleWardVoteCount").textContent = `${maleMy.toLocaleString("en-IN")} / ${maleTotal.toLocaleString("en-IN")}`;
  document.getElementById("maleAnotherWardText").textContent = `${(maleTotal - maleMy).toLocaleString("en-IN")} Another Ward`;

  document.getElementById("femaleWardVoteCount").textContent = `${femaleMy.toLocaleString("en-IN")} / ${femaleTotal.toLocaleString("en-IN")}`;
  document.getElementById("femaleAnotherWardText").textContent = `${(femaleTotal - femaleMy).toLocaleString("en-IN")} Another Ward`;
}

function updateSarpanchVoteDashboard(records) {
  const total = records.length;
  let myTotal = 0, maleTotal = 0, maleMy = 0, femaleTotal = 0, femaleMy = 0;

  records.forEach(voter => {
    const gender = normalizeGender(voter.gender);
    const myVote = isMySarpanchVote(voter);
    if (myVote) myTotal++;
    if (gender === "male") {
      maleTotal++;
      if (myVote) maleMy++;
    } else if (gender === "female") {
      femaleTotal++;
      if (myVote) femaleMy++;
    }
  });

  const otherTotal = total - myTotal;
  const percentage = total > 0 ? (myTotal / total) * 100 : 0;

  document.getElementById("mySarpanchVoteCount").textContent = myTotal.toLocaleString("en-IN");
  document.getElementById("anotherSarpanchVoteCount").textContent = otherTotal.toLocaleString("en-IN");
  document.getElementById("sarpanchVotePercentage").textContent = percentage.toFixed(1) + "%";
  document.getElementById("sarpanchVoteProgress").style.width = percentage + "%";

  document.getElementById("maleSarpanchVoteCount").textContent = `${maleMy.toLocaleString("en-IN")} / ${maleTotal.toLocaleString("en-IN")}`;
  document.getElementById("maleAnotherSarpanchText").textContent = `${(maleTotal - maleMy).toLocaleString("en-IN")} Another Sarpanch`;

  document.getElementById("femaleSarpanchVoteCount").textContent = `${femaleMy.toLocaleString("en-IN")} / ${femaleTotal.toLocaleString("en-IN")}`;
  document.getElementById("femaleAnotherSarpanchText").textContent = `${(femaleTotal - femaleMy).toLocaleString("en-IN")} Another Sarpanch`;
}

function updateMoneyGivenDashboard(records) {
  const total = records.length;
  let givenTotal = 0, maleTotal = 0, maleGiven = 0, femaleTotal = 0, femaleGiven = 0;

  records.forEach(voter => {
    const gender = normalizeGender(voter.gender);
    const given = isMoneyGiven(voter);
    if (given) givenTotal++;
    if (gender === "male") {
      maleTotal++;
      if (given) maleGiven++;
    } else if (gender === "female") {
      femaleTotal++;
      if (given) femaleGiven++;
    }
  });

  const notGivenTotal = total - givenTotal;
  const percentage = total > 0 ? (givenTotal / total) * 100 : 0;

  document.getElementById("moneyGivenCount").textContent = givenTotal.toLocaleString("en-IN");
  document.getElementById("moneyNotGivenCount").textContent = notGivenTotal.toLocaleString("en-IN");
  document.getElementById("moneyGivenPercentage").textContent = percentage.toFixed(1) + "%";
  document.getElementById("moneyGivenProgress").style.width = percentage + "%";

  document.getElementById("maleMoneyGivenCount").textContent = `${maleGiven.toLocaleString("en-IN")} / ${maleTotal.toLocaleString("en-IN")}`;
  document.getElementById("maleMoneyNotGivenText").textContent = `${(maleTotal - maleGiven).toLocaleString("en-IN")} Not Given`;

  document.getElementById("femaleMoneyGivenCount").textContent = `${femaleGiven.toLocaleString("en-IN")} / ${femaleTotal.toLocaleString("en-IN")}`;
  document.getElementById("femaleMoneyNotGivenText").textContent = `${(femaleTotal - femaleGiven).toLocaleString("en-IN")} Not Given`;
}
function updateWardSurnameCards(records) {
  if (!wardSurnameCardsContainer) return;
  wardSurnameCardsContainer.innerHTML = "";

  const wardGroups = {};
  let grandMyWard = 0, grandOtherWard = 0;
  let grandMySarpanch = 0, grandOtherSarpanch = 0;
  let grandMoneyGiven = 0, grandMoneyNotGiven = 0;

  records.forEach(voter => {
    const ward = String(voter.ward_number ?? "Unknown");
    const surname = extractSurname(voter) || "UNKNOWN";
    const verified = isVerified(voter);
    const myWard = isMyWardVote(voter);
    const mySarpanch = isMySarpanchVote(voter);
    const moneyGiven = isMoneyGiven(voter);

    if (myWard) grandMyWard++; else grandOtherWard++;
    if (mySarpanch) grandMySarpanch++; else grandOtherSarpanch++;
    if (moneyGiven) grandMoneyGiven++; else grandMoneyNotGiven++;

    if (!wardGroups[ward]) {
      wardGroups[ward] = { total: 0, surnames: {} };
    }
    wardGroups[ward].total++;

    if (!wardGroups[ward].surnames[surname]) {
      wardGroups[ward].surnames[surname] = {
        total: 0,
        verified: 0,
        myWard: 0,
        otherWard: 0,
        mySarpanch: 0,
        otherSarpanch: 0,
        moneyGiven: 0,
        moneyNotGiven: 0
      };
    }

    const s = wardGroups[ward].surnames[surname];
    s.total++;
    if (verified) s.verified++;
    if (myWard) s.myWard++; else s.otherWard++;
    if (mySarpanch) s.mySarpanch++; else s.otherSarpanch++;
    if (moneyGiven) s.moneyGiven++; else s.moneyNotGiven++;
  });

  document.getElementById("totalMyPartyBadge").textContent = `My Ward Vote: ${grandMyWard.toLocaleString("en-IN")}`;
  document.getElementById("totalOtherPartyBadge").textContent = `Another Ward Vote: ${grandOtherWard.toLocaleString("en-IN")}`;
  document.getElementById("totalMySarpanchBadge").textContent = `My Sarpanch Vote: ${grandMySarpanch.toLocaleString("en-IN")}`;
  document.getElementById("totalOtherSarpanchBadge").textContent = `Another Sarpanch Vote: ${grandOtherSarpanch.toLocaleString("en-IN")}`;
  document.getElementById("totalMoneyGivenBadge").textContent = `Money Given: ${grandMoneyGiven.toLocaleString("en-IN")}`;
  document.getElementById("totalMoneyNotGivenBadge").textContent = `Money Not Given: ${grandMoneyNotGiven.toLocaleString("en-IN")}`;

  const sortedWards = Object.entries(wardGroups).sort((a, b) => Number(a[0]) - Number(b[0]));

  if (sortedWards.length === 0) {
    wardSurnameCardsContainer.innerHTML = `<div class="family-empty">No ward surname records found.</div>`;
    return;
  }

  sortedWards.forEach(([ward, wardData]) => {
    const block = document.createElement("div");
    block.className = "ward-surname-block";

    const sortedSurnames = Object.entries(wardData.surnames)
      .sort((a, b) => b[1].total - a[1].total);

    const cardsHtml = sortedSurnames.map(([surname, s]) => {
      const pending = s.total - s.verified;
      return `
        <div class="surname-summary-card" data-ward="${ward}" data-surname="${surname}">
          <div class="surname-card-top" data-popup-filter="ALL" title="View all ${surname} voters in Ward ${ward}">
            <span class="surname-card-title">${surname}</span>
            <span class="surname-card-total">${s.total.toLocaleString("en-IN")} Voters</span>
          </div>

          <div class="surname-card-btn-grid">
            <button type="button" class="sc-btn sc-btn-my-ward" data-popup-filter="MY_WARD">
              <span>My Ward</span>
              <strong>${s.myWard}</strong>
            </button>

            <button type="button" class="sc-btn sc-btn-other-ward" data-popup-filter="ANOTHER_WARD">
              <span>Another Ward</span>
              <strong>${s.otherWard}</strong>
            </button>

            <button type="button" class="sc-btn sc-btn-my-sarpanch" data-popup-filter="MY_SARPANCH">
              <span>My Sarpanch Vote</span>
              <strong>${s.mySarpanch}</strong>
            </button>

            <button type="button" class="sc-btn sc-btn-other-sarpanch" data-popup-filter="ANOTHER_SARPANCH">
              <span>Another Sarpanch Vote</span>
              <strong>${s.otherSarpanch}</strong>
            </button>

            <button type="button" class="sc-btn sc-btn-money-given" data-popup-filter="MONEY_GIVEN">
              <span>Money Given</span>
              <strong>${s.moneyGiven}</strong>
            </button>

            <button type="button" class="sc-btn sc-btn-money-not-given" data-popup-filter="MONEY_NOT_GIVEN">
              <span>Money Not Given</span>
              <strong>${s.moneyNotGiven}</strong>
            </button>

            <button type="button" class="sc-btn sc-btn-verified" data-popup-filter="VERIFIED">
              <span>Verified</span>
              <strong>${s.verified}</strong>
            </button>

            <button type="button" class="sc-btn sc-btn-pending" data-popup-filter="PENDING">
              <span>Pending</span>
              <strong>${pending}</strong>
            </button>
          </div>

          <button type="button" class="surname-card-cta-btn" data-popup-filter="ALL">
            View all ${surname} voters (${s.total}) →
          </button>
        </div>
      `;
    }).join("");

    block.innerHTML = `
      <div class="ward-surname-header">
        <h3>Ward ${ward}</h3>
        <span>${sortedSurnames.length} Surnames • ${wardData.total.toLocaleString("en-IN")} Total Voters</span>
      </div>
      <div class="surname-cards-grid">${cardsHtml}</div>
    `;

    wardSurnameCardsContainer.appendChild(block);
  });
}

function updateFamilyGroups(records) {
  familyContainer.innerHTML = "";
  const familyMap = {};

  records.forEach(voter => {
    const surname = extractSurname(voter);
    if (!surname) return;

    if (!familyMap[surname]) familyMap[surname] = { male: 0, female: 0, total: 0 };
    const gender = normalizeGender(voter.gender);
    if (gender === "male") familyMap[surname].male++;
    else if (gender === "female") familyMap[surname].female++;
    familyMap[surname].total++;
  });

  const families = Object.entries(familyMap).sort((a, b) => b[1].total - a[1].total);
  familyCount.textContent = families.length.toLocaleString("en-IN") + " Families";

  if (families.length === 0) {
    familyContainer.innerHTML = `<div class="family-empty">No Family Groups Found</div>`;
    return;
  }

  families.forEach(([surname, stats]) => {
    const card = document.createElement("div");
    card.className = "family-card";
    card.innerHTML = `
      <div class="family-name">${surname} Family</div>
      <div class="family-stats">
        <div class="family-item"><span>Male</span><strong class="family-male">${stats.male}</strong></div>
        <div class="family-item"><span>Female</span><strong class="family-female">${stats.female}</strong></div>
      </div>
      <div class="family-total">Total Members : ${stats.total}</div>
    `;
    familyContainer.appendChild(card);
  });
}

function displayVoters() {
  const search = searchInput.value.trim().toLowerCase();
  const filteredVoters = voters
    .filter(voter => {
      const fields = [
        voter.voter_name, voter.voter_no, voter.voter_id_no,
        voter.relation_type, voter.relation_name, voter.house_no,
        voter.gender, voter.age, voter.ward_number
      ];
      return fields.some(val => String(val ?? "").toLowerCase().includes(search));
    })
    .sort((a, b) => String(a.voter_no || "").localeCompare(String(b.voter_no || ""), undefined, { numeric: true }));

  voterTable.innerHTML = "";

  filteredVoters.forEach((voter, index) => {
    const row = document.createElement("tr");
    row.innerHTML = buildVoterRowHtml(voter, index);
    voterTable.appendChild(row);
  });

  updateStatistics(filteredVoters);
  updateVerificationDashboard(filteredVoters);
  updateWardVoteDashboard(filteredVoters);
  updateSarpanchVoteDashboard(filteredVoters);
  updateMoneyGivenDashboard(filteredVoters);
  updateWardSurnameCards(filteredVoters);
  updateFamilyGroups(filteredVoters);

  count.textContent = filteredVoters.length.toLocaleString("en-IN") + " Records";
  document.getElementById("grandTotal").textContent = filteredVoters.length.toLocaleString("en-IN");
  emptyMessage.hidden = filteredVoters.length !== 0;
}

// =====================================
// EVENTS & LISTENERS
// =====================================

wardSurnameCardsContainer?.addEventListener("click", event => {
  const card = event.target.closest(".surname-summary-card");
  if (!card) return;

  const filterEl = event.target.closest("[data-popup-filter]");
  const filterType = filterEl ? filterEl.dataset.popupFilter : "ALL";

  openSurnamePopup(card.dataset.ward, card.dataset.surname, filterType);
});

closeSurnameModalBtn?.addEventListener("click", closeSurnamePopup);

surnameModalOverlay?.addEventListener("click", event => {
  if (event.target === surnameModalOverlay) {
    closeSurnamePopup();
  }
});

function handleToggleClick(event) {
  const button = event.target.closest("button[data-voter-key]");
  if (!button) return;

  const key = button.dataset.voterKey;
  const action = button.dataset.action;
  if (!key) return;

  if (action === "toggle-ward-vote") {
    const newState = !(wardVoteData[key] === true);
    wardVoteData[key] = newState;
    displayVoters();
    if (activeModalWard && activeModalSurname) renderSurnamePopup();
    saveVoterField(key, "isMyWardVote", newState);
  } else if (action === "toggle-sarpanch-vote") {
    const newState = !(sarpanchVoteData[key] === true);
    sarpanchVoteData[key] = newState;
    displayVoters();
    if (activeModalWard && activeModalSurname) renderSurnamePopup();
    saveVoterField(key, "isMySarpanchVote", newState);
  } else if (action === "toggle-money") {
    const newState = !(moneyGivenData[key] === true);
    moneyGivenData[key] = newState;
    displayVoters();
    if (activeModalWard && activeModalSurname) renderSurnamePopup();
    saveVoterField(key, "isMoneyGiven", newState);
  } else if (action === "toggle-verify") {
    const newVerifyState = !(verificationData[key] === true);
    verificationData[key] = newVerifyState;
    displayVoters();
    if (activeModalWard && activeModalSurname) renderSurnamePopup();
    saveVoterField(key, "isVerified", newVerifyState);
  }
}

voterTable.addEventListener("click", handleToggleClick);
surnameModalTableBody?.addEventListener("click", handleToggleClick);

if (villageSelect) {
  villageSelect.addEventListener("change", event => {
    const selectedVillage = event.target.value;
    loadVotersForVillage(selectedVillage);
  });
}

wardSelect.addEventListener("change", () => {
  searchInput.value = "";
  filterRecords();
});

searchInput.addEventListener("input", displayVoters);

clearBtn.addEventListener("click", () => {
  searchInput.value = "";
  displayVoters();
  searchInput.focus();
});

if (downloadPdfBtn) {
  downloadPdfBtn.addEventListener("click", () => {
    const element = document.getElementById("pdfContent");
    const opt = {
      margin: 0.4,
      filename: `${currentVillage}_Voter_Report.pdf`,
      image: { type: "jpeg", quality: 0.98 },
      html2canvas: { scale: 2 },
      jsPDF: { unit: "in", format: "a4", orientation: "landscape" }
    };
    html2pdf().set(opt).from(element).save();
  });
}

if (downloadVerificationPdfBtn) {
  downloadVerificationPdfBtn.addEventListener("click", () => {
    const element = document.getElementById("pdfContent");
    const opt = {
      margin: 0.4,
      filename: `${currentVillage}_Verification_Summary.pdf`,
      image: { type: "jpeg", quality: 0.98 },
      html2canvas: { scale: 2 },
      jsPDF: { unit: "in", format: "a4", orientation: "landscape" }
    };
    html2pdf().set(opt).from(element).save();
  });
}

loadVotersForVillage(currentVillage);
