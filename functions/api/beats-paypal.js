import { siteOrigin } from "../_lib/http.js";
import { confirmarPayPal, paypalListo } from "../_lib/beats.js";

// Vuelta de PayPal después de aprobar el pago (?vuelta=1&token=<id de la orden>): captura y confirma.
export async function onRequestGet({ request, env }) {
  const url = new URL(request.url);
  let r = "error";
  if (paypalListo(env)) {
    try { r = await confirmarPayPal(env, url.searchParams.get("token")); } catch (error) { console.log(JSON.stringify({ beats_paypal_error: String(error?.message || error) })); }
  }
  return Response.redirect(`${siteOrigin(request, env)}/icycold?beat=${r}#beats`, 303);
}
