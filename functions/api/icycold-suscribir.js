import { json, paymentOrigin } from "../_lib/http.js";
import { DESCUENTO_PRIMER_MES, PLANES, iniciarMembresia, limpio, pagoDirectoListo, postulacionPorLink, tablaMembresias } from "../_lib/icycold.js";

// Desde el 30-nov-2026 solo se paga con el link personal que llega al aceptar una postulación
// (iceroom.cl/icycold?pagar=<id>.<firma>). GET ?p=… dice si el link sirve y qué plan cobra.
export async function onRequestGet({ request, env }) {
  const directo = await pagoDirectoListo(env).catch(() => false);
  const valor = new URL(request.url).searchParams.get("p");
  if (!valor) return json({ directo });
  const p = await postulacionPorLink(env, valor).catch(() => null);
  if (!p) return json({ directo, valido: false });
  const plan = PLANES[p.plan];
  // El correo va enmascarado: si el link se reenvía, no expone el correo completo.
  const [u, dom = ""] = String(p.email).split("@");
  const email = `${u.slice(0, 2)}${"•".repeat(Math.max(2, Math.min(6, u.length - 2)))}@${dom}`;
  return json({ directo, valido: true, nombre: p.nombre, email, clave: p.plan, plan: plan.nombre, precio: plan.cl, primerMes: plan.cl - DESCUENTO_PRIMER_MES });
}

// Pago de una membresía ICYCOLD en Chile (Flow): devuelve la URL para registrar la tarjeta.
export async function onRequestPost({ request, env }) {
  if (!(await pagoDirectoListo(env).catch(() => false))) return json({ error: "El pago con tarjeta no está disponible en este momento. Escríbenos a soporte@iceroom.cl." }, 503);
  const origin = paymentOrigin(env);
  if (!origin) return json({ error: "El pago no está disponible en este momento." }, 503);
  const d = await request.json().catch(() => null);
  if (!d || typeof d !== "object") return json({ error: "Datos no válidos." }, 400);
  const p = await postulacionPorLink(env, d.p).catch(() => null);
  if (!p) return json({ error: "Este link de pago no es válido o ya no está activo. Escríbenos a soporte@iceroom.cl." }, 400);
  const datos = {
    plan: p.plan,
    nombre: limpio(p.nombre, 80),
    email: limpio(p.email, 160).toLowerCase(),
    artista: limpio(p.artista, 120),
    musica: limpio(p.musica, 600),
    objetivo: limpio(p.objetivo, 2000),
    pais: limpio(request.cf?.country, 4),
  };

  const db = env.PAYMENTS_DB;
  await tablaMembresias(db);
  const activa = await db.prepare("SELECT id FROM membresias WHERE email = ?1 AND plan = ?2 AND estado IN ('activa','cobro_pendiente','cobrando')").bind(datos.email, datos.plan).first();
  if (activa) return json({ error: "Tu membresía ya está pagada. Revisa tu correo." }, 409);
  const hace = new Date(Date.now() - 3600e3).toISOString();
  const previas = await db.prepare("SELECT COUNT(*) AS n FROM membresias WHERE email = ?1 AND creado > ?2").bind(datos.email, hace).first();
  if ((previas?.n || 0) >= 5) return json({ error: "Hiciste varios intentos seguidos. Espera un rato o escríbenos a soporte@iceroom.cl." }, 429);

  try {
    const { url } = await iniciarMembresia(env, origin, datos);
    return json({ url });
  } catch (error) {
    console.log(JSON.stringify({ icycold_flow_error: String(error?.message || error), status: error?.status || 0 }));
    if (/email/i.test(String(error?.message || ""))) return json({ error: "Flow no aceptó tu correo. Escríbenos a soporte@iceroom.cl." }, 400);
    return json({ error: "No se pudo conectar con Flow. Intenta de nuevo en un momento." }, 502);
  }
}
