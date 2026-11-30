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
    if (typeof pintarBeats === "function") pintarBeats();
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

  // Playlist de producciones: Spotify y Apple Music se incrustan; cualquier otro link se muestra como botón.
  // Catálogo de beats (/api/beats), con el estilo del reproductor de Samply. Sin acceso, cada beat suena 15 s
  // (el archivo público ya viene cortado) y se bloquea con la invitación a abonar o comprar. Con el link de
  // acceso del abono (?escucha=…, se recuerda en este navegador) suena completo desde /api/beats-audio.
  // Checkout propio (#bk-sheet): Webpay (Flow) y Mercado Pago en pesos, PayPal en dólares (/api/beats-pagar).
  const PREESCUCHA = 15;
  var bt = $("#beats"); // var: pintarBeats() se llama desde ponerRegion antes de llegar aquí
  var catalogo = null, actual = -1, acceso = "", modoCompra = "abono", conStems = false;
  const audio = new Audio();
  const bloqueados = new Set();
  const mmss = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
  const usd = (n) => `US$${Number(n).toFixed(2)}`;
  const credito = () => Boolean(catalogo?.acceso?.credito);
  // Totales del pedido abierto, en pesos y en dólares (el servidor vuelve a calcularlos).
  function totales() {
    const p = catalogo.precios, u = catalogo.preciosUsd, b = catalogo.beats[actual];
    if (modoCompra === "abono") return { clp: p.abono, usd: u.abono };
    const s = conStems && b?.stems;
    return {
      clp: p.beat + (s ? p.stems : 0) - (credito() ? p.abono : 0),
      usd: Math.round((u.beat + (s ? u.stems : 0) - (credito() ? u.abono : 0)) * 100) / 100,
    };
  }
  function pintarBeats() {
    if (!bt || !catalogo) return;
    const int = region === "int", p = catalogo.precios, u = catalogo.preciosUsd;
    for (const el of $$("[data-bt=abono]", bt)) el.textContent = int ? usd(u.abono) : clp(p.abono);
    for (const el of $$("[data-bt=stems]", bt)) el.textContent = int ? usd(u.stems) : clp(p.stems);
    for (const el of $$("[data-bt=precio]", bt)) el.textContent = int ? usd(u.beat - (credito() ? u.abono : 0)) : clp(p.beat - (credito() ? p.abono : 0));
    if (!$("#bk-sheet").hidden) pintarPedido();
  }
  function fila(b, i) {
    const li = document.createElement("li");
    li.className = "bt-fila" + (b.vendido ? " is-vendido" : "");
    li.innerHTML = `
      <button type="button" class="bt-pista">
        <span class="bt-n"><span class="bt-num"></span><span class="bt-eq" aria-hidden="true"><i></i><i></i><i></i></span></span>
        <span class="bt-info"><span class="bt-nombre"></span><span class="bt-meta"></span></span>
      </button>
      <span class="bt-dur"></span>
      <button type="button" class="bt-comprar"></button>`;
    $(".bt-num", li).textContent = i + 1;
    $(".bt-nombre", li).textContent = b.titulo;
    $(".bt-meta", li).textContent = [b.bpm && `${b.bpm} BPM`, b.tono, b.productor && `prod. @${b.productor}`].filter(Boolean).join(" · ");
    $(".bt-dur", li).textContent = b.vendido ? "Vendido" : b.duracion || "";
    const comprar = $(".bt-comprar", li);
    if (b.vendido) { comprar.remove(); $(".bt-pista", li).disabled = true; }
    else {
      comprar.innerHTML = `Comprar <span data-bt="precio"></span>`;
      comprar.addEventListener("click", () => { if (actual !== i) { audio.pause(); actual = i; marcar(); } abrirCheckout("compra"); });
    }
    $(".bt-pista", li).addEventListener("click", () => (actual === i && !audio.paused ? pausar() : tocar(i)));
    return li;
  }
  const filas = () => $$(".bt-fila", bt);
  function marcar() {
    filas().forEach((li, i) => {
      li.classList.toggle("is-actual", i === actual);
      li.classList.toggle("is-sonando", i === actual && !audio.paused);
      li.classList.toggle("is-bloqueado", bloqueados.has(i));
    });
    $("#bt-play").classList.toggle("is-pausa", !audio.paused);
    $("#bt-play").setAttribute("aria-label", audio.paused ? "Reproducir" : "Pausar");
  }
  function panel(ver) {
    $("#bt-lock").hidden = !ver;
    $("#bt-nota").hidden = true;
    if (ver && catalogo.beats[actual]) $("#bt-lock-nombre").textContent = catalogo.beats[actual].titulo;
  }
  const completo = () => Boolean(catalogo?.acceso);
  function tocar(i) {
    const b = catalogo.beats[i];
    if (!b || b.vendido) return;
    if (actual !== i) {
      audio.src = completo() ? `/api/beats-audio?b=${encodeURIComponent(b.id)}&a=${encodeURIComponent(acceso)}` : b.preview;
      actual = i; $("#bt-prog").style.width = "0%"; $("#bt-t").textContent = "0:00";
      $("#bt-total").textContent = completo() ? b.duracion || "" : mmss(PREESCUCHA);
    }
    if (bloqueados.has(i)) { audio.pause(); panel(true); marcar(); return; }
    panel(false);
    audio.play().catch(() => {}).finally(marcar);
  }
  function pausar() { audio.pause(); marcar(); }
  function bloquear() {
    audio.pause();
    if (completo()) { marcar(); return; }
    bloqueados.add(actual);
    $("#bt-prog").style.width = "100%";
    panel(true);
    marcar();
  }
  function saltar(paso) {
    const n = catalogo.beats.length;
    for (let k = 1; k <= n; k++) {
      const j = (actual + paso * k + n * 2) % n;
      if (!catalogo.beats[j].vendido) return tocar(j);
    }
  }
  audio.addEventListener("timeupdate", () => {
    if (actual < 0) return;
    const largo = completo() ? audio.duration || 1 : PREESCUCHA;
    const t = Math.min(audio.currentTime, largo);
    $("#bt-prog").style.width = `${(t / largo) * 100}%`;
    $("#bt-t").textContent = mmss(t);
    if (!completo() && audio.currentTime >= PREESCUCHA) bloquear();
  });
  audio.addEventListener("ended", () => { if (actual >= 0) bloquear(); });
  audio.addEventListener("play", marcar);
  audio.addEventListener("pause", marcar);

  // ─── Checkout ───
  const sheet = $("#bk-sheet");
  const estado = (t) => { $("#bk-estado").textContent = t || ""; };
  function abrirCheckout(tipo) {
    modoCompra = tipo; conStems = false;
    const b = catalogo.beats[actual], abono = tipo === "abono";
    audio.pause(); marcar();
    $("#bk-drop").textContent = `Catálogo · ${catalogo.drop || "beats"}`;
    $("#bk-arte-letra").textContent = abono ? "∞" : (b?.titulo || "").slice(0, 1);
    $("#bk-tipo").textContent = abono ? "Acceso · 7 días" : `Beat exclusivo · prod. @${b.productor}`;
    $("#bk-titulo").textContent = abono ? "Todos los beats, completos" : b.titulo;
    $("#bk-meta").textContent = abono ? `${catalogo.beats.filter((x) => !x.vendido).length} beats disponibles esta semana` : [b.bpm && `${b.bpm} BPM`, b.tono, b.duracion].filter(Boolean).join(" · ");
    $("#bk-desc").textContent = abono
      ? "Escucha cada beat de principio a fin durante 7 días, desde cualquier dispositivo, con tu link personal."
      : "Es tuyo en exclusiva: sale del catálogo apenas pagas y nadie más lo puede comprar.";
    $("#bk-inc").replaceChildren(...(abono
      ? ["Link personal por 7 días", "Todos los beats completos", "El abono se descuenta si compras un beat"]
      : ["WAV en alta calidad", "Licencia exclusiva (contrato por correo)", `Crédito: prod. @${b.productor}`, "Descarga inmediata por correo"]
    ).map((t) => Object.assign(document.createElement("li"), { textContent: t })));
    $("#bk-entrega").textContent = abono ? "Te llega al correo apenas se confirma el pago." : "Producto digital · lo recibes al confirmar el pago.";
    $("#bk-stems").hidden = abono || !b?.stems;
    $("#bk-stems").setAttribute("aria-pressed", "false");
    estado("");
    pintarPedido();
    sheet.hidden = false;
    document.documentElement.classList.add("bk-abierto");
    $(".bk-card", sheet).focus();
  }
  function cerrarCheckout() {
    sheet.hidden = true;
    document.documentElement.classList.remove("bk-abierto");
  }
  function pintarPedido() {
    const p = catalogo.precios, u = catalogo.preciosUsd, t = totales(), int = region === "int";
    const b = catalogo.beats[actual], s = modoCompra === "compra" && conStems && b?.stems;
    $("#bk-total-label").textContent = int ? "Total en USD · PayPal" : "Total en pesos chilenos";
    $("#bk-total").textContent = int ? usd(t.usd) : clp(t.clp);
    $("#bk-total-alt").textContent = int ? "" : (catalogo.medios?.paypal ? `o ${usd(t.usd)} con PayPal` : "");
    const lineas = modoCompra === "abono"
      ? [["Abono · 7 días", int ? usd(u.abono) : clp(p.abono)]]
      : [["Beat exclusivo", int ? usd(u.beat) : clp(p.beat)], s && ["Stems", `+${int ? usd(u.stems) : clp(p.stems)}`], credito() && ["Tu abono", `−${int ? usd(u.abono) : clp(p.abono)}`]].filter(Boolean);
    $("#bk-lineas").replaceChildren(...lineas.map(([a, v]) => { const li = document.createElement("li"); li.innerHTML = "<span></span><span></span>"; li.children[0].textContent = a; li.children[1].textContent = v; return li; }));
    $("#bk-stems-precio").textContent = `+${int ? usd(u.stems) : clp(p.stems)}`;
    for (const el of $$("[data-m=clp]", sheet)) el.textContent = clp(t.clp);
    for (const el of $$("[data-m=usd]", sheet)) el.textContent = usd(t.usd);
    const m = catalogo.medios || {};
    for (const btn of $$(".bk-medio", sheet)) {
      const medio = btn.dataset.medio;
      btn.hidden = !m[medio] || (int && medio !== "paypal");
    }
    $("#bk-monedas").textContent = int ? "USD" : m.paypal ? "CLP · USD" : "CLP";
    if (int && !m.paypal) estado("Los pagos internacionales con PayPal se habilitan muy pronto. Escríbeme por Instagram a @icycoldcl.");
  }
  async function pagar(medio, btn) {
    const nombre = $("#bk-nombre").value.trim(), email = $("#bk-email");
    if (nombre.length < 2) { estado("Escribe tu nombre."); $("#bk-nombre").focus(); return; }
    if (!email.value.trim() || !email.checkValidity()) { estado("Escribe un correo válido: ahí te llega lo que compras."); email.focus(); return; }
    $$(".bk-medio", sheet).forEach((x) => (x.disabled = true));
    btn.classList.add("is-cargando");
    estado({ flow: "Conectando con Webpay…", mp: "Conectando con Mercado Pago…", paypal: "Conectando con PayPal…" }[medio]);
    try {
      const r = await fetch("/api/beats-pagar", { method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify({ tipo: modoCompra, beat: catalogo.beats[actual]?.id, stems: modoCompra === "compra" && conStems, nombre, email: email.value.trim(), medio, acceso }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error || "No se pudo abrir el pago.");
      if (!/^https:\/\/([a-z0-9-]+\.)*(flow\.cl|mercadopago\.(cl|com)|paypal\.com)\//i.test(j.url || "")) throw new Error("No se pudo abrir el pago.");
      location.href = j.url;
    } catch (err) {
      estado(err.message);
      $$(".bk-medio", sheet).forEach((x) => (x.disabled = false));
      btn.classList.remove("is-cargando");
    }
  }

  if (bt) {
    $("#bt-play").addEventListener("click", () => (audio.paused ? tocar(actual < 0 ? 0 : actual) : pausar()));
    $("#bt-prev").addEventListener("click", () => saltar(-1));
    $("#bt-next").addEventListener("click", () => saltar(1));
    $("[data-abono]", bt).addEventListener("click", () => abrirCheckout("abono"));
    $("#bt-invita [data-comprar]").addEventListener("click", () => abrirCheckout("compra"));
    $("#bk-x").addEventListener("click", cerrarCheckout);
    sheet.addEventListener("click", (e) => { if (e.target === sheet) cerrarCheckout(); });
    document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !sheet.hidden) cerrarCheckout(); });
    $("#bk-stems").addEventListener("click", (e) => {
      conStems = !conStems;
      e.currentTarget.setAttribute("aria-pressed", String(conStems));
      pintarPedido();
    });
    $$(".bk-medio", sheet).forEach((btn) => btn.addEventListener("click", () => pagar(btn.dataset.medio, btn)));

    // Link de acceso del abono: se guarda en este navegador para que siga funcionando los 7 días.
    const q = new URLSearchParams(location.search);
    try {
      if (q.get("escucha")) localStorage.setItem("icycold-escucha", q.get("escucha"));
      acceso = q.get("escucha") || localStorage.getItem("icycold-escucha") || "";
    } catch { acceso = q.get("escucha") || ""; }
    const aviso = {
      ok: "¡Pago aprobado! Revisa tu correo: ahí te llegó tu acceso o tu beat.",
      pendiente: "Tu pago se está procesando. Apenas se apruebe te llega el correo.",
      error: "No se completó el pago. Puedes intentarlo de nuevo o probar con otro medio.",
      cancelado: "Cancelaste el pago. No se cobró nada.",
    }[q.get("beat")];
    if (aviso || q.get("escucha")) history.replaceState(null, "", location.pathname + "#beats");

    fetch(`/api/beats${acceso ? `?a=${encodeURIComponent(acceso)}` : ""}`, { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)).then((c) => {
      if (!c?.beats?.length) return;
      catalogo = c;
      if (acceso && !c.acceso) { try { localStorage.removeItem("icycold-escucha"); } catch {} acceso = ""; }
      $("#bt-drop").textContent = c.drop || "";
      $("#bt-drop-nombre").textContent = c.drop || "";
      const prods = $("#bt-prods");
      (c.productores || []).forEach((p, i) => {
        if (i) prods.append(" · ");
        const a = document.createElement("a");
        Object.assign(a, { href: `https://www.instagram.com/${p.ig}/`, target: "_blank", rel: "noopener noreferrer", textContent: `@${p.ig}` });
        prods.append(a);
      });
      $("#bt-lista").replaceChildren(...c.beats.map(fila));
      const msg = aviso || (c.acceso ? `Tienes acceso completo hasta el ${new Date(c.acceso.vence).toLocaleDateString("es-CL", { day: "numeric", month: "long" })}.${c.acceso.credito ? " Tu abono se descuenta si compras un beat." : ""}` : "");
      if (msg) { $("#bt-aviso").textContent = msg; $("#bt-aviso").hidden = false; }
      if (c.acceso) $(".bt-reglas", bt).textContent = "Escuchas los beats completos. Compra exclusiva: el beat sale del catálogo y es solo tuyo.";
      $("#bt-total").textContent = c.acceso ? "" : mmss(PREESCUCHA);
      pintarBeats();
      marcar();
      bt.hidden = false;
      if (aviso || c.acceso) requestAnimationFrame(() => bt.scrollIntoView());
    }).catch(() => {});
  }

  const pl = $("#playlist"), plUrl = (pl?.dataset.playlist || "").trim();
  if (pl && /^https:\/\//.test(plUrl)) {
    const caja = $(".ic-pl-embed", pl), sp = plUrl.match(/open\.spotify\.com\/(?:intl-[a-z]+\/)?playlist\/([A-Za-z0-9]+)/);
    const am = plUrl.match(/^https:\/\/music\.apple\.com\/([a-z]{2}\/playlist\/[^?#\s]+\/pl\.[A-Za-z0-9.-]+)/);
    if (sp || am) {
      const f = document.createElement("iframe");
      const src = sp ? `https://open.spotify.com/embed/playlist/${sp[1]}?theme=0` : `https://embed.music.apple.com/${am[1]}`;
      Object.assign(f, { src, loading: "lazy", title: "Playlist de producciones de icycold" });
      if (am) f.setAttribute("sandbox", "allow-forms allow-popups allow-same-origin allow-scripts allow-storage-access-by-user-activation allow-top-navigation-by-user-activation");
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
    const zonas = [".ic-hero", "#membresias .ic-plans", "#beats", "#postular", ".ic-final", ".ic-foot"];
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

  // Vuelta del pago con Flow (/api/icycold-flow-tarjeta redirige con ?pago=…)
  const listo = $("#ic-done");
  function mostrarListo(indice, titulo, texto) {
    form.hidden = true;
    listo.querySelector(".ic-index").textContent = indice;
    listo.querySelector("h2").textContent = titulo;
    listo.querySelector(".ic-sub").textContent = texto;
    listo.hidden = false;
  }
  const params = new URLSearchParams(location.search);
  const pago = params.get("pago");
  if (pago) {
    const msg = $(".ic-msg", form);
    if (pago === "ok") mostrarListo("Pago aprobado", "Bienvenido a ICYCOLD.", "Tu membresía está activa. Te llegó un correo con el comprobante y te escribo por ahí para partir con tu primera canción.");
    else if (pago === "pendiente") mostrarListo("Pago en revisión", "Tu pago se está procesando.", "Flow lo está confirmando. Apenas se apruebe te escribo por correo; no hace falta que pagues de nuevo.");
    else {
      msg.className = "ic-msg error";
      msg.textContent = pago === "rechazado" ? "Tu banco rechazó el cobro. Vuelve a abrir el link de tu correo y prueba con otra tarjeta."
        : pago === "sin-tarjeta" ? "No se registró la tarjeta. Vuelve a abrir el link de tu correo e inténtalo de nuevo."
        : "No pudimos completar el pago. Vuelve a abrir el link de tu correo o escríbenos a soporte@iceroom.cl.";
    }
    history.replaceState(null, "", location.pathname + "#postular");
  }

  // Link de pago personal (llega por correo cuando icycold acepta la postulación): ?pagar=<id>.<firma>
  const linkPago = params.get("pagar");
  // Qué incluye cada plan, para el resumen del checkout (mismo texto que las tarjetas).
  function incluye(clave) {
    const [base, n, s] = clave.split("-");
    const items = [n === "2" ? "2 canciones al mes" : "1 canción al mes"];
    if (base === "catalogo") items.push("Un beat de mi catálogo, adaptado a tu canción");
    if (base === "medida") items.push("Un beat hecho desde cero para ti", "Sesión en estudio por canción", "Dirección artística");
    if (s === "s") items.push("Sesión en estudio de 2 h al mes · Santiago");
    if (base !== "medida") items.push("Edición vocal");
    items.push("Mezcla y master");
    return items;
  }
  if (linkPago) {
    document.documentElement.classList.add("ic-modo-pago");
    const ck = $("#checkout"); ck.hidden = false;
    const msg = $("#ic-pago-msg"), boton = $("#ic-pago-btn");
    const error = (t) => { msg.className = "ic-msg error"; msg.textContent = t; boton.textContent = "Pago no disponible"; };
    msg.textContent = "Revisando tu link…";
    scrollTo(0, 0);
    fetch(`/api/icycold-suscribir?p=${encodeURIComponent(linkPago)}`, { cache: "no-store" }).then((r) => r.json()).then((j) => {
      if (!j.valido) return error("Este link de pago no es válido o ya no está activo. Escríbenos a soporte@iceroom.cl.");
      $("#ck-titulo").textContent = `${j.nombre}, tu cupo está listo.`;
      $("#ck-nombre").textContent = j.nombre;
      $("#ck-email").textContent = j.email;
      $("#ck-plan").textContent = j.plan;
      $("#ck-inc").replaceChildren(...incluye(j.clave || "").map((t) => Object.assign(document.createElement("li"), { textContent: t })));
      const prox = new Date(); prox.setMonth(prox.getMonth() + 1);
      $("#ck-prox-l").textContent = `Desde el ${prox.toLocaleDateString("es-CL", { day: "numeric", month: "long" })}`;
      $("#ck-prox").textContent = `${clp(j.precio)} / mes`;
      $("#ck-mensual").textContent = `${clp(j.precio)} / mes`;
      datosPago = j;
      // Solo se ofrecen los medios que están activos; si hay uno solo, queda elegido.
      for (const [medio, ok] of [["flow", j.flow], ["mp", j.mp]]) {
        const op = $(`.ck-metodo[data-medio=${medio}]`);
        op.hidden = !ok;
        op.querySelector("input").disabled = !ok;
      }
      if (!j.flow && j.mp) $(".ck-metodo[data-medio=mp] input").checked = true;
      if (!j.flow && !j.mp) return error("El pago no está disponible en este momento. Escríbenos a soporte@iceroom.cl.");
      pintarMedio();
      boton.disabled = false; msg.textContent = "";
    }).catch(() => error("No pudimos revisar tu link. Recarga la página."));

    let datosPago = null;
    const medio = () => $("input[name=ck-metodo]:checked")?.value || "flow";
    // Flow: primer mes con −$10.000. Mercado Pago: precio mensual desde el primer mes (su suscripción no permite otro primer cobro).
    function pintarMedio() {
      if (!datosPago) return;
      const mp = medio() === "mp", hoy = mp ? datosPago.precio : datosPago.primerMes;
      $("#ck-desc").hidden = mp;
      $("#ck-hoy").textContent = clp(hoy);
      $("#ck-mp").hidden = !mp;
      for (const op of $$(".ck-metodo")) op.classList.toggle("is-on", op.querySelector("input").checked);
      boton.textContent = mp ? `Continuar a Mercado Pago · ${clp(hoy)}` : `Pagar ${clp(hoy)}`;
    }
    $$("input[name=ck-metodo]").forEach((r) => r.addEventListener("change", pintarMedio));

    boton.addEventListener("click", async () => {
      const mp = medio() === "mp", emailMP = $("#ck-mp-email");
      if (mp && !emailMP.checkValidity() || mp && !emailMP.value.trim()) {
        emailMP.setAttribute("aria-invalid", "true"); emailMP.focus();
        msg.className = "ic-msg error"; msg.textContent = "Escribe el correo de tu cuenta de Mercado Pago."; return;
      }
      emailMP.removeAttribute("aria-invalid");
      boton.disabled = true; msg.className = "ic-msg"; msg.textContent = mp ? "Conectando con Mercado Pago…" : "Conectando con Flow…";
      try {
        const r = await fetch("/api/icycold-suscribir", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ p: linkPago, medio: medio(), emailMP: emailMP.value.trim() }) });
        const j = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(j.error || "No se pudo abrir el pago. Intenta de nuevo.");
        const destino = mp ? /^https:\/\/([a-z]+\.)?mercadopago\.(cl|com)\//i : /^https:\/\/(www|sandbox)\.flow\.cl\//;
        if (!destino.test(j.url || "")) throw new Error("No se pudo abrir el pago. Intenta de nuevo.");
        location.href = j.url;
      } catch (err) { msg.className = "ic-msg error"; msg.textContent = err.message; boton.disabled = false; }
    });
  }

  // Postulación (Chile e internacional). El pago llega después, con el link personal.
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const msg = $(".ic-msg", form), boton = $("button[type=submit]", form);
    const datos = Object.fromEntries(new FormData(form).entries());
    msg.className = "ic-msg";
    $$("[aria-invalid]", form).forEach((el) => el.removeAttribute("aria-invalid"));
    const faltan = ["nombre", "email", "musica"].map((n) => form.elements[n]).filter((el) => !el.value.trim() || !el.checkValidity());
    if (faltan.length) {
      faltan.forEach((el) => el.setAttribute("aria-invalid", "true"));
      msg.className = "ic-msg error";
      msg.textContent = "Completa tu nombre, un correo válido y un link a tu música.";
      faltan[0].focus();
      return;
    }
    boton.disabled = true; msg.textContent = "Enviando…";
    try {
      const r = await fetch("/api/icycold-postulacion", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(datos) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error || "No se pudo enviar. Intenta de nuevo.");
      form.hidden = true;
      listo.hidden = false; listo.focus();
    } catch (err) {
      msg.className = "ic-msg error"; msg.textContent = err.message;
    } finally { boton.disabled = false; }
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
