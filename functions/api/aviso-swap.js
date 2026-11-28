import { json } from "../_lib/http.js";
import { SWAP_GIFT } from "../_lib/campaign.js";
import { OFERTA, TABLA_AVISO, sha256, tablaAviso } from "../_lib/aviso-swap.js";

// Aviso único a quienes bajaron swap o tienen cuenta (28-nov-2026): la 0.12.1 no podía entrar a la cuenta
// en Mac ni en muchos Windows («Sin conexión con el servidor de swap») y su búsqueda de actualizaciones
// tampoco funcionaba, así que hay que instalar la 0.13.3 a mano. A quienes tienen swap Free se les ofrece
// además SWAP Pro a US$4.99 / $4.990 hasta OFERTA.vence (aprobado por el usuario).
// POST con Authorization: Bearer ESTUDIO_TOKEN:
//   {modo: "prueba" | "enviar", oferta: bool, destinatarios: [correo, ...]}  (máx. 100 por llamada)
//   {modo: "cupon"}  crea una vez el cupón de Payhip (solo SWAP Pro, US$5 menos) para pagar con PayPal.
// Cada correo lleva un enlace personal iceroom.cl/swap/acceso/<token> (en D1 solo va su sha256).
// "enviar" anota el envío: repetir nunca manda dos veces el aviso. Texto simple, un enlace, tono personal.

const MAX_POR_LLAMADA = 100;  // límite del envío por lotes de Resend
const USOS_CUPON = 250;
const CORREO = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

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

// El asunto y el texto evitan precios, símbolos de moneda y palabras de promoción («oferta», «descuento»):
// con eso Gmail lo mandaba a Promociones (28-nov). El precio y el pago viven en la página del enlace ?pro.
export const asunto = () => "Ya puedes volver a entrar a swap";

const usd = (c) => (c / 100).toFixed(2);

export function texto(enlace, oferta) {
  const parteOferta = oferta ? `

Como usas la versión Free, también te dejé reservado el paso a SWAP Pro con un precio especial, solo para ti y hasta ${OFERTA.venceTexto}. Pro suma Presets (tus cadenas de Ableton como presets de FL Studio) y Sesión (pasas sesiones completas entre Ableton y FL con plugins, envíos y buses). Lo activas aquí, con pago en pesos o con PayPal:

${enlace}?pro` : "";
  return `Hola,

Te escribo porque bajaste swap. Si al abrirlo te aparecía "Sin conexión con el servidor de swap", el problema era nuestro, no de tu internet, y ya lo arreglamos en la versión ${SWAP_GIFT.version}.

Por ese mismo error tu versión no puede actualizarse sola, así que esta vez hay que instalar la nueva a mano. Este es tu enlace:

${enlace}

Instálala encima de la que tienes y entra con este mismo correo. Desde ahora las actualizaciones te llegan solas.${parteOferta}

Si tienes cualquier problema, respóndeme este correo y lo vemos.

Saludos,
iceroom

--
iceroom · iceroom.cl · Te escribo porque bajaste swap con este correo. Si no quieres que te escriba más, respóndeme «no más».`;
}

async function crearCupon(env) {
  if (!env.PAYHIP_API_KEY) return json({ error: "Falta la clave de Payhip." }, 503);
  const body = new URLSearchParams({
    code: OFERTA.cuponPayhip, coupon_type: "single", product_key: OFERTA.producto,
    amount_off: String(OFERTA.antesUsd - OFERTA.usd), usage_limit: String(USOS_CUPON),
    notes: `Aviso swap 0.13.3: SWAP Pro a US$${usd(OFERTA.usd)} hasta ${OFERTA.vence.slice(0, 10)}. Desactivar al vencer.`,
  });
  const res = await fetch("https://payhip.com/api/v2/coupons", {
    method: "POST",
    headers: { "payhip-api-key": env.PAYHIP_API_KEY, "content-type": "application/x-www-form-urlencoded" },
    body,
  });
  const detalle = (await res.text()).slice(0, 400);
  if (!res.ok) {
    console.error(JSON.stringify({ aviso_cupon_error: res.status, detalle }));
    return json({ error: `Payhip respondió ${res.status}`, detalle }, 424);
  }
  return json({ modo: "cupon", creado: OFERTA.cuponPayhip, detalle });
}

export async function onRequestPost({ request, env }) {
  if (!autorizado(request, env)) return json({ error: "No autorizado." }, 401);
  const cuerpo = await request.json().catch(() => ({}));
  if (cuerpo.modo === "cupon") return crearCupon(env);
  if (!env.RESEND_API_KEY || !env.EMAIL_FROM || !env.PAYMENTS_DB) return json({ error: "Correo no configurado." }, 503);
  const modo = cuerpo.modo === "enviar" ? "enviar" : "prueba";
  const oferta = Boolean(cuerpo.oferta);
  const correos = [...new Set((cuerpo.destinatarios || []).map((c) => String(c || "").trim().toLowerCase()))]
    .filter((c) => CORREO.test(c) && c.length <= 200);
  if (!correos.length) return json({ error: "Sin destinatarios válidos." }, 400);
  if (correos.length > MAX_POR_LLAMADA) return json({ error: `Máximo ${MAX_POR_LLAMADA} por llamada.` }, 400);
  if (modo === "prueba" && correos.length > 3) return json({ error: "La prueba es para 1 a 3 correos." }, 400);

  const db = env.PAYMENTS_DB;
  await tablaAviso(db);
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
  const tokens = pendientes.map(() => tokenNuevo());
  const guardar = db.prepare(`INSERT INTO ${TABLA_AVISO} (email, token_hash, creado, oferta) VALUES (?1, ?2, ?3, ?4) ` +
    "ON CONFLICT(email) DO UPDATE SET token_hash = excluded.token_hash, creado = excluded.creado, oferta = excluded.oferta");
  await db.batch(await Promise.all(pendientes.map(async (c, i) => guardar.bind(c, await sha256(tokens[i]), ahora, oferta ? 1 : 0))));

  const res = await fetch("https://api.resend.com/emails/batch", {
    method: "POST",
    headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, "content-type": "application/json" },
    body: JSON.stringify(pendientes.map((to, i) => ({
      from: env.EMAIL_FROM,
      reply_to: env.EMAIL_REPLY_TO || "soporte@iceroom.cl",
      to: [to],
      subject: (modo === "prueba" ? "[PRUEBA] " : "") + asunto(oferta),
      text: texto(`https://iceroom.cl/swap/acceso/${tokens[i]}`, oferta),
    }))),
  });
  if (!res.ok) {
    const detalle = (await res.text()).slice(0, 300);
    console.error(JSON.stringify({ aviso_swap_error: res.status, detalle }));
    // 424 y no 502: Cloudflare reemplaza los 502 por su propia página y se perdía el motivo de Resend
    return json({ error: `Resend respondió ${res.status}`, detalle }, 424);
  }
  if (modo === "enviar") {
    const marcar = db.prepare(`UPDATE ${TABLA_AVISO} SET enviado = ?2 WHERE email = ?1`);
    await db.batch(pendientes.map((c) => marcar.bind(c, ahora)));
  }
  return json({ modo, oferta, enviados: pendientes.length, saltados: correos.length - pendientes.length });
}
