/* ==== PÍXEL DE META (Facebook e Instagram): APAGADO ====
   Para encenderlo, escribe entre las comillas el ID del píxel (solo números; está en Meta Events Manager, en «Orígenes de datos»), por ejemplo: "123456789012345".
   Mientras esté vacío no se descarga nada de Meta y el aviso de cookies y la política de privacidad quedan como estaban.
   Una vez encendido, el píxel solo se activa en los navegadores de quienes lo aceptan en el aviso, y mide: ver un producto, agregarlo al carrito,
   cotizar por WhatsApp y la compra con tarjeta confirmada. */
var META_PIXEL_ID = "";

/* Medición de visitas con Google Analytics 4 — solo con permiso de la persona.
   - Nada de Google Analytics se descarga ni se guarda en el navegador hasta que la persona pulsa «Aceptar».
   - Su elección queda en el almacenamiento local del navegador (clave "medicionVisitas": "si" o "no") y puede cambiarla
     en la política de privacidad (elementos con data-medicion-eleccion y data-medicion-estado).
   - Se mide la visita a cada página (page_view) y tres acciones, sin datos personales (ver window.medirEvento más abajo; en gracias.html, solo en la versión con pago con tarjeta, también la compra confirmada: número de pedido, monto y productos):
     agregar un producto al carrito (producto y valor), pulsar «cotizar/avísame» por WhatsApp (producto) y abrir WhatsApp con el pedido (sin datos).
     Nunca se envían el nombre, el RUT, la dirección, el teléfono, el correo ni lo que la persona escribe en el pedido.
   - Sin funciones de publicidad: señales de Google y personalización de anuncios desactivadas.
   - Píxel de Meta (opcional, ver META_PIXEL_ID arriba): misma regla. Su elección queda en la clave "medicionMeta" ("si" o "no"). Si la persona ya había elegido
     sobre Google Analytics y el píxel se enciende después, el aviso vuelve a aparecer solo para el píxel. Medir con Meta nunca envía datos personales.
   El ID de la propiedad llega en el atributo data-ga de la etiqueta <script> que carga este archivo (lo escribe construir.js). */
(function () {
  "use strict";
  var etiqueta = document.currentScript;
  var ID = etiqueta && etiqueta.getAttribute("data-ga");
  if (!ID || !/^G-[A-Z0-9]{6,12}$/.test(ID)) return;
  var CLAVE = "medicionVisitas";
  var cargado = false;
  var META_ID = typeof META_PIXEL_ID === "string" && /^[0-9]{10,20}$/.test(META_PIXEL_ID.trim()) ? META_PIXEL_ID.trim() : "";
  var CLAVE_META = "medicionMeta";
  var CLAVE_COMPRAS = "medicionMetaCompras";
  var metaCargado = false, metaActivo = false;

  // Para que tienda.js pueda registrar eventos (solo si la persona aceptó la medición).
  // "ver_producto" es solo para el píxel de Meta: a Google Analytics no se le envía.
  window.medirEvento = function (nombre, datos) {
    if (nombre !== "ver_producto" && cargado && !window["ga-disable-" + ID]) (function () { window.dataLayer.push(arguments); })("event", nombre, datos || {});
    if (metaActivo) metaEvento(nombre, datos || {});
  };

  function leer() {
    try { var v = localStorage.getItem(CLAVE); return v === "si" || v === "no" ? v : null; } catch (e) { return null; }
  }
  function guardar(v) {
    try { localStorage.setItem(CLAVE, v); } catch (e) { /* sin almacenamiento: se vuelve a preguntar en la próxima página */ }
  }
  function leerMeta() {
    try { var v = localStorage.getItem(CLAVE_META); return v === "si" || v === "no" ? v : null; } catch (e) { return null; }
  }
  function guardarMeta(v) {
    try { localStorage.setItem(CLAVE_META, v); } catch (e) { /* sin almacenamiento: se vuelve a preguntar en la próxima página */ }
  }

  function activar() {
    window["ga-disable-" + ID] = false;
    if (cargado) return;
    cargado = true;
    window.dataLayer = window.dataLayer || [];
    function gtag() { window.dataLayer.push(arguments); }
    gtag("consent", "default", { analytics_storage: "granted", ad_storage: "denied", ad_user_data: "denied", ad_personalization: "denied" });
    gtag("js", new Date());
    gtag("config", ID, { allow_google_signals: false, allow_ad_personalization_signals: false });
    var s = document.createElement("script");
    s.async = true;
    s.src = "https://www.googletagmanager.com/gtag/js?id=" + ID;
    document.head.appendChild(s);
  }

  // Borra cookies de este navegador por nombre, en el dominio y en sus dominios superiores.
  function borrarCookies(nombres) {
    var partes = location.hostname.split("."), dominios = [""];
    for (var i = 0; i < partes.length - 1; i++) dominios.push(partes.slice(i).join("."));
    nombres.forEach(function (nombre) {
      dominios.forEach(function (d) {
        document.cookie = nombre + "=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/" + (d ? "; domain=" + d : "");
      });
    });
  }

  // Deja de medir y borra las cookies de Analytics de este navegador (_ga y _ga_<ID>), en el dominio y en sus dominios superiores.
  function desactivar() {
    window["ga-disable-" + ID] = true;
    borrarCookies(["_ga", "_ga_" + ID.slice(2)]);
  }

  // ---- Píxel de Meta: no se descarga nada hasta que la persona acepta ----
  function activarMeta() {
    if (!META_ID) return;
    metaActivo = true;
    if (metaCargado) { if (window.fbq) window.fbq("consent", "grant"); return; }
    metaCargado = true;
    if (!window.fbq) {
      var n = window.fbq = function () { if (n.callMethod) n.callMethod.apply(n, arguments); else n.queue.push(arguments); };
      if (!window._fbq) window._fbq = n;
      n.push = n; n.loaded = true; n.version = "2.0"; n.queue = [];
      var t = document.createElement("script");
      t.async = true; t.src = "https://connect.facebook.net/en_US/fbevents.js";
      document.head.appendChild(t);
    }
    window.fbq("set", "autoConfig", false, META_ID);   // sin detección automática de botones ni de datos de la página
    window.fbq("init", META_ID);
    window.fbq("track", "PageView");
  }
  function desactivarMeta() {
    metaActivo = false;
    if (window.fbq) { try { window.fbq("consent", "revoke"); } catch (e) { /* nada */ } }
    borrarCookies(["_fbp", "_fbc"]);
  }
  function numero(x) { x = Number(x); return isFinite(x) ? x : undefined; }
  // Traduce los eventos del sitio a los eventos estándar de Meta. Solo viajan códigos de producto, cantidades y montos.
  function metaEvento(nombre, d) {
    var items = d.items || [], ids = [], contenidos = [];
    items.forEach(function (i) {
      if (!i || !i.item_id) return;
      ids.push(String(i.item_id)); contenidos.push({ id: String(i.item_id), quantity: numero(i.quantity) || 1 });
    });
    if (!ids.length && d.item_id) { ids.push(String(d.item_id)); contenidos.push({ id: String(d.item_id), quantity: 1 }); }
    var datos = { content_type: "product" };
    if (ids.length) datos.content_ids = ids;
    var valor = numero(d.value);
    if (nombre === "ver_producto") {
      if (items.length === 1 && items[0].item_name) datos.content_name = String(items[0].item_name);
      if (valor) { datos.value = valor; datos.currency = "CLP"; }
      window.fbq("track", "ViewContent", datos);
    } else if (nombre === "add_to_cart") {
      if (items.length === 1 && items[0].item_name) datos.content_name = String(items[0].item_name);
      if (contenidos.length) datos.contents = contenidos;
      datos.value = valor || 0; datos.currency = "CLP";
      window.fbq("track", "AddToCart", datos);
    } else if (nombre === "cotizar_whatsapp") {
      window.fbq("track", "Lead", datos);
    } else if (nombre === "purchase") {
      var id = d.transaction_id ? String(d.transaction_id) : "";
      if (id) {   // la compra se cuenta una sola vez, aunque se recargue la página de gracias
        var hechas = [];
        try { hechas = JSON.parse(localStorage.getItem(CLAVE_COMPRAS) || "[]"); } catch (e) { hechas = []; }
        if (!Array.isArray(hechas)) hechas = [];
        if (hechas.indexOf(id) >= 0) return;
        hechas.push(id);
        try { localStorage.setItem(CLAVE_COMPRAS, JSON.stringify(hechas.slice(-20))); } catch (e) { /* sin almacenamiento */ }
      }
      if (contenidos.length) { datos.contents = contenidos; datos.num_items = contenidos.reduce(function (t, c) { return t + c.quantity; }, 0); }
      datos.value = valor || 0; datos.currency = "CLP";
      window.fbq("track", "Purchase", datos);
    }
  }

  var ESTILOS = ".medicion-aviso{position:fixed;left:12px;right:12px;bottom:12px;z-index:25;max-width:440px;box-sizing:border-box;background:var(--bg,#FBFAF7);color:var(--ink,#201B18);border:1px solid var(--line,rgba(32,27,24,.14));border-radius:12px;box-shadow:0 8px 28px rgba(32,27,24,.22);padding:14px 16px;font-size:.9rem;line-height:1.45}" +
    ".medicion-aviso p{margin:0 0 12px}.medicion-aviso a{color:var(--accent,#8C2F39);text-decoration:underline}" +
    ".medicion-botones{display:flex;gap:10px}" +
    ".medicion-botones button{flex:1;min-height:44px;padding:0 16px;border-radius:8px;border:2px solid var(--accent,#8C2F39);background:var(--bg,#FBFAF7);color:var(--accent,#8C2F39);font:inherit;font-weight:600;cursor:pointer}" +
    ".medicion-botones button[data-medicion-eleccion=si]{background:var(--accent,#8C2F39);color:var(--accent-ink,#FBFAF7)}" +
    "@media(min-width:600px){.medicion-aviso{right:auto;left:16px;bottom:16px;width:440px}}@media print{.medicion-aviso{display:none}}";

  // Partes que faltan por preguntar: Google Analytics y, si está encendido, el píxel de Meta.
  function pendientes() {
    var p = [];
    if (leer() === null) p.push("ga");
    if (META_ID && leerMeta() === null) p.push("meta");
    return p;
  }
  function mostrarAviso() {
    var faltan = pendientes();
    if (!faltan.length || document.querySelector(".medicion-aviso")) return;
    var texto, enlace = "#medicion";
    if (faltan.length === 2) texto = "Usamos Google Analytics y el píxel de Meta (Facebook e Instagram) para saber cuántas personas visitan el sitio, qué productos ven y si nuestros avisos funcionan. Solo se activan si lo aceptas.";
    else if (faltan[0] === "meta") { texto = "Ahora también usamos el píxel de Meta (Facebook e Instagram) para saber si nuestros avisos funcionan. Solo se activa si lo aceptas."; enlace = "#meta"; }
    else texto = "Usamos Google Analytics para saber cuántas personas visitan el sitio, qué páginas ven y si agregan productos al carrito. Solo se activa si lo aceptas.";
    var estilo = document.createElement("style");
    estilo.textContent = ESTILOS;
    document.head.appendChild(estilo);
    var aviso = document.createElement("div");
    aviso.className = "medicion-aviso";
    aviso.setAttribute("data-partes", faltan.join(" "));
    aviso.setAttribute("role", "region");
    aviso.setAttribute("aria-label", "Medición de visitas");
    aviso.innerHTML = '<p>' + texto + ' <a href="/politica-de-privacidad/' + enlace + '">Más información</a></p>' +
      '<div class="medicion-botones"><button type="button" data-medicion-eleccion="no">Rechazar</button><button type="button" data-medicion-eleccion="si">Aceptar</button></div>';
    document.body.appendChild(aviso);
  }
  function quitarAviso() {
    var a = document.querySelector(".medicion-aviso");
    if (a) a.remove();
  }

  function textoEstado(v) { return v === "si" ? "medición permitida" : v === "no" ? "medición no permitida" : "sin elegir"; }
  // En la política de privacidad: muestra la elección actual y los botones para cambiarla (vienen ocultos en el HTML).
  // Lo del píxel de Meta solo aparece si está encendido (data-meta-activo); si no, se ve el texto de siempre (data-meta-apagado).
  function pintarEstado() {
    [].forEach.call(document.querySelectorAll("[data-medicion-estado]"), function (e) { e.textContent = textoEstado(leer()); });
    [].forEach.call(document.querySelectorAll("[data-medicion-eleccion]"), function (b) { b.hidden = false; });
    [].forEach.call(document.querySelectorAll("[data-meta-activo]"), function (e) { e.hidden = !META_ID; });
    [].forEach.call(document.querySelectorAll("[data-meta-apagado]"), function (e) { e.hidden = !!META_ID; });
    [].forEach.call(document.querySelectorAll("[data-meta-estado]"), function (e) { e.textContent = textoEstado(leerMeta()); });
    [].forEach.call(document.querySelectorAll("[data-meta-eleccion]"), function (b) { b.hidden = !META_ID; });
  }

  function elegirGA(v) {
    guardar(v);
    if (v === "si") activar(); else desactivar();
  }
  function elegirMeta(v) {
    guardarMeta(v);
    if (v === "si") activarMeta(); else desactivarMeta();
  }
  function despuesDeElegir() {
    quitarAviso();
    mostrarAviso();   // solo vuelve a aparecer si todavía falta preguntar algo
    pintarEstado();
  }

  document.addEventListener("click", function (ev) {
    var t = ev.target;
    if (!t || !t.closest) return;
    var b = t.closest("[data-medicion-eleccion]");
    if (b) {
      var v = b.getAttribute("data-medicion-eleccion"), aviso = b.closest(".medicion-aviso");
      var partes = aviso ? aviso.getAttribute("data-partes") || "ga" : "ga";   // el aviso decide por lo que está preguntando; en la política, cada botón es de lo suyo
      if (partes.indexOf("ga") >= 0) elegirGA(v);
      if (partes.indexOf("meta") >= 0 && META_ID) elegirMeta(v);
      despuesDeElegir();
      return;
    }
    var m = t.closest("[data-meta-eleccion]");
    if (m && META_ID) { elegirMeta(m.getAttribute("data-meta-eleccion")); despuesDeElegir(); }
  });

  if (leer() === "si") activar();
  if (META_ID && leerMeta() === "si") activarMeta();
  mostrarAviso();
  pintarEstado();
})();
