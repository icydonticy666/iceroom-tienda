// ICYCOLD (iceroom.cl/icycold): selector Chile/Internacional, postulación y animaciones de entrada.
(() => {
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  // 30-nov-2026: 3 planes × 1 o 2 canciones × sesión en estudio (+$29.990, solo Chile). Mismos precios que
  // functions/_lib/icycold.js (BASES): si cambias uno, cambia el otro.
  const BASES = {
    mezcla:   { nombre: "Mezcla",           cl: [49990, 89990],   usd: [65, 110],  sesion: true },
    catalogo: { nombre: "Beat de catálogo", cl: [79990, 119990],  usd: [99, 169],  sesion: true },
    medida:   { nombre: "Beat a medida",    cl: [119990, 189990], usd: [149, 249], sesion: false },
  };
  const SESION = 29990, DESC = 10000;
  const PLANES = {};
  for (const [base, b] of Object.entries(BASES)) for (const n of [1, 2]) {
    const nombre = `${b.nombre} · ${n} ${n === 1 ? "canción" : "canciones"}`;
    PLANES[`${base}-${n}`] = { nombre, cl: b.cl[n - 1], usd: b.usd[n - 1] };
    if (b.sesion) PLANES[`${base}-${n}-s`] = { nombre: `${nombre} + sesión`, cl: b.cl[n - 1] + SESION, usd: null };
  }
  const clp = (n) => "$" + n.toLocaleString("es-CL");
  let pagoDirecto = false; // se abre cuando /api/icycold-suscribir confirma que los planes existen en Flow
  const form = $("#ic-form"), select = $("#ic-plan"), resumen = $("#ic-sum");
  let region = "cl";
  const precioDe = (k) => (region === "int" ? PLANES[k]?.usd : PLANES[k]?.cl) || 0;

  function llenarPlanes(elegido) {
    const actual = elegido || select.value;
    const claves = Object.keys(PLANES).filter((k) => precioDe(k));
    select.replaceChildren(...claves.map((k) => new Option(region === "int"
      ? `${PLANES[k].nombre} · US$${PLANES[k].usd} / mes`
      : `${PLANES[k].nombre} · ${clp(PLANES[k].cl - DESC)} el primer mes`, k)));
    if (claves.includes(actual)) select.value = actual;
    else if (actual && claves.includes(actual.replace(/-s$/, ""))) select.value = actual.replace(/-s$/, "");
    pintarResumen();
  }

  // Tarjetas: cada una arma su plan con "1 o 2 canciones" y la sesión opcional.
  const claveTarjeta = (card) => {
    const n = card.querySelector(".ic-seg [aria-checked=true]")?.dataset.n || "1";
    const ses = region === "cl" && card.querySelector("[data-sesion]")?.checked;
    return `${card.dataset.base}-${n}${ses ? "-s" : ""}`;
  };
  function pintarTarjetas() {
    for (const card of $$(".ic-plan[data-base]")) {
      const k = claveTarjeta(card), p = PLANES[k], n = k.split("-")[1];
      card.querySelector("[data-canciones]").textContent = n === "2" ? "2 canciones al mes" : "1 canción al mes";
      const caja = card.querySelector(".ic-price");
      if (region === "int") {
        caja.querySelector(".ic-first").textContent = "Precio fundador";
        caja.querySelector(".ic-was").textContent = "";
        caja.querySelector("b").textContent = `US$${p.usd}`;
        caja.querySelector("small").textContent = "al mes · remoto";
      } else {
        caja.querySelector(".ic-first").textContent = "Fundador · 1er mes −$10.000";
        caja.querySelector(".ic-was").textContent = clp(p.cl);
        caja.querySelector("b").textContent = clp(p.cl - DESC);
        caja.querySelector("small").textContent = `luego ${clp(p.cl)} CLP / mes`;
      }
    }
    for (const el of $$("[data-solo]")) el.hidden = el.dataset.solo !== region;
  }
  for (const card of $$(".ic-plan[data-base]")) {
    const seg = card.querySelector(".ic-seg");
    seg.addEventListener("click", (e) => {
      const b = e.target.closest("[data-n]"); if (!b) return;
      for (const x of seg.querySelectorAll("[data-n]")) x.setAttribute("aria-checked", String(x === b));
      pintarTarjetas();
    });
    seg.addEventListener("keydown", (e) => {
      if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
      e.preventDefault();
      const otro = seg.querySelector("[aria-checked=false]"); otro.click(); otro.focus();
    });
    card.querySelector("[data-sesion]")?.addEventListener("change", pintarTarjetas);
  }
  function pintarResumen() {
    const nombre = PLANES[select.value]?.nombre || "";
    const base = precioDe(select.value);
    const pagar = $("#ic-pagar");
    if (pagar) pagar.textContent = region === "cl" && pagoDirecto && base ? `Pagar ${clp(base - 10000)} y empezar` : "Reservar mi membresía";
    for (const el of $$("[data-modo]")) el.hidden = el.dataset.modo !== (region === "cl" && pagoDirecto ? "pago" : "reserva") || !(el.dataset.region || region).includes(region);
    if (!base) { resumen.replaceChildren(); return; }
    const b = document.createElement("b"); b.textContent = nombre;
    if (region === "int") { resumen.replaceChildren(b, `US$${base} al mes · remoto · precio fundador`); return; }
    const s = document.createElement("s"); s.textContent = clp(base);
    resumen.replaceChildren(b, s, `${clp(base - 10000)} el primer mes · luego ${clp(base)} / mes`);
  }
  select.addEventListener("change", pintarResumen);
  function ponerRegion(r, { plan } = {}) {
    region = r === "int" ? "int" : "cl";
    for (const b of $$(".ic-switch [data-region]")) b.setAttribute("aria-checked", String(b.dataset.region === region));
    for (const el of $$("[data-nota]")) el.hidden = el.dataset.nota !== region;
    const radio = form.querySelector(`input[name=region][value=${region}]`);
    if (radio) radio.checked = true;
    pintarTarjetas();
    llenarPlanes(plan);
  }

  $$(".ic-switch [data-region]").forEach((b) => b.addEventListener("click", () => ponerRegion(b.dataset.region)));
  $(".ic-switch").addEventListener("keydown", (e) => {
    if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
    e.preventDefault();
    ponerRegion(region === "cl" ? "int" : "cl");
    $(`.ic-switch [data-region=${region}]`).focus();
  });
  $$("input[name=region]", form).forEach((r) => r.addEventListener("change", () => ponerRegion(r.value)));
  $$("[data-elegir]").forEach((b) => b.addEventListener("click", () => {
    ponerRegion(region, { plan: claveTarjeta(b.closest(".ic-plan")) });
    $("#postular").scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
    setTimeout(() => form.querySelector("[name=nombre]").focus({ preventScroll: true }), 500);
  }));

  // Región inicial: ?region=int, o el país del visitante (fuera de Chile → Internacional).
  const q = new URLSearchParams(location.search).get("region");
  ponerRegion(q === "int" ? "int" : "cl");
  if (!q) {
    fetch("/api/geo", { cache: "no-store" }).then((r) => r.json()).then(({ country }) => {
      if (country && country !== "CL") ponerRegion("int");
    }).catch(() => {});
  }

  // Playlist de producciones: Spotify se incrusta; cualquier otro link se muestra como botón.
  const pl = $("#playlist"), plUrl = (pl?.dataset.playlist || "").trim();
  if (pl && /^https:\/\//.test(plUrl)) {
    const caja = $(".ic-pl-embed", pl), sp = plUrl.match(/open\.spotify\.com\/(?:intl-[a-z]+\/)?playlist\/([A-Za-z0-9]+)/);
    if (sp) {
      const f = document.createElement("iframe");
      Object.assign(f, { src: `https://open.spotify.com/embed/playlist/${sp[1]}?theme=0`, loading: "lazy", title: "Playlist de producciones de icycold" });
      f.setAttribute("allow", "autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture");
      caja.append(f);
    } else {
      const a = document.createElement("a");
      Object.assign(a, { href: plUrl, target: "_blank", rel: "noopener noreferrer", className: "ic-btn ic-btn-line", textContent: "Escuchar la playlist" });
      caja.append(a);
    }
    caja.hidden = false; $(".ic-pl-pronto", pl).hidden = true;
  }

  // Barra fija con el precio: aparece pasado el inicio y se esconde en membresías, el formulario, el cierre y el pie.
  const barra = $(".ic-bar");
  if (barra) {
    const zonas = [".ic-hero", "#membresias .ic-plans", "#postular", ".ic-final", ".ic-foot"];
    let pendiente = false;
    const revisar = () => {
      pendiente = false;
      const alto = innerHeight;
      const tapada = zonas.some((sel) => $$(sel).some((el) => {
        if (el.hidden) return false;
        const r = el.getBoundingClientRect();
        return r.bottom > 0 && r.top < alto;
      }));
      barra.classList.toggle("is-on", !tapada);
    };
    const pedir = () => { if (!pendiente) { pendiente = true; requestAnimationFrame(revisar); } };
    addEventListener("scroll", pedir, { passive: true });
    addEventListener("resize", pedir);
    revisar();
  }

  fetch("/api/icycold-suscribir", { cache: "no-store" }).then((r) => r.json()).then((j) => {
    pagoDirecto = Boolean(j.directo); pintarResumen();
  }).catch(() => {});

  // Vuelta del pago con Flow (/api/icycold-flow-tarjeta redirige con ?pago=…)
  const listo = $("#ic-done");
  function mostrarListo(indice, titulo, texto) {
    form.hidden = true;
    listo.querySelector(".ic-index").textContent = indice;
    listo.querySelector("h2").textContent = titulo;
    listo.querySelector(".ic-sub").textContent = texto;
    listo.hidden = false;
  }
  const pago = new URLSearchParams(location.search).get("pago");
  if (pago) {
    const msg = $(".ic-msg", form);
    if (pago === "ok") mostrarListo("Pago aprobado", "Bienvenido a ICYCOLD.", "Tu membresía está activa. Te llegó un correo con el comprobante y te escribo por ahí para partir con tu primera canción.");
    else if (pago === "pendiente") mostrarListo("Pago en revisión", "Tu pago se está procesando.", "Flow lo está confirmando. Apenas se apruebe te escribo por correo; no hace falta que pagues de nuevo.");
    else {
      msg.className = "ic-msg error";
      msg.textContent = pago === "rechazado" ? "Tu banco rechazó el cobro. Prueba con otra tarjeta."
        : pago === "sin-tarjeta" ? "No se registró la tarjeta. Inténtalo de nuevo."
        : "No pudimos completar el pago. Inténtalo de nuevo o escríbenos a soporte@iceroom.cl.";
    }
    history.replaceState(null, "", location.pathname + "#postular");
  }

  // Pago directo (Chile, Flow) o reserva (internacional)
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const msg = $(".ic-msg", form), boton = $("button[type=submit]", form);
    const datos = Object.fromEntries(new FormData(form).entries());
    msg.className = "ic-msg";
    $$("[aria-invalid]", form).forEach((el) => el.removeAttribute("aria-invalid"));
    const directo = region === "cl" && pagoDirecto;
    const campos = directo ? ["nombre", "email"] : ["nombre", "email", "musica"];
    const faltan = campos.map((n) => form.elements[n]).filter((el) => !el.value.trim() || !el.checkValidity());
    if (faltan.length) {
      faltan.forEach((el) => el.setAttribute("aria-invalid", "true"));
      msg.className = "ic-msg error";
      msg.textContent = directo ? "Completa tu nombre y un correo válido." : "Completa tu nombre, un correo válido y un link a tu música.";
      faltan[0].focus();
      return;
    }
    boton.disabled = true; msg.textContent = directo ? "Conectando con Flow…" : "Enviando…";
    let seVa = false;
    try {
      const r = await fetch(directo ? "/api/icycold-suscribir" : "/api/icycold-postulacion", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(datos) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error || "No se pudo enviar. Intenta de nuevo.");
      if (directo) {
        if (!/^https:\/\/(www|sandbox)\.flow\.cl\//.test(j.url || "")) throw new Error("No se pudo abrir el pago. Intenta de nuevo.");
        seVa = true; location.href = j.url; return;
      }
      form.hidden = true;
      listo.hidden = false; listo.focus();
    } catch (err) {
      msg.className = "ic-msg error"; msg.textContent = err.message;
    } finally { if (!seVa) boton.disabled = false; }
  });

  // Animaciones de entrada
  if (!matchMedia("(prefers-reduced-motion: reduce)").matches && "IntersectionObserver" in window) {
    const grupos = [".ic-hero-text > *", ".ic-stats > div", ".ic-head", ".ic-card", ".ic-tracks li", ".ic-steps li", ".ic-apply-side", ".ic-form", ".ic-faq details"];
    const io = new IntersectionObserver((entradas) => {
      for (const en of entradas) if (en.isIntersecting) { en.target.classList.add("is-in"); io.unobserve(en.target); }
    }, { rootMargin: "0px 0px -8% 0px" });
    for (const sel of grupos) $$(sel).forEach((el, i) => {
      if (el.classList.contains("ic-word")) return;
      el.dataset.rv = ""; el.style.setProperty("--d", `${Math.min(i, 6) * 0.07}s`); io.observe(el);
    });
    document.documentElement.classList.add("ic-anim");
  }
})();
