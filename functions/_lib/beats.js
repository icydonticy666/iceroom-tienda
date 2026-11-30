// Catálogo de beats de ICYCOLD (1-dic-2026). iceroom.cl/icycold#beats.
// - Pre-escucha: 15 s públicos (dist/beats/<id>-15s.mp3). El beat completo nunca es público.
// - Abono $9.990: link personal de 7 días para escuchar todo (mp3 completo desde R2) y crédito de $9.990
//   que se descuenta de UNA compra dentro de esos 7 días (el beat queda en $30.000).
// - Compra exclusiva $39.990 (+$10.000 stems si el beat los tiene): el beat sale del catálogo y le llega por
//   correo el link de descarga (WAV y stems desde R2). Se reserva 30 min mientras paga, para no venderlo dos veces.
// - Cobro en pesos con Flow (pago suelto) o Mercado Pago (Checkout Pro), y en dólares con PayPal (API REST de
//   PayPal: secretos PAYPAL_CLIENT_ID y PAYPAL_SECRET; PAYPAL_SANDBOX=1 para probar).
import { flowRequest } from "./flow.js";
import { correoAvisos, enviarCorreo } from "./proyectos.js";
import { chatDe, telegramListo, tg } from "./telegram.js";

export const PRECIOS = { beat: 39990, abono: 9990, stems: 10000 };
// En dólares (PayPal) el comprador paga las comisiones: el abono a US$12.99 deja ~US$10 y el beat a US$54.99
// deja ~US$50 (pedido del usuario, 1-dic-2026). El crédito del abono se descuenta en la moneda en que se compra.
export const PRECIOS_USD = { beat: 54.99, abono: 12.99, stems: 10.99 };
export const paypalListo = (env) => Boolean(env.PAYPAL_CLIENT_ID && env.PAYPAL_SECRET);
const cent = (usd) => Math.round(usd * 100);
export const DIAS_ACCESO = 7;
const RESERVA_MIN = 30;

const ahora = () => new Date().toISOString();
const clp = (n) => "$" + Number(n).toLocaleString("es-CL");
// Montos de PayPal en centavos de USD; los demás en pesos.
const dinero = (monto, medio) => (medio === "paypal" ? `US$${(monto / 100).toFixed(2)}` : clp(monto));
const NOMBRE_MEDIO = { mp: "Mercado Pago", flow: "Flow", paypal: "PayPal" };
const b64url = (bytes) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const esc = (t) => String(t ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

export async function tablasBeats(db) {
  await db.prepare("CREATE TABLE IF NOT EXISTS beats (id TEXT PRIMARY KEY, orden INTEGER NOT NULL DEFAULT 0, titulo TEXT NOT NULL, " +
    "bpm INTEGER, tono TEXT, productor TEXT NOT NULL, duracion TEXT, preview TEXT NOT NULL, r2_wav TEXT NOT NULL, r2_mp3 TEXT NOT NULL, " +
    "r2_stems TEXT, estado TEXT NOT NULL DEFAULT 'disponible', reservado_hasta TEXT, reservado_por INTEGER, vendido_a INTEGER, drop_nombre TEXT)").run();
  await db.prepare("CREATE TABLE IF NOT EXISTS beat_pedidos (id INTEGER PRIMARY KEY AUTOINCREMENT, creado TEXT NOT NULL, actualizado TEXT, " +
    "tipo TEXT NOT NULL, beat TEXT, stems INTEGER NOT NULL DEFAULT 0, nombre TEXT NOT NULL, email TEXT NOT NULL, monto INTEGER NOT NULL, " +
    "medio TEXT NOT NULL, estado TEXT NOT NULL DEFAULT 'pendiente', ref TEXT, abono_usado INTEGER, credito_usado INTEGER NOT NULL DEFAULT 0, " +
    "vence TEXT, pais TEXT)").run();
}

async function firma(env, texto) {
  const secreto = String(env.ORDER_SECRET || "").trim();
  if (!secreto) throw new Error("Falta ORDER_SECRET.");
  const clave = await crypto.subtle.importKey("raw", new TextEncoder().encode(secreto), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return b64url(new Uint8Array(await crypto.subtle.sign("HMAC", clave, new TextEncoder().encode(texto))).slice(0, 18));
}
function igual(a, b) {
  if (!a || a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}
export const tokenAcceso = async (env, id) => `${id}.${await firma(env, `beats-acceso:${id}`)}`;
export const tokenDescarga = async (env, id) => `${id}.${await firma(env, `beats-descarga:${id}`)}`;

async function pedidoPorToken(env, valor, uso) {
  const m = /^(\d{1,9})\.([A-Za-z0-9_-]{20,30})$/.exec(String(valor || ""));
  if (!m || !igual(await firma(env, `beats-${uso}:${m[1]}`), m[2])) return null;
  await tablasBeats(env.PAYMENTS_DB);
  return env.PAYMENTS_DB.prepare("SELECT * FROM beat_pedidos WHERE id = ?1 AND estado = 'pagado'").bind(Number(m[1])).first();
}

/** Abono pagado y vigente que corresponde al link de acceso, o null. */
export async function accesoVigente(env, valor) {
  const p = await pedidoPorToken(env, valor, "acceso");
  return p && p.tipo === "abono" && p.vence && p.vence > ahora() ? p : null;
}
export const compraPorToken = async (env, valor) => {
  const p = await pedidoPorToken(env, valor, "descarga");
  return p && p.tipo === "compra" ? p : null;
};

/** Catálogo público: sin rutas de R2. `completo` solo si el link de acceso está vigente. */
export async function catalogoPublico(env, acceso) {
  await tablasBeats(env.PAYMENTS_DB);
  const { results } = await env.PAYMENTS_DB.prepare("SELECT * FROM beats ORDER BY orden, titulo").all();
  const beats = (results || []).map((b) => ({
    id: b.id, titulo: b.titulo, bpm: b.bpm, tono: b.tono, productor: b.productor, duracion: b.duracion,
    preview: b.preview, vendido: b.estado === "vendido", stems: Boolean(b.r2_stems),
  }));
  const productores = [...new Set(["icycoldcl", ...beats.map((b) => b.productor)])].map((ig) => ({ ig }));
  if (!productores.some((p) => p.ig === "darkowow")) productores.push({ ig: "darkowow" });
  return {
    drop: results?.[0]?.drop_nombre || "", productores, beats, precios: PRECIOS, preciosUsd: PRECIOS_USD,
    abonoPayhip: String(env.BEATS_ABONO_PAYHIP || ""),
    acceso: acceso ? { vence: acceso.vence, credito: !acceso.credito_usado } : null,
    medios: { flow: Boolean(env.FLOW_API_KEY && env.FLOW_SECRET_KEY), mp: Boolean(env.MP_ACCESS_TOKEN), paypal: paypalListo(env) },
  };
}

/** Crea el pedido, reserva el beat si es compra y devuelve la URL de pago (Flow o Mercado Pago). */
export async function crearPedido(env, origin, d) {
  const db = env.PAYMENTS_DB;
  await tablasBeats(db);
  const tipo = d.tipo === "compra" ? "compra" : "abono";
  const medio = ["mp", "paypal"].includes(d.medio) ? d.medio : "flow";
  const usd = medio === "paypal"; // PayPal cobra en dólares: el monto se guarda en centavos de USD
  let beat = null, monto = usd ? cent(PRECIOS_USD.abono) : PRECIOS.abono, stems = 0, abono = null;
  if (tipo === "compra") {
    beat = await db.prepare("SELECT * FROM beats WHERE id = ?1").bind(String(d.beat || "")).first();
    if (!beat || beat.estado === "vendido") throw Object.assign(new Error("Ese beat ya no está disponible."), { status: 409 });
    stems = d.stems && beat.r2_stems ? 1 : 0;
    abono = d.acceso ? await accesoVigente(env, d.acceso) : null;
    const credito = abono && !abono.credito_usado;
    monto = usd
      ? cent(PRECIOS_USD.beat) + stems * cent(PRECIOS_USD.stems) - (credito ? cent(PRECIOS_USD.abono) : 0)
      : PRECIOS.beat + stems * PRECIOS.stems - (credito ? PRECIOS.abono : 0);
  }
  const ins = await db.prepare("INSERT INTO beat_pedidos (creado, actualizado, tipo, beat, stems, nombre, email, monto, medio, abono_usado, pais) " +
    "VALUES (?1, ?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10) RETURNING id")
    .bind(ahora(), tipo, beat?.id || null, stems, d.nombre, d.email, monto, medio, abono && !abono.credito_usado ? abono.id : null, d.pais || null).first();
  const id = ins.id;
  if (beat) {
    const hasta = new Date(Date.now() + RESERVA_MIN * 60e3).toISOString();
    const r = await db.prepare("UPDATE beats SET estado = 'reservado', reservado_hasta = ?1, reservado_por = ?2 WHERE id = ?3 AND " +
      "(estado = 'disponible' OR (estado = 'reservado' AND (reservado_hasta < ?4 OR reservado_por IN (SELECT id FROM beat_pedidos WHERE email = ?5 AND estado = 'pendiente'))))")
      .bind(hasta, id, beat.id, ahora(), d.email).run();
    if (!r.meta?.changes) {
      await db.prepare("UPDATE beat_pedidos SET estado = 'anulado' WHERE id = ?1").bind(id).run();
      throw Object.assign(new Error("Alguien está comprando este beat en este momento. Prueba en unos minutos o elige otro."), { status: 409 });
    }
  }
  const asunto = tipo === "abono" ? "ICYCOLD · Abono catálogo de beats (7 días)" : `ICYCOLD · Beat ${beat.titulo} (exclusivo${stems ? " + stems" : ""})`;
  const orden = `icb-${id}`;
  if (medio === "paypal") {
    const o = await paypalPedido(env, "/v2/checkout/orders", "POST", {
      intent: "CAPTURE",
      purchase_units: [{ custom_id: orden, invoice_id: orden, description: asunto.slice(0, 120), amount: { currency_code: "USD", value: (monto / 100).toFixed(2) } }],
      payment_source: { paypal: { experience_context: {
        brand_name: "ICEROOM", user_action: "PAY_NOW", shipping_preference: "NO_SHIPPING", locale: "es-CL",
        return_url: `${origin}/api/beats-paypal?vuelta=1`, cancel_url: `${origin}/icycold?beat=cancelado#beats`,
      } } },
    }, orden);
    const aprobar = (o.links || []).find((l) => l.rel === "payer-action" || l.rel === "approve")?.href;
    if (!o.id || !aprobar) throw new Error("PayPal no devolvió el pago.");
    await db.prepare("UPDATE beat_pedidos SET ref = ?1 WHERE id = ?2").bind(String(o.id), id).run();
    return { id, url: aprobar };
  }
  if (medio === "flow") {
    const o = await flowRequest(env, "/payment/create", {
      apiKey: env.FLOW_API_KEY, commerceOrder: orden, subject: asunto.slice(0, 90), currency: "CLP", amount: String(monto), email: d.email,
      ...(env.FLOW_PAYMENT_METHOD_ID ? { paymentMethod: String(env.FLOW_PAYMENT_METHOD_ID) } : {}),
      urlConfirmation: `${origin}/api/beats-flow`, urlReturn: `${origin}/api/beats-flow?vuelta=1`,
    }, "POST");
    if (!o.url || !o.token) throw new Error("Flow no devolvió el pago.");
    await db.prepare("UPDATE beat_pedidos SET ref = ?1 WHERE id = ?2").bind(String(o.token), id).run();
    return { id, url: `${o.url}?token=${encodeURIComponent(o.token)}` };
  }
  const r = await fetch("https://api.mercadopago.com/checkout/preferences", {
    method: "POST",
    headers: { Authorization: `Bearer ${env.MP_ACCESS_TOKEN}`, "content-type": "application/json", "X-Idempotency-Key": orden },
    body: JSON.stringify({
      items: [{ id: orden, title: asunto.slice(0, 120), quantity: 1, currency_id: "CLP", unit_price: monto }],
      payer: { email: d.email, name: d.nombre },
      external_reference: orden,
      notification_url: `${origin}/api/beats-mp`,
      back_urls: { success: `${origin}/api/beats-mp?vuelta=1`, pending: `${origin}/api/beats-mp?vuelta=1`, failure: `${origin}/icycold?beat=error#beats` },
      auto_return: "approved",
      statement_descriptor: "ICEROOM",
    }),
  });
  const pref = await r.json().catch(() => ({}));
  if (!r.ok || !pref.init_point) throw new Error(`Mercado Pago ${r.status}: ${String(pref.message || "").slice(0, 120)}`);
  await db.prepare("UPDATE beat_pedidos SET ref = ?1 WHERE id = ?2").bind(String(pref.id), id).run();
  return { id, url: pref.init_point };
}

/** Flow (urlConfirmation y urlReturn): consulta el pago y lo confirma. Devuelve "ok", "pendiente" o "error". */
export async function confirmarFlow(env, token) {
  const st = await flowRequest(env, "/payment/getStatus", { apiKey: env.FLOW_API_KEY, token }, "GET");
  const m = /^icb-(\d+)$/.exec(String(st.commerceOrder || ""));
  if (!m) return "error";
  if (Number(st.status) === 1) return "pendiente";
  if (Number(st.status) !== 2) { await liberar(env, Number(m[1])); return "error"; }
  return confirmarPago(env, Number(m[1]), Math.round(Number(st.amount)), "flow", String(st.flowOrder || ""));
}

/** Mercado Pago (vuelta y notificación): consulta el pago y lo confirma. */
export async function confirmarMP(env, paymentId) {
  if (!/^\d{5,20}$/.test(String(paymentId || ""))) return "error";
  const r = await fetch(`https://api.mercadopago.com/v1/payments/${paymentId}`, { headers: { Authorization: `Bearer ${env.MP_ACCESS_TOKEN}` } });
  const p = await r.json().catch(() => ({}));
  const m = /^icb-(\d+)$/.exec(String(p.external_reference || ""));
  if (!r.ok || !m) return "error";
  if (p.status === "pending" || p.status === "in_process") return "pendiente";
  if (p.status !== "approved" || p.currency_id !== "CLP") { await liberar(env, Number(m[1])); return "error"; }
  return confirmarPago(env, Number(m[1]), Math.round(Number(p.transaction_amount)), "mp", String(p.id));
}

// ─── PayPal (API REST, Orders v2) ───────────────────────────────────────────
const paypalBase = (env) => (env.PAYPAL_SANDBOX === "1" ? "https://api-m.sandbox.paypal.com" : "https://api-m.paypal.com");

async function paypalPedido(env, ruta, metodo, cuerpo, idem) {
  const auth = await fetch(`${paypalBase(env)}/v1/oauth2/token`, {
    method: "POST",
    headers: { Authorization: `Basic ${btoa(`${String(env.PAYPAL_CLIENT_ID).trim()}:${String(env.PAYPAL_SECRET).trim()}`)}`, "content-type": "application/x-www-form-urlencoded" },
    body: "grant_type=client_credentials",
  });
  const token = (await auth.json().catch(() => ({}))).access_token;
  if (!auth.ok || !token) throw new Error(`PayPal no aceptó las credenciales (${auth.status}).`);
  const r = await fetch(`${paypalBase(env)}${ruta}`, {
    method: metodo,
    headers: { Authorization: `Bearer ${token}`, "content-type": "application/json", Prefer: "return=representation", ...(idem ? { "PayPal-Request-Id": idem } : {}) },
    body: cuerpo ? JSON.stringify(cuerpo) : undefined,
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(`PayPal ${r.status}: ${String(j.details?.[0]?.issue || j.name || "").slice(0, 80)}`), { issue: j.details?.[0]?.issue || j.name });
  return j;
}

/** Vuelta de PayPal (?token=<id de la orden>): captura el pago y lo confirma. */
export async function confirmarPayPal(env, orderId) {
  if (!/^[A-Z0-9]{10,30}$/.test(String(orderId || ""))) return "error";
  let o;
  try {
    o = await paypalPedido(env, `/v2/checkout/orders/${orderId}/capture`, "POST", {}, `cap-${orderId}`);
  } catch (error) {
    if (error.issue !== "ORDER_ALREADY_CAPTURED") throw error;
    o = await paypalPedido(env, `/v2/checkout/orders/${orderId}`, "GET");
  }
  const pu = o.purchase_units?.[0] || {};
  const cap = pu.payments?.captures?.[0];
  const m = /^icb-(\d+)$/.exec(String(cap?.custom_id || pu.custom_id || ""));
  if (!m) return "error";
  if (cap?.status === "PENDING") return "pendiente";
  if (o.status !== "COMPLETED" || cap?.status !== "COMPLETED" || cap.amount?.currency_code !== "USD") { await liberar(env, Number(m[1])); return "error"; }
  return confirmarPago(env, Number(m[1]), cent(Number(cap.amount.value)), "paypal", String(cap.id));
}

async function liberar(env, id) {
  await env.PAYMENTS_DB.prepare("UPDATE beats SET estado = 'disponible', reservado_hasta = NULL, reservado_por = NULL WHERE reservado_por = ?1 AND estado = 'reservado'").bind(id).run();
}

/** Marca el pedido pagado (una sola vez), entrega y avisa. */
export async function confirmarPago(env, id, monto, medio, pagoRef) {
  const db = env.PAYMENTS_DB;
  await tablasBeats(db);
  const p = await db.prepare("SELECT * FROM beat_pedidos WHERE id = ?1").bind(id).first();
  if (!p) return "error";
  if (p.estado === "pagado") return "ok";
  if (monto !== p.monto) {
    await db.prepare("UPDATE beat_pedidos SET estado = 'revisar', actualizado = ?1, ref = ?2 WHERE id = ?3").bind(ahora(), `${medio}:${pagoRef} monto ${monto}`, id).run();
    await avisar(env, `⚠️ Pedido de beats #${id}: el monto pagado (${dinero(monto, medio)}) no coincide con ${dinero(p.monto, p.medio)}. Revísalo.`);
    return "error";
  }
  const vence = p.tipo === "abono" ? new Date(Date.now() + DIAS_ACCESO * 864e5).toISOString() : null;
  const tomado = await db.prepare("UPDATE beat_pedidos SET estado = 'pagado', actualizado = ?1, vence = ?2, ref = ?3 WHERE id = ?4 AND estado != 'pagado'")
    .bind(ahora(), vence, `${medio}:${pagoRef}`, id).run();
  if (!tomado.meta?.changes) return "ok";
  const origin = String(env.PUBLIC_ORIGIN || "https://iceroom.cl").replace(/\/$/, "");

  if (p.tipo === "abono") {
    const link = `${origin}/icycold?escucha=${await tokenAcceso(env, id)}#beats`;
    const hasta = new Date(vence).toLocaleDateString("es-CL", { day: "numeric", month: "long", timeZone: "America/Santiago" });
    const paypal = medio === "paypal";
    const pagado = dinero(monto, medio);
    await enviarCorreo(env, { to: p.email, subject: "Tu acceso al catálogo de beats · ICYCOLD", text:
      `Hola ${p.nombre}!\n\nYa puedes escuchar todos los beats completos hasta el ${hasta}:\n${link}\n\n` +
      (paypal
        ? `Si compras un beat antes de esa fecha, tu abono se descuenta: el beat te queda en US$${(PRECIOS_USD.beat - PRECIOS_USD.abono).toFixed(2)} con PayPal (o ${clp(PRECIOS.beat - PRECIOS.abono)} en pesos). Para que se descuente, compra desde este mismo link.`
        : `Tus ${clp(PRECIOS.abono)} se descuentan si compras un beat antes de esa fecha: el beat te queda en ${clp(PRECIOS.beat - PRECIOS.abono)}. Para que se descuente, compra desde este mismo link.`) +
      "\n\n— icycold · iceroom" });
    const nombreMedio = { mp: "Mercado Pago", flow: "Flow", paypal: "PayPal" }[medio] || medio;
    await avisar(env, `🎧 <b>Abono pagado</b> · ${esc(p.nombre)} (${esc(p.email)}) · ${pagado} por ${nombreMedio}.`);
    await enviarCorreo(env, { to: correoAvisos(env), subject: `Abono catálogo de beats: ${p.nombre}`, text: `${p.nombre} (${p.email}) pagó ${pagado} por ${nombreMedio}. Acceso hasta ${hasta}.` });
    return "ok";
  }

  const beat = await db.prepare("SELECT * FROM beats WHERE id = ?1").bind(p.beat).first();
  const choque = beat && beat.estado === "vendido" && beat.vendido_a !== id;
  await db.prepare("UPDATE beats SET estado = 'vendido', vendido_a = ?1, reservado_hasta = NULL, reservado_por = NULL WHERE id = ?2 AND estado != 'vendido'").bind(id, p.beat).run();
  if (p.abono_usado) await db.prepare("UPDATE beat_pedidos SET credito_usado = 1 WHERE id = ?1").bind(p.abono_usado).run();
  if (choque) {
    await avisar(env, `⚠️ <b>Beat vendido dos veces</b>: ${esc(beat.titulo)}. El pedido #${id} de ${esc(p.email)} pagó ${dinero(monto, medio)} después de que se vendiera. Devuélvele el pago.`);
    return "ok";
  }
  const t = await tokenDescarga(env, id);
  const links = [`WAV: ${origin}/api/beats-descarga?p=${t}&f=wav`, p.stems ? `Stems: ${origin}/api/beats-descarga?p=${t}&f=stems` : ""].filter(Boolean).join("\n");
  await enviarCorreo(env, { to: p.email, subject: `Tu beat ${beat.titulo} · ICYCOLD`, text:
    `Hola ${p.nombre}!\n\nGracias por tu compra. ${beat.titulo} (${[beat.bpm && `${beat.bpm} BPM`, beat.tono].filter(Boolean).join(", ")}) ya es tuyo en exclusiva: salió del catálogo.\n\n` +
    `Descárgalo aquí (los links no vencen, guárdalos):\n${links}\n\n` +
    `Crédito: prod. @${beat.productor}. En las próximas 48 horas te llega el contrato de licencia exclusiva para firmar.\n\n— icycold · iceroom` });
  await avisar(env, `💿 <b>Beat vendido</b>: ${esc(beat.titulo)}${p.stems ? " + stems" : ""} · ${esc(p.nombre)} (${esc(p.email)}) · ${dinero(monto, medio)} por ${NOMBRE_MEDIO[medio] || medio}.\nMándale el contrato de licencia exclusiva.`);
  await enviarCorreo(env, { to: correoAvisos(env), subject: `Beat vendido: ${beat.titulo} · ${p.nombre}`, text: `${p.nombre} (${p.email}) compró ${beat.titulo}${p.stems ? " + stems" : ""} por ${dinero(monto, medio)} (${NOMBRE_MEDIO[medio] || medio}). Mándale el contrato de licencia exclusiva.` });
  return "ok";
}

/** Abono internacional pagado en Payhip con PayPal (webhook). Idempotente por id de orden de Payhip. */
export async function abonoPayhip(env, body) {
  const db = env.PAYMENTS_DB;
  await tablasBeats(db);
  const ref = `payhip:${String(body.id || "")}`;
  if (ref === "payhip:") return;
  const ya = await db.prepare("SELECT id FROM beat_pedidos WHERE ref = ?1 OR ref = ?2").bind(ref, `paypal:${ref}`).first();
  if (ya) return;
  const email = String(body.email || "").trim().toLowerCase();
  const nombre = String(body.customer_name || body.name || email.split("@")[0] || "artista").slice(0, 80);
  const monto = Math.round(Number(body.price) * 100); // centavos de USD
  const ins = await db.prepare("INSERT INTO beat_pedidos (creado, actualizado, tipo, nombre, email, monto, medio, ref) VALUES (?1, ?1, 'abono', ?2, ?3, ?4, 'paypal', ?5) RETURNING id")
    .bind(ahora(), nombre, email, monto, ref).first();
  await confirmarPago(env, ins.id, monto, "paypal", ref);
}

async function avisar(env, html) {
  if (!telegramListo(env)) return;
  try {
    const chat = await chatDe(env);
    if (chat) await tg(env, "sendMessage", { chat_id: chat, text: html, parse_mode: "HTML" });
  } catch (error) {
    console.log(JSON.stringify({ beats_telegram_error: String(error?.message || error) }));
  }
}
