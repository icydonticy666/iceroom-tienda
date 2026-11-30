import { siteOrigin } from "../_lib/http.js";
import { confirmarFlow } from "../_lib/beats.js";

// Flow: urlConfirmation (aviso servidor a servidor) y urlReturn (?vuelta=1, vuelve el comprador). Ambas mandan `token`.
async function manejar(request, env) {
  const url = new URL(request.url);
  let token = url.searchParams.get("token") || "";
  if (request.method === "POST") {
    const form = await request.formData().catch(() => null);
    token = String(form?.get("token") || token);
  }
  let r = "error";
  if (token && env.FLOW_API_KEY) {
    try { r = await confirmarFlow(env, token); } catch (error) { console.log(JSON.stringify({ beats_flow_error: String(error?.message || error) })); }
  }
  if (!url.searchParams.get("vuelta")) return new Response("ok");
  return Response.redirect(`${siteOrigin(request, env)}/icycold?beat=${r}#beats`, 303);
}
export const onRequestPost = ({ request, env }) => manejar(request, env);
export const onRequestGet = ({ request, env }) => manejar(request, env);
