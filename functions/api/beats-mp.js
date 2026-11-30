import { siteOrigin } from "../_lib/http.js";
import { confirmarMP } from "../_lib/beats.js";

// Mercado Pago: back_url (?vuelta=1&payment_id=…) y notification_url (POST con data.id, o ?id=…&topic=payment).
// Siempre se consulta el pago a la API de MP: lo que trae el aviso no se cree tal cual.
export async function onRequestGet({ request, env }) {
  const url = new URL(request.url);
  let r = "error";
  const id = url.searchParams.get("payment_id") || url.searchParams.get("collection_id") || url.searchParams.get("data.id") || url.searchParams.get("id");
  if (id && env.MP_ACCESS_TOKEN) {
    try { r = await confirmarMP(env, id); } catch (error) { console.log(JSON.stringify({ beats_mp_error: String(error?.message || error) })); }
  }
  if (!url.searchParams.get("vuelta")) return new Response("ok");
  return Response.redirect(`${siteOrigin(request, env)}/icycold?beat=${r}#beats`, 303);
}

export async function onRequestPost({ request, env }) {
  const url = new URL(request.url);
  const d = await request.json().catch(() => ({}));
  const tipo = d.type || d.topic || url.searchParams.get("type") || url.searchParams.get("topic");
  const id = d.data?.id || url.searchParams.get("data.id") || url.searchParams.get("id");
  if (tipo === "payment" && id && env.MP_ACCESS_TOKEN) {
    try { await confirmarMP(env, id); } catch (error) { console.log(JSON.stringify({ beats_mp_error: String(error?.message || error) })); }
  }
  return new Response("ok");
}
