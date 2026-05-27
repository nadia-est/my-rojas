import { initializeApp, getApp, getApps } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";

import {
  getAuth,
  onAuthStateChanged,
  signOut,
  setPersistence,
  browserLocalPersistence
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";

const firebaseConfig = {
  apiKey: "AIzaSyCuobgykszGdzB-qU86hTTR-ckuuGfmhhw",
  authDomain: "rojas-inmobiliaria.firebaseapp.com",
  projectId: "rojas-inmobiliaria",
  storageBucket: "rojas-inmobiliaria.firebasestorage.app",
  messagingSenderId: "864650191478",
  appId: "1:864650191478:web:c906d93ffbe3845b4c3557",
  measurementId: "G-440FC01RRL"
};

const app = getApps().length ? getApp() : initializeApp(firebaseConfig);
const auth = getAuth(app);

setPersistence(auth, browserLocalPersistence).catch((error) => {
  console.error("Error configurando persistencia:", error);
});

function closeUserDropdown() {
  const dropdownBtn = document.getElementById("userDropdownBtn");
  const dropdownMenu = document.getElementById("userDropdownMenu");

  if (dropdownBtn && window.bootstrap) {
    window.bootstrap.Dropdown.getOrCreateInstance(dropdownBtn).hide();
    return;
  }

  dropdownBtn?.setAttribute("aria-expanded", "false");
  dropdownMenu?.classList.remove("show");
}

function openUserDropdown() {
  const dropdownBtn = document.getElementById("userDropdownBtn");
  const dropdownMenu = document.getElementById("userDropdownMenu");

  dropdownBtn?.setAttribute("aria-expanded", "true");
  dropdownMenu?.classList.add("show");
}

function toggleUserDropdown() {
  const dropdownMenu = document.getElementById("userDropdownMenu");

  if (dropdownMenu?.classList.contains("show")) {
    closeUserDropdown();
  } else {
    openUserDropdown();
  }
}

function bindDropdownToggle() {
  const dropdownBtn = document.getElementById("userDropdownBtn");
  const dropdownMenu = document.getElementById("userDropdownMenu");

  if (!dropdownBtn || !dropdownMenu || dropdownBtn.dataset.accountDropdownBound) return;

  dropdownBtn.dataset.accountDropdownBound = "true";

  if (window.bootstrap) {
    window.bootstrap.Dropdown.getOrCreateInstance(dropdownBtn);
    return;
  }

  dropdownBtn.addEventListener("click", (event) => {
    event.preventDefault();
    event.stopPropagation();
    toggleUserDropdown();
  });

  dropdownMenu.addEventListener("click", (event) => {
    event.stopPropagation();
  });

  document.addEventListener("click", closeUserDropdown);
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") closeUserDropdown();
  });
}

function updateAccountMenu(user) {
  const welcomeMessage = document.getElementById("welcomeMessage");
  const userDisplayName = document.getElementById("userDisplayName");
  const guestOptions = document.querySelectorAll(".guest-option");
  const userOptions = document.querySelectorAll(".user-option");

  if (user) {
    const name = user.displayName || user.email || "Usuario";

    guestOptions.forEach(option => option.classList.add("d-none"));
    userOptions.forEach(option => option.classList.remove("d-none"));

    if (welcomeMessage) {
      welcomeMessage.style.display = "inline";
      welcomeMessage.textContent = `Bienvenido ${name}`;
    }

    if (userDisplayName) {
      userDisplayName.textContent = name;
    }

    return;
  }

  guestOptions.forEach(option => option.classList.remove("d-none"));
  userOptions.forEach(option => option.classList.add("d-none"));

  if (welcomeMessage) {
    welcomeMessage.style.display = "none";
    welcomeMessage.textContent = "";
  }

  if (userDisplayName) {
    userDisplayName.textContent = "Usuario";
  }
}

function initAccountMenu() {
  bindDropdownToggle();

  const logoutBtn = document.getElementById("logoutBtn");

  if (logoutBtn && !logoutBtn.dataset.accountMenuBound) {
    logoutBtn.dataset.accountMenuBound = "true";

    logoutBtn.addEventListener("click", async () => {
      try {
        await signOut(auth);
        closeUserDropdown();
      } catch (error) {
        console.error("No se pudo cerrar sesión:", error);
        alert("No se pudo cerrar sesión.");
      }
    });
  }

  onAuthStateChanged(auth, updateAccountMenu);
}

if (document.readyState === "loading") {
  window.addEventListener("DOMContentLoaded", initAccountMenu);
} else {
  initAccountMenu();
}
