// =====================================================================================================================
// Accesorizate · Pago con tarjeta por Flow · Cloudflare Worker (un solo archivo)
//
// Ruta en Cloudflare:  accesorizate.cl/api/*
//   POST /api/pagar         La web envía SOLO ids, opciones, cantidades y datos del cliente. El Worker calcula el total con
//                           su propia lista de precios (precios.json) y crea el pago en Flow. Devuelve la dirección de pago.
//   POST /api/confirmacion  Flow avisa (servidor a servidor) que un pago cambió de estado. Se consulta getStatus y se registra.
//   POST /api/retorno       El cliente vuelve desde Flow (el navegador hace POST). Se consulta getStatus y se lo envía
//                           (303) a /gracias.html o a /pago-fallido.html.
//   GET  /api/salud         Revisa que la configuración esté completa (no muestra claves).
//   GET  /api/pedidos?clave=…  Lista de pedidos recientes (solo si existe KV y la variable ADMIN_CLAVE): tarjeta y transferencia.
//   POST /api/pedido-whatsapp  La web registra un pedido por transferencia al presionar «Ya transferí, enviar comprobante» (queda en amarillo).
//   POST /api/pedido-estado    Desde la lista de pedidos, con la clave: marca un pedido por transferencia como pagado, anulado o esperando.
//   GET  /api/stock            Unidades que quedan de cada marco de cuadro (la tienda lo lee). Con ?clave=… muestra la tabla de administración.
//
// Variables (Cloudflare → Workers → tu Worker → Settings → Variables and Secrets):
//   FLOW_API_KEY      (Secret)  apiKey de Flow (sandbox o producción, según el entorno)
//   FLOW_SECRET_KEY   (Secret)  secretKey de Flow
//   FLOW_API_URL      (Texto)   https://sandbox.flow.cl/api   (pruebas)   |   https://www.flow.cl/api   (producción)
//   SITIO_URL         (Texto, opcional)  por defecto https://accesorizate.cl
//   PEDIDOS           (KV, opcional)     registro de pedidos (nombre de la variable de enlace: PEDIDOS)
//   TELEGRAM_TOKEN / TELEGRAM_CHAT_ID (Secret/Texto, opcionales)  aviso al celular cuando entra un pago
//   ADMIN_CLAVE       (Secret, opcional) clave larga para ver /api/pedidos
//
// Documentación de Flow usada: firma HMAC-SHA256 (parámetros ordenados alfabéticamente, sin "s", nombre+valor concatenados),
// payment/create (POST), payment/getStatus (GET), estados 1 pendiente · 2 pagada · 3 rechazada · 4 anulada.
// =====================================================================================================================

const SITIO_POR_DEFECTO = "https://accesorizate.cl";
const FLOW_URLS = ["https://sandbox.flow.cl/api", "https://www.flow.cl/api"];
const MONTO_MINIMO = 350;          // Flow no acepta montos menores
const MONTO_MAXIMO = 10000000;
const MAX_LINEAS = 40;
const MAX_CUERPO = 40000;          // bytes del pedido que envía la web
const CANTIDAD_MAXIMA = 999;       // igual que la tienda
const TTL_PRECIOS_MS = 120000;
const DIAS_REGISTRO = 400;
// Stock en vivo de los cuadros (ver «Stock en vivo» más abajo): cuánto tiempo un pedido NO pagado todavía aparta las unidades.
const MINUTOS_RESERVA_TARJETA = 30;        // pago con tarjeta iniciado (la persona está en Flow)
const HORAS_RESERVA_TRANSFERENCIA = 24;    // pedido por transferencia/WhatsApp «esperando»; si no se marca pagado en ese plazo, las unidades vuelven
const TRANSPORTISTAS = ["Starken", "Bluexpress"];
const LETRAS_PEDIDO = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";

const ENCABEZADOS = {
  "Cache-Control": "no-store, no-cache, must-revalidate, private",
  "CDN-Cache-Control": "no-store",
  "X-Content-Type-Options": "nosniff",
  "X-Robots-Tag": "noindex",
};

// ---------------------------------------------------------------------------------------------------------------------
// Utilidades
// ---------------------------------------------------------------------------------------------------------------------
class ErrorPedido extends Error {
  constructor(codigo, mensaje, estado = 400, extra = {}) { super(mensaje || codigo); this.codigo = codigo; this.estado = estado; this.extra = extra; }
}
const json = (datos, estado = 200) => new Response(JSON.stringify(datos), { status: estado, headers: { ...ENCABEZADOS, "Content-Type": "application/json; charset=utf-8" } });
const texto = (cuerpo, estado = 200, tipo = "text/plain; charset=utf-8") => new Response(cuerpo, { status: estado, headers: { ...ENCABEZADOS, "Content-Type": tipo } });
const redirigir = (url) => new Response(null, { status: 303, headers: { ...ENCABEZADOS, Location: url } });
const registrar = (evento, datos = {}) => { try { console.log(JSON.stringify({ evento, ...datos })); } catch (_) {} };
const clp = n => "$" + Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ".");
const escapar = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

// Texto de una sola línea, sin caracteres de control, con largo máximo.
function limpiar(valor, max) {
  if (typeof valor !== "string") return "";
  return valor.replace(/[\u0000-\u001f\u007f]+/g, " ").replace(/\s+/g, " ").trim().slice(0, max);
}
function hoyEnChile() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Santiago", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
}
function hex(buffer) { return [...new Uint8Array(buffer)].map(b => b.toString(16).padStart(2, "0")).join(""); }

// Comparación sin salir antes de tiempo (para la clave de administración).
function iguales(a, b) {
  a = String(a); b = String(b);
  let r = a.length ^ b.length;
  for (let i = 0; i < Math.max(a.length, b.length); i++) r |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
  return r === 0;
}

// ---------------------------------------------------------------------------------------------------------------------
// Firma y llamadas a Flow
// ---------------------------------------------------------------------------------------------------------------------
// Firma de Flow: se ordenan alfabéticamente todos los parámetros (menos "s"), se concatena nombre+valor de cada uno y se aplica
// HMAC-SHA256 con la secretKey. El resultado en hexadecimal viaja en el parámetro "s".
async function firmarFlow(parametros, secretKey) {
  const cadena = Object.keys(parametros).filter(k => k !== "s").sort().map(k => k + String(parametros[k])).join("");
  const clave = await crypto.subtle.importKey("raw", new TextEncoder().encode(secretKey), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return hex(await crypto.subtle.sign("HMAC", clave, new TextEncoder().encode(cadena)));
}

function configFlow(env) {
  const apiKey = env.FLOW_API_KEY, secretKey = env.FLOW_SECRET_KEY;
  const apiUrl = String(env.FLOW_API_URL || "").trim().replace(/\/+$/, "");
  if (!apiKey || !secretKey) throw new ErrorPedido("config", "Faltan FLOW_API_KEY o FLOW_SECRET_KEY en el Worker.", 500);
  if (!FLOW_URLS.includes(apiUrl)) throw new ErrorPedido("config", "FLOW_API_URL debe ser https://sandbox.flow.cl/api o https://www.flow.cl/api.", 500);
  return { apiKey, secretKey, apiUrl };
}

async function llamarFlow(env, metodo, ruta, parametros) {
  const { apiKey, secretKey, apiUrl } = configFlow(env);
  const todos = { apiKey, ...parametros };
  todos.s = await firmarFlow(todos, secretKey);
  const control = new AbortController();
  const reloj = setTimeout(() => control.abort(), 12000);
  try {
    let respuesta;
    if (metodo === "GET") {
      respuesta = await fetch(`${apiUrl}${ruta}?${new URLSearchParams(todos)}`, { method: "GET", signal: control.signal });
    } else {
      respuesta = await fetch(`${apiUrl}${ruta}`, {
        method: "POST", signal: control.signal,
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams(todos).toString(),
      });
    }
    const cuerpo = await respuesta.text();
    let datos = null; try { datos = JSON.parse(cuerpo); } catch (_) {}
    if (!respuesta.ok) {
      // Flow responde 400 (error de la API) o 401 (error de negocio). Se registra el detalle; el cliente no lo ve.
      registrar("flow_error", { ruta, http: respuesta.status, respuesta: cuerpo.slice(0, 300) });
      throw new ErrorPedido("flow_error", "Flow rechazó la solicitud.", 502, { http: respuesta.status, flow: datos });
    }
    if (!datos || typeof datos !== "object") throw new ErrorPedido("flow_respuesta", "Respuesta inesperada de Flow.", 502);
    return datos;
  } catch (e) {
    if (e instanceof ErrorPedido) throw e;
    registrar("flow_red", { ruta, error: String(e && e.message || e) });
    throw new ErrorPedido("flow_red", "No se pudo hablar con Flow.", 502);
  } finally { clearTimeout(reloj); }
}

// ---------------------------------------------------------------------------------------------------------------------
// Lista de precios (precios.json, generada al armar el sitio a partir de catalogo.js y ocultos.js)
// ---------------------------------------------------------------------------------------------------------------------
let cachePrecios = { datos: null, hora: 0 };
function reiniciarCachePrecios() { cachePrecios = { datos: null, hora: 0 }; }

async function cargarPrecios(env) {
  const ahora = Date.now();
  if (cachePrecios.datos && ahora - cachePrecios.hora < TTL_PRECIOS_MS) return cachePrecios.datos;
  const sitio = String(env.SITIO_URL || SITIO_POR_DEFECTO).replace(/\/+$/, "");
  const url = String(env.PRECIOS_URL || `${sitio}/precios.json`);
  try {
    const r = await fetch(`${url}${url.includes("?") ? "&" : "?"}t=${Math.floor(ahora / 60000)}`, { cf: { cacheTtl: 0 } });
    if (!r.ok) throw new Error("http " + r.status);
    const datos = await r.json();
    if (!datos || !datos.productos || !datos.envio) throw new Error("formato");
    cachePrecios = { datos, hora: ahora };
    return datos;
  } catch (e) {
    registrar("precios_error", { error: String(e && e.message || e) });
    if (cachePrecios.datos) return cachePrecios.datos;   // mejor la lista anterior que dejar de vender
    throw new ErrorPedido("precios_no_disponibles", "No se pudo leer la lista de precios.", 503);
  }
}

// ---------------------------------------------------------------------------------------------------------------------
// Precios: copia fiel de precioProducto() de tienda.js (hay una prueba que compara ambas con todos los productos)
// ---------------------------------------------------------------------------------------------------------------------
const cantidadNumerica = v => { const m = /^(\d+)/.exec(v || ""); return m ? parseInt(m[1], 10) : 1; };

function precioProducto(prod, seleccion, cantidad = 1) {
  if (prod.escalasPrecio) {
    const e = prod.escalasPrecio;
    const lista = propio(e.listas, e.opcion ? seleccion[e.opcion] : "*");
    if (lista && lista.length) {
      let precio = lista[0][1];
      lista.forEach(([desde, p]) => { if (cantidad >= desde) precio = p; });
      return precio;
    }
  }
  if (prod.combinacionPrecio && prod.preciosPorCombinacion) {
    const clave = prod.combinacionPrecio.map(n => seleccion[n]).join("|");
    const precio = propio(prod.preciosPorCombinacion, clave);
    if (precio !== undefined) return precio;
  }
  if (prod.grupoPrecio) return propio(prod.precios, seleccion[prod.grupoPrecio]) ?? 0;
  return prod.precioBase ?? 0;
}

// Envío gratis por cantidad: un producto con "envioGratis" ({ opcion, desde:{ valor de la opción: unidades mínimas } }) la tiene cuando
// las unidades de su pack (opción «Cantidad») por las veces que está en el pedido llegan a ese mínimo. Solo aplica al envío «estandar».
function cumpleEnvioGratis(prod, seleccion, cantidad) {
  const r = prod && prod.envioGratis;
  if (!r || typeof r !== "object" || !r.desde) return false;
  const desde = propio(r.desde, seleccion[r.opcion]);
  return Number.isInteger(desde) && desde > 0 && cantidadNumerica(seleccion["Cantidad"]) * cantidad >= desde;
}

// Revisa que las opciones elegidas existan de verdad para ese producto (y respeten las opciones que dependen de otra).
function validarSeleccion(prod, sel) {
  if (!sel || typeof sel !== "object" || Array.isArray(sel)) throw new ErrorPedido("seleccion", "Opciones inválidas.");
  const nombres = new Set(prod.opciones.map(o => o.nombre));
  if (Object.keys(sel).some(k => !nombres.has(k))) throw new ErrorPedido("seleccion", "Opción desconocida.");
  const limpia = {};
  for (const op of prod.opciones) {
    const v = sel[op.nombre];
    if (op.multiplePorCantidad) {
      const n = cantidadNumerica(sel[op.multiplePorCantidad]);
      const lista = [].concat(v ?? []);
      if (lista.length !== n || !lista.every(x => typeof x === "string" && op.valores.includes(x))) throw new ErrorPedido("seleccion", `Opción inválida: ${op.nombre}.`);
      limpia[op.nombre] = n === 1 ? lista[0] : lista;
    } else {
      const permitidos = op.dependeDe ? (propio(op.valoresPorPadre, sel[op.dependeDe]) || []) : (op.valores || []);
      if (typeof v !== "string" || !permitidos.includes(v)) throw new ErrorPedido("seleccion", `Opción inválida: ${op.nombre}.`);
      limpia[op.nombre] = v;
    }
  }
  return limpia;
}

// Solo propiedades propias: ids como "__proto__" o "constructor" no deben encontrar nada.
const propio = (obj, k) => obj !== null && typeof obj === "object" && typeof k === "string" && Object.prototype.hasOwnProperty.call(obj, k) ? obj[k] : undefined;

const valorTexto = v => Array.isArray(v) ? v.join(", ") : String(v);

// Producto oculto hoy (ocultos.js) → no se puede comprar. Igual que la tienda: lo que necesita otro producto oculto también queda oculto.
function estaOculto(precios, id, hoy) {
  const p = propio(precios.productos, id);
  if (!p) return true;
  if (p.ocultoHasta && hoy < p.ocultoHasta) return true;
  if (p.requiere) { const r = propio(precios.productos, p.requiere); if (!r || (r.ocultoHasta && hoy < r.ocultoHasta)) return true; }
  return false;
}

// Stock por marco (cuadros): las unidades se escriben en ocultos.js (STOCK_MARCOS) y llegan aquí en precios.stock, con cada producto marcado con su "marco".
// claveMarco() es copia de la de tienda.js. Un marco que no está en la lista no tiene límite.
const normalizarClave = s => String(s ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\s+/g, " ").trim();
function marcoDeLinea(prod, sel) {
  const m = prod && prod.marco;
  if (!m || !sel) return null;
  const tamano = m.tamanoFijo ?? sel[m.tamano], modelo = m.modeloFijo ?? sel[m.modelo];
  return typeof tamano === "string" && typeof modelo === "string" ? { clave: normalizarClave(`${tamano} ${modelo}`), etiqueta: `${tamano} ${modelo}` } : null;
}
// Suma lo que el pedido lleva de cada marco (entre todas sus líneas) y devuelve los que superan lo que hay.
function revisarStock(precios, lineas, disponibles = null) {
  const stock = disponibles && typeof disponibles === "object" ? disponibles : precios.stock;   // «disponibles»: lo que queda según el stock en vivo (descontadas las ventas)
  if (!stock || typeof stock !== "object") return [];
  const pedido = new Map();
  for (const l of lineas) {
    const marco = marcoDeLinea(propio(precios.productos, l.id), l.seleccion);
    if (!marco) continue;
    const p = pedido.get(marco.clave) || { ...marco, cantidad: 0, productos: [] };
    p.cantidad += l.cantidad; if (!p.productos.includes(l.nombre)) p.productos.push(l.nombre);
    pedido.set(marco.clave, p);
  }
  const falta = [];
  for (const p of pedido.values()) {
    const disponibles = propio(stock, p.clave);
    if (typeof disponibles === "number" && p.cantidad > disponibles) falta.push({ marco: p.etiqueta, pedidas: p.cantidad, disponibles, productos: p.productos });
  }
  return falta;
}
const textoFaltaStock = f => f.disponibles === 0
  ? `El marco ${f.marco} se agotó. Quítalo de tu pedido o elige otro marco.`
  : `Del marco ${f.marco} ${f.disponibles === 1 ? "queda 1 unidad" : `quedan ${f.disponibles} unidades`} y tu pedido lleva ${f.pedidas}. Ajusta la cantidad.`;

// Calcula todo el pedido a partir de ids + opciones + cantidades. NADA de esto viene con precio desde el navegador.
// opciones.tarjeta = false (pedidos por transferencia/WhatsApp): sin monto mínimo ni máximo de Flow; el resto de las reglas es idéntico.
function calcularPedido(precios, entrada, hoy = hoyEnChile(), opciones = {}) {
  const items = entrada.items;
  if (!Array.isArray(items) || !items.length) throw new ErrorPedido("carrito_vacio", "El carrito está vacío.");
  if (items.length > MAX_LINEAS) throw new ErrorPedido("demasiadas_lineas", "Demasiados productos en el pedido.");
  let hayEnvioGratis = false;
  let envioMotivo = "por cantidad de fotos", envioTodoChile = false;   // solo para el texto del pedido; no cambia ningún cobro
  const lineas = items.map((it, i) => {
    if (!it || typeof it !== "object") throw new ErrorPedido("producto_invalido", "Producto inválido.", 400, { linea: i });
    const prod = propio(precios.productos, String(it.id));
    const cantidad = it.cantidad;
    if (!prod || prod.noComprable || estaOculto(precios, String(it.id), hoy)) throw new ErrorPedido("producto_no_disponible", "Un producto ya no está disponible.", 400, { linea: i, id: it.id });
    if (typeof cantidad !== "number" || !Number.isInteger(cantidad) || cantidad < 1 || cantidad > CANTIDAD_MAXIMA) throw new ErrorPedido("cantidad_invalida", "Cantidad inválida.", 400, { linea: i });
    let seleccion;
    try { seleccion = validarSeleccion(prod, it.seleccion); }
    catch (e) { if (e instanceof ErrorPedido) e.extra = { linea: i, id: it.id }; throw e; }
    const unitario = precioProducto(prod, seleccion, cantidad);
    if (!Number.isInteger(unitario) || unitario <= 0) throw new ErrorPedido("precio_invalido", "Producto sin precio.", 400, { linea: i, id: it.id });
    if (cumpleEnvioGratis(prod, seleccion, cantidad)) {
      if (!hayEnvioGratis && typeof prod.envioGratis.motivo === "string") envioMotivo = prod.envioGratis.motivo.slice(0, 60);
      if (prod.envioGratis.todoChile === true) envioTodoChile = true;
      hayEnvioGratis = true;
    }
    return { id: String(it.id), nombre: prod.nombre, seleccion, cantidad, unitario, total: unitario * cantidad, requiere: prod.requiere || null };
  });
  // Un producto que necesita otro (envoltorio → papel de regalo) solo vale si el otro también está en el pedido.
  for (const l of lineas) if (l.requiere && !lineas.some(x => x.id === l.requiere)) throw new ErrorPedido("falta_requisito", "Falta un producto que este necesita.", 400, { id: l.id });

  // Sin stock de un marco no se cobra con tarjeta. En los pedidos por transferencia (opciones.tarjeta = false) no se rechaza: queda registrado con una advertencia.
  const faltaStock = revisarStock(precios, lineas, opciones.disponibles);
  if (faltaStock.length && opciones.tarjeta !== false) throw new ErrorPedido("sin_stock", textoFaltaStock(faltaStock[0]), 409, { marco: faltaStock[0].marco, disponibles: faltaStock[0].disponibles });

  const metodo = String(entrada.envio && entrada.envio.metodo || "");
  if (propio(precios.envio, metodo) === undefined) throw new ErrorPedido("envio_invalido", "Método de envío inválido.");
  const transportista = metodo === "regiones" ? (TRANSPORTISTAS.includes(entrada.envio.transportista) ? entrada.envio.transportista : TRANSPORTISTAS[0]) : null;
  const subtotal = lineas.reduce((s, l) => s + l.total, 0);
  const envioGratis = metodo === "estandar" && hayEnvioGratis;
  const costoEnvio = envioGratis ? 0 : propio(precios.envio, metodo);
  const total = subtotal + costoEnvio;
  if (opciones.tarjeta !== false) {
    if (total < MONTO_MINIMO) throw new ErrorPedido("monto_minimo", `El monto mínimo para pagar con tarjeta es ${clp(MONTO_MINIMO)}.`);
    if (total > MONTO_MAXIMO) throw new ErrorPedido("monto_maximo", "El monto supera el máximo permitido en línea. Escríbenos por WhatsApp.");
  }
  return { lineas, metodo, transportista, subtotal, costoEnvio, envioGratis, envioMotivo, envioTodoChile: hayEnvioGratis && envioTodoChile, total, faltaStock };
}

// "motivo" dice por qué es gratis ("por cantidad de fotos", "con tu calendario imantado"); "todoChile" es el envío gratis que también vale para periferia y regiones.
function descripcionEnvio(metodo, transportista, envioGratis = false, motivo = "por cantidad de fotos", todoChile = false) {
  if (metodo === "retiro") return "Retiro en domicilio — Psje Tirteo 2769, Maipú (gratis)";
  if (metodo === "regiones") return todoChile ? `Periferia / regiones — ${transportista} (gratis ${motivo})` : `Periferia / regiones — ${transportista} (envío por pagar al recibir)`;
  return envioGratis ? `Estándar (Santiago), gratis ${motivo}` : "Estándar (Santiago)";
}

// ---------------------------------------------------------------------------------------------------------------------
// Datos del cliente
// ---------------------------------------------------------------------------------------------------------------------
function validarCliente(c, metodo) {
  if (!c || typeof c !== "object") throw new ErrorPedido("cliente", "Faltan los datos del cliente.");
  const nombre = limpiar(c.nombre, 80);
  const email = limpiar(c.email, 120);
  const telefono = limpiar(c.telefono, 25);
  const rut = limpiar(c.rut, 14);
  const ciudad = limpiar(c.ciudad, 60), comuna = limpiar(c.comuna, 60), direccion = limpiar(c.direccion, 150), codigoPostal = limpiar(c.codigoPostal, 10);
  const falla = (campo, mensaje) => { throw new ErrorPedido("cliente_" + campo, mensaje, 400, { campo }); };
  if (nombre.length < 2) falla("nombre", "Escribe tu nombre completo.");
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) falla("email", "Escribe un correo válido: Flow te envía ahí el comprobante.");
  const digitos = telefono.replace(/\D/g, "");
  if (!/^[+\d\s().-]+$/.test(telefono) || digitos.length < 8 || digitos.length > 15) falla("telefono", "Escribe un teléfono válido.");
  if (rut && !/^[0-9kK.\-]{3,14}$/.test(rut)) falla("rut", "Revisa el RUT.");
  if (metodo !== "retiro") {
    if (ciudad.length < 2) falla("ciudad", "Escribe la ciudad.");
    if (comuna.length < 2) falla("comuna", "Escribe la comuna.");
    if (direccion.length < 4) falla("direccion", "Escribe la dirección.");
    if (codigoPostal && !/^[0-9A-Za-z -]{3,10}$/.test(codigoPostal)) falla("codigoPostal", "Revisa el código postal.");
  }
  return { nombre, email, telefono, rut, ciudad: metodo === "retiro" ? "" : ciudad, comuna: metodo === "retiro" ? "" : comuna, direccion: metodo === "retiro" ? "" : direccion, codigoPostal: metodo === "retiro" ? "" : codigoPostal };
}

// ---------------------------------------------------------------------------------------------------------------------
// Stock en vivo de los cuadros
// ---------------------------------------------------------------------------------------------------------------------
// La lista de ocultos.js (STOCK_MARCOS, que llega aquí en precios.stock) dice cuántas unidades hay AHORA de cada marco. El Worker descuenta
// solo, a partir del momento en que ve ese número, lo que se va vendiendo:
//   · tarjeta pagada y transferencia marcada como pagada: descuentan para siempre;
//   · pago con tarjeta iniciado («creada»/«pendiente»): aparta las unidades 30 minutos;
//   · transferencia/WhatsApp «esperando»: aparta las unidades 24 horas (o hasta que se marque pagada o anulada);
//   · rechazada o anulada: no descuenta.
// Si la persona cambia un número de la lista (repone o corrige), ese número manda y el contador de ese marco parte de cero.
// Todo sale de los pedidos que ya se guardan (KV «PEDIDOS»); el resumen (s:resumen) es solo una copia ordenada para responder rápido.
const CLAVE_RESUMEN = "s:resumen";
const ESTADOS_QUE_CUENTAN = ["creada", "pendiente", "esperando", "pagada"];
const hayStockEnLista = precios => !!(precios && precios.stock && typeof precios.stock === "object" && Object.keys(precios.stock).length);

// Marcos que lleva un pedido: Map clave → { etiqueta, unidades }
function marcosConEtiqueta(precios, registro) {
  const suma = new Map();
  for (const l of (registro && registro.items) || []) {
    const marco = marcoDeLinea(propio(precios.productos, String(l.id)), l.seleccion);
    if (!marco) continue;
    const previo = suma.get(marco.clave) || { etiqueta: marco.etiqueta, unidades: 0 };
    previo.unidades += Number(l.cantidad) || 0;
    suma.set(marco.clave, previo);
  }
  return suma;
}
const marcosDeRegistro = (precios, registro) => [...marcosConEtiqueta(precios, registro)].map(([clave, m]) => [clave, m.unidades]);
const ventanaDeReserva = estado => (estado === "esperando" ? HORAS_RESERVA_TRANSFERENCIA * 3600000 : MINUTOS_RESERVA_TARJETA * 60000);

async function leerResumen(env) {
  try { const t = await env.PEDIDOS.get(CLAVE_RESUMEN); const r = t ? JSON.parse(t) : null; return r && r.base && typeof r.base === "object" ? r : null; }
  catch (e) { registrar("stock_error", { donde: "leer_resumen", error: String(e && e.message || e) }); return null; }
}
// El resumen sirve mientras la lista de precios.json tenga los mismos números que cuando se armó.
function resumenDesfasado(resumen, precios) {
  if (!resumen) return true;
  const lista = precios.stock;
  for (const [k, valor] of Object.entries(lista)) { const b = propio(resumen.base, k); if (!b || b.valor !== valor) return true; }
  return Object.keys(resumen.base).some(k => propio(lista, k) === undefined);
}
// Arma el resumen desde cero a partir de los pedidos guardados. «pedidoNuevo» es el que se acaba de guardar (el listado de KV puede tardar en mostrarlo).
async function reconstruirResumen(env, precios, anterior, pedidoNuevo = null, ahora = Date.now()) {
  const base = {};
  for (const [k, valor] of Object.entries(precios.stock)) {
    const previo = anterior && anterior.base ? propio(anterior.base, k) : undefined;
    base[k] = previo && previo.valor === valor ? previo : { valor, desde: ahora };   // número nuevo en la lista → el contador de ese marco parte desde ahora
  }
  const desdeMinimo = Math.min(...Object.values(base).map(b => b.desde));
  const pagadas = {}, reservas = [];
  const sumar = (orden, t, e, m) => {
    if (!Array.isArray(m) || !m.length) return;
    if (e === "pagada") { for (const [k, u] of m) { const b = propio(base, k); if (b && t >= b.desde) pagadas[k] = (pagadas[k] || 0) + u; } }
    else if (ahora - t < ventanaDeReserva(e)) reservas.push({ o: orden, t, e, m });
  };
  let cursor;
  for (let i = 0; i < 10; i++) {
    const r = await env.PEDIDOS.list({ prefix: "p:", cursor, limit: 1000 });
    for (const k of r.keys) {
      const orden = k.name.slice(2), meta = k.metadata || {};
      if (pedidoNuevo && orden === pedidoNuevo.orden) continue;
      const t = Number(meta.t) || diaDelNumero(k.name), e = String(meta.e || "");
      if (!ESTADOS_QUE_CUENTAN.includes(e) || t < desdeMinimo) continue;
      if (e !== "pagada" && ahora - t >= ventanaDeReserva(e)) continue;
      let m = meta.m;
      if (!Array.isArray(m)) {   // pedido guardado antes de existir el stock en vivo (o con demasiados marcos para los metadatos): se lee completo
        try { const reg = JSON.parse(await env.PEDIDOS.get(k.name)); m = marcosDeRegistro(precios, reg); } catch (_) { m = []; }
      }
      sumar(orden, t, e, m);
    }
    if (r.list_complete) break; cursor = r.cursor;
  }
  if (pedidoNuevo && ESTADOS_QUE_CUENTAN.includes(pedidoNuevo.estado)) sumar(pedidoNuevo.orden, Date.parse(pedidoNuevo.creado) || ahora, pedidoNuevo.estado, pedidoNuevo.marcos || marcosDeRegistro(precios, pedidoNuevo));
  return { v: 1, actualizado: new Date(ahora).toISOString(), base, pagadas, reservas };
}
async function guardarResumen(env, resumen) { await env.PEDIDOS.put(CLAVE_RESUMEN, JSON.stringify(resumen)); }

// Unidades que quedan de cada marco de la lista. «excluir»: números de pedido propios de quien consulta (su reserva no le resta a sí mismo).
function calcularDisponibles(resumen, precios, ahora = Date.now(), excluir = []) {
  const salida = {};
  for (const [k, valor] of Object.entries(precios.stock)) {
    const b = resumen && resumen.base ? propio(resumen.base, k) : undefined;
    if (!b || b.valor !== valor) { salida[k] = { base: valor, disponibles: valor, vendidas: 0, reservadas: 0 }; continue; }
    const vendidas = Number(propio(resumen.pagadas || {}, k)) || 0;
    let reservadas = 0;
    for (const r of resumen.reservas || []) {
      if (excluir.includes(r.o) || r.t < b.desde || ahora - r.t >= ventanaDeReserva(r.e)) continue;
      for (const [km, u] of r.m || []) if (km === k) reservadas += u;
    }
    salida[k] = { base: valor, disponibles: Math.max(0, valor - vendidas - reservadas), vendidas, reservadas };
  }
  return salida;
}
// Devuelve { contando, marcos } o null si no hay lista de stock. Si KV falla, se usa la lista tal cual (mejor eso que dejar de vender).
async function stockVivo(env, precios, excluir = []) {
  if (!hayStockEnLista(precios)) return null;
  let resumen = null, contando = false;
  if (env.PEDIDOS) {
    try {
      resumen = await leerResumen(env);
      if (resumenDesfasado(resumen, precios)) { resumen = await reconstruirResumen(env, precios, resumen); await guardarResumen(env, resumen); }
      contando = true;
    } catch (e) { registrar("stock_error", { donde: "stock_vivo", error: String(e && e.message || e) }); resumen = null; }
  }
  return { contando, marcos: calcularDisponibles(resumen, precios, Date.now(), excluir) };
}
const mapaDisponibles = vivo => { if (!vivo || !vivo.contando) return null; const m = {}; for (const [k, v] of Object.entries(vivo.marcos)) m[k] = v.disponibles; return m; };
// Después de guardar un pedido: se actualiza el resumen (nunca hace fallar el pedido).
async function sincronizarStock(env, precios, registro) {
  try {
    const anterior = await leerResumen(env);
    await guardarResumen(env, await reconstruirResumen(env, precios, anterior, registro));
  } catch (e) { registrar("stock_error", { donde: "sincronizar", error: String(e && e.message || e) }); }
}
// Números de pedido anteriores de la misma persona (su navegador los envía): lo que ella misma tiene apartado no le cuenta en contra.
function pedidosPropios(entrada, ...extra) {
  const lista = Array.isArray(entrada && entrada.ordenesPrevias) ? entrada.ordenesPrevias.slice(0, 6) : [];
  return [...extra, ...lista].filter(o => typeof o === "string" && (NUMERO_PEDIDO.test(o) || NUMERO_TRANSFERENCIA.test(o)));
}
// Línea para el aviso de Telegram: cuánto queda de los marcos de este pedido.
async function textoStockQueda(env, precios, registro) {
  try {
    if (!hayStockEnLista(precios)) return null;
    const marcos = marcosConEtiqueta(precios, registro);
    if (!marcos.size) return null;
    const vivo = await stockVivo(env, precios, []);
    if (!vivo || !vivo.contando) return null;
    const partes = [];
    for (const [k, m] of marcos) { const d = propio(vivo.marcos, k); if (d) partes.push(`${m.etiqueta}: ${d.disponibles === 0 ? "AGOTADO" : d.disponibles}`); }
    if (!partes.length) return null;
    return `${partes.some(x => x.endsWith("AGOTADO")) ? "⚠️" : "📦"} Stock de cuadros que queda: ${partes.join(" · ")}`;
  } catch (_) { return null; }
}

// ---------------------------------------------------------------------------------------------------------------------
// Número de pedido
// ---------------------------------------------------------------------------------------------------------------------
function nuevoNumeroPedido() {
  const [a, m, d] = hoyEnChile().split("-");
  const azar = new Uint8Array(5); crypto.getRandomValues(azar);
  return `A${a.slice(2)}${m}${d}-${[...azar].map(b => LETRAS_PEDIDO[b % LETRAS_PEDIDO.length]).join("")}`;
}
const NUMERO_PEDIDO = /^A\d{6}-[A-Z0-9]{5}$/;          // pagos con tarjeta (los crea el Worker)
const NUMERO_TRANSFERENCIA = /^W\d{6}-[A-Z0-9]{5}$/;   // pedidos por transferencia/WhatsApp (los crea la web, el Worker los valida)

// ---------------------------------------------------------------------------------------------------------------------
// Registro (KV, opcional) y avisos (Telegram, opcional)
// ---------------------------------------------------------------------------------------------------------------------
// Cada registro lleva metadatos cortos (hora, estado, tipo): así la lista de pedidos se ordena por hora y se filtra sin leer cada pedido.
async function guardarPedido(env, registro) {
  if (!env.PEDIDOS) return false;
  // Con lista de stock: el pedido anota qué marcos lleva y el resumen de stock se actualiza (ver «Stock en vivo»).
  let precios = null;
  try { precios = await cargarPrecios(env); } catch (_) { /* sin precios no hay stock que contar */ }
  const conStock = hayStockEnLista(precios);
  if (conStock) registro.marcos = marcosDeRegistro(precios, registro);
  const metadata = { t: Date.parse(registro.creado) || Date.now(), e: String(registro.estado || ""), k: registro.tipo === "transferencia" ? "transferencia" : "tarjeta" };
  if (conStock && registro.marcos.length && JSON.stringify(registro.marcos).length <= 600) metadata.m = registro.marcos;   // el límite de KV para metadatos es 1024 bytes
  try {
    await env.PEDIDOS.put("p:" + registro.orden, JSON.stringify(registro), { expirationTtl: 86400 * DIAS_REGISTRO, metadata });
  } catch (e) { registrar("kv_error", { error: String(e && e.message || e) }); return false; }
  if (conStock) await sincronizarStock(env, precios, registro);
  return true;
}
async function leerPedido(env, orden, patron = NUMERO_PEDIDO) {
  if (!env.PEDIDOS || !patron.test(orden)) return null;
  try { const t = await env.PEDIDOS.get("p:" + orden); return t ? JSON.parse(t) : null; }
  catch (e) { registrar("kv_error", { error: String(e && e.message || e) }); return null; }
}

function textoAviso(r, estado) {
  const c = r.cliente || {};
  const lineas = (r.items || []).map(l => `• ${l.cantidad} x ${l.nombre} (${Object.values(l.seleccion || {}).map(valorTexto).join(", ")}) — ${clp(l.total)}`);
  const direccion = r.envioMetodo === "retiro" ? "Retira en Maipú" : [c.direccion, c.comuna, c.ciudad, c.codigoPostal && `CP ${c.codigoPostal}`].filter(Boolean).join(", ");
  return [
    `✅ Pago recibido · Pedido #${r.orden}`,
    `Total: ${clp(r.total)}  (productos ${clp(r.subtotal)} + envío ${clp(r.costoEnvio)})`,
    estado && estado.advertencia ? `⚠️ ${estado.advertencia}` : null,
    estado && estado.stock ? estado.stock : null,
    `Flow: orden ${r.flowOrder || "?"}`,
    "",
    `Cliente: ${c.nombre || "?"}${c.rut ? " · RUT " + c.rut : ""}`,
    `Correo: ${c.email || "?"}`,
    `Teléfono: ${c.telefono || "?"}`,
    `Envío: ${r.envioTexto || ""}`,
    `Dirección: ${direccion}`,
    "",
    "Productos:",
    ...lineas,
    r.nota ? `\nNota del cliente: ${r.nota}` : null,
  ].filter(x => x !== null).join("\n");
}

async function avisarTelegram(env, mensaje) {
  if (!env.TELEGRAM_TOKEN || !env.TELEGRAM_CHAT_ID) return false;
  try {
    const r = await fetch(`https://api.telegram.org/bot${env.TELEGRAM_TOKEN}/sendMessage`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ chat_id: env.TELEGRAM_CHAT_ID, text: mensaje.slice(0, 3900), disable_web_page_preview: true }),
    });
    if (!r.ok) registrar("telegram_error", { http: r.status });
    return r.ok;
  } catch (e) { registrar("telegram_error", { error: String(e && e.message || e) }); return false; }
}

// ---------------------------------------------------------------------------------------------------------------------
// Estado de un pago (lo usan /api/confirmacion y /api/retorno)
// ---------------------------------------------------------------------------------------------------------------------
const ESTADOS = { 1: "pendiente", 2: "pagada", 3: "rechazada", 4: "anulada" };

async function consultarYRegistrar(env, ctx, token, { puedeAvisar, via }) {
  const s = await llamarFlow(env, "GET", "/payment/getStatus", { token });
  const orden = String(s.commerceOrder || "");
  const codigo = Number(s.status);
  const estado = ESTADOS[codigo] || "desconocido";
  let registro = await leerPedido(env, orden);
  let advertencia = null;
  if (registro) {
    if (Number(s.amount) !== registro.total) advertencia = `El monto cobrado por Flow (${clp(Number(s.amount))}) no coincide con el pedido (${clp(registro.total)}). Revísalo antes de despachar.`;
    // Un pedido ya pagado no vuelve atrás por una consulta posterior.
    const yaPagado = registro.estado === "pagada";
    registro.estado = yaPagado ? "pagada" : estado;
    registro.flowOrder = s.flowOrder || registro.flowOrder;
    registro.ultimaConsulta = new Date().toISOString();
    // Por qué camino llegó la información: "confirmacion" (Flow avisa al Worker) o "retorno" (el cliente vuelve desde Flow).
    registro.via = [...new Set([...(registro.via || []), via])];
    if (codigo === 2 && !registro.pagadoEn) registro.pagadoEn = new Date().toISOString();
    if (advertencia) registro.advertencia = advertencia;
    const avisar = codigo === 2 && !registro.avisado && puedeAvisar;
    if (avisar) registro.avisado = true;     // se marca antes de enviar: dos consultas seguidas no duplican el aviso
    await guardarPedido(env, registro);
    if (avisar) {
      let precios = null; try { precios = await cargarPrecios(env); } catch (_) {}
      const stock = precios ? await textoStockQueda(env, precios, registro) : null;
      ctx.waitUntil(avisarTelegram(env, textoAviso(registro, { advertencia, stock })));
    }
  } else if (codigo === 2 && puedeAvisar) {
    // Sin registro (no hay KV): se avisa con lo que trae Flow.
    const opc = (s.optional && typeof s.optional === "object") ? s.optional : {};
    registrar("pago_sin_registro", { orden, flowOrder: s.flowOrder, monto: s.amount });
    ctx.waitUntil(avisarTelegram(env, `✅ Pago recibido · Pedido #${orden}\nTotal: ${clp(Number(s.amount))}\nFlow: orden ${s.flowOrder}\nCliente: ${opc.nombre || s.payer || "?"}\nTeléfono: ${opc.telefono || "?"}\nCorreo: ${s.payer || "?"}\n(Sin registro de productos: activa PEDIDOS (KV) para recibirlos completos.)`));
  }
  registrar("estado_flow", { via, orden, flowOrder: s.flowOrder, estado, monto: s.amount, registrado: !!registro });
  return { orden, codigo, estado, pendingInfo: s.pending_info || null, flow: s };
}

async function leerToken(request) {
  const url = new URL(request.url);
  let token = url.searchParams.get("token");
  if (!token && request.method === "POST") {
    const tipo = (request.headers.get("Content-Type") || "").toLowerCase();
    const cuerpo = (await request.text()).slice(0, 4000);
    if (tipo.includes("application/json")) { try { token = JSON.parse(cuerpo).token; } catch (_) {} }
    else token = new URLSearchParams(cuerpo).get("token");
  }
  token = typeof token === "string" ? token.trim() : "";
  return /^[A-Za-z0-9_-]{8,128}$/.test(token) ? token : "";
}

// ---------------------------------------------------------------------------------------------------------------------
// Rutas
// ---------------------------------------------------------------------------------------------------------------------
function origenesPermitidos(env) {
  const sitio = String(env.SITIO_URL || SITIO_POR_DEFECTO).replace(/\/+$/, "");
  const lista = new Set([sitio]);
  try { const u = new URL(sitio); lista.add(`${u.protocol}//www.${u.hostname.replace(/^www\./, "")}${u.port ? ":" + u.port : ""}`); } catch (_) {}
  String(env.ORIGENES_EXTRA || "").split(",").map(s => s.trim()).filter(Boolean).forEach(o => lista.add(o));
  return lista;
}

async function pagar(request, env, ctx) {
  if (request.method !== "POST") throw new ErrorPedido("metodo", "Usa POST.", 405);
  const origen = request.headers.get("Origin");
  if (!origen || !origenesPermitidos(env).has(origen)) throw new ErrorPedido("origen", "Origen no permitido.", 403);
  const cuerpo = await request.text();
  if (cuerpo.length > MAX_CUERPO) throw new ErrorPedido("demasiado_grande", "Pedido demasiado grande.", 413);
  let entrada; try { entrada = JSON.parse(cuerpo); } catch (_) { throw new ErrorPedido("json", "Pedido ilegible."); }
  if (!entrada || typeof entrada !== "object") throw new ErrorPedido("json", "Pedido ilegible.");

  const precios = await cargarPrecios(env);
  const vivo = await stockVivo(env, precios, pedidosPropios(entrada));   // lo que ya apartó esta misma persona (intento anterior de pago) no le cuenta en contra
  const pedido = calcularPedido(precios, entrada, hoyEnChile(), { disponibles: mapaDisponibles(vivo) });
  const cliente = validarCliente(entrada.cliente, pedido.metodo);
  const nota = limpiar(entrada.nota, 500);

  // Detector de desfase: si lo que la persona vio en pantalla no coincide con lo que calcula el Worker (por ejemplo, cambió un precio
  // mientras tenía la página abierta), no se cobra: se le pide revisar el carrito. El monto que se cobra es SIEMPRE el del Worker.
  if (entrada.totalMostrado !== undefined && Number(entrada.totalMostrado) !== pedido.total) {
    throw new ErrorPedido("precios_cambiaron", "Los precios cambiaron.", 409, { total: pedido.total });
  }

  const orden = nuevoNumeroPedido();
  const cantidadProductos = pedido.lineas.reduce((s, l) => s + l.cantidad, 0);
  const sitio = String(env.SITIO_URL || SITIO_POR_DEFECTO).replace(/\/+$/, "");
  const parametros = {
    commerceOrder: orden,
    subject: `Pedido Accesorizate #${orden} (${cantidadProductos} ${cantidadProductos === 1 ? "producto" : "productos"})`,
    currency: "CLP",
    amount: String(pedido.total),
    email: cliente.email,
    urlConfirmation: `${sitio}/api/confirmacion`,
    urlReturn: `${sitio}/api/retorno`,
    // Datos cortos que Flow guarda junto al pago (se ven en getStatus y en el panel de Flow). El detalle completo va al registro (KV).
    optional: JSON.stringify({ pedido: orden, nombre: cliente.nombre, telefono: cliente.telefono, comuna: cliente.comuna || "retiro" }),
  };
  if (env.FLOW_TIMEOUT) parametros.timeout = String(env.FLOW_TIMEOUT);
  if (env.FLOW_PAYMENT_METHOD) parametros.paymentMethod = String(env.FLOW_PAYMENT_METHOD);

  const flow = await llamarFlow(env, "POST", "/payment/create", parametros);
  let destino;
  try { destino = new URL(String(flow.url)); } catch (_) { destino = null; }
  if (!destino || !/(^|\.)flow\.cl$/.test(destino.hostname) || !flow.token) throw new ErrorPedido("flow_respuesta", "Respuesta inesperada de Flow.", 502);

  await guardarPedido(env, {
    orden, creado: new Date().toISOString(), estado: "creada", flowOrder: flow.flowOrder || null,
    total: pedido.total, subtotal: pedido.subtotal, costoEnvio: pedido.costoEnvio,
    envioMetodo: pedido.metodo, envioTexto: descripcionEnvio(pedido.metodo, pedido.transportista, pedido.envioGratis, pedido.envioMotivo, pedido.envioTodoChile),
    items: pedido.lineas.map(l => ({ id: l.id, nombre: l.nombre, seleccion: l.seleccion, cantidad: l.cantidad, unitario: l.unitario, total: l.total })),
    cliente, nota,
  });
  registrar("pago_creado", { orden, total: pedido.total, flowOrder: flow.flowOrder, lineas: pedido.lineas.length });
  return json({ ok: true, pedido: orden, total: pedido.total, url: `${flow.url}?token=${flow.token}` });
}

async function confirmacion(request, env, ctx) {
  if (request.method !== "POST") return texto("Usa POST.", 405);
  const token = await leerToken(request);
  if (!token) { registrar("confirmacion_sin_token"); return texto("token faltante", 400); }
  try { await consultarYRegistrar(env, ctx, token, { puedeAvisar: true, via: "confirmacion" }); }
  catch (e) { registrar("confirmacion_error", { error: String(e && e.message || e) }); return texto("error", 500); }
  return texto("OK", 200);
}

async function retorno(request, env, ctx) {
  const sitio = String(env.SITIO_URL || SITIO_POR_DEFECTO).replace(/\/+$/, "");
  const token = await leerToken(request);
  if (!token) return redirigir(`${sitio}/pago-fallido.html?motivo=sin-token`);
  let r;
  try { r = await consultarYRegistrar(env, ctx, token, { puedeAvisar: !!env.PEDIDOS, via: "retorno" }); }
  catch (e) { registrar("retorno_error", { error: String(e && e.message || e) }); return redirigir(`${sitio}/pago-fallido.html?motivo=sin-confirmar`); }
  const q = r.orden && NUMERO_PEDIDO.test(r.orden) ? `pedido=${encodeURIComponent(r.orden)}` : "";
  const con = extra => `${[q, extra].filter(Boolean).join("&")}`;
  if (r.codigo === 2) return redirigir(`${sitio}/gracias.html?${con("")}`);
  // Pendiente con "pending_info" = medio de pago que confirma después (por ejemplo, pago en efectivo): se muestra como "recibido, falta la confirmación".
  // Pendiente sin ese dato = la persona volvió sin pagar.
  const pi = r.pendingInfo;
  if (r.codigo === 1 && pi && typeof pi === "object" && (pi.media || pi.date)) return redirigir(`${sitio}/gracias.html?${con("estado=pendiente")}`);
  const motivo = r.codigo === 3 ? "rechazado" : r.codigo === 4 ? "anulado" : "no-pagado";
  return redirigir(`${sitio}/pago-fallido.html?${con("motivo=" + motivo)}`);
}

async function salud(env) {
  const hay = { flow_api_key: !!env.FLOW_API_KEY, flow_secret_key: !!env.FLOW_SECRET_KEY, flow_api_url_valida: FLOW_URLS.includes(String(env.FLOW_API_URL || "").trim().replace(/\/+$/, "")) };
  const entorno = /sandbox/.test(String(env.FLOW_API_URL || "")) ? "SANDBOX (pruebas)" : /www\.flow\.cl/.test(String(env.FLOW_API_URL || "")) ? "PRODUCCIÓN" : "sin definir";
  let precios = null;
  try { const p = await cargarPrecios(env); precios = { productos: Object.keys(p.productos).length, marcos_con_stock: Object.keys(p.stock || {}).length, stock_en_vivo: !!env.PEDIDOS && Object.keys(p.stock || {}).length > 0, generado: p.generado || null, huella: p.huella || null }; } catch (e) { precios = { error: e.codigo || "error" }; }
  return json({ ok: hay.flow_api_key && hay.flow_secret_key && hay.flow_api_url_valida && !!precios.productos, entorno, ...hay, precios, kv_pedidos: !!env.PEDIDOS, telegram: !!(env.TELEGRAM_TOKEN && env.TELEGRAM_CHAT_ID), admin: !!env.ADMIN_CLAVE, sitio: String(env.SITIO_URL || SITIO_POR_DEFECTO) });
}

// ---------------------------------------------------------------------------------------------------------------------
// Pedidos por transferencia (WhatsApp): la web los registra al presionar «Ya transferí, enviar comprobante»
// ---------------------------------------------------------------------------------------------------------------------
// Aquí no se cobra nada: el registro solo sirve para llevar el control (amarillo = esperando la transferencia; la persona que administra
// lo marca como pagado cuando llega el dinero). Aun así, el total se calcula con la lista de precios del Worker, nunca con lo que dice el navegador.
function datosClienteTransferencia(c, metodo) {
  c = c && typeof c === "object" ? c : {};
  const retiro = metodo === "retiro";
  const telefono = limpiar(c.telefono, 25), email = limpiar(c.email, 120);
  const digitos = telefono.replace(/\D/g, "");
  return {
    nombre: limpiar(c.nombre, 80) || "(sin nombre)",
    email: /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? email : "",
    telefono: /^[+\d\s().-]+$/.test(telefono) && digitos.length >= 8 && digitos.length <= 15 ? telefono : "",
    rut: "",   // el RUT no se guarda en el registro: quien cobra lo recibe en el mensaje de WhatsApp
    ciudad: retiro ? "" : limpiar(c.ciudad, 60), comuna: retiro ? "" : limpiar(c.comuna, 60),
    direccion: retiro ? "" : limpiar(c.direccion, 150), codigoPostal: retiro ? "" : limpiar(c.codigoPostal, 10),
  };
}

async function pedidoTransferencia(request, env) {
  if (request.method !== "POST") throw new ErrorPedido("metodo", "Usa POST.", 405);
  const origen = request.headers.get("Origin");
  if (!origen || !origenesPermitidos(env).has(origen)) throw new ErrorPedido("origen", "Origen no permitido.", 403);
  const cuerpo = await request.text();
  if (cuerpo.length > MAX_CUERPO) throw new ErrorPedido("demasiado_grande", "Pedido demasiado grande.", 413);
  let entrada; try { entrada = JSON.parse(cuerpo); } catch (_) { throw new ErrorPedido("json", "Pedido ilegible."); }
  if (!entrada || typeof entrada !== "object") throw new ErrorPedido("json", "Pedido ilegible.");
  const orden = typeof entrada.pedido === "string" ? entrada.pedido.trim() : "";
  if (!NUMERO_TRANSFERENCIA.test(orden)) throw new ErrorPedido("pedido_invalido", "Número de pedido inválido.");
  if (!env.PEDIDOS) return json({ ok: true, registrado: false, pedido: orden });   // sin KV no hay dónde registrar (el mensaje de WhatsApp igual llega)

  // Si la persona vuelve a presionar el botón con el mismo carrito, se actualiza el mismo pedido mientras siga "esperando";
  // un pedido ya marcado como pagado o anulado no se toca.
  const existente = await leerPedido(env, orden, NUMERO_TRANSFERENCIA);
  if (existente && existente.estado !== "esperando") return json({ ok: true, registrado: true, pedido: orden, sinCambios: true });

  const precios = await cargarPrecios(env);
  const vivo = await stockVivo(env, precios, pedidosPropios(entrada, orden));   // este mismo pedido (si se vuelve a enviar) no se cuenta contra sí mismo
  const pedido = calcularPedido(precios, entrada, hoyEnChile(), { tarjeta: false, disponibles: mapaDisponibles(vivo) });
  const cliente = datosClienteTransferencia(entrada.cliente, pedido.metodo);
  const totalMensaje = Number(entrada.totalMostrado);
  const ahora = new Date().toISOString();
  const registro = {
    orden, tipo: "transferencia", estado: "esperando", creado: existente ? existente.creado : ahora, actualizado: ahora,
    total: pedido.total, subtotal: pedido.subtotal, costoEnvio: pedido.costoEnvio,
    envioMetodo: pedido.metodo, envioTexto: descripcionEnvio(pedido.metodo, pedido.transportista, pedido.envioGratis, pedido.envioMotivo, pedido.envioTodoChile),
    items: pedido.lineas.map(l => ({ id: l.id, nombre: l.nombre, seleccion: l.seleccion, cantidad: l.cantidad, unitario: l.unitario, total: l.total })),
    cliente, nota: limpiar(entrada.nota, 500),
  };
  const advertencias = [];
  if (entrada.totalMostrado !== undefined && Number.isFinite(totalMensaje) && totalMensaje !== pedido.total) {
    advertencias.push(`El total del mensaje de WhatsApp (${clp(totalMensaje)}) no coincide con el que calcula la tienda (${clp(pedido.total)}). Revísalo antes de despachar.`);
  }
  if (pedido.faltaStock.length) advertencias.push(`SIN STOCK: ${pedido.faltaStock.map(f => `del marco ${f.marco} hay ${f.disponibles} y el pedido lleva ${f.pedidas}`).join("; ")}. Avisa a la persona antes de despachar.`);
  if (advertencias.length) registro.advertencia = advertencias.join(" ");
  const guardado = await guardarPedido(env, registro);
  registrar("transferencia_registrada", { orden, total: pedido.total, lineas: pedido.lineas.length, guardado });
  return json({ ok: true, registrado: guardado, pedido: orden, total: pedido.total });
}

// Marcar un pedido por transferencia como pagado / anulado / esperando (solo con la clave de administración). Los pagos con tarjeta no se
// pueden cambiar a mano: su estado lo decide Flow.
const ESTADOS_TRANSFERENCIA = ["esperando", "pagada", "anulada"];
async function cambiarEstado(request, env) {
  if (request.method !== "POST") return texto("Usa POST.", 405);
  if (!env.PEDIDOS || !env.ADMIN_CLAVE || String(env.ADMIN_CLAVE).length < 16) return texto("No disponible.", 404);
  const f = new URLSearchParams((await request.text()).slice(0, 4000));
  const clave = f.get("clave") || "";
  if (!iguales(clave, env.ADMIN_CLAVE)) return texto("No autorizado.", 401);
  const orden = (f.get("orden") || "").trim(), estado = (f.get("estado") || "").trim();
  if (!ESTADOS_TRANSFERENCIA.includes(estado)) return texto("Estado inválido.", 400);
  const registro = await leerPedido(env, orden, NUMERO_TRANSFERENCIA);
  if (!registro || registro.tipo !== "transferencia") return texto("Pedido no encontrado: solo se pueden cambiar a mano los pedidos por transferencia.", 404);
  const ahora = new Date().toISOString();
  registro.estado = estado;
  if (estado === "pagada") registro.pagadoEn = registro.pagadoEn || ahora; else delete registro.pagadoEn;
  registro.cambios = [...(registro.cambios || []), { estado, en: ahora }].slice(-10);
  if (!(await guardarPedido(env, registro))) return texto("No se pudo guardar el cambio. Intenta de nuevo.", 500);
  registrar("transferencia_estado", { orden, estado });
  const filtro = ["esperando", "pagada"].includes(f.get("filtro")) ? `&estado=${f.get("filtro")}` : "";
  return redirigir(`${new URL(request.url).origin}/api/pedidos?clave=${encodeURIComponent(clave)}${filtro}`);
}

// ---------------------------------------------------------------------------------------------------------------------
// Lista de pedidos (administración)
// ---------------------------------------------------------------------------------------------------------------------
const MAX_LISTA = 80;
function fechaChile(iso) {
  const t = Date.parse(iso); if (!t) return "";
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-CA", { timeZone: "America/Santiago", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(new Date(t)).map(x => [x.type, x.value]));
  return `${p.year}-${p.month}-${p.day} ${p.hour}:${p.minute}`;
}
// Pedidos guardados antes de existir los metadatos: se ordenan por el día que trae el número de pedido.
function diaDelNumero(nombre) {
  const m = /^p:[AW](\d{2})(\d{2})(\d{2})-/.exec(nombre);
  return m ? (Date.parse(`20${m[1]}-${m[2]}-${m[3]}T12:00:00Z`) || 0) : 0;
}

async function listaPedidos(request, env) {
  if (!env.PEDIDOS || !env.ADMIN_CLAVE || String(env.ADMIN_CLAVE).length < 16) return texto("No disponible.", 404);
  const url = new URL(request.url);
  const clave = url.searchParams.get("clave") || "";
  if (!iguales(clave, env.ADMIN_CLAVE)) return texto("No autorizado.", 401);
  const filtro = ["esperando", "pagada"].includes(url.searchParams.get("estado")) ? url.searchParams.get("estado") : "";

  const claves = [];
  let cursor;
  for (let i = 0; i < 5; i++) {
    const r = await env.PEDIDOS.list({ prefix: "p:", cursor, limit: 1000 });
    claves.push(...r.keys.map(k => ({ nombre: k.name, t: Number(k.metadata && k.metadata.t) || diaDelNumero(k.name), e: (k.metadata && k.metadata.e) || "" })));
    if (r.list_complete) break; cursor = r.cursor;
  }
  const cuenta = { esperando: claves.filter(c => c.e === "esperando").length, pagada: claves.filter(c => c.e === "pagada").length };
  const elegidas = claves.filter(c => !filtro || !c.e || c.e === filtro).sort((a, b) => (b.t - a.t) || (a.nombre < b.nombre ? 1 : -1)).slice(0, MAX_LISTA);
  const leidos = (await Promise.all(elegidas.map(async c => { try { return JSON.parse(await env.PEDIDOS.get(c.nombre)); } catch (_) { return null; } }))).filter(Boolean);
  const registros = leidos.filter(r => !filtro || r.estado === filtro);
  if (url.searchParams.get("formato") === "json") return json({ pedidos: registros });

  const boton = (r, estado, etiqueta, clase) =>
    `<form method="post" action="/api/pedido-estado"><input type="hidden" name="clave" value="${escapar(clave)}"><input type="hidden" name="orden" value="${escapar(r.orden)}"><input type="hidden" name="estado" value="${estado}"><input type="hidden" name="filtro" value="${filtro}"><button class="${clase}">${etiqueta}</button></form>`;
  const filas = registros.map(r => {
    const c = r.cliente || {};
    const transf = r.tipo === "transferencia";
    const etiquetaEstado = transf ? ({ esperando: "esperando transferencia", pagada: "pagada", anulada: "anulada" }[r.estado] || r.estado) : r.estado;
    const detalle = transf
      ? (r.estado === "pagada" && r.pagadoEn ? `Transferencia · marcada el ${fechaChile(r.pagadoEn)}` : "Transferencia (WhatsApp)")
      : ((r.via || []).includes("confirmacion") ? "Tarjeta · Flow avisó: sí" : "Tarjeta · Flow avisó: no");
    const acciones = !transf ? "—"
      : r.estado === "esperando" ? boton(r, "pagada", "Marcar pagado", "pagar") + boton(r, "anulada", "Anular", "anular")
      : boton(r, "esperando", "Volver a «esperando»", "");
    return `<tr class="${escapar(r.estado)}"><td><b>#${escapar(r.orden)}</b><br>${escapar(fechaChile(r.creado))}</td><td>${escapar(etiquetaEstado)}<br><small>${escapar(detalle)}</small>${r.advertencia ? `<br><small class="aviso">⚠ ${escapar(r.advertencia)}</small>` : ""}</td><td>${escapar(clp(r.total))}</td>` +
      `<td>${escapar(c.nombre)}<br>${escapar(c.telefono)}<br>${escapar(c.email)}</td><td>${escapar(r.envioTexto)}<br>${escapar([c.direccion, c.comuna, c.ciudad].filter(Boolean).join(", "))}</td>` +
      `<td>${(r.items || []).map(l => `${escapar(l.cantidad)} x ${escapar(l.nombre)} (${escapar(Object.values(l.seleccion || {}).map(valorTexto).join(", "))})`).join("<br>")}${r.nota ? `<br><i>Nota: ${escapar(r.nota)}</i>` : ""}</td><td>${acciones}</td></tr>`;
  }).join("");
  const vinculo = (estado, etiqueta) => `<a href="${escapar("/api/pedidos?clave=" + encodeURIComponent(clave) + (estado ? "&estado=" + estado : ""))}"${filtro === estado ? ' class="sel"' : ""}>${etiqueta}</a>`;
  return texto(`<!doctype html><meta charset="utf-8"><meta name="robots" content="noindex"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Pedidos</title>` +
    `<style>body{font:14px system-ui;margin:16px}.tabla{overflow-x:auto}table{border-collapse:collapse;width:100%}td,th{border:1px solid #ccc;padding:6px;vertical-align:top;text-align:left}` +
    `tr.pagada{background:#e9f7ec}tr.esperando{background:#fff3c4}tr.creada,tr.pendiente{background:#fff}tr.rechazada,tr.anulada{background:#fdeaea;color:#777}` +
    `form{display:inline-block;margin:2px 4px 2px 0}button{font:inherit;padding:4px 8px;cursor:pointer}button.pagar{background:#2e8b57;color:#fff;border:1px solid #2e8b57}.aviso{color:#a05a00}a{margin-right:12px}a.sel{font-weight:bold}</style>` +
    `<h1>Pedidos (últimos ${registros.length})</h1>` +
    `<p><b>Verde</b> = pagada · <b>Amarillo</b> = pedido por WhatsApp esperando la transferencia (márcalo como pagado cuando llegue el dinero) · <b>Blanco</b> = pago con tarjeta que no se completó · <b>Rojo</b> = rechazada o anulada. Horas de Chile.</p>` +
    `<p>${vinculo("", "Todos")} ${vinculo("esperando", `Esperando transferencia (${cuenta.esperando})`)} ${vinculo("pagada", `Pagados (${cuenta.pagada})`)} <a href="${escapar("/api/stock?clave=" + encodeURIComponent(clave))}">Ver stock de cuadros</a></p>` +
    `<div class="tabla"><table><tr><th>Pedido</th><th>Estado</th><th>Total</th><th>Cliente</th><th>Envío</th><th>Productos</th><th>Acciones</th></tr>${filas}</table></div>`, 200, "text/html; charset=utf-8");
}

// ---------------------------------------------------------------------------------------------------------------------
// /api/stock: lo que queda de cada marco
// ---------------------------------------------------------------------------------------------------------------------
// Sin clave (la usa la tienda): { marcos: { "30x40 negro": { base, disponibles } } }. Con la clave de administración: una tabla con
// lo vendido y lo apartado, y la lista ya actualizada para pegar en ocultos.js cuando repongas.
async function verStock(request, env) {
  if (request.method !== "GET") return texto("Usa GET.", 405);
  const url = new URL(request.url);
  const precios = await cargarPrecios(env);
  const clave = url.searchParams.get("clave");
  if (clave !== null && !(env.ADMIN_CLAVE && String(env.ADMIN_CLAVE).length >= 16 && iguales(clave, env.ADMIN_CLAVE))) return texto("No autorizado.", 401);
  const excluir = pedidosPropios({ ordenesPrevias: String(url.searchParams.get("excluir") || "").split(",").map(x => x.trim()) });
  const vivo = await stockVivo(env, precios, clave !== null ? [] : excluir);
  if (!vivo) return json({ ok: true, activo: false, contando: false, marcos: {} });
  if (clave === null) {
    const marcos = {};
    for (const [k, v] of Object.entries(vivo.marcos)) marcos[k] = { base: v.base, disponibles: v.disponibles };
    return json({ ok: true, activo: true, contando: vivo.contando, marcos });
  }
  const filas = Object.entries(vivo.marcos).sort((a, b) => (a[0] < b[0] ? -1 : 1));
  if (url.searchParams.get("formato") === "json") return json({ ok: true, contando: vivo.contando, marcos: vivo.marcos });
  const tr = filas.map(([k, v]) => `<tr class="${v.disponibles === 0 ? "cero" : v.disponibles <= 2 ? "poco" : ""}"><td>${escapar(k)}</td><td>${v.base}</td><td>${v.vendidas}</td><td>${v.reservadas}</td><td><b>${v.disponibles}</b></td></tr>`).join("");
  const nueva = filas.map(([k, v]) => `${k}: ${v.disponibles}`).join("\n");
  return texto(`<!doctype html><meta charset="utf-8"><meta name="robots" content="noindex"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Stock de cuadros</title>` +
    `<style>body{font:14px system-ui;margin:16px;max-width:760px}table{border-collapse:collapse;width:100%}td,th{border:1px solid #ccc;padding:6px;text-align:left}tr.cero{background:#fdeaea}tr.poco{background:#fff3c4}textarea{width:100%;height:260px;font:13px ui-monospace,monospace}</style>` +
    `<h1>Stock de cuadros</h1>${vivo.contando ? "" : "<p><b>Ojo:</b> no se pudo leer el registro de pedidos (KV): se muestra la lista tal cual, sin descontar ventas.</p>"}` +
    `<p><b>Lista</b> = el número que tienes escrito en ocultos.js. <b>Vendidas</b> = pagadas desde que escribiste ese número. <b>Apartadas</b> = pagos con tarjeta en curso (30 min) y pedidos por transferencia esperando (24 h). <b>Quedan</b> = lo que ve la tienda.</p>` +
    `<table><tr><th>Marco</th><th>Lista</th><th>Vendidas</th><th>Apartadas</th><th>Quedan</th></tr>${tr}</table>` +
    `<h2>Para reponer</h2><p>Si recibiste cuadros, suma lo que repusiste a la columna «Quedan», cambia esos números en tu lista de ocultos.js y listo. Esta es la lista con lo que queda hoy:</p><textarea readonly>${escapar(nueva)}</textarea>` +
    `<p><a href="/api/pedidos?clave=${encodeURIComponent(clave)}">Ver pedidos</a></p>`, 200, "text/html; charset=utf-8");
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const ruta = url.pathname.replace(/\/+$/, "") || "/";
    try {
      if (ruta === "/api/pagar") return await pagar(request, env, ctx);
      if (ruta === "/api/confirmacion") return await confirmacion(request, env, ctx);
      if (ruta === "/api/retorno") return await retorno(request, env, ctx);
      if (ruta === "/api/salud") return await salud(env);
      if (ruta === "/api/pedidos") return await listaPedidos(request, env);
      if (ruta === "/api/stock") return await verStock(request, env);
      if (ruta === "/api/pedido-whatsapp") return await pedidoTransferencia(request, env);
      if (ruta === "/api/pedido-estado") return await cambiarEstado(request, env);
      return json({ ok: false, error: "no_existe" }, 404);
    } catch (e) {
      if (e instanceof ErrorPedido) {
        // Al cliente solo se le entrega el código y un mensaje corto; el detalle de Flow queda en el registro del Worker.
        const { flow, http, ...publico } = e.extra || {};
        if (e.estado >= 500) registrar("error", { ruta, codigo: e.codigo, mensaje: e.message });
        return json({ ok: false, error: e.codigo, mensaje: e.message, ...publico }, e.estado);
      }
      registrar("error_interno", { ruta, error: String(e && e.stack || e) });
      return json({ ok: false, error: "interno", mensaje: "Error inesperado." }, 500);
    }
  },
};

// Solo para las pruebas automáticas (en Cloudflare esta variable no existe y no pasa nada).
if (globalThis.__PRUEBAS_ACCESORIZATE__) Object.assign(globalThis.__PRUEBAS_ACCESORIZATE__, { firmarFlow, precioProducto, validarSeleccion, calcularPedido, validarCliente, nuevoNumeroPedido, textoAviso, descripcionEnvio, reiniciarCachePrecios, calcularDisponibles, marcosDeRegistro });
