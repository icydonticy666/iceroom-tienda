import { siteOrigin } from "../_lib/http.js";
import { completarMembresiaMP, mpListo } from "../_lib/icycold.js";

// Vuelta desde Mercado Pago después de autorizar la suscripción (back_url): activa la membresía y
// lleva al artista de vuelta a /icycold con el resultado.
export async function onRequestGet({ request, env }) {
  const url = new URL(request.url);
  let resultado = "error";
  if (mpListo(env)) {
    try {
      resultado = await completarMembresiaMP(env, url.searchParams.get("m"));
    } catch (error) {
      console.log(JSON.stringify({ icycold_mp_error: String(error?.message || error) }));
    }
  }
  return Response.redirect(`${siteOrigin(request, env)}/icycold?pago=${resultado}#postular`, 303);
}
