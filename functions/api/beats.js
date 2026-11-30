import { json } from "../_lib/http.js";
import { accesoVigente, catalogoPublico } from "../_lib/beats.js";

// Catálogo público de beats (iceroom.cl/icycold#beats). Con ?a=<link de acceso> dice si puede escuchar completo.
export async function onRequestGet({ request, env }) {
  if (!env.PAYMENTS_DB) return json({ beats: [] });
  const a = new URL(request.url).searchParams.get("a");
  const acceso = a ? await accesoVigente(env, a).catch(() => null) : null;
  return json(await catalogoPublico(env, acceso));
}
