// Aviso de swap 0.13.3 y oferta de SWAP Pro (28-nov-2026). Lo comparten el endpoint del envío
// (/api/aviso-swap), la página personal (/swap/acceso/<token>) y el checkout (createIntent).

export const TABLA_AVISO = "swap_aviso_0133";
export const VIGENCIA_DIAS = 120;

// SWAP Pro a US$4.99 / $4.990 (precio normal US$9.99 / $9.990), aprobado por el usuario el 28-nov-2026,
// solo para quienes tienen swap Free y recibieron el aviso. En pesos: DIRECT_OFFERS["swap-pro-aviso"] con el
// código "swap-pro-aviso.<token>" (lo valida createIntent). Con PayPal: cupón de Payhip de un solo producto.
export const OFERTA = {
  codigo: "swap-pro-aviso",
  producto: "0xES9",
  clp: 4990,
  usd: 499,
  antesClp: 9990,
  antesUsd: 999,
  vence: "2026-12-08T02:59:00.000Z", // domingo 7-dic 23:59 hora de Chile
  venceTexto: "el domingo 7 de diciembre",
  cuponPayhip: "SWAPPRO499",
  payhip: "https://payhip.com/b/0xES9",
};

export const ofertaVigente = (now = new Date()) => Number(now) < Date.parse(OFERTA.vence);

export async function sha256(texto) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(texto));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export async function tablaAviso(db) {
  await db.prepare(`CREATE TABLE IF NOT EXISTS ${TABLA_AVISO} (email TEXT PRIMARY KEY, token_hash TEXT NOT NULL, ` +
    "creado TEXT NOT NULL, enviado TEXT, oferta INTEGER NOT NULL DEFAULT 0)").run();
  // la tabla nació sin «oferta» (primera prueba del 28-nov): se agrega si falta
  try { await db.prepare(`ALTER TABLE ${TABLA_AVISO} ADD COLUMN oferta INTEGER NOT NULL DEFAULT 0`).run(); } catch { /* ya existe */ }
  await db.prepare(`CREATE INDEX IF NOT EXISTS ${TABLA_AVISO}_token ON ${TABLA_AVISO} (token_hash)`).run();
}

/** Fila del aviso para un token vigente, o null. */
export async function filaDeToken(env, token) {
  if (!/^[A-Za-z0-9_-]{20,64}$/.test(String(token || "")) || !env.PAYMENTS_DB) return null;
  try {
    const fila = await env.PAYMENTS_DB.prepare(`SELECT email, creado, oferta FROM ${TABLA_AVISO} WHERE token_hash = ?1`)
      .bind(await sha256(token)).first();
    if (!fila || Date.now() - Date.parse(fila.creado) > VIGENCIA_DIAS * 86400e3) return null;
    return fila;
  } catch {
    return null;
  }
}

/** El token dentro de un código de oferta «swap-pro-aviso.<token>». */
export const tokenDeOferta = (codigo) => String(codigo || "").startsWith(OFERTA.codigo + ".")
  ? String(codigo).slice(OFERTA.codigo.length + 1) : "";
