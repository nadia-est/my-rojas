import { initializeApp, getApp, getApps } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";

import {
  getFirestore,
  collection,
  getDocs
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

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
const db = getFirestore(app, "default");
const NOMBRE_COLECCION_PROPIEDADES = "propiedades";
const MAX_OPORTUNIDADES = 9;
const PROPIEDADES_POR_SLIDE = 3;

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

  const numero = limpio.includes(",")
    ? Number(limpio.replaceAll(".", "").replace(",", "."))
    : Number(limpio);

  return Number.isFinite(numero) ? numero : null;
}

function formatearPrecio(propiedad) {
  const precio = propiedad.precio;
  const moneda = getFirstValid(precio?.moneda, propiedad.moneda, propiedad.precioMoneda);
  const valorOriginal = getFirstValid(precio?.valor, precio?.monto, precio, propiedad.valor, propiedad.precioValor);

  if (valorOriginal === "" || valorOriginal === null || valorOriginal === undefined) {
    return "Consultar";
  }

  const numero = normalizarNumero(valorOriginal);
  const valorFormateado = numero !== null ? numero.toLocaleString("es-AR") : String(valorOriginal);
  const monedaNormalizada = String(moneda || "").toUpperCase();

  if (monedaNormalizada === "USD" || monedaNormalizada === "U$S") return `U$S ${valorFormateado}`;
  if (monedaNormalizada === "ARS" || monedaNormalizada === "$") return `$ ${valorFormateado}`;
  if (monedaNormalizada) return `${moneda} ${valorFormateado}`;

  return valorFormateado;
}

function obtenerDatosPrincipales(propiedad) {
  return propiedad.datosPrincipales || propiedad.detalles || propiedad.caracteristicasPrincipales || {};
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

    const url = getFirstValid(primera?.url, primera?.src, primera?.downloadURL);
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
  if (propiedad.eliminada === true) return false;
  if (propiedad.deleted === true) return false;

  const estado = normalizarTexto(propiedad.estado);
  return estado !== "eliminada" && estado !== "eliminado" && estado !== "deleted";
}

function obtenerTags(propiedad) {
  const tags = [
    textoBonito(obtenerTipo(propiedad)),
    textoBonito(obtenerOperacion(propiedad))
  ];

  const facilidades = valorArray(propiedad.facilidades).map(normalizarTexto);
  if (facilidades.includes("apto_mascotas")) tags.push("Apto mascotas");
  if (facilidades.includes("pileta")) tags.push("Pileta");

  return tags.filter(Boolean).slice(0, 3);
}

function crearCard(propiedad) {
  const titulo = obtenerTitulo(propiedad);
  const imagenPortada = obtenerImagenPortada(propiedad);
  const datos = obtenerDatosPrincipales(propiedad);
  const detalles = [
    datos.dormitorios ? `${datos.dormitorios} dorm.` : "",
    datos.ambientes ? `${datos.ambientes} amb.` : "",
    datos.superficieTotal ? `${datos.superficieTotal} m²` : ""
  ].filter(Boolean).join(" · ");

  const tags = obtenerTags(propiedad)
    .map((tag, index) => `<span class="tag ${index === 2 ? "tag-dark" : "tag-red"}">${escapeHTML(tag)}</span>`)
    .join("");

  const imagen = imagenPortada
    ? `<img src="${escapeHTML(imagenPortada)}" alt="${escapeHTML(titulo)}" class="property-image" loading="lazy">`
    : `<div class="property-image property-placeholder"><i class="bi bi-house-door-fill"></i></div>`;

  return `
    <article class="property-card" data-id="${escapeHTML(propiedad.id)}">
      <div class="property-image-wrap">
        ${imagen}
        ${tags ? `<div class="property-tags">${tags}</div>` : ""}
      </div>

      <div class="property-body">
        <p class="property-name">${escapeHTML(titulo)}</p>
        <p class="property-price">${escapeHTML(formatearPrecio(propiedad))}</p>
        ${detalles ? `<p class="property-meta">${escapeHTML(detalles)}</p>` : ""}

        <div class="property-actions">
          <a href="detalle-propiedad.html?id=${encodeURIComponent(propiedad.id)}" class="property-icon-btn" aria-label="Ver propiedad">
            Ver detalle <i class="bi bi-arrow-right"></i>
          </a>
        </div>
      </div>
    </article>
  `;
}

function crearSlides(propiedades) {
  const slides = [];

  for (let i = 0; i < propiedades.length; i += PROPIEDADES_POR_SLIDE) {
    const grupo = propiedades.slice(i, i + PROPIEDADES_POR_SLIDE);
    slides.push(`
      <div class="carousel-item ${i === 0 ? "active" : ""}">
        <div class="cards-row">
          ${grupo.map(crearCard).join("")}
        </div>
      </div>
    `);
  }

  return slides.join("");
}

function renderOportunidades(propiedades) {
  const carousel = $("oportunidadesCarousel");
  if (!carousel) return;

  if (!propiedades.length) {
    carousel.innerHTML = `
      <div class="oportunidades-empty">
        No hay oportunidades publicadas por el momento.
      </div>
    `;
    return;
  }

  const tieneMasDeUnSlide = propiedades.length > PROPIEDADES_POR_SLIDE;

  carousel.innerHTML = `
    <div class="carousel-inner">
      ${crearSlides(propiedades)}
    </div>

    ${tieneMasDeUnSlide ? `
      <button class="carousel-control-prev oportunidades-control-prev" type="button" data-bs-target="#oportunidadesCarousel" data-bs-slide="prev">
        <span class="oportunidades-arrow" aria-hidden="true">
          <i class="bi bi-chevron-left"></i>
        </span>
        <span class="visually-hidden">Anterior</span>
      </button>

      <button class="carousel-control-next oportunidades-control-next" type="button" data-bs-target="#oportunidadesCarousel" data-bs-slide="next">
        <span class="oportunidades-arrow" aria-hidden="true">
          <i class="bi bi-chevron-right"></i>
        </span>
        <span class="visually-hidden">Siguiente</span>
      </button>

      <div class="carousel-indicators oportunidades-indicators">
        ${Array.from({ length: Math.ceil(propiedades.length / PROPIEDADES_POR_SLIDE) }, (_, index) => `
          <button
            type="button"
            data-bs-target="#oportunidadesCarousel"
            data-bs-slide-to="${index}"
            class="${index === 0 ? "active" : ""}"
            ${index === 0 ? 'aria-current="true"' : ""}
            aria-label="Slide ${index + 1}">
          </button>
        `).join("")}
      </div>
    ` : ""}
  `;

  carousel.querySelectorAll(".property-card").forEach(card => {
    card.addEventListener("click", (event) => {
      if (event.target.closest("a")) return;
      const id = card.dataset.id;
      if (id) window.location.href = `detalle-propiedad.html?id=${encodeURIComponent(id)}`;
    });
  });
}

async function cargarOportunidades() {
  const carousel = $("oportunidadesCarousel");
  if (!carousel) return;

  carousel.innerHTML = `<div class="oportunidades-empty">Cargando oportunidades...</div>`;

  try {
    const snapshot = await getDocs(collection(db, NOMBRE_COLECCION_PROPIEDADES));
    const oportunidades = snapshot.docs
      .map(docSnap => ({ id: docSnap.id, ...docSnap.data() }))
      .filter(propiedad => propiedadVisible(propiedad) && propiedad.oportunidad === true)
      .sort((a, b) => obtenerFechaOrden(b) - obtenerFechaOrden(a))
      .slice(0, MAX_OPORTUNIDADES);

    renderOportunidades(oportunidades);
  } catch (error) {
    console.error("Error cargando oportunidades:", error);
    carousel.innerHTML = `
      <div class="oportunidades-empty">
        No se pudieron cargar las oportunidades.
      </div>
    `;
  }
}

window.addEventListener("DOMContentLoaded", cargarOportunidades);
