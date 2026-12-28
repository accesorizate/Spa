// Los imanes antes se pedían en /pymes/#imanes y ahora tienen su propia página: los enlaces viejos (por ejemplo los que ya
// compartiste en redes) siguen funcionando y llevan a la página nueva.
if (location.pathname.replace(/\/+$/, "") === "/pymes" && location.hash === "#imanes") location.replace("/imanes-personalizados/");

// ===========================================================
// PRODUCTOS OCULTOS
// La lista se escribe al comienzo del archivo (PRODUCTOS_OCULTOS). Aquí solo
// se lee y se deja fuera de la tienda lo que hoy no está disponible.
// Si esa lista tuviera un error de escritura, la tienda muestra todo (no se rompe).
// ===========================================================
function normalizarTexto(s) {
  return String(s ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/\s+/g, " ").trim();
}

// "15-12-2026", "15/12/2026" o "2026-12-15" -> Date a las 00:00 de ese día; null si no se entiende.
function leerFecha(texto) {
  const m = /^(\d{1,4})[-/.](\d{1,2})[-/.](\d{1,4})$/.exec(String(texto).trim());
  if (!m) return null;
  const [anio, mes, dia] = m[1].length === 4 ? [+m[1], +m[2], +m[3]] : [+m[3], +m[2], +m[1]];
  const f = new Date(anio, mes - 1, dia);
  return f.getFullYear() === anio && f.getMonth() === mes - 1 && f.getDate() === dia ? f : null;
}

function leerReglasOcultos(texto) {
  return String(texto || "").split("\n").map(l => l.trim()).filter(l => l && !l.startsWith("#")).map(linea => {
    const partes = linea.split("|");
    let nombre = partes[0].trim();
    const esCategoria = /^categor[ií]a\s*:/i.test(nombre);
    if (esCategoria) nombre = nombre.replace(/^categor[ií]a\s*:/i, "").trim();
    const resto = partes.slice(1).join("|").trim();
    const vuelve = resto ? leerFecha(resto.replace(/^(vuelve|hasta)\s+(el\s+)?/i, "")) : null;
    return { linea, clave: normalizarTexto(nombre), esCategoria, vuelve, fechaNoEntendida: !!resto && !vuelve };
  });
}

const REGLAS_OCULTOS = leerReglasOcultos(typeof PRODUCTOS_OCULTOS === "string" ? PRODUCTOS_OCULTOS : "");

// ¿La línea de la lista apunta a este producto? (por nombre, por código o por categoría)
function reglaCoincide(regla, prod) {
  if (!regla.clave) return false;
  return regla.esCategoria
    ? normalizarTexto(prod.categoria) === regla.clave
    : normalizarTexto(prod.id) === regla.clave || normalizarTexto(prod.nombre) === regla.clave;
}

// Oculta hasta que llegue el día de regreso; sin fecha, hasta que se borre la línea.
function reglaVigente(regla) {
  if (!regla.vuelve) return true;
  const hoy = new Date();
  hoy.setHours(0, 0, 0, 0);
  return hoy < regla.vuelve;
}

// Desde aquí, toda la tienda trabaja solo con los productos que sí están disponibles.
const productosSinOcultos = TODOS_LOS_PRODUCTOS.filter(p => !REGLAS_OCULTOS.some(r => reglaVigente(r) && reglaCoincide(r, p)));
// Un producto con "requiere" (por ejemplo, el servicio de envoltorio, que necesita papel de regalo) solo se muestra si el producto
// que necesita también se muestra: así nadie ve algo que no puede pedir.
const productos = productosSinOcultos.filter(p => !p.requiere || productosSinOcultos.some(q => q.id === p.requiere));

REGLAS_OCULTOS.forEach(r => {
  if (!TODOS_LOS_PRODUCTOS.some(p => reglaCoincide(r, p))) {
    console.warn(`[Productos ocultos] La línea "${r.linea}" no coincide con ningún producto. Revisa cómo está escrita.`);
  }
});

// ===========================================================
// STOCK DE MARCOS (cuadros)
// Las unidades se escriben en ocultos.js (STOCK_MARCOS), una línea por marco: «30x40 Negro: 2». Aquí solo se leen y se usan para
// no ofrecer ni vender lo que no hay. El stock es por marco (tamaño + color o modelo) y lo comparten todos los cuadros que usan ese marco
// (ver "marco" en catalogo.js). Un marco que no aparece en la lista no tiene límite. Si la lista tuviera un error, esa línea se ignora
// y la tienda sigue funcionando.
// ===========================================================
const POCO_STOCK = 5;   // desde cuántas unidades o menos se avisa «Quedan N»
function leerStockMarcos(texto) {
  const stock = new Map(), invalidas = [];
  String(texto || "").split("\n").map(l => l.trim()).filter(l => l && !l.startsWith("#") && !l.startsWith("//")).forEach(linea => {
    const m = /^(.+?)\s*[:=]\s*(\d+)\s*(?:u|un|unid\.?|unidades?)?\s*$/i.exec(linea) || /^(.+?)\s+(\d+)\s*(?:u|un|unid\.?|unidades?)?\s*$/i.exec(linea);
    if (!m) { invalidas.push(linea); return; }
    stock.set(normalizarTexto(m[1]), parseInt(m[2], 10));
  });
  return { stock, invalidas };
}
const { stock: STOCK, invalidas: STOCK_INVALIDAS } = leerStockMarcos(typeof STOCK_MARCOS === "string" ? STOCK_MARCOS : "");
// STOCK arranca con la lista de ocultos.js y, cuando el Worker responde (/api/stock), pasa a ser lo que queda después de las ventas.
const STOCK_LISTA = new Map(STOCK);
const hayStock = STOCK.size > 0;

// "30x40 negro": el marco de un producto con las opciones elegidas (null si el producto no lleva marco).
function claveMarco(prod, sel) {
  const m = prod && prod.marco;
  if (!m || !sel) return null;
  const tamano = m.tamanoFijo ?? sel[m.tamano], modelo = m.modeloFijo ?? sel[m.modelo];
  return tamano && modelo ? normalizarTexto(`${tamano} ${modelo}`) : null;
}
// «30x40 Negro» tal como se lee (para los mensajes).
function etiquetaMarco(prod, sel) {
  const m = prod.marco;
  return `${m.tamanoFijo ?? sel[m.tamano]} ${m.modeloFijo ?? sel[m.modelo]}`;
}
// Unidades de ese marco que hay hoy según la lista (Infinity: sin límite).
function stockDeMarco(clave) { return clave !== null && STOCK.has(clave) ? STOCK.get(clave) : Infinity; }
function valoresValidosDeOpcion(op, sel) { return op.dependeDe ? (op.valoresPorPadre?.[sel[op.dependeDe]] || []) : (op.valores || []); }
// Todas las combinaciones de tamaño y color/modelo de un producto con marco (el resto de las opciones se deja como viene en "base").
function combinacionesDeMarco(prod, base) {
  const m = prod.marco;
  const opT = m.tamano ? prod.opciones.find(o => o.nombre === m.tamano) : null;
  const opM = m.modelo ? prod.opciones.find(o => o.nombre === m.modelo) : null;
  const lista = [];
  (opT ? valoresValidosDeOpcion(opT, base) : [null]).forEach(t => {
    const conT = opT ? { ...base, [opT.nombre]: t } : { ...base };
    (opM ? valoresValidosDeOpcion(opM, conT) : [null]).forEach(c => lista.push(opM ? { ...conT, [opM.nombre]: c } : conT));
  });
  return lista;
}
// ¿Esta combinación de marco no se puede pedir hoy? (según la lista, sin contar lo que ya hay en el carrito)
const marcoAgotado = (prod, sel) => stockDeMarco(claveMarco(prod, sel)) === 0;
function productoAgotado(prod) {
  return !!prod.marco && hayStock && combinacionesDeMarco(prod, valoresBase(prod)).every(sel => marcoAgotado(prod, sel));
}
// ¿Ese valor de la opción de tamaño o de color/modelo está agotado con lo que hay elegido en las demás opciones?
function valorAgotado(prod, op, valor, sel) {
  const m = prod.marco;
  if (!m || !hayStock) return false;
  if (op.nombre === m.modelo) return marcoAgotado(prod, { ...sel, [op.nombre]: valor });
  if (op.nombre === m.tamano) {
    const conT = { ...sel, [op.nombre]: valor };
    const opM = m.modelo ? prod.opciones.find(o => o.nombre === m.modelo) : null;
    return (opM ? valoresValidosDeOpcion(opM, conT) : [null]).every(c => marcoAgotado(prod, opM ? { ...conT, [opM.nombre]: c } : conT));
  }
  return false;
}

// Avisos en la consola (solo para quien administra): líneas que no se entienden o marcos que ningún producto usa.
if (hayStock || STOCK_INVALIDAS.length) {
  STOCK_INVALIDAS.forEach(l => console.warn(`[Stock de marcos] No entiendo la línea "${l}". Se escribe así:  30x40 Negro: 2`));
  const conocidos = new Set();
  TODOS_LOS_PRODUCTOS.filter(p => p.marco).forEach(p => combinacionesDeMarco(p, valoresBase(p)).forEach(sel => conocidos.add(claveMarco(p, sel))));
  STOCK.forEach((n, clave) => { if (!conocidos.has(clave)) console.warn(`[Stock de marcos] «${clave}» no es el marco de ningún producto de la tienda. Revisa cómo está escrito.`); });
}

// ===========================================================
// 2) A partir de aquí es el motor de la tienda. No hace falta tocarlo.
// ===========================================================
const formatoCLP = n => n.toLocaleString("es-CL", { style: "currency", currency: "CLP", maximumFractionDigits: 0 });

function cantidadNumerica(valor) {
  const match = /^(\d+)/.exec(valor || "");
  return match ? parseInt(match[1], 10) : 1;
}

function leerSeleccionDeCard(card) {
  const seleccion = {};
  card.querySelectorAll("select[data-opcion]").forEach(s => {
    const nombre = s.dataset.opcion;
    if (!(nombre in seleccion)) {
      seleccion[nombre] = s.value;
    } else if (Array.isArray(seleccion[nombre])) {
      seleccion[nombre].push(s.value);
    } else {
      seleccion[nombre] = [seleccion[nombre], s.value];
    }
  });
  return seleccion;
}

function formatoValorSeleccion(v) {
  return Array.isArray(v) ? v.join(", ") : v;
}

// -- Precios por cantidad (escalas) --
// Un producto con "escalasPrecio" baja su precio por unidad cuando el cliente pide más unidades (ver las caritas en catalogo.js).
//   escalasPrecio: { opcion: "Varilla", listas: { "Con varilla": [[1,1000],[10,900],[20,800]], ... } }
//   Cada lista son pares [desde cuántas unidades, precio por unidad]. "opcion" es la opción cuyo valor elige la lista.
//   Con "cantidadLibre: true" la tarjeta pide la cantidad escribiéndola o sumando de 1 en 1, sin tope fijo.
const CANTIDAD_MAXIMA = 999;
function normalizarCantidad(valor) {
  const n = parseInt(valor, 10);
  return Number.isFinite(n) ? Math.min(Math.max(n, 1), CANTIDAD_MAXIMA) : 1;
}
function escalasDeProducto(prod, seleccion) {
  const e = prod.escalasPrecio;
  if (!e) return null;
  const lista = e.listas[e.opcion ? seleccion[e.opcion] : "*"];
  return lista && lista.length ? lista : null;
}
function precioPorEscala(prod, seleccion, cantidad) {
  const lista = escalasDeProducto(prod, seleccion);
  if (!lista) return null;
  let precio = lista[0][1];
  lista.forEach(([desde, p]) => { if (cantidad >= desde) precio = p; });
  return precio;
}
// "1 a 9 unidades: $1.000 c/u · 10 a 19 unidades: $900 c/u · 20 o más unidades: $800 c/u"
function textoEscalas(prod, seleccion) {
  const lista = escalasDeProducto(prod, seleccion);
  if (!lista || lista.length < 2) return "";
  const partes = lista.map(([desde, precio], i) => {
    const sig = lista[i + 1];
    const rango = !sig ? `${desde} o más` : sig[0] - 1 === desde ? `${desde}` : `${desde} a ${sig[0] - 1}`;
    return `${rango} unidades: <b>${formatoCLP(precio)} c/u</b>`;
  });
  return `Precio por unidad según la cantidad: ${partes.join(" · ")}`;
}
// Aviso corto para el carrito: cuánto falta para el próximo precio ("" si ya está en el más bajo).
function avisoEscalaSiguiente(prod, seleccion, cantidad) {
  const lista = escalasDeProducto(prod, seleccion);
  const sig = lista && lista.find(([desde]) => desde > cantidad);
  return sig ? `Desde ${sig[0]} unidades, ${formatoCLP(sig[1])} c/u` : "";
}

function precioProducto(prod, seleccion, cantidad = 1) {
  if (prod.escalasPrecio) {
    const porEscala = precioPorEscala(prod, seleccion, cantidad);
    if (porEscala !== null) return porEscala;
  }
  if (prod.combinacionPrecio && prod.preciosPorCombinacion) {
    const clave = prod.combinacionPrecio.map(opcionNombre => seleccion[opcionNombre]).join("|");
    const precio = prod.preciosPorCombinacion[clave];
    if (precio !== undefined) return precio;
  }
  if (prod.grupoPrecio) return prod.precios[seleccion[prod.grupoPrecio]] ?? 0;
  return prod.precioBase ?? 0;
}

// -- Precio por unidad --
// Cuántas unidades trae lo que el cliente tiene elegido, para mostrar cuánto sale cada una al lado del precio.
//  - Una opción con la forma "10 unidades" (o "1 unidad"): se toma de ahí.
//  - Un tamaño que dice "(15-20 unidades)", como en los sets de stickers: da un rango.
//  - Packs fijos (tarjetas de presentación, tira de etiquetas): campo "unidades" del producto en el catálogo.
// Devuelve { min, max } o null cuando es 1 sola unidad (no hay nada que dividir).
function unidadesElegidas(prod, seleccion) {
  if (prod.unidades > 1) return { min: prod.unidades, max: prod.unidades };
  for (const nombre in seleccion) {
    const v = seleccion[nombre];
    if (typeof v !== "string") continue;
    let m = /^(\d+)\s+unidades?$/i.exec(v.trim());
    if (m) { const n = parseInt(m[1], 10); return n > 1 ? { min: n, max: n } : null; }
    m = /\((\d+)(?:\s*-\s*(\d+))?\s+unidades?\)/i.exec(v);
    if (m) {
      const a = parseInt(m[1], 10), b = m[2] ? parseInt(m[2], 10) : a;
      return Math.max(a, b) > 1 ? { min: Math.min(a, b), max: Math.max(a, b) } : null;
    }
  }
  return null;
}

// Texto "$199 c/u" para la tarjeta ("" si es 1 sola unidad). El peso chileno no tiene decimales: si la división no
// es exacta se redondea al peso más cercano y se avisa con "aprox."; un rango de unidades da un rango de precios.
function precioPorUnidadHtml(prod, seleccion) {
  const u = unidadesElegidas(prod, seleccion);
  const precio = precioProducto(prod, seleccion);
  if (!u || !(precio > 0)) return "";
  const cu = `<abbr title="por unidad">c/u</abbr>`;
  if (u.min === u.max) {
    const v = precio / u.min;
    return `${Number.isInteger(v) ? "" : "aprox. "}${formatoCLP(Math.round(v))} ${cu}`;
  }
  return `${formatoCLP(Math.round(precio / u.max))} a ${formatoCLP(Math.round(precio / u.min))} ${cu}`;
}

// -- Envío gratis por cantidad (producto con "envioGratis": { opcion, desde: { valor de esa opción: desde cuántas unidades } }) --
// Cuenta las unidades del pack elegido por las veces que está en el carrito. Si alguna línea llega a su mínimo, el envío
// «Estándar» (dentro de Santiago) es gratis. Misma regla que el Worker de pagos (el Worker es quien manda al cobrar).
function envioGratisDesde(prod, seleccion) {
  const r = prod && prod.envioGratis;
  return r && r.desde ? (Number(r.desde[seleccion[r.opcion]]) || 0) : 0;
}
function lineaTieneEnvioGratis(prod, seleccion, cantidad = 1) {
  const desde = envioGratisDesde(prod, seleccion);
  return desde > 0 && cantidadNumerica(seleccion["Cantidad"]) * cantidad >= desde;
}
function carritoTieneEnvioGratis() {
  return carrito.some(l => { const prod = productos.find(p => p.id === l.id); return !!prod && lineaTieneEnvioGratis(prod, l.seleccion, l.cantidad); });
}
// Línea de la tarjeta del producto: cuánto falta para el envío gratis o que ya lo tiene con esa cantidad.
function textoEnvioGratis(prod, seleccion) {
  const desde = envioGratisDesde(prod, seleccion);
  if (!desde) return "";
  // desde 1 unidad = el producto siempre lo lleva (por ejemplo, el calendario imantado)
  if (desde <= 1) return prod.envioGratis.todoChile ? "Con este producto, el envío a todo Chile es gratis." : "Con este producto, el envío dentro de Santiago es gratis.";
  return lineaTieneEnvioGratis(prod, seleccion) ? "Con esta cantidad, el envío dentro de Santiago es gratis."
    : `Envío gratis dentro de Santiago desde ${desde} fotos.`;
}
// Hay una línea con envío gratis que también vale para periferia y regiones («todoChile»: el calendario imantado).
function carritoTieneEnvioGratisTodoChile() {
  return carrito.some(l => { const prod = productos.find(p => p.id === l.id); return !!prod && !!prod.envioGratis && prod.envioGratis.todoChile === true && lineaTieneEnvioGratis(prod, l.seleccion, l.cantidad); });
}
// Por qué es gratis el envío «Estándar» del carrito (lo dice la etiqueta del envío y el mensaje de WhatsApp).
function motivoEnvioGratis() {
  const linea = carrito.find(l => { const prod = productos.find(p => p.id === l.id); return !!prod && lineaTieneEnvioGratis(prod, l.seleccion, l.cantidad); });
  const prod = linea && productos.find(p => p.id === linea.id);
  return (prod && prod.envioGratis && prod.envioGratis.motivo) || "por cantidad de fotos";
}
function notaEnvioGratisHtml(prod, seleccion) {
  if (!prod.envioGratis) return "";
  const logrado = lineaTieneEnvioGratis(prod, seleccion);
  return `
        <p class="envio-gratis-nota${logrado ? " logrado" : ""}" data-envio-gratis-de="${prod.id}">${textoEnvioGratis(prod, seleccion)}</p>`;
}

// «Después de comprar, envíanos tu foto…»: lo llevan los productos "personalizable". Con "notaFotos" (por ejemplo, "hasta 5 fotos (...)") la nota dice
// cuántas fotos hay que enviar en vez de «tu foto o diseño» (los combos de San Valentín). Con "sinNotaCuando": { opcion, valor } se esconde
// si el cliente elige esa opción (por ejemplo, el llavero «Sin foto»: no hay nada que enviar).
function notaSeEscondeCon(prod, seleccion) {
  const r = prod.sinNotaCuando;
  return !!r && seleccion[r.opcion] === r.valor;
}
function notaPersonalizadaHtml(prod, seleccion) {
  if (!prod.personalizable) return "";
  // Solo los productos con "sinNotaCuando" llevan la marca para encontrarla; en los demás el HTML queda exactamente como antes.
  const marca = prod.sinNotaCuando ? ` data-nota-de="${prod.id}"${notaSeEscondeCon(prod, seleccion) ? " hidden" : ""}` : "";
  return `<p class="nota-personalizada"${marca}>Después de comprar, envíanos ${prod.notaFotos || "tu foto o diseño"} a <strong>venta.accesorizate@gmail.com</strong> indicando tu número de pedido.</p>`;
}

// -- Descuento por cantidad en productos que se venden en packs ("Cantidad": "1 unidad", "25 unidades"...) --
// Muestra, por cada pack, el precio por unidad, cuánto se ahorra frente al pack más chico y cuáles tienen envío gratis.
// No cambia ningún precio: solo calcula con los precios que ya tiene el producto (el Worker sigue siendo quien cobra).
function formatoPorcentaje(n) {
  const r = Math.round(n * 10) / 10;
  return `${String(Number.isInteger(r) ? r : r.toFixed(1)).replace(".", ",")}%`;
}
function packsConDescuento(prod, seleccion) {
  const op = prod.opciones.find(o => o.nombre === "Cantidad");
  if (!prod.descuentosCantidad) return null;   // se activa producto por producto en catalogo.js: descuentosCantidad:true
  if (!op || prod.cantidadLibre || prod.escalasPrecio || prod.sinPrecio) return null;
  const valores = op.dependeDe ? (op.valoresPorPadre?.[seleccion[op.dependeDe]] || []) : (op.valores || []);
  const filas = valores.map(valor => {
    const sel = { ...seleccion, Cantidad: valor };
    return { valor, unidades: cantidadNumerica(valor), total: precioProducto(prod, sel), gratis: lineaTieneEnvioGratis(prod, sel) };
  }).filter(f => f.unidades >= 1 && f.total > 0);
  if (filas.length < 2) return null;
  const base = filas[0];
  const unitarioBase = base.total / base.unidades;
  filas.forEach(f => {
    f.unitario = f.total / f.unidades;
    f.pct = (1 - f.unitario / unitarioBase) * 100;
    f.ahorro = Math.round(unitarioBase * f.unidades - f.total);
  });
  if (!filas.some(f => f.pct > 0.05)) return null;
  return { filas, base };
}
function textoUnidades(n) { return `${n} ${n === 1 ? "unidad" : "unidades"}`; }
// Con "conLista" (la ficha grande del producto) se dibuja también la lista de packs; en las tarjetas chicas solo el resumen.
function descuentosCantidadHtml(prod, seleccion, conLista = false) {
  const info = packsConDescuento(prod, seleccion);
  if (!info) return "";
  const { filas, base } = info;
  const actual = filas.find(f => f.valor === seleccion["Cantidad"]) || base;
  const gratisUnidades = (filas.find(f => f.gratis) || {}).unidades;
  let resumen;
  if (actual.pct > 0.05) {
    const frente = base.unidades === 1 ? `comprar ${textoUnidades(actual.unidades)} sueltas` : `llevar el pack de ${textoUnidades(base.unidades)} varias veces`;
    resumen = `<b>${formatoPorcentaje(actual.pct)} de descuento</b>: ahorras ${formatoCLP(actual.ahorro)} frente a ${frente}.`;
  } else {
    const sig = filas.find(f => f.pct > 0.05);
    resumen = sig ? `Llevando <b>${textoUnidades(sig.unidades)}</b> pagas ${formatoCLP(Math.round(sig.unitario))} c/u (<b>${formatoPorcentaje(sig.pct)} de descuento</b>).` : "";
  }
  const lista = filas.map(f => `
      <li${f.valor === actual.valor ? ' class="actual"' : ""}><button type="button" data-elegir-pack="${f.valor}" aria-pressed="${f.valor === actual.valor}">
        <span class="d-cant">${textoUnidades(f.unidades)}</span>
        <span class="d-unit">${Number.isInteger(f.unitario) ? "" : "aprox. "}${formatoCLP(Math.round(f.unitario))} c/u</span>
        <span class="d-pct">${f.pct > 0.05 ? `−${formatoPorcentaje(f.pct)}` : "precio base"}</span>
        ${f.gratis ? '<span class="d-envio">Envío gratis</span>' : ""}
      </button></li>`).join("");
  return `
        <div class="descuentos-cantidad" data-descuentos-de="${prod.id}">
          <p class="descuentos-titulo">Mientras más llevas, menos pagas por unidad${gratisUnidades ? ` · envío gratis en Santiago desde ${textoUnidades(gratisUnidades)}` : ""}</p>
          ${resumen ? `<p class="descuentos-resumen" aria-live="polite">${resumen}</p>` : ""}
          ${conLista ? `<ul class="descuentos-lista">${lista}
          </ul>` : ""}
        </div>`;
}
// -- Precio de antes (tachado) junto al precio con descuento, como en las tiendas grandes --
// Hoy sale de los descuentos por cantidad: 100 fotos 10x15 valen $25.000, y sueltas serían $40.000. Un producto también puede traer
// "precioAntes: número" para una promoción fija («Antes $29.970, ahora $26.990»), y más adelante un cupón podrá usar el mismo camino.
// "preciosAntes: { valor: número }" lo mismo cuando el precio de antes depende del valor de la opción "grupoPrecio" (los sets de photocards:
// 7 photocards sueltas valen $3.500 y el set completo $2.990).
// Es solo para mostrar: lo que se cobra lo calcula el Worker, con el mismo precio que ya se ve.
function precioAntesDe(prod, seleccion) {
  if (prod.sinPrecio) return null;
  const precio = precioProducto(prod, seleccion);
  const info = packsConDescuento(prod, seleccion);
  const fila = info && info.filas.find(f => f.valor === seleccion["Cantidad"]);
  if (fila && fila.pct > 0.05) return { antes: fila.total + fila.ahorro, precio, pct: fila.pct };
  if (typeof prod.precioAntes === "number" && prod.precioAntes > precio) return { antes: prod.precioAntes, precio, pct: (1 - precio / prod.precioAntes) * 100 };
  const antesOpcion = prod.preciosAntes && prod.grupoPrecio ? prod.preciosAntes[seleccion[prod.grupoPrecio]] : undefined;
  if (typeof antesOpcion === "number" && antesOpcion > precio) return { antes: antesOpcion, precio, pct: (1 - precio / antesOpcion) * 100 };
  return null;
}
// Precio tachado y etiqueta «−37,5%» junto al precio de la ficha. Solo los productos que pueden tener descuento los llevan (escondidos si no hay).
function precioAntesHtml(prod, seleccion) {
  if (!prod.descuentosCantidad && typeof prod.precioAntes !== "number" && !prod.preciosAntes) return "";
  const d = precioAntesDe(prod, seleccion);
  return `<s class="precio-antes" data-antes-de="${prod.id}"${d ? "" : " hidden"}>${d ? formatoCLP(d.antes) : ""}</s><span class="descuento-etiqueta" data-etiqueta-de="${prod.id}"${d ? "" : " hidden"}>${d ? "−" + formatoPorcentaje(d.pct) : ""}</span>`;
}
// Lo mismo, en la línea del carrito (el precio de antes por las veces que está esa línea).
function precioAntesDeLinea(l) {
  const prod = productos.find(p => p.id === l.id);
  const d = prod && l.seleccion ? precioAntesDe(prod, l.seleccion) : null;
  return d && d.precio === l.precio ? { antes: d.antes * l.cantidad, ahorro: (d.antes - d.precio) * l.cantidad } : null;
}

// Tocar una fila de la lista elige ese pack en la lista desplegable de cantidad.
document.addEventListener("click", e => {
  const fila = e.target.closest("[data-elegir-pack]");
  if (!fila) return;
  const card = fila.closest(".card");
  const select = card && card.querySelector('select[data-prod][data-opcion="Cantidad"]');
  if (!select) return;
  select.value = fila.dataset.elegirPack;
  select.dispatchEvent(new Event("change", { bubbles: true }));
  const nuevo = card.querySelector(`[data-elegir-pack="${fila.dataset.elegirPack}"]`);   // la lista se vuelve a dibujar: el foco vuelve a la misma fila
  if (nuevo) nuevo.focus();
});

function precioDesde(prod) {
  // Con stock: el "Desde" cuenta solo los marcos que hoy se pueden pedir.
  if (prod.marco && hayStock) {
    const libres = combinacionesDeMarco(prod, valoresBase(prod)).filter(sel => !marcoAgotado(prod, sel));
    if (libres.length) return Math.min(...libres.map(sel => precioProducto(prod, sel)));
  }
  // Con escalas, el "Desde" es el precio más bajo de 1 sola unidad (los precios por volumen se explican en la tarjeta).
  if (prod.escalasPrecio) return Math.min(...Object.values(prod.escalasPrecio.listas).map(l => l[0][1]));
  if (prod.preciosPorCombinacion) return Math.min(...Object.values(prod.preciosPorCombinacion));
  if (prod.grupoPrecio) return Math.min(...Object.values(prod.precios));
  return prod.precioBase ?? 0;
}

function rutaDesdePlantilla(plantilla, seleccion) {
  let completa = true;
  const ruta = plantilla.replace(/\{([^}]+)\}/g, (_, nombre) => {
    const valor = seleccion[nombre];
    if (valor === undefined || Array.isArray(valor)) { completa = false; return ""; }
    return valor;
  });
  return completa ? ruta : null;
}

function imagenRespaldo(prod) {
  const portada = Array.isArray(prod.imagen) ? prod.imagen[0] : prod.imagen;
  return portada || "imagenes/logo.png";
}

function imagenProducto(prod, seleccion, { priorizarPortada = false } = {}) {
  if (priorizarPortada && prod.imagen) return prod.imagen;

  if (prod.combinacionImagen && prod.imagenesPorCombinacion) {
    const clave = prod.combinacionImagen.map(opcionNombre => seleccion[opcionNombre]).join("|");
    const ruta = prod.imagenesPorCombinacion[clave];
    if (ruta) return ruta;
  }
  if (prod.imagenPlantilla) {
    const ruta = rutaDesdePlantilla(prod.imagenPlantilla, seleccion);
    if (ruta) return ruta;
  }
  if (prod.imagenesPorOpcion) {
    for (const opcionNombre in prod.imagenesPorOpcion) {
      // Con una opción por unidad (multiplePorCantidad, como el diseño del papel de regalo) la foto es la del primer diseño elegido.
      const valorElegido = [].concat(seleccion[opcionNombre])[0];
      const ruta = prod.imagenesPorOpcion[opcionNombre]?.[valorElegido];
      if (ruta) return ruta;
    }
  }
  return prod.imagen || "imagenes/logo.png";
}

function listaImagenesProducto(prod, seleccion, opciones) {
  const resultado = imagenProducto(prod, seleccion, opciones);
  const lista = Array.isArray(resultado) ? resultado : [resultado];
  // "galeriaConOpciones: true" (los sets de photocards): la foto de la opción elegida (por ejemplo, la del número 03) va primero y las demás fotos
  // del producto (set completo, reversos, medidas) siguen detrás, para poder verlas con los puntos de la tarjeta.
  if (prod.galeriaConOpciones && Array.isArray(prod.imagen) && !(opciones && opciones.priorizarPortada)) {
    const delante = [lista[0], ...fotosExtraPorOpcion(prod, seleccion)];
    return [...delante, ...prod.imagen.filter(x => !delante.includes(x))];
  }
  return lista;
}
// "imagenesExtraPorOpcion: { opción: { valor: ruta | [rutas] } }" (con galeriaConOpciones): fotos que van justo después de la de la variante, según lo elegido.
// Los combos de San Valentín las usan para el calendario elegido y para las láminas con todos los diseños del cuadro elegido.
function fotosExtraPorOpcion(prod, seleccion) {
  const extra = [];
  for (const nombre in (prod.imagenesExtraPorOpcion || {})) extra.push(...[].concat(prod.imagenesExtraPorOpcion[nombre][[].concat(seleccion[nombre])[0]] || []));
  return extra;
}
// "opcionesDeFoto: [opciones]": solo esas opciones cambian la foto de la tarjeta (en los combos, elegir el modelo del llavero no la mueve).
// "saltarAFotoDe: [opciones]": al cambiar una de ellas la tarjeta muestra la primera foto extra de esa opción (el calendario elegido).
function fotoInicialTrasCambio(prod, seleccion, opcion, lista) {
  if (!(prod.saltarAFotoDe || []).includes(opcion)) return 0;
  const extra = [].concat((prod.imagenesExtraPorOpcion || {})[opcion]?.[[].concat(seleccion[opcion])[0]] || [])[0];
  const i = extra ? lista.indexOf(extra) : -1;
  return i > 0 ? i : 0;
}

document.addEventListener("error", e => {
  const img = e.target;
  if (!(img instanceof HTMLImageElement) || !img.dataset.respaldo) return;
  const aUrl = ruta => new URL(ruta, document.baseURI).href;
  const logo = "imagenes/logo.png";
  if (img.src === aUrl(logo)) return;
  img.src = img.src === aUrl(img.dataset.respaldo) ? logo : img.dataset.respaldo;
}, true);

// -- Render del catálogo, agrupado por categoría --
// Cada página propia define window.CONFIG_PAGINA para mostrar solo lo suyo. En el inicio no existe y se muestra todo.
//   Página de categoría:  { categorias: [...], tituloSeccion: ... }
//   Página de producto:   { productos: ["id-del-producto", ...], tituloSeccion: "...", categoriaActiva: "Cuadros" }
//     (categoriaActiva = categoría que se marca en el menú, porque el producto vive dentro de esa categoría).
//   Página de temporada (/navidad/): { hub: true, secciones: [{ id, titulo, texto, productos: ["id", ...] }, ...] }
//     Reúne productos de varias categorías, en secciones con su propio título.
//   Guía o página de ideas (carpeta /ideas/): { guia: true }. No muestra catálogo; solo el menú, el carrito y el texto de la página.
//     Una guía puede mostrar tarjetas de producto con su botón «Agregar»: { guia: true, productos: ["id", ...], tituloSeccion: "...",
//     cantidadLibre: ["id", ...] }. La página trae escrito un <div id="catalogo"></div> donde se dibujan las tarjetas, y el nombre y la
//     foto de cada tarjeta llevan a la página del producto. "cantidadLibre" (opcional) pide la cantidad escrita o sumada de 1 en 1
//     en esos productos solo en esta página, sin cambiar catalogo.js (por ejemplo, un pedido con una libreta por alumno).
//   "compacta: true" (en cualquier página con tarjetas normales): las tarjetas se ven más chicas, de a 2 por fila y con la foto al lado,
//     para páginas con muchos productos (así se ven 4 sin hacer scroll). Solo cambia el diseño, no el funcionamiento.
//   Inicio: { inicio: true }. Muestra las 5 secciones principales (SECCIONES_PRINCIPALES en catalogo.js) como tarjetas con su "Desde $".
//   Portada de una sección (/stickers/, /cuadros-personalizados/, /regalos-personalizados/, /pymes/...):
//     { portada: true, seccionActiva: "stickers", tarjetas: [{ titulo, href, texto, categorias: [...] | productos: [...], imagen, alt }], secciones: [...] }
//     Muestra una tarjeta por cada línea de productos, con su foto y su "Desde $" (el precio más bajo disponible).
//     "secciones" es opcional: igual que en la página de temporada, muestra debajo los productos que no tienen página propia.
//   En las páginas de categoría y de producto, "seccionActiva" (opcional) indica qué sección principal se marca en el menú;
//   si no se escribe, se deduce de la categoría.
const PAGINA = window.CONFIG_PAGINA || {};
const SECCIONES = typeof SECCIONES_PRINCIPALES !== "undefined" ? SECCIONES_PRINCIPALES : [];
const esPaginaPropia = !!(PAGINA.categorias || PAGINA.productos || PAGINA.secciones || PAGINA.guia || PAGINA.portada || PAGINA.inicio);
const esPortadaDeTarjetas = !!(PAGINA.inicio || PAGINA.portada);
// Una página puede pedir cantidad escrita (cantidadLibre) en algunos productos aunque catalogo.js no lo diga. El precio no cambia:
// el total es siempre precio por cantidad, igual que en el carrito y en el Worker de pagos.
(PAGINA.cantidadLibre || []).forEach(id => { const p = productos.find(x => x.id === id); if (p) p.cantidadLibre = true; });

// En las páginas de categoría, solo la primera foto se pide de inmediato y con prioridad alta (es lo primero que
// ve el cliente); las demás esperan y van con prioridad baja para no quitarle velocidad a la primera.
// En las portadas, esa primera foto es la de la primera tarjeta (ver más abajo). En el inicio todas cargan al acercarse.
let fotosConPrioridad = esPaginaPropia && !esPortadaDeTarjetas && !PAGINA.guia ? 1 : 0; // en una guía las tarjetas van más abajo del texto: todas cargan al acercarse
const categorias = [...new Set(productos.map(p => p.categoria))];
const categoriasDeLaPagina = PAGINA.categorias ? categorias.filter(c => PAGINA.categorias.includes(c)) : (PAGINA.productos || PAGINA.secciones || PAGINA.guia || esPortadaDeTarjetas ? [] : categorias);
const catalogoEl = document.getElementById("catalogo");
// Las páginas traen escrita una copia de las tarjetas (nombre, foto, precio) dentro de <main id="catalogo">, para que Google y
// quien no tenga JavaScript vean el producto y su precio sin esperar. Aquí se quita y se dibujan las tarjetas de verdad.
if (catalogoEl) catalogoEl.querySelectorAll("[data-catalogo-base]").forEach(el => el.remove());
const navEl = document.getElementById("catNav");
const chipsEl = document.getElementById("catNavChips");

function slugDeCategoria(cat) { return cat.toLowerCase().replace(/[^a-z0-9]+/g, "-"); }

// A dónde lleva una categoría en el menú: a su página si tiene (ver PAGINAS_DE_CATEGORIA
// en catalogo.js) o a su sección dentro del inicio.
function enlaceDeCategoria(cat) {
  if (typeof PAGINAS_DE_CATEGORIA !== "undefined" && PAGINAS_DE_CATEGORIA[cat]) return PAGINAS_DE_CATEGORIA[cat];
  return (esPaginaPropia ? "/" : "") + "#" + slugDeCategoria(cat);
}

function tituloDeSeccion(cat) {
  const t = PAGINA.tituloSeccion;
  return (t && typeof t === "object" ? t[cat] : t) || cat;
}

// Menú: una sola entrada por dirección (si dos categorías comparten página, se muestra la primera).
// El menú ya viene escrito en el HTML de cada página; aquí se vuelve a armar con lo que hay disponible
// hoy, así que si coincide no se mueve nada.
const direccionesDelMenu = new Set();
// Temporada destacada: va primero en el menú, con otro color, y lleva a la página de la fecha (hoy, /regalos-de-san-valentin/).
// Para cambiar de temporada, cambia el nombre y la dirección de abajo (y la misma entrada en el menú escrito en el HTML de cada página).
// Para quitar la entrada del menú de todas las páginas, pon  const DESTACADO_DEL_MENU = null;
// La página /navidad/ sigue publicada, pero ya no se destaca en el menú ni en el inicio.
const DESTACADO_DEL_MENU = { nombre: "San Valentín", href: "regalos-de-san-valentin/" };
const rutaDeLaPagina = location.pathname.replace(/index\.html$/, "");
const destacadoActivo = !!DESTACADO_DEL_MENU && rutaDeLaPagina.endsWith("/" + DESTACADO_DEL_MENU.href);
let menuHtml = DESTACADO_DEL_MENU
  ? `<a href="${DESTACADO_DEL_MENU.href}" class="nav-temporada${destacadoActivo ? " activa" : ""}"${destacadoActivo ? ' aria-current="page"' : ""}>${DESTACADO_DEL_MENU.nombre}</a>`
  : "";
// Menú: la temporada destacada y las 5 secciones principales (SECCIONES_PRINCIPALES en catalogo.js). Una sección sin productos disponibles no aparece.
// Se marca la sección donde estás: con aria-current si estás en su portada, y solo resaltada si estás en una página dentro de ella.
function seccionDeCategoria(cat) { const s = SECCIONES.find(x => x.categorias.includes(cat)); return s ? s.id : null; }
const seccionActivaId = PAGINA.seccionActiva
  || (PAGINA.categorias ? seccionDeCategoria(PAGINA.categorias[0]) : PAGINA.categoriaActiva ? seccionDeCategoria(PAGINA.categoriaActiva) : null);
if (SECCIONES.length) {
  SECCIONES.filter(s => productos.some(p => s.categorias.includes(p.categoria))).forEach(s => {
    // "dentroDeSeccion": una portada que cuelga de una sección (por ejemplo, una portada de limpia pipas dentro de Regalos) no es la portada de esa sección.
    const esLaPortada = !!PAGINA.portada && !PAGINA.dentroDeSeccion && seccionActivaId === s.id;
    const estoyDentro = !esLaPortada && seccionActivaId === s.id;
    menuHtml += `<a href="${s.href}"${esLaPortada ? ' class="activa" aria-current="page"' : estoyDentro ? ' class="activa"' : ""}>${s.nombre}</a>`;
  });
} else {
  // Si el catálogo no trae SECCIONES_PRINCIPALES, el menú se arma con una entrada por categoría, como antes.
  categorias.forEach(cat => {
    const href = enlaceDeCategoria(cat);
    if (direccionesDelMenu.has(href)) return;
    direccionesDelMenu.add(href);
    const esLaPagina = !!(PAGINA.categorias && PAGINA.categorias.includes(cat));
    const esLaSeccion = !esLaPagina && !!PAGINA.categoriaActiva && enlaceDeCategoria(PAGINA.categoriaActiva) === href;
    menuHtml += `<a href="${href}"${esLaPagina ? ' class="activa" aria-current="page"' : esLaSeccion ? ' class="activa"' : ""}>${cat}</a>`;
  });
}
navEl.innerHTML = menuHtml;
if (chipsEl) chipsEl.innerHTML = menuHtml;

// -- Tarjetas de portada: foto, nombre y "Desde $X" --
// El "Desde" es el precio más bajo entre los productos disponibles de esa tarjeta (no cuentan los que se cotizan por WhatsApp
// ni los "Próximamente"). Si una tarjeta se queda sin productos disponibles, no se muestra.
function productosDeTarjeta(t) {
  if (t.productos) return t.productos.map(id => productos.find(p => p.id === id)).filter(Boolean);
  return productos.filter(p => (t.categorias || []).includes(p.categoria));
}
function etiquetaDesde(lista) {
  // Un cuadro cuyos marcos están todos agotados no muestra precio: dice que está agotado (hoy).
  if (lista.length && lista.every(productoAgotado)) return `<span class="desde sin-precio">Agotado por ahora</span>`;
  const precios = lista.filter(p => !p.sinPrecio && !p.proximamente).map(precioDesde).filter(n => n > 0);
  if (precios.length) return `<span class="desde">Desde ${formatoCLP(Math.min(...precios))}</span>`;
  return `<span class="desde sin-precio">${lista.every(p => p.proximamente) ? "Próximamente" : "Cotiza por WhatsApp"}</span>`;
}
function hrefDeTarjeta(href) {
  // Un enlace a un lugar de esta misma página (#imanes) lleva la dirección de la página: las páginas usan <base href="/">.
  return href.startsWith("#") ? location.pathname + href : href;
}
// «Número de diseño» de los cuadros: cuántos diseños tiene la tarjeta (suma de sus productos).
function cantidadDeDisenos(lista) {
  return lista.reduce((n, p) => { const op = (p.opciones || []).find(o => o.nombre === "Número de diseño"); return n + (op ? op.valores.length : 0); }, 0);
}
function renderTarjetaPortada(t, lista, prioridad) {
  const primero = lista[0];
  const foto = t.imagen || listaImagenesProducto(primero, valoresPorDefecto(primero), { priorizarPortada: true })[0];
  const carga = prioridad ? 'loading="eager" fetchpriority="high"' : 'loading="lazy"';
  // En el inicio las tarjetas van bajo un título H2 ("Elige qué quieres personalizar"), así que llevan H3; en las portadas van justo bajo el H1, así que llevan H2.
  const h = PAGINA.inicio || PAGINA.grupos ? "h3" : "h2";
  // Con "contarDisenos" el texto es «N diseños» y sale del catálogo; con "boton", la tarjeta lleva un botón (que es parte del enlace de toda la tarjeta).
  const nDisenos = t.contarDisenos ? cantidadDeDisenos(lista) : 0;
  const texto = nDisenos ? `${nDisenos} diseños` : t.texto;
  return `<a class="tarjeta-portada"${t.id ? ` id="${t.id}"` : ""} href="${hrefDeTarjeta(t.href)}">
    <div class="tarjeta-portada-media"><img src="${foto}" data-respaldo="${imagenRespaldo(primero)}" alt="${t.alt || t.titulo}" ${carga} decoding="async"></div>
    <div class="tarjeta-portada-body"><${h}>${t.titulo}</${h}>${texto ? `<p>${texto}</p>` : ""}${etiquetaDesde(lista)}${t.boton ? `<span class="tarjeta-boton">${t.boton}</span>` : ""}</div>
  </a>`;
}
const conProductos = tarjetas => tarjetas.map(t => ({ t, lista: productosDeTarjeta(t) })).filter(x => x.lista.length);
// Portada con grupos (/cuadros-personalizados/): cada grupo lleva un título H2 (solo para buscadores y lectores de pantalla), su primera tarjeta lleva el
// id del grupo (a ella bajan los botones de salto) y todas las tarjetas se ven en una sola cuadrícula. Un grupo con "primeroEntre": ["10-01", "12-25"]
// (mes-día) pasa al comienzo mientras dure esa temporada y el resto del año va al final.
const gruposVisibles = !(PAGINA.portada && PAGINA.grupos) ? null : PAGINA.grupos
  .map(g => ({ g, items: conProductos(g.tarjetas || []) })).filter(x => x.items.length)
  .map((x, i) => ({ ...x, i }))
  .sort((a, b) => {
    const enTemporada = x => { if (!x.g.primeroEntre) return false; const hoy = hoyEnChile().slice(5); return hoy >= x.g.primeroEntre[0] && hoy <= x.g.primeroEntre[1]; };
    return (enTemporada(b) - enTemporada(a)) || (a.i - b.i);
  });
const tarjetasVisibles = gruposVisibles ? gruposVisibles.flatMap(x => x.items) : conProductos(PAGINA.inicio
    ? SECCIONES.map(s => ({ titulo: s.tituloInicio || s.nombre, href: s.href, categorias: s.categorias, imagen: s.imagen, alt: s.alt }))
    : PAGINA.portada ? (PAGINA.tarjetas || []) : []);
if (esPortadaDeTarjetas && tarjetasVisibles.length) {
  let contenedor = document.getElementById("tarjetasPortada");
  if (!contenedor) {
    contenedor = document.createElement("div");
    contenedor.id = "tarjetasPortada";
    catalogoEl.prepend(contenedor);
  }
  if (gruposVisibles) {
    contenedor.className = "portada-tarjetas portada-grupos";
    let n = 0;
    contenedor.innerHTML = gruposVisibles.map(({ g, items }) => `<section class="portada-grupo"><h2 class="solo-lectores">${g.titulo}</h2>${
      items.map((x, j) => renderTarjetaPortada(j === 0 && g.id ? { ...x.t, id: g.id } : x.t, x.lista, n++ === 0)).join("")
    }</section>`).join("");
  } else {
    contenedor.className = `portada-tarjetas n-${tarjetasVisibles.length}`;
    contenedor.innerHTML = tarjetasVisibles.map((x, i) => renderTarjetaPortada(x.t, x.lista, !!PAGINA.portada && i === 0)).join("");
  }
}

// Página de producto: una sola sección con los productos que ella nombra (los ocultos no aparecen).
const productosDeLaPagina = PAGINA.productos ? PAGINA.productos.map(id => productos.find(p => p.id === id)).filter(Boolean) : [];
if (productosDeLaPagina.length) {
  const seccion = document.createElement("section");
  seccion.className = "categoria";
  seccion.id = "productos";
  seccion.innerHTML = `<div class="wrap"><h2>${tituloDeSeccion("")}</h2><div class="grid${PAGINA.compacta ? " grid-compacta" : ""}">${productosDeLaPagina.map(renderCard).join("")}</div></div>`;
  catalogoEl.appendChild(seccion);
}

// Página de temporada: varias secciones, cada una con los productos que ella nombra (los ocultos no aparecen
// y una sección que se queda sin productos no se muestra).
// Cada sección nombra sus productos por código ("productos") o por categoría completa ("categorias").
const seccionesDeLaPagina = (PAGINA.secciones || [])
  .map(s => ({ ...s, lista: s.productos
    ? s.productos.map(id => productos.find(p => p.id === id)).filter(Boolean)
    : productos.filter(p => (s.categorias || []).includes(p.categoria)) }))
  .filter(s => s.lista.length);
seccionesDeLaPagina.forEach(s => {
  const seccion = document.createElement("section");
  seccion.className = "categoria";
  seccion.id = s.id;
  seccion.innerHTML = `<div class="wrap"><h2>${s.titulo}</h2>${s.texto ? `<p class="seccion-texto">${s.texto}</p>` : ""}<div class="grid${PAGINA.compacta ? " grid-compacta" : ""}">${s.lista.map(renderCard).join("")}</div></div>`;
  catalogoEl.appendChild(seccion);
});

categoriasDeLaPagina.forEach(cat => {
  const slug = slugDeCategoria(cat);
  const seccion = document.createElement("section");
  seccion.className = "categoria";
  seccion.id = slug;
  seccion.innerHTML = `<div class="wrap"><h2>${tituloDeSeccion(cat)}</h2><div class="grid${PAGINA.compacta ? " grid-compacta" : ""}">${
    productos.filter(p => p.categoria === cat).map(renderCard).join("")
  }</div></div>`;
  catalogoEl.appendChild(seccion);
});

// Productos que esta página muestra hoy (los ocultos no cuentan).
const productosVisiblesDePagina = PAGINA.productos ? productosDeLaPagina : productos.filter(p => categoriasDeLaPagina.includes(p.categoria));

// Página de categoría cuyos productos están todos ocultos por ahora.
if (PAGINA.guia && PAGINA.productos && !productosDeLaPagina.length) {
  if (catalogoEl) catalogoEl.remove(); // guía cuyos productos están todos ocultos por ahora: no se muestra la sección vacía
} else if (esPortadaDeTarjetas ? !tarjetasVisibles.length : ((PAGINA.categorias && !categoriasDeLaPagina.length) || (PAGINA.productos && !productosDeLaPagina.length) || (PAGINA.secciones && !seccionesDeLaPagina.length))) {
  catalogoEl.innerHTML = `<p class="sin-productos">Por ahora no tenemos productos disponibles en esta categoría. <a href="/">Volver al inicio</a>.</p>`;
}

// -- Categoría activa mientras se scrollea --
const seccionesCategoria = document.querySelectorAll("section.categoria");
const headerEl = document.querySelector("header");

function actualizarCategoriaActiva() {
  if (esPaginaPropia) return; // en una página de categoría o de producto el menú ya marca dónde estás
  const limite = headerEl.offsetHeight + 12;
  let activa = null;
  seccionesCategoria.forEach(seccion => {
    if (seccion.getBoundingClientRect().top <= limite) {
      activa = seccion.id;
    }
  });
  document.querySelectorAll("#catNav a, #catNavChips a").forEach(enlace => {
    enlace.classList.toggle("activa", activa !== null && enlace.getAttribute("href") === `#${activa}`);
  });
}

let categoriaActivaEnEspera = false;
window.addEventListener("scroll", () => {
  if (categoriaActivaEnEspera) return;
  categoriaActivaEnEspera = true;
  requestAnimationFrame(() => {
    actualizarCategoriaActiva();
    categoriaActivaEnEspera = false;
  });
});
actualizarCategoriaActiva();

// ---- Opciones de un producto ----
// Las usan la tarjeta del catálogo y el editor del carrito, así ambos se
// comportan igual (opciones que dependen de otra, un diseño por unidad, etc.).
function htmlOpciones(valores, elegido) {
  return valores.map(v => `<option value="${v}"${v === elegido ? " selected" : ""}>${v}</option>`).join("");
}

// "etiqueta" es el nombre que leen los lectores de pantalla (aria-label): la etiqueta visible no está unida al select.
function selectOpcionHtml(attrId, nombre, valores, elegido, dependeDe, etiqueta) {
  return `
    <select ${attrId} data-opcion="${nombre}" aria-label="${etiqueta || nombre}"${dependeDe ? ` data-depende-de="${dependeDe}"` : ""}>
      ${htmlOpciones(valores, elegido)}
    </select>
  `;
}

function etiquetaMultiple(op, n) {
  return `${op.nombre} (${n === 1 ? "elige 1 diseño" : `elige ${n} diseños, uno por unidad`})`;
}

// attrId marca de quién es cada select: en la tarjeta es data-prod="id",
// en el editor del carrito es data-edit="lineaId".
function opcionesHtmlDe(prod, seleccion, attrId) {
  return prod.opciones.map(op => {
    if (op.multiplePorCantidad) {
      const n = cantidadNumerica(seleccion[op.multiplePorCantidad]);
      const elegidos = [].concat(seleccion[op.nombre] ?? []);
      const selectsHtml = Array.from({ length: n }, (_, i) =>
        selectOpcionHtml(attrId, op.nombre, op.valores, elegidos[i] ?? op.valores[0], undefined, `${op.nombre} de ${prod.nombre}, unidad ${i + 1}`)
      ).join("");
      return `
        <div class="opcion opcion-multiple" data-opcion-multiple="${op.nombre}">
          <label>${etiquetaMultiple(op, n)}</label>
          <div class="opcion-multiple-selects">${selectsHtml}</div>
        </div>
      `;
    }
    const valores = op.dependeDe ? (op.valoresPorPadre?.[seleccion[op.dependeDe]] || []) : op.valores;
    return `
      <div class="opcion">
        <label>${op.nombre}</label>
        ${selectOpcionHtml(attrId, op.nombre, valores, seleccion[op.nombre], op.dependeDe, `${op.nombre} de ${prod.nombre}`)}
      </div>
    `;
  }).join("");
}

// -- Vista grande de producto (por ahora, los cuadros personalizados): fotos grandes con miniaturas, zoom y los datos a la derecha --
// Se activa con "vistaGrande:true" en el producto de catalogo.js y SOLO en la página propia del producto (la que muestra ese único
// producto). En listados, portadas, páginas de temporada y guías el producto sigue con la tarjeta de siempre.
//   - La descripción no se muestra en esta vista (el texto de la página ya explica tamaños y marcos), pero el buscador sí la usa.
//   - Fotos: las de portada del producto y, al final, la de la variante elegida (por ejemplo, el diseño en ese marco).
//     Al cambiar una opción, la galería salta a la foto de esa variante (si ninguna opción cambia la foto, se queda la que se estaba mirando).
//   - Zoom en computador: al pasar el mouse sobre la foto aparece una lupa y, a la derecha, el detalle ampliado.
//   - Al hacer clic (o tocar, en el celular) se abre la foto a pantalla completa: flechas, deslizar para cambiar de foto y tocar para acercar.
//   - "fotosGrandes: { sufijo:'-grande', salvo:[...] }": cada foto tiene una versión de más resolución para el zoom
//     («foto.webp» -> «foto-grande.webp»); "salvo" lista las que no la tienen. Sin ese campo se usa la misma foto, y si no tiene
//     resolución suficiente para acercar, el zoom del mouse no aparece (el clic igual abre la foto grande).
function iconoAmpliar() { return `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><line x1="21" y1="21" x2="16.65" y2="16.65"/><line x1="11" y1="8" x2="11" y2="14"/><line x1="8" y1="11" x2="14" y2="11"/></svg>`; }
function jsonEnAtributo(valor) { return JSON.stringify(valor).replace(/&/g, "&amp;").replace(/'/g, "&#39;"); }
function zoomConMouse() { return window.matchMedia("(min-width: 900px) and (hover: hover) and (pointer: fine)").matches; }

function usaVistaGrande(prod) {
  // Solo en la página propia del producto (las listas, el inicio y las guías siguen con la tarjeta normal).
  // Una página con "grande: true" (las de photocards) usa la vista grande en cada producto de sus secciones: un producto por artista.
  return !!prod.vistaGrande && !prod.cantidadLibre && !prod.escalasPrecio && !PAGINA.guia && !PAGINA.hub
    && ((Array.isArray(PAGINA.productos) && PAGINA.productos.includes(prod.id))
      || (!!PAGINA.grande && (PAGINA.secciones || []).some(sec => (sec.productos || []).includes(prod.id))));
}

// "galeriaPorOpcion: { opcion:'Set', listas:{ valor: [fotos] }, alts:{ valor: texto } }": las fotos de portada cambian con la opción
// (las fotos del set elegido en las photocards); si el valor no está en la lista, se usan las del producto.
function portadaDeGaleria(prod, seleccion) {
  const g = prod.galeriaPorOpcion;
  const lista = g && g.listas && g.listas[seleccion[g.opcion]];
  return [].concat(lista || prod.imagen || []);
}

// Fotos de la galería: la portada del producto y, al final, la de la variante elegida si no es una de ellas.
function fotosDeGaleria(prod, seleccion) {
  const portada = portadaDeGaleria(prod, seleccion);
  const variante = listaImagenesProducto(prod, seleccion);
  const fotos = [...portada];
  variante.forEach(ruta => { if (!fotos.includes(ruta)) fotos.push(ruta); });
  if (!fotos.length) fotos.push("imagenes/logo.png");
  return { fotos, portadas: portada.length, indiceVariante: Math.max(0, fotos.indexOf(variante[0])) };
}

function altsDeGaleria(prod, galeria, seleccion) {
  const detalle = Object.entries(seleccion).map(([k, v]) => `${k}: ${formatoValorSeleccion(v)}`).join(", ");
  return galeria.fotos.map((_, i) =>
    i >= galeria.portadas ? `${prod.nombre}, ${detalle}` : i === 0 ? ((prod.galeriaPorOpcion?.alts?.[seleccion[prod.galeriaPorOpcion.opcion]]) || prod.alt || prod.nombre) : `${prod.nombre}, foto ${i + 1}`);
}

function miniaturasHtml(prod, fotos, activa) {
  return fotos.map((f, i) => `<button type="button" class="miniatura${i === activa ? " active" : ""}" data-indice="${i}" aria-label="Ver foto ${i + 1}" aria-current="${i === activa}"><img src="${f}" alt="" width="64" height="64" loading="lazy" fetchpriority="low" decoding="async" data-respaldo="${imagenRespaldo(prod)}"></button>`).join("");
}

function renderCardGrande(prod) {
  const seleccionInicial = valoresPorDefecto(prod);
  const galeria = fotosDeGaleria(prod, seleccionInicial);
  const alts = altsDeGaleria(prod, galeria, seleccionInicial);
  const fotos = galeria.fotos;

  let cargaFoto = 'loading="lazy" fetchpriority="low"';
  if (fotosConPrioridad > 0) { fotosConPrioridad--; cargaFoto = 'loading="eager" fetchpriority="high"'; }

  const notaHtml = notaPersonalizadaHtml(prod, seleccionInicial);
  const botonHtml = prod.accionPersonalizada?.tipo === "whatsapp"
    ? `<button type="button" class="add-btn" onclick="cotizarPorWhatsapp('${prod.id}')">${prod.accionPersonalizada.boton || "Cotizar por WhatsApp"}</button>`
    : `<button type="button" class="add-btn" onclick="agregarAlCarrito('${prod.id}')">Agregar</button>`;
  const precioHtml = prod.sinPrecio
    ? ""
    : `<p class="precio-grande"><span class="precio-wrap"><span class="price${precioAntesDe(prod, seleccionInicial) ? " con-descuento" : ""}" data-precio-de="${prod.id}">${formatoCLP(precioProducto(prod, seleccionInicial))}</span>${precioAntesHtml(prod, seleccionInicial)}${
        (txt => `<span class="precio-unidad" data-unidad-de="${prod.id}"${txt ? "" : " hidden"}>${txt}</span>`)(precioPorUnidadHtml(prod, seleccionInicial))
      }</span></p>`;

  return `
    <article class="card card-grande" data-card-id="${prod.id}">
      <div class="galeria${prod.galeriaLarga ? " galeria-muchas" : ""}">
        <div class="galeria-miniaturas" role="group" aria-label="Fotos del producto"${fotos.length > 1 ? "" : " hidden"}>${miniaturasHtml(prod, fotos, 0)}</div>
        <div class="card-media galeria-principal" data-media-de="${prod.id}" data-imagenes='${jsonEnAtributo(fotos)}' data-alts='${jsonEnAtributo(alts)}' data-activa="0"${atributoFotosAutomaticas(prod)}>
          <img data-imagen-de="${prod.id}" src="${fotos[0]}" data-respaldo="${imagenRespaldo(prod)}" alt="${alts[0]}" ${cargaFoto} decoding="async">
          <span class="zoom-lente" hidden></span>
          <button type="button" class="galeria-ampliar" aria-label="Ver la foto a pantalla completa">${iconoAmpliar()}</button>
          <span class="galeria-contador" aria-hidden="true"${fotos.length > 1 ? "" : " hidden"}>1 / ${fotos.length}</span>
        </div>
      </div>
      <div class="card-body">
        <h3>${prod.tituloTarjeta || prod.nombre}</h3>
        ${precioHtml}
        ${opcionesHtmlDe(prod, seleccionInicial, `data-prod="${prod.id}"`)}${prod.cotizador ? cotizadorHtml(prod) : ""}${descuentosCantidadHtml(prod, seleccionInicial, true)}${notaEnvioGratisHtml(prod, seleccionInicial)}
        ${notaHtml}
        ${prod.notaBoton ? `<p class="nota-boton">${prod.notaBoton}</p>` : ""}${prod.requiere ? `<p class="aviso-requisito" data-aviso-de="${prod.id}" role="status" hidden></p>` : ""}
        <div class="card-foot${prod.sinPrecio ? " sin-precio" : ""}">${botonHtml}</div>
      </div>
      <div class="zoom-panel" hidden aria-hidden="true"></div>
    </article>
  `;
}

// Muestra la foto número "indice" en la foto grande y marca su miniatura.
function mostrarFotoGaleria(card, indice) {
  const media = card.querySelector(".galeria-principal");
  if (!media) return;
  const fotos = JSON.parse(media.dataset.imagenes || "[]"), alts = JSON.parse(media.dataset.alts || "[]");
  if (!fotos[indice]) return;
  const img = media.querySelector("img");
  if (img.getAttribute("src") !== fotos[indice]) img.src = fotos[indice];
  img.alt = alts[indice] || img.alt;
  media.dataset.activa = String(indice);
  card.querySelectorAll(".miniatura").forEach((m, i) => { m.classList.toggle("active", i === indice); m.setAttribute("aria-current", String(i === indice)); });
  const contador = media.querySelector(".galeria-contador");
  if (contador) contador.textContent = `${indice + 1} / ${fotos.length}`;
  finalizarZoom();
  if (zoomConMouse()) { const prod = productos.find(p => p.id === card.dataset.cardId); setTimeout(() => datosDeZoom(prod, fotos[indice]), 250); }
}

// Al cambiar el tamaño, el marco o el diseño: se rehace la galería y se muestra la foto de esa variante.
function actualizarGaleriaGrande(prod, card, seleccion) {
  const media = card.querySelector(".galeria-principal");
  if (!media) return;
  const galeria = fotosDeGaleria(prod, seleccion);
  // Si ninguna opción cambia la foto (como la cantidad de las fotos Polaroid), se queda la foto que la persona estaba mirando
  const fotoPorVariante = !!(prod.combinacionImagen && prod.imagenesPorCombinacion) || !!prod.imagenPlantilla || !!prod.imagenesPorOpcion;
  const indice = fotoPorVariante ? galeria.indiceVariante : Math.min(Number(media.dataset.activa || 0), galeria.fotos.length - 1);
  media.dataset.imagenes = JSON.stringify(galeria.fotos);
  media.dataset.alts = JSON.stringify(altsDeGaleria(prod, galeria, seleccion));
  const tira = card.querySelector(".galeria-miniaturas");
  if (tira) {
    // Si son las mismas miniaturas, solo se cambia la foto de la última: así no se mueve nada bajo el mouse
    const botones = tira.querySelectorAll(".miniatura");
    if (botones.length === galeria.fotos.length) {
      botones.forEach((b, i) => { const im = b.querySelector("img"); if (im && im.getAttribute("src") !== galeria.fotos[i]) im.src = galeria.fotos[i]; });
    } else {
      tira.innerHTML = miniaturasHtml(prod, galeria.fotos, indice);
    }
    tira.hidden = galeria.fotos.length <= 1;
  }
  const contador = media.querySelector(".galeria-contador");
  if (contador) contador.hidden = galeria.fotos.length <= 1;
  mostrarFotoGaleria(card, indice);
}

// -- Fotos de más resolución para el zoom --
function fotoGrandeDe(prod, ruta) {
  const g = prod.fotosGrandes;
  if (!g || !ruta || (g.salvo || []).includes(ruta)) return ruta;
  return ruta.replace(/(\.[a-z0-9]+)$/i, `${g.sufijo || "-grande"}$1`);
}
const fotosCargadas = new Map();
function cargarFoto(url) {
  if (!fotosCargadas.has(url)) {
    fotosCargadas.set(url, new Promise(resolver => {
      const i = new Image();
      i.onload = () => resolver({ url, w: i.naturalWidth, h: i.naturalHeight });
      i.onerror = () => resolver(null);
      i.src = url;
    }));
  }
  return fotosCargadas.get(url);
}
// La mejor versión disponible de una foto: la grande si existe y, si no, la misma. Devuelve { url, w, h } o null.
async function datosDeZoom(prod, ruta) {
  const grande = fotoGrandeDe(prod, ruta);
  for (const url of grande === ruta ? [ruta] : [grande, ruta]) {
    const d = await cargarFoto(url);
    if (d) return d;
  }
  return null;
}

// -- Zoom con el mouse (solo en computador) --
const zoomEstado = { media: null, datos: null, ficha: 0, x: 0, y: 0 };
function finalizarZoom() {
  zoomEstado.ficha++; zoomEstado.media = null; zoomEstado.datos = null;
  document.querySelectorAll(".zoom-lente, .zoom-panel").forEach(el => { el.hidden = true; });
}
function iniciarZoom(media) {
  const card = media.closest(".card-grande"), prod = productos.find(p => p.id === card.dataset.cardId);
  const ficha = ++zoomEstado.ficha; zoomEstado.media = media; zoomEstado.datos = null;
  datosDeZoom(prod, media.querySelector("img").getAttribute("src")).then(d => {
    if (ficha !== zoomEstado.ficha || !d) return;
    const aumento = Math.min(3, d.w / media.clientWidth);
    if (aumento < 1.3) return; // la foto no tiene resolución para acercar
    const panel = card.querySelector(".zoom-panel"), cuerpo = card.querySelector(".card-body");
    const rc = card.getBoundingClientRect(), rb = cuerpo.getBoundingClientRect(), rm = media.getBoundingClientRect();
    panel.style.left = `${rb.left - rc.left}px`; panel.style.top = `${rm.top - rc.top}px`;
    panel.style.width = `${rb.width}px`; panel.style.height = `${rm.height}px`;
    panel.style.backgroundImage = `url("${d.url}")`;
    zoomEstado.datos = { ...d, aumento, panel, lente: media.querySelector(".zoom-lente") };
    moverZoom();
  });
}
function moverZoom() {
  const z = zoomEstado.datos, media = zoomEstado.media;
  if (!z || !media) return;
  const cw = media.clientWidth, ch = media.clientHeight;
  const escala = Math.min(cw / z.w, ch / z.h), dw = z.w * escala, dh = z.h * escala, ox = (cw - dw) / 2, oy = (ch - dh) / 2; // la foto cabe entera dentro del cuadro
  const pw = parseFloat(z.panel.style.width), ph = parseFloat(z.panel.style.height);
  const lw = Math.min(pw / z.aumento, dw), lh = Math.min(ph / z.aumento, dh);
  const lx = Math.min(Math.max(zoomEstado.x - lw / 2, ox), ox + dw - lw), ly = Math.min(Math.max(zoomEstado.y - lh / 2, oy), oy + dh - lh);
  z.lente.style.cssText = `width:${lw}px;height:${lh}px;left:${lx}px;top:${ly}px`;
  z.panel.style.backgroundSize = `${dw * pw / lw}px ${dh * ph / lh}px`;
  z.panel.style.backgroundPosition = `${-(lx - ox) * pw / lw}px ${-(ly - oy) * ph / lh}px`;
  z.lente.hidden = false; z.panel.hidden = false;
}
document.addEventListener("mousemove", e => {
  if (!zoomConMouse()) return;
  const media = e.target.closest && e.target.closest(".card-grande .galeria-principal");
  if (!media) return;
  const r = media.getBoundingClientRect();
  zoomEstado.x = e.clientX - r.left; zoomEstado.y = e.clientY - r.top;
  if (zoomEstado.media !== media) iniciarZoom(media); else moverZoom();
});
document.addEventListener("mouseout", e => {
  const media = e.target.closest && e.target.closest(".card-grande .galeria-principal");
  if (media && !media.contains(e.relatedTarget)) finalizarZoom();
});
document.addEventListener("mouseover", e => {
  const mini = zoomConMouse() && e.target.closest && e.target.closest(".card-grande .miniatura");
  if (mini) mostrarFotoGaleria(mini.closest(".card-grande"), Number(mini.dataset.indice));
});
document.addEventListener("click", e => {
  const mini = e.target.closest(".card-grande .miniatura");
  if (mini) { mostrarFotoGaleria(mini.closest(".card-grande"), Number(mini.dataset.indice)); return; }
  const media = e.target.closest(".card-grande .galeria-principal");
  if (media) abrirVisor(media.closest(".card-grande"), Number(media.dataset.activa || 0), e.target.closest(".galeria-ampliar") || media.querySelector("img"));
});
// En el celular, deslizar la foto cambia a la siguiente o a la anterior.
let deslizar = null;
document.addEventListener("touchstart", e => {
  const media = e.touches.length === 1 && e.target.closest && e.target.closest(".card-grande .galeria-principal");
  deslizar = media ? { media, x: e.touches[0].clientX, y: e.touches[0].clientY } : null;
}, { passive: true });
document.addEventListener("touchend", e => {
  if (!deslizar) return;
  const t = e.changedTouches[0], dx = t.clientX - deslizar.x, dy = t.clientY - deslizar.y, media = deslizar.media; deslizar = null;
  if (Math.abs(dx) < 40 || Math.abs(dx) < Math.abs(dy) * 1.5) return;
  const n = JSON.parse(media.dataset.imagenes || "[]").length, i = Number(media.dataset.activa || 0) + (dx < 0 ? 1 : -1);
  if (n > 1) mostrarFotoGaleria(media.closest(".card-grande"), (i + n) % n);
}, { passive: true });

// -- Visor a pantalla completa: flechas, deslizar y acercar --
const visor = { el: null, card: null, prod: null, fotos: [], alts: [], indice: 0, acercada: false, previo: null, arrastre: null, toque: null };
function crearVisor() {
  const el = document.createElement("div");
  el.id = "visorFotos"; el.className = "visor"; el.hidden = true;
  el.setAttribute("role", "dialog"); el.setAttribute("aria-modal", "true"); el.setAttribute("aria-label", "Fotos del producto");
  el.innerHTML = `
    <div class="visor-barra"><span class="visor-contador" aria-live="polite"></span><button type="button" class="visor-cerrar" aria-label="Cerrar las fotos">×</button></div>
    <button type="button" class="visor-flecha visor-anterior" aria-label="Foto anterior">‹</button>
    <div class="visor-lienzo"><img class="visor-img" alt="" draggable="false"></div>
    <button type="button" class="visor-flecha visor-siguiente" aria-label="Foto siguiente">›</button>
    <p class="visor-ayuda">Toca o haz clic en la foto para acercar</p>`;
  document.body.appendChild(el);
  visor.el = el;
  const lienzo = el.querySelector(".visor-lienzo"), img = el.querySelector(".visor-img");
  el.querySelector(".visor-cerrar").addEventListener("click", cerrarVisor);
  el.querySelector(".visor-anterior").addEventListener("click", () => mostrarEnVisor(visor.indice - 1));
  el.querySelector(".visor-siguiente").addEventListener("click", () => mostrarEnVisor(visor.indice + 1));
  img.addEventListener("load", ajustarVisor);
  window.addEventListener("resize", () => { if (!el.hidden) ajustarVisor(); });
  img.addEventListener("click", e => { if (visor.arrastre && visor.arrastre.movido) { visor.arrastre = null; return; } alternarAcercar(e); });
  lienzo.addEventListener("click", e => { if (e.target === lienzo && !visor.acercada) cerrarVisor(); });
  // Arrastrar con el mouse para recorrer la foto acercada (con el dedo, la foto se desplaza sola)
  lienzo.addEventListener("pointerdown", e => { if (e.pointerType === "mouse" && visor.acercada) visor.arrastre = { x: e.clientX, y: e.clientY, sl: lienzo.scrollLeft, st: lienzo.scrollTop, movido: false }; });
  lienzo.addEventListener("pointermove", e => {
    const a = visor.arrastre; if (!a || !(e.buttons & 1)) return;
    if (Math.abs(e.clientX - a.x) + Math.abs(e.clientY - a.y) > 5) a.movido = true;
    lienzo.scrollLeft = a.sl - (e.clientX - a.x); lienzo.scrollTop = a.st - (e.clientY - a.y);
  });
  lienzo.addEventListener("pointerup", () => { setTimeout(() => { if (visor.arrastre) visor.arrastre = null; }, 0); });
  // Deslizar para cambiar de foto (cuando no está acercada)
  lienzo.addEventListener("touchstart", e => { visor.toque = e.touches.length === 1 && !visor.acercada ? { x: e.touches[0].clientX, y: e.touches[0].clientY } : null; }, { passive: true });
  lienzo.addEventListener("touchend", e => {
    const t0 = visor.toque; visor.toque = null; if (!t0 || visor.acercada) return;
    const t = e.changedTouches[0], dx = t.clientX - t0.x, dy = t.clientY - t0.y;
    if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5) mostrarEnVisor(visor.indice + (dx < 0 ? 1 : -1));
  }, { passive: true });
  document.addEventListener("keydown", e => {
    if (el.hidden) return;
    if (e.key === "Escape") cerrarVisor();
    else if (e.key === "ArrowLeft") mostrarEnVisor(visor.indice - 1);
    else if (e.key === "ArrowRight") mostrarEnVisor(visor.indice + 1);
    else if (e.key === "Tab") {
      const botones = [...el.querySelectorAll("button")].filter(b => b.offsetParent !== null);
      if (!botones.length) return;
      const i = botones.indexOf(document.activeElement);
      if (e.shiftKey && i <= 0) { e.preventDefault(); botones[botones.length - 1].focus(); }
      else if (!e.shiftKey && (i === -1 || i === botones.length - 1)) { e.preventDefault(); botones[0].focus(); }
    }
  });
}
function abrirVisor(card, indice, disparador) {
  if (!visor.el) crearVisor();
  const media = card.querySelector(".galeria-principal");
  visor.card = card; visor.prod = productos.find(p => p.id === card.dataset.cardId);
  visor.fotos = JSON.parse(media.dataset.imagenes || "[]"); visor.alts = JSON.parse(media.dataset.alts || "[]");
  visor.previo = disparador || document.activeElement;
  visor.el.hidden = false; document.documentElement.style.overflow = "hidden";
  const unica = visor.fotos.length <= 1;
  visor.el.querySelectorAll(".visor-flecha").forEach(b => { b.hidden = unica; });
  mostrarEnVisor(indice);
  visor.el.querySelector(".visor-cerrar").focus();
}
function cerrarVisor() {
  if (!visor.el || visor.el.hidden) return;
  visor.el.hidden = true; document.documentElement.style.overflow = "";
  visor.acercada = false; visor.arrastre = null;
  if (visor.card && visor.fotos.length) mostrarFotoGaleria(visor.card, visor.indice); // la galería queda en la última foto que se miró
  if (visor.previo && visor.previo.focus) visor.previo.focus();
}
function mostrarEnVisor(i) {
  const n = visor.fotos.length; if (!n) return;
  visor.indice = ((i % n) + n) % n;
  const ruta = visor.fotos[visor.indice], indice = visor.indice;
  const img = visor.el.querySelector(".visor-img");
  visor.acercada = false;
  img.removeAttribute("data-grande"); img.style.width = img.style.height = "";
  img.alt = visor.alts[indice] || ""; img.src = ruta;
  if (img.complete) ajustarVisor();
  visor.el.querySelector(".visor-contador").textContent = n > 1 ? `${indice + 1} / ${n}` : "";
  visor.el.querySelector(".visor-lienzo").scrollTo(0, 0);
  datosDeZoom(visor.prod, ruta).then(d => { if (d && indice === visor.indice && !visor.el.hidden && d.url !== ruta) { img.dataset.grande = "1"; img.src = d.url; } });
}
// Tamaño de la foto en el visor: entera dentro de la pantalla o, acercada, más grande que ella.
function ajustarVisor() {
  const img = visor.el.querySelector(".visor-img"), lienzo = visor.el.querySelector(".visor-lienzo");
  if (!img.naturalWidth) return;
  const nw = img.naturalWidth, nh = img.naturalHeight, cw = lienzo.clientWidth, ch = lienzo.clientHeight;
  const escala = Math.min(cw / nw, ch / nh, 2), ancho = nw * escala;
  const w = visor.acercada ? Math.max(ancho * 1.8, Math.min(nw, ancho * 3.2)) : ancho;
  img.style.width = `${w}px`; img.style.height = `${w * nh / nw}px`;
  lienzo.classList.toggle("acercada", visor.acercada);
  visor.el.classList.toggle("visor-acercado", visor.acercada);
}
function alternarAcercar(e) {
  const img = visor.el.querySelector(".visor-img"), lienzo = visor.el.querySelector(".visor-lienzo");
  const r = img.getBoundingClientRect(), fx = (e.clientX - r.left) / r.width, fy = (e.clientY - r.top) / r.height;
  visor.acercada = !visor.acercada; ajustarVisor();
  if (visor.acercada) {
    lienzo.scrollLeft = fx * img.offsetWidth - lienzo.clientWidth / 2;
    lienzo.scrollTop = fy * img.offsetHeight - lienzo.clientHeight / 2;
  } else lienzo.scrollTo(0, 0);
}

function renderCard(prod) {
  if (usaVistaGrande(prod)) return renderCardGrande(prod);
  const seleccionInicial = valoresPorDefecto(prod);
  // Si el producto tiene su propia página (PAGINAS_DE_PRODUCTO en catalogo.js), la foto y el nombre llevan a ella.
  // Dentro de esa misma página no se enlaza a sí misma.
  const fichaDelProducto = typeof PAGINAS_DE_PRODUCTO !== "undefined" && PAGINAS_DE_PRODUCTO[prod.id];
  const enlazarFicha = fichaDelProducto && !(PAGINA.productos && !PAGINA.guia && PAGINA.productos.includes(prod.id));

  let cargaFoto = esPaginaPropia ? 'loading="lazy" fetchpriority="low"' : 'loading="lazy"';
  if (fotosConPrioridad > 0) {
    fotosConPrioridad--;
    cargaFoto = 'loading="eager" fetchpriority="high"';
  }

  const opcionesHtml = opcionesHtmlDe(prod, seleccionInicial, `data-prod="${prod.id}"`);

  // Si el producto ya tiene una opción llamada «Cantidad» (por ejemplo, el pack de 1 o de 3 marcapáginas), la cantidad escrita cuenta packs.
  const esPack = prod.opciones.some(o => o.nombre === "Cantidad");
  const etiquetaCantidad = esPack ? "Cantidad de packs" : "Cantidad";
  const cantidadHtml = prod.cantidadLibre ? `
        <div class="opcion opcion-cantidad">
          <label for="cantidad-${prod.id}">${etiquetaCantidad}</label>
          <div class="qty qty-card">
            <button type="button" data-cantidad-menos="${prod.id}" aria-label="Una unidad menos">−</button>
            <input type="number" id="cantidad-${prod.id}" class="qty-input" data-cantidad-de="${prod.id}" value="1" min="1" max="${CANTIDAD_MAXIMA}" step="1" inputmode="numeric" aria-label="Cantidad de ${prod.nombre}">
            <button type="button" data-cantidad-mas="${prod.id}" aria-label="Una unidad más">+</button>
          </div>
        </div>
        ${prod.escalasPrecio ? `<p class="escalas-precio" data-escalas-de="${prod.id}">${textoEscalas(prod, seleccionInicial)}</p>` : ""}${esPack ? `
        <p class="total-unidades" data-total-unidades-de="${prod.id}" aria-live="polite">${textoTotalUnidades(cantidadNumerica(seleccionInicial["Cantidad"]))}</p>` : ""}` : "";

  const notaHtml = notaPersonalizadaHtml(prod, seleccionInicial);

  const imagenesIniciales = listaImagenesProducto(prod, seleccionInicial, { priorizarPortada: true });
  const dotsHtml = imagenesIniciales.length > 1
    ? `<div class="card-media-dots">${imagenesIniciales.map((_, i) =>
        `<button type="button" class="media-dot${i === 0 ? " active" : ""}" data-indice="${i}" aria-label="Ver foto ${i + 1}"></button>`
      ).join("")}</div>`
    : "";
  const media = `
    <div class="card-media" data-media-de="${prod.id}" data-imagenes='${JSON.stringify(imagenesIniciales)}'${atributoFotosAutomaticas(prod)}>
      <img data-imagen-de="${prod.id}" src="${imagenesIniciales[0]}" data-respaldo="${imagenRespaldo(prod)}" alt="${prod.alt || prod.nombre}" ${cargaFoto} decoding="async">
      ${enlazarFicha ? `<a class="card-media-link" href="${fichaDelProducto}" tabindex="-1" aria-hidden="true"></a>` : ""}
      ${dotsHtml}
    </div>
  `;

  const botonHtml = prod.accionPersonalizada?.tipo === "whatsapp"
    ? `<button type="button" class="add-btn" onclick="cotizarPorWhatsapp('${prod.id}')">${prod.accionPersonalizada.boton || "Cotizar por WhatsApp"}</button>`
    : `<button type="button" class="add-btn" onclick="agregarAlCarrito('${prod.id}')">Agregar</button>`;

  const precioHtml = prod.sinPrecio
    ? ""
    : `<span class="precio-wrap"><span class="price${precioAntesDe(prod, seleccionInicial) ? " con-descuento" : ""}" data-precio-de="${prod.id}">${formatoCLP(precioProducto(prod, seleccionInicial))}</span>${precioAntesHtml(prod, seleccionInicial)}${
        (txt => `<span class="precio-unidad" data-unidad-de="${prod.id}"${txt ? "" : " hidden"}>${txt}</span>`)(precioPorUnidadHtml(prod, seleccionInicial))
      }</span>`;

  return `
    <article class="card" data-card-id="${prod.id}">
      ${media}
      <div class="card-body">
        ${prod.proximamente ? `<span class="etiqueta-proximamente">Próximamente</span>` : ""}
        <h3>${enlazarFicha ? `<a class="card-titulo-link" href="${fichaDelProducto}">${prod.nombre}</a>` : prod.nombre}</h3>
        <p class="desc">${prod.descripcion}</p>
        ${enlazarFicha ? `<a class="ver-detalles" href="${fichaDelProducto}" aria-label="Ver detalles de ${prod.nombre}">Ver detalles</a>` : ""}
        ${opcionesHtml}${cantidadHtml}${descuentosCantidadHtml(prod, seleccionInicial)}${notaEnvioGratisHtml(prod, seleccionInicial)}
        ${notaHtml}
        ${prod.notaBoton ? `<p class="nota-boton">${prod.notaBoton}</p>` : ""}${prod.requiere ? `<p class="aviso-requisito" data-aviso-de="${prod.id}" role="status" hidden></p>` : ""}
        <div class="card-foot${prod.sinPrecio ? " sin-precio" : ""}">
          ${precioHtml}
          ${botonHtml}
        </div>
      </div>
    </article>
  `;
}

// La tarjeta abre con el primer marco que hay en stock (si el primero está agotado, el siguiente).
function valoresPorDefecto(prod) {
  const sel = valoresBase(prod);
  if (!prod.marco || !hayStock) return sel;
  return combinacionesDeMarco(prod, sel).find(c => !marcoAgotado(prod, c)) || sel;
}
function valoresBase(prod) {
  const sel = {};
  prod.opciones.forEach(op => {
    if (op.multiplePorCantidad) {
      const n = cantidadNumerica(sel[op.multiplePorCantidad]);
      sel[op.nombre] = Array.from({ length: n }, () => op.valores[0]);
    } else if (op.dependeDe) {
      const lista = op.valoresPorPadre?.[sel[op.dependeDe]] || [];
      sel[op.nombre] = lista[0] || "";
    } else {
      sel[op.nombre] = op.valores[0];
    }
  });
  return sel;
}

// -- Destacados --
const destacadosGrid = document.getElementById("destacadosGrid");
if (destacadosGrid) {
  const idsDestacados = ["stickers-anime", "libretas", "llavero", "cuadro-foto-marco-cafe-con-blanco", "photocards"];
  const listaDestacados = idsDestacados
    .map(id => productos.find(p => p.id === id))
    .filter(Boolean);

  // Si todos los destacados están ocultos, no se muestra la sección vacía.
  if (!listaDestacados.length) destacadosGrid.closest("section").style.display = "none";

  const destacadosCardsHtml = listaDestacados.map(prod => {
    const media = `<img src="${listaImagenesProducto(prod, valoresPorDefecto(prod), { priorizarPortada: true })[0]}" data-respaldo="${imagenRespaldo(prod)}" alt="${prod.alt || prod.nombre}" loading="lazy" decoding="async">`;
    return `
      <a class="destacado-card" href="${enlaceDeCategoria(prod.categoria)}">
        <div class="destacado-media">${media}</div>
        <div class="destacado-body">
          <h3>${prod.nombre}</h3>
          ${etiquetaDesde([prod])}
        </div>
      </a>
    `;
  }).join("");

  destacadosGrid.innerHTML = `
    <div class="destacados-set">${destacadosCardsHtml}</div>
    <div class="destacados-set" aria-hidden="true">${destacadosCardsHtml}</div>
  `;
}

// -- Datos estructurados (Schema.org) del producto, para buscadores --
// Solo en páginas que muestran UN producto con precio (Google pide el marcado de producto en páginas de un solo
// producto, no en listados). Se arman desde el mismo catálogo que dibuja la tarjeta, así que el precio es el que
// el cliente ve al abrir la página (el de las opciones que vienen marcadas) y, si un producto está oculto, no se escribe nada.
// Los cotizados por WhatsApp (sinPrecio) no llevan precio, por lo tanto tampoco llevan este marcado.
// El HTML de la página ya trae estos datos escritos (así Google los lee sin ejecutar JavaScript). Si hoy ya no corresponden
// (el producto se ocultó o dejó de tener precio), se quitan para que no queden datos viejos.
function datosEstructuradosDeProducto() {
  const quitarViejo = () => { const v = document.getElementById("ld-producto"); if (v) v.remove(); };
  if (!esPaginaPropia || esPortadaDeTarjetas) { quitarViejo(); return; } // una portada es un listado de líneas de productos, no un producto
  const conPrecio = productosVisiblesDePagina.filter(p => !p.sinPrecio); // una tarjeta que solo cotiza por WhatsApp no cuenta como producto con precio
  if (conPrecio.length !== 1) { quitarViejo(); return; }
  const prod = conPrecio[0];
  const precio = precioProducto(prod, valoresPorDefecto(prod));
  if (!(precio > 0)) { quitarViejo(); return; }
  const dominio = "https://accesorizate.cl/";
  const canonica = (document.querySelector('link[rel="canonical"]') || {}).href || dominio;
  const meta = document.querySelector('meta[name="description"]');
  const portada = Array.isArray(prod.imagen) ? prod.imagen[0] : prod.imagen;
  const dato = {
    "@context": "https://schema.org",
    "@type": "Product",
    "name": prod.nombre,
    "description": (meta && meta.content) || prod.descripcion,
    "sku": prod.id,
    "brand": { "@type": "Brand", "name": "Accesorizate" },
    "offers": {
      "@type": "Offer",
      "url": canonica,
      "price": precio,
      "priceCurrency": "CLP",
      "availability": productoAgotado(prod) ? "https://schema.org/OutOfStock" : "https://schema.org/InStock",
      "itemCondition": "https://schema.org/NewCondition",
      "seller": { "@type": "Organization", "name": "Accesorizate" }
    }
  };
  // `image` es obligatorio para Google (sin él la ficha queda como "no válida"): si el producto aún no tiene foto, va el logo.
  dato.image = new URL(portada || "imagenes/logo.png", dominio).href;
  let el = document.getElementById("ld-producto");
  if (!el) {
    el = document.createElement("script");
    el.type = "application/ld+json";
    el.id = "ld-producto";
    document.head.appendChild(el);
  }
  el.textContent = JSON.stringify(dato).replace(/</g, "\\u003c");
}
datosEstructuradosDeProducto();

// -- Precios escritos en el texto de la página --
// Los <span data-precios-pagina> del texto se llenan con los precios reales de los productos de la página
// ("21x29 cm: $9.990 · 33x48 cm: $16.990"), para que se lean sin abrir la tarjeta y no queden desactualizados:
// salen del mismo catálogo que las tarjetas. El HTML ya trae escrito el valor de cuando se armó la página.
function nombreDeOpcionDePrecio(v) { return /^\d+x\d+$/.test(v) ? `${v} cm` : v; }
function resumenDePrecios(prod) {
  if (prod.sinPrecio || prod.proximamente) return "";
  const lista = (filas, siempreDesde = false) => filas.map(([etiqueta, min, max]) => `${etiqueta}: ${siempreDesde || min !== max ? "desde " : ""}${formatoCLP(min)}`).join(" · ");
  if (prod.combinacionPrecio && prod.preciosPorCombinacion) {
    const n = prod.combinacionPrecio.length;
    const entradas = Object.entries(prod.preciosPorCombinacion).map(([k, v]) => [k.split("|"), v]);
    // Solo se nombran las opciones que de verdad cambian el precio (por ejemplo, en los stickers la medida no lo cambia).
    const cambia = i => entradas.some(([a, va]) => entradas.some(([b, vb]) => va !== vb && a[i] !== b[i] && a.every((x, j) => j === i || x === b[j])));
    const usar = [...Array(n).keys()].filter(cambia);
    const agrupar = indices => {
      const filas = new Map();
      entradas.forEach(([k, v]) => {
        const etiqueta = indices.map(i => nombreDeOpcionDePrecio(k[i])).join(", ");
        const f = filas.get(etiqueta) || [etiqueta, v, v];
        f[1] = Math.min(f[1], v); f[2] = Math.max(f[2], v);
        filas.set(etiqueta, f);
      });
      return [...filas.values()];
    };
    const todas = agrupar(usar);
    if (!usar.length) return formatoCLP(todas[0][1]);
    if (todas.length <= 8) return lista(todas);
    const porPrimera = agrupar(usar.slice(0, 1));
    if (porPrimera.length <= 6) return lista(porPrimera, true); // "desde" en cada una
    return `desde ${formatoCLP(precioDesde(prod))}`;
  }
  if (prod.grupoPrecio && prod.precios) {
    const filas = Object.entries(prod.precios);
    if (filas.length <= 8) return lista(filas.map(([k, v]) => [nombreDeOpcionDePrecio(k), v, v]));
    return `desde ${formatoCLP(precioDesde(prod))}`;
  }
  if (prod.escalasPrecio) {
    // Precio de 1 unidad en cada lista (la baja por volumen se explica en la tarjeta): "Con varilla: $1.000 c/u · Sin varilla: $800 c/u"
    const filas = Object.entries(prod.escalasPrecio.listas).map(([k, l]) => `${k}: ${formatoCLP(l[0][1])} c/u`);
    return filas.join(" · ");
  }
  return prod.precioBase > 0 ? formatoCLP(prod.precioBase) : "";
}
(function escribirPreciosEnElTexto() {
  const destinos = document.querySelectorAll("[data-precios-pagina]");
  if (!destinos.length) return;
  const enSecciones = seccionesDeLaPagina.flatMap(s => s.lista);
  const lista = [...new Set([...productosVisiblesDePagina, ...enSecciones])];
  const resumenes = [...new Set(lista.map(resumenDePrecios).filter(Boolean))];
  let texto = "";
  if (resumenes.length === 1) texto = resumenes[0];
  else if (resumenes.length > 1) {
    const minimo = Math.min(...lista.filter(p => !p.sinPrecio && !p.proximamente).map(precioDesde).filter(n => n > 0));
    texto = `desde ${formatoCLP(minimo)}`;
  }
  if (texto) destinos.forEach(el => { el.textContent = texto; });
})();

// Tabla de precios de /cuadros-personalizados/: cada celda con data-precio-tamano="20x30" lleva el precio más bajo de ese tamaño entre los cuadros
// por ocasión, sin contar los marcos agotados (igual que el "Desde" de las tarjetas). El HTML trae escrito el valor de cuando se armó la página.
function escribirPreciosPorTamano() {
  const celdas = document.querySelectorAll("[data-precio-tamano]");
  if (!celdas.length) return;
  const cuadros = productos.filter(p => p.categoria === "Cuadros personalizados" && p.preciosPorCombinacion && p.marco);
  celdas.forEach(el => {
    const tamano = el.dataset.precioTamano;
    const precios = [];
    cuadros.forEach(p => Object.entries(p.preciosPorCombinacion).forEach(([clave, precio]) => {
      const [t, color] = clave.split("|");
      if (t !== tamano) return;
      if (hayStock && marcoAgotado(p, { ...valoresBase(p), Tamaño: t, "Color del marco": color })) return;
      precios.push(precio);
    }));
    if (precios.length) el.textContent = `desde ${formatoCLP(Math.min(...precios))}`;
    else if (cuadros.length) el.textContent = "Agotado por ahora";
  });
}
escribirPreciosPorTamano();
// Con el stock vivo (lo que queda después de las ventas) el "Desde" de las tarjetas y de la tabla de precios se vuelve a calcular.
function actualizarDesdeDePortada() {
  const cont = document.getElementById("tarjetasPortada");
  if (cont && gruposVisibles) {
    cont.querySelectorAll(".tarjeta-portada").forEach((a, i) => {
      const x = tarjetasVisibles[i], actual = a.querySelector(".desde");
      if (x && actual) actual.outerHTML = etiquetaDesde(x.lista);
    });
  }
  escribirPreciosPorTamano();
}

// -- Navidad: cuenta regresiva de las fechas límite (solo en /navidad/, donde hay elementos con data-plazo) --
// La fecha de hoy se toma en horario de Chile, sin importar la zona horaria de quien mira la página.
function hoyEnChile() {
  try {
    const f = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Santiago", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
    if (/^\d{4}-\d{2}-\d{2}$/.test(f)) return f;
  } catch (e) { /* si el navegador no lo soporta, se usa la fecha del dispositivo */ }
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
function diasEntre(desdeISO, hastaISO) {
  const [a, b] = [desdeISO, hastaISO].map(f => { const [y, m, d] = f.split("-").map(Number); return Date.UTC(y, m - 1, d); });
  return Math.round((b - a) / 86400000);
}
function textoCuentaRegresiva(dias) {
  if (dias > 1) return `Faltan ${dias} días`;
  if (dias === 1) return "Falta 1 día";
  if (dias === 0) return "Hoy es el último día";
  return "Plazo cerrado";
}
document.querySelectorAll("[data-plazo]").forEach(el => {
  const cuenta = el.querySelector("[data-cuenta]");
  if (!cuenta || !el.dataset.fecha) return;
  const dias = diasEntre(hoyEnChile(), el.dataset.fecha);
  cuenta.textContent = textoCuentaRegresiva(dias);
  el.classList.toggle("cerrado", dias < 0);
});

// -- Aviso de temporada (barra de arriba): cuenta regresiva a Año Nuevo, con confeti --
// La barra y su primer dibujo vienen escritos en el HTML de cada página (así nada salta al cargar); aquí se mantiene el reloj en marcha.
// A medianoche de Año Nuevo (horario de Chile) pasa sola a «¡Feliz 2027!» con confeti, y tocar el reloj también lanza confeti.
// Las fechas de cada fase están en la barra (data-ano-nuevo, data-fin-feliz, data-san-valentin); la lógica de las fases, en el script que
// va debajo de la barra en cada página.
(function iniciarAvisoDeTemporada() {
  const aviso = document.getElementById("avisoTemporada");
  if (!aviso || typeof window.avisoTemporada !== "function") return;
  const menosMovimiento = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  function confeti() {
    if (menosMovimiento || document.getElementById("confeti-fiesta")) return;
    const lienzo = document.createElement("canvas");
    lienzo.id = "confeti-fiesta";
    lienzo.setAttribute("aria-hidden", "true");
    lienzo.style.cssText = "position:fixed;left:0;top:0;width:100%;height:100%;pointer-events:none;z-index:9999";
    const ancho = (lienzo.width = window.innerWidth), alto = (lienzo.height = window.innerHeight);
    const g = lienzo.getContext("2d");
    if (!g) return;
    document.body.appendChild(lienzo);
    const colores = ["#8C2F39", "#C95B6A", "#D8A94B", "#F1D58B", "#1E5B43", "#FBFAF7"];
    const total = Math.min(160, Math.round(ancho / 6));
    const piezas = Array.from({ length: total }, () => ({
      x: ancho / 2 + (Math.random() - 0.5) * ancho * 0.3, y: alto * 0.3,
      vx: (Math.random() - 0.5) * 14, vy: -Math.random() * 12 - 4, gravedad: 0.28 + Math.random() * 0.12,
      w: 6 + Math.random() * 6, h: 4 + Math.random() * 5, giro: Math.random() * 6.28, vgiro: (Math.random() - 0.5) * 0.4,
      color: colores[Math.floor(Math.random() * colores.length)]
    }));
    const inicio = performance.now();
    function cuadro(ahora) {
      const t = ahora - inicio;
      g.clearRect(0, 0, ancho, alto);
      let visibles = 0;
      piezas.forEach(p => {
        p.vy += p.gravedad; p.vx *= 0.995; p.x += p.vx; p.y += p.vy; p.giro += p.vgiro;
        if (p.y > alto + 20) return;
        visibles++;
        g.save(); g.translate(p.x, p.y); g.rotate(p.giro);
        g.globalAlpha = Math.max(0, Math.min(1, 1 - (t - 2500) / 1500));
        g.fillStyle = p.color; g.fillRect(-p.w / 2, -p.h / 2, p.w, p.h); g.restore();
      });
      if (visibles && t < 4000) requestAnimationFrame(cuadro); else lienzo.remove();
    }
    requestAnimationFrame(cuadro);
  }
  aviso.addEventListener("click", e => { if (e.target.closest("[data-reloj]")) confeti(); });
  let fase = aviso.dataset.faseActiva;
  if (fase !== "ano-nuevo") return;
  const reloj = setInterval(() => {
    const nueva = window.avisoTemporada();
    if (nueva === fase) return;
    clearInterval(reloj);
    fase = nueva;
    if (nueva === "feliz") confeti();
  }, 1000);
})();

// -- Carrusel de temporada del inicio (#heroCarrusel) --
// Se desliza con el dedo (scroll-snap), tiene puntos y avanza solo cada 4,5 segundos. Se detiene cuando alguien lo toca,
// lo mira con el mouse o enfoca algo dentro de él, cuando no se ve en pantalla y si el dispositivo pide menos movimiento.
// El botón de pausa deja detenerlo a quien lo prefiera.
(function iniciarCarruselDeTemporada() {
  const carrusel = document.getElementById("heroCarrusel");
  if (!carrusel) return;
  const pista = carrusel.querySelector(".hero-pista");
  // Una diapositiva con data-categoria solo se muestra si esa categoría tiene productos disponibles: si la escondes desde ocultos.js, desaparece sola.
  // El <data> de su título ("desde $1.990") toma siempre el precio más bajo disponible de esa categoría.
  carrusel.querySelectorAll(".hero-slide[data-categoria]").forEach(sl => {
    const lista = productos.filter(p => p.categoria === sl.dataset.categoria);
    if (!lista.length) { sl.remove(); return; }
    const precios = lista.filter(p => !p.sinPrecio && !p.proximamente).map(precioDesde).filter(n => n > 0);
    const dato = sl.querySelector("data");
    if (dato && precios.length) { dato.textContent = formatoCLP(Math.min(...precios)); dato.value = String(Math.min(...precios)); }
  });
  const slides = [...carrusel.querySelectorAll(".hero-slide")];
  const puntos = [...carrusel.querySelectorAll(".hero-punto")];
  while (puntos.length > slides.length) puntos.pop().remove();   // un punto por diapositiva y "n de N" al día
  slides.forEach((sl, n) => sl.setAttribute("aria-label", `${n + 1} de ${slides.length}`));
  const fotoInicial = slides[0] && slides[0].querySelector("img");
  if (fotoInicial && fotoInicial.getAttribute("loading") === "lazy") fotoInicial.setAttribute("loading", "eager");
  const botonPausa = carrusel.querySelector(".hero-pausa");
  if (!pista || slides.length < 2) { if (botonPausa) botonPausa.remove(); return; }
  const menosMovimiento = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  let actual = 0, detenido = menosMovimiento, pausaHasta = 0, visible = true;

  function marcarActual() {
    const i = Math.max(0, Math.min(slides.length - 1, Math.round(pista.scrollLeft / pista.clientWidth)));
    actual = i;
    puntos.forEach((p, n) => { if (n === i) p.setAttribute("aria-current", "true"); else p.removeAttribute("aria-current"); });
  }
  function irA(i, sinAnimacion) {
    pista.scrollTo({ left: i * pista.clientWidth, behavior: menosMovimiento || sinAnimacion ? "auto" : "smooth" });
  }
  let esperaScroll = false;
  pista.addEventListener("scroll", () => {
    if (esperaScroll) return;
    esperaScroll = true;
    requestAnimationFrame(() => { marcarActual(); esperaScroll = false; });
  });
  puntos.forEach((p, n) => p.addEventListener("click", () => { pausaHasta = Date.now() + 8000; irA(n); }));
  ["pointerdown", "touchstart", "wheel"].forEach(ev => pista.addEventListener(ev, () => { pausaHasta = Date.now() + 8000; }, { passive: true }));

  if (botonPausa) {
    if (menosMovimiento) botonPausa.remove();
    else botonPausa.addEventListener("click", () => {
      detenido = !detenido;
      botonPausa.setAttribute("aria-pressed", String(detenido));
      botonPausa.setAttribute("aria-label", detenido ? "Reanudar el carrusel" : "Pausar el carrusel");
      botonPausa.classList.toggle("en-pausa", detenido);
    });
  }
  if ("IntersectionObserver" in window) {
    new IntersectionObserver(entradas => { visible = entradas[0].isIntersecting; }, { threshold: 0.4 }).observe(carrusel);
  }
  if (!menosMovimiento) {
    setInterval(() => {
      if (detenido || !visible || document.hidden || Date.now() < pausaHasta) return;
      if (carrusel.matches(":hover") || carrusel.querySelector(":focus-visible")) return;
      const siguiente = (actual + 1) % slides.length;
      irA(siguiente, siguiente === 0); // al volver a la primera no recorre todas las demás
    }, 4500);
  }
  marcarActual();
})();

// -- Pedidos reales y opiniones: página /pedidos-reales/ y sección "Pedidos reales de nuestros clientes" del inicio --
// Las fotos y las opiniones las escribe el dueño en opiniones.js (una línea por foto u opinión, separadas por |).
// Aquí solo se leen y se dibujan. No se escriben datos estructurados (estrellas para Google): son opiniones del propio negocio.
(function iniciarPedidosYOpiniones() {
  const galeria = document.getElementById("galeriaPedidos");
  const listaOp = document.getElementById("listaOpiniones");
  const teaser = document.getElementById("pruebaSocial");
  const form = document.getElementById("formOpinion");
  if (!galeria && !listaOp && !teaser && !form) return;

  const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const num = n => String(n).replace(".", ",");
  const estrellasHtml = n => `<span class="estrellas" style="--r:${n}" role="img" aria-label="${num(n)} de 5 estrellas"><span class="estrellas-fondo" aria-hidden="true">★★★★★</span><span class="estrellas-relleno" aria-hidden="true">★★★★★</span></span>`;
  const lineas = texto => String(texto || "").split("\n").map(l => l.trim()).filter(l => l && !l.startsWith("#"));

  function leerPedidos(texto) {
    return lineas(texto).map(l => l.split("|").map(x => x.trim()))
      .filter(c => /^[\w./-]+\.(webp|jpe?g|png|avif)$/i.test(c[0] || "") && c[1])
      .map(c => ({ imagen: c[0], alt: c[1], producto: c[2] || "" }));
  }
  function leerOpiniones(texto) {
    const salida = [];
    lineas(texto).forEach(l => {
      const c = l.split("|").map(x => x.trim());
      const estrellas = Number(String(c[0]).replace(",", "."));
      const opinion = c.slice(3).join(" | ");
      if (!(estrellas >= 1 && estrellas <= 5) || (estrellas * 2) % 1 !== 0 || !c[1] || !opinion) { console.warn("Opinión ignorada, revisa cómo la escribiste:", l); return; }
      salida.push({ estrellas, nombre: c[1], producto: c[2] || "", texto: opinion });
    });
    return salida;
  }
  const resumenHtml = ops => {
    const promedio = Math.round(ops.reduce((s, o) => s + o.estrellas, 0) / ops.length * 10) / 10;
    return `${estrellasHtml(promedio)} <span><strong>${num(promedio)}</strong> de 5 · <strong>${ops.length}</strong> ${ops.length === 1 ? "reseña" : "reseñas"}</span>`;
  };
  // Para el inicio: unas pocas opiniones distintas, elegidas al azar en cada visita (primero de productos distintos).
  const mezclar = lista => {
    const copia = lista.slice();
    for (let i = copia.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [copia[i], copia[j]] = [copia[j], copia[i]]; }
    return copia;
  };
  function elegirVariadas(ops, max) {
    const copia = mezclar(ops);
    const elegidas = [], productos = new Set();
    copia.forEach(o => { const k = o.producto.toLowerCase(); if (elegidas.length < max && !productos.has(k)) { productos.add(k); elegidas.push(o); } });
    copia.forEach(o => { if (elegidas.length < max && !elegidas.includes(o)) elegidas.push(o); });
    return elegidas;
  }
  // Página de opiniones: barras por estrella que también filtran, y la lista de 9 en 9.
  const POR_PAGINA = 9;
  const cubeta = o => Math.floor(o.estrellas); // 4 y 4,5 van en "4"; solo 5 va en "5"
  function dibujarLista(opiniones) {
    const lista = document.getElementById("listaOpiniones"), dist = document.getElementById("distribucionOpiniones"),
      estado = document.getElementById("estadoOpiniones"), mas = document.getElementById("masOpiniones");
    const resumen = document.getElementById("resumenOpiniones");
    if (resumen) resumen.innerHTML = opiniones.length ? resumenHtml(opiniones) : "";
    if (!opiniones.length) {
      lista.innerHTML = `<p class="op-vacio">Todavía no hay opiniones publicadas. Cuando compres, cuéntanos cómo te fue en el formulario de más abajo.</p>`;
      if (dist) dist.innerHTML = ""; if (estado) estado.textContent = ""; if (mas) mas.hidden = true;
      return;
    }
    const total = opiniones.length, conteos = [0, 0, 0, 0, 0, 0];
    opiniones.forEach(o => conteos[cubeta(o)]++);
    let filtro = 0, visibles = POR_PAGINA;
    const hayMedias = opiniones.some(o => o.estrellas % 1 !== 0);
    if (dist) {
      dist.innerHTML = `<button type="button" class="op-dist-fila op-dist-todas" data-f="0" aria-pressed="true"><span>Todas las reseñas</span><span class="op-dist-c">${total}</span></button>`
        + [5, 4, 3, 2, 1].map(n => {
          const rango = n < 5 && hayMedias ? `${n} a ${num(n + 0.5)} estrellas` : `${n} ${n === 1 ? "estrella" : "estrellas"}`;
          return `<button type="button" class="op-dist-fila" data-f="${n}" aria-pressed="false"${conteos[n] ? "" : " disabled"} aria-label="Ver solo las reseñas de ${rango} (${conteos[n]})"><span class="op-dist-n" aria-hidden="true">${n} ★</span><span class="op-dist-barra" aria-hidden="true"><span style="width:${Math.round(conteos[n] / total * 100)}%"></span></span><span class="op-dist-c" aria-hidden="true">${conteos[n]}</span></button>`;
        }).join("");
    }
    function pintar() {
      const filas = filtro ? opiniones.filter(o => cubeta(o) === filtro) : opiniones;
      lista.innerHTML = filas.slice(0, visibles).map(opinionHtml).join("");
      const n = Math.min(visibles, filas.length);
      if (estado) estado.textContent = `Mostrando ${n} de ${filas.length} ${filas.length === 1 ? "reseña" : "reseñas"}${filtro ? ` de ${filtro} ${filtro === 1 ? "estrella" : "estrellas"}` : ""}.`;
      if (mas) mas.hidden = filas.length <= visibles;
      if (dist) dist.querySelectorAll("button").forEach(b => b.setAttribute("aria-pressed", String(Number(b.dataset.f) === filtro)));
    }
    if (dist) dist.onclick = e => {
      const b = e.target.closest("button[data-f]"); if (!b || b.disabled) return;
      const f = Number(b.dataset.f); filtro = f && f === filtro ? 0 : f; visibles = POR_PAGINA; pintar();
    };
    if (mas) mas.onclick = () => { visibles += POR_PAGINA; pintar(); };
    pintar();
  }
  const opinionHtml = o => `
    <article class="opinion">
      <div class="opinion-cab">${estrellasHtml(o.estrellas)} <strong>${num(o.estrellas)}</strong></div>
      <p class="opinion-texto">${esc(o.texto)}</p>
      <p class="opinion-autor"><strong>${esc(o.nombre)}</strong>${o.producto ? ` · ${esc(o.producto)}` : ""}</p>
    </article>`;
  const fotoHtml = (p, conPie) => `<li><figure><img src="${esc(p.imagen)}" alt="${esc(p.alt)}" width="600" height="600" loading="lazy" decoding="async">${conPie && p.producto ? `<figcaption>${esc(p.producto)}</figcaption>` : ""}</figure></li>`;

  function dibujar() {
    const pedidos = leerPedidos(typeof PEDIDOS_REALES_TEXTO !== "undefined" ? PEDIDOS_REALES_TEXTO : "");
    const opiniones = leerOpiniones(typeof OPINIONES_TEXTO !== "undefined" ? OPINIONES_TEXTO : "");
    if (galeria) {
      galeria.innerHTML = pedidos.length
        ? `<ul class="galeria-pedidos">${pedidos.map(p => fotoHtml(p, true)).join("")}</ul>`
        : `<p class="op-vacio">Muy pronto subiremos aquí fotos de pedidos reales.</p>`;
    }
    if (listaOp) dibujarLista(opiniones);
    if (teaser) {
      if (!pedidos.length && !opiniones.length) { teaser.hidden = true; return; }
      const fotos = document.getElementById("pruebaGaleria"), res = document.getElementById("pruebaResumen"), ops = document.getElementById("pruebaOpiniones");
      if (fotos) fotos.innerHTML = pedidos.length ? `<ul class="galeria-pedidos galeria-mini">${mezclar(pedidos).slice(0, 4).map(p => fotoHtml(p, false)).join("")}</ul>` : "";
      if (res) res.innerHTML = opiniones.length ? resumenHtml(opiniones) : "";
      if (ops) ops.innerHTML = elegirVariadas(opiniones, 5).map(opinionHtml).join("");
      // El título dice solo lo que se ve: opiniones, fotos o las dos cosas.
      const titulo = teaser.querySelector("h2");
      if (titulo) titulo.textContent = opiniones.length && pedidos.length ? "Opiniones y pedidos reales de nuestros clientes" : opiniones.length ? "Opiniones de nuestros clientes" : "Pedidos reales de nuestros clientes";
      teaser.hidden = false;
    }
    // Si se llegó con un ancla (por ejemplo, desde "Deja tu opinión" del inicio), el contenido de arriba se dibujó recién ahora y movió la página: se vuelve a la sección.
    if (location.hash.length > 1 && (galeria || listaOp)) {
      let ancla = null; try { ancla = document.getElementById(decodeURIComponent(location.hash.slice(1))); } catch (e) { /* ancla mal escrita */ }
      if (ancla) ancla.scrollIntoView();
    }
  }
  if (galeria || listaOp || teaser) {
    // opiniones.js se pide solo en las páginas que lo usan; lleva un número que cambia cada minuto para que los cambios se vean enseguida.
    if (typeof PEDIDOS_REALES_TEXTO !== "undefined") dibujar();
    else {
      const s = document.createElement("script");
      s.src = "opiniones.js?t=" + Math.floor(Date.now() / 60000);
      s.onload = dibujar;
      s.onerror = dibujar; // si no existe el archivo, se ve el estado vacío
      document.body.appendChild(s);
    }
  }

  // Formulario "Deja tu opinión": no hay servidor, así que arma el mensaje y lo abre en WhatsApp o en el correo.
  // Tú lo lees y decides si lo publicas (agregándolo a opiniones.js).
  if (form) {
    const campos = { nombre: form.elements.nombre, estrellas: form.elements.estrellas, producto: form.elements.producto, opinion: form.elements.opinion, acepta: form.elements.acepta };
    const aviso = document.getElementById("opAviso"), vista = document.getElementById("opVista"), contador = document.getElementById("opContador");
    const actualizarVista = () => { const v = Number(campos.estrellas.value); vista.innerHTML = v ? `${estrellasHtml(v)} <span>${num(v)} de 5</span>` : ""; };
    campos.estrellas.addEventListener("change", actualizarVista);
    campos.opinion.addEventListener("input", () => { contador.textContent = `${campos.opinion.value.length} de 600`; });
    form.addEventListener("submit", e => e.preventDefault());

    function validar() {
      const errores = [
        [campos.nombre, !campos.nombre.value.trim(), "Escribe tu nombre."],
        [campos.estrellas, !campos.estrellas.value, "Elige tu calificación, de 1 a 5 estrellas."],
        [campos.opinion, campos.opinion.value.trim().length < 10, "Cuéntanos un poco más: tu opinión debe tener al menos 10 caracteres."],
        [campos.acepta, !campos.acepta.checked, "Marca la casilla para autorizarnos a publicar tu opinión."]
      ];
      Object.values(campos).forEach(c => c.removeAttribute("aria-invalid"));
      const primero = errores.find(e => e[1]);
      if (primero) {
        primero[0].setAttribute("aria-invalid", "true");
        aviso.textContent = primero[2]; aviso.classList.add("error");
        primero[0].focus();
        return false;
      }
      return true;
    }
    function mensaje() {
      const lineasMensaje = [
        "Hola! Quiero dejar mi opinión sobre Accesorizate.", "",
        `Calificación: ${num(campos.estrellas.value)} de 5`,
        campos.producto.value.trim() ? `Producto: ${campos.producto.value.trim()}` : "",
        `Nombre: ${campos.nombre.value.trim()}`,
        `Opinión: ${campos.opinion.value.trim()}`, "",
        "Autorizo que se publique en el sitio con mi nombre (y mi foto, si envío una)."
      ];
      return lineasMensaje.filter((l, i) => l !== "" || i === 1 || i === lineasMensaje.length - 2).join("\n");
    }
    const listo = donde => {
      aviso.classList.remove("error");
      aviso.textContent = `Listo: se abrió el mensaje en ${donde} con tu opinión. Envíalo para que nos llegue; la revisamos antes de publicarla.`;
    };
    document.getElementById("opWsp").addEventListener("click", () => {
      if (!validar()) return;
      window.open(`https://wa.me/56920635715?text=${encodeURIComponent(mensaje())}`, "_blank", "noopener");
      listo("WhatsApp");
    });
    document.getElementById("opCorreo").addEventListener("click", () => {
      if (!validar()) return;
      window.open(`https://mail.google.com/mail/?view=cm&fs=1&to=Venta.accesorizate@gmail.com&su=${encodeURIComponent("Mi opinión sobre Accesorizate")}&body=${encodeURIComponent(mensaje())}`, "_blank", "noopener");
      listo("tu correo");
    });
  }
})();

// Botones que bajan a cada sección (data-saltos, por ejemplo en San Valentín): si una sección no existe o está escondida, su botón se quita.
document.querySelectorAll("[data-saltos]").forEach(nav => {
  nav.querySelectorAll("a").forEach(a => { const id = (a.hash || "").slice(1); if (id && !document.getElementById(id)) a.remove(); });
  if (!nav.querySelector("a")) nav.remove();
});

// Galería de diseños de un cuadro (data-galeria-disenos="<código del producto>", por ejemplo en /cuadros-personalizados/cumpleanos/): al tocar un diseño
// se elige ese número en la tarjeta de compra y la página va hasta ella (baja o sube). Es el mismo producto: el precio y el stock no cambian.
document.querySelectorAll("[data-galeria-disenos]").forEach(galeria => {
  const id = galeria.dataset.galeriaDisenos;
  const tarjeta = () => document.querySelector(`.card[data-card-id="${id}"]`);
  const selector = () => { const c = tarjeta(); return c ? c.querySelector('select[data-opcion="Número de diseño"]') : null; };
  const aviso = galeria.querySelector("[data-galeria-aviso]");
  const marcar = valor => galeria.querySelectorAll("[data-diseno]").forEach(b => {
    const elegido = b.dataset.diseno === String(valor);
    b.setAttribute("aria-pressed", elegido ? "true" : "false");
    b.classList.toggle("elegido", elegido);
  });
  galeria.addEventListener("click", e => {
    const boton = e.target.closest("[data-diseno]");
    const sel = selector(), card = tarjeta();
    if (!boton || !sel || !card) return;
    sel.value = boton.dataset.diseno;
    sel.dispatchEvent(new Event("change", { bubbles: true }));   // la tarjeta cambia la foto y el precio igual que con el menú
    marcar(sel.value);
    if (aviso) aviso.textContent = `Elegiste el diseño ${sel.value}. Ahora escoge el tamaño y el marco, y agrégalo al carrito.`;
    const arriba = card.getBoundingClientRect().top + window.scrollY - (headerEl ? headerEl.offsetHeight : 0) - 12;
    window.scrollTo({ top: Math.max(0, arriba), behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
    card.setAttribute("tabindex", "-1");
    card.focus({ preventScroll: true });
  });
  document.addEventListener("change", e => {   // si el diseño se cambia desde el menú de la tarjeta, la galería también lo marca
    if (e.target.matches(`select[data-prod="${id}"][data-opcion="Número de diseño"]`)) marcar(e.target.value);
  });
  const inicial = selector();
  if (inicial) marcar(inicial.value);
});

// Vista de producto para la medición (solo el píxel de Meta la usa, y solo si la persona aceptó): una tarjeta cuenta como vista cuando se ve
// más de la mitad durante 1 segundo, una sola vez por producto en cada visita. Nunca lleva datos personales.
(function medirVistaDeProducto() {
  if (!("IntersectionObserver" in window)) return;
  const vistos = new Set(), esperas = new Map();
  const lleno = en => en.isIntersecting && (en.intersectionRatio >= 0.6 || en.intersectionRect.height >= 0.5 * (en.rootBounds ? en.rootBounds.height : innerHeight));
  const io = new IntersectionObserver(entradas => entradas.forEach(en => {
    const card = en.target, id = card.getAttribute("data-card-id");
    if (lleno(en)) {
      if (vistos.has(id) || esperas.has(card)) return;
      esperas.set(card, setTimeout(() => {
        esperas.delete(card); vistos.add(id); io.unobserve(card);
        const prod = productos.find(p => p.id === id);
        if (!prod || !window.medirEvento) return;
        const desde = precioDesde(prod);
        medirEvento("ver_producto", { currency: "CLP", value: desde > 0 ? desde : undefined, items: [{ item_id: id, item_name: prod.nombre, price: desde > 0 ? desde : undefined }] });
      }, 1000));
    } else if (esperas.has(card)) { clearTimeout(esperas.get(card)); esperas.delete(card); }
  }), { threshold: [0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1] });
  document.querySelectorAll("article.card[data-card-id]").forEach(c => io.observe(c));
})();

// Catálogo y destacados ya están armados: se muestra lo que iba debajo (ver .esperar-catalogo en tienda.css).
document.body.classList.add("tienda-lista");

// Cuando cambia una opción, actualiza las que dependen de ella: la lista de
// valores de una opción "dependeDe" y la cantidad de selects de un "uno por
// unidad". Es recursivo (Tipo -> Cantidad -> Diseño). "contenedor" es la
// tarjeta del catálogo o el editor del carrito.
function actualizarOpcionesDependientes(prod, contenedor, opcionCambiada, valorCambiado, attrId) {
  prod.opciones.filter(op => op.dependeDe === opcionCambiada).forEach(op => {
    const sel = contenedor.querySelector(`select[data-opcion="${op.nombre}"]`);
    if (!sel) return;
    const lista = op.valoresPorPadre?.[valorCambiado] || [];
    let valorPrevio = sel.value;
    // "mantenerPorInicio: true" (el Formato de las photocards): si el valor de antes ya no existe (cambia la cantidad entre paréntesis),
    // se elige el que empieza igual: quien tenía «Suelta (1 de las 7)» sigue con «Suelta (1 de las 8)» al cambiar de set.
    if (op.mantenerPorInicio && !lista.includes(valorPrevio)) { const inicio = String(valorPrevio).split(" (")[0]; valorPrevio = lista.find(v => v.split(" (")[0] === inicio) || valorPrevio; }
    sel.innerHTML = htmlOpciones(lista, valorPrevio);
    actualizarOpcionesDependientes(prod, contenedor, op.nombre, sel.value, attrId);
  });

  prod.opciones.filter(op => op.multiplePorCantidad === opcionCambiada).forEach(op => {
    const cont = contenedor.querySelector(`[data-opcion-multiple="${op.nombre}"]`);
    if (!cont) return;
    const previos = [...cont.querySelectorAll("select")].map(s => s.value);
    const n = cantidadNumerica(valorCambiado);
    cont.querySelector(".opcion-multiple-selects").innerHTML = Array.from({ length: n }, (_, i) =>
      selectOpcionHtml(attrId, op.nombre, op.valores, previos[i] || op.valores[0], undefined, `${op.nombre} de ${prod.nombre}, unidad ${i + 1}`)
    ).join("");
    const label = cont.querySelector("label");
    if (label) label.textContent = etiquetaMultiple(op, n);
  });
}

// Cantidad escrita en la tarjeta (1 si está vacía o mal escrita).
function leerCantidadDeCard(card) {
  const el = card.querySelector("[data-cantidad-de]");
  return el ? normalizarCantidad(el.value) : 1;
}

// Precio que se ve en la tarjeta: el de las opciones elegidas y, si el producto pide cantidad, el total de esas unidades.
// Línea bajo la cantidad de los productos que se venden en packs (por ejemplo, los marcapáginas): cuántas unidades lleva el pedido.
function textoTotalUnidades(unidades) {
  return unidades === 1 ? "Es 1 unidad en total" : `Son ${unidades} unidades en total`;
}

function actualizarPrecioDeCard(prod, card) {
  const id = prod.id;
  const seleccion = leerSeleccionDeCard(card);
  const escalasEl = card.querySelector(`[data-escalas-de="${id}"]`);
  if (escalasEl) escalasEl.innerHTML = textoEscalas(prod, seleccion);
  if (prod.sinPrecio) return;
  const cantidad = leerCantidadDeCard(card);
  const unitario = precioProducto(prod, seleccion, cantidad);
  card.querySelector(`[data-precio-de="${id}"]`).textContent = formatoCLP(prod.cantidadLibre ? unitario * cantidad : unitario);
  const antesEl = card.querySelector(`[data-antes-de="${id}"]`), etiquetaEl = card.querySelector(`[data-etiqueta-de="${id}"]`);
  if (antesEl && etiquetaEl) {
    const d = precioAntesDe(prod, seleccion);
    antesEl.hidden = etiquetaEl.hidden = !d;
    antesEl.textContent = d ? formatoCLP(d.antes) : "";
    etiquetaEl.textContent = d ? "−" + formatoPorcentaje(d.pct) : "";
    card.querySelector(`[data-precio-de="${id}"]`).classList.toggle("con-descuento", !!d);
  }
  const totalUnidadesEl = card.querySelector(`[data-total-unidades-de="${id}"]`);
  if (totalUnidadesEl) {
    const unidades = cantidadNumerica(seleccion["Cantidad"]) * cantidad;
    totalUnidadesEl.textContent = textoTotalUnidades(unidades);
  }
  const notaEl = card.querySelector(`[data-nota-de="${id}"]`);
  if (notaEl) notaEl.hidden = notaSeEscondeCon(prod, seleccion);
  const descuentosEl = card.querySelector(`[data-descuentos-de="${id}"]`);
  if (descuentosEl) descuentosEl.outerHTML = descuentosCantidadHtml(prod, seleccion, card.classList.contains("card-grande")).trim();
  const envioGratisEl = card.querySelector(`[data-envio-gratis-de="${id}"]`);
  if (envioGratisEl) {
    envioGratisEl.textContent = textoEnvioGratis(prod, seleccion);
    envioGratisEl.classList.toggle("logrado", lineaTieneEnvioGratis(prod, seleccion));
  }
  actualizarNotaStock(prod, card);
  const unidadEl = card.querySelector(`[data-unidad-de="${id}"]`);
  if (unidadEl) {
    const html = prod.cantidadLibre
      ? (cantidad > 1 ? (prod.opciones.some(o => o.nombre === "Cantidad") ? `${formatoCLP(unitario)} por pack` : `${formatoCLP(unitario)} <abbr title="por unidad">c/u</abbr>`) : "")
      : precioPorUnidadHtml(prod, seleccion);
    unidadEl.innerHTML = html;
    unidadEl.hidden = !html;
  }
}

// Enlaces de una página que llevan a WhatsApp para cotizar (por ejemplo, el regalo del curso en una guía): data-cotizar-whatsapp="codigo".
// Se mide solo si la persona aceptó la medición (medirEvento no hace nada si no), y nunca con datos personales.
document.addEventListener("click", e => {
  const enlace = e.target.closest("[data-cotizar-whatsapp]");
  if (enlace && window.medirEvento) medirEvento("cotizar_whatsapp", { item_id: enlace.getAttribute("data-cotizar-whatsapp") });
});

// Mientras se escribe la cantidad se actualiza el precio; al salir del campo se corrige lo que quedó mal escrito.
document.addEventListener("input", e => {
  if (!e.target.matches("[data-cantidad-de]")) return;
  const prod = productos.find(p => p.id === e.target.dataset.cantidadDe);
  const card = e.target.closest(".card");
  if (prod && card) actualizarPrecioDeCard(prod, card);
});
document.addEventListener("click", e => {
  const boton = e.target.closest("[data-cantidad-menos], [data-cantidad-mas]");
  if (!boton) return;
  const card = boton.closest(".card");
  const campo = card && card.querySelector("[data-cantidad-de]");
  const prod = campo && productos.find(p => p.id === campo.dataset.cantidadDe);
  if (!prod) return;
  campo.value = normalizarCantidad(normalizarCantidad(campo.value) + (boton.hasAttribute("data-cantidad-mas") ? 1 : -1));
  actualizarPrecioDeCard(prod, card);
});

document.addEventListener("change", e => {
  if (e.target.matches("[data-cantidad-de]")) {
    e.target.value = normalizarCantidad(e.target.value);
    const prod = productos.find(p => p.id === e.target.dataset.cantidadDe);
    const card = e.target.closest(".card");
    if (prod && card) actualizarPrecioDeCard(prod, card);
    return;
  }
  if (e.target.matches("[data-cart-cantidad]")) { fijarCantidad(Number(e.target.dataset.cartCantidad), e.target.value); return; }
  if (e.target.matches("select[data-edit]")) { alCambiarOpcionEnEditor(e.target); return; }
  if (!e.target.matches("select[data-prod]")) return;
  const id = e.target.dataset.prod;
  const prod = productos.find(p => p.id === id);
  const card = e.target.closest(".card");

  actualizarOpcionesDependientes(prod, card, e.target.dataset.opcion, e.target.value, `data-prod="${id}"`);
  aplicarDisponibilidad(prod, card);

  const seleccion = leerSeleccionDeCard(card);
  actualizarPrecioDeCard(prod, card);

  if (card.classList.contains("card-grande")) { actualizarGaleriaGrande(prod, card, seleccion); return; }
  const mediaEl = card.querySelector(`[data-media-de="${id}"]`);
  if (mediaEl && prod.opcionesDeFoto && !prod.opcionesDeFoto.includes(e.target.dataset.opcion)) return;
  if (mediaEl) {
    const imagenes = listaImagenesProducto(prod, seleccion);
    const inicial = fotoInicialTrasCambio(prod, seleccion, e.target.dataset.opcion, imagenes);
    mediaEl.dataset.imagenes = JSON.stringify(imagenes);
    const imgEl = mediaEl.querySelector("img");
    if (imgEl) {
      imgEl.src = imagenes[inicial];
      // Con "altNumero" (los sets de photocards) la descripción de la foto sigue al número elegido; con «Todas» vuelve la del set.
      if (prod.altNumero) { const n = seleccion["Número"]; imgEl.alt = n && n !== "Todas" ? prod.altNumero.replace("{numero}", n) : (prod.alt || prod.nombre); }
    }
    const dotsPrevios = mediaEl.querySelector(".card-media-dots");
    if (dotsPrevios) dotsPrevios.remove();
    if (imagenes.length > 1) {
      mediaEl.insertAdjacentHTML("beforeend", `
        <div class="card-media-dots">${imagenes.map((_, i) =>
          `<button type="button" class="media-dot${i === inicial ? " active" : ""}" data-indice="${i}" aria-label="Ver foto ${i + 1}"></button>`
        ).join("")}</div>
      `);
    }
  }
});

document.addEventListener("click", e => {
  const punto = e.target.closest(".media-dot");
  if (!punto) return;
  const contenedor = punto.closest("[data-media-de]");
  if (!contenedor) return;
  const imagenes = JSON.parse(contenedor.dataset.imagenes || "[]");
  const indice = Number(punto.dataset.indice);
  const imgEl = contenedor.querySelector("img");
  if (imgEl && imagenes[indice]) imgEl.src = imagenes[indice];
  contenedor.querySelectorAll(".media-dot").forEach((d, i) => d.classList.toggle("active", i === indice));
});

// -- Foto ampliada en las tarjetas compactas (por ejemplo, los sets de photocards) --
// Al tocar la foto de una tarjeta compacta se ve grande, para poder leer los números del set. Se cierra tocando fuera de la foto, con × o con Esc.
let fotoAmpliadaEl = null;
function cerrarFotoAmpliada() {
  if (!fotoAmpliadaEl || fotoAmpliadaEl.hidden) return;
  fotoAmpliadaEl.hidden = true; document.documentElement.style.overflow = "";
  if (fotoAmpliadaEl._previo && fotoAmpliadaEl._previo.focus) fotoAmpliadaEl._previo.focus();
}
document.addEventListener("click", e => {
  const img = e.target.closest(".grid-compacta .card-media img");
  if (!img) return;
  if (!fotoAmpliadaEl) {
    fotoAmpliadaEl = document.createElement("div");
    fotoAmpliadaEl.className = "foto-ampliada"; fotoAmpliadaEl.hidden = true;
    fotoAmpliadaEl.setAttribute("role", "dialog"); fotoAmpliadaEl.setAttribute("aria-modal", "true"); fotoAmpliadaEl.setAttribute("aria-label", "Foto ampliada");
    fotoAmpliadaEl.innerHTML = `<button type="button" class="foto-ampliada-cerrar" aria-label="Cerrar la foto">×</button><img alt="">`;
    fotoAmpliadaEl.addEventListener("click", ev => { if (ev.target.tagName !== "IMG") cerrarFotoAmpliada(); });
    document.addEventListener("keydown", ev => { if (ev.key === "Escape") cerrarFotoAmpliada(); });
    document.body.appendChild(fotoAmpliadaEl);
  }
  const grande = fotoAmpliadaEl.querySelector("img");
  grande.src = img.currentSrc || img.src; grande.alt = img.alt;
  fotoAmpliadaEl._previo = document.activeElement;
  fotoAmpliadaEl.hidden = false; document.documentElement.style.overflow = "hidden";
  fotoAmpliadaEl.querySelector("button").focus();
});

// -- Formulario de cotización (producto con "cotizador" en catalogo.js, por ahora el cuadro de graduación) --
// El cliente responde unas preguntas y el botón «Cotizar por WhatsApp» arma el mensaje con todas sus respuestas.
// Tipos de campo: numero, texto, textarea, checks (varias casillas), elegir (una opción entre varias, obligatoria), sino (Sí/No con campos que aparecen según la respuesta: si / no),
// aviso (texto fijo) y confirmar (casilla obligatoria). Cada campo lleva "resumen", el nombre con que sale en el mensaje.
// No hay precio ni se toca el carrito: solo se abre WhatsApp con el mensaje, y si falta una respuesta se marca lo que falta.
function cotId(prod, c) { return `cot-${prod.id}-${c.id}`; }
function escaparHtml(t) { return String(t).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;"); }

function cotCampoHtml(prod, c) {
  if (c.tipo === "aviso") return `<p class="cot-aviso" role="note">${c.texto}</p>`;
  const id = cotId(prod, c);
  const ayuda = c.ayuda ? `<p class="cot-ayuda" id="${id}-ayuda">${c.ayuda}</p>` : "";
  const error = `<p class="cot-error" id="${id}-error" role="alert" hidden></p>`;
  const describe = `aria-describedby="${c.ayuda ? `${id}-ayuda ` : ""}${id}-error"`;
  if (c.tipo === "numero") {
    return `<div class="cot-campo" data-cot="${c.id}"><label for="${id}">${c.etiqueta}</label>${ayuda}<input type="number" id="${id}" name="${c.id}" class="cot-input cot-numero" inputmode="numeric" min="${c.min || 1}" max="${c.max || 999}" step="1" placeholder="${c.placeholder || ""}" ${describe}>${error}</div>`;
  }
  if (c.tipo === "texto") {
    return `<div class="cot-campo" data-cot="${c.id}"><label for="${id}">${c.etiqueta}</label>${ayuda}<input type="text" id="${id}" name="${c.id}" class="cot-input" maxlength="${c.max || 80}" placeholder="${c.placeholder || ""}" autocomplete="off" ${describe}>${error}</div>`;
  }
  if (c.tipo === "textarea") {
    return `<div class="cot-campo" data-cot="${c.id}"><label for="${id}">${c.etiqueta}</label>${ayuda}<textarea id="${id}" name="${c.id}" class="cot-input" rows="3" maxlength="${c.max || 300}" placeholder="${c.placeholder || ""}" ${describe}></textarea>${error}</div>`;
  }
  if (c.tipo === "checks") {
    return `<fieldset class="cot-campo" data-cot="${c.id}"><legend>${c.etiqueta}</legend>${ayuda}<div class="cot-checks">${c.opciones.map((o, i) =>
      `<label class="cot-check"><input type="checkbox" name="${c.id}" value="${escaparHtml(o)}" id="${id}-${i}"><span>${o}</span></label>`).join("")}</div>${error}</fieldset>`;
  }
  if (c.tipo === "confirmar") {
    return `<div class="cot-campo cot-confirmar" data-cot="${c.id}"><label class="cot-check"><input type="checkbox" name="${c.id}" id="${id}" ${describe}><span>${c.etiqueta}</span></label>${error}</div>`;
  }
  if (c.tipo === "elegir") {
    return `<fieldset class="cot-campo" data-cot="${c.id}" data-tipo="elegir"><legend>${c.etiqueta}</legend>${ayuda}<div class="cot-sino cot-elegir">${c.opciones.map((o, i) =>
      `<label class="cot-radio"><input type="radio" name="${id}" value="${escaparHtml(o)}" id="${id}-${i}"><span>${o}</span></label>`).join("")}</div>${error}</fieldset>`;
  }
  if (c.tipo === "sino") {
    const rama = (cual, lista) => lista && lista.length ? `<div class="cot-hijos" data-cuando="${cual}" hidden>${lista.map(h => cotCampoHtml(prod, h)).join("")}</div>` : "";
    return `<div class="cot-grupo" data-cot-grupo="${c.id}"><fieldset class="cot-campo" data-cot="${c.id}" data-tipo="sino"><legend>${c.etiqueta}</legend>${ayuda}<div class="cot-sino">
      <label class="cot-radio"><input type="radio" name="${id}" value="si" id="${id}-si"><span>Sí</span></label>
      <label class="cot-radio"><input type="radio" name="${id}" value="no" id="${id}-no"><span>No</span></label></div>${error}</fieldset>${rama("si", c.si)}${rama("no", c.no)}</div>`;
  }
  return "";
}

function cotizadorHtml(prod) {
  const q = prod.cotizador;
  return `<div class="cotizador" role="group" aria-labelledby="cot-titulo-${prod.id}">
    <h4 class="cot-titulo" id="cot-titulo-${prod.id}">${q.titulo || "Arma tu cotización"}</h4>
    ${q.intro ? `<p class="cot-intro">${q.intro}</p>` : ""}
    ${q.campos.map(c => cotCampoHtml(prod, c)).join("")}
  </div>`;
}

// Muestra u oculta los campos que dependen de un Sí/No, y ajusta la cantidad de fotos al marcar tipos de foto.
document.addEventListener("change", e => {
  const raiz = e.target.closest && e.target.closest(".cotizador");
  if (!raiz) return;
  const grupo = e.target.closest(".cot-grupo");
  if (grupo && e.target.type === "radio") {
    grupo.querySelectorAll(":scope > .cot-hijos").forEach(h => { h.hidden = h.dataset.cuando !== e.target.value; });
  }
  const campo = e.target.closest("[data-cot]");
  if (campo) ocultarErrorCotizador(campo);
  if (e.target.type === "checkbox" && e.target.name === "fotosTipos") {
    const n = raiz.querySelectorAll('input[name="fotosTipos"]:checked').length, cant = raiz.querySelector('input[name="fotosPorCuadro"]');
    if (cant && n > (parseInt(cant.value, 10) || 0)) { cant.value = String(n); ocultarErrorCotizador(cant.closest("[data-cot]")); }
  }
});
document.addEventListener("input", e => {
  const campo = e.target.closest && e.target.closest(".cotizador [data-cot]");
  if (campo) ocultarErrorCotizador(campo);
});
function ocultarErrorCotizador(campo) {
  const error = campo.querySelector(":scope > .cot-error");
  if (error) { error.hidden = true; error.textContent = ""; }
  campo.querySelectorAll(":scope input, :scope textarea").forEach(i => i.removeAttribute("aria-invalid"));
}
function mostrarErrorCotizador(campo, texto) {
  const error = campo.querySelector(":scope > .cot-error");
  if (error) { error.textContent = texto; error.hidden = false; }
  campo.querySelectorAll(":scope input, :scope textarea").forEach(i => i.setAttribute("aria-invalid", "true"));
}

// Revisa las respuestas del formulario de la tarjeta. Devuelve { ok, lineas }: "lineas" son las respuestas ya escritas para el mensaje.
// Si algo falta o está mal, lo marca (sin abrir WhatsApp) y lleva el cursor al primer campo con problema.
function leerCotizador(prod, card) {
  const raiz = card.querySelector(".cotizador");
  const lineas = [], fallas = [];
  const linea = (nivel, texto) => lineas.push(`${nivel ? "   – " : "• "}${texto}`);
  const falla = (campo, texto) => { mostrarErrorCotizador(campo, texto); fallas.push(campo); };
  raiz.querySelectorAll(".cot-error").forEach(e => { e.hidden = true; e.textContent = ""; });
  raiz.querySelectorAll("[aria-invalid]").forEach(i => i.removeAttribute("aria-invalid"));

  const procesar = (campos, nivel) => campos.forEach(c => {
    if (c.tipo === "aviso") return;
    const campo = raiz.querySelector(`[data-cot="${c.id}"]`);
    if (!campo) return;
    const nombre = c.resumen || c.etiqueta;
    if (c.tipo === "numero") {
      const texto = campo.querySelector("input").value.trim(), n = /^\d+$/.test(texto) ? parseInt(texto, 10) : NaN, min = c.min || 1, max = c.max || 999;
      if (!(n >= min && n <= max)) { falla(campo, c.error || `Escribe un número entre ${min} y ${max}.`); return; }
      linea(nivel, `${nombre}: ${n}`);
    } else if (c.tipo === "texto" || c.tipo === "textarea") {
      const v = campo.querySelector("input, textarea").value.replace(/\s+/g, " ").trim();
      if (!v && c.requerido) { falla(campo, c.error || "Completa este dato."); return; }
      if (v) linea(nivel, `${nombre}: ${v}`);
    } else if (c.tipo === "checks") {
      const v = [...campo.querySelectorAll("input:checked")].map(i => i.value);
      if (!v.length && c.requerido) { falla(campo, c.error || "Marca al menos una opción."); return; }
      if (v.length) linea(nivel, `${nombre}: ${v.join(", ")}`); else if (c.ninguno) linea(nivel, `${nombre}: ${c.ninguno}`);
    } else if (c.tipo === "confirmar") {
      if (!campo.querySelector("input").checked) { falla(campo, c.error || "Marca esta casilla para continuar."); return; }
      linea(nivel, c.resumen || c.etiqueta);
    } else if (c.tipo === "elegir") {
      const marcado = campo.querySelector("input:checked");
      if (!marcado) { falla(campo, c.error || "Elige una opción."); return; }
      linea(nivel, `${nombre}: ${marcado.value}`);
    } else if (c.tipo === "sino") {
      const marcado = campo.querySelector("input:checked");
      if (!marcado) { falla(campo, c.error || "Elige Sí o No."); return; }
      linea(nivel, `${nombre}: ${marcado.value === "si" ? "Sí" : "No"}`);
      procesar((marcado.value === "si" ? c.si : c.no) || [], nivel + 1);
    }
  });
  procesar(prod.cotizador.campos, 0);

  if (fallas.length) {
    const primero = fallas[0];
    const destino = primero.querySelector("input, textarea") || primero;
    try { primero.scrollIntoView({ behavior: movimientoReducido.matches ? "auto" : "smooth", block: "center" }); } catch (e) { /* sin desplazamiento suave */ }
    destino.focus({ preventScroll: true });
    return { ok: false, lineas: [] };
  }
  return { ok: true, lineas };
}

// -- Fotos que se alternan solas (producto con "fotosAutomaticas: { cadaMs }") --
// Sirve para mostrar la variedad sin que la persona tenga que elegir nada. Se mueven solo cuando la foto se ve en pantalla,
// y se detienen mientras se pasa el mouse por la galería, se escribe en el formulario, está abierto el visor, o la persona acaba
// de elegir una foto (10 segundos). Con «reducir movimiento» activado en el equipo no se mueven nunca.
const movimientoReducido = window.matchMedia("(prefers-reduced-motion: reduce)");
const FOTOS_AUTO_PAUSA_MS = 10000;
const pausasFotos = new WeakMap(), ultimoCambioFotos = new WeakMap();
function atributoFotosAutomaticas(prod) { return prod.fotosAutomaticas ? ` data-auto-ms="${prod.fotosAutomaticas.cadaMs || 3500}"` : ""; }
function pausarFotosAutomaticas(card) {
  const el = card && card.querySelector("[data-auto-ms]");
  if (el) pausasFotos.set(el, Date.now() + FOTOS_AUTO_PAUSA_MS);
}
function fotosAutomaticasEnPausa(el) {
  if (document.hidden || movimientoReducido.matches) return true;
  if (visor.el && !visor.el.hidden) return true;
  if ((pausasFotos.get(el) || 0) > Date.now()) return true;
  const r = el.getBoundingClientRect();
  if (!(r.width > 0 && r.bottom > 0 && r.top < window.innerHeight)) return true;
  const card = el.closest(".card"), zona = el.closest(".galeria") || el;
  if (window.matchMedia("(hover: hover)").matches && zona.matches(":hover")) return true;
  const activo = document.activeElement;
  return !!(card && activo && card.contains(activo) && activo.matches("input, textarea, select"));
}
function avanzarFotoAutomatica(el) {
  const fotos = JSON.parse(el.dataset.imagenes || "[]"), img = el.querySelector("img");
  if (fotos.length < 2 || !img || el.dataset.cambiando) return;
  const siguiente = (Math.max(0, fotos.indexOf(img.getAttribute("src"))) + 1) % fotos.length;
  el.dataset.cambiando = "1";
  const cambiar = () => {
    img.classList.add("foto-sale");
    setTimeout(() => {
      const card = el.closest(".card");
      if (card && card.classList.contains("card-grande")) mostrarFotoGaleria(card, siguiente);
      else {
        img.src = fotos[siguiente];
        el.querySelectorAll(".media-dot").forEach((d, i) => d.classList.toggle("active", i === siguiente));
      }
      requestAnimationFrame(() => img.classList.remove("foto-sale"));
      delete el.dataset.cambiando;
    }, 180);
  };
  const precarga = new Image();
  let listo = false;
  const seguir = () => { if (!listo) { listo = true; cambiar(); } };
  precarga.onload = precarga.onerror = seguir;
  precarga.src = fotos[siguiente];
  setTimeout(seguir, 2500); // si la foto tarda en llegar, se cambia igual
}
setInterval(() => {
  const ahora = Date.now();
  document.querySelectorAll("[data-auto-ms]").forEach(el => {
    const cada = Number(el.dataset.autoMs) || 3500;
    if (!ultimoCambioFotos.has(el)) { ultimoCambioFotos.set(el, ahora); return; }
    if (fotosAutomaticasEnPausa(el)) { ultimoCambioFotos.set(el, ahora); return; } // al reanudar, la foto actual se ve el tiempo completo
    if (ahora - ultimoCambioFotos.get(el) < cada) return;
    ultimoCambioFotos.set(el, ahora);
    avanzarFotoAutomatica(el);
  });
}, 400);
document.addEventListener("click", e => { if (e.target.closest && e.target.closest(".miniatura, .media-dot, .galeria-ampliar")) pausarFotosAutomaticas(e.target.closest(".card")); });
document.addEventListener("touchstart", e => { if (e.target.closest && e.target.closest(".galeria, .card-media")) pausarFotosAutomaticas(e.target.closest(".card")); }, { passive: true });

function cotizarPorWhatsapp(id) {
  const prod = productos.find(p => p.id === id);
  const card = document.querySelector(`.card[data-card-id="${id}"]`);
  const seleccion = leerSeleccionDeCard(card);
  const detalle = Object.entries(seleccion).map(([k, v]) => `${k}: ${formatoValorSeleccion(v)}`).join(" · ");

  let mensaje = prod.accionPersonalizada.mensaje;
  if (detalle) mensaje += `\n\nDetalle: ${detalle}`;
  // Con formulario de cotización (producto con "cotizador"): se revisan las respuestas y van todas en el mensaje.
  // Si falta algo, no se abre WhatsApp: se marca lo que falta.
  if (prod.cotizador && card.querySelector(".cotizador")) {
    const r = leerCotizador(prod, card);
    if (!r.ok) return;
    mensaje += `\n\n*Mi cotización*\n${r.lineas.join("\n")}`;
  }

  window.open(`https://wa.me/56920635715?text=${encodeURIComponent(mensaje)}`, "_blank");
  if (window.medirEvento) medirEvento("cotizar_whatsapp", { item_id: id });
}

// -- Carrito --
// El carrito se guarda en el almacenamiento local del navegador. Si el navegador no lo permite (algunos modos privados o
// navegadores incorporados), el carrito sigue funcionando mientras no se cierre la página.
function leerCarrito() {
  try { return JSON.parse(localStorage.getItem("carrito") || "[]"); } catch (e) { return []; }
}
function guardarCarrito() {
  try { localStorage.setItem("carrito", JSON.stringify(carrito)); } catch (e) { /* sin almacenamiento: no pasa nada */ }
}
let carrito = leerCarrito();
// Mientras el cliente edita un producto del carrito: { lineaId, seleccion } con lo que va eligiendo.
let edicion = null;

// Si un producto que el cliente tenía en el carrito pasó a estar oculto (sin stock),
// se quita del carrito y se le explica la próxima vez que lo abra.
function leerAvisosCarrito() {
  try { return JSON.parse(localStorage.getItem("avisoCarrito") || "[]"); } catch (e) { return []; }
}
function guardarAvisosCarrito(lista) {
  try { localStorage.setItem("avisoCarrito", JSON.stringify(lista)); } catch (e) { /* sin almacenamiento: no pasa nada */ }
}
{
  const idsVisibles = new Set(productos.map(p => p.id));
  const quitadas = carrito.filter(l => !idsVisibles.has(l.id));
  if (quitadas.length) {
    carrito = carrito.filter(l => idsVisibles.has(l.id));
    guardarCarrito();
    guardarAvisosCarrito([...new Set([...leerAvisosCarrito(), ...quitadas.map(l => l.nombre)])]);
  }
  // Un producto que antes se compraba en el carrito y ahora se cotiza por WhatsApp (por ejemplo las photocards personalizadas) ya no se puede
  // pagar desde ahí: si alguien lo tenía guardado, se retira sin avisos ni errores.
  const sinPrecioIds = new Set(productos.filter(p => p.sinPrecio).map(p => p.id));
  if (carrito.some(l => sinPrecioIds.has(l.id))) { carrito = carrito.filter(l => !sinPrecioIds.has(l.id)); guardarCarrito(); }
}


// Un producto que ganó opciones nuevas (por ejemplo el llavero: Modelo y Foto) puede estar en un carrito guardado antes del cambio, sin esas opciones.
// Se completan con la primera de cada una, para que la línea siga siendo válida al pagar. Lo que ya está elegido no se toca.
{
  let reparado = false;
  carrito.forEach(l => {
    const prod = productos.find(p => p.id === l.id);
    if (!prod || !l.seleccion || typeof l.seleccion !== "object") return;
    prod.opciones.forEach(op => {
      if (op.multiplePorCantidad) return;
      const validos = valoresValidosDeOpcion(op, l.seleccion);
      if (validos.length && l.seleccion[op.nombre] === undefined) { l.seleccion[op.nombre] = validos[0]; reparado = true; }   // solo si falta; lo que el cliente eligió no se cambia
    });
  });
  if (reparado) guardarCarrito();
}

// ---- Stock de marcos en las tarjetas y el carrito ----
// Marca como «(agotado)» y desactiva los tamaños y colores sin stock; si lo elegido quedó agotado, pasa al primero que hay.
// Devuelve los selects cuyo valor cambió. "cont" es la tarjeta o el editor del carrito.
function aplicarDisponibilidad(prod, cont) {
  const m = prod.marco, cambiados = [];
  if (!m || !hayStock) return cambiados;
  [m.tamano, m.modelo].filter(Boolean).forEach(nombre => {
    const op = prod.opciones.find(o => o.nombre === nombre), sel = cont.querySelector(`select[data-opcion="${nombre}"]`);
    if (!op || !sel) return;
    const actual = leerSeleccionDeCard(cont);
    [...sel.options].forEach(o => {
      const agotado = valorAgotado(prod, op, o.value, actual);
      o.disabled = agotado;
      o.textContent = agotado ? `${o.value} (agotado)` : o.value;
    });
    if (sel.selectedOptions[0] && sel.selectedOptions[0].disabled) {
      const libre = [...sel.options].find(o => !o.disabled);
      if (libre) {
        sel.value = libre.value; cambiados.push(sel);
        if (nombre === m.tamano) {   // el color/modelo depende del tamaño: se arma de nuevo y se marca
          actualizarOpcionesDependientes(prod, cont, nombre, libre.value, sel.hasAttribute("data-edit") ? `data-edit="${sel.getAttribute("data-edit")}"` : `data-prod="${prod.id}"`);
        }
      }
    }
  });
  return cambiados;
}

const claveDeLinea = l => claveMarco(productos.find(p => p.id === l.id), l.seleccion);
// Unidades de ese marco que ya están en el carrito (sin contar una línea, si se indica).
function unidadesEnCarritoDeMarco(clave, exceptoLinea) {
  return carrito.reduce((s, l) => s + (l !== exceptoLinea && claveDeLinea(l) === clave ? l.cantidad : 0), 0);
}
// Cuántas unidades puede tener esta línea según el stock (Infinity: sin límite).
function topeDeLinea(l) {
  const clave = claveDeLinea(l), total = stockDeMarco(clave);
  return total === Infinity ? Infinity : Math.max(0, total - unidadesEnCarritoDeMarco(clave, l));
}
const textoQuedan = n => n === 1 ? "queda 1" : `quedan ${n}`;

// Texto bajo las opciones de la tarjeta («Quedan 2 con este marco»), y el botón Agregar desactivado cuando no se puede pedir más.
function actualizarNotaStock(prod, card) {
  if (!prod.marco || !hayStock) return;
  const boton = card.querySelector(".add-btn");
  let nota = card.querySelector(".stock-nota");
  const sel = leerSeleccionDeCard(card), clave = claveMarco(prod, sel), total = stockDeMarco(clave);
  const libres = total === Infinity ? Infinity : Math.max(0, total - unidadesEnCarritoDeMarco(clave));
  let texto = "", agotado = false, bloquear = false;
  if (productoAgotado(prod)) { texto = "Agotado por ahora."; agotado = true; bloquear = true; }
  else if (libres === 0) { texto = "Ya tienes en tu pedido todas las unidades que quedan de este marco."; bloquear = true; }
  else if (libres <= POCO_STOCK) texto = `¡Solo ${textoQuedan(libres)} con este marco!`;
  if (texto && !nota) {
    nota = document.createElement("p");
    nota.className = "stock-nota"; nota.setAttribute("role", "status");
    (card.querySelector(".nota-personalizada") || card.querySelector(".card-foot")).insertAdjacentElement("beforebegin", nota);
  }
  if (nota) { nota.textContent = texto; nota.hidden = !texto; nota.classList.toggle("agotado", agotado); }
  if (boton) {
    if (boton.dataset.textoOriginal === undefined) boton.dataset.textoOriginal = boton.textContent;
    boton.disabled = bloquear;
    boton.textContent = agotado ? "Agotado" : boton.dataset.textoOriginal;
  }
}

// Pone al día todas las tarjetas de la página (opciones agotadas, avisos de «Quedan N» y botón) y se repite cada vez que cambia el carrito.
function actualizarStockDeTarjetas() {
  if (!hayStock) return;
  document.querySelectorAll(".card[data-card-id]").forEach(card => {
    const prod = productos.find(p => p.id === card.dataset.cardId);
    if (!prod || !prod.marco) return;
    const cambiados = aplicarDisponibilidad(prod, card);
    if (cambiados.length) cambiados[0].dispatchEvent(new Event("change", { bubbles: true }));   // actualiza precio, fotos y avisos de lo que cambió
    actualizarNotaStock(prod, card);
  });
}

// Avisos de stock en el carrito: quedan guardados hasta que la persona abre el carrito y lo cierra (como el aviso de productos quitados).
function leerAvisosStock() {
  try { return JSON.parse(localStorage.getItem("avisoStock") || "[]"); } catch (e) { return []; }
}
function agregarAvisoStock(texto) {
  const lista = leerAvisosStock();
  if (!lista.includes(texto)) lista.push(texto);
  try { localStorage.setItem("avisoStock", JSON.stringify(lista)); } catch (e) { /* sin almacenamiento: no pasa nada */ }
}
function borrarAvisosStock() {
  try { localStorage.removeItem("avisoStock"); } catch (e) { /* sin almacenamiento */ }
}

// Si el carrito pide más de lo que hay de un marco (porque se agotó, o porque otra persona compró), se ajusta y se explica.
// Se respeta el orden en que se agregaron las líneas: lo último agregado es lo primero que se ajusta. Devuelve true si cambió algo.
function aplicarStockAlCarrito() {
  if (!hayStock) return false;
  let cambio = false;
  const usado = new Map();
  [...carrito].forEach(l => {
    const prod = productos.find(p => p.id === l.id), clave = prod && claveMarco(prod, l.seleccion), total = stockDeMarco(clave);
    if (total === Infinity) return;
    const ya = usado.get(clave) || 0, caben = Math.max(0, total - ya), marco = etiquetaMarco(prod, l.seleccion);
    if (l.cantidad > caben) {
      cambio = true;
      if (caben === 0) {
        carrito = carrito.filter(x => x !== l);
        agregarAvisoStock(`Quitamos «${l.nombre}» (marco ${marco}) de tu pedido porque ese marco se agotó.`);
      } else {
        l.cantidad = caben; usado.set(clave, ya + caben);
        agregarAvisoStock(`De «${l.nombre}» (marco ${marco}) solo ${textoQuedan(caben)}: ajustamos la cantidad de tu pedido.`);
      }
    } else usado.set(clave, ya + l.cantidad);
  });
  return cambio;
}

// -- Stock en vivo: el Worker descuenta solo cada pedido (tarjeta pagada o en curso, transferencia esperando) y la tienda lo lee --
// La lista de ocultos.js dice cuánto hay al escribirla; /api/stock dice cuánto queda después de las ventas. Si el Worker no responde
// (o es una versión sin /api/stock), la tienda sigue con la lista. Si la lista cambió y el Worker aún no la recoge, manda la lista.
const FLOW_RUTA_STOCK = "/api/stock";
let stockVivoUltima = 0, stockVivoEnCurso = null;
// Números de pedido que esta misma persona tiene en curso: lo que ella ya apartó no le cuenta en contra (su carrito no se achica por su propio pedido).
function pedidosPropiosRecientes() {
  const ids = [];
  try { const g = JSON.parse(localStorage.getItem("ultimoPedidoTransferencia") || "null"); if (g && /^W\d{6}-[A-Z0-9]{5}$/.test(g.numero)) ids.push(g.numero); } catch (e) { /* sin almacenamiento */ }
  try { const g = JSON.parse(localStorage.getItem("ultimoPedidoFlow") || "null"); if (g && /^A\d{6}-[A-Z0-9]{5}$/.test(g.pedido)) ids.push(g.pedido); } catch (e) { /* sin almacenamiento */ }
  return ids;
}
function usaStockEnEstaPagina() {
  const conMarco = id => { const p = productos.find(x => x.id === id); return !!(p && p.marco); };
  // /cuadros-personalizados/ no tiene tarjetas de compra, pero su "Desde" y su tabla de precios dependen del stock.
  return carrito.some(l => conMarco(l.id)) || [...document.querySelectorAll(".card[data-card-id]")].some(c => conMarco(c.dataset.cardId))
    || (!!gruposVisibles && tarjetasVisibles.some(x => x.lista.some(p => p.marco)));
}
// Aplica lo que respondió el Worker. Devuelve true si tuvo que ajustar el carrito (y ya lo explicó en el aviso).
function aplicarStockVivo(marcos) {
  let cambio = false;
  for (const [clave, lista] of STOCK_LISTA) {
    const m = Object.prototype.hasOwnProperty.call(marcos, clave) ? marcos[clave] : null;
    const valor = m && m.base === lista && Number.isInteger(m.disponibles) && m.disponibles >= 0 ? m.disponibles : lista;
    if (STOCK.get(clave) !== valor) { STOCK.set(clave, valor); cambio = true; }
  }
  if (!cambio) return false;
  actualizarDesdeDePortada();
  if (edicion) { actualizarStockDeTarjetas(); return false; }   // con un producto a medio editar no se mueve el carrito
  const ajustado = aplicarStockAlCarrito();
  if (ajustado) guardarYRenderizarCarrito(); else renderizarCarrito();   // renderizarCarrito también actualiza las tarjetas
  return ajustado;
}
// «minimoMs»: no vuelve a preguntar si ya preguntó hace menos que eso (0 = preguntar siempre).
function refrescarStockVivo(minimoMs = 15000) {
  if (!hayStock || typeof fetch !== "function") return Promise.resolve(false);
  if (stockVivoEnCurso) return stockVivoEnCurso;
  if (minimoMs && Date.now() - stockVivoUltima < minimoMs) return Promise.resolve(false);
  stockVivoUltima = Date.now();
  stockVivoEnCurso = (async () => {
    await null;   // el resto corre después de asignar la promesa
    const control = new AbortController(), reloj = setTimeout(() => control.abort(), 4000);
    try {
      const ids = pedidosPropiosRecientes();
      const r = await fetch(FLOW_RUTA_STOCK + (ids.length ? "?excluir=" + ids.join(",") : ""), { cache: "no-store", credentials: "omit", signal: control.signal });
      if (!r.ok) return false;
      const d = await r.json();
      if (!d || d.ok !== true || d.contando !== true || !d.marcos || typeof d.marcos !== "object") return false;
      return aplicarStockVivo(d.marcos);
    } catch (e) { return false; }   // sin respuesta: se queda con la lista
    finally { clearTimeout(reloj); stockVivoEnCurso = null; }
  })();
  return stockVivoEnCurso;
}

function agregarAlCarrito(id) {
  const prod = productos.find(p => p.id === id);
  const card = document.querySelector(`.card[data-card-id="${id}"]`);
  if (prod.requiere && !carrito.some(l => l.id === prod.requiere)) {
    const aviso = card.querySelector(`[data-aviso-de="${id}"]`);
    if (aviso) {
      aviso.textContent = prod.requiereAviso || `Para pedir este producto, agrega primero ${(productos.find(p => p.id === prod.requiere) || {}).nombre || "el producto que necesita"} a tu pedido.`;
      aviso.hidden = false;
    }
    return;
  }
  const seleccion = leerSeleccionDeCard(card);
  const cantidad = prod.cantidadLibre ? leerCantidadDeCard(card) : 1;
  if (prod.marco && hayStock) {   // sin stock de este marco no se agrega (el botón ya viene desactivado; esto cubre cualquier otro camino)
    const clave = claveMarco(prod, seleccion), total = stockDeMarco(clave);
    if (total !== Infinity && total - unidadesEnCarritoDeMarco(clave) < cantidad) { actualizarNotaStock(prod, card); return; }
  }
  const precio = precioProducto(prod, seleccion, cantidad);
  // Foto que el cliente está viendo en la tarjeta (la de la variante elegida).
  const imgCard = card.querySelector(".card-media img");
  const imagen = card.classList.contains("card-grande")
    ? listaImagenesProducto(prod, seleccion)[0] || imagenRespaldo(prod) // vista grande: la foto de la variante elegida (puede que se esté mirando otra)
    : (imgCard && imgCard.getAttribute("src")) || imagenRespaldo(prod);
  const lineaId = Date.now() + Math.random();

  carrito.push({
    lineaId,
    id, nombre: prod.nombre, seleccion, precio, cantidad, imagen
  });
  guardarYRenderizarCarrito();
  abrirCarrito();
  resaltarLinea(lineaId);
  // Medición (solo si la persona aceptó): qué producto y cuánto vale. Nunca datos personales.
  if (window.medirEvento) medirEvento("add_to_cart", { currency: "CLP", value: precio * cantidad, items: [{ item_id: id, item_name: prod.nombre, price: precio, quantity: cantidad }] });
}

// Marca la línea recién agregada y, si queda fuera de vista, la trae a la pantalla.
function resaltarLinea(lineaId) {
  const el = document.querySelector(`.cart-line[data-linea="${lineaId}"]`);
  if (!el) return;
  el.classList.add("nueva");
  traerALaVista(el);
}

// Desplaza la lista del carrito lo justo para que "el" quede a la vista.
// Si es más alto que la zona visible, deja visible su parte de arriba.
function traerALaVista(el) {
  const cont = document.getElementById("cartScroll");
  const r = el.getBoundingClientRect();
  const c = cont.getBoundingClientRect();
  if (r.height > c.height || r.top < c.top) cont.scrollTop += r.top - c.top - 8;
  else if (r.bottom > c.bottom) cont.scrollTop += r.bottom - c.bottom + 12;
}

// ---- Editar un producto que ya está en el carrito ----
function mismaSeleccion(a, b) {
  return JSON.stringify(a) === JSON.stringify(b);
}

// Foto de la línea: la que ya tenía mientras no cambien las opciones; si las
// cambian, la de la nueva variante.
function fotoDeLinea(prod, linea, seleccion) {
  return mismaSeleccion(seleccion, linea.seleccion)
    ? (linea.imagen || imagenRespaldo(prod))
    : listaImagenesProducto(prod, seleccion)[0];
}

function editarLinea(lineaId) {
  const l = carrito.find(x => x.lineaId === lineaId);
  if (!l) return;
  edicion = { lineaId, seleccion: JSON.parse(JSON.stringify(l.seleccion)) };
  renderizarCarrito();
  const el = document.querySelector(`.cart-line[data-linea="${lineaId}"]`);
  if (el) traerALaVista(el);
}

function cancelarEdicion() {
  if (!edicion) return;
  const lineaId = edicion.lineaId;
  edicion = null;
  renderizarCarrito();
  const el = document.querySelector(`.cart-line[data-linea="${lineaId}"]`);
  if (el) traerALaVista(el);
}

function guardarEdicion() {
  if (!edicion) return;
  const lineaId = edicion.lineaId;
  const l = carrito.find(x => x.lineaId === lineaId);
  const prod = l && productos.find(p => p.id === l.id);
  if (l && prod) {
    const editor = document.querySelector(`.cart-line-editor[data-editor="${lineaId}"]`);
    const nueva = editor ? leerSeleccionDeCard(editor) : edicion.seleccion;
    let nuevaValida = true;
    if (prod.marco && hayStock && !mismaSeleccion(nueva, l.seleccion)) {   // el marco nuevo tiene que tener stock para las unidades de esta línea
      const claveNueva = claveMarco(prod, nueva), totalNuevo = stockDeMarco(claveNueva);
      const quedan = totalNuevo === Infinity ? Infinity : Math.max(0, totalNuevo - unidadesEnCarritoDeMarco(claveNueva, l));
      if (quedan === 0) { nuevaValida = false; agregarAvisoStock(`No pudimos cambiar «${l.nombre}» a ${etiquetaMarco(prod, nueva)}: ya no quedan de ese marco. Dejamos el que tenías.`); }
      else if (quedan < l.cantidad) { l.cantidad = quedan; agregarAvisoStock(`Del marco ${etiquetaMarco(prod, nueva)} ${textoQuedan(quedan)}: ajustamos la cantidad de «${l.nombre}».`); }
    }
    if (nuevaValida && !mismaSeleccion(nueva, l.seleccion)) {
      l.imagen = fotoDeLinea(prod, l, nueva);
      l.seleccion = nueva;
      l.precio = precioProducto(prod, nueva, l.cantidad);
    }
  }
  edicion = null;
  guardarYRenderizarCarrito();
  resaltarLinea(lineaId);
}

// Al cambiar una opción en el editor: actualiza opciones dependientes, precio y foto.
function alCambiarOpcionEnEditor(select) {
  if (!edicion) return;
  const l = carrito.find(x => x.lineaId === edicion.lineaId);
  const prod = l && productos.find(p => p.id === l.id);
  const editor = select.closest(".cart-line-editor");
  if (!prod || !editor) return;

  actualizarOpcionesDependientes(prod, editor, select.dataset.opcion, select.value, `data-edit="${edicion.lineaId}"`);
  aplicarDisponibilidad(prod, editor);

  const seleccion = leerSeleccionDeCard(editor);
  edicion.seleccion = seleccion;
  editor.querySelector("[data-editor-precio]").textContent = formatoCLP(precioProducto(prod, seleccion, l.cantidad));
  const foto = editor.closest(".cart-line").querySelector(".cart-line-thumb");
  if (foto) foto.src = fotoDeLinea(prod, l, seleccion);
}

function cambiarCantidad(lineaId, delta) {
  const linea = carrito.find(l => l.lineaId === lineaId);
  if (!linea) return;
  const tope = Math.min(CANTIDAD_MAXIMA, topeDeLinea(linea));
  if (delta > 0 && linea.cantidad + delta > tope) {
    const prod = productos.find(p => p.id === linea.id);
    agregarAvisoStock(`De «${linea.nombre}» (marco ${etiquetaMarco(prod, linea.seleccion)}) ${tope <= linea.cantidad ? `no ${tope === 1 ? "queda" : "quedan"} más` : `solo ${textoQuedan(tope)}`}.`);
  }
  linea.cantidad = Math.min(linea.cantidad + delta, tope);
  if (linea.cantidad <= 0) carrito = carrito.filter(l => l.lineaId !== lineaId);
  guardarYRenderizarCarrito();
}

// Cantidad escrita a mano en una línea del carrito (solo en productos con cantidadLibre). Vacío o 0 la deja en 1: para quitarla está «Quitar».
function fijarCantidad(lineaId, valor) {
  const linea = carrito.find(l => l.lineaId === lineaId);
  if (!linea) return;
  linea.cantidad = normalizarCantidad(valor);
  guardarYRenderizarCarrito();
}

// Productos con escalas: el precio por unidad sigue a la cantidad de la línea y al catálogo.
function repreciarCarrito() {
  carrito.forEach(l => {
    const prod = productos.find(p => p.id === l.id);
    if (prod && prod.escalasPrecio) l.precio = precioProducto(prod, l.seleccion, l.cantidad);
  });
}

function eliminarLinea(lineaId) {
  carrito = carrito.filter(l => l.lineaId !== lineaId);
  guardarYRenderizarCarrito();
}

// Lo que un producto requiere (por ejemplo, papel de regalo para el servicio de envoltorio): si ya no está en el carrito,
// se quita también el producto que lo necesitaba y se le explica al cliente.
let avisosRequisito = [];
function aplicarRequisitosDelCarrito() {
  const sobran = carrito.filter(l => {
    const prod = productos.find(p => p.id === l.id);
    return prod && prod.requiere && !carrito.some(x => x.id === prod.requiere);
  });
  if (sobran.length) {
    carrito = carrito.filter(l => !sobran.includes(l));
    [...new Set(sobran.map(l => l.nombre))].forEach(nombre => {
      const prod = productos.find(p => p.nombre === nombre);
      const necesita = (productos.find(p => p.id === (prod && prod.requiere)) || {}).nombre || "el producto que necesita";
      avisosRequisito.push(`Quitamos «${nombre}» de tu pedido porque necesita «${necesita}» y ya no está en tu pedido.`);
    });
  }
  document.querySelectorAll(".aviso-requisito").forEach(el => {
    const prod = productos.find(p => p.id === el.dataset.avisoDe);
    if (prod && carrito.some(l => l.id === prod.requiere)) el.hidden = true;
  });
}

function guardarYRenderizarCarrito() {
  aplicarStockAlCarrito();
  aplicarRequisitosDelCarrito();
  repreciarCarrito();
  guardarCarrito();
  renderizarCarrito();
}

// Costo del método de envío elegido. "Periferia" y "Retiro" son $0 en el sitio.
function costoEnvioActual() {
  const radio = document.querySelector('input[name="metodoEnvio"]:checked');
  if (!radio) return 0;
  if (radio.value === "estandar" && carritoTieneEnvioGratis()) return 0;   // envío gratis (producto con "envioGratis": por cantidad de fotos o siempre, como el calendario imantado)
  return Number(radio.dataset.costo);
}

// Con envío gratis por cantidad, la opción «Estándar» del carrito lo dice (y avisa por qué); si no, vuelve a su texto de siempre.
function actualizarEtiquetaEnvio() {
  const textoDe = radio => {
    const etiqueta = radio && radio.closest("label");
    const texto = etiqueta && [...etiqueta.childNodes].reverse().find(n => n.nodeType === 3);
    if (texto && !etiqueta.dataset.textoBase) etiqueta.dataset.textoBase = texto.textContent;
    return texto ? { etiqueta, texto } : null;
  };
  const hay = carrito.length > 0;
  const gratis = hay && carritoTieneEnvioGratis();
  const todoChile = hay && carritoTieneEnvioGratisTodoChile();
  const est = textoDe(document.querySelector('input[name="metodoEnvio"][value="estandar"]'));
  if (est) est.texto.textContent = gratis ? ` Estándar (1 a 3 días hábiles) — Gratis ${motivoEnvioGratis()}` : est.etiqueta.dataset.textoBase;
  // Con un producto de envío gratis a todo Chile, «Periferia / regiones» también dice que es gratis (si no, queda «por pagar»)
  const reg = textoDe(document.querySelector('input[name="metodoEnvio"][value="regiones"]'));
  if (reg) reg.texto.textContent = todoChile ? ` Periferia / regiones — Gratis ${motivoEnvioGratis()}` : reg.etiqueta.dataset.textoBase;
  const nota = document.querySelector(".envio-metodo .envio-nota");
  if (nota) {
    if (!nota.dataset.textoBase) nota.dataset.textoBase = nota.textContent;
    nota.textContent = todoChile
      ? "Tu pedido tiene envío gratis a todo Chile. Para periferia o regiones enviamos con Starken o Bluexpress, sin costo de transporte para ti."
      : nota.dataset.textoBase;
  }
}

// Describe el método de envío elegido para el mensaje de WhatsApp.
function envioDescripcionActual() {
  const radio = document.querySelector('input[name="metodoEnvio"]:checked');
  if (!radio) return "";
  if (radio.value === "retiro") {
    return "Retiro en domicilio — Psje Tirteo 2769, Maipú (gratis)";
  }
  if (radio.value === "regiones") {
    const transportista = document.getElementById("selectTransportista").value;
    return carritoTieneEnvioGratisTodoChile() ? `Periferia / regiones — ${transportista} (gratis ${motivoEnvioGratis()})` : `Periferia / regiones — ${transportista} (envío por pagar al recibir)`;
  }
  return carritoTieneEnvioGratis() ? `Estándar (Santiago), gratis ${motivoEnvioGratis()}` : "Estándar (Santiago)";
}

// Si el método elegido es "Retiro en domicilio".
function esRetiro() {
  const radio = document.querySelector('input[name="metodoEnvio"]:checked');
  return !!radio && radio.value === "retiro";
}

// Muestra el selector de transportista solo en "Periferia / regiones", muestra
// la dirección de retiro solo en "Retiro en domicilio", y oculta los campos
// de dirección de envío cuando se retira.
function actualizarSeccionEnvio() {
  const radio = document.querySelector('input[name="metodoEnvio"]:checked');
  document.getElementById("envioTransportista").classList.toggle("visible", !!radio && radio.value === "regiones");
  const retiro = esRetiro();
  document.getElementById("retiroInfo").classList.toggle("visible", retiro);
  document.querySelectorAll(".campo-direccion").forEach(campo => {
    campo.style.display = retiro ? "none" : "";
  });
}

document.querySelectorAll('input[name="metodoEnvio"]').forEach(radio => {
  radio.addEventListener("change", () => {
    actualizarSeccionEnvio();
    renderizarCarrito();
  });
});

const ICONO_LAPIZ = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>`;

// HTML de un producto del carrito: normal, o con el editor abierto si es el que se está editando.
function htmlLineaCarrito(l) {
  const prod = productos.find(p => p.id === l.id);
  const respaldo = prod ? imagenRespaldo(prod) : "imagenes/logo.png";

  if (prod && edicion && edicion.lineaId === l.lineaId) {
    return `
      <div class="cart-line editando" data-linea="${l.lineaId}">
        <img class="cart-line-thumb" src="${fotoDeLinea(prod, l, edicion.seleccion)}" data-respaldo="${respaldo}" alt="${l.nombre}" decoding="async">
        <div class="cart-line-info">
          <h4>${l.nombre}</h4>
          <span class="cart-line-estado">Editando</span>
          <span class="cart-line-cant">Cantidad: ${l.cantidad}</span>
        </div>
        <div class="cart-line-editor" data-editor="${l.lineaId}">
          ${opcionesHtmlDe(prod, edicion.seleccion, `data-edit="${l.lineaId}"`)}
          <div class="editor-precio"><span>Precio de cada producto</span><b data-editor-precio>${formatoCLP(precioProducto(prod, edicion.seleccion, l.cantidad))}</b></div>
          <div class="editor-acciones">
            <button type="button" class="btn-guardar" onclick="guardarEdicion()">Guardar cambios</button>
            <button type="button" class="btn-cancelar" onclick="cancelarEdicion()">Cancelar</button>
          </div>
        </div>
      </div>
    `;
  }

  const detalle = Object.entries(l.seleccion)
    .map(([k, v]) => `<li><b>${k}:</b> ${formatoValorSeleccion(v)}</li>`).join("");
  const puedeEditar = !!prod && prod.opciones.length > 0;
  return `
      <div class="cart-line" data-linea="${l.lineaId}">
        <img class="cart-line-thumb" src="${l.imagen || respaldo}" data-respaldo="${respaldo}" alt="${l.nombre}" decoding="async">
        <div class="cart-line-info">
          <div class="cart-line-top">
            <h4>${l.nombre}</h4>
            <div class="cart-line-acciones">
              ${puedeEditar ? `<button type="button" class="edit-line" onclick="editarLinea(${l.lineaId})" aria-label="Editar opciones de ${l.nombre}">${ICONO_LAPIZ}Editar</button>` : ""}
              <button class="remove-line" onclick="eliminarLinea(${l.lineaId})">Quitar</button>
            </div>
          </div>
          ${detalle ? `<ul class="cart-line-detalle">${detalle}</ul>` : ""}
          <div class="cart-line-bottom">
            <div class="qty">
              <button onclick="cambiarCantidad(${l.lineaId}, -1)" aria-label="Quitar una unidad">−</button>
              ${prod && prod.cantidadLibre
                ? `<input type="number" class="qty-input" data-cart-cantidad="${l.lineaId}" value="${l.cantidad}" min="1" max="${CANTIDAD_MAXIMA}" step="1" inputmode="numeric" aria-label="Cantidad de ${l.nombre}">`
                : `<span>${l.cantidad}</span>`}
              <button onclick="cambiarCantidad(${l.lineaId}, 1)" aria-label="Agregar una unidad"${l.cantidad >= topeDeLinea(l) ? ' disabled title="No quedan más unidades de este marco"' : ""}>+</button>
            </div>
            <div class="cart-line-precio">
              ${(d => d ? `<s class="precio-antes">${formatoCLP(d.antes)}</s>` : "")(precioAntesDeLinea(l))}<span${precioAntesDeLinea(l) ? ' class="con-descuento"' : ""}>${formatoCLP(l.precio * l.cantidad)}</span>
              ${l.cantidad > 1 ? `<small>${formatoCLP(l.precio)} c/u</small>` : ""}
            </div>
          </div>
          ${prod && prod.escalasPrecio && avisoEscalaSiguiente(prod, l.seleccion, l.cantidad) ? `<p class="cart-line-escala">${avisoEscalaSiguiente(prod, l.seleccion, l.cantidad)}</p>` : ""}
        </div>
      </div>
    `;
}

function renderizarCarrito() {
  const cont = document.getElementById("cartItems");

  // Si el cliente está editando, conserva lo que ya eligió aunque el carrito se
  // vuelva a dibujar (por ejemplo al cambiar el envío o la cantidad de otro producto).
  if (edicion) {
    const editorAbierto = cont.querySelector(".cart-line-editor");
    if (editorAbierto && editorAbierto.dataset.editor === String(edicion.lineaId)) {
      edicion.seleccion = leerSeleccionDeCard(editorAbierto);
    }
    if (!carrito.some(l => l.lineaId === edicion.lineaId)) edicion = null;
  }

  // Aviso de productos que se quitaron del carrito por no estar disponibles.
  const avisoEl = document.getElementById("cartAviso");
  const avisos = leerAvisosCarrito();
  const textosAviso = [];
  if (avisos.length === 1) textosAviso.push(`«${avisos[0]}» ya no está disponible por ahora, así que lo quitamos de tu pedido.`);
  else if (avisos.length > 1) textosAviso.push(`Estos productos ya no están disponibles por ahora y los quitamos de tu pedido: ${avisos.map(n => `«${n}»`).join(", ")}.`);
  textosAviso.push(...avisosRequisito, ...leerAvisosStock());
  avisoEl.hidden = textosAviso.length === 0;
  avisoEl.textContent = textosAviso.join(" ");

  const totalCantidad = carrito.reduce((s, l) => s + l.cantidad, 0);
  document.getElementById("cartCount").textContent = totalCantidad;
  document.getElementById("cartPedidoResumen").textContent =
    `${totalCantidad} ${totalCantidad === 1 ? "producto" : "productos"}`;

  if (!carrito.length) {
    cont.innerHTML = `<p class="cart-empty">Tu carrito está vacío.</p>`;
  } else {
    cont.innerHTML = carrito.map(htmlLineaCarrito).join("");
    if (edicion && hayStock) {   // el editor también marca los tamaños y colores agotados
      const editor = cont.querySelector(".cart-line-editor"), l = carrito.find(x => x.lineaId === edicion.lineaId), prodEd = l && productos.find(p => p.id === l.id);
      if (editor && prodEd) aplicarDisponibilidad(prodEd, editor);
    }
  }

  const subtotal = carrito.reduce((s, l) => s + l.precio * l.cantidad, 0);
  actualizarEtiquetaEnvio();
  const envio = carrito.length ? costoEnvioActual() : 0;
  const ahorro = carrito.reduce((s, l) => s + ((precioAntesDeLinea(l) || {}).ahorro || 0), 0);
  let ahorroEl = document.getElementById("cartAhorro");
  if (!ahorroEl) {   // se crea la primera vez que hace falta, debajo del total (así no hay que tocar el HTML de cada página)
    const totalEl = document.querySelector(".cart-foot .cart-total");
    if (totalEl) { ahorroEl = document.createElement("p"); ahorroEl.id = "cartAhorro"; ahorroEl.className = "cart-ahorro"; ahorroEl.hidden = true; totalEl.after(ahorroEl); }
  }
  if (ahorroEl) { ahorroEl.hidden = ahorro <= 0; ahorroEl.textContent = ahorro > 0 ? `Con tus descuentos ahorras ${formatoCLP(ahorro)}.` : ""; }
  document.getElementById("cartSubtotal").textContent = formatoCLP(subtotal);
  document.getElementById("cartEnvio").textContent = formatoCLP(envio);
  document.getElementById("cartTotal").textContent = formatoCLP(subtotal + envio);
  document.getElementById("checkoutBtn").disabled = carrito.length === 0;
  const btnFlow = document.getElementById("checkoutFlowBtn");
  if (btnFlow && btnFlow.getAttribute("aria-busy") !== "true") btnFlow.disabled = carrito.length === 0;
  actualizarStockDeTarjetas();
}

function abrirCarrito() {
  document.getElementById("cartPanel").classList.add("open");
  document.getElementById("overlay").classList.add("open");
  if (carrito.some(l => { const p = productos.find(x => x.id === l.id); return p && p.marco; })) refrescarStockVivo();   // el stock pudo cambiar mientras tenía la página abierta
}
function cerrarCarrito() {
  document.getElementById("cartPanel").classList.remove("open");
  document.getElementById("overlay").classList.remove("open");
  // Un cambio sin guardar no queda "a medias" al volver a abrir el carrito, y el
  // aviso de productos quitados se muestra una sola vez.
  const habiaAviso = leerAvisosCarrito().length > 0 || avisosRequisito.length > 0 || leerAvisosStock().length > 0;
  if (leerAvisosCarrito().length > 0) guardarAvisosCarrito([]);
  borrarAvisosStock();
  avisosRequisito = [];
  if (edicion || habiaAviso) { edicion = null; renderizarCarrito(); }
}

document.getElementById("cartToggle").addEventListener("click", abrirCarrito);
document.getElementById("cartClose").addEventListener("click", cerrarCarrito);
document.getElementById("overlay").addEventListener("click", cerrarCarrito);

// Arma el mensaje de WhatsApp con el resumen del pedido, el envío elegido
// y los datos del cliente (con la dirección de envío solo si no es retiro).
function mensajePedidoParaWhatsapp(numeroPedido) {
  const lineas = carrito.map(l =>
    `• ${l.cantidad} x ${l.nombre} (${Object.values(l.seleccion).map(formatoValorSeleccion).join(", ")}) — ${formatoCLP(l.precio * l.cantidad)}`
  ).join("\n");
  const subtotal = carrito.reduce((s, l) => s + l.precio * l.cantidad, 0);
  const envio = costoEnvioActual();
  const nota = document.getElementById("notaPedido").value.trim();
  const retiro = esRetiro();

  const datosEnvio = [
    `Nombre: ${document.getElementById("envioNombre").value.trim()}`,
    `RUT: ${document.getElementById("envioRut").value.trim()}`
  ];
  // Teléfono y correo son opcionales: se escriben solo si son distintos a los de quien nos escribe.
  const telefono = document.getElementById("envioTelefono").value.trim();
  if (telefono) datosEnvio.push(`Teléfono de contacto: ${telefono}`);
  const correo = document.getElementById("envioCorreo").value.trim();
  if (correo) datosEnvio.push(`Correo de contacto: ${correo}`);
  if (!retiro) {
    datosEnvio.push(
      `Ciudad: ${document.getElementById("envioCiudad").value.trim()}`,
      `Comuna: ${document.getElementById("envioComuna").value.trim()}`,
      `Dirección: ${document.getElementById("envioDireccion").value.trim()}`
    );
    const codigoPostal = document.getElementById("envioCodigoPostal").value.trim();
    if (codigoPostal) datosEnvio.push(`Código postal: ${codigoPostal}`);
  }

  const tituloDatos = retiro ? "Datos de quien retira:" : "Datos de envío:";
  // El número de pedido solo aparece cuando el pedido también queda anotado en el registro (ver registrarPedidoTransferencia).
  let mensaje = `Hola! Quiero confirmar mi pedido y enviar el comprobante de la transferencia:\n\n${numeroPedido ? `Número de pedido: #${numeroPedido}\n\n` : ""}${lineas}\n\nEnvío: ${envioDescripcionActual()} — ${formatoCLP(envio)}\nTotal: ${formatoCLP(subtotal + envio)}\n\n${tituloDatos}\n${datosEnvio.join("\n")}`;
  if (nota) mensaje += `\n\nNota: ${nota}`;
  return encodeURIComponent(mensaje);
}

// -- Pago por transferencia bancaria, derivado a WhatsApp --
document.getElementById("checkoutBtn").addEventListener("click", () => {
  // No se envía el pedido con un producto a medio editar: el cliente debe guardar o cancelar.
  if (edicion) {
    alert("Estás editando un producto del carrito. Presiona «Guardar cambios» (o «Cancelar») antes de enviar el comprobante.");
    const enEdicion = document.querySelector(".cart-line.editando");
    if (enEdicion) traerALaVista(enEdicion);
    return;
  }

  const camposObligatorios = [
    ["envioNombre", "el nombre"],
    ["envioRut", "el RUT"]
  ];
  if (!esRetiro()) {
    camposObligatorios.push(
      ["envioCiudad", "la ciudad"],
      ["envioComuna", "la comuna"],
      ["envioDireccion", "la dirección"]
    );
  }
  for (const [idCampo, etiqueta] of camposObligatorios) {
    const campo = document.getElementById(idCampo);
    if (!campo.value.trim()) {
      alert(`Completa ${etiqueta} antes de continuar.`);
      campo.focus();
      return;
    }
  }

  // Teléfono y correo: opcionales, pero si se escriben deben tener forma de teléfono y de correo.
  const campoTelefono = document.getElementById("envioTelefono"), campoCorreo = document.getElementById("envioCorreo");
  const telefono = campoTelefono.value.trim(), correo = campoCorreo.value.trim();
  const digitos = telefono.replace(/\D/g, "");
  if (telefono && (!/^[+\d\s().-]+$/.test(telefono) || digitos.length < 8 || digitos.length > 15)) {
    alert("Revisa el teléfono: escríbelo con números (por ejemplo +56 9 1234 5678) o déjalo en blanco si es el mismo desde el que nos escribes.");
    campoTelefono.focus();
    return;
  }
  if (correo && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(correo)) {
    alert("Revisa el correo: debe verse como nombre@ejemplo.cl, o déjalo en blanco si es el mismo con el que nos escribes.");
    campoCorreo.focus();
    return;
  }

  // Con el pago en línea encendido, el pedido también queda anotado como «esperando transferencia» (registro silencioso: si falla, WhatsApp se abre igual).
  const numeroPedido = registrarPedidoTransferencia();
  const urlWhatsapp = `https://wa.me/56920635715?text=${mensajePedidoParaWhatsapp(numeroPedido)}`;
  window.open(urlWhatsapp, "_blank");
  if (window.medirEvento) medirEvento("pedido_whatsapp");
});

// -- Pago con tarjeta (Flow) --
// Se enciende desde pago-config.js: modo "apagado" (no se ve nada: el carrito queda como siempre), "prueba" (el botón solo se ve si abres
// la tienda con ?probarflow=1; sirve para probar en el sandbox de Flow sin que lo vean los clientes) o "activo" (lo ven todos).
// El navegador NO decide el cobro: envía al Worker (/api/pagar) solo los productos, las opciones, las cantidades y los datos del cliente;
// el Worker calcula el total con su propia lista de precios y devuelve la dirección de pago de Flow. El carrito NO se vacía al irse a pagar:
// se vacía en gracias.html, solo cuando el pago quedó confirmado.
const FLOW_RUTA_PAGAR = "/api/pagar";
function flowEncendido() {
  const cfg = window.PAGO_CONFIG;
  const modo = cfg && (cfg.modo === "activo" || cfg.modo === "prueba") ? cfg.modo : "apagado";
  if (modo === "activo") return true;
  if (modo !== "prueba") return false;
  const q = new URLSearchParams(location.search).get("probarflow");
  try {
    if (q === "1") localStorage.setItem("probarFlow", "1");
    else if (q === "0") localStorage.removeItem("probarFlow");
    return localStorage.getItem("probarFlow") === "1";
  } catch (e) { return q === "1"; }
}
const FLOW_ENCENDIDO = flowEncendido();
const panelCarrito = document.getElementById("cartPanel");
const botonFlow = document.getElementById("checkoutFlowBtn");
const mensajePagoEl = document.getElementById("pagoError");

function formaPagoElegida() {
  const r = document.querySelector('input[name="formaPago"]:checked');
  return r ? r.value : "tarjeta";
}
function mostrarErrorPago(texto, campoId) {
  mensajePagoEl.textContent = texto || "";
  mensajePagoEl.hidden = !texto;
  if (texto && campoId) { const c = document.getElementById(campoId); if (c) c.focus(); }
}
function restablecerBotonFlow() {
  botonFlow.removeAttribute("aria-busy");
  botonFlow.textContent = "Pagar con tarjeta";
  botonFlow.disabled = carrito.length === 0;
}

// Muestra u oculta lo de la tarjeta y, con "Pagar con tarjeta", pide el correo y el teléfono (Flow envía el comprobante al correo).
function aplicarFormaPago() {
  if (!FLOW_ENCENDIDO) return;
  panelCarrito.classList.add("flow-activo");
  const tarjeta = formaPagoElegida() === "tarjeta";
  panelCarrito.classList.toggle("pago-tarjeta", tarjeta);
  const textos = {
    envioTelefono: ["Teléfono", "Teléfono"],
    envioCorreo: ["Correo (ahí te llega el comprobante)", "Correo"],
    envioRut: ["RUT (opcional)", "RUT (opcional)"]
  };
  Object.entries(textos).forEach(([id, [placeholder, etiqueta]]) => {
    const el = document.getElementById(id);
    if (!el.dataset.placeholderOriginal) { el.dataset.placeholderOriginal = el.placeholder; el.dataset.etiquetaOriginal = el.getAttribute("aria-label"); }
    el.placeholder = tarjeta ? placeholder : el.dataset.placeholderOriginal;
    el.setAttribute("aria-label", tarjeta ? etiqueta : el.dataset.etiquetaOriginal);
  });
  const ayuda = document.querySelector(".datos-envio-ayuda");
  if (ayuda) {
    if (!ayuda.dataset.textoOriginal) ayuda.dataset.textoOriginal = ayuda.textContent;
    ayuda.textContent = tarjeta ? "Para pagar con tarjeta necesitamos tu correo (Flow envía ahí el comprobante) y tu teléfono." : ayuda.dataset.textoOriginal;
  }
}
document.querySelectorAll('input[name="formaPago"]').forEach(r => r.addEventListener("change", () => { aplicarFormaPago(); mostrarErrorPago(""); }));

// Si cambió algún precio del catálogo desde que el cliente agregó el producto, se actualiza el carrito antes de cobrar.
function sincronizarPreciosConCatalogo() {
  let cambio = false;
  carrito.forEach(l => {
    const prod = productos.find(p => p.id === l.id);
    const nuevo = prod ? precioProducto(prod, l.seleccion, l.cantidad) : 0;
    if (nuevo > 0 && nuevo !== l.precio) { l.precio = nuevo; cambio = true; }
  });
  if (cambio) guardarYRenderizarCarrito();
  return cambio;
}

const CAMPO_DE_ERROR_FLOW = { cliente_nombre: "envioNombre", cliente_email: "envioCorreo", cliente_telefono: "envioTelefono", cliente_rut: "envioRut", cliente_ciudad: "envioCiudad", cliente_comuna: "envioComuna", cliente_direccion: "envioDireccion", cliente_codigoPostal: "envioCodigoPostal" };
function errorDePago(datos) {
  const c = datos && datos.error;
  if (c && CAMPO_DE_ERROR_FLOW[c]) return [datos.mensaje || "Revisa tus datos.", CAMPO_DE_ERROR_FLOW[c]];
  if (c === "sin_stock") return [datos.mensaje || "Uno de los marcos de tu pedido se agotó mientras comprabas. Recarga la página para ver el stock actualizado."];
  if (c === "precios_cambiaron") return ["Estamos actualizando los precios de la tienda. Intenta de nuevo en unos minutos o paga por transferencia (WhatsApp)."];
  if (["producto_no_disponible", "producto_invalido", "seleccion", "cantidad_invalida", "precio_invalido", "falta_requisito"].includes(c)) return ["Algo de tu pedido cambió: un producto ya no está disponible o sus opciones se modificaron. Revisa tu carrito (puedes editar o quitar productos) y vuelve a intentar."];
  if (["monto_minimo", "monto_maximo", "demasiadas_lineas", "carrito_vacio"].includes(c)) return [datos.mensaje];
  return ["No pudimos iniciar el pago. Intenta de nuevo en unos minutos o paga por transferencia (WhatsApp)."];
}

async function pagarConTarjeta() {
  if (botonFlow.getAttribute("aria-busy") === "true" || !carrito.length) return;
  mostrarErrorPago("");
  // No se cobra un producto a medio editar: el cliente debe guardar o cancelar.
  if (edicion) {
    mostrarErrorPago("Estás editando un producto del carrito. Presiona «Guardar cambios» (o «Cancelar») antes de pagar.");
    const enEdicion = document.querySelector(".cart-line.editando");
    if (enEdicion) traerALaVista(enEdicion);
    return;
  }
  // Antes de cobrar se pregunta al Worker cuánto queda de verdad (otra persona pudo comprar mientras tanto).
  botonFlow.setAttribute("aria-busy", "true");
  let ajustadoEnVivo = false;
  try { ajustadoEnVivo = await refrescarStockVivo(0); } finally { botonFlow.removeAttribute("aria-busy"); }
  if (ajustadoEnVivo || aplicarStockAlCarrito()) {
    guardarYRenderizarCarrito();
    mostrarErrorPago("Ajustamos tu pedido al stock que queda (el aviso está arriba de tus productos). Revisa el total y vuelve a presionar «Pagar con tarjeta».");
    return;
  }
  if (sincronizarPreciosConCatalogo()) {
    mostrarErrorPago("Actualizamos los precios de tu carrito. Revisa el total y vuelve a presionar «Pagar con tarjeta».");
    return;
  }
  const valor = id => document.getElementById(id).value.trim();
  const retiro = esRetiro();
  const pedir = [["envioNombre", "Escribe tu nombre completo."]];
  if (!retiro) pedir.push(["envioCiudad", "Escribe la ciudad."], ["envioComuna", "Escribe la comuna."], ["envioDireccion", "Escribe la dirección."]);
  for (const [id, mensaje] of pedir) if (!valor(id)) return mostrarErrorPago(mensaje, id);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(valor("envioCorreo"))) return mostrarErrorPago("Escribe tu correo (por ejemplo nombre@ejemplo.cl): Flow te envía ahí el comprobante.", "envioCorreo");
  const digitos = valor("envioTelefono").replace(/\D/g, "");
  if (!/^[+\d\s().-]+$/.test(valor("envioTelefono")) || digitos.length < 8 || digitos.length > 15) return mostrarErrorPago("Escribe tu teléfono con números (por ejemplo +56 9 1234 5678).", "envioTelefono");
  if (valor("envioRut") && !/^[0-9kK.\-]{3,14}$/.test(valor("envioRut"))) return mostrarErrorPago("Revisa el RUT (por ejemplo 12.345.678-5) o déjalo en blanco.", "envioRut");

  const radio = document.querySelector('input[name="metodoEnvio"]:checked');
  const subtotal = carrito.reduce((s, l) => s + l.precio * l.cantidad, 0);
  const total = subtotal + costoEnvioActual();
  const cuerpo = {
    items: carrito.map(l => ({ id: l.id, cantidad: l.cantidad, seleccion: l.seleccion })),
    envio: { metodo: radio ? radio.value : "estandar", transportista: document.getElementById("selectTransportista").value },
    cliente: { nombre: valor("envioNombre"), email: valor("envioCorreo"), telefono: valor("envioTelefono"), rut: valor("envioRut"), ciudad: valor("envioCiudad"), comuna: valor("envioComuna"), direccion: valor("envioDireccion"), codigoPostal: valor("envioCodigoPostal") },
    nota: valor("notaPedido"),
    totalMostrado: total,
    ordenesPrevias: pedidosPropiosRecientes()   // el Worker no cuenta en contra lo que esta misma persona ya apartó con un intento anterior
  };

  botonFlow.setAttribute("aria-busy", "true");
  botonFlow.disabled = true;
  botonFlow.textContent = "Conectando con Flow…";
  const control = new AbortController();
  const reloj = setTimeout(() => control.abort(), 25000);
  try {
    const r = await fetch(FLOW_RUTA_PAGAR, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(cuerpo), signal: control.signal, credentials: "omit", cache: "no-store" });
    let datos = null;
    try { datos = await r.json(); } catch (e) { /* respuesta que no es JSON: se trata como error */ }
    if (r.ok && datos && datos.ok && typeof datos.url === "string" && /^https:\/\/([a-z0-9-]+\.)*flow\.cl\//i.test(datos.url)) {
      // Lo que se muestra en gracias.html (sin dirección ni teléfono). El carrito queda intacto hasta que el pago se confirme.
      try {
        localStorage.setItem("ultimoPedidoFlow", JSON.stringify({
          pedido: datos.pedido, total: datos.total, fecha: new Date().toISOString(), envio: envioDescripcionActual(), correo: cuerpo.cliente.email,
          items: carrito.map(l => ({ id: l.id, nombre: l.nombre, cantidad: l.cantidad, detalle: Object.values(l.seleccion).map(formatoValorSeleccion).join(", "), total: l.precio * l.cantidad }))
        }));
      } catch (e) { /* sin almacenamiento: gracias.html igual muestra el número de pedido que llega en la dirección */ }
      location.assign(datos.url);
      return;   // el botón sigue ocupado hasta que se abre Flow
    }
    const [texto, campo] = errorDePago(datos);
    mostrarErrorPago(texto, campo);
    if (datos && datos.error === "sin_stock") refrescarStockVivo(0);   // ajusta el carrito a lo que queda y lo explica en el aviso
  } catch (e) {
    mostrarErrorPago(e && e.name === "AbortError" ? "Flow tardó demasiado en responder. Intenta de nuevo en unos segundos." : "No pudimos conectar con el pago. Revisa tu conexión e intenta de nuevo, o paga por transferencia (WhatsApp).");
  } finally { clearTimeout(reloj); }
  restablecerBotonFlow();
}
botonFlow.addEventListener("click", pagarConTarjeta);
// Al volver con la flecha "atrás" desde Flow el navegador puede mostrar esta página tal como estaba: el botón vuelve a estar disponible.
window.addEventListener("pageshow", e => { if (e.persisted) restablecerBotonFlow(); });
aplicarFormaPago();

// -- Pedidos por transferencia (WhatsApp): quedan anotados como «esperando transferencia» --
// Solo cuando el pago en línea está encendido (el mismo interruptor de pago-config.js). El registro es silencioso y no bloquea nada: si falla,
// el mensaje de WhatsApp sale igual. El número del pedido lo crea la web (W + fecha + 5 caracteres) y se repite si la persona vuelve a
// presionar el botón con el mismo carrito, así no se duplica. El Worker recalcula el total con sus precios y no guarda el RUT.
const FLOW_RUTA_TRANSFERENCIA = "/api/pedido-whatsapp";
function numeroPedidoTransferencia() {
  const hoy = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Santiago", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date()).split("-");
  const letras = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
  const azar = new Uint8Array(5);
  if (window.crypto && crypto.getRandomValues) crypto.getRandomValues(azar); else for (let i = 0; i < 5; i++) azar[i] = Math.floor(Math.random() * 256);
  return `W${hoy[0].slice(2)}${hoy[1]}${hoy[2]}-${[...azar].map(b => letras[b % letras.length]).join("")}`;
}
function registrarPedidoTransferencia() {
  if (!FLOW_ENCENDIDO) return "";
  try {
    const radio = document.querySelector('input[name="metodoEnvio"]:checked');
    const metodo = radio ? radio.value : "estandar";
    const items = carrito.map(l => ({ id: l.id, cantidad: l.cantidad, seleccion: l.seleccion }));
    const firma = JSON.stringify([items, metodo]);
    const nuevo = numeroPedidoTransferencia();
    let numero = "";
    try {
      const g = JSON.parse(localStorage.getItem("ultimoPedidoTransferencia") || "null");
      if (g && g.firma === firma && /^W\d{6}-[A-Z0-9]{5}$/.test(g.numero) && g.numero.slice(1, 7) === nuevo.slice(1, 7)) numero = g.numero;
    } catch (e) { /* sin almacenamiento: se crea un número nuevo */ }
    if (!numero) {
      numero = nuevo;
      try { localStorage.setItem("ultimoPedidoTransferencia", JSON.stringify({ firma, numero })); } catch (e) { /* sin almacenamiento */ }
    }
    const valor = id => document.getElementById(id).value.trim();
    const total = carrito.reduce((s, l) => s + l.precio * l.cantidad, 0) + costoEnvioActual();
    const cuerpo = {
      pedido: numero, items,
      envio: { metodo, transportista: document.getElementById("selectTransportista").value },
      cliente: { nombre: valor("envioNombre"), telefono: valor("envioTelefono"), email: valor("envioCorreo"), ciudad: valor("envioCiudad"), comuna: valor("envioComuna"), direccion: valor("envioDireccion"), codigoPostal: valor("envioCodigoPostal") },
      nota: valor("notaPedido"), totalMostrado: total,
      ordenesPrevias: pedidosPropiosRecientes().filter(o => o !== numero)
    };
    fetch(FLOW_RUTA_TRANSFERENCIA, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(cuerpo), keepalive: true, credentials: "omit", cache: "no-store" }).catch(() => {});
    return numero;
  } catch (e) { return ""; }
}

// -- Buscador: filtra las tarjetas del catálogo por nombre o descripción --
const btnBuscar = document.getElementById("btnBuscar");
const searchBar = document.getElementById("searchBar");
const inputBuscar = document.getElementById("inputBuscar");
const searchEmptyMsg = document.getElementById("searchEmptyMsg");

btnBuscar.addEventListener("click", () => {
  const abierto = searchBar.classList.toggle("open");
  btnBuscar.setAttribute("aria-expanded", abierto ? "true" : "false");
  if (abierto) {
    inputBuscar.focus();
  } else {
    inputBuscar.value = "";
    filtrarCatalogoPorBusqueda("");
  }
});

inputBuscar.addEventListener("input", () => {
  filtrarCatalogoPorBusqueda(inputBuscar.value);
});

// En el inicio y en las portadas no hay tarjetas de producto que filtrar: la búsqueda recorre todo el catálogo disponible y muestra
// una lista de resultados (foto, nombre y "Desde") que lleva a la página de cada producto. Sin texto, vuelve a verse la portada normal.
function buscarEnTodoElCatalogo(termino) {
  const busqueda = normalizarTexto(termino);
  let cont = document.getElementById("resultadosBusqueda");
  if (!cont) {
    cont = document.createElement("section");
    cont.id = "resultadosBusqueda";
    cont.className = "resultados-busqueda";
    cont.style.display = "none";
    cont.addEventListener("click", e => {
      // Un resultado que lleva a un lugar de esta misma página (como #imanes): se cierra la búsqueda para que ese lugar quede a la vista.
      const enlace = e.target.closest("a");
      const destino = enlace && new URL(enlace.getAttribute("href"), document.baseURI);
      if (destino && destino.hash && destino.pathname === location.pathname) {
        inputBuscar.value = "";
        buscarEnTodoElCatalogo("");
      }
    });
    catalogoEl.prepend(cont);
  }
  [...catalogoEl.children].forEach(el => { if (el !== cont) el.style.display = busqueda ? "none" : ""; });
  // Cada palabra escrita debe aparecer en el nombre, la descripción o la categoría ("cuadro navideño" encuentra "Cuadro personalizado navideño").
  const palabras = busqueda.split(" ").filter(Boolean);
  const resultados = busqueda
    ? productos.filter(p => { const texto = normalizarTexto(`${p.nombre} ${p.descripcion} ${p.categoria}`); return palabras.every(w => texto.includes(w)); })
    : [];
  cont.style.display = busqueda && resultados.length ? "" : "none";
  cont.innerHTML = resultados.length
    ? `<div class="wrap"><h2>Resultados</h2><div class="resultados-lista">${resultados.map(p => {
        const ficha = typeof PAGINAS_DE_PRODUCTO !== "undefined" && PAGINAS_DE_PRODUCTO[p.id];
        const destino = hrefDeTarjeta(ficha || enlaceDeCategoria(p.categoria));
        const foto = listaImagenesProducto(p, valoresPorDefecto(p), { priorizarPortada: true })[0];
        return `<a class="resultado-busqueda" href="${destino}"><img src="${foto}" data-respaldo="${imagenRespaldo(p)}" alt="" loading="lazy" decoding="async"><span class="resultado-texto"><strong>${p.nombre}</strong>${etiquetaDesde([p])}</span></a>`;
      }).join("")}</div></div>`
    : "";
  searchEmptyMsg.classList.toggle("visible", busqueda !== "" && !resultados.length);
}

function filtrarCatalogoPorBusqueda(termino) {
  if (esPortadaDeTarjetas) return buscarEnTodoElCatalogo(termino);
  const busqueda = termino.trim().toLowerCase();
  // Igual que en la portada: cada palabra escrita debe estar en el nombre o la descripción, sin importar tildes ni el orden
  // ("papel de regalo de stitch" encuentra el papel de regalo aunque la descripción diga "Papel de regalo con diseños de ... Stitch ...").
  const palabras = normalizarTexto(termino).split(" ").filter(Boolean);
  let hayResultados = !busqueda;

  document.querySelectorAll("section.categoria").forEach(seccion => {
    let seccionTieneCoincidencia = false;
    seccion.querySelectorAll(".card").forEach(card => {
      const nombre = card.querySelector(".card-body h3")?.textContent || "";
      const desc = card.querySelector(".card-body .desc")?.textContent ?? (productos.find(p => p.id === card.dataset.cardId)?.descripcion || "");
      const texto = normalizarTexto(`${nombre} ${desc}`);
      const coincide = !busqueda || palabras.every(w => texto.includes(w));
      card.style.display = coincide ? "" : "none";
      if (coincide) seccionTieneCoincidencia = true;
    });
    seccion.style.display = seccionTieneCoincidencia ? "" : "none";
    if (seccionTieneCoincidencia) hayResultados = true;
  });

  searchEmptyMsg.classList.toggle("visible", busqueda !== "" && !hayResultados);
}

// -- Revisión de productos ocultos: solo aparece si abres la tienda con ?ocultos --
if (new URLSearchParams(location.search).has("ocultos")) {
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const dosDigitos = n => String(n).padStart(2, "0");
  const fechaTexto = f => `${dosDigitos(f.getDate())}-${dosDigitos(f.getMonth() + 1)}-${f.getFullYear()}`;
  const filas = REGLAS_OCULTOS.map(r => {
    const n = TODOS_LOS_PRODUCTOS.filter(p => reglaCoincide(r, p)).length;
    let estado;
    if (n === 0) estado = "⚠ No coincide con ningún producto: revisa cómo lo escribiste.";
    else if (!reglaVigente(r)) estado = `Ya llegó la fecha de regreso (${fechaTexto(r.vuelve)}): se está mostrando. Puedes borrar esta línea.`;
    else if (r.vuelve) estado = `Oculto hasta que llegue el ${fechaTexto(r.vuelve)}; ese día reaparece solo.`;
    else estado = "Oculto hasta que borres la línea.";
    if (r.fechaNoEntendida) estado += " ⚠ No entendí la fecha (escríbela así: | vuelve 15-12-2026); por ahora queda oculto hasta que borres la línea.";
    return `<li><b>${esc(r.linea)}</b> — ${n} ${n === 1 ? "producto" : "productos"}. ${estado}</li>`;
  }).join("");
  document.body.insertAdjacentHTML("afterbegin", `
    <div class="aviso-ocultos" role="status">
      <strong>Revisión de productos ocultos</strong>
      <span>(solo lo ves tú, porque abriste la tienda con ?ocultos)</span>
      ${REGLAS_OCULTOS.length ? `<ul>${filas}</ul>` : `<p>La lista está vacía: se muestran todos los productos.</p>`}
      ${productosSinOcultos.length > productos.length ? `<p>Estos productos no se muestran porque necesitan otro que está oculto: ${productosSinOcultos.filter(p => !productos.includes(p)).map(p => esc(p.nombre)).join(", ")}.</p>` : ""}
      <p>Se muestran ${productos.length} de ${TODOS_LOS_PRODUCTOS.length} productos.</p>
    </div>
  `);
}

actualizarSeccionEnvio();
aplicarStockAlCarrito();
aplicarRequisitosDelCarrito();
guardarCarrito();
repreciarCarrito();
renderizarCarrito();
// Stock en vivo: solo en las páginas con cuadros (o con cuadros en el carrito). Mientras llega la respuesta se usa la lista de ocultos.js.
if (hayStock && usaStockEnEstaPagina()) refrescarStockVivo(0);
document.addEventListener("visibilitychange", () => { if (!document.hidden && hayStock && usaStockEnEstaPagina()) refrescarStockVivo(); });

// "Volver a mi carrito" (pago-fallido.html) llega con ?carrito=1: se abre el carrito tal como lo dejó el cliente.
if (new URLSearchParams(location.search).get("carrito") === "1") {
  abrirCarrito();
  try { const q = new URLSearchParams(location.search); q.delete("carrito"); history.replaceState(null, "", location.pathname + (q.toString() ? "?" + q : "") + location.hash); } catch (e) { /* no importa */ }
}
