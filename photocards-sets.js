// Páginas de un artista o grupo de photocards (/photocards-cantantes/lana-del-rey/, /photocards-cantantes/taylor-swift/, /photocards-kpop/bts/…).
// Cada página dibuja un bloque por set (título H2, foto, precio y botones para agregar el set completo o una suelta) del MISMO producto del artista
// de catalogo.js (por ejemplo «photocards-taylor-swift»). Aquí no hay productos ni precios escritos: el código, los sets, los formatos, los números
// y los precios salen de catalogo.js, y lo que se agrega al carrito es lo mismo que agregaría la tarjeta de /photocards-cantantes/ con esas opciones.
// Se carga después de tienda.js (ver ARCHIVOS_TIENDA en cada página) y usa sus funciones: precioProducto, precioAntesDe, listaImagenesProducto, etc.
// La página trae escrita una copia de los bloques dentro de <div data-sets> (para Google y para quien no tenga JavaScript); aquí se reemplaza.
// Un set con dos reversos (en catalogo.js, «Arirang (reverso 1)» y «Arirang (reverso 2)» son dos valores del selector Set) se muestra como UN solo bloque,
// con un selector de reverso y las fotos del set y de los reversos; cada botón agrega el valor de Set que quedó elegido.
//   window.CONFIG_SETS = { producto: "photocards-taylor-swift", artista: "Taylor Swift" }
(function () {
  var cfg = window.CONFIG_SETS;
  var cont = document.querySelector("[data-sets]");
  if (!cfg || !cont || typeof productos === "undefined") return;

  var prod = productos.find(function (p) { return p.id === cfg.producto; });
  var saltos = document.querySelector("[data-saltos]");

  function esc(s) { return String(s).replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;"); }
  function slug(s) { return String(s).toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, ""); }

  // Producto escondido (ocultos.js) o sin sets: no hay nada que mostrar; se quitan los bloques escritos y los botones de salto.
  if (!prod) {
    cont.innerHTML = '<section class="categoria"><div class="wrap"><p class="sin-productos">Por ahora no tenemos estas photocards disponibles. <a href="/photocards-cantantes/">Ver photocards de cantantes</a>.</p></div></section>';
    if (saltos) saltos.remove();
    return;
  }

  var opSet = prod.opciones.find(function (o) { return o.nombre === "Set"; });
  var opFormato = prod.opciones.find(function (o) { return o.nombre === "Formato"; });
  var opNumero = prod.opciones.find(function (o) { return o.nombre === "Número"; });

  // Las opciones de un set, tal como las elegiría la tarjeta: «Set completo» (número «Todas») o «Suelta» (con el número elegido).
  function formatosDe(set) {
    var lista = opFormato.valoresPorPadre[set];
    var completo = lista.find(function (f) { var n = opNumero.valoresPorPadre[f]; return n.length === 1 && n[0] === "Todas"; });
    return { completo: completo, suelta: lista.find(function (f) { return f !== completo; }) };
  }
  function seleccionDe(set, tipo, numero) {
    var f = formatosDe(set), formato = tipo === "suelta" ? f.suelta : f.completo, numeros = opNumero.valoresPorPadre[formato];
    return { "Set": set, "Formato": formato, "Número": numeros.indexOf(numero) >= 0 ? numero : numeros[0] };
  }

  // Los valores de Set agrupados por set: «Arirang (reverso 1)» y «Arirang (reverso 2)» son el set «Arirang» con dos reversos.
  var sets = [];
  opSet.valores.forEach(function (valor) {
    var m = /^(.*) \((reverso \d+)\)$/i.exec(valor), nombre = m ? m[1] : valor;
    var set = sets.find(function (x) { return x.nombre === nombre; });
    if (!set) { set = { nombre: nombre, valores: [] }; sets.push(set); }
    set.valores.push({ valor: valor, etiqueta: m ? m[2].charAt(0).toUpperCase() + m[2].slice(1) : "" });
  });

  function bloque(grupo, indice) {
    var set = grupo.valores[0].valor, nombreSet = grupo.nombre, conReverso = grupo.valores.length > 1;
    var comp = seleccionDe(set, "completo"), suelta = seleccionDe(set, "suelta");
    var numeros = opNumero.valoresPorPadre[suelta["Formato"]];
    var id = slug(nombreSet), d = precioAntesDe(prod, comp);
    var foto = listaImagenesProducto(prod, comp)[0] || imagenRespaldo(prod);
    var galeria = (prod.galeriaPorOpcion && prod.galeriaPorOpcion.listas && prod.galeriaPorOpcion.listas[set]) || [];
    var reversos = conReverso ? galeria.find(function (f) { return /-reversos\.webp$/.test(f); }) : null;   // foto «Elige tu reverso» del catálogo
    var alt = (prod.galeriaPorOpcion && prod.galeriaPorOpcion.alts && prod.galeriaPorOpcion.alts[set]) || (prod.nombre + " " + set);
    var carga = indice === 0 ? 'loading="eager" fetchpriority="high"' : 'loading="lazy"';
    var precio = '<p class="precio-grande"><span class="precio-wrap"><span class="price' + (d ? " con-descuento" : "") + '">' + formatoCLP(precioProducto(prod, comp)) + "</span>" +
      (d ? '<s class="precio-antes">' + formatoCLP(d.antes) + '</s><span class="descuento-etiqueta">−' + formatoPorcentaje(d.pct) + "</span>" : "") + "</span></p>";
    return '<section class="categoria set-seccion" id="' + esc(id) + '"><div class="wrap">' +
      "<h2>" + esc(cfg.artista + " " + nombreSet) + "</h2>" +
      '<p class="seccion-texto">Set de ' + numeros.length + " photocards de " + esc(cfg.artista) + " " + esc(nombreSet) + ", impresas por ambos lados. Llévate el set completo o elige una suelta a " + formatoCLP(precioProducto(prod, suelta)) + ".</p>" +
      '<article class="set-bloque" data-set-de="' + esc(prod.id) + '" data-set="' + esc(nombreSet) + '">' +
        '<div class="set-fotos"><figure class="set-foto"><img src="' + esc(foto) + '" data-respaldo="' + esc(imagenRespaldo(prod)) + '" alt="' + esc(alt) + '" width="1000" height="1000" ' + carga + ' decoding="async"></figure>' +
          (reversos ? '<figure class="set-foto"><img src="' + esc(reversos) + '" data-respaldo="' + esc(imagenRespaldo(prod)) + '" alt="Reversos del set ' + esc(cfg.artista + " " + nombreSet) + ': ' + grupo.valores.map(function (x) { return x.etiqueta; }).join(" y ") + '" width="1000" height="1000" loading="lazy" decoding="async"></figure>' : "") + "</div>" +
        '<div class="set-datos">' +
          "<h3>" + esc(comp["Formato"]) + "</h3>" + precio +
          '<p class="set-nota">Incluye todas las photocards del set, con su reverso.</p>' +
          (conReverso ? '<div class="opcion"><label for="rev-' + esc(id) + '">Reverso (el frente es el mismo con cualquiera de los dos)</label><select id="rev-' + esc(id) + '" data-set-reverso aria-label="Reverso de ' + esc(nombreSet) + '">' +
            grupo.valores.map(function (x) { return '<option value="' + esc(x.valor) + '">' + esc(x.etiqueta) + "</option>"; }).join("") + "</select></div>" : "") +
          '<button type="button" class="add-btn" data-set-agregar="completo">Agregar set completo</button>' +
          '<div class="set-suelta"><h3>O una photocard suelta · ' + formatoCLP(precioProducto(prod, suelta)) + "</h3>" +
            '<div class="opcion"><label for="num-' + esc(id) + '">Número (el que aparece en la foto del set)</label>' +
            '<select id="num-' + esc(id) + '" data-set-numero aria-label="Número de la photocard suelta de ' + esc(nombreSet) + '">' +
              numeros.map(function (n) { return '<option value="' + esc(n) + '">' + esc(n) + "</option>"; }).join("") +
            "</select></div>" +
            '<button type="button" class="add-btn add-btn-suelta" data-set-agregar="suelta">Agregar suelta</button>' +
          "</div>" +
        "</div>" +
      "</article></div></section>";
  }

  cont.innerHTML = sets.map(bloque).join("");

  // Botones de salto a cada set: si un set ya no existe en el catálogo, su botón se quita.
  if (saltos) {
    saltos.querySelectorAll("a").forEach(function (a) { var id = (a.hash || "").slice(1); if (id && !document.getElementById(id)) a.remove(); });
    if (!saltos.querySelector("a")) saltos.remove();
  }

  // Agregar al carrito: igual que «Agregar» de la tarjeta (mismo producto, mismas opciones, mismo precio, una unidad).
  // El Worker de pagos vuelve a calcular el precio con el catálogo; lo que se muestra aquí es solo una vista.
  cont.addEventListener("click", function (e) {
    var boton = e.target.closest("[data-set-agregar]");
    if (!boton) return;
    var card = boton.closest("[data-set]");
    var tipo = boton.getAttribute("data-set-agregar");
    var sel = card.querySelector("select[data-set-numero]");
    var rev = card.querySelector("select[data-set-reverso]");   // set con dos reversos: el valor de Set es el del reverso elegido
    var seleccion = seleccionDe(rev ? rev.value : card.getAttribute("data-set"), tipo, tipo === "suelta" && sel ? sel.value : "Todas");
    var precio = precioProducto(prod, seleccion);
    var imagen = listaImagenesProducto(prod, seleccion)[0] || imagenRespaldo(prod);
    var lineaId = Date.now() + Math.random();
    carrito.push({ lineaId: lineaId, id: prod.id, nombre: prod.nombre, seleccion: seleccion, precio: precio, cantidad: 1, imagen: imagen });
    guardarYRenderizarCarrito();
    abrirCarrito();
    resaltarLinea(lineaId);
    if (window.medirEvento) medirEvento("add_to_cart", { currency: "CLP", value: precio, items: [{ item_id: prod.id, item_name: prod.nombre, price: precio, quantity: 1 }] });
  });
})();
