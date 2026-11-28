import { cyberActive, cyberPrice } from './campaign.js';

/** Precios CLP fijados en el servidor. El navegador no puede mandar el monto. */
export const PRODUCTS = {
  z6Bgp: { key: "z6Bgp", name: "Mezcla + Master — 1 canción", clp: 69990, kind: "service", checkout: "b" },
  // Plantilla a tu voz (8-nov-2026, pedido del usuario): servicio de lanzamiento a US$29.99, Payhip limita a 10 ventas.
  JXKg8: { key: "JXKg8", name: "Plantilla a tu voz", clp: 29990, kind: "service", checkout: "b" },
  SQti3: { key: "SQti3", name: "Pritti Backroom", clp: 4990, kind: "download", checkout: "b" },
  Nqvbs: { key: "Nqvbs", name: "Pritti Vocals", clp: 3990, kind: "download", checkout: "b" },
  "5JbVN": { key: "5JbVN", name: "Pritti Eco", clp: 4990, kind: "download", checkout: "b" },
  Vo0Sq: { key: "Vo0Sq", name: "Pritti Grip (Beta)", clp: 6990, kind: "download", checkout: "b" },
  // Pritti Riri fx (8-nov-2026, US$9.99 pedido por el usuario). También va dentro de los bundles 8zVP2, saPdL, UVYyl y 95wzC.
  i5fkg: { key: "i5fkg", name: "Pritti Riri fx", clp: 9990, kind: "download", checkout: "b" },
  G5U1r: { key: "G5U1r", name: "Pritti Bundle", clp: 19990, kind: "download", checkout: "order" },
  "34vZU": { key: "34vZU", name: "Plantilla FL — Plugins Nativos", clp: 2990, kind: "download", checkout: "b" },
  "0QEeV": { key: "0QEeV", name: "Plantilla de Grabación — FL Studio", clp: 12990, kind: "download", checkout: "b",
    promo: { clp: 9990, from: "2026-10-15T03:00:00.000Z", until: "2026-10-16T02:59:00.000Z" } }, // promo de hoy (15-oct), pedida por el usuario
  // Add-on oculto: Plantilla FL + Pritti Grip, Backroom y Eco por $2.990 adicionales.
  xNaVU: { key: "xNaVU", name: "Plantilla FL Studio + Pritti Grip, Backroom y Eco", clp: 15980, kind: "download", checkout: "order",
    promo: { clp: 13980, from: "2026-10-15T03:00:00.000Z", until: "2026-10-16T02:59:00.000Z" } }, // plantilla $9.990 + plugins $3.990, solo el 15-oct
  "3j8In": { key: "3j8In", name: "Plantilla de Grabación — Ableton Live", clp: 12990, kind: "download", checkout: "b",
    promo: { clp: 9990, from: "2026-10-15T03:00:00.000Z", until: "2026-10-16T02:59:00.000Z" } }, // promo de hoy (15-oct)
  // Pack oculto creado el 15-oct-2026: Plantilla Ableton + Pritti Grip, Backroom, Eco (y Vocals), US$15.98 en Payhip.
  h32nW: { key: "h32nW", name: "Plantilla Ableton Live + Pritti Grip, Backroom y Eco", clp: 15980, kind: "download", checkout: "order",
    promo: { clp: 13980, from: "2026-10-15T03:00:00.000Z", until: "2026-10-16T02:59:00.000Z" } }, // plantilla $9.990 + plugins $3.990, solo el 15-oct
  "8Ljoq": { key: "8Ljoq", name: "Pack de Plantillas", clp: 19990, kind: "download", checkout: "order" },
  QLfl6: {
    key: "QLfl6",
    name: "Pritti Studio",
    clp: 29990,
    kind: "download",
    checkout: "order",
    // Promo pública en pesos, pedida por el usuario el 14-oct-2026; vence junto con la oferta del anuncio.
    promo: { clp: 14990, from: "2026-10-14T03:00:00.000Z", until: "2026-10-19T02:59:00.000Z" },
    // 5-nov-2026: el bundle QLfl6 de Payhip incluye swap Pro (0xES9). Se vende con SWAP_STUDIO_PRODUCT_KEY=QLfl6.
    swapAccess: "pro",
    swapPlan: "studio",
  },
  // Full Pritti Studio (bundle oculto de Payhip 95wzC, 5-nov-2026): el upgrade de US$5 desde el Pack SWAP Pro
  // (US$19.99 → US$24.99). Mismo contenido que QLfl6: plantillas FL y Ableton, Vocals, Backroom, Eco, Grip y
  // swap Pro, más los próximos Pritti. Solo se vende con SWAP_UPGRADE_PRODUCT_KEY=95wzC (precio verificado en Payhip).
  "95wzC": { key: "95wzC", name: "Full Pritti Studio — Pack SWAP Pro + toda la familia Pritti", clp: 24990, kind: "download", checkout: "order", swapAccess: "pro", swapPlan: "studio-upgrade" },
  // Bundle Plantilla personalizada (Payhip TGd6m, 10-nov-2026, pedido del usuario a US$39.99): plantilla a tu voz +
  // presets de voz principal + Vocals, Backroom, Eco, Grip, Riri fx + SWAP Free. Crea un proyecto de seguimiento.
  // `readyEnv`: no se vende hasta PERSONALIZADA_READY=1 (se activa cuando el plan de precio está en Payhip).
  TGd6m: { key: "TGd6m", name: "Plantilla personalizada — a tu voz + Pritti + SWAP", clp: 39990, kind: "download", checkout: "order", readyEnv: "PERSONALIZADA_READY" },
  // +US$5 (Payhip 6Txiw, US$44.99): la plantilla en FL Studio y Ableton + SWAP Pro en vez de Free.
  "6Txiw": { key: "6Txiw", name: "Plantilla personalizada FL + Ableton — Pritti + SWAP Pro", clp: 44990, kind: "download", checkout: "order", readyEnv: "PERSONALIZADA_READY", swapAccess: "pro", swapPlan: "personalizada" },
  a8IWu: { key: "a8IWu", name: "Masterclass: Mezcla Pro", clp: 29990, kind: "download", checkout: "b" },
  IiHTG: { key: "IiHTG", name: "The Ultimate Bundle", clp: 59990, kind: "download", checkout: "order" },
  // swap Pro (Payhip 0xES9, unlisted hasta publicar swap 0.12 con login). Se vende solo con
  // SWAP_PRO_DELIVERY_READY=1 y SWAP_PRO_PRODUCT_KEY=0xES9; la compra activa Pro (swap-licencia.js).
  "0xES9": { key: "0xES9", name: "swap Pro", clp: 9990, kind: "download", checkout: "b", swapAccess: "pro", swapPlan: "pro" },
  // Pack swap Pro (bundle Payhip 8zVP2, 31-oct-2026, pedido por el usuario a US$19.99): Plantilla de
  // Grabación FL + swap Pro + Pritti Vocals, Backroom, Grip y Riri fx. Se vende con SWAP_PACK_PRODUCT_KEY=8zVP2.
  "8zVP2": { key: "8zVP2", name: "Pack SWAP Pro — Plantilla FL + Vocals, Backroom, Grip y Riri fx", clp: 19990, kind: "download", checkout: "order", swapAccess: "pro", swapPlan: "bundle" },
  // FULL STACK (bundle Payhip UVYyl, 31-oct-2026, pedido por el usuario a US$29.99): swap Pro + Plantillas de
  // Grabación FL y Ableton + Pritti Vocals, Backroom, Eco y Grip. Se vende con SWAP_FULLSTACK_PRODUCT_KEY=UVYyl.
  UVYyl: { key: "UVYyl", name: "Full Stack — SWAP Pro + Plantillas FL y Ableton + 5 plugins Pritti", clp: 29990, kind: "download", checkout: "order", swapAccess: "pro", swapPlan: "fullstack" },
  // Pack swap Pro, versión Ableton (bundle Payhip saPdL, 31-oct-2026, mismo precio que el de FL): Plantilla de
  // Grabación Ableton + swap Pro + Pritti Vocals, Backroom, Grip y Riri fx. Se vende con SWAP_PACK_ABLETON_PRODUCT_KEY=saPdL.
  saPdL: { key: "saPdL", name: "Pack SWAP Pro — Plantilla Ableton + Vocals, Backroom, Grip y Riri fx", clp: 19990, kind: "download", checkout: "order", swapAccess: "pro", swapPlan: "bundle-ableton" },
  // Solo para compras de prueba con la clave TEST_KEY; entrega la Plantilla FL — Plugins Nativos.
  PRUEBA350: { key: "PRUEBA350", payhip: "34vZU", name: "Prueba de pago (Plantilla FL)", clp: 350, kind: "download", testOnly: true },
};

/** Ofertas accesibles solo mediante un enlace de campaña conocido. */
export const DIRECT_OFFERS = {
  // Extendida el 18-oct-2026 (pedido del usuario): solo el enlace del anuncio de Chile, hasta el 25-oct 23:59 CL.
  "meta-studio-1499": {
    product: "QLfl6",
    clp: 14990,
    usd: 1499,
    endsAt: "2026-10-26T02:59:00.000Z",
  },
  // Relanzamiento del anuncio de Studio (aprobado el 6-nov-2026): $19.990 en pesos solo con su enlace, hasta el
  // 15-nov 23:59 CL. PayPal sigue al precio normal de Payhip (US$29.99).
  "meta-studio-1999": {
    product: "QLfl6",
    clp: 19990,
    usd: 2999,
    endsAt: "2026-11-16T02:59:00.000Z",
  },
  // Anuncio internacional (España, EE.UU., México…), aprobado el 18-oct-2026: PayPal a US$14.99 y, en pesos, $14.990.
  "meta-studio-intl": {
    product: "QLfl6",
    clp: 14990,
    usd: 1499,
    endsAt: "2026-10-26T02:59:00.000Z",
  },
  // SWAP Pro a $4.990 (US$4.99) para quienes tienen swap Free y recibieron el aviso de la 0.13.3 (aprobado el
  // 28-nov-2026). Personal: el código es «swap-pro-aviso.<token>» y createIntent valida el token contra el aviso.
  "swap-pro-aviso": {
    product: "0xES9",
    clp: 4990,
    usd: 499,
    endsAt: "2026-12-08T02:59:00.000Z",
    personal: true,
  },
};

export function directOffer(product, code, now = new Date()) {
  const texto = String(code || "");
  // las ofertas personales llevan el token después del punto: «código.token»
  const offer = DIRECT_OFFERS[texto] || (DIRECT_OFFERS[texto.split(".")[0]]?.personal ? DIRECT_OFFERS[texto.split(".")[0]] : null);
  if (!offer || offer.product !== product?.key || Number(now) >= Date.parse(offer.endsAt)) return null;
  if (offer.personal && texto === texto.split(".")[0]) return null;  // sin token no hay oferta personal
  return offer;
}

export function priceOf(product, now = new Date()) {
  if (!product.testOnly && cyberActive(now)) return cyberPrice(product.clp);
  // `from` es opcional: sin él la promo rige desde siempre hasta `until`.
  if (product.promo && (!product.promo.from || now.getTime() >= Date.parse(product.promo.from)) &&
      now.getTime() < Date.parse(product.promo.until)) return product.promo.clp;
  return product.clp;
}

export function allowedPrices(product) {
  const prices = [product.clp];
  if (!product.testOnly) prices.push(cyberPrice(product.clp));
  if (product.promo) prices.push(product.promo.clp);
  for (const offer of Object.values(DIRECT_OFFERS)) if (offer.product === product.key) prices.push(offer.clp);
  return prices;
}

export function parseRef(ref) {
  const match = /^tienda:([A-Za-z0-9]+):([a-f0-9]{32}):(\d+)$/.exec(String(ref || ""));
  if (!match || !PRODUCTS[match[1]]) return null;
  return { productKey: match[1], claim: match[2], clp: Number(match[3]) };
}

export function amountOk(payment, expectedClp) {
  if (!payment || payment.currency_id !== "CLP") return false;
  return Math.round(Number(payment.transaction_amount)) === expectedClp;
}

/**
 * Colección de Payhip (con SOLO ese bundle) por la que se entrega cada bundle.
 * Verificado el 30-sep-2026 en el checkout real: un cupón `single` creado por la API
 * sobre un bundle da "Coupon code is invalid" (los creados en el panel sí andan), pero
 * un cupón `collection` creado por la API sí se aplica al bundle. Sin colección
 * configurada, el bundle no se vende en pesos (solo PayPal) para no entregar un
 * cupón que no sirve. Las colecciones se crean en Payhip → Products → Collections.
 */
export const BUNDLE_COLLECTIONS = {
  // Colecciones "Entrega - <bundle>", creadas y OCULTAS el 30-sep-2026 (ocultas siguen aceptando cupones: probado).
  IiHTG: "yZGj9eAOBN",
  "8Ljoq": "bxGajoO6WD",
  G5U1r: "ZjBLydjbGm",
  QLfl6: "a6zYD8PkWq",
  xNaVU: "91zw9dAoGL",
  h32nW: "91zwPovqBL", // "Entrega - Plantilla Ableton y Plugins Pritti", oculta, creada el 15-oct-2026
  "8zVP2": "3ZGXK4wmBq", // "Entrega - Pack swap Pro", oculta, creada el 31-oct-2026
  UVYyl: "PVBrvk0yB8", // "Entrega - FULL STACK", oculta, creada el 31-oct-2026
  saPdL: "lKzyxdvNWX", // "Entrega - Pack swap Pro Ableton", oculta, creada el 31-oct-2026
  "95wzC": "91zwOV2bzL", // "Entrega - Full Pritti Studio", creada el 5-nov-2026 (solo contiene 95wzC)
  TGd6m: "rdWQ3JgMBj", // "Entrega - Plantilla Personalizada", creada el 10-nov-2026 (solo contiene TGd6m)
  "6Txiw": "rKBPObg7zN", // "Entrega - Plantilla Personalizada FL + Ableton", creada el 10-nov-2026 (solo contiene 6Txiw)
};

/** Colecciones comerciales conocidas; permite respetar cupones de colección en el checkout local. */
export const PRODUCT_COLLECTIONS = Object.fromEntries(
  Object.keys(PRODUCTS).filter((key) => !PRODUCTS[key].testOnly).map((key) => [key, ["qLWx98Ybzk"]])
);
for (const [key, collection] of Object.entries(BUNDLE_COLLECTIONS)) {
  (PRODUCT_COLLECTIONS[key] ||= []).push(collection);
}

export function isBundle(product) {
  return product.checkout === "order";
}

export function bundleCollection(product) {
  return BUNDLE_COLLECTIONS[payhipKey(product)] || "";
}

/** Se puede cobrar en pesos solo si el cupón de entrega va a funcionar. */
export function sellableInClp(product) {
  return Boolean(product) && (!isBundle(product) || Boolean(bundleCollection(product)));
}

/** Producto de Payhip que se entrega (el de prueba entrega uno real). */
export function payhipKey(product) {
  return product.payhip || product.key;
}

/** Checkout directo de Payhip. Payhip no aplica cupones desde la URL: el código se pega en "Add coupon". */
export function redeemUrl(product) {
  return `https://payhip.com/buy?link=${encodeURIComponent(payhipKey(product))}`;
}

export function formatClp(amount) {
  return "$" + Number(amount).toLocaleString("es-CL");
}
