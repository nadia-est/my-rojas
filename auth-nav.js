import { initializeApp, getApp, getApps } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";

import {
  getAuth,
  onAuthStateChanged,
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

const ADMIN_EMAILS = [
  "nadiaoviedo577@gmail.com"
].map(email => email.toLowerCase());

const app = getApps().length ? getApp() : initializeApp(firebaseConfig);
const auth = getAuth(app);

setPersistence(auth, browserLocalPersistence).catch((error) => {
  console.error("Error configurando persistencia:", error);
});

function userIsAdmin(user) {
  const email = (user?.email || "").toLowerCase();
  return ADMIN_EMAILS.includes(email);
}

function removeAdminLinks() {
  document.querySelectorAll("[data-admin-nav-item]").forEach(item => item.remove());
}

function addAdminLinkIfNeeded(user) {
  removeAdminLinks();

  if (!userIsAdmin(user)) return;

  const navList = document.querySelector(".custom-nav-links");
  if (!navList) return;

  const item = document.createElement("li");
  item.className = "nav-item";
  item.dataset.adminNavItem = "true";

  const link = document.createElement("a");
  link.className = "nav-link";
  link.href = "admin.html";
  link.textContent = "Admin";

  if (window.location.pathname.endsWith("admin.html")) {
    link.classList.add("active");
  }

  item.appendChild(link);
  navList.appendChild(item);
}

window.addEventListener("DOMContentLoaded", () => {
  removeAdminLinks();

  onAuthStateChanged(auth, (user) => {
    addAdminLinkIfNeeded(user);
  });
});
