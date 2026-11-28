import { json } from "../_lib/http.js";
import { SWAP_GIFT } from "../_lib/campaign.js";

// Aviso único a quienes bajaron swap o tienen cuenta (28-nov-2026): la 0.12.1 no podía entrar a la cuenta
// en Mac ni en muchos Windows («Sin conexión con el servidor de swap») y su búsqueda de actualizaciones
// tampoco funcionaba, así que hay que instalar la 0.13.3 a mano.
// POST {modo: "prueba" | "enviar", destinatarios: [correo, ...]} con Authorization: Bearer ESTUDIO_TOKEN.
// Cada correo lleva un enlace personal iceroom.cl/swap/acceso/<token> (en D1 solo va su sha256) que deja
// descargar a quien está en la lista. "enviar" anota el envío: repetir nunca manda dos veces el aviso.
// El correo es texto simple con un solo enlace y tono personal, para que Gmail lo deje en Principal.

export const TABLA_AVISO = "swap_aviso_0133";
const MAX_POR_LLAMADA = 100;  // límite del envío por lotes de Resend
const CORREO = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export async function sha256(texto) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(texto));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

function tokenNuevo() {
  const b = crypto.getRandomValues(new Uint8Array(24));
  return btoa(String.fromCharCode(...b)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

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

export const ASUNTO = "Ya puedes volver a entrar a swap";

export function texto(enlace) {
  return `Hola,

Te escribo porque bajaste swap. Si al abrirlo te aparecía "Sin conexión con el servidor de swap", el problema era nuestro, no de tu internet, y ya lo arreglamos en la versión ${SWAP_GIFT.version}.

Por ese mismo error tu versión no puede actualizarse sola, así que esta vez hay que instalar la nueva a mano. Este es tu enlace de descarga:

${enlace}

Instálala encima de la que tienes y entra con este mismo correo. Desde ahora las actualizaciones te llegan solas.

Si tienes cualquier problema, respóndeme este correo y lo vemos.

Saludos,
iceroom`;
}

async function tabla(db) {
  await db.prepare(`CREATE TABLE IF NOT EXISTS ${TABLA_AVISO} (email TEXT PRIMARY KEY, token_hash TEXT NOT NULL, ` +
    "creado TEXT NOT NULL, enviado TEXT)").run();
  await db.prepare(`CREATE INDEX IF NOT EXISTS ${TABLA_AVISO}_token ON ${TABLA_AVISO} (token_hash)`).run();
}

export async function onRequestPost({ request, env }) {
  if (!autorizado(request, env)) return json({ error: "No autorizado." }, 401);
  if (!env.RESEND_API_KEY || !env.EMAIL_FROM || !env.PAYMENTS_DB) return json({ error: "Correo no configurado." }, 503);
  const cuerpo = await request.json().catch(() => ({}));
  const modo = cuerpo.modo === "enviar" ? "enviar" : "prueba";
  const correos = [...new Set((cuerpo.destinatarios || []).map((c) => String(c || "").trim().toLowerCase()))]
    .filter((c) => CORREO.test(c) && c.length <= 200);
  if (!correos.length) return json({ error: "Sin destinatarios válidos." }, 400);
  if (correos.length > MAX_POR_LLAMADA) return json({ error: `Máximo ${MAX_POR_LLAMADA} por llamada.` }, 400);
  if (modo === "prueba" && correos.length > 3) return json({ error: "La prueba es para 1 a 3 correos." }, 400);

  const db = env.PAYMENTS_DB;
  await tabla(db);
  let pendientes = correos;
  if (modo === "enviar") {
    const marcas = correos.map((_, i) => `?${i + 1}`).join(",");
    const { results } = await db.prepare(`SELECT email FROM ${TABLA_AVISO} WHERE enviado IS NOT NULL AND email IN (${marcas})`)
      .bind(...correos).all();
    const ya = new Set((results || []).map((r) => r.email));
    pendientes = correos.filter((c) => !ya.has(c));
    if (!pendientes.length) return json({ modo, enviados: 0, saltados: correos.length });
  }

  // Un enlace nuevo por persona (el de una prueba anterior deja de servir).
  const ahora = new Date().toISOString();
  const origen = "https://iceroom.cl";
  const tokens = pendientes.map(() => tokenNuevo());
  const guardar = db.prepare(`INSERT INTO ${TABLA_AVISO} (email, token_hash, creado) VALUES (?1, ?2, ?3) ` +
    "ON CONFLICT(email) DO UPDATE SET token_hash = excluded.token_hash, creado = excluded.creado");
  await db.batch(await Promise.all(pendientes.map(async (c, i) => guardar.bind(c, await sha256(tokens[i]), ahora))));

  const asunto = (modo === "prueba" ? "[PRUEBA] " : "") + ASUNTO;
  const res = await fetch("https://api.resend.com/emails/batch", {
    method: "POST",
    headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, "content-type": "application/json" },
    body: JSON.stringify(pendientes.map((to, i) => ({
      from: env.EMAIL_FROM,
      reply_to: env.EMAIL_REPLY_TO || "soporte@iceroom.cl",
      to: [to],
      subject: asunto,
      text: texto(`${origen}/swap/acceso/${tokens[i]}`),
    }))),
  });
  if (!res.ok) {
    const detalle = (await res.text()).slice(0, 300);
    console.error(JSON.stringify({ aviso_swap_error: res.status, detalle }));
    return json({ error: `Resend respondió ${res.status}`, detalle }, 502);
  }
  if (modo === "enviar") {
    const marcar = db.prepare(`UPDATE ${TABLA_AVISO} SET enviado = ?2 WHERE email = ?1`);
    await db.batch(pendientes.map((c) => marcar.bind(c, ahora)));
  }
  return json({ modo, enviados: pendientes.length, saltados: correos.length - pendientes.length });
}
