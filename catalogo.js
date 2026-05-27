import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";

import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signInWithRedirect,
  getRedirectResult,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  updateProfile,
  onAuthStateChanged,
  signOut,
  sendPasswordResetEmail,
  setPersistence,
  browserLocalPersistence
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";

import {
  getFirestore,
  collection,
  getDocs
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

/* =========================
   FIREBASE CONFIG
========================= */

const firebaseConfig = {
  apiKey: "AIzaSyCuobgykszGdzB-qU86hTTR-ckuuGfmhhw",
  authDomain: "rojas-inmobiliaria.firebaseapp.com",
  projectId: "rojas-inmobiliaria",
  storageBucket: "rojas-inmobiliaria.firebasestorage.app",
  messagingSenderId: "864650191478",
  appId: "1:864650191478:web:c906d93ffbe3845b4c3557",
  measurementId: "G-440FC01RRL"
};

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app, "default");

const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({
  prompt: "select_account"
});

const NOMBRE_COLECCION_PROPIEDADES = "propiedades";

let properties = [];
let propiedadesCargadasParaUid = null;

setPersistence(auth, browserLocalPersistence).catch((error) => {
  console.error("Error configurando persistencia:", error);
});

/* =========================
   HELPERS GENERALES
========================= */

function $(id) {
  return document.getElementById(id);
}

function getFirstValid(...values) {
  return values.find(value => value !== undefined && value !== null && value !== "") ?? "";
}

function normalizarTexto(valor) {
  return String(valor || "")
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

function textoBonito(texto) {
  if (!texto) return "";

  return String(texto)
    .replaceAll("_", " ")
    .replaceAll("-", " ")
    .replace(/\b\w/g, letra => letra.toUpperCase());
}

function escapeHTML(texto) {
  if (texto === null || texto === undefined) return "";

  return String(texto)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function valorArray(valor) {
  if (Array.isArray(valor)) return valor;
  if (!valor) return [];
  return [valor];
}

function obtenerTipo(propiedad) {
  return getFirstValid(
    propiedad.tipo,
    propiedad.tipoPropiedad,
    propiedad.propiedad,
    propiedad.categoria
  );
}

function obtenerSubtipo(propiedad) {
  return getFirstValid(
    propiedad.subtipo,
    propiedad.subTipo,
    propiedad.subtipoPropiedad
  );
}

function obtenerOperacion(propiedad) {
  return getFirstValid(
    propiedad.operacion,
    propiedad["operación"],
    propiedad.tipoOperacion
  );
}

function obtenerTitulo(propiedad) {
  const tipo = textoBonito(obtenerTipo(propiedad));
  const operacion = textoBonito(obtenerOperacion(propiedad));

  return getFirstValid(
    propiedad.titulo,
    propiedad.nombre,
    propiedad.nombrePropiedad,
    [tipo, operacion].filter(Boolean).join(" en "),
    "Propiedad"
  );
}

function normalizarNumero(valor) {
  if (valor === null || valor === undefined || valor === "") return null;
  if (typeof valor === "number") return Number.isFinite(valor) ? valor : null;

  const limpio = String(valor)
    .replace(/[^\d,.-]/g, "")
    .trim();

  if (!limpio) return null;

  let numero;

  if (limpio.includes(",")) {
    numero = Number(limpio.replaceAll(".", "").replace(",", "."));
  } else if (/^\d{1,3}(\.\d{3})+$/.test(limpio)) {
    numero = Number(limpio.replaceAll(".", ""));
  } else {
    numero = Number(limpio);
  }

  return Number.isFinite(numero) ? numero : null;
}

function formatearPrecio(propiedad) {
  const precio = propiedad.precio;

  const moneda = getFirstValid(
    precio?.moneda,
    propiedad.moneda,
    propiedad.precioMoneda,
    propiedad.currency
  );

  const valorOriginal = getFirstValid(
    precio?.valor,
    precio?.monto,
    precio,
    propiedad.valor,
    propiedad.monto,
    propiedad.precioValor,
    propiedad.price
  );

  if (valorOriginal === "" || valorOriginal === null || valorOriginal === undefined) {
    return "Consultar";
  }

  const numero = normalizarNumero(valorOriginal);
  const valorFormateado = numero !== null
    ? numero.toLocaleString("es-AR")
    : String(valorOriginal);

  const monedaNormalizada = String(moneda || "").toUpperCase();

  if (monedaNormalizada === "USD" || monedaNormalizada === "U$S") return `U$S ${valorFormateado}`;
  if (monedaNormalizada === "ARS" || monedaNormalizada === "$") return `$ ${valorFormateado}`;
  if (monedaNormalizada) return `${moneda} ${valorFormateado}`;

  return valorFormateado;
}

function obtenerUbicacion(propiedad) {
  const direccion = propiedad.direccion || propiedad.ubicacion || {};

  if (typeof direccion === "string") return direccion;

  const calle = getFirstValid(direccion.calle, propiedad.calle);
  const altura = getFirstValid(direccion.altura, propiedad.altura);
  const barrio = getFirstValid(direccion.barrio, propiedad.barrio, propiedad.zona);
  const ciudad = getFirstValid(direccion.ciudad, direccion.localidad, propiedad.ciudad, propiedad.localidad);
  const provincia = getFirstValid(direccion.provincia, propiedad.provincia);

  const calleCompleta = [calle, altura].filter(Boolean).join(" ");

  return [calleCompleta, barrio, ciudad, provincia]
    .filter(Boolean)
    .join(", ") || "Ubicación a consultar";
}

function obtenerDatosPrincipales(propiedad) {
  return propiedad.datosPrincipales || propiedad.detalles || propiedad.caracteristicasPrincipales || {};
}

function obtenerDetallesConIconos(propiedad) {
  const datos = obtenerDatosPrincipales(propiedad);
  const detalles = [];

  const dormitorios = getFirstValid(datos.dormitorios, datos.habitaciones, propiedad.dormitorios, propiedad.habitaciones);
  const banos = getFirstValid(datos.banos, datos.baños, datos.bathrooms, propiedad.banos, propiedad.baños);
  const ambientes = getFirstValid(datos.ambientes, propiedad.ambientes);
  const superficieTotal = getFirstValid(datos.superficieTotal, datos.superficie, propiedad.superficieTotal, propiedad.superficie);
  const cocheras = getFirstValid(datos.cocheras, datos.garages, propiedad.cocheras, propiedad.garages);

  if (dormitorios) detalles.push({ icono: "bi-door-open", texto: `${dormitorios} dorm.` });
  if (banos) detalles.push({ icono: "bi-droplet", texto: `${banos} baños` });
  if (ambientes) detalles.push({ icono: "bi-grid", texto: `${ambientes} amb.` });
  if (superficieTotal) detalles.push({ icono: "bi-arrows-fullscreen", texto: `${superficieTotal} m²` });
  if (cocheras) detalles.push({ icono: "bi-car-front", texto: `${cocheras} coch.` });

  const facilidades = valorArray(propiedad.facilidades).map(normalizarTexto);
  const extras = valorArray(propiedad.extras).map(normalizarTexto);

  if (facilidades.includes("pileta") || extras.includes("pileta")) {
    detalles.push({ icono: "bi-water", texto: "Pileta" });
  }

  if (facilidades.includes("parrilla") || extras.includes("parrilla")) {
    detalles.push({ icono: "bi-fire", texto: "Parrilla" });
  }

  if (extras.includes("quincho") || facilidades.includes("quincho")) {
    detalles.push({ icono: "bi-house-heart", texto: "Quincho" });
  }

  return detalles.slice(0, 6);
}

function obtenerImagenPortada(propiedad) {
  const directa = getFirstValid(
    propiedad.imagenPortada,
    propiedad.portada,
    propiedad.fotoPortada,
    propiedad.imagen,
    propiedad.foto
  );

  if (directa) return directa;

  const posiblesArrays = [
    propiedad.fotos,
    propiedad.imagenes,
    propiedad.images,
    propiedad.galeria
  ].filter(Array.isArray);

  for (const array of posiblesArrays) {
    if (!array.length) continue;

    const primera = array[0];

    if (typeof primera === "string") return primera;

    const url = getFirstValid(
      primera?.url,
      primera?.src,
      primera?.downloadURL,
      primera?.imagen,
      primera?.foto
    );

    if (url) return url;
  }

  return "";
}

function fechaToMillis(valor) {
  if (!valor) return 0;
  if (typeof valor.toMillis === "function") return valor.toMillis();
  if (typeof valor.seconds === "number") return valor.seconds * 1000;

  const fecha = new Date(valor).getTime();
  return Number.isFinite(fecha) ? fecha : 0;
}

function obtenerFechaOrden(propiedad) {
  return fechaToMillis(getFirstValid(
    propiedad.fechaActualizacion,
    propiedad.actualizadoEn,
    propiedad.updatedAt,
    propiedad.fechaCreacion,
    propiedad.creadoEn,
    propiedad.createdAt
  ));
}

function propiedadVisible(propiedad) {
  /*
    Por ahora mostramos todas las propiedades cargadas desde el admin.
    Solo ocultamos si está explícitamente eliminada.
  */

  if (propiedad.eliminada === true) return false;
  if (propiedad.deleted === true) return false;

  const estado = normalizarTexto(propiedad.estado);

  if (
    estado === "eliminada" ||
    estado === "eliminado" ||
    estado === "deleted"
  ) {
    return false;
  }

  return true;
}

function traducirErrorFirebase(error) {
  const code = error?.code || "";

  const mensajes = {
    "auth/invalid-email": "El email no tiene un formato válido.",
    "auth/user-not-found": "No existe una cuenta con ese email.",
    "auth/wrong-password": "La contraseña es incorrecta.",
    "auth/invalid-credential": "Email o contraseña incorrectos.",
    "auth/email-already-in-use": "Ya existe una cuenta con ese email.",
    "auth/weak-password": "La contraseña debe tener al menos 6 caracteres.",
    "auth/popup-closed-by-user": "Cerraste la ventana de Google antes de terminar.",
    "auth/popup-blocked": "El navegador bloqueó la ventana emergente de Google.",
    "permission-denied": "No tenés permisos para leer las propiedades. Revisá las reglas de Firestore."
  };

  return mensajes[code] || error?.message || "Ocurrió un error inesperado.";
}

/* =========================
   MODALES / UI
========================= */

function abrirModal(idModal) {
  const modalElement = $(idModal);

  if (!modalElement || !window.bootstrap) {
    console.error("No se encontró el modal o Bootstrap no está cargado:", idModal);
    return;
  }

  closeUserDropdown();
  bootstrap.Modal.getOrCreateInstance(modalElement).show();
}

function closeModal(idModal) {
  const modalElement = $(idModal);
  if (!modalElement || !window.bootstrap) return;

  bootstrap.Modal.getOrCreateInstance(modalElement).hide();
}

function cerrarTodosLosModales() {
  closeModal("loginModal");
  closeModal("registerModal");

  document.querySelectorAll(".modal-backdrop").forEach(backdrop => backdrop.remove());
  document.body.classList.remove("modal-open");
  document.body.style.removeProperty("overflow");
  document.body.style.removeProperty("padding-right");
}

function closeUserDropdown() {
  const dropdownBtn = $("userDropdownBtn");
  if (!dropdownBtn || !window.bootstrap) return;

  const dropdownInstance = bootstrap.Dropdown.getInstance(dropdownBtn);
  if (dropdownInstance) dropdownInstance.hide();
}

function mostrarCatalogoBloqueado() {
  $("catalogoContent")?.classList.remove("auth-pending");
  $("catalogoContent")?.classList.add("locked");
  $("accessOverlay")?.classList.add("show");
}

function mostrarCatalogoDesbloqueado() {
  $("catalogoContent")?.classList.remove("auth-pending");
  $("catalogoContent")?.classList.remove("locked");
  $("accessOverlay")?.classList.remove("show");
}

function actualizarHeaderUsuario(user) {
  const welcomeMessage = $("welcomeMessage");
  const userDisplayName = $("userDisplayName");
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

function unlockCatalog(user) {
  actualizarHeaderUsuario(user);
  mostrarCatalogoDesbloqueado();
  cerrarTodosLosModales();
  closeUserDropdown();

  if (propiedadesCargadasParaUid !== user.uid) {
    propiedadesCargadasParaUid = user.uid;
    cargarPropiedadesDesdeFirebase();
  }
}

function lockCatalog() {
  properties = [];
  propiedadesCargadasParaUid = null;

  actualizarHeaderUsuario(null);
  mostrarCatalogoBloqueado();
  closeUserDropdown();

  const container = $("propertiesContainer");
  if (container) {
    container.innerHTML = `
      <div class="col-12">
        <div class="catalogo-empty">Iniciá sesión para ver las propiedades.</div>
      </div>
    `;
  }
}

/* =========================
   FIRESTORE
========================= */

async function obtenerPropiedadesDesdeFirestore() {
  const snapshot = await getDocs(collection(db, NOMBRE_COLECCION_PROPIEDADES));

  return snapshot.docs.map(docSnap => ({
    id: docSnap.id,
    ...docSnap.data()
  }));
}

async function cargarPropiedadesDesdeFirebase() {
  const container = $("propertiesContainer");

  if (!container) {
    console.error("No existe #propertiesContainer");
    return;
  }

  container.innerHTML = `
    <div class="col-12">
      <div class="catalogo-empty">Cargando propiedades...</div>
    </div>
  `;

  try {
    const resultado = await obtenerPropiedadesDesdeFirestore();

    console.log("TODAS las propiedades leídas desde Firestore:", resultado);

    properties = resultado
      .filter(propiedadVisible)
      .sort((a, b) => obtenerFechaOrden(b) - obtenerFechaOrden(a));

    console.log("Propiedades que se van a mostrar:", properties);

    renderProperties(properties);

  } catch (error) {
    console.error("Error al cargar propiedades:", error);

    container.innerHTML = `
      <div class="col-12">
        <div class="catalogo-empty">
          No se pudieron cargar las propiedades.<br>
          <small>${escapeHTML(traducirErrorFirebase(error))}</small>
        </div>
      </div>
    `;
  }
}

/* =========================
   RENDER CARDS
========================= */

function renderProperties(list) {
  const container = $("propertiesContainer");
  if (!container) return;

  container.innerHTML = "";

  if (!list.length) {
    container.innerHTML = `
      <div class="col-12">
        <div class="catalogo-empty">No hay propiedades para mostrar.</div>
      </div>
    `;
    return;
  }

  list.forEach(property => {
    const card = document.createElement("div");
    card.className = "col-md-6 col-lg-4";

    const detalles = obtenerDetallesConIconos(property)
      .map(detalle => `
        <span class="property-chip">
          <i class="bi ${detalle.icono}"></i>
          ${escapeHTML(detalle.texto)}
        </span>
      `)
      .join("");

    const titulo = obtenerTitulo(property);
    const operacion = textoBonito(obtenerOperacion(property));
    const isReserved = Boolean(property.reservado || property.reserved || property.reservado === 'true');
    const imagenPortada = obtenerImagenPortada(property);

    const imagen = imagenPortada
      ? `
        <img
          src="${escapeHTML(imagenPortada)}"
          alt="${escapeHTML(titulo)}"
          loading="lazy"
        >
      `
      : `
        <div class="property-image-placeholder">
          <i class="bi bi-house-door-fill"></i>
          <strong>Rojas Aubone</strong>
        </div>
      `;

    card.innerHTML = `
      <article class="property-card" data-id="${escapeHTML(property.id)}">
        <div class="property-image">
          ${imagen}

          ${operacion ? `
            <span class="property-badge">
              ${escapeHTML(operacion)}
            </span>
          ` : ""}
        </div>

        <div class="property-body">
          <h3 class="property-title">
            ${escapeHTML(titulo)}
          </h3>

          <div class="property-price-row">
            <div class="property-price">
              ${escapeHTML(formatearPrecio(property))}
            </div>
            ${isReserved ? `
              <span class="property-reserved-badge">Reservado</span>
            ` : ""}
          </div>

          <div class="property-location">
            <i class="bi bi-geo-alt-fill"></i>
            ${escapeHTML(obtenerUbicacion(property))}
          </div>

          <div class="property-details">
            ${detalles}
          </div>

          <div class="property-footer">
            <span class="agency">ROJAS AUBONE</span>
            <span class="view-more">Ver detalle <i class="bi bi-arrow-right"></i></span>
          </div>
        </div>
      </article>
    `;

    card.querySelector(".property-card")?.addEventListener("click", () => {
      window.location.href = `detalle-propiedad.html?id=${encodeURIComponent(property.id)}`;
    });

    container.appendChild(card);
  });
}

/* =========================
   FILTROS
========================= */

function applyFilters() {
  const searchValue = normalizarTexto($("searchInput")?.value || "");
  const typeValue = normalizarTexto($("typeFilter")?.value || "todos");
  const operationValue = normalizarTexto($("operationFilter")?.value || "todos");

  const filtered = properties.filter(property => {
    const detalles = obtenerDetallesConIconos(property).map(d => d.texto).join(" ");
    const tipo = obtenerTipo(property);
    const subtipo = obtenerSubtipo(property);
    const operacion = obtenerOperacion(property);

    const text = normalizarTexto(`
      ${obtenerTitulo(property)}
      ${tipo}
      ${subtipo}
      ${operacion}
      ${formatearPrecio(property)}
      ${obtenerUbicacion(property)}
      ${property.descripcion || ""}
      ${detalles}
      ${valorArray(property.caracteristicas).join(" ")}
      ${valorArray(property.servicios).join(" ")}
      ${valorArray(property.extras).join(" ")}
      ${valorArray(property.facilidades).join(" ")}
    `);

    const matchesSearch = !searchValue || text.includes(searchValue);
    const matchesType = typeValue === "todos" || normalizarTexto(tipo) === typeValue || normalizarTexto(subtipo) === typeValue;
    const matchesOperation = operationValue === "todos" || normalizarTexto(operacion) === operationValue;

    return matchesSearch && matchesType && matchesOperation;
  });

  renderProperties(filtered);
}

/* =========================
   AUTH
========================= */

async function loginConGoogle() {
  try {
    const result = await signInWithPopup(auth, googleProvider);
    if (result?.user) unlockCatalog(result.user);
  } catch (error) {
    console.error("Error con popup de Google:", error);

    if (error?.code === "auth/popup-blocked") {
      try {
        await signInWithRedirect(auth, googleProvider);
        return;
      } catch (redirectError) {
        console.error("Error con redirect de Google:", redirectError);
        alert("Error con Google: " + traducirErrorFirebase(redirectError));
        return;
      }
    }

    alert("Error con Google: " + traducirErrorFirebase(error));
  }
}

function inicializarEventos() {
  $("openRegisterModalBtn")?.addEventListener("click", () => abrirModal("registerModal"));
  $("openLoginModalBtn")?.addEventListener("click", () => abrirModal("loginModal"));

  $("goToRegisterModal")?.addEventListener("click", (e) => {
    e.preventDefault();
    closeModal("loginModal");
    setTimeout(() => abrirModal("registerModal"), 250);
  });

  $("goToLoginModal")?.addEventListener("click", (e) => {
    e.preventDefault();
    closeModal("registerModal");
    setTimeout(() => abrirModal("loginModal"), 250);
  });

  $("searchInput")?.addEventListener("input", applyFilters);
  $("typeFilter")?.addEventListener("change", applyFilters);
  $("operationFilter")?.addEventListener("change", applyFilters);

  $("googleLoginBtn")?.addEventListener("click", loginConGoogle);
  $("googleRegisterBtn")?.addEventListener("click", loginConGoogle);

  $("loginForm")?.addEventListener("submit", async (e) => {
    e.preventDefault();

    const email = $("loginEmail")?.value.trim();
    const password = $("loginPassword")?.value;

    if (!email || !password) {
      alert("Completá email y contraseña.");
      return;
    }

    try {
      const result = await signInWithEmailAndPassword(auth, email, password);
      $("loginForm")?.reset();
      unlockCatalog(result.user);
    } catch (error) {
      console.error(error);
      alert("Error al iniciar sesión: " + traducirErrorFirebase(error));
    }
  });

  $("registerForm")?.addEventListener("submit", async (e) => {
    e.preventDefault();

    const firstName = $("registerFirstName")?.value.trim();
    const lastName = $("registerLastName")?.value.trim();
    const email = $("registerEmail")?.value.trim();
    const password = $("registerPassword")?.value;
    const passwordRepeat = $("registerPasswordRepeat")?.value;

    if (!firstName || !lastName || !email || !password || !passwordRepeat) {
      alert("Completá todos los campos.");
      return;
    }

    if (password !== passwordRepeat) {
      alert("Las contraseñas no coinciden.");
      return;
    }

    if (password.length < 6) {
      alert("La contraseña debe tener al menos 6 caracteres.");
      return;
    }

    try {
      const result = await createUserWithEmailAndPassword(auth, email, password);

      await updateProfile(result.user, {
        displayName: `${firstName} ${lastName}`
      });

      $("registerForm")?.reset();
      unlockCatalog(result.user);
      alert("Cuenta creada correctamente.");
    } catch (error) {
      console.error(error);
      alert("Error al registrar: " + traducirErrorFirebase(error));
    }
  });

  $("resetPasswordBtn")?.addEventListener("click", async (e) => {
    e.preventDefault();

    const email = $("loginEmail")?.value.trim();

    if (!email) {
      alert("Escribí tu email primero.");
      return;
    }

    try {
      await sendPasswordResetEmail(auth, email);
      alert("Te enviamos un correo para restablecer tu contraseña.");
    } catch (error) {
      console.error(error);
      alert("No se pudo enviar el correo: " + traducirErrorFirebase(error));
    }
  });

  $("logoutBtn")?.addEventListener("click", async () => {
    try {
      await signOut(auth);
      lockCatalog();
    } catch (error) {
      console.error(error);
      alert("No se pudo cerrar sesión: " + traducirErrorFirebase(error));
    }
  });
}

window.addEventListener("DOMContentLoaded", () => {
  inicializarEventos();

  getRedirectResult(auth).catch((error) => {
    console.error("Error en redirect de Google:", error);
    alert("Error con Google: " + traducirErrorFirebase(error));
  });

  onAuthStateChanged(auth, (user) => {
    if (user) {
      unlockCatalog(user);
    } else {
      lockCatalog();
    }
  });
});
