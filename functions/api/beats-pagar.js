import { json, paymentOrigin } from "../_lib/http.js";
import { crearPedido, paypalListo } from "../_lib/beats.js";
import { emailValido, limpio } from "../_lib/icycold.js";

// Abono (7 días de escucha completa) o compra exclusiva de un beat, en pesos con Flow o Mercado Pago.
export async function onRequestPost({ request, env }) {
  if (!env.PAYMENTS_DB) return json({ error: "Los pagos no están disponibles en este momento." }, 503);
  const d = await request.json().catch(() => null);
  if (!d || typeof d !== "object") return json({ error: "Datos no válidos." }, 400);
  const medio = ["mp", "paypal"].includes(d.medio) ? d.medio : "flow";
  if (medio === "flow" && !(env.FLOW_API_KEY && env.FLOW_SECRET_KEY)) return json({ error: "Flow no está disponible. Prueba con Mercado Pago." }, 503);
  if (medio === "mp" && !env.MP_ACCESS_TOKEN) return json({ error: "Mercado Pago no está disponible. Prueba con tarjeta." }, 503);
  if (medio === "paypal" && !paypalListo(env)) return json({ error: "PayPal todavía no está disponible. Escríbeme por Instagram a @icycoldcl." }, 503);
  const origin = paymentOrigin(env);
  if (!origin) return json({ error: "El pago no está disponible en este momento." }, 503);
  const datos = {
    tipo: d.tipo, beat: limpio(d.beat, 40), stems: Boolean(d.stems), medio, acceso: limpio(d.acceso, 60),
    nombre: limpio(d.nombre, 80), email: limpio(d.email, 160).toLowerCase(), pais: limpio(request.cf?.country, 4),
  };
  if (datos.nombre.length < 2) return json({ error: "Escribe tu nombre." }, 400);
  if (!emailValido(datos.email)) return json({ error: "Revisa tu correo: ahí te llega el acceso o el beat." }, 400);
  try {
    const { url } = await crearPedido(env, origin, datos);
    return json({ url });
  } catch (error) {
    console.log(JSON.stringify({ beats_pago_error: String(error?.message || error), medio }));
    if (error?.status) return json({ error: error.message }, error.status);
    return json({ error: "No se pudo abrir el pago. Intenta de nuevo o prueba con el otro medio." }, 502);
  }
}
