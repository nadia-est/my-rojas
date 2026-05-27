import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";

import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut,
  onAuthStateChanged,
  setPersistence,
  browserLocalPersistence
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";

import {
  getFirestore,
  collection,
  getDocs,
  doc,
  getDoc,
  addDoc,
  setDoc,
  deleteDoc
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

/*
  IMPORTANTE:
  Uso la misma base que ya te funcionó en catálogo.
*/
const db = getFirestore(app, "default");

const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({
  prompt: "select_account"
});

setPersistence(auth, browserLocalPersistence).catch((error) => {
  console.error("Error configurando persistencia:", error);
});

console.log("Admin JS cargado correctamente");

/* =========================
   CONFIG
========================= */

const NOMBRE_COLECCION_PROPIEDADES = "propiedades";

const ADMIN_EMAILS = [
  "nadiaoviedo577@gmail.com"
].map(email => email.toLowerCase());

const CLOUD_NAME = "dokoiqhr5";
const UPLOAD_PRESET = "rojas_propiedades";
const MAX_FOTOS_ADICIONALES = 44;

/* =========================
   ELEMENTOS HTML
========================= */

const loginSection = document.getElementById("loginSection");
const adminPanel = document.getElementById("adminPanel");
const btnLoginGoogle = document.getElementById("btnLoginGoogle");
const btnLogout = document.getElementById("btnLogout") || document.getElementById("logoutBtn");
const propertyForm = document.getElementById("propertyForm");
const propertyList = document.getElementById("propertyList");
const btnLimpiar = document.getElementById("btnLimpiar");
const btnNuevaPropiedad = document.getElementById("btnNuevaPropiedad");

const fotosAdicionalesInput = document.getElementById("fotosAdicionales");
const fotosAdicionalesInfo = document.getElementById("fotosAdicionalesInfo");
const previewAdicionales = document.getElementById("previewAdicionales");

let editandoId = null;
let portadaActual = "";
let imagenesActuales = [];
let selectedFilesAdicionales = [];
let propiedadesCache = [];

function userIsAdmin(user) {
  const emailUsuario = (user?.email || "").toLowerCase();
  return ADMIN_EMAILS.includes(emailUsuario);
}

function assertCurrentUserIsAdmin() {
  const user = auth.currentUser;

  if (!user || !userIsAdmin(user)) {
    throw new Error("Tu cuenta no está autorizada para administrar propiedades.");
  }

  return user;
}

function isChecked(id) {
  const el = document.getElementById(id);
  return !!(el && el.checked);
}

function setChecked(id, value) {
  const el = document.getElementById(id);
  if (el) el.checked = !!value;
}

/* =========================
   HELPERS GENERALES
========================= */

function $(id) {
  return document.getElementById(id);
}

function valor(id) {
  const element = $(id);
  return element ? element.value.trim() : "";
}

function numero(id) {
  const element = $(id);
  if (!element) return null;

  const value = element.value;
  return value === "" ? null : Number(value);
}

function setValor(id, value) {
  const input = $(id);
  if (input) input.value = value ?? "";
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

function textoBonito(texto) {
  if (!texto) return "";

  return String(texto)
    .replaceAll("_", " ")
    .replaceAll("-", " ")
    .replace(/\b\w/g, letra => letra.toUpperCase());
}

function fechaToMillis(valor) {
  if (!valor) return 0;
  if (typeof valor.toMillis === "function") return valor.toMillis();
  if (typeof valor.seconds === "number") return valor.seconds * 1000;

  const fecha = new Date(valor).getTime();
  return Number.isFinite(fecha) ? fecha : 0;
}

function obtenerFechaOrden(propiedad) {
  return fechaToMillis(
    propiedad.fechaActualizacion ||
    propiedad.actualizadoEn ||
    propiedad.updatedAt ||
    propiedad.fechaCreacion ||
    propiedad.creadoEn ||
    propiedad.createdAt
  );
}

function formatearPrecio(propiedad) {
  const moneda = propiedad.precio?.moneda || propiedad.moneda || "";
  const valorPrecio = propiedad.precio?.valor ?? propiedad.precioValor ?? propiedad.valor ?? "";

  if (valorPrecio === "" || valorPrecio === null || valorPrecio === undefined) {
    return "Consultar";
  }

  const numeroPrecio = Number(valorPrecio);
  const valorFormateado = Number.isFinite(numeroPrecio)
    ? numeroPrecio.toLocaleString("es-AR")
    : String(valorPrecio);

  if (moneda === "USD") return `U$S ${valorFormateado}`;
  if (moneda === "ARS") return `$ ${valorFormateado}`;

  return `${moneda} ${valorFormateado}`.trim();
}

function obtenerUbicacionCorta(propiedad) {
  const direccion = propiedad.direccion || {};

  const partes = [
    direccion.calle,
    direccion.altura,
    direccion.ciudad,
    direccion.provincia
  ].filter(Boolean);

  return partes.join(", ") || "Ubicación sin cargar";
}

function obtenerImagenPortada(propiedad) {
  if (propiedad.imagenPortada) return propiedad.imagenPortada;
  if (propiedad.portada) return propiedad.portada;
  if (propiedad.fotoPortada) return propiedad.fotoPortada;

  if (Array.isArray(propiedad.imagenes) && propiedad.imagenes.length) {
    return typeof propiedad.imagenes[0] === "string"
      ? propiedad.imagenes[0]
      : propiedad.imagenes[0]?.url || "";
  }

  if (Array.isArray(propiedad.fotos) && propiedad.fotos.length) {
    return typeof propiedad.fotos[0] === "string"
      ? propiedad.fotos[0]
      : propiedad.fotos[0]?.url || "";
  }

  return "";
}

function obtenerImagenesActuales(propiedad) {
  if (Array.isArray(propiedad.imagenes)) return propiedad.imagenes;
  if (Array.isArray(propiedad.fotos)) return propiedad.fotos;
  return [];
}

function actualizarTextoBotonGuardar() {
  const submitBtn = propertyForm?.querySelector("button[type='submit']");
  if (!submitBtn) return;

  submitBtn.innerHTML = editandoId
    ? `<i class="bi bi-save"></i> Actualizar propiedad`
    : `<i class="bi bi-save"></i> Guardar propiedad`;
}

/* =========================
   LOGIN
========================= */

btnLoginGoogle?.addEventListener("click", async () => {
  try {
    await signInWithPopup(auth, googleProvider);
  } catch (error) {
    console.error("Error al iniciar sesión:", error);
    alert("Error al iniciar sesión con Google.");
  }
});

if (btnLogout?.id === "btnLogout") {
  btnLogout.addEventListener("click", async () => {
    try {
      await signOut(auth);
    } catch (error) {
      console.error("Error al cerrar sesión:", error);
    }
  });
}

onAuthStateChanged(auth, async (user) => {
  console.log("Estado de usuario:", user ? user.email : "sin sesión");

  if (!user) {
    loginSection?.classList.remove("d-none");
    adminPanel?.classList.add("d-none");
    return;
  }

  if (!userIsAdmin(user)) {
    alert("Tu cuenta no está autorizada para entrar al panel.");
    await signOut(auth);
    return;
  }

  loginSection?.classList.add("d-none");
  adminPanel?.classList.remove("d-none");

  await cargarPropiedades();
});

/* =========================
   CHIPS
========================= */

document.querySelectorAll(".chips-group button").forEach((btn) => {
  btn.addEventListener("click", () => {
    btn.classList.toggle("active");
  });
});

function obtenerChipsSeleccionados(grupo) {
  return [...document.querySelectorAll(`.chips-group[data-group="${grupo}"] button.active`)]
    .map(btn => btn.dataset.value);
}

function limpiarChips() {
  document.querySelectorAll(".chips-group button.active").forEach(btn => {
    btn.classList.remove("active");
  });
}

function marcarChips(grupo, valores = []) {
  valores.forEach(valor => {
    const btn = document.querySelector(`.chips-group[data-group="${grupo}"] button[data-value="${valor}"]`);
    if (btn) btn.classList.add("active");
  });
}

/* =========================
   CLOUDINARY
========================= */

async function subirImagenCloudinary(file) {
  const formData = new FormData();

  formData.append("file", file);
  formData.append("upload_preset", UPLOAD_PRESET);

  const response = await fetch(
    `https://api.cloudinary.com/v1_1/${CLOUD_NAME}/image/upload`,
    {
      method: "POST",
      body: formData
    }
  );

  const data = await response.json();

  if (!response.ok) {
    console.error("Error Cloudinary:", data);
    throw new Error(data.error?.message || "Error al subir imagen a Cloudinary");
  }

  return data.secure_url;
}

async function subirMultiplesImagenes(files) {
  // Backwards-compatible: if no progress callback is provided, use simple upload
  const urls = [];

  for (const file of files) {
    const url = await subirImagenCloudinary(file);
    urls.push(url);
  }

  return urls;
}

async function subirImagenCloudinaryConProgreso(file, onProgress) {
  return new Promise((resolve, reject) => {
    try {
      const url = `https://api.cloudinary.com/v1_1/${CLOUD_NAME}/image/upload`;
      const xhr = new XMLHttpRequest();
      const fd = new FormData();
      fd.append("file", file);
      fd.append("upload_preset", UPLOAD_PRESET);

      xhr.open("POST", url);

      xhr.upload.onprogress = function (e) {
        if (typeof onProgress === "function") {
          const loaded = e.loaded;
          onProgress(loaded);
        }
      };

      xhr.onreadystatechange = function () {
        if (xhr.readyState === 4) {
          if (xhr.status >= 200 && xhr.status < 300) {
            try {
              const data = JSON.parse(xhr.responseText);
              resolve(data.secure_url);
            } catch (err) {
              reject(err);
            }
          } else {
            try {
              const data = JSON.parse(xhr.responseText);
              reject(new Error(data.error?.message || "Error Cloudinary"));
            } catch (err) {
              reject(new Error("Error Cloudinary"));
            }
          }
        }
      };

      xhr.onerror = () => reject(new Error("Network error uploading image"));

      xhr.send(fd);
    } catch (err) {
      reject(err);
    }
  });
}

async function subirMultiplesImagenesConProgreso(files, onProgressFile) {
  const urls = [];

  for (let i = 0; i < files.length; i++) {
    const file = files[i];
    const url = await subirImagenCloudinaryConProgreso(file, (loaded) => {
      if (typeof onProgressFile === "function") onProgressFile(i, loaded);
    });
    urls.push(url);
  }

  return urls;
}

function actualizarPreviewAdicionales(selectedFiles = []) {
  // Muestra las imágenes actuales (si existen) y las seleccionadas antes de subir
  const existentes = Array.isArray(imagenesActuales) ? imagenesActuales : [];
  const seleccionadas = (selectedFiles.length ? selectedFiles : selectedFilesAdicionales) || [];

  const total = existentes.length + (seleccionadas.length || 0);
  if (fotosAdicionalesInfo) {
    fotosAdicionalesInfo.textContent = `${total} fotos (máx ${MAX_FOTOS_ADICIONALES})`;
  }

  if (!previewAdicionales) return;

  const partes = [];

  existentes.forEach(url => {
    if (!url) return;
    partes.push(`<div class="preview-item"><img src="${escapeHTML(url)}" alt=""/></div>`);
  });

  for (let i = 0; i < seleccionadas.length; i++) {
    const file = seleccionadas[i];
    try {
      const objectUrl = URL.createObjectURL(file);
      partes.push(`<div class="preview-item new" data-type="new" data-index="${i}"><button class="remove-btn" title="Quitar">×</button><img src="${escapeHTML(objectUrl)}" alt=""/></div>`);
    } catch (err) {
      // ignore preview generation errors
    }
  }

  // Existing images with remove button
  // Prepend existing ones so they appear first
  const existentesHtml = [];
  existentes.forEach((url, idx) => {
    if (!url) return;
    existentesHtml.push(`<div class="preview-item" data-type="existing" data-url="${escapeHTML(url)}"><button class="remove-btn" title="Quitar">×</button><img src="${escapeHTML(url)}" alt=""/></div>`);
  });

  // Combine existentes first, then nuevas
  previewAdicionales.innerHTML = [...existentesHtml, ...partes.filter(p => p.includes('data-type="new"'))].join("");

  previewAdicionales.innerHTML = partes.join("");
}

if (fotosAdicionalesInput) {
  fotosAdicionalesInput.addEventListener("change", (ev) => {
    const files = [...(ev.target.files || [])];

    if ((imagenesActuales.length + files.length) > MAX_FOTOS_ADICIONALES) {
      alert(`No podés subir más de ${MAX_FOTOS_ADICIONALES} fotos adicionales. Ya hay ${imagenesActuales.length} cargadas.`);
      fotosAdicionalesInput.value = "";
      selectedFilesAdicionales = [];
      actualizarPreviewAdicionales();
      return;
    }

    selectedFilesAdicionales = files;
    // Ensure the input.files matches selectedFilesAdicionales (useful if we remove later)
    updateInputFilesFromSelected();

    actualizarPreviewAdicionales();
  });
}

function updateInputFilesFromSelected() {
  if (!fotosAdicionalesInput) return;
  try {
    const dataTransfer = new DataTransfer();
    selectedFilesAdicionales.forEach(f => dataTransfer.items.add(f));
    fotosAdicionalesInput.files = dataTransfer.files;
  } catch (err) {
    // Some browsers may not support DataTransfer manipulation; in that case leave input as-is
    console.warn("No se pudo actualizar input.files programáticamente:", err);
  }
}

// Handle clicks on preview remove buttons
if (previewAdicionales) {
  previewAdicionales.addEventListener('click', (ev) => {
    const btn = ev.target.closest('.remove-btn');
    if (!btn) return;

    const item = btn.closest('.preview-item');
    if (!item) return;

    const type = item.dataset.type;
    if (type === 'existing') {
      const url = item.dataset.url;
      // Remove from imagenesActuales
      imagenesActuales = imagenesActuales.filter(u => u !== url);
      actualizarPreviewAdicionales();
    } else if (type === 'new') {
      const idx = Number(item.dataset.index);
      if (!Number.isNaN(idx)) {
        selectedFilesAdicionales.splice(idx, 1);
        updateInputFilesFromSelected();
        actualizarPreviewAdicionales();
      }
    }
  });
}

/* =========================
   FIRESTORE SDK
========================= */

async function crearPropiedad(propiedad) {
  assertCurrentUserIsAdmin();

  const ref = await addDoc(collection(db, NOMBRE_COLECCION_PROPIEDADES), propiedad);

  return {
    id: ref.id,
    ...propiedad
  };
}

async function actualizarPropiedad(id, propiedad) {
  assertCurrentUserIsAdmin();

  const ref = doc(db, NOMBRE_COLECCION_PROPIEDADES, id);

  await setDoc(ref, propiedad, { merge: true });

  return {
    id,
    ...propiedad
  };
}

async function obtenerPropiedades() {
  assertCurrentUserIsAdmin();

  const snapshot = await getDocs(collection(db, NOMBRE_COLECCION_PROPIEDADES));

  return snapshot.docs.map(docSnap => ({
    id: docSnap.id,
    ...docSnap.data()
  }));
}

async function obtenerPropiedadPorId(id) {
  assertCurrentUserIsAdmin();

  const ref = doc(db, NOMBRE_COLECCION_PROPIEDADES, id);
  const snap = await getDoc(ref);

  if (!snap.exists()) {
    throw new Error("No existe la propiedad seleccionada.");
  }

  return {
    id: snap.id,
    ...snap.data()
  };
}

async function eliminarPropiedad(id) {
  assertCurrentUserIsAdmin();

  const ref = doc(db, NOMBRE_COLECCION_PROPIEDADES, id);
  await deleteDoc(ref);
}

async function actualizarOportunidadPropiedad(id, esOportunidad) {
  assertCurrentUserIsAdmin();

  const ref = doc(db, NOMBRE_COLECCION_PROPIEDADES, id);
  await setDoc(ref, { oportunidad: esOportunidad }, { merge: true });
}

/* =========================
   ARMAR OBJETO PROPIEDAD
========================= */

function armarPropiedadParaGuardar(user, imagenPortada, imagenes) {
  const ahora = new Date().toISOString();

  const propiedad = {
    operacion: valor("operacion"),
    tipo: valor("tipoPropiedad"),
    subtipo: valor("subtipo"),
    titulo: valor("titulo"),

    direccion: {
      calle: valor("calle"),
      altura: valor("altura"),
      codigoPostal: valor("codigoPostal"),
      ciudad: valor("ciudad"),
      provincia: valor("provincia")
    },

    datosPrincipales: {
      superficieTotal: numero("superficieTotal"),
      superficieCubierta: numero("superficieCubierta"),
      antiguedad: numero("antiguedad"),
      ambientes: numero("ambientes"),
      dormitorios: numero("dormitorios"),
      banos: numero("banos"),
      toilettes: numero("toilettes"),
      cocheras: numero("cocheras")
    },

    caracteristicas: obtenerChipsSeleccionados("caracteristicas"),
    servicios: obtenerChipsSeleccionados("servicios"),
    extras: obtenerChipsSeleccionados("extras"),
    facilidades: obtenerChipsSeleccionados("facilidades"),

    detalles: {
      luminosidad: valor("luminosidad"),
      orientacion: valor("orientacion"),
      plantas: numero("plantas"),
      pisosEdificio: numero("pisosEdificio"),
      departamentosPorPiso: numero("departamentosPorPiso"),
      disposicion: valor("disposicion"),
      cocheraCubierta: valor("cocheraCubierta")
    },

    precio: {
      moneda: valor("moneda"),
      valor: numero("precio"),
      expensas: numero("expensas")
    },

    descripcion: valor("descripcion"),
    videoYoutube: valor("videoYoutube"),

    reservado: isChecked("reservado"),

    imagenPortada,
    imagenes,

    publicada: true,
    visible: true,
    activa: true,
    fechaActualizacion: ahora,
    actualizadoPor: user.email
  };

  if (!editandoId) {
    propiedad.fechaCreacion = ahora;
    propiedad.creadoPor = user.email;
  }

  return propiedad;
}

/* =========================
   GUARDAR / ACTUALIZAR
========================= */

propertyForm?.addEventListener("submit", async (e) => {
  e.preventDefault();

  const user = auth.currentUser;

  if (!user || !userIsAdmin(user)) {
    alert("Tenés que iniciar sesión para guardar.");
    return;
  }

  const submitBtn = propertyForm.querySelector("button[type='submit']");
  const textoOriginalBoton = submitBtn.innerHTML;

  submitBtn.disabled = true;
  submitBtn.innerHTML = `<i class="bi bi-hourglass-split"></i> Guardando...`;

  try {
    const fotoPortadaInput = $("fotoPortada");
    // fotosAdicionalesInput is already defined at top

    const fotoPortadaFile = fotoPortadaInput?.files?.[0] || null;
    const fotosAdicionalesFiles = [...(selectedFilesAdicionales || [])];

    // Validar límite combinado de imágenes adicionales
    if ((imagenesActuales.length + fotosAdicionalesFiles.length) > MAX_FOTOS_ADICIONALES) {
      alert(`No podés subir más de ${MAX_FOTOS_ADICIONALES} fotos adicionales. Ya hay ${imagenesActuales.length} cargadas.`);
      return;
    }

    let imagenPortada = portadaActual;
    let imagenes = Array.isArray(imagenesActuales) ? [...imagenesActuales] : [];

    // Preparar lista combinada de archivos a subir (portada primero si existe)
    const filesToUpload = [];
    if (fotoPortadaFile) filesToUpload.push(fotoPortadaFile);
    filesToUpload.push(...fotosAdicionalesFiles);

    const totalBytes = filesToUpload.reduce((s, f) => s + (f.size || 0), 0);
    const bytesUploaded = new Array(filesToUpload.length).fill(0);

    function actualizarPorcentajeGuardado() {
      const suma = bytesUploaded.reduce((a, b) => a + (b || 0), 0);
      const porcentaje = totalBytes > 0 ? Math.round((suma / totalBytes) * 100) : 100;
      const span = submitBtn.querySelector("#saveProgressText");
      if (span) span.textContent = `${porcentaje}%`;
    }

    if (filesToUpload.length > 0) {
      // Mostrar spinner y porcentaje junto al botón
      submitBtn.innerHTML = `<i class="bi bi-hourglass-split spin"></i> Guardando... <span id="saveProgressText">0%</span>`;

      // Subir todos los archivos con seguimiento
      const urls = await subirMultiplesImagenesConProgreso(filesToUpload, (index, loaded) => {
        bytesUploaded[index] = loaded;
        actualizarPorcentajeGuardado();
      });

      // Asignar resultados: si había foto de portada, corresponde al primer URL
      let offset = 0;
      if (fotoPortadaFile) {
        imagenPortada = urls[0];
        offset = 1;
      }

      const nuevas = urls.slice(offset);
      if (nuevas.length) imagenes = [...imagenes, ...nuevas];

      // Asegurar que muestre 100% cuando termine
      const spanFin = submitBtn.querySelector("#saveProgressText");
      if (spanFin) spanFin.textContent = `100%`;
    } else {
      // No hay archivos para subir, mostrar 100% mientras se guarda la info
      submitBtn.innerHTML = `<i class="bi bi-hourglass-split spin"></i> Guardando... <span id="saveProgressText">100%</span>`;
    }

    const propiedad = armarPropiedadParaGuardar(user, imagenPortada, imagenes);

    console.log("Propiedad a guardar:", propiedad);

    if (editandoId) {
      await actualizarPropiedad(editandoId, propiedad);
      alert("Propiedad actualizada correctamente.");
    } else {
      const creada = await crearPropiedad(propiedad);
      console.log("Propiedad creada con ID:", creada.id);
      alert("Propiedad guardada correctamente.");
    }

    limpiarFormulario();
    await cargarPropiedades();

  } catch (error) {
    console.error("Error al guardar propiedad:", error);
    alert("Error al guardar la propiedad: " + error.message);
  } finally {
    submitBtn.disabled = false;
    submitBtn.innerHTML = textoOriginalBoton;
    actualizarTextoBotonGuardar();
  }
});

/* =========================
   LISTAR PROPIEDADES
========================= */

async function cargarPropiedades() {
  if (!propertyList) return;

  propertyList.innerHTML = "<p class='empty-list'>Cargando propiedades...</p>";

  try {
    const propiedades = await obtenerPropiedades();

    propiedadesCache = propiedades.sort((a, b) => {
      return obtenerFechaOrden(b) - obtenerFechaOrden(a);
    });

    console.log("Propiedades encontradas en admin:", propiedadesCache);

    if (!propiedadesCache.length) {
      propertyList.innerHTML = "<p class='empty-list'>Todavía no hay propiedades cargadas.</p>";
      return;
    }

    propertyList.innerHTML = "";

    propiedadesCache.forEach((propiedad) => {
      const card = document.createElement("div");
      card.classList.add("property-card-admin");

      if (propiedad.id === editandoId) {
        card.classList.add("active");
      }

      const imagen = obtenerImagenPortada(propiedad) || "https://placehold.co/400x250?text=Sin+imagen";
      const titulo = propiedad.titulo || "Sin título";
      const operacion = textoBonito(propiedad.operacion);
      const tipo = textoBonito(propiedad.tipo);
      const precio = formatearPrecio(propiedad);
      const ubicacion = obtenerUbicacionCorta(propiedad);
      const esOportunidad = propiedad.oportunidad === true;

      card.innerHTML = `
        <img
          src="${escapeHTML(imagen)}"
          alt="${escapeHTML(titulo)}"
        >

        <div class="property-card-admin-content">
          <h4>${escapeHTML(titulo)}</h4>

          <p>
            ${escapeHTML([operacion, tipo, precio].filter(Boolean).join(" · "))}
          </p>

          <small>${escapeHTML(ubicacion)}</small>

          <label class="opportunity-toggle">
            <input
              type="checkbox"
              class="opportunity-checkbox"
              data-id="${escapeHTML(propiedad.id)}"
              ${esOportunidad ? "checked" : ""}
            >
            <span>Oportunidad</span>
          </label>

          <div class="property-card-actions">
            <button class="btn-edit" type="button" data-id="${escapeHTML(propiedad.id)}">
              Editar
            </button>

            <button class="btn-delete" type="button" data-id="${escapeHTML(propiedad.id)}">
              Eliminar
            </button>
          </div>
        </div>
      `;

      card.addEventListener("click", (e) => {
        if (e.target.closest("button") || e.target.closest(".opportunity-toggle")) return;
        cargarDatosEnFormulario(propiedad.id, propiedad);
      });

      propertyList.appendChild(card);
    });

    activarBotonesListado();

  } catch (error) {
    console.error("Error al cargar propiedades:", error);

    propertyList.innerHTML = `
      <p class='empty-list'>
        Error al cargar propiedades.<br>
        <small>${escapeHTML(error.message)}</small>
      </p>
    `;
  }
}

/* =========================
   EDITAR / ELIMINAR
========================= */

function activarBotonesListado() {
  document.querySelectorAll(".opportunity-checkbox").forEach(checkbox => {
    checkbox.addEventListener("change", async () => {
      const id = checkbox.dataset.id;
      const propiedad = propiedadesCache.find(item => item.id === id);
      if (!id || !propiedad) return;

      const oportunidadesActuales = propiedadesCache.filter(item => item.oportunidad === true).length;
      const nuevoValor = checkbox.checked;

      if (nuevoValor && oportunidadesActuales >= 9) {
        checkbox.checked = false;
        alert("Podés marcar hasta 9 propiedades como oportunidad.");
        return;
      }

      if (!nuevoValor && propiedad.oportunidad === true && oportunidadesActuales <= 1) {
        checkbox.checked = true;
        alert("Debe quedar al menos 1 propiedad marcada como oportunidad.");
        return;
      }

      checkbox.disabled = true;

      try {
        await actualizarOportunidadPropiedad(id, nuevoValor);
        propiedad.oportunidad = nuevoValor;
      } catch (error) {
        checkbox.checked = !nuevoValor;
        console.error("Error al actualizar oportunidad:", error);
        alert("Error al actualizar oportunidad: " + error.message);
      } finally {
        checkbox.disabled = false;
      }
    });
  });

  document.querySelectorAll(".btn-delete").forEach(btn => {
    btn.addEventListener("click", async () => {
      const id = btn.dataset.id;

      const confirmar = confirm("¿Seguro que querés eliminar esta propiedad?");
      if (!confirmar) return;

      try {
        await eliminarPropiedad(id);

        if (editandoId === id) {
          limpiarFormulario();
        }

        alert("Propiedad eliminada.");
        await cargarPropiedades();
      } catch (error) {
        console.error("Error al eliminar:", error);
        alert("Error al eliminar propiedad: " + error.message);
      }
    });
  });

  document.querySelectorAll(".btn-edit").forEach(btn => {
    btn.addEventListener("click", async () => {
      const id = btn.dataset.id;

      try {
        const propiedad = await obtenerPropiedadPorId(id);
        cargarDatosEnFormulario(id, propiedad);
      } catch (error) {
        console.error("Error al cargar propiedad:", error);
        alert("Error al cargar propiedad: " + error.message);
      }
    });
  });
}

function cargarDatosEnFormulario(id, propiedad) {
  editandoId = id;

  portadaActual = propiedad.imagenPortada || "";
  imagenesActuales = obtenerImagenesActuales(propiedad);

  setValor("operacion", propiedad.operacion);
  setValor("tipoPropiedad", propiedad.tipo);
  setValor("subtipo", propiedad.subtipo);
  setValor("titulo", propiedad.titulo);

  setValor("calle", propiedad.direccion?.calle);
  setValor("altura", propiedad.direccion?.altura);
  setValor("codigoPostal", propiedad.direccion?.codigoPostal);
  setValor("ciudad", propiedad.direccion?.ciudad);
  setValor("provincia", propiedad.direccion?.provincia);

  setValor("superficieTotal", propiedad.datosPrincipales?.superficieTotal);
  setValor("superficieCubierta", propiedad.datosPrincipales?.superficieCubierta);
  setValor("antiguedad", propiedad.datosPrincipales?.antiguedad);
  setValor("ambientes", propiedad.datosPrincipales?.ambientes);
  setValor("dormitorios", propiedad.datosPrincipales?.dormitorios);
  setValor("banos", propiedad.datosPrincipales?.banos);
  setValor("toilettes", propiedad.datosPrincipales?.toilettes);
  setValor("cocheras", propiedad.datosPrincipales?.cocheras);

  setValor("luminosidad", propiedad.detalles?.luminosidad);
  setValor("orientacion", propiedad.detalles?.orientacion);
  setValor("plantas", propiedad.detalles?.plantas);
  setValor("pisosEdificio", propiedad.detalles?.pisosEdificio);
  setValor("departamentosPorPiso", propiedad.detalles?.departamentosPorPiso);
  setValor("disposicion", propiedad.detalles?.disposicion);
  setValor("cocheraCubierta", propiedad.detalles?.cocheraCubierta);

  setValor("moneda", propiedad.precio?.moneda);
  setValor("precio", propiedad.precio?.valor);
  setValor("expensas", propiedad.precio?.expensas);

  setValor("descripcion", propiedad.descripcion);
  setValor("videoYoutube", propiedad.videoYoutube);

  // Reservado
  setChecked("reservado", !!propiedad.reservado);

  limpiarChips();

  marcarChips("caracteristicas", propiedad.caracteristicas || []);
  marcarChips("servicios", propiedad.servicios || []);
  marcarChips("extras", propiedad.extras || []);
  marcarChips("facilidades", propiedad.facilidades || []);

  actualizarTextoBotonGuardar();
  pintarSeleccionEnListado();

  window.scrollTo({
    top: 0,
    behavior: "smooth"
  });

  // Mostrar previsualización de las imágenes actuales (si las hay)
  actualizarPreviewAdicionales();

  console.log("Propiedad cargada para editar:", propiedad);
}

function pintarSeleccionEnListado() {
  document.querySelectorAll(".property-card-admin").forEach(card => {
    card.classList.remove("active");
  });

  const btnActivo = document.querySelector(`.btn-edit[data-id="${CSS.escape(editandoId || "")}"]`);
  const cardActivo = btnActivo?.closest(".property-card-admin");

  if (cardActivo) {
    cardActivo.classList.add("active");
  }
}

/* =========================
   LIMPIAR
========================= */

btnLimpiar?.addEventListener("click", limpiarFormulario);
btnNuevaPropiedad?.addEventListener("click", limpiarFormulario);

function limpiarFormulario() {
  editandoId = null;
  portadaActual = "";
  imagenesActuales = [];
  selectedFilesAdicionales = [];

  propertyForm?.reset();
  limpiarChips();
  actualizarTextoBotonGuardar();

  document.querySelectorAll(".property-card-admin.active").forEach(card => {
    card.classList.remove("active");
  });

  if (fotosAdicionalesInput) fotosAdicionalesInput.value = "";
  actualizarPreviewAdicionales();

  // reset reservado checkbox
  setChecked("reservado", false);
}



