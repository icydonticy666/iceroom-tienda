import { json, paymentOrigin } from "../_lib/http.js";
import { DESCUENTO_PRIMER_MES, PLANES, emailValido, iniciarMembresia, iniciarMembresiaMP, limpio, mpListo, pagoDirectoListo, postulacionPorLink, tablaMembresias } from "../_lib/icycold.js";

// Desde el 30-nov-2026 solo se paga con el link personal que llega al aceptar una postulación
// (iceroom.cl/icycold?pagar=<id>.<firma>). Medios: tarjeta vía Flow (primer mes −$10.000) o
// suscripción de Mercado Pago (precio completo desde el primer mes).
// GET ?p=… dice si el link sirve, qué plan cobra y qué medios están disponibles.
export async function onRequestGet({ request, env }) {
  const flow = await pagoDirectoListo(env).catch(() => false);
  const mp = mpListo(env);
  const valor = new URL(request.url).searchParams.get("p");
  if (!valor) return json({ directo: flow || mp });
  const p = await postulacionPorLink(env, valor).catch(() => null);
  if (!p) return json({ directo: flow || mp, valido: false });
  const plan = PLANES[p.plan];
  // El correo va enmascarado: si el link se reenvía, no expone el correo completo.
  const [u, dom = ""] = String(p.email).split("@");
  const email = `${u.slice(0, 2)}${"•".repeat(Math.max(2, Math.min(6, u.length - 2)))}@${dom}`;
  return json({ directo: flow || mp, flow, mp, valido: true, nombre: p.nombre, email, clave: p.plan, plan: plan.nombre, precio: plan.cl, primerMes: plan.cl - DESCUENTO_PRIMER_MES });
}

// Devuelve la URL para pagar: registro de tarjeta en Flow o autorización de la suscripción en Mercado Pago.
export async function onRequestPost({ request, env }) {
  const d = await request.json().catch(() => null);
  if (!d || typeof d !== "object") return json({ error: "Datos no válidos." }, 400);
  const medio = d.medio === "mp" ? "mp" : "flow";
  const disponible = medio === "mp" ? mpListo(env) : await pagoDirectoListo(env).catch(() => false);
  if (!disponible) return json({ error: "Ese medio de pago no está disponible en este momento. Escríbenos a soporte@iceroom.cl." }, 503);
  const origin = paymentOrigin(env);
  if (!origin) return json({ error: "El pago no está disponible en este momento." }, 503);
  const p = await postulacionPorLink(env, d.p).catch(() => null);
  if (!p) return json({ error: "Este link de pago no es válido o ya no está activo. Escríbenos a soporte@iceroom.cl." }, 400);
  const emailMP = limpio(d.emailMP, 160).toLowerCase();
  if (medio === "mp" && !emailValido(emailMP)) return json({ error: "Escribe el correo de tu cuenta de Mercado Pago." }, 400);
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
    const { url } = medio === "mp" ? await iniciarMembresiaMP(env, origin, datos, emailMP) : await iniciarMembresia(env, origin, datos);
    return json({ url });
  } catch (error) {
    console.log(JSON.stringify({ icycold_pago_error: String(error?.message || error), medio, status: error?.status || 0 }));
    if (medio === "mp") return json({ error: "Mercado Pago no aceptó la suscripción. Revisa que el correo sea el de tu cuenta de Mercado Pago o paga con tarjeta." }, 502);
    if (/email/i.test(String(error?.message || ""))) return json({ error: "Flow no aceptó tu correo. Escríbenos a soporte@iceroom.cl." }, 400);
    return json({ error: "No se pudo conectar con Flow. Intenta de nuevo en un momento." }, 502);
  }
}
