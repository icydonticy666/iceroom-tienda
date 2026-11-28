import { json } from "../_lib/http.js";
import { SWAP_GIFT } from "../_lib/campaign.js";

// Aviso único a quienes bajaron swap o tienen cuenta (28-nov-2026): la 0.12.1 no podía entrar a la cuenta
// en Mac ni en muchos Windows («Sin conexión con el servidor de swap») y su búsqueda de actualizaciones
// tampoco funcionaba, así que hay que instalar la 0.13.3 a mano. Endpoint TEMPORAL: borrar después del envío.
// POST {modo: "prueba" | "enviar", destinatarios: [correo, ...]} con Authorization: Bearer ESTUDIO_TOKEN.
// "enviar" anota cada correo en D1: repetir la llamada nunca manda dos veces el mismo aviso.

const MAX_POR_LLAMADA = 100;  // límite del envío por lotes de Resend
const CORREO = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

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

export const ASUNTO = "swap: arreglamos el error «Sin conexión». Instala la versión 0.13.3";

export function texto() {
  const d = SWAP_GIFT.downloads;
  return `Hola,

Si al abrir swap te aparecía «Sin conexión con el servidor de swap» y no podías entrar, el problema era nuestro, no de tu internet. Ya está arreglado en la versión ${SWAP_GIFT.version}.

La versión que tienes no puede buscar actualizaciones por ese mismo error, así que esta vez hay que instalar la nueva a mano (toma un minuto):

Windows: ${d.windows}
Mac con Apple Silicon (M1, M2, M3, M4): ${d.macSilicon}
Mac Intel: ${d.macIntel}

Instálala encima de la que tienes y entra con tu correo. Desde esta versión las actualizaciones te llegan solas.

Si Windows muestra «Windows protegió su PC», elige «Más información» y luego «Ejecutar de todas formas».

¿Algún problema? Responde este correo y te ayudamos.

iceroom`;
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
  let pendientes = correos;
  if (modo === "enviar") {
    await db.prepare("CREATE TABLE IF NOT EXISTS aviso_swap_0133 (email TEXT PRIMARY KEY, enviado TEXT NOT NULL)").run();
    const marcas = correos.map((_, i) => `?${i + 1}`).join(",");
    const { results } = await db.prepare(`SELECT email FROM aviso_swap_0133 WHERE email IN (${marcas})`)
      .bind(...correos).all();
    const ya = new Set((results || []).map((r) => r.email));
    pendientes = correos.filter((c) => !ya.has(c));
    if (!pendientes.length) return json({ enviados: 0, saltados: correos.length });
  }

  const asunto = (modo === "prueba" ? "[PRUEBA] " : "") + ASUNTO;
  const res = await fetch("https://api.resend.com/emails/batch", {
    method: "POST",
    headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, "content-type": "application/json" },
    body: JSON.stringify(pendientes.map((to) => ({
      from: env.EMAIL_FROM,
      reply_to: env.EMAIL_REPLY_TO || "soporte@iceroom.cl",
      to: [to],
      subject: asunto,
      text: texto(),
    }))),
  });
  if (!res.ok) {
    const detalle = (await res.text()).slice(0, 300);
    console.error(JSON.stringify({ aviso_swap_error: res.status, detalle }));
    return json({ error: `Resend respondió ${res.status}`, detalle }, 502);
  }
  if (modo === "enviar") {
    const ahora = new Date().toISOString();
    const insertar = db.prepare("INSERT OR IGNORE INTO aviso_swap_0133 (email, enviado) VALUES (?1, ?2)");
    await db.batch(pendientes.map((c) => insertar.bind(c, ahora)));
  }
  return json({ modo, enviados: pendientes.length, saltados: correos.length - pendientes.length });
}
