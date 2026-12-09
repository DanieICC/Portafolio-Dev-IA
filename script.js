/* ==========================================================================
   PORTAFOLIO · Daniel Cardoza Calderón
   Lógica de interacción

   FLUJO GENERAL
   1. Intro: se carga el visor 3D (o se ofrece no cargarlo si la red es lenta).
   2. El visitante enciende la computadora, con o sin música.
   3. La cámara se acerca a la pantalla y el sitio aparece dentro del monitor.
   4. Se navega por diapositivas (rueda, teclado, gestos, menú y flechas).

   ÍNDICE
   0.  Utilidades y referencias compartidas
   1.  Fósforo (selector de color del monitor)
   2.  Carga del modelo 3D y loader tipo BIOS
   3.  Encendido: de la intro al monitor
   4.  Motor de diapositivas
   5.  Estática de "cambio de canal"
   6.  Escritura del nombre
   7.  Contadores animados
   8.  Filtro de habilidades → proyectos
   9.  Animación del Conversor de JSONs
   10. Visor de capturas ampliadas
   11. Copiar correo
   12. Panel de contacto (respaldo para popover)
   13. Música
   14. Año en los créditos

   Este archivo corre con "defer": cuando se ejecuta, el HTML ya existe
   completo y se puede consultar con querySelector sin esperar eventos.
   ========================================================================== */

"use strict";


/* ==========================================================================
   0. Utilidades y referencias compartidas
   ========================================================================== */

const root = document.documentElement;
const $ = (selector, scope = document) => scope.querySelector(selector);
const $$ = (selector, scope = document) => [...scope.querySelectorAll(selector)];

/** Promesa que se resuelve después de `ms` milisegundos. */
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// matchMedia devuelve un objeto "vivo": .matches siempre refleja la
// preferencia actual, aunque el usuario la cambie con la página abierta.
const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

/** Guarda en localStorage sin romper la página si el navegador lo bloquea. */
function store(key, value) {
    try { localStorage.setItem(key, value); } catch { /* modo privado */ }
}

function recall(key) {
    try { return localStorage.getItem(key); } catch { return null; }
}

const intro = $("#intro");
const monitor = $("#monitor");
const workstation = $("#workstation");


/* ==========================================================================
   1. Fósforo
   El color del monitor se guarda en data-phosphor de <html>; el CSS hace
   el resto (todas las variables de color dependen de él). Aquí también se
   actualiza la barra del navegador en celulares y la pantalla del modelo.
   ========================================================================== */

const knobs = $$(".phosphor__knob");
const themeColorMeta = $('meta[name="theme-color"]');

// Colores de la pantalla del modelo 3D. glTF trabaja en espacio LINEAL
// (no sRGB), por eso no son los mismos números que el hex del CSS;
// además se atenúan para que la pantalla brille sin verse "plana".
const SCREEN_EMISSIVE = {
    cyan:  [0.035, 0.35, 0.26],     // ≈ #5AFEDE
    amber: [0.35, 0.16, 0.022],     // ≈ #FFB547
    green: [0.07, 0.35, 0.05],      // ≈ #7CFF6B
    off:   [0, 0, 0],
};

let screenIsOn = false;   // la pantalla del modelo está "apagada" hasta encender

function applyPhosphor(name) {
    root.dataset.phosphor = name;
    knobs.forEach((knob) => {
        knob.setAttribute("aria-pressed", String(knob.dataset.phosphor === name));
    });
    const bg = getComputedStyle(root).getPropertyValue("--screen-bg").trim();
    themeColorMeta.setAttribute("content", bg);
    paintModelScreen();
}

/** Enciende (o apaga) la pantalla CRT del modelo con el color del fósforo. */
function paintModelScreen() {
    const model = workstation.model;            // existe solo tras cargar el .glb
    if (!model) return;
    const color = screenIsOn ? SCREEN_EMISSIVE[root.dataset.phosphor] : SCREEN_EMISSIVE.off;
    model.getMaterialByName("crt_display")?.setEmissiveFactor(color);
    model.getMaterialByName("led_indicator_2")?.setEmissiveFactor(
        screenIsOn ? color.map((c) => c * 2.5) : SCREEN_EMISSIVE.off
    );
}

knobs.forEach((knob) => {
    knob.addEventListener("click", () => {
        applyPhosphor(knob.dataset.phosphor);
        store("fosforo", knob.dataset.phosphor);
    });
});

applyPhosphor(root.dataset.phosphor);   // el script del <head> ya leyó el guardado


/* ==========================================================================
   2. Carga del modelo 3D y loader tipo BIOS
   ---------------------------------------------------------------------------
   El visor (≈1 MB) y el modelo (≈0.7 MB) son lo más pesado de la página.
   Network Information API (navigator.connection) indica si el usuario activó
   "ahorro de datos" o si la red es 2G/3G. En ese caso no se descarga nada y
   se ofrece elegir. En Safari y Firefox esa API no existe → se asume que la
   conexión es buena.

   El BIOS muestra el avance REAL: tipografías, visor y porcentaje del modelo.
   ========================================================================== */

const bios = $("#bios");
const biosFonts = $("#biosFonts");
const biosViewer = $("#biosViewer");
const biosModel = $("#biosModel");
const biosFill = $("#biosFill");
const modelGate = $("#modelGate");

let modelReady = false;

// Tipografías: document.fonts.ready se resuelve cuando terminaron de cargar
document.fonts?.ready.then(() => { biosFonts.textContent = "OK"; });

function isConstrainedNetwork() {
    const connection = navigator.connection;
    if (!connection) return false;
    return connection.saveData === true || /2g|3g/.test(connection.effectiveType ?? "");
}

let viewerRequested = false;

async function loadWorkstation() {
    if (viewerRequested) return;
    viewerRequested = true;
    biosViewer.textContent = "cargando";

    try {
        // import() dinámico: el archivo del visor solo se descarga en este
        // momento. Es un módulo ES, por eso se usa import y no <script>.
        await import("./assets/vendor/model-viewer.min.js");
        biosViewer.textContent = "OK";
    } catch (error) {
        biosViewer.textContent = "ERROR";
        console.error(error);
        return;
    }

    // Permite acercar la cámara hasta la pantalla en la secuencia de encendido
    workstation.minCameraOrbit = "auto 45deg 0.2m";
    workstation.src = workstation.dataset.src;
}

workstation.addEventListener("progress", (event) => {
    const progress = event.detail.totalProgress;
    biosModel.textContent = `${Math.round(progress * 100)}%`;
    biosFill.style.transform = `scaleX(${progress})`;
});

workstation.addEventListener("load", () => {
    modelReady = true;
    biosModel.textContent = "OK";
    bios.classList.add("is-done");
    intro.classList.add("is-model-ready");
    paintModelScreen();
});

workstation.addEventListener("error", () => {
    biosModel.textContent = "ERROR";
});

if (isConstrainedNetwork()) {
    workstation.hidden = true;
    modelGate.hidden = false;
    biosViewer.textContent = "en espera";
    biosModel.textContent = "en espera";

    $("#modelGateLoad").addEventListener("click", () => {
        modelGate.hidden = true;
        workstation.hidden = false;
        loadWorkstation();
    });

    // Sin 3D: se queda la imagen fija y se puede encender igual
    $("#modelGateSkip").addEventListener("click", () => {
        $(".model-gate__panel", modelGate).hidden = true;
        biosViewer.textContent = "omitido";
        biosModel.textContent = "omitido";
        bios.classList.add("is-done");
    });
} else {
    loadWorkstation();
}


/* ==========================================================================
   3. Encendido
   ---------------------------------------------------------------------------
   Secuencia (cada paso deja que el anterior se vea):
     a) se enciende la pantalla del modelo y la cámara viaja de frente a ella
     b) .is-powering: la intro se "atraviesa" y el monitor enciende (CSS)
     c) .is-on: la intro desaparece y el monitor queda activo
   Con movimiento reducido o sin modelo, se salta el viaje de cámara.

   El botón elegido decide la música. Reproducirla AQUÍ, dentro del clic, no
   es casualidad: los navegadores solo permiten audio tras un gesto del usuario.
   ========================================================================== */

const powerButtons = $$("[data-power]");
const SCREEN_CENTER = "0.508m 0.478m 0.367m";   // centro de la pantalla CRT del .glb
let powered = false;

// Se marca la opción que el visitante eligió la última vez
const lastChoice = recall("musica");
powerButtons.forEach((button) => {
    button.classList.toggle("is-preferred", button.dataset.power === lastChoice);
});

/** Ángulo equivalente a `target` más cercano a `current` (evita dar vueltas de más). */
function nearestAngle(current, target) {
    const delta = ((((target - current) % 360) + 540) % 360) - 180;
    return current + delta;
}

/**
 * Regresa la rotación de la tornamesa a la vuelta completa más cercana,
 * con ease-in-out, para que el frente del modelo quede hacia la cámara.
 */
function straightenTurntable(duration) {
    const TURN = Math.PI * 2;
    const from = workstation.turntableRotation;
    const to = Math.round(from / TURN) * TURN;
    const start = performance.now();
    const easeInOut = (t) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2);

    function frame(now) {
        const t = Math.min((now - start) / duration, 1);
        workstation.resetTurntableRotation(from + (to - from) * easeInOut(t));
        if (t < 1) requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
}

async function powerOn(withMusic) {
    if (powered) return;
    powered = true;
    powerButtons.forEach((button) => { button.disabled = true; });
    intro.classList.add("is-zooming");
    store("musica", withMusic ? "music" : "silent");

    if (withMusic) playMusic();

    // a) Viaje de cámara hacia la pantalla
    if (modelReady && !reducedMotion.matches) {
        screenIsOn = true;
        paintModelScreen();
        workstation.autoRotate = false;

        // auto-rotate no mueve la cámara: gira el MODELO (la "tornamesa").
        // Si no se regresa a 0, la cámara apunta a la pantalla pero el modelo
        // puede estar de lado. Se endereza al mismo tiempo que viaja la cámara.
        straightenTurntable(900);

        const currentTheta = (workstation.getCameraOrbit().theta * 180) / Math.PI;
        workstation.cameraTarget = SCREEN_CENTER;
        workstation.cameraOrbit = `${nearestAngle(currentTheta, 180)}deg 90deg 1.05m`;
        await wait(1150);
    }

    // b) Atravesar la pantalla y encender el monitor
    monitor.inert = false;
    intro.inert = true;
    goTo(0, { source: "initial" });
    root.classList.add("is-powering");
    await wait(reducedMotion.matches ? 50 : 950);

    // c) Monitor activo
    root.classList.remove("is-powering");
    root.classList.add("is-on");
    slides[0].querySelector("h2")?.focus({ preventScroll: true });
}

powerButtons.forEach((button) => {
    button.addEventListener("click", () => powerOn(button.dataset.power === "music"));
});


/* ==========================================================================
   4. Motor de diapositivas
   ---------------------------------------------------------------------------
   - Solo una diapositiva está activa; las demás llevan `inert` (no se llega
     a ellas con Tab ni las leen los lectores de pantalla).
   - Rueda / gestos / flechas del teclado: si la diapositiva tiene scroll
     interno, primero se desplaza; solo al llegar al borde se pasa a la
     siguiente. Y el gesto tiene que EMPEZAR en el borde: así la inercia de
     un trackpad no salta dos diapositivas de golpe.
   ========================================================================== */

const deck = $("#deck");
const slides = $$(".slide", deck);
const osdList = $("#osdList");
const osdToggle = $("#osdToggle");
const slideNumber = $("#slideNumber");
const announcer = $("#slideAnnouncer");
const prevButton = $("#prevSlide");
const nextButton = $("#nextSlide");

const SLIDE_LOCK_MS = 650;     // tiempo mínimo entre cambios de diapositiva
const WHEEL_GAP_MS = 220;      // pausa que separa un gesto de rueda del siguiente
const WHEEL_THRESHOLD = 40;    // cuánto hay que girar la rueda para cambiar
const SWIPE_THRESHOLD = 60;    // px de deslizamiento para cambiar en táctil

const pad = (n) => String(n).padStart(2, "0");
let current = -1;
let locked = false;

$("#slideTotal").textContent = pad(slides.length);

// El índice del OSD se genera a partir de las diapositivas: si se agrega
// una diapositiva al HTML, aparece sola en el menú.
const osdLinks = slides.map((slide, index) => {
    const li = document.createElement("li");
    const button = document.createElement("button");
    button.type = "button";
    button.className = "osd__link";
    button.innerHTML = `<span class="osd__index">${pad(index + 1)}</span>${slide.dataset.title}`;
    button.addEventListener("click", () => {
        setOsdMenu(false);
        goTo(index, { source: "menu" });
    });
    li.append(button);
    osdList.append(li);
    return button;
});

slides.forEach((slide) => { slide.inert = true; });

/** ¿La diapositiva ya no puede desplazarse más en esa dirección? */
function atEdge(slide, direction) {
    if (direction > 0) return slide.scrollTop + slide.clientHeight >= slide.scrollHeight - 2;
    return slide.scrollTop <= 1;
}

function goTo(index, { source = "button" } = {}) {
    index = Math.max(0, Math.min(slides.length - 1, index));
    if (index === current || (locked && source !== "initial")) return;

    locked = true;
    setTimeout(() => { locked = false; }, SLIDE_LOCK_MS);

    deck.dataset.direction = index > current ? "next" : "prev";

    // Diapositiva saliente
    const previous = slides[current];
    if (previous) {
        previous.classList.remove("is-active");
        previous.classList.add("is-leaving");
        previous.inert = true;
        setTimeout(() => previous.classList.remove("is-leaving"), 600);
        flashStatic();
    }

    // Diapositiva entrante
    const next = slides[index];
    next.inert = false;
    next.scrollTop = 0;
    next.classList.add("is-active");
    current = index;

    // OSD: enlace activo, contador y flechas
    osdLinks.forEach((link, i) => {
        if (i === index) link.setAttribute("aria-current", "true");
        else link.removeAttribute("aria-current");
    });
    slideNumber.textContent = pad(index + 1);
    prevButton.disabled = index === 0;
    nextButton.disabled = index === slides.length - 1;
    announcer.textContent = `Diapositiva ${index + 1} de ${slides.length}: ${next.dataset.title}`;

    // Quien navega con teclado o menú sigue en el contenido nuevo
    if (source === "keyboard" || source === "menu" || source === "button") {
        next.querySelector("h2")?.focus({ preventScroll: true });
    }

    onSlideEnter(next);
}

const step = (direction, source) => goTo(current + direction, { source });

prevButton.addEventListener("click", () => step(-1, "button"));
nextButton.addEventListener("click", () => step(1, "button"));

// Botones con data-goto="id-de-diapositiva" (p. ej. "Ver proyectos")
function goToId(id, source = "button") {
    const index = slides.findIndex((slide) => slide.id === id);
    if (index >= 0) goTo(index, { source });
}

document.addEventListener("click", (event) => {
    const trigger = event.target.closest("[data-goto]");
    if (trigger) goToId(trigger.dataset.goto);
});

// --- Rueda del mouse / trackpad ---
let lastWheel = 0;
let wheelTotal = 0;
let gestureAtEdge = false;
let gestureUsed = false;

deck.addEventListener("wheel", (event) => {
    const slide = slides[current];
    // deltaMode 1 = "líneas" (Firefox con rueda): se convierte a píxeles
    const delta = event.deltaY * (event.deltaMode === 1 ? 16 : 1);
    const direction = Math.sign(delta);
    if (!slide || !direction) return;

    const now = performance.now();
    if (now - lastWheel > WHEEL_GAP_MS) {
        // Empieza un gesto nuevo: ¿empezó ya en el borde?
        wheelTotal = 0;
        gestureUsed = false;
        gestureAtEdge = atEdge(slide, direction);
    }
    lastWheel = now;

    if (gestureUsed) {
        event.preventDefault();        // el resto de la inercia se descarta
        return;
    }
    if (!gestureAtEdge) return;        // deja que la diapositiva haga scroll normal

    event.preventDefault();
    wheelTotal += delta;
    if (Math.abs(wheelTotal) >= WHEEL_THRESHOLD && !locked) {
        gestureUsed = true;
        step(direction, "wheel");
    }
}, { passive: false });

// --- Gestos táctiles ---
let touchStart = null;

deck.addEventListener("touchstart", (event) => {
    if (event.touches.length !== 1) { touchStart = null; return; }
    const slide = slides[current];
    touchStart = {
        x: event.touches[0].clientX,
        y: event.touches[0].clientY,
        edgeDown: atEdge(slide, 1),
        edgeUp: atEdge(slide, -1),
    };
}, { passive: true });

deck.addEventListener("touchend", (event) => {
    if (!touchStart) return;
    const touch = event.changedTouches[0];
    const dy = touchStart.y - touch.clientY;     // positivo = deslizó hacia arriba
    const dx = touchStart.x - touch.clientX;
    if (Math.abs(dy) < SWIPE_THRESHOLD || Math.abs(dy) < Math.abs(dx) * 1.2) return;

    const direction = dy > 0 ? 1 : -1;
    const canChange = direction > 0 ? touchStart.edgeDown : touchStart.edgeUp;
    if (canChange) step(direction, "touch");
    touchStart = null;
}, { passive: true });

// --- Teclado ---
const KEY_DIRECTIONS = { ArrowDown: 1, PageDown: 1, ArrowUp: -1, PageUp: -1 };

document.addEventListener("keydown", (event) => {
    if (!root.classList.contains("is-on") || event.defaultPrevented) return;
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    if ($("dialog[open]") || $(".contact-panel:popover-open, .contact-panel.is-open")) return;
    if (event.target.closest("input, textarea, select")) return;

    if (event.key === "Escape") { setOsdMenu(false); return; }
    if (event.key === "Home") { event.preventDefault(); goTo(0, { source: "keyboard" }); return; }
    if (event.key === "End") { event.preventDefault(); goTo(slides.length - 1, { source: "keyboard" }); return; }

    let direction = KEY_DIRECTIONS[event.key];
    // Espacio avanza, salvo que el foco esté en un botón o enlace (ahí "pulsa")
    if (event.key === " " && !event.target.closest("button, a")) direction = event.shiftKey ? -1 : 1;
    if (!direction) return;

    event.preventDefault();
    const slide = slides[current];
    if (atEdge(slide, direction)) {
        step(direction, "keyboard");
    } else {
        // Hay contenido por ver: se desplaza dentro de la diapositiva
        slide.scrollBy({
            top: direction * slide.clientHeight * 0.8,
            behavior: reducedMotion.matches ? "auto" : "smooth",
        });
    }
});

// --- Índice desplegable en celular ---
function setOsdMenu(open) {
    osdList.classList.toggle("is-open", open);
    osdToggle.setAttribute("aria-expanded", String(open));
}

osdToggle.addEventListener("click", () => setOsdMenu(!osdList.classList.contains("is-open")));

document.addEventListener("click", (event) => {
    if (!event.target.closest(".osd__nav")) setOsdMenu(false);
});

// --- Acciones al entrar a cada diapositiva (solo la primera vez) ---
const visited = new Set();

function onSlideEnter(slide) {
    if (visited.has(slide.id)) return;
    visited.add(slide.id);

    if (slide.id === "inicio") {
        startTypewriter();
        animateCounters();
    }
    if (slide.id === "proyectos") playPipeline();
}


/* ==========================================================================
   5. Estática de "cambio de canal"
   La textura de ruido se dibuja UNA vez en un canvas pequeño y se usa como
   imagen de fondo repetida. La animación CSS solo la desplaza a saltos, así
   que no hay que dibujar ruido en cada frame (muy barato para la GPU).
   ========================================================================== */

const crtStatic = $("#crtStatic");

(function createNoise() {
    const size = 180;
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = size;
    const ctx = canvas.getContext("2d");
    const pixels = ctx.createImageData(size, size);

    for (let i = 0; i < pixels.data.length; i += 4) {
        const value = Math.random() * 255;
        pixels.data[i] = pixels.data[i + 1] = pixels.data[i + 2] = value;
        pixels.data[i + 3] = Math.random() * 180;     // transparencia aleatoria
    }
    ctx.putImageData(pixels, 0, 0);
    crtStatic.style.setProperty("--noise", `url(${canvas.toDataURL()})`);
})();

function flashStatic() {
    if (reducedMotion.matches) return;
    // Quitar la clase, forzar un "reflow" y volver a ponerla reinicia la animación
    crtStatic.classList.remove("is-flashing");
    void crtStatic.offsetWidth;
    crtStatic.classList.add("is-flashing");
}


/* ==========================================================================
   6. Escritura del nombre
   Se "teclea" con slice(0, i). El nombre completo sigue en el HTML (con
   opacity 0 mientras se escribe) para que los lectores de pantalla siempre
   lo lean y el layout no salte.
   ========================================================================== */

const nameHeading = $(".home__name");
const nameTyped = $(".home__name-typed");
const fullName = $(".home__name-full").textContent.trim();
const TYPE_SPEED_MS = 60;

function startTypewriter() {
    if (reducedMotion.matches) return;
    nameHeading.classList.add("is-typing");
    let index = 0;

    (function typeNext() {
        index++;
        nameTyped.textContent = fullName.slice(0, index);
        if (index < fullName.length) setTimeout(typeNext, TYPE_SPEED_MS);
    })();
}


/* ==========================================================================
   7. Contadores
   Los totales se calculan desde el propio HTML: si se agrega un proyecto
   o una habilidad, el número se ajusta solo. La animación usa
   requestAnimationFrame con una curva que frena al final (ease-out).
   ========================================================================== */

const COUNTER_DURATION_MS = 1100;
const counters = $$("[data-counter]");

const counterTargets = {
    proyectos:   $$(".project").length,
    habilidades: $$(".chip").length,
    anios: new Date().getFullYear() - Number($('[data-counter="anios"]').dataset.since),
};

// Valor real desde el inicio: si la animación nunca corre, igual es correcto
counters.forEach((el) => { el.textContent = counterTargets[el.dataset.counter]; });

const easeOutCubic = (t) => 1 - Math.pow(1 - t, 3);

function animateCounters() {
    if (reducedMotion.matches) return;
    const start = performance.now();

    (function frame(now) {
        const progress = Math.min((now - start) / COUNTER_DURATION_MS, 1);
        counters.forEach((el) => {
            el.textContent = Math.round(counterTargets[el.dataset.counter] * easeOutCubic(progress));
        });
        if (progress < 1) requestAnimationFrame(frame);
    })(start);
}


/* ==========================================================================
   8. Filtro de habilidades
   Cada chip tiene data-skill="python" y cada proyecto data-skills="python json".
   Como los proyectos están en otra diapositiva, el resultado se muestra aquí
   mismo con enlaces que llevan a ella, y allá quedan resaltados.
   ========================================================================== */

const chips = $$(".chip");
const projects = $$(".project");
const projectTags = $$(".tag");
const skillStatus = $("#skillStatus");
const skillMatches = $("#skillMatches");
const skillReset = $("#skillReset");
const DEFAULT_STATUS = skillStatus.textContent;

const projectsUsing = (skill) =>
    projects.filter((project) => project.dataset.skills.split(" ").includes(skill));

// Preparación: a cada chip se le añade cuántos proyectos la usan
chips.forEach((chip) => {
    const name = chip.textContent.trim();
    const count = projectsUsing(chip.dataset.skill).length;
    chip.dataset.name = name;

    if (count > 0) {
        const badge = document.createElement("span");
        badge.className = "chip__count";
        badge.setAttribute("aria-hidden", "true");
        badge.textContent = count;
        chip.append(badge);
    } else {
        chip.classList.add("chip--unused");
    }
    chip.setAttribute("aria-label", `${name}, ${count} ${count === 1 ? "proyecto" : "proyectos"}`);
});

function clearFilter() {
    chips.forEach((chip) => chip.setAttribute("aria-pressed", "false"));
    projects.forEach((p) => p.classList.remove("is-match", "is-dimmed"));
    projectTags.forEach((tag) => tag.classList.remove("is-highlighted"));
    skillStatus.textContent = DEFAULT_STATUS;
    skillMatches.replaceChildren();
    skillReset.hidden = true;
}

function applyFilter(chip) {
    clearFilter();
    chip.setAttribute("aria-pressed", "true");

    const skill = chip.dataset.skill;
    const matches = projectsUsing(skill);

    // Solo se atenúa si hay coincidencias: atenuar todo no diría nada
    if (matches.length > 0) {
        projects.forEach((p) => {
            p.classList.toggle("is-match", matches.includes(p));
            p.classList.toggle("is-dimmed", !matches.includes(p));
        });
        projectTags.forEach((tag) => tag.classList.toggle("is-highlighted", tag.dataset.skill === skill));
    }

    skillStatus.textContent = matches.length > 0
        ? `${chip.dataset.name} aparece en ${matches.length} de ${projects.length} proyectos:`
        : `${chip.dataset.name} todavía no aparece en ninguno de estos proyectos.`;

    // Un enlace por proyecto que lleva a la diapositiva de Proyectos
    matches.forEach((project) => {
        const li = document.createElement("li");
        const link = document.createElement("button");
        link.type = "button";
        link.className = "match-link";
        link.dataset.goto = "proyectos";
        link.innerHTML = `${$(".project__title", project).textContent}<i class="fa-solid fa-arrow-down" aria-hidden="true"></i>`;
        li.append(link);
        skillMatches.append(li);
    });

    skillReset.hidden = false;
}

chips.forEach((chip) => {
    chip.addEventListener("click", () => {
        chip.getAttribute("aria-pressed") === "true" ? clearFilter() : applyFilter(chip);
    });
});

skillReset.addEventListener("click", clearFilter);


/* ==========================================================================
   9. Animación del Conversor de JSONs
   Se reproduce al entrar a Proyectos por primera vez y con cada clic.
   ========================================================================== */

const pipeline = $("#pipeline");

function playPipeline() {
    if (reducedMotion.matches) return;
    pipeline.classList.remove("is-playing");
    void pipeline.offsetWidth;             // reinicia las animaciones CSS
    pipeline.classList.add("is-playing");
}

$("#pipelineReplay").addEventListener("click", playPipeline);


/* ==========================================================================
   10. Visor de capturas
   <dialog> con showModal(): el navegador bloquea el fondo, atrapa el foco
   y cierra con Esc sin código extra.
   ========================================================================== */

const lightbox = $("#lightbox");
const lightboxImg = $("#lightboxImg");

$$("[data-zoom]").forEach((button) => {
    button.addEventListener("click", () => {
        lightboxImg.src = button.dataset.zoom;
        lightboxImg.alt = $("img", button).alt;
        lightbox.showModal();
    });
});

$("#lightboxClose").addEventListener("click", () => lightbox.close());

// Clic en el fondo oscuro (fuera de la imagen) también cierra
lightbox.addEventListener("click", (event) => {
    if (event.target === lightbox) lightbox.close();
});


/* ==========================================================================
   11. Copiar correo
   navigator.clipboard solo existe en HTTPS o localhost; como respaldo se
   usa el método antiguo con un <textarea> temporal. El mensaje "Copiado"
   solo aparece si la copia funcionó de verdad.
   ========================================================================== */

async function copyText(text) {
    if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
        return;
    }
    const temp = document.createElement("textarea");
    temp.value = text;
    temp.setAttribute("readonly", "");
    temp.style.position = "fixed";
    temp.style.opacity = "0";
    document.body.append(temp);
    temp.select();
    const ok = document.execCommand("copy");
    temp.remove();
    if (!ok) throw new Error("No se pudo copiar");
}

$$("[data-copy]").forEach((button) => {
    const label = $(".copy-label", button);
    // El texto original se guarda FUERA del evento: si se guardara dentro,
    // un doble clic rápido podría tomar "Copiado" como si fuera el original.
    const original = label.textContent;
    let timer;

    button.addEventListener("click", async () => {
        clearTimeout(timer);
        try {
            await copyText(button.dataset.copy);
            label.textContent = "Copiado";
            button.classList.add("is-done");
        } catch {
            label.textContent = "No se pudo copiar";
        }
        timer = setTimeout(() => {
            label.textContent = original;
            button.classList.remove("is-done");
        }, 1800);
    });
});


/* ==========================================================================
   12. Panel de contacto
   Con soporte de popover, el navegador hace todo. Este bloque reproduce el
   mismo comportamiento con una clase en navegadores sin soporte.
   ========================================================================== */

const contactButton = $("#contactButton");
const contactPanel = $("#contactPanel");
const supportsPopover = Object.prototype.hasOwnProperty.call(HTMLElement.prototype, "popover");

contactButton.setAttribute("aria-expanded", "false");

if (supportsPopover) {
    contactPanel.addEventListener("toggle", (event) => {
        contactButton.setAttribute("aria-expanded", String(event.newState === "open"));
    });
} else {
    const setPanel = (open) => {
        contactPanel.classList.toggle("is-open", open);
        contactButton.setAttribute("aria-expanded", String(open));
    };
    contactButton.addEventListener("click", (event) => {
        event.stopPropagation();
        setPanel(!contactPanel.classList.contains("is-open"));
    });
    $$("[popovertargetaction='hide']", contactPanel).forEach((btn) => {
        btn.addEventListener("click", () => setPanel(false));
    });
    document.addEventListener("click", (event) => {
        if (!contactPanel.contains(event.target)) setPanel(false);
    });
    document.addEventListener("keydown", (event) => {
        if (event.key === "Escape") setPanel(false);
    });
}


/* ==========================================================================
   13. Música
   ---------------------------------------------------------------------------
   Versión instrumental a volumen bajo: acompaña sin competir con el texto.
   El audio usa preload="none", así que no se descarga nada si se elige
   entrar en silencio.
   ========================================================================== */

const music = $("#music");
const musicToggle = $("#musicToggle");
const MUSIC_VOLUME = 0.3;

music.volume = MUSIC_VOLUME;

function setMusicUi(playing) {
    musicToggle.setAttribute("aria-pressed", String(playing));
    musicToggle.setAttribute("aria-label", playing ? "Pausar música" : "Reproducir música");
    $("i", musicToggle).className = playing ? "fa-solid fa-pause" : "fa-solid fa-music";
}

function playMusic() {
    // play() se llama de inmediato (dentro del clic) para cumplir la regla
    // de reproducción automática de los navegadores.
    music.play()
        .then(() => setMusicUi(true))
        .catch(() => setMusicUi(false));    // bloqueado o sin archivo: sin música
}

music.addEventListener("pause", () => setMusicUi(false));

musicToggle.addEventListener("click", () => {
    if (music.paused) playMusic();
    else music.pause();
});


/* ==========================================================================
   14. Año en los créditos
   ========================================================================== */
$("#currentYear").textContent = new Date().getFullYear();
