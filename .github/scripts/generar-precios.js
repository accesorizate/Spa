// Genera precios.json: la lista de productos y precios que usa el Worker de pagos (worker-flow.js) para calcular el total.
// Sale de catalogo.js y ocultos.js (los mismos archivos que lee la tienda), así el Worker y la web nunca discrepan.
// Uso: node generar-precios.js <carpeta del sitio>      (construir.js lo llama solo al armar el sitio)
// Es un solo archivo, sin dependencias: sirve igual en el computador y en la automatización de GitHub (.github/scripts/).
const fs = require("fs"), path = require("path"), crypto = require("crypto");

// Lee catalogo.js y ocultos.js tal como los lee la tienda.
function leerArchivos(dir) {
  const src = fs.readFileSync(path.join(dir, "catalogo.js"), "utf8");
  const T = new Function(src + "\n;return TODOS_LOS_PRODUCTOS;")();
  let O = ""; try { O = fs.readFileSync(path.join(dir, "ocultos.js"), "utf8"); } catch (_) {}
  return { T, O, src };
}

const norm = s => String(s ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/\s+/g, " ").trim();
// Igual que leerFecha de tienda.js: "15-12-2026", "15/12/2026" o "2026-12-15" -> "2026-12-15"; null si no se entiende.
function fechaISO(texto) {
  const m = /^(\d{1,4})[-/.](\d{1,2})[-/.](\d{1,4})$/.exec(String(texto).trim());
  if (!m) return null;
  const [a, mes, d] = m[1].length === 4 ? [+m[1], +m[2], +m[3]] : [+m[3], +m[2], +m[1]];
  const f = new Date(a, mes - 1, d);
  if (!(f.getFullYear() === a && f.getMonth() === mes - 1 && f.getDate() === d)) return null;
  return `${String(a).padStart(4, "0")}-${String(mes).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}
// Igual que leerReglasOcultos de tienda.js.
function reglasOcultos(texto) {
  return String(texto || "").split("\n").map(l => l.trim()).filter(l => l && !l.startsWith("#")).map(linea => {
    const partes = linea.split("|");
    let nombre = partes[0].trim();
    const esCategoria = /^categor[ií]a\s*:/i.test(nombre);
    if (esCategoria) nombre = nombre.replace(/^categor[ií]a\s*:/i, "").trim();
    const resto = partes.slice(1).join("|").trim();
    const vuelve = resto ? fechaISO(resto.replace(/^(vuelve|hasta)\s+(el\s+)?/i, "")) : null;
    return { clave: norm(nombre), esCategoria, vuelve };
  });
}
// Igual que leerStockMarcos de tienda.js: líneas «30x40 Negro: 2» de STOCK_MARCOS (ocultos.js) -> { "30x40 negro": 2 }.
function leerStockMarcos(texto) {
  const stock = {}, invalidas = [];
  String(texto || "").split("\n").map(l => l.trim()).filter(l => l && !l.startsWith("#") && !l.startsWith("//")).forEach(linea => {
    const m = /^(.+?)\s*[:=]\s*(\d+)\s*(?:u|un|unid\.?|unidades?)?\s*$/i.exec(linea) || /^(.+?)\s+(\d+)\s*(?:u|un|unid\.?|unidades?)?\s*$/i.exec(linea);
    if (!m) { invalidas.push(linea); return; }
    stock[norm(m[1])] = parseInt(m[2], 10);
  });
  return { stock, invalidas };
}
const coincide = (r, p) => !!r.clave && (r.esCategoria ? norm(p.categoria) === r.clave : norm(p.id) === r.clave || norm(p.nombre) === r.clave);

module.exports = function generarPrecios(sitio) {
  const { T, O, src } = leerArchivos(sitio);
  // ocultos.js define PRODUCTOS_OCULTOS (texto); se lee igual que lo hace la tienda.
  let texto = ""; try { texto = new Function(O + "\n;return typeof PRODUCTOS_OCULTOS === 'string' ? PRODUCTOS_OCULTOS : '';")(); } catch (_) {}
  const reglas = reglasOcultos(texto);
  // ocultos.js también puede definir STOCK_MARCOS (unidades por marco de los cuadros); el Worker lo usa para no cobrar lo que no hay.
  let textoStock = ""; try { textoStock = new Function(O + "\n;return typeof STOCK_MARCOS === 'string' ? STOCK_MARCOS : '';")(); } catch (_) {}
  const { stock, invalidas } = leerStockMarcos(textoStock);
  invalidas.forEach(l => console.warn(`[Stock de marcos] No entiendo la línea "${l}" de ocultos.js. Se escribe así:  30x40 Negro: 2`));
  const html = fs.readFileSync(path.join(sitio, "index.html"), "utf8");
  const envio = {};
  for (const m of html.matchAll(/name="metodoEnvio"\s+value="(\w+)"\s+data-costo="(\d+)"/g)) envio[m[1]] = +m[2];
  if (!("estandar" in envio) || !("regiones" in envio) || !("retiro" in envio)) throw new Error("No encuentro los 3 métodos de envío en index.html");

  const productos = {};
  for (const p of T) {
    // Oculto "hasta" una fecha (el día de regreso ya se muestra) o "siempre" (sin fecha: hasta que se borre la línea).
    let ocultoHasta = null;
    for (const r of reglas) if (coincide(r, p)) {
      const h = r.vuelve || "9999-12-31";
      if (!ocultoHasta || h > ocultoHasta) ocultoHasta = h;
    }
    const o = {
      nombre: p.nombre, categoria: p.categoria,
      opciones: p.opciones.map(x => { const c = { nombre: x.nombre }; for (const k of ["valores", "dependeDe", "valoresPorPadre", "multiplePorCantidad"]) if (x[k] !== undefined) c[k] = x[k]; return c; }),
    };
    for (const k of ["escalasPrecio", "combinacionPrecio", "preciosPorCombinacion", "grupoPrecio", "precios", "precioBase", "requiere", "cantidadLibre", "envioGratis", "marco"]) if (p[k] !== undefined) o[k] = p[k];
    // Sin precio (se cotiza por WhatsApp) o "próximamente": no se pueden pagar en línea.
    if (p.sinPrecio || p.proximamente || p.accionPersonalizada) o.noComprable = true;
    if (ocultoHasta) o.ocultoHasta = ocultoHasta;
    productos[p.id] = o;
  }
  const huella = crypto.createHash("sha256").update(src + "\u0001" + O + "\u0001" + JSON.stringify(envio)).digest("hex").slice(0, 12);
  const generado = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Santiago", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
  return { version: 1, generado, huella, envio, stock, productos };
};
if (require.main === module) {
  const sitio = path.resolve(process.argv[2] || "/home/claude/sitio");
  const j = module.exports(sitio);
  fs.writeFileSync(path.join(sitio, "precios.json"), JSON.stringify(j));
  console.log("precios.json:", Object.keys(j.productos).length, "productos,", fs.statSync(path.join(sitio, "precios.json")).size, "bytes; envío", JSON.stringify(j.envio));
}
