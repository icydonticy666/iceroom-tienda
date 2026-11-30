import { json, paymentOrigin } from "../_lib/http.js";
import { correoAvisos, enviarCorreo } from "../_lib/proyectos.js";
import { avisarPostulacionTelegram } from "../_lib/telegram.js";
import { DESCUENTO_PRIMER_MES, PLANES, avisoInmediato, linkPago, mpListo, pagoDirectoListo, tablaPostulaciones } from "../_lib/icycold.js";

// Postulación a las membresías ICYCOLD (iceroom.cl/icycold).
// Desde el 30-nov-2026 TODOS postulan (Chile e internacional). No cobra: guarda la postulación, avisa a
// icycold (correo + Discord si está ICYCOLD_DISCORD_WEBHOOK) y le confirma al artista. Al aceptarla en
// /estudio, el artista recibe por correo su link de pago personal (Chile, Flow) o el aviso de que le
// llega el link de PayPal (internacional, a mano).
export { DESCUENTO_PRIMER_MES, PLANES };

const limpio = (v, max) => String(v || "").replace(/[\u0000-\u0008\u000b-\u001f]/g, " ").trim().slice(0, max);
const clp = (n) => "$" + n.toLocaleString("es-CL");
const precioTexto = (plan, region) => region === "cl"
  ? `${clp(plan.cl - DESCUENTO_PRIMER_MES)} el primer mes, luego ${clp(plan.cl)} CLP al mes`
  : `US$${plan.usd} al mes (remoto)`;
const firma = "\n\n— icycold · iceroom\nResponde este correo si tienes cualquier duda.";

export async function onRequestPost({ request, env }) {
  if (!env.PAYMENTS_DB) return json({ error: "Las postulaciones no están disponibles en este momento." }, 503);
  const d = await request.json().catch(() => null);
  if (!d || typeof d !== "object") return json({ error: "Datos no válidos." }, 400);
  if (d.web) return json({ ok: true }); // campo trampa: lo llenan solo los bots

  const region = d.region === "int" ? "int" : "cl";
  const plan = PLANES[d.plan];
  if (!plan) return json({ error: "Elige una membresía." }, 400);
  if (region === "int" && !plan.usd) return json({ error: "La sesión en estudio es solo en Chile." }, 400);
  const nombre = limpio(d.nombre, 80);
  const email = limpio(d.email, 160).toLowerCase();
  const artista = limpio(d.artista, 120);
  const musica = limpio(d.musica, 600);
  const objetivo = limpio(d.objetivo, 2000);
  if (nombre.length < 2) return json({ error: "Escribe tu nombre." }, 400);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return json({ error: "Revisa tu correo." }, 400);
  if (musica.length < 4) return json({ error: "Déjanos un link a tu música (Spotify, YouTube, SoundCloud, Drive…)." }, 400);

  const db = env.PAYMENTS_DB;
  await tablaPostulaciones(db);
  const hace = new Date(Date.now() - 3600e3).toISOString();
  const previas = await db.prepare("SELECT COUNT(*) AS n FROM membresia_postulaciones WHERE email = ?1 AND creado > ?2").bind(email, hace).first();
  if ((previas?.n || 0) >= 3) return json({ error: "Ya recibimos tu postulación. Te respondemos pronto." }, 429);

  const pais = limpio(request.cf?.country, 4);
  const creado = new Date().toISOString();
  const r = await db.prepare("INSERT INTO membresia_postulaciones (creado, region, plan, nombre, email, artista, musica, objetivo, pais) " +
    "VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)")
    .bind(creado, region, d.plan, nombre, email, artista || null, musica, objetivo || null, pais || null).run();
  const id = r.meta?.last_row_id || "";
  const precio = precioTexto(plan, region);
  const panel = `${paymentOrigin(env) || "https://iceroom.cl"}/estudio`;

  await avisarPostulacionTelegram(env, { id, nombre, artista, email, musica, objetivo, pais, region, planNombre: plan.nombre, precio });
  await avisoInmediato(env, `🎙️ **Nueva postulación ICYCOLD #${id}**\n${nombre}${artista ? ` (${artista})` : ""} · ${plan.nombre} · ${region === "cl" ? "Chile" : "Internacional " + (pais || "")}\nMúsica: ${musica}${objetivo ? `\n> ${objetivo.slice(0, 300)}` : ""}\nRevisar: ${panel}`);

  await enviarCorreo(env, {
    to: correoAvisos(env),
    subject: `Nueva postulación ICYCOLD #${id}: ${plan.nombre} · ${nombre}`,
    text: [
      `Membresía: ${plan.nombre} (${region === "cl" ? "Chile" : "Internacional"}) · ${precio}`,
      `Nombre: ${nombre}`,
      `Correo: ${email}`,
      artista && `Artista / IG: ${artista}`,
      `Música: ${musica}`,
      objetivo && `\nQué quiere lograr:\n${objetivo}`,
      pais && `\nPaís (Cloudflare): ${pais}`,
      `\nAceptar o descartar: ${panel} → Membresías ICYCOLD · postulaciones.`,
      "Al aceptar, le llega solo su link de pago (Chile) o el aviso de que le mandas PayPal (internacional).",
    ].filter(Boolean).join("\n"),
  });

  await enviarCorreo(env, {
    to: email,
    subject: `Recibí tu postulación a ICYCOLD · ${plan.nombre}`,
    text: `Hola ${nombre}!\n\n` +
      `Recibí tu postulación a ${plan.nombre} (${precio}).\n\n` +
      "Voy a escuchar tu música personalmente y te respondo a este correo en un máximo de 48 horas. " +
      "Si calzamos, te llega ahí mismo el link para pagar el primer mes y partimos con tu primera canción.\n\n" +
      "No se ha cobrado nada." + firma,
  });

  return json({ ok: true, id });
}

// ─── Panel /estudio (Bearer ESTUDIO_TOKEN) ───────────────────────────────────
function igual(a, b) {
  if (a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}
function autorizado(request, env) {
  const clave = String(env.ESTUDIO_TOKEN || "").trim();
  const enviado = (request.headers.get("authorization") || "").replace(/^Bearer\s+/i, "").trim();
  return clave.length >= 32 && igual(enviado, clave);
}
const ESTADOS = new Set(["nueva", "aceptada", "descartada"]);

export async function onRequestGet({ request, env }) {
  if (!env.PAYMENTS_DB || !env.ESTUDIO_TOKEN) return json({ error: "Panel no configurado." }, 503);
  if (!autorizado(request, env)) return json({ error: "Clave incorrecta." }, 401);
  await tablaPostulaciones(env.PAYMENTS_DB);
  const origin = paymentOrigin(env) || "https://iceroom.cl";
  const { results } = await env.PAYMENTS_DB.prepare("SELECT * FROM membresia_postulaciones ORDER BY id DESC LIMIT 200").all();
  const filas = [];
  for (const p of results || []) {
    const plan = PLANES[p.plan];
    filas.push({ ...p, planNombre: plan ? plan.nombre : p.plan, precioCl: plan?.cl || 0, precioUsd: plan?.usd || 0,
      linkPago: p.estado === "aceptada" && p.region === "cl" && plan ? await linkPago(env, origin, p.id).catch(() => "") : "" });
  }
  return json({ postulaciones: filas, pagoListo: await pagoDirectoListo(env).catch(() => false) });
}

/**
 * Cambia el estado de una postulación (lo usan /estudio y el bot de Telegram). Al aceptar, le escribe al
 * artista con su link de pago (Chile) o el aviso de PayPal. Devuelve { ok, link, enviado, p } o { error, status }.
 */
export async function cambiarEstadoPostulacion(env, id, estado) {
  if (!ESTADOS.has(estado)) return { error: "Estado no válido.", status: 400 };
  const db = env.PAYMENTS_DB;
  await tablaPostulaciones(db);
  const p = await db.prepare("SELECT * FROM membresia_postulaciones WHERE id = ?1").bind(Number(id)).first();
  if (!p) return { error: "No existe esa postulación.", status: 404 };
  const plan = PLANES[p.plan];

  if (estado === "aceptada" && p.estado !== "aceptada") {
    let link = "";
    if (p.region === "cl") {
      if (!(await pagoDirectoListo(env).catch(() => false)) && !mpListo(env)) return { error: "Primero aprieta «Crear planes en Flow» en /estudio: sin eso el link de pago no puede cobrar.", status: 409 };
      link = await linkPago(env, paymentOrigin(env) || "https://iceroom.cl", p.id);
    }
    await db.prepare("UPDATE membresia_postulaciones SET estado = 'aceptada' WHERE id = ?1").bind(p.id).run();
    const enviado = await enviarCorreo(env, {
      to: p.email,
      subject: `Bienvenido a ICYCOLD · ${plan?.nombre || "tu membresía"}`,
      text: `Hola ${p.nombre}!\n\n` +
        "Escuché tu música y me encantaría trabajar contigo. Tu cupo está reservado.\n\n" +
        (link
          ? `Para empezar, paga el primer mes (${precioTexto(plan, "cl")}) en este link, con tarjeta o con Mercado Pago:\n${link}\n\n` +
            "Apenas pagas, te escribo para partir con tu primera canción. Desde el segundo mes se cobra solo, y puedes cancelar cuando quieras.\n\n" +
            "Garantía: si en las primeras 48 horas vemos que tu proyecto no calza, te devuelvo el 100%."
          : `En las próximas horas te mando por este correo el link de PayPal para pagar el primer mes (${plan ? precioTexto(plan, "int") : ""}). Apenas pagas, partimos con tu primera canción.`) +
        firma,
    });
    return { ok: true, link, enviado, p: { ...p, estado: "aceptada" } };
  }
  await db.prepare("UPDATE membresia_postulaciones SET estado = ?1 WHERE id = ?2").bind(estado, p.id).run();
  return { ok: true, link: "", p: { ...p, estado } };
}

export async function onRequestPatch({ request, env }) {
  if (!env.PAYMENTS_DB || !env.ESTUDIO_TOKEN) return json({ error: "Panel no configurado." }, 503);
  if (!autorizado(request, env)) return json({ error: "Clave incorrecta." }, 401);
  const d = await request.json().catch(() => ({})) || {};
  const r = await cambiarEstadoPostulacion(env, d.id, d.estado);
  if (r.error) return json({ error: r.error }, r.status);
  return json({ ok: true, link: r.link, enviado: r.enviado });
}
