// ===========================================================
// 0) ATAJOS PARA NO REPETIR CÓDIGO (ver la guía, puntos 19 y 20)
// ===========================================================

// rango(1, 12) -> ["1","2","3", ... ,"12"]
const rango = (desde, hasta) =>
  Array.from({ length: hasta - desde + 1 }, (_, i) => String(desde + i));

// STOCK DE MARCOS. Los cuadros se venden con un marco físico y el stock es por marco (tamaño + color o modelo): lo comparten «Cuadro + foto» y
// todos los cuadros personalizados. Las unidades NO se escriben aquí sino en ocultos.js (STOCK_MARCOS), que es tuyo y no se pisa al actualizar el sitio.
// "marco" dice de dónde sale el marco de cada producto:
//   tamano / modelo           → nombre de la opción del producto que trae el tamaño / el color o modelo del marco
//   tamanoFijo / modeloFijo   → valor fijo (por ejemplo, un producto que solo viene en 20x30, o solo en «Café con blanco»)
// Un producto sin "marco" no tiene stock que controlar.
const MARCO_TAMANO_Y_COLOR = { tamano:"Tamaño", modelo:"Color del marco" };

// Todos los cuadros personalizados comparten precios, tamaños y colores de marco.
//   - "disenos": cuántos números de diseño tiene (por defecto 4).
//   - "imagen": su foto de portada (una ruta, o un arreglo de rutas).
//   - "vistaGrande:true": en su página propia se ve con fotos grandes, miniaturas y zoom (ver tienda.js). Para probarlo en otro producto,
//     agrega esa línea al producto; para quitarlo de los cuadros, bórrala o cámbiala a false aquí abajo.
const PRECIOS_CUADRO_PERSONALIZADO = { "21x29":9990, "33x48":16990 };
function crearCuadroPersonalizado({ id, nombre, descripcion, imagen = "", disenos = 4, ...extra }) {
  return {
    id, categoria:"Cuadros personalizados", nombre, descripcion, imagen,
    vistaGrande:true,
    grupoPrecio:"Tamaño", precios:PRECIOS_CUADRO_PERSONALIZADO,
    opciones:[
      { nombre:"Tamaño", valores:["21x29","33x48"] },
      { nombre:"Color del marco", valores:["Café","Blanco","Negro"] },
      { nombre:"Número de diseño", valores:rango(1, disenos) }
    ],
    personalizable:true,
    ...extra
  };
}

// Cuadros personalizados con marcos de varios modelos y foto (mock up) según el diseño y el marco que se elige.
// Navidad es el primero; los demás cuadros pasan a este modelo uno por uno (mientras tanto siguen con crearCuadroPersonalizado).
// MARCOS_CUADRO_PERSONALIZADO: cada fila es un tamaño con los colores de marco que trae, su precio y el "modelo" de marco.
//   - Para cambiar un precio, cambia el número de "precio" de esa fila.
//   - El "modelo" dice qué foto se muestra: cada modelo tiene una foto por diseño (ver "mockups" en cada cuadro).
//   - Un color pertenece a un solo modelo (Gris y Beige: "gris-beige"; Blanco, Negro y las dos maderas: "4-colores"; Café: "cafe-33x48").
const MARCOS_CUADRO_PERSONALIZADO = [
  { tamano:"20x30", precio:9990,  modelo:"4-colores",  colores:["Blanco","Negro","Madera clara","Madera naranjo"] },
  { tamano:"20x30", precio:10990, modelo:"gris-beige", colores:["Gris","Beige"] },
  { tamano:"21x29", precio:9990,  modelo:"4-colores",  colores:["Blanco","Negro","Madera clara","Madera naranjo"] },
  { tamano:"30x40", precio:12990, modelo:"4-colores",  colores:["Blanco","Negro","Madera clara","Madera naranjo"] },
  { tamano:"33x48", precio:16990, modelo:"cafe-33x48", colores:["Café"] }
];
// Un cuadro de esta lista tiene 3 opciones: Tamaño, Color del marco (según el tamaño) y Número de diseño.
//   - "imagen": las fotos de portada, que se ven al abrir la página (una ruta o un arreglo de rutas).
//   - "mockups": la ruta de la foto de cada modelo de marco; "{n}" se cambia por el número de diseño.
//   - "fotosGrandes": { sufijo:"-grande", salvo:[fotos que no tienen versión grande] }. Cada foto tiene una versión de más resolución
//     («foto.webp» y «foto-grande.webp») que se usa solo para el zoom y la pantalla completa.
function crearCuadroPersonalizadoPorMarco({ id, nombre, descripcion, imagen = "", disenos = 12, mockups, ...extra }) {
  const tamanos = [...new Set(MARCOS_CUADRO_PERSONALIZADO.map(m => m.tamano))];
  const coloresPorTamano = {}, preciosPorCombinacion = {}, modeloDeColor = {};
  MARCOS_CUADRO_PERSONALIZADO.forEach(m => {
    coloresPorTamano[m.tamano] = [...(coloresPorTamano[m.tamano] || []), ...m.colores];
    m.colores.forEach(color => {
      preciosPorCombinacion[`${m.tamano}|${color}`] = m.precio;
      if (!(color in modeloDeColor)) modeloDeColor[color] = m.modelo;
    });
  });
  const imagenesPorCombinacion = {};
  Object.keys(modeloDeColor).forEach(color => {
    for (let n = 1; n <= disenos; n++) imagenesPorCombinacion[`${color}|${n}`] = mockups[modeloDeColor[color]].replace("{n}", n);
  });
  return {
    id, categoria:"Cuadros personalizados", nombre, descripcion, imagen,
    vistaGrande:true,
    opciones:[
      { nombre:"Tamaño", valores:tamanos },
      { nombre:"Color del marco", dependeDe:"Tamaño", valoresPorPadre:coloresPorTamano },
      { nombre:"Número de diseño", valores:rango(1, disenos) }
    ],
    combinacionPrecio:["Tamaño","Color del marco"], preciosPorCombinacion,
    combinacionImagen:["Color del marco","Número de diseño"], imagenesPorCombinacion,
    marco:MARCO_TAMANO_Y_COLOR,
    personalizable:true,
    ...extra
  };
}

// Cuadro + foto: 5 productos, uno por tipo de marco. Las 5 fotos muestran las medidas y los colores (en cada foto sale la medida de cada marco);
// cada una es la foto de su producto y tiene su versión «-grande» (1254 px) para el zoom.
const FOTO_CAFE_CON_BLANCO = "imagenes/cuadro-con-foto-10x15-13x18-15x20-18x24-marco-cafe-con-blanco.webp";
const FOTO_CAFE = "imagenes/cuadro-con-foto-13x18-18x24-marco-cafe.webp";
const FOTO_GRIS_BEIGE = "imagenes/cuadro-con-foto-20x30-marco-gris-y-beige.webp";
const FOTO_CAFE_33X48 = "imagenes/cuadro-con-foto-33x48-marco-cafe.webp";
const FOTO_4_COLORES = "imagenes/cuadro-con-foto-20x30-21x29-30x40-marco-blanco-negro-madera.webp";
const ALT_CAFE_CON_BLANCO = "Cuatro cuadros con marco café con blanco, de 18x24, 15x20, 13x18 y 10x15 cm, con la foto de un gato";
const ALT_CAFE = "Dos cuadros con marco de madera color café, de 18x24 y 13x18 cm, con la foto de un gato";
const ALT_GRIS_BEIGE = "Dos marcos de 20x30 cm, uno gris y otro beige, con una foto de tulipanes rosados";
const ALT_CAFE_33X48 = "Cuadro de 33x48 cm con marco café y un collage navideño con fotos de una familia";
const ALT_4_COLORES = "Cuatro cuadros con la foto de una pareja: 30x40 blanco, 21x29 negro, 20x30 madera clara y 20x30 madera naranjo";
const COLORES_4 = ["Blanco","Negro","Madera clara","Madera naranjo"];
function crearCuadroConFoto({ medida, nombreExtra = "", idExtra = "", precio, descripcion, colores, imagen, alt, imagenesPorColor, ...extra }) {
  return {
    id:`cuadro-foto-${medida}${idExtra}`, categoria:"Cuadros", nombre:`Cuadro + foto ${medida} cm${nombreExtra}`,
    descripcion, imagen, alt,
    precioBase:precio,
    opciones:[ { nombre:"Color del marco", valores:colores } ],
    marco:{ tamanoFijo:medida, modelo:"Color del marco" },
    ...(imagenesPorColor ? { imagenesPorOpcion:{ "Color del marco":imagenesPorColor } } : {}),
    personalizable:true,
    ...extra
  };
}

// Cuadro + foto agrupado por tipo de marco (un producto por tipo): el tamaño se elige en la tarjeta y cada tamaño tiene su precio.
//   - "precios": { tamaño: precio }. Para cambiar un precio, cambia el número; para agregar un tamaño, agrégalo aquí.
//   - "colores": si el marco viene en varios colores, aparece la opción «Color del marco» (en los que traen un solo marco no se muestra).
// Se ven con la vista grande (foto grande, zoom y los datos a la derecha), igual que los cuadros personalizados.
function crearCuadroConFotoPorMarco({ id, nombre, descripcion, imagen, alt, precios, colores, marcoFijo }) {
  return {
    id, categoria:"Cuadros", nombre, descripcion, imagen, alt,
    vistaGrande:true,
    fotosGrandes:{ sufijo:"-grande", salvo:[] },
    grupoPrecio:"Tamaño", precios,
    opciones:[ { nombre:"Tamaño", valores:Object.keys(precios) }, ...(colores ? [ { nombre:"Color del marco", valores:colores } ] : []) ],
    marco: colores ? MARCO_TAMANO_Y_COLOR : { tamano:"Tamaño", modeloFijo:marcoFijo },
    personalizable:true
  };
}

// Fotografías impresas: dos productos (impresión full sin bordes y con borde blanco) con la misma tabla de precios.
// Cada tamaño tiene sus packs de cantidad y el precio TOTAL de cada pack: { cantidad:precio }. Para cambiar un precio se cambia aquí.
const FOTO_PRECIOS = {
  "10x15":       { 1:400,  25:8000,  50:14000, 100:25000, 200:44000, 300:60000 },
  "13x18":       { 1:550,  25:11250, 50:20000, 100:35000, 200:64000, 300:90000 },
  "15x21":       { 1:700,  25:14500, 50:26000, 100:45000, 200:84000, 300:120000 },
  "21x29":       { 1:1000, 10:9000,  25:21250, 50:40000 },
  "A3 (30x42)":  { 1:1500, 10:14000, 25:32500, 50:60000 },
  "A3+ (33x48)": { 1:2000, 10:18500, 25:43750, 50:80000 }
};
// Envío estándar (dentro de Santiago) gratis: desde cuántas fotos, según el tamaño. Las pequeñas desde 100 y desde la 21x29 desde 50.
const FOTO_ENVIO_GRATIS_DESDE = { "10x15":100, "13x18":100, "15x21":100, "21x29":50, "A3 (30x42)":50, "A3+ (33x48)":50 };

// Fotos y tiras estilo Polaroid: 6 productos, cada uno con sus packs de cantidad. "precios" es { cantidad:precio TOTAL del pack }.
// "imagenes" son las fotos de la galería (la primera es el afiche). Para cambiar un precio se cambia en cada producto, más abajo.
function crearPolaroid({ id, nombre, descripcion, imagenes, alt, precios }) {
  const textoPack = n => `${n} ${n === 1 ? "unidad" : "unidades"}`;
  const tabla = {};
  Object.entries(precios).forEach(([n, precio]) => { tabla[textoPack(+n)] = precio; });
  return {
    id, categoria:"Fotografías Polaroid", nombre, descripcion, imagen:imagenes, alt,
    vistaGrande:true,
    fotosGrandes:{ sufijo:"-grande", salvo:[] },
    opciones:[ { nombre:"Cantidad", valores:Object.keys(tabla) } ],
    grupoPrecio:"Cantidad",
    precios:tabla,
    descuentosCantidad:true,
    personalizable:true
  };
}

function crearFotografia({ id, nombre, descripcion, imagen, alt, tamanos }) {
  const textoPack = n => `${n} ${n === 1 ? "unidad" : "unidades"}`;
  const packsPorTamano = {}, preciosPorCombinacion = {}, desde = {};
  tamanos.forEach(t => {
    packsPorTamano[t] = Object.keys(FOTO_PRECIOS[t]).map(n => textoPack(+n));
    Object.entries(FOTO_PRECIOS[t]).forEach(([n, precio]) => { preciosPorCombinacion[`${t}|${textoPack(+n)}`] = precio; });
    desde[t] = FOTO_ENVIO_GRATIS_DESDE[t];
  });
  return {
    id, categoria:"Fotografías", nombre, descripcion, imagen, alt,
    vistaGrande:true,
    fotosGrandes:{ sufijo:"-grande", salvo:[] },
    opciones:[
      { nombre:"Tamaño", valores:tamanos },
      { nombre:"Cantidad", dependeDe:"Tamaño", valoresPorPadre:packsPorTamano }
    ],
    combinacionPrecio:["Tamaño","Cantidad"],
    preciosPorCombinacion,
    envioGratis:{ opcion:"Tamaño", desde },
    descuentosCantidad:true,
    personalizable:true
  };
}

// Libretas con diseño listo: portada y vista previa de cada diseño salen del nombre del tema (imagenes/libreta-<tema>-portada.webp y
// imagenes/libreta-<tema>-diseno-N.webp). Misma medida y mismo precio que la libreta personalizada.
function crearLibretaConDiseno({ id, nombre, tema, disenos, tapa, alt }) {
  return {
    id, categoria:"Libretas", nombre,
    descripcion:`Libreta de 10 cm de ancho por 14 cm de alto, con 20 hojas en blanco y ${tapa}. Eliges el número de diseño entre ${disenos} y, después de pagar, nos envías la foto que irá en el marco de la tapa.`,
    imagen:`imagenes/libreta-${tema}-portada.webp`,
    alt,
    precioBase:500,
    opciones:[ { nombre:"Número de diseño", valores:rango(1, disenos) } ],
    imagenPlantilla:`imagenes/libreta-${tema}-diseno-{Número de diseño}.webp`,
    personalizable:true
  };
}

// Encendedores temáticos: la portada sale sola del nombre del slug.
function crearEncendedor(slug, nombre, disenos = 12, extra = {}) {
  return {
    id:`encendedor-${slug}`, categoria:"Encendedores", nombre:`Encendedor ${nombre}`,
    descripcion:"Elige el número de diseño.",
    imagen:`imagenes/publiencendedor${slug}.png`, precioBase:500,
    opciones:[ { nombre:"Diseño", valores:rango(1, disenos) } ],
    personalizable:false,
    ...extra
  };
}

// Lista de encendedores temáticos: [slug, nombre, cantidad de diseños (12 si no), extras].
const ENCENDEDORES_TEMATICOS = [
  ["pokemon", "Pokémon", 24],
  ["demonslayer", "Demon Slayer", 24],
  ["mbappe", "Mbappé"],
  ["messi", "Messi"],
  ["ironman", "Iron Man"],
  ["simpsons", "Los Simpson"],
  ["cr7", "Cr7"],
  ["billieeilish", "Billie Eilish"],
  ["naruto", "Naruto", 24],
  ["dragonball", "Dragon Ball"],
  ["spiderman", "Spider-Man"],
  ["onepiece", "One Piece"],
  ["inuyasha", "Inuyasha"],
  ["bleach", "Bleach"],
  ["deathnote", "Death Note"],
  ["hxh", "HxH"],
  ["bobesponja", "Bob Esponja"],
  ["rickymorty", "Rick y Morty"],
  ["horadeaventura", "Hora de Aventura"],
  ["southpark", "South Park"],
  ["futurama", "Futurama"],
  ["scoobydoo", "Scooby Doo"],
  ["harrypotter", "Harry Potter"],
  ["lanadelrey", "Lana del Rey"],
  ["ataquetitanes", "Ataque de los Titanes"],
  ["sailormoon", "Sailor Moon"],
  ["tokyoghoul", "Tokyo Ghoul"],
  ["starwars", "Star Wars"],
  ["tomyjerry", "Tom y Jerry"],
  ["thor", "Thor"],
];

// Stickers personalizados (con tu logo o imagen): 3 packs por medida.
// CANTIDADES: cuántos stickers trae cada pack en cada medida, en este orden: [pack 1, pack 2, pack 3].
// PRECIOS: lo que cuesta cada pack según el acabado. Es el mismo precio para todas las medidas.
// Para cambiar una cantidad o un precio, cambia el número aquí; el resto de la tienda se arma sola.
const STICKERS_PERSONALIZADOS_CANTIDADES = {
  "3x3 cm": [120, 240, 480],
  "4x4 cm": [70, 140, 280],
  "5x5 cm": [45, 90, 180],
  "6x6 cm": [35, 70, 140],
  "7x7 cm": [24, 48, 90],
  "8x8 cm": [18, 36, 70],
  "9x9 cm": [18, 36, 70]
};
const STICKERS_PERSONALIZADOS_PRECIOS = [
  { "Troquelado": 4500,  "Sin troquelar": 3000 },
  { "Troquelado": 7500,  "Sin troquelar": 6000 },
  { "Troquelado": 13500, "Sin troquelar": 12000 }
];
function crearStickersPersonalizados() {
  const medidas = Object.keys(STICKERS_PERSONALIZADOS_CANTIDADES);
  const acabados = Object.keys(STICKERS_PERSONALIZADOS_PRECIOS[0]);
  const valoresPorPadre = {}, preciosPorCombinacion = {};
  medidas.forEach(medida => {
    const cantidades = STICKERS_PERSONALIZADOS_CANTIDADES[medida];
    valoresPorPadre[medida] = cantidades.map(n => `${n} unidades`);
    cantidades.forEach((n, pack) => acabados.forEach(acabado => {
      preciosPorCombinacion[`${medida}|${n} unidades|${acabado}`] = STICKERS_PERSONALIZADOS_PRECIOS[pack][acabado];
    }));
  });
  return {
    id:"stickers-personalizados", categoria:"Stickers personalizados", nombre:"Stickers personalizados con tu logo o imagen",
    descripcion:"Para packaging, bolsas y regalos. Elige la forma, la medida, el pack y el acabado: troquelado (cortado en la forma que elijas) o sin troquelar. Para otra medida, mira Stickers con medida personalizada.",
    imagen:["imagenes/stickers-personalizados-negocio.webp","imagenes/stickers-personalizados-3-a-6-cm.webp","imagenes/stickers-personalizados-7-a-9-cm.webp"],
    alt:"Caja de envío blanca con tres stickers con logo pegados: uno triangular, uno redondo blanco y uno redondo celeste",
    opciones:[
      { nombre:"Forma", valores:["Circular","Cuadrado"] },
      { nombre:"Tamaño", valores:medidas },
      { nombre:"Cantidad", dependeDe:"Tamaño", valoresPorPadre },
      { nombre:"Acabado", valores:acabados }
    ],
    combinacionPrecio:["Tamaño","Cantidad","Acabado"],
    preciosPorCombinacion,
    personalizable:true
  };
}

// ===========================================================
// 1) TUS PRODUCTOS — edita nombres, precios (CLP), imágenes y opciones aquí.
// ===========================================================
// Aquí están TODOS tus productos, también los que hoy no tienes. Para ocultar
// alguno por falta de stock NO lo borres: escríbelo en PRODUCTOS_OCULTOS, en
// el archivo ocultos.js.
// Campo opcional "alt": texto alternativo de la foto principal (lo leen los lectores de pantalla y Google Imágenes).
// Si no lo pones, se usa el nombre del producto.
// Photocards de K-pop y de cantantes (Fase 5): 34 sets que se muestran como 10 productos, uno por artista (BTS, BLACKPINK, Taylor Swift…).
// Cada producto tiene 3 opciones: Set (por ejemplo «Arirang»), Formato (set completo o una suelta) y Número (el de la foto del set; con el set completo siempre «Todas»).
// En BTS Arirang y BLACKPINK Jump el reverso se elige en el mismo selector Set: «Arirang (reverso 1)» y «Arirang (reverso 2)».
// La suelta cuesta $500 en todos; el set completo tiene el precio de su fila (no depende de cuántos integrantes tenga el grupo).
// Las fotos están en imagenes/<id>-set-completo.webp, -medidas-material.webp, -reversos.webp (si hay reversos) y -01.webp, -02.webp… (una por número);
// las tres primeras tienen su versión -grande.webp para el zoom. "pagina": k = /photocards-kpop/, c = /photocards-cantantes/.
// Para agregar un set: una fila nueva aquí (con su artista) y sus fotos en imagenes/. Para un artista nuevo, además su id (photocards-<artista>) en la lista de su página (CONFIG_PAGINA, dentro del HTML de la página).
const PHOTOCARDS_PRECIO_SUELTA = 500;
const PHOTOCARDS_SETS = [
    { id:"photocards-bts-map-of-the-soul-7", artista:"BTS", set:"Map of the Soul 7", pagina:"k", cantidad:7, precioSet:2990 },
    { id:"photocards-bts-arirang", artista:"BTS", set:"Arirang", pagina:"k", cantidad:7, precioSet:2990, reversos:["Reverso 1", "Reverso 2"] },
    { id:"photocards-bts-modelo-4", artista:"BTS", set:"Modelo 4", pagina:"k", cantidad:7, precioSet:2990 },
    { id:"photocards-bts-modelo-5", artista:"BTS", set:"Modelo 5", pagina:"k", cantidad:7, precioSet:2990 },
    { id:"photocards-bts-navidad", artista:"BTS", set:"Navidad", pagina:"k", cantidad:8, precioSet:2990, regalo:true },
    { id:"photocards-blackpink-modelo-1", artista:"BLACKPINK", set:"Modelo 1", pagina:"k", cantidad:8, precioSet:3490, numeros:["01 - Rosé", "02 - Rosé", "03 - Jennie", "04 - Jisoo", "05 - Jisoo", "06 - Jennie", "07 - Lisa", "08 - Lisa"] },
    { id:"photocards-blackpink-modelo-2", artista:"BLACKPINK", set:"Modelo 2", pagina:"k", cantidad:8, precioSet:3490 },
    { id:"photocards-blackpink-modelo-3", artista:"BLACKPINK", set:"Modelo 3", pagina:"k", cantidad:8, precioSet:3490 },
    { id:"photocards-blackpink-jump", artista:"BLACKPINK", set:"Jump", pagina:"k", cantidad:4, precioSet:1790, reversos:["Reverso 1", "Reverso 2"] },
    { id:"photocards-blackpink-jump-selfies", artista:"BLACKPINK", set:"Jump selfies", pagina:"k", cantidad:4, precioSet:1790 },
    { id:"photocards-blackpink-the-girls", artista:"BLACKPINK", set:"The Girls", pagina:"k", cantidad:4, precioSet:1790 },
    { id:"photocards-blackpink-con-nombre", artista:"BLACKPINK", set:"Con nombre", pagina:"k", cantidad:4, precioSet:1790, numeros:["01 - Rosé", "02 - Lisa", "03 - Jennie", "04 - Jisoo"] },
    { id:"photocards-stray-kids-modelo-1", artista:"Stray Kids", set:"Modelo 1", pagina:"k", cantidad:8, precioSet:3490 },
    { id:"photocards-stray-kids-modelo-2", artista:"Stray Kids", set:"Modelo 2", pagina:"k", cantidad:8, precioSet:3490 },
    { id:"photocards-stray-kids-modelo-3", artista:"Stray Kids", set:"Modelo 3", pagina:"k", cantidad:8, precioSet:3490 },
    { id:"photocards-stray-kids-modelo-4", artista:"Stray Kids", set:"Modelo 4", pagina:"k", cantidad:8, precioSet:3490 },
    { id:"photocards-stray-kids-modelo-5", artista:"Stray Kids", set:"Modelo 5", pagina:"k", cantidad:8, precioSet:3490 },
    { id:"photocards-stray-kids-hallow", artista:"Stray Kids", set:"Hallow", pagina:"k", cantidad:8, precioSet:3490 },
    { id:"photocards-twice-modelo-1", artista:"TWICE", set:"Modelo 1", pagina:"k", cantidad:9, precioSet:3890 },
    { id:"photocards-twice-dive", artista:"TWICE", set:"Dive", pagina:"k", cantidad:9, precioSet:3890 },
    { id:"photocards-twice-modelo-3", artista:"TWICE", set:"Modelo 3", pagina:"k", cantidad:9, precioSet:3890, numeros:["01 - Nayeon", "02 - Jeongyeon", "03 - Momo", "04 - Sana", "05 - Dahyun", "06 - Jihyo", "07 - Mina", "08 - Chaeyoung", "09 - Tzuyu"] },
    { id:"photocards-twice-modelo-4", artista:"TWICE", set:"Modelo 4", pagina:"k", cantidad:9, precioSet:3890 },
    { id:"photocards-twice-modelo-5", artista:"TWICE", set:"Modelo 5", pagina:"k", cantidad:9, precioSet:3890 },
    { id:"photocards-seventeen-modelo-1", artista:"SEVENTEEN", set:"Modelo 1", pagina:"k", cantidad:13, precioSet:5490, numeros:["01 - Jeonghan", "02 - Hoshi", "03 - Jun", "04 - Joshua", "05 - Woozi", "06 - Wonwoo", "07 - Mingyu", "08 - S.Coups", "09 - DK", "10 - The8", "11 - Vernon", "12 - Seungkwan", "13 - Dino"] },
    { id:"photocards-seventeen-modelo-2", artista:"SEVENTEEN", set:"Modelo 2", pagina:"k", cantidad:13, precioSet:5490 },
    { id:"photocards-exo-modelo-1", artista:"EXO", set:"Modelo 1", pagina:"k", cantidad:9, precioSet:3890 },
    { id:"photocards-taylor-swift-1989", artista:"Taylor Swift", set:"1989", pagina:"c", cantidad:10, precioSet:4290 },
    { id:"photocards-taylor-swift-folklore", artista:"Taylor Swift", set:"folklore", pagina:"c", cantidad:9, precioSet:3890 },
    { id:"photocards-taylor-swift-lover", artista:"Taylor Swift", set:"Lover", pagina:"c", cantidad:9, precioSet:3890 },
    { id:"photocards-taylor-swift-modelo-4", artista:"Taylor Swift", set:"Modelo 4", pagina:"c", cantidad:9, precioSet:3890 },
    { id:"photocards-billie-eilish-modelo-1", artista:"Billie Eilish", set:"Modelo 1", pagina:"c", cantidad:9, precioSet:3890 },
    { id:"photocards-lana-del-rey-lust-for-life", artista:"Lana Del Rey", set:"Lust for Life", pagina:"c", cantidad:9, precioSet:3890 },
    { id:"photocards-lana-del-rey-ultraviolence", artista:"Lana Del Rey", set:"Ultraviolence", pagina:"c", cantidad:9, precioSet:3890 },
    { id:"photocards-sabrina-carpenter-modelo-1", artista:"Sabrina Carpenter", set:"Modelo 1", pagina:"c", cantidad:9, precioSet:3890 },
];
function crearPhotocardsArtista(artista, filas) {
  const TODAS = "Todas";
  const slug = artista.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  const sets = [], formatosPorSet = {}, numerosPorFormato = {}, precios = {}, preciosAntes = {}, listas = {}, alts = {}, porCombinacion = {}, sinZoom = [];
  filas.forEach(f => {
    const lista = f.numeros || rango(1, f.cantidad).map(n => n.padStart(2, "0")), base = `imagenes/${f.id}`;
    const formatoSet = `Set completo (${f.cantidad} photocards${f.regalo ? ", 1 de regalo" : ""})`;
    let formatoSuelta = `Suelta (1 de las ${f.cantidad}${f.numeros ? ", con nombre" : ""})`;
    // Un formato siempre significa lo mismo (mismo precio y mismos números); si dos sets chocaran, se distingue con el nombre del set.
    if (numerosPorFormato[formatoSuelta] && numerosPorFormato[formatoSuelta].join("|") !== lista.join("|")) formatoSuelta += ` de ${f.set}`;
    numerosPorFormato[formatoSet] = [TODAS]; numerosPorFormato[formatoSuelta] = lista;
    precios[formatoSet] = f.precioSet; precios[formatoSuelta] = PHOTOCARDS_PRECIO_SUELTA;
    preciosAntes[formatoSet] = (f.cantidad - (f.regalo ? 1 : 0)) * PHOTOCARDS_PRECIO_SUELTA;   // lo que costarían sueltas (se muestra tachado junto al precio del set)
    const fotos = [`${base}-set-completo.webp`, ...((f.reversos || []).length ? [`${base}-reversos.webp`] : []), `${base}-medidas-material.webp`];
    const variantes = (f.reversos || []).length ? f.reversos.map(r => `${f.set} (${r.toLowerCase()})`) : [f.set];
    variantes.forEach(valor => {
      sets.push(valor); formatosPorSet[valor] = [formatoSet, formatoSuelta]; listas[valor] = fotos;
      alts[valor] = `Set completo de ${f.cantidad} photocards de ${artista} ${f.set}, con frente y reverso`;
      porCombinacion[`${valor}|${TODAS}`] = fotos[0];
      lista.forEach(n => { const ruta = `${base}-${n.slice(0, 2)}.webp`; porCombinacion[`${valor}|${n}`] = ruta; if (!sinZoom.includes(ruta)) sinZoom.push(ruta); });
    });
  });
  return {
    id: `photocards-${slug}`, categoria: filas[0].pagina === "k" ? "Photocards K-pop" : "Photocards cantantes",
    nombre: `Photocards ${artista}`, tituloTarjeta: `Sets de photocards ${artista}`,
    descripcion: `Photocards de ${artista} de 5,5 x 8,5 cm, impresas por ambos lados y laminadas. Sets: ${sets.join(", ")}. Elige el set completo o una photocard suelta.`,
    imagen: listas[sets[0]], alt: alts[sets[0]],
    vistaGrande: true,
    fotosGrandes: { sufijo: "-grande", salvo: sinZoom },
    galeriaPorOpcion: { opcion: "Set", listas, alts },
    combinacionImagen: ["Set", "Número"], imagenesPorCombinacion: porCombinacion,
    grupoPrecio: "Formato", precios, preciosAntes,
    opciones: [
      { nombre: "Set", valores: sets },
      { nombre: "Formato", dependeDe: "Set", valoresPorPadre: formatosPorSet, mantenerPorInicio: true },
      { nombre: "Número", dependeDe: "Formato", valoresPorPadre: numerosPorFormato }
    ],
    personalizable: false
  };
}
// Los artistas salen de la tabla, en el orden en que aparecen.
const PHOTOCARDS_ARTISTAS = [...new Set(PHOTOCARDS_SETS.map(f => f.artista))].map(a => crearPhotocardsArtista(a, PHOTOCARDS_SETS.filter(f => f.artista === a)));

// ===========================================================
// COMBOS DE SAN VALENTÍN (6 niveles; categoría «Combos San Valentín»; se muestran en /regalos-de-san-valentin/)
// Cada combo es un producto con precio fijo; "precioAntes" es lo que cuestan sus partes por separado (la tienda lo muestra tachado, con el % de descuento).
//   - Los llaveros usan los 5 modelos de «Llavero de acrílico con foto». «Nuestra canción» trae el cuadro de 20x30 con marco Gris o Beige
//     (los dos cuestan $10.990 como cuadro suelto, por eso el combo da el descuento real de la tira). «Aniversario soñado» y «Amor eterno» traen el cuadro
//     de 20x30 o de 21x29 (mismo precio) con los 4 colores de marco; el cliente elige el tamaño.
//   - El marco comparte el stock de los demás cuadros (STOCK_MARCOS en ocultos.js): marco:{ tamano:"Tamaño", modelo:"Color del marco" }, o con el tamaño fijo en «Nuestra canción».
//   - La flor eterna de los combos es siempre una rosa (la única que cabe en la caja): no se elige.
//   - «Amor eterno» tiene envío gratis dentro de Santiago (envioGratis SIN "todoChile": en periferia y regiones el transporte se paga al recibir).
//   - Los combos con cuadro muestran la foto del diseño elegido (las de los cuadros personalizados) y las láminas con todos los diseños; el 6, también el calendario elegido.
//     Eso se arma más abajo, después de la lista de productos (bloque «Vista previa de los combos con cuadro»).
//   - "notaFotos" dice cuántas fotos hay que enviar después de pagar (reemplaza a «tu foto o diseño» en la nota de la tarjeta).
//   - La primera foto de cada combo es su afiche; después van las fotos reales (y la caja en los combos 4, 5 y 6).
//   - Al terminar San Valentín, se esconden desde ocultos.js (Categoría: Combos San Valentín). La página /regalos-de-san-valentin/ sigue publicada.
// ===========================================================
const COMBO_MODELOS_LLAVERO = ["Rectangular facetado","Redondo","Corazón","Cuadrado","Rectangular curvo"];
const COMBO_COLORES_MARCO = ["Blanco","Negro","Madera clara","Madera naranjo"];
const COMBO_COLORES_MARCO_SPOTIFY = ["Gris","Beige"];
const COMBO_MARCO_FIJO = { tamanoFijo:"20x30", modelo:"Color del marco" };
// «Cuadro» de los combos 5 y 6: cuál de los cuadros se pone, cuántos diseños tiene cada uno, el tamaño (mismo precio) y el color del marco.
const COMBO_OPCIONES_CUADRO = [
  { nombre:"Cuadro", valores:["Enamorados","San Valentín","Spotify"] },
  { nombre:"Número de diseño", dependeDe:"Cuadro", valoresPorPadre:{ "Enamorados":rango(1, 19), "San Valentín":rango(1, 12), "Spotify":rango(1, 14) } },
  { nombre:"Tamaño", valores:["20x30","21x29"] },
  { nombre:"Color del marco", valores:COMBO_COLORES_MARCO }
];
function crearComboSanValentin({ id, nombre, descripcion, imagen, alt, opciones, ...extra }) {
  return {
    id, categoria:"Combos San Valentín", nombre, descripcion, imagen, alt,
    vistaGrande:true, fotosGrandes:{ sufijo:"-grande", salvo:[] },
    opciones,
    personalizable:true,
    ...extra
  };
}

const TODOS_LOS_PRODUCTOS = [

  // --- Cuadro + foto: 5 productos, uno por tipo de marco ---
  // El tamaño (y, cuando hay varios, el color del marco) se eligen en la tarjeta. Para cambiar un precio, cambia el número de "precios";
  // para sacar o agregar un color, edita "colores".
  crearCuadroConFotoPorMarco({ id:"cuadro-foto-marco-cafe-con-blanco", nombre:"Cuadro + foto marco café con blanco",
    descripcion:"Cuadro con foto en marco de madera café con blanco, en 4 tamaños: 10x15, 13x18, 15x20 y 18x24 cm. Imprimimos tu fotografía y la ponemos en el marco. Elige el tamaño.",
    precios:{ "10x15":3500, "13x18":4500, "15x20":5500, "18x24":6000 },
    imagen:FOTO_CAFE_CON_BLANCO, alt:ALT_CAFE_CON_BLANCO, marcoFijo:"Café con blanco" }),

  crearCuadroConFotoPorMarco({ id:"cuadro-foto-marco-cafe", nombre:"Cuadro + foto marco café",
    descripcion:"Cuadro con foto en marco de madera color café, en 2 tamaños: 13x18 y 18x24 cm. Imprimimos tu fotografía y la ponemos en el marco. Elige el tamaño.",
    precios:{ "13x18":4500, "18x24":6000 },
    imagen:FOTO_CAFE, alt:ALT_CAFE, marcoFijo:"Café" }),

  crearCuadroConFotoPorMarco({ id:"cuadro-foto-marco-blanco-negro-madera", nombre:"Cuadro + foto marco blanco, negro o madera",
    descripcion:"Cuadro con foto en marco blanco, negro, madera clara o madera naranjo, en 3 tamaños: 20x30, 21x29 y 30x40 cm. Imprimimos tu fotografía y la ponemos en el marco. Elige el tamaño y el color del marco.",
    precios:{ "20x30":9990, "21x29":9990, "30x40":12990 }, colores:COLORES_4,
    imagen:FOTO_4_COLORES, alt:ALT_4_COLORES }),

  crearCuadroConFoto({ medida:"20x30", nombreExtra:" gris o beige", idExtra:"-gris-beige", precio:10990,
    descripcion:"Cuadro con foto de 20x30 cm: imprimimos tu fotografía en un marco gris o beige. Elige el color del marco.",
    colores:["Gris","Beige"], imagen:FOTO_GRIS_BEIGE, alt:ALT_GRIS_BEIGE,
    vistaGrande:true, fotosGrandes:{ sufijo:"-grande", salvo:[] } }),

  crearCuadroConFoto({ medida:"33x48", precio:16990,
    descripcion:"Cuadro grande con foto de 33x48 cm: imprimimos tu fotografía en un marco color café.",
    colores:["Café"], imagen:FOTO_CAFE_33X48, alt:ALT_CAFE_33X48,
    vistaGrande:true, fotosGrandes:{ sufijo:"-grande", salvo:[] } }),

  // --- Cuadros personalizados ---
  // Navidad: 12 diseños, 4 tamaños y 7 colores de marco; la foto cambia según el diseño y el marco que se elige.
  crearCuadroPersonalizadoPorMarco({ id:"cuadro-navideno", nombre:"Cuadro personalizado navideño",
    descripcion:"Cuadro grande de Navidad con tu diseño navideño personalizado. Elige entre 12 diseños, en tamaños 20x30, 21x29, 30x40 y 33x48 cm, con marco blanco, negro, madera clara, madera naranjo, gris, beige o café. El diseño 12 es horizontal.",
    imagen:["imagenes/cuadro-navidad-personalizado-afiche.webp","imagenes/cuadro-navidad-disenos-1-6.webp","imagenes/cuadro-navidad-disenos-7-12.webp"],
    alt:"Cuadros personalizados de Navidad con fotos de familia en distintos diseños y marcos, bajo el título «Feliz Navidad»",
    fotosGrandes:{ sufijo:"-grande", salvo:[] },
    disenos:12,
    mockups:{
      "4-colores":"imagenes/cuadro-navidad-diseno-{n}-20x30-21x29-30x40-marco-blanco-negro-madera.webp",
      "gris-beige":"imagenes/cuadro-navidad-diseno-{n}-20x30-marco-gris-y-beige.webp",
      "cafe-33x48":"imagenes/cuadro-navidad-diseno-{n}-33x48-marco-cafe.webp"
    } }),

  crearCuadroPersonalizadoPorMarco({ id:"cuadro-enamorados", nombre:"Cuadro personalizado enamorados",
    descripcion:"Cuadro grande para enamorados con tu diseño y las fotos de tu pareja, ideal para un aniversario o San Valentín. Elige entre 19 diseños, en tamaños 20x30, 21x29, 30x40 y 33x48 cm, con marco blanco, negro, madera clara, madera naranjo, gris, beige o café.",
    imagen:["imagenes/cuadro-enamorados-personalizado-afiche.webp","imagenes/cuadro-enamorados-disenos-1-6.webp","imagenes/cuadro-enamorados-disenos-7-12.webp","imagenes/cuadro-enamorados-disenos-13-18.webp","imagenes/cuadro-enamorados-disenos-19.webp"],
    alt:"Cuadros personalizados de enamorados y aniversario con fotos de pareja en distintos diseños y marcos, bajo el título «Nuestra Historia»",
    fotosGrandes:{ sufijo:"-grande", salvo:[] },
    disenos:19,
    mockups:{
      "4-colores":"imagenes/cuadro-enamorados-diseno-{n}-20x30-21x29-30x40-marco-blanco-negro-madera.webp",
      "gris-beige":"imagenes/cuadro-enamorados-diseno-{n}-20x30-marco-gris-y-beige.webp",
      "cafe-33x48":"imagenes/cuadro-enamorados-diseno-{n}-33x48-marco-cafe.webp"
    } }),

  crearCuadroPersonalizadoPorMarco({ id:"cuadro-sanvalentin", nombre:"Cuadro personalizado San Valentín",
    descripcion:"Cuadro grande para San Valentín con tu diseño y las fotos de tu pareja, ideal para regalar el 14 de febrero. Elige entre 12 diseños, en tamaños 20x30, 21x29, 30x40 y 33x48 cm, con marco blanco, negro, madera clara, madera naranjo, gris, beige o café. Los diseños 5 y 6 son horizontales.",
    imagen:["imagenes/cuadro-san-valentin-personalizado-afiche.webp","imagenes/cuadro-san-valentin-disenos-1-6.webp","imagenes/cuadro-san-valentin-disenos-7-12.webp"],
    alt:"Cuadros personalizados de San Valentín con fotos de pareja en distintos diseños y marcos, bajo el título «Feliz San Valentín»",
    fotosGrandes:{ sufijo:"-grande", salvo:[] },
    disenos:12,
    mockups:{
      "4-colores":"imagenes/cuadro-san-valentin-diseno-{n}-20x30-21x29-30x40-marco-blanco-negro-madera.webp",
      "gris-beige":"imagenes/cuadro-san-valentin-diseno-{n}-20x30-marco-gris-y-beige.webp",
      "cafe-33x48":"imagenes/cuadro-san-valentin-diseno-{n}-33x48-marco-cafe.webp"
    } }),

  crearCuadroPersonalizadoPorMarco({ id:"cuadro-diamadre", nombre:"Cuadro personalizado Día de la Madre",
    descripcion:"Cuadro grande para regalar a mamá en el Día de la Madre, con tu diseño y tus fotos. Elige entre 12 diseños, en tamaños 20x30, 21x29, 30x40 y 33x48 cm, con marco blanco, negro, madera clara, madera naranjo, gris, beige o café. Los diseños 1 y 2 son verticales y del 3 al 12 son horizontales.",
    imagen:["imagenes/cuadro-dia-de-la-madre-personalizado-afiche.webp","imagenes/cuadro-dia-de-la-madre-mama-disenos-1-6.webp","imagenes/cuadro-dia-de-la-madre-mama-disenos-7-12.webp"],
    alt:"Cuadros personalizados para el Día de la Madre con fotos de mamás con sus hijos en distintos diseños y marcos, bajo el título «Feliz Día, Mamá»",
    fotosGrandes:{ sufijo:"-grande", salvo:[] },
    disenos:12,
    mockups:{
      "4-colores":"imagenes/cuadro-dia-de-la-madre-mama-diseno-{n}-20x30-21x29-30x40-marco-blanco-negro-madera.webp",
      "gris-beige":"imagenes/cuadro-dia-de-la-madre-mama-diseno-{n}-20x30-marco-gris-y-beige.webp",
      "cafe-33x48":"imagenes/cuadro-dia-de-la-madre-mama-diseno-{n}-33x48-marco-cafe.webp"
    } }),

  crearCuadroPersonalizadoPorMarco({ id:"cuadro-diapadre", nombre:"Cuadro personalizado Día del Padre",
    descripcion:"Cuadro grande para regalar a papá, a un abuelo o a un futuro papá en el Día del Padre, con tu diseño y tus fotos. Elige entre 17 diseños, en tamaños 20x30, 21x29, 30x40 y 33x48 cm, con marco blanco, negro, madera clara, madera naranjo, gris, beige o café. Los diseños 6, 7, 9, 10, 12 y 13 son horizontales.",
    imagen:["imagenes/cuadro-dia-del-padre-personalizado-afiche.webp","imagenes/cuadro-dia-del-padre-papa-disenos-1-6.webp","imagenes/cuadro-dia-del-padre-papa-disenos-7-12.webp","imagenes/cuadro-dia-del-padre-papa-disenos-13-17.webp"],
    alt:"Cuadros personalizados para el Día del Padre con fotos de papás con sus hijos en distintos diseños y marcos, bajo el título «Feliz Día, Papá»",
    fotosGrandes:{ sufijo:"-grande", salvo:[] },
    disenos:17,
    mockups:{
      "4-colores":"imagenes/cuadro-dia-del-padre-papa-diseno-{n}-20x30-21x29-30x40-marco-blanco-negro-madera.webp",
      "gris-beige":"imagenes/cuadro-dia-del-padre-papa-diseno-{n}-20x30-marco-gris-y-beige.webp",
      "cafe-33x48":"imagenes/cuadro-dia-del-padre-papa-diseno-{n}-33x48-marco-cafe.webp"
    } }),

  crearCuadroPersonalizadoPorMarco({ id:"cuadro-spotify", nombre:"Cuadro personalizado Spotify",
    descripcion:"Cuadro grande con tu canción favorita en formato placa Spotify, con tu foto y los datos de tu canción. Elige entre 14 diseños, en tamaños 20x30, 21x29, 30x40 y 33x48 cm, con marco blanco, negro, madera clara, madera naranjo, gris, beige o café.",
    imagen:["imagenes/cuadro-spotify-personalizado-afiche.webp","imagenes/cuadro-spotify-disenos-1-6.webp","imagenes/cuadro-spotify-disenos-7-12.webp","imagenes/cuadro-spotify-disenos-13-14.webp"],
    alt:"Cuadros personalizados Spotify con la foto de una pareja y una placa de canción en distintos marcos, bajo el título «Tu Canción Favorita»",
    fotosGrandes:{ sufijo:"-grande", salvo:[] },
    disenos:14,
    mockups:{
      "4-colores":"imagenes/cuadro-spotify-diseno-{n}-20x30-21x29-30x40-marco-blanco-negro-madera.webp",
      "gris-beige":"imagenes/cuadro-spotify-diseno-{n}-20x30-marco-gris-y-beige.webp",
      "cafe-33x48":"imagenes/cuadro-spotify-diseno-{n}-33x48-marco-cafe.webp"
    } }),

  crearCuadroPersonalizadoPorMarco({ id:"cuadro-nacimiento", nombre:"Cuadro personalizado nacimiento",
    descripcion:"Cuadro grande para anunciar o recordar el nacimiento de tu bebé, con su nombre, fecha, talla, peso, hora y las fotos del recién nacido. Elige entre 15 diseños con animalitos del bosque, en tamaños 20x30, 21x29, 30x40 y 33x48 cm, con marco blanco, negro, madera clara, madera naranjo, gris, beige o café.",
    imagen:["imagenes/cuadro-recien-nacido-personalizado-afiche.webp","imagenes/cuadro-nacimiento-bebe-disenos-1-6.webp","imagenes/cuadro-nacimiento-bebe-disenos-7-12.webp","imagenes/cuadro-nacimiento-bebe-disenos-13-15.webp"],
    alt:"Cuadros personalizados de nacimiento con fotos de un recién nacido en distintos diseños y marcos, bajo el título «Hola, Mundo»",
    fotosGrandes:{ sufijo:"-grande", salvo:[] },
    disenos:15,
    mockups:{
      "4-colores":"imagenes/cuadro-nacimiento-bebe-diseno-{n}-20x30-21x29-30x40-marco-blanco-negro-madera.webp",
      "gris-beige":"imagenes/cuadro-nacimiento-bebe-diseno-{n}-20x30-marco-gris-y-beige.webp",
      "cafe-33x48":"imagenes/cuadro-nacimiento-bebe-diseno-{n}-33x48-marco-cafe.webp"
    } }),

  crearCuadroPersonalizadoPorMarco({ id:"cuadro-cumpleanos", nombre:"Cuadro personalizado cumpleaños",
    descripcion:"Cuadro grande de cumpleaños con tu diseño y las fotos de quien cumple años, ideal para regalar a una amiga, a tu pareja, a un familiar o para unos 15 años. Elige entre 20 diseños de feliz cumpleaños, en tamaños 20x30, 21x29, 30x40 y 33x48 cm, con marco blanco, negro, madera clara, madera naranjo, gris, beige o café.",
    imagen:["imagenes/cuadro-cumpleanos-personalizado-afiche.webp","imagenes/cuadro-cumpleanos-disenos-1-6.webp","imagenes/cuadro-cumpleanos-disenos-7-12.webp","imagenes/cuadro-cumpleanos-disenos-13-18.webp","imagenes/cuadro-cumpleanos-disenos-19-20.webp"],
    alt:"Cuadros personalizados de cumpleaños con fotos de amigas, pareja y familia en distintos diseños y marcos, bajo el título «Feliz Cumpleaños»",
    fotosGrandes:{ sufijo:"-grande", salvo:[] },
    disenos:20,
    mockups:{
      "4-colores":"imagenes/cuadro-cumpleanos-diseno-{n}-20x30-21x29-30x40-marco-blanco-negro-madera.webp",
      "gris-beige":"imagenes/cuadro-cumpleanos-diseno-{n}-20x30-marco-gris-y-beige.webp",
      "cafe-33x48":"imagenes/cuadro-cumpleanos-diseno-{n}-33x48-marco-cafe.webp"
    } }),

  crearCuadroPersonalizadoPorMarco({ id:"cuadro-dianino", nombre:"Cuadro personalizado Día del Niño",
    descripcion:"Cuadro grande para regalar en el Día del Niño y el Día de la Niña, con tu diseño y las fotos de tu hijo o hija. Elige entre 14 diseños con personajes de dibujos animados, para niño y para niña, en tamaños 20x30, 21x29, 30x40 y 33x48 cm, con marco blanco, negro, madera clara, madera naranjo, gris, beige o café.",
    imagen:["imagenes/cuadro-dia-del-nino-personalizado-afiche.webp","imagenes/cuadro-dia-del-nino-ninos-disenos-1-6.webp","imagenes/cuadro-dia-del-nino-ninos-disenos-7-12.webp","imagenes/cuadro-dia-del-nino-ninos-disenos-13-14.webp"],
    alt:"Cuadros personalizados para el Día del Niño con fotos de niños y personajes de dibujos animados en distintos marcos, bajo el título «Feliz Día del Niño»",
    fotosGrandes:{ sufijo:"-grande", salvo:[] },
    disenos:14,
    mockups:{
      "4-colores":"imagenes/cuadro-dia-del-nino-ninos-diseno-{n}-20x30-21x29-30x40-marco-blanco-negro-madera.webp",
      "gris-beige":"imagenes/cuadro-dia-del-nino-ninos-diseno-{n}-20x30-marco-gris-y-beige.webp",
      "cafe-33x48":"imagenes/cuadro-dia-del-nino-ninos-diseno-{n}-33x48-marco-cafe.webp"
    } }),

  crearCuadroPersonalizadoPorMarco({ id:"cuadro-funebre", nombre:"Cuadro personalizado fúnebre",
    descripcion:"Cuadro grande como homenaje o recuerdo de un ser querido, con su foto, su nombre y las fechas. Elige entre 10 diseños fúnebres, en tamaños 20x30, 21x29, 30x40 y 33x48 cm, con marco blanco, negro, madera clara, madera naranjo, gris, beige o café.",
    imagen:["imagenes/cuadro-funebre-personalizado-afiche.webp","imagenes/cuadro-funebre-recuerdo-disenos-1-6.webp","imagenes/cuadro-funebre-recuerdo-disenos-7-10.webp"],
    alt:"Cuadros personalizados fúnebres con la foto de un ser querido y el texto «En memoria de», entre velas y flores blancas, bajo el título «Siempre en Nuestro Corazón»",
    fotosGrandes:{ sufijo:"-grande", salvo:[] },
    disenos:10,
    mockups:{
      "4-colores":"imagenes/cuadro-funebre-recuerdo-diseno-{n}-20x30-21x29-30x40-marco-blanco-negro-madera.webp",
      "gris-beige":"imagenes/cuadro-funebre-recuerdo-diseno-{n}-20x30-marco-gris-y-beige.webp",
      "cafe-33x48":"imagenes/cuadro-funebre-recuerdo-diseno-{n}-33x48-marco-cafe.webp"
    } }),

  // Graduación se cotiza (no tiene precio ni carrito): la persona responde el formulario de abajo y se arma un mensaje de WhatsApp.
  // Sin selector de tamaño ni de marco: las fotos se van alternando solas para mostrar la variedad (portada, los 12 diseños juntos
  // y los 12 diseños enmarcados). Las fotos grandes (zoom) llevan el sufijo -grande; la portada no tiene.
  { id:"cuadro-graduacion", categoria:"Cuadros personalizados", nombre:"Cuadro personalizado graduación",
    descripcion:"Cuadros de graduación personalizados, de un niño o de todo el curso, con 12 diseños. Arma tu cotización (cantidad de niños, servicio fotográfico, diseño, cuadro de familia y accesorios) y la recibes por WhatsApp.",
    imagen:[
      "imagenes/cuadro-graduacion-personalizado-afiche.webp",
      "imagenes/cuadro-graduacion-disenos-1-6.webp",
      "imagenes/cuadro-graduacion-disenos-7-12.webp",
      "imagenes/cuadro-graduacion-diseno-1-20x30-21x29-30x40-marco-blanco-negro-madera.webp",
      "imagenes/cuadro-graduacion-diseno-7-20x30-marco-gris-y-beige.webp",
      "imagenes/cuadro-graduacion-diseno-2-33x48-marco-cafe.webp",
      "imagenes/cuadro-graduacion-diseno-8-20x30-21x29-30x40-marco-blanco-negro-madera.webp",
      "imagenes/cuadro-graduacion-diseno-3-20x30-marco-gris-y-beige.webp",
      "imagenes/cuadro-graduacion-diseno-9-33x48-marco-cafe.webp",
      "imagenes/cuadro-graduacion-diseno-4-20x30-21x29-30x40-marco-blanco-negro-madera.webp",
      "imagenes/cuadro-graduacion-diseno-10-20x30-marco-gris-y-beige.webp",
      "imagenes/cuadro-graduacion-diseno-5-33x48-marco-cafe.webp",
      "imagenes/cuadro-graduacion-diseno-11-20x30-21x29-30x40-marco-blanco-negro-madera.webp",
      "imagenes/cuadro-graduacion-diseno-6-20x30-marco-gris-y-beige.webp",
      "imagenes/cuadro-graduacion-diseno-12-33x48-marco-cafe.webp"
    ],
    alt:"Cuadros personalizados de graduación con fotos de graduados en distintos diseños y marcos, bajo el título «Feliz Graduación»",
    vistaGrande:true,
    fotosGrandes:{ sufijo:"-grande", salvo:[] },
    fotosAutomaticas:{ cadaMs:3500 },
    galeriaLarga:true,   // 15 fotos: en computador la tira de miniaturas mide lo mismo que la foto y se desliza
    opciones:[],
    accionPersonalizada:{
      tipo:"whatsapp",
      mensaje:"Hola! Estoy interesad@ en cotizar un cuadro para la graduación de mi hij@."
    },
    cotizador:{
      titulo:"Arma tu cotización",
      intro:"Responde estas preguntas y se arma tu mensaje para cotizar por WhatsApp. Todavía no se cobra nada.",
      campos:[
        { id:"ninos", tipo:"numero", etiqueta:"¿Cuántos niños son?", resumen:"Cantidad de niños", min:1, max:999, placeholder:"Ej.: 25",
          error:"Escribe cuántos niños son (un número, por ejemplo 25)." },
        { id:"fotografico", tipo:"sino", etiqueta:"¿Necesita servicio fotográfico?", resumen:"Servicio fotográfico",
          si:[
            { id:"fotosPorCuadro", tipo:"numero", etiqueta:"¿Cuántas fotos van por cuadro?", resumen:"Fotos por cuadro", min:1, max:10, placeholder:"Ej.: 3",
              ayuda:"Por ejemplo: niño solo + curso + familia son 3 fotos.", error:"Escribe cuántas fotos van por cuadro (un número, por ejemplo 3)." },
            { id:"fotosTipos", tipo:"checks", etiqueta:"¿Cuáles fotos? (opcional)", resumen:"Tipos de foto", opciones:["Niño solo","Curso","Familia","Otra"] }
          ],
          no:[
            { tipo:"aviso", texto:"Debes enviarnos tus fotografías a <strong>venta.accesorizate@gmail.com</strong> en un archivo <strong>.rar</strong>. Si una foto está borrosa, es de mala calidad o tiene algún defecto, <strong>no nos hacemos responsables</strong>." },
            { id:"entiendeFotos", tipo:"confirmar", etiqueta:"Entiendo y enviaré mis fotografías a venta.accesorizate@gmail.com en un archivo .rar",
              resumen:"Enviaré mis fotografías a venta.accesorizate@gmail.com en un archivo .rar y entiendo que no se responde por fotos borrosas, de mala calidad o con algún defecto",
              error:"Marca la casilla para confirmar que lo entiendes." }
          ] },
        { id:"diseno", tipo:"sino", etiqueta:"¿Desea incluir diseño?", resumen:"Incluir diseño",
          ayuda:"El diseño es la elaboración de tu cuadro a medida. Para hacerlo se toma en cuenta la cantidad de niños, si lo quieres con la temática del colegio o de la universidad y la cantidad de fotos.",
          si:[
            { id:"institucion", tipo:"texto", etiqueta:"Colegio o universidad para la temática (opcional)", resumen:"Colegio o universidad", max:80, placeholder:"Nombre del colegio o de la universidad" }
          ] },
        { id:"familiar", tipo:"sino", etiqueta:"¿Desea añadir un cuadro adicional exclusivamente de familia?", resumen:"Cuadro adicional solo de familia" },
        { id:"accesorio", tipo:"checks", etiqueta:"¿Desea añadir un accesorio adicional?", resumen:"Accesorio adicional", ninguno:"Ninguno",
          ayuda:"Es opcional: puedes marcar uno o varios.", opciones:["Peluche","Rosas eternas","Ramo de flores eternas","Llaveros","Sets de fotografías"] },
        { id:"comentarios", tipo:"textarea", etiqueta:"¿Algo más que debamos saber? (opcional)", resumen:"Comentarios", max:300,
          placeholder:"Por ejemplo: fecha de la ceremonia o fecha en que lo necesitas." }
      ]
    },
    sinPrecio:true,
    personalizable:false },

  { id:"stickers-anime", categoria:"Stickers", nombre:"Set de stickers anime",
    descripcion:"Elige el tamaño (con su cantidad aproximada) y el diseño.",
    // Portada con una foto adicional (el set completo); al elegir un diseño se muestra la foto de ese diseño.
    imagen:["imagenes/sticker-anime-portada.webp","imagenes/sticker-anime-set.webp"],
    alt:"Set de stickers anime en bolsa, con stickers sueltos alrededor", grupoPrecio:"Tamaño / cantidad",
    precios:{ "5cm (15-20 unidades)":1000, "8cm (7-8 unidades)":1000, "12cm (5 unidades)":1500 },
    opciones:[
      { nombre:"Tamaño / cantidad", valores:["5cm (15-20 unidades)","8cm (7-8 unidades)","12cm (5 unidades)"] },
      { nombre:"Diseño", valores:["1","2","3","4","5","6","7"] }
    ],
    imagenesPorOpcion:{ "Diseño":{
      "1":"imagenes/sticker-anime-diseno-1.webp", "2":"imagenes/sticker-anime-diseno-2.webp",
      "3":"imagenes/sticker-anime-diseno-3.webp", "4":"imagenes/sticker-anime-diseno-4.webp",
      "5":"imagenes/sticker-anime-diseno-5.webp", "6":"imagenes/sticker-anime-diseno-6.webp",
      "7":"imagenes/sticker-anime-diseno-7.webp"
    } },
    personalizable:false },

  { id:"stickers-caricaturas", categoria:"Stickers", nombre:"Set de stickers caricaturas",
    descripcion:"Elige el tamaño (con su cantidad aproximada) y el diseño.",
    imagen:["imagenes/sticker-caricaturas-portada.webp","imagenes/sticker-caricaturas-set.webp"], grupoPrecio:"Tamaño / cantidad",
    precios:{ "5cm (15-20 unidades)":1000, "8cm (7-8 unidades)":1000, "12cm (5 unidades)":1500 },
    opciones:[
      { nombre:"Tamaño / cantidad", valores:["5cm (15-20 unidades)","8cm (7-8 unidades)","12cm (5 unidades)"] },
      { nombre:"Diseño", valores:["1","2","3"] }
    ],
    imagenesPorOpcion:{ "Diseño":{
      "1":"imagenes/sticker-caricaturas-diseno-1.webp", "2":"imagenes/sticker-caricaturas-diseno-2.webp",
      "3":"imagenes/sticker-caricaturas-diseno-3.webp"
    } },
    personalizable:false },

  { id:"stickers-animales", categoria:"Stickers", nombre:"Set de stickers animales",
    descripcion:"Elige el tamaño (con su cantidad aproximada) y el diseño.",
    imagen:["imagenes/sticker-animales-portada.webp","imagenes/sticker-animales-set.webp"], grupoPrecio:"Tamaño / cantidad",
    precios:{ "5cm (15-20 unidades)":1000, "8cm (7-8 unidades)":1000, "12cm (5 unidades)":1500 },
    opciones:[
      { nombre:"Tamaño / cantidad", valores:["5cm (15-20 unidades)","8cm (7-8 unidades)","12cm (5 unidades)"] },
      { nombre:"Diseño", valores:["Gatitos","Dinosaurios"] }
    ],
    imagenesPorOpcion:{ "Diseño":{
      "Gatitos":"imagenes/sticker-animales-gatitos.webp", "Dinosaurios":"imagenes/sticker-animales-dinosaurios.webp"
    } },
    personalizable:false },

  // Stickers de temporada: hoy Halloween. Tiene los mismos tamaños y precios que los otros sets.
  // Cuando tengas Navidad, duplica este bloque (otro id, nombre y foto) o cambia la foto y el nombre.
  { id:"stickers-halloween", categoria:"Stickers", nombre:"Set de stickers de Halloween",
    descripcion:"Set de stickers de temporada con diseños de Halloween. Elige el tamaño (con su cantidad aproximada).",
    imagen:"imagenes/sticker-temporada-halloween.webp",
    alt:"Set de stickers de Halloween en bolsa, con calabazas, gatos y fantasmas", grupoPrecio:"Tamaño / cantidad",
    precios:{ "5cm (15-20 unidades)":1000, "8cm (7-8 unidades)":1000, "12cm (5 unidades)":1500 },
    opciones:[
      { nombre:"Tamaño / cantidad", valores:["5cm (15-20 unidades)","8cm (7-8 unidades)","12cm (5 unidades)"] }
    ],
    personalizable:false },

  // Stickers con tu logo: precios por medida, pack y acabado (tablas al comienzo de este archivo).
  crearStickersPersonalizados(),

  // Medida personalizada: se cotiza por WhatsApp (sin precio ni carrito).
  { id:"stickers-medida-personalizada", categoria:"Stickers personalizados", nombre:"Stickers con medida personalizada",
    descripcion:"¿Necesitas otra medida? Cuéntanos el tamaño y la cantidad por WhatsApp y te cotizamos.",
    imagen:["imagenes/stickers-personalizados-3-a-6-cm.webp","imagenes/stickers-personalizados-7-a-9-cm.webp"],
    alt:"Hojas de stickers circulares con un logo de ejemplo, en tamaños de 3x3 a 9x9 cm",
    opciones:[
      { nombre:"Forma", valores:["Circular","Cuadrado"] },
      { nombre:"Acabado", valores:["Troquelado","Sin troquelar"] }
    ],
    accionPersonalizada:{
      tipo:"whatsapp",
      mensaje:"Hola! Quiero cotizar stickers con una medida personalizada."
    },
    sinPrecio:true,
    personalizable:false },

  { id:"posters", categoria:"Posters", nombre:"Poster",
    descripcion:"Elige tamaño y acabado.",
    imagen:"imagenes/posters-anime-kpop-futbol-portada.webp",
    alt:"Posters personalizados de anime, K-pop y fútbol en distintos tamaños",
    opciones:[
      { nombre:"Tamaño", valores:["21x29","29x42","33x48"] },
      { nombre:"Acabado", dependeDe:"Tamaño", valoresPorPadre:{
          "21x29":["Sin acabado","Laminado","Plastificado"],
          "29x42":["Sin acabado","Laminado","Plastificado"],
          "33x48":["Sin acabado"]
        }
      }
    ],
    combinacionPrecio:["Tamaño","Acabado"],
    preciosPorCombinacion:{
      "21x29|Sin acabado":1000,
      "21x29|Laminado":2000,
      "21x29|Plastificado":2000,
      "29x42|Sin acabado":1500,
      "29x42|Laminado":3000,
      "29x42|Plastificado":3000,
      "33x48|Sin acabado":2000
    },
    personalizable:true },

  // Fotografías impresas: dos productos con los precios de FOTO_PRECIOS (arriba). La impresión full llega hasta el A3; la de borde blanco, hasta el A3+.
  crearFotografia({ id:"fotografia-impresion-full", nombre:"Fotografía impresión full, sin bordes",
    descripcion:"Fotos impresas a pantalla completa, sin bordes, en 10x15, 13x18, 15x21, 21x29 y A3. Elige el tamaño y la cantidad: mientras más fotos, menos pagas por cada una. Envío gratis dentro de Santiago desde 100 fotos en los tamaños pequeños y desde 50 en 21x29 y A3.",
    imagen:"imagenes/fotografia-impresion-full-sin-bordes-afiche.webp",
    alt:"Fotos impresas a pantalla completa, sin bordes, en cinco tamaños: 10x15, 13x18, 15x21, 21x29 y A3, con fotos de familia y de un recién nacido",
    tamanos:["10x15","13x18","15x21","21x29","A3 (30x42)"] }),
  crearFotografia({ id:"fotografia-borde-blanco", nombre:"Fotografía con borde blanco",
    descripcion:"Fotos impresas con un fino borde blanco, en 10x15, 13x18, 15x21, 21x29, A3 y A3+. Elige el tamaño y la cantidad: mientras más fotos, menos pagas por cada una. Envío gratis dentro de Santiago desde 100 fotos en los tamaños pequeños y desde 50 en 21x29, A3 y A3+.",
    imagen:"imagenes/fotografia-impresa-borde-blanco-afiche.webp",
    alt:"Fotos impresas con un fino borde blanco colgadas de un cordel con pinzas de madera, en seis tamaños de 10x15 a 33x48 cm",
    tamanos:["10x15","13x18","15x21","21x29","A3 (30x42)","A3+ (33x48)"] }),

  // Fotos y tiras estilo Polaroid (6 productos). La foto mide 5,5x8,5 cm y la tira 5,5x21 cm (3 fotos por tira).
  crearPolaroid({ id:"polaroid-normal", nombre:"Foto Polaroid normal 5,5x8,5 cm",
    descripcion:"Fotos estilo Polaroid de 5,5x8,5 cm (5.5x8.5), impresas con tus fotos y sin laminado. Elige la cantidad.",
    imagenes:["imagenes/foto-polaroid-normal-afiche.webp","imagenes/fotos-polaroid-normales-sobre-mesa-de-madera.webp","imagenes/fotos-polaroid-normales-junto-a-un-florero.webp","imagenes/fotos-polaroid-normales-colgadas-de-un-cordel.webp","imagenes/fotos-polaroid-normales-en-marco-de-madera.webp","imagenes/fotos-polaroid-normales-mural-corazon-con-luces.webp","imagenes/fotos-polaroid-normales-con-corazones-y-luces.webp"],
    alt:"Fotos estilo Polaroid normales en formato clásico, con borde blanco, sobre un fondo rosado con corazones",
    precios:{ 10:1990, 35:5990, 50:7990, 100:11990 } }),
  crearPolaroid({ id:"polaroid-laminada", nombre:"Foto Polaroid laminada 5,5x8,5 cm",
    descripcion:"Fotos estilo Polaroid de 5,5x8,5 cm (5.5x8.5) con laminado protector. Elige la cantidad.",
    imagenes:["imagenes/foto-polaroid-laminada-afiche.webp","imagenes/fotos-polaroid-laminadas-sobre-superficie-gris.webp","imagenes/fotos-polaroid-laminadas-sobre-mesa-de-madera.webp","imagenes/fotos-polaroid-laminadas-colgadas-de-un-cordel.webp"],
    alt:"Tres fotos estilo Polaroid con laminado protector sobre un fondo azul con gotas de agua",
    precios:{ 10:2990, 35:8990, 50:11990, 100:19990 } }),
  crearPolaroid({ id:"polaroid-imantada", nombre:"Foto Polaroid imantada 5,5x8,5 cm",
    descripcion:"Fotos estilo Polaroid de 5,5x8,5 cm (5.5x8.5) con imán por detrás, listas para pegar en el refrigerador. Elige la cantidad.",
    imagenes:["imagenes/foto-polaroid-imantada-afiche.webp","imagenes/fotos-polaroid-imantadas-en-refrigerador-blanco.webp","imagenes/fotos-polaroid-imantadas-con-su-iman-trasero.webp","imagenes/fotos-polaroid-imantadas-en-refrigerador-celeste.webp","imagenes/fotos-polaroid-imantadas-corazon-en-refrigerador.webp"],
    alt:"Fotos estilo Polaroid con imán pegadas en un refrigerador verde agua, junto al imán negro de la parte trasera",
    precios:{ 10:3990, 20:6990, 35:10990, 50:14990 } }),
  crearPolaroid({ id:"polaroid-tira-normal", nombre:"Tira Polaroid normal de 3 fotos 5,5x21 cm",
    descripcion:"Tiras estilo Polaroid de 5,5x21 cm (5.5x21) con 3 fotos cada una, sin laminado. Elige la cantidad de tiras.",
    imagenes:["imagenes/foto-polaroid-tira-normal-afiche.webp","imagenes/tiras-polaroid-normales-sobre-superficie-gris.webp","imagenes/tiras-polaroid-normales-junto-a-un-florero.webp","imagenes/tiras-polaroid-normales-colgadas-de-un-cordel.webp","imagenes/tiras-polaroid-normales-en-marco-negro.webp"],
    alt:"Tres tiras estilo Polaroid con tres fotos cada una frente a una cortina roja",
    precios:{ 1:990, 3:2490, 10:6490, 25:13990 } }),
  crearPolaroid({ id:"polaroid-tira-laminada", nombre:"Tira Polaroid laminada de 3 fotos 5,5x21 cm",
    descripcion:"Tiras estilo Polaroid de 5,5x21 cm (5.5x21) con 3 fotos cada una y laminado protector. Elige la cantidad de tiras.",
    imagenes:["imagenes/foto-polaroid-tira-laminada-afiche.webp","imagenes/tiras-polaroid-laminadas-sobre-mesa-de-madera.webp","imagenes/tiras-polaroid-laminadas-sobre-superficie-gris.webp","imagenes/tiras-polaroid-laminadas-como-marcapaginas.webp"],
    alt:"Tres tiras estilo Polaroid laminadas con tres fotos cada una sobre un fondo morado con gotas de agua",
    precios:{ 1:1490, 3:3990, 10:9990, 25:21990 } }),
  crearPolaroid({ id:"polaroid-tira-imantada", nombre:"Tira Polaroid imantada de 3 fotos 5,5x21 cm",
    descripcion:"Tiras estilo Polaroid de 5,5x21 cm (5.5x21) con 3 fotos cada una y imán por detrás, para decorar el refrigerador. Elige la cantidad de tiras.",
    imagenes:["imagenes/foto-polaroid-tira-imantada-afiche.webp","imagenes/tiras-polaroid-imantadas-en-refrigerador-blanco.webp","imagenes/tiras-polaroid-imantadas-con-su-iman-trasero.webp","imagenes/tiras-polaroid-imantadas-en-refrigerador-oscuro.webp"],
    alt:"Tres tiras estilo Polaroid con imán sobre un fondo amarillo, junto al imán negro de la parte trasera",
    precios:{ 1:1990, 3:4990, 10:12990, 25:27990 } }),

  { id:"encendedores", categoria:"Encendedores", nombre:"Encendedor personalizado",
    descripcion:"Mándanos tu diseño (imagen cuadrada de 6x6 cm) y lo imprimimos tal cual.",
    imagen:"imagenes/publiencendedorpersonalizado.png", precioBase:500,
    opciones:[],
    personalizable:true },

  // --- Encendedores temáticos ---
  ...ENCENDEDORES_TEMATICOS.map(([slug, nombre, disenos, extra]) => crearEncendedor(slug, nombre, disenos, extra)),

  // Calendario imantado 2027 con tus fotos: 12 tarjetas de 10 x 8 cm (una por mes) en 6 diseños dentro del mismo producto.
  // Envío gratis a TODO Chile con cualquier diseño ("desde" 1 unidad); "motivo" es lo que dice el carrito. "todoChile" hace que también
  // «Periferia / regiones» salga gratis (el cobro no cambia: ya es $0 en el sitio; solo cambia el texto, que antes decía «por pagar»).
  // Las fotos están en imagenes/calendario-imantado-2027-v2-<diseño>.webp (+ "-grande"); las del producto son las comunes a los 6 diseños.
  { id:"calendario-imantado-2027", categoria:"Calendarios", nombre:"Calendario imantado 2027 con tus fotos",
    descripcion:"Calendario 2027 de 12 tarjetas de 10 x 8 cm, una por mes. Cada tarjeta se imprime en una hoja adhesiva pegada a un imán, con tus fotos, tus nombres y tus fechas marcadas. Elige entre 6 diseños y envíanos tus fotos después de pagar.",
    imagen:["imagenes/calendario-imantado-2027-v2-portada.webp","imagenes/calendario-imantado-2027-v2-en-cordel.webp","imagenes/calendario-imantado-2027-v2-en-escritorio.webp",
            "imagenes/calendario-imantado-2027-v2-en-refrigerador.webp","imagenes/calendario-imantado-2027-v2-medidas.webp","imagenes/calendario-imantado-2027-v2-personalizacion.webp"],
    alt:"Calendario imantado 2027 con tus fotos: seis diseños de tarjetas mensuales de 10 por 8 cm (romántico, boda, familiar, bebé celeste, bebé rosado y viajes)",
    vistaGrande:true,
    fotosGrandes:{ sufijo:"-grande", salvo:[] },
    precioBase:14990,
    opciones:[ { nombre:"Diseño", valores:["Romántico","Boda","Familiar","Bebé celeste","Bebé rosado","Viajes"] } ],
    imagenesPorOpcion:{ "Diseño":{
      "Romántico":"imagenes/calendario-imantado-2027-v2-romantico.webp",
      "Boda":"imagenes/calendario-imantado-2027-v2-boda.webp",
      "Familiar":"imagenes/calendario-imantado-2027-v2-familiar.webp",
      "Bebé celeste":"imagenes/calendario-imantado-2027-v2-bebe-celeste.webp",
      "Bebé rosado":"imagenes/calendario-imantado-2027-v2-bebe-rosado.webp",
      "Viajes":"imagenes/calendario-imantado-2027-v2-viajes.webp"
    } },
    envioGratis:{ opcion:"Diseño", motivo:"con tu calendario imantado", todoChile:true, desde:{ "Romántico":1, "Boda":1, "Familiar":1, "Bebé celeste":1, "Bebé rosado":1, "Viajes":1 } },
    personalizable:true },

  { id:"calendario", categoria:"Calendarios", nombre:"Calendario 2027 personalizado",
    descripcion:"Elige el tipo de calendario.",
    imagen:"imagenes/calendario-2027-personalizado.webp",
    alt:"Calendario de pared de enero 2027 con una ilustración de gatita blanca con lazo rosa, mini calendarios de diciembre y febrero y espacio para notas",
    grupoPrecio:"Tipo",
    precios:{ "Normal":2000, "Imantado":2500 },
    opciones:[
      { nombre:"Tipo", valores:["Normal","Imantado"] }
    ],
    personalizable:true },

  // Fotografía + calendario 2027: pensada para regalar, cada unidad puede llevar una imagen distinta (se envían después de pagar).
  // No es el calendario imantado de pymes (categoría Imanes), que lleva un solo diseño en todo el pack.
  { id:"fotografia-calendario", categoria:"Calendarios", nombre:"Fotografía + calendario 2027",
    descripcion:"Fotografía con calendario 2027 impreso, pensada para regalos. Cada una puede llevar una imagen distinta: elige la cantidad y envíanos tus fotos después de pagar.",
    imagen:"imagenes/fotografia-calendario-2027.webp",
    alt:"Mano sosteniendo varias fotografías con un calendario de enero 2027 impreso debajo, cada una con una foto distinta",
    grupoPrecio:"Cantidad",
    precios:{ "1 unidad":800, "2 unidades":1500, "6 unidades":4000 },
    opciones:[
      { nombre:"Cantidad", valores:["1 unidad","2 unidades","6 unidades"] }
    ],
    descuentosCantidad:true,
    personalizable:true },

  // Imanes: imán solo (7x7 o 5x5 cm) e imán de 7x7 con mini calendario. Cada uno se vende por pack de unidades.
  { id:"imanes", categoria:"Imanes", nombre:"Imanes personalizados",
    descripcion:"Imanes con tu foto o diseño, de 7x7 cm o de 5x5 cm. Elige la medida y la cantidad. Envíanos tu imagen después de pagar.",
    imagen:"imagenes/imanes-personalizados.webp",
    alt:"Imán cuadrado personalizado con logo, código QR y datos de contacto, junto a su parte trasera imantada de color negro",
    opciones:[
      { nombre:"Medida", valores:["7x7 cm","5x5 cm"] },
      { nombre:"Cantidad", dependeDe:"Medida", valoresPorPadre:{
          "7x7 cm":["10 unidades","50 unidades","100 unidades"],
          "5x5 cm":["10 unidades","40 unidades","100 unidades"]
        }
      }
    ],
    combinacionPrecio:["Medida","Cantidad"],
    preciosPorCombinacion:{
      "7x7 cm|10 unidades":3200,
      "7x7 cm|50 unidades":15300,
      "7x7 cm|100 unidades":24000,
      "5x5 cm|10 unidades":2070,
      "5x5 cm|40 unidades":5175,
      "5x5 cm|100 unidades":10350
    },
    personalizable:true },

  { id:"calendario-imantado", categoria:"Imanes", nombre:"Calendario imantado",
    descripcion:"Imagen de 7x7 cm en formato imán, más un mini calendario de 7,5 x 5,5 cm. Elige la cantidad. Envíanos tu imagen después de pagar.",
    imagen:"imagenes/imanes-con-calendario.webp",
    alt:"Mano sosteniendo varios imanes con un mini calendario de enero 2027, logo, código QR y datos de contacto, con una pila de imanes al fondo",
    grupoPrecio:"Cantidad",
    precios:{ "10 unidades":4960, "50 unidades":19900, "100 unidades":32500 },
    opciones:[
      { nombre:"Cantidad", valores:["10 unidades","50 unidades","100 unidades"] }
    ],
    personalizable:true },

  // Marcapáginas: tres productos. Todos miden 4 cm de ancho por 14 cm de alto.
  //  - "marcapaginas": personalizado (el cliente envía su foto o diseño).
  //  - "marcapaginas-imantado": personalizado, con imán.
  //  - "marcapaginas-princesas": diseños ya hechos, numerados del 1 al 18 (se elige uno por unidad).
  { id:"marcapaginas", categoria:"Marcapáginas", nombre:"Marcapáginas personalizado",
    descripcion:"Marcapáginas de 4 cm de ancho por 14 cm de alto con tu foto o tu diseño. Elige la cantidad y envíanos tu imagen después de pagar.",
    imagen:"imagenes/marcapaginas-personalizados.webp",
    alt:"Abanico de marcapáginas plastificados con distintos diseños, sostenido en una mano",
    grupoPrecio:"Cantidad",
    precios:{ "1 unidad":400, "3 unidades":1000 },
    opciones:[
      { nombre:"Cantidad", valores:["1 unidad","3 unidades"] }
    ],
    personalizable:true },

  { id:"marcapaginas-imantado", categoria:"Marcapáginas", nombre:"Marcapáginas imantado personalizado",
    descripcion:"Marcapáginas imantado de 4 cm de ancho por 14 cm de alto con tu foto o tu diseño. Envíanos tu imagen después de pagar.",
    imagen:"", precioBase:500,
    opciones:[],
    personalizable:true },

  { id:"marcapaginas-princesas", categoria:"Marcapáginas", nombre:"Marcapáginas princesas",
    descripcion:"Marcapáginas de 4 cm de ancho por 14 cm de alto con diseños de princesas, numerados del 1 al 18. Elige la cantidad y el diseño (uno por unidad si llevas más de 1).",
    imagen:"imagenes/marcapaginas-princesas-disenos-1-18.webp",
    alt:"Hoja con 18 diseños de marcapáginas de princesas, numerados del 1 al 18",
    grupoPrecio:"Cantidad",
    precios:{ "1 unidad":400, "3 unidades":1000 },
    opciones:[
      { nombre:"Cantidad", valores:["1 unidad","3 unidades"] },
      { nombre:"Diseño", multiplePorCantidad:"Cantidad", valores:["1","2","3","4","5","6","7","8","9","10","11","12","13","14","15","16","17","18"] }
    ],
    personalizable:false },

  // ===========================================================
  // FLORES ETERNAS (categoría «Flores eternas», página /flores-eternas/)
  // /limpia-pipas/ es la portada de todo lo hecho con limpia pipas (hoy oculta del buscador y sin enlaces); ahí se agregan las tarjetas nuevas.
  // Hoy tiene un producto: la flor eterna. Para agregar otra flor u otro modelo:
  //   1) copia el producto de abajo y pégalo debajo de él,
  //   2) cambia id (sin espacios ni tildes), nombre, descripcion, imagen, alt y los precios,
  //   3) deja categoria:"Flores eternas": aparece solo en /flores-eternas/ y se suma a "Regalos" (portada y búsqueda).
  // Para productos que no son flores (sets, limpia pipas sueltos, materiales): usa otra categoría, con su página en PAGINAS_DE_CATEGORIA, y sumas su
  // tarjeta en /limpia-pipas/index.html (las instrucciones están dentro de esa página).
  // Las fotos van en imagenes/ (cuadradas 1:1, .webp) y se piden con el nombre que escribas en "imagen".
  // Si el producto es de un solo precio, borra grupoPrecio y precios y escribe precioBase:1500 (por ejemplo).
  // Para esconder toda la sección (por ejemplo mientras no estén las fotos), agrega en ocultos.js la línea:  Categoría: Flores eternas
  // ===========================================================
  // Flor eterna: el precio depende del modelo. Las fotos de cada modelo son las que se ven al elegirlo (la de gerbera es la principal).
  { id:"flor-eterna", categoria:"Flores eternas", nombre:"Flor eterna",
    descripcion:"Una flor que no se marchita, para agregar a tu regalo o regalar sola. Elige el modelo: gerbera, rosa, lirio de 5 pétalos o lirio de 6 pétalos. Se hacen en colores estándar. ¿Buscas otro color? Escríbenos por WhatsApp.",
    imagen:"imagenes/flor-eterna-gerbera.webp",
    alt:"Flor eterna",
    grupoPrecio:"Modelo",
    precios:{ "Gerbera":1590, "Rosa":1790, "Lirio de 5 pétalos":1790, "Lirio de 6 pétalos":1990 },
    opciones:[
      { nombre:"Modelo", valores:["Gerbera","Rosa","Lirio de 5 pétalos","Lirio de 6 pétalos"] }
    ],
    imagenesPorOpcion:{ "Modelo":{
      "Gerbera":"imagenes/flor-eterna-gerbera.webp",
      "Rosa":"imagenes/flor-eterna-rosa.webp",
      "Lirio de 5 pétalos":"imagenes/flor-eterna-lirio-5-petalos.webp",
      "Lirio de 6 pétalos":"imagenes/flor-eterna-lirio-6-petalos.webp"
    } },
    personalizable:false },

  // Libretas: la primera es personalizada (el cliente envía su foto o diseño para la tapa). Después vienen las libretas con diseño listo,
  // una por tema (flores, mascotas, Navidad y princesas), con selector de diseño numerado: el cliente elige el número y envía la foto
  // que va en el marco de la tapa. Mismo tamaño y mismo precio que la libreta personalizada.
  { id:"libretas", categoria:"Libretas", nombre:"Libreta personalizada",
    descripcion:"Libreta de 10 cm de ancho por 14 cm de alto, con 20 hojas en blanco. Lleva tu foto o tu diseño en la tapa: envíanoslo después de pagar.",
    imagen:"imagenes/libreta-personalizada.webp",
    alt:"Libreta con una tapa de ilustraciones de cómic, sobre una mesa junto a una taza de café",
    precioBase:500,
    opciones:[],
    personalizable:true },

  crearLibretaConDiseno({ id:"libreta-florales", nombre:"Libreta de flores con tu foto", tema:"florales", disenos:12,
    tapa:"una tapa ilustrada con flores",
    alt:"Doce diseños de tapas de libreta con flores (tulipanes, girasoles, lavanda, flores de cerezo y más), numerados del 1 al 12; cada tapa tiene un marco para tu foto" }),

  crearLibretaConDiseno({ id:"libreta-mascotas", nombre:"Libreta de mascotas con tu foto", tema:"mascotas", disenos:11,
    tapa:"una tapa ilustrada con temática de mascotas",
    alt:"Once diseños de tapas de libreta con temática de mascotas, numerados del 1 al 11; cada tapa tiene un marco para tu foto" }),

  crearLibretaConDiseno({ id:"libreta-navidad", nombre:"Libreta navideña con tu foto", tema:"navidad", disenos:12,
    tapa:"una tapa ilustrada con motivos navideños",
    alt:"Doce diseños de tapas de libreta navideñas (árbol, chimenea, aldea nevada, galletas de jengibre y más), numerados del 1 al 12; cada tapa tiene un marco para tu foto" }),

  crearLibretaConDiseno({ id:"libreta-princesas", nombre:"Libreta de princesas con tu foto", tema:"princesas", disenos:13,
    tapa:"una tapa ilustrada con temática de princesas",
    alt:"Trece diseños de tapas de libreta de princesas (castillos, jardines, joyas y más), numerados del 1 al 13; cada tapa tiene un marco para tu foto" }),

  // Papel de regalo: 1 unidad o 2 unidades (la de 2 cuesta menos por unidad). Hay 10 diseños (opción "Diseño"): con 2 unidades se elige un
  // diseño por cada una, como en los marcapáginas de princesas. Los nombres de los diseños van en la descripción, con sus palabras de uso
  // común (K-pop, Hombre Araña, Goku, Universidad de Chile...), para que el buscador encuentre, por ejemplo, "papel de regalo de bts".
  // La primera foto es el rollo de siempre; después van los 10 diseños en el mismo orden de la lista. Para sacar o agregar un diseño,
  // cámbialo en las 3 partes: "valores", "imagenesPorOpcion" y la lista de fotos de "imagen".
  { id:"papel-regalo", categoria:"Envoltorio de regalo", nombre:"Papel de regalo",
    descripcion:"Papel de regalo de BTS (K-pop), de Colo-Colo, de Dragon Ball (Goku), de Hello Kitty, de Mickey Mouse, de Minnie Mouse, de Princesas Disney, de Spider-Man (Hombre Araña), de Stitch y de la U (Universidad de Chile). Con 2 unidades eliges un diseño por cada una y el valor por unidad baja.",
    imagen:[
      "imagenes/papel-de-regalo.webp",
      "imagenes/papel-de-regalo-bts.webp", "imagenes/papel-de-regalo-colo-colo.webp", "imagenes/papel-de-regalo-dragon-ball.webp",
      "imagenes/papel-de-regalo-hello-kitty.webp", "imagenes/papel-de-regalo-mickey-mouse.webp", "imagenes/papel-de-regalo-minnie-mouse.webp",
      "imagenes/papel-de-regalo-princesas-disney.webp", "imagenes/papel-de-regalo-spider-man.webp", "imagenes/papel-de-regalo-stitch.webp",
      "imagenes/papel-de-regalo-u-de-chile.webp"
    ],
    alt:"Papel de regalo con diseños de BTS, Colo-Colo, Dragon Ball, Hello Kitty, Mickey Mouse, Minnie Mouse, Princesas Disney, Spider-Man, Stitch y la U",
    grupoPrecio:"Cantidad",
    precios:{ "1 unidad":300, "2 unidades":500 },
    opciones:[
      { nombre:"Cantidad", valores:["1 unidad","2 unidades"] },
      { nombre:"Diseño", multiplePorCantidad:"Cantidad", valores:["BTS","Colo-Colo","Dragon Ball","Hello Kitty","Mickey Mouse","Minnie Mouse","Princesas Disney","Spider-Man","Stitch","U de Chile"] }
    ],
    imagenesPorOpcion:{ "Diseño":{
      "BTS":"imagenes/papel-de-regalo-bts.webp", "Colo-Colo":"imagenes/papel-de-regalo-colo-colo.webp",
      "Dragon Ball":"imagenes/papel-de-regalo-dragon-ball.webp", "Hello Kitty":"imagenes/papel-de-regalo-hello-kitty.webp",
      "Mickey Mouse":"imagenes/papel-de-regalo-mickey-mouse.webp", "Minnie Mouse":"imagenes/papel-de-regalo-minnie-mouse.webp",
      "Princesas Disney":"imagenes/papel-de-regalo-princesas-disney.webp", "Spider-Man":"imagenes/papel-de-regalo-spider-man.webp",
      "Stitch":"imagenes/papel-de-regalo-stitch.webp", "U de Chile":"imagenes/papel-de-regalo-u-de-chile.webp"
    } },
    personalizable:false },

  // Servicio de envoltorio: se cobra por regalo, aparte del papel. Solo se puede agregar si el pedido ya tiene papel de regalo
  // ("requiere"). Si el papel está en ocultos.js, el servicio tampoco se muestra; si el cliente saca el papel del carrito, se saca el servicio.
  { id:"envoltorio-regalo", categoria:"Envoltorio de regalo", nombre:"Servicio de envoltorio de regalo",
    descripcion:"Nos encargamos de envolver tu regalo. Para pedirlo, agrega primero papel de regalo a tu pedido. Se cobra por regalo y por separado del papel.",
    imagen:"imagenes/servicio-de-envoltorio-de-regalo.webp",
    alt:"Regalo envuelto en papel rosado con motivos navideños y un gran lazo rojo de cinta",
    precioBase:500,
    requiere:"papel-regalo",
    requiereAviso:"Para pedir el servicio de envoltorio, agrega primero papel de regalo a tu pedido.",
    opciones:[],
    personalizable:false },

  { id:"etiqueta-cortada", categoria:"Etiquetas navideñas", nombre:"Etiqueta navideña (ya cortada)",
    descripcion:"Etiqueta navideña individual de 7x7 cm, ya cortada y lista para pegar en el regalo. Elige el diseño, del 1 al 24 (uno por unidad si llevas más de 1).",
    imagen:["imagenes/etiqueta-navidena-personalizada.webp","imagenes/etiquetas-navidenas-disenos-1-24.webp"],
    alt:"Etiqueta navideña verde con un muñeco de jengibre y espacios para De y Para, pegada en un regalo de papel kraft con lazo rojo",
    grupoPrecio:"Cantidad",
    precios:{ "1 unidad":300, "2 unidades":500 },
    opciones:[
      { nombre:"Cantidad", valores:["1 unidad","2 unidades"] },
      { nombre:"Diseño", multiplePorCantidad:"Cantidad", valores:["1","2","3","4","5","6","7","8","9","10","11","12","13","14","15","16","17","18","19","20","21","22","23","24"] }
    ],
    personalizable:false },

  { id:"etiquetas", categoria:"Etiquetas navideñas", nombre:"Set de etiquetas navideñas (tira sin cortar)",
    descripcion:"Tira sin cortar con 6 etiquetas navideñas de 7x7 cm. Elige el diseño de tira, del 1 al 4.",
    imagen:["imagenes/etiqueta-navidena-personalizada.webp","imagenes/etiquetas-navidenas-tiras-1-4.webp"],
    alt:"Etiqueta navideña verde con un muñeco de jengibre y espacios para De y Para, pegada en un regalo de papel kraft con lazo rojo",
    precioBase:1000,
    unidades:6, // la tira trae 6 etiquetas: con esto la tarjeta muestra cuánto sale cada una
    opciones:[
      { nombre:"Diseño", valores:["1","2","3","4"] }
    ],
    personalizable:false },

  { id:"pizarra", categoria:"Pizarra infantil", nombre:"Pizarra infantil + plumones",
    descripcion:"Elige el número de diseño.",
    imagen:"", precioBase:3000,
    opciones:[
      { nombre:"Diseño", valores:["1","2","3","4","5"] }
    ],
    personalizable:false },

  // Llavero de acrílico con foto: 5 modelos al mismo precio ($1.290), con la misma foto por ambos lados, dos fotos distintas o sin foto.
  // Las fotos están en imagenes/llaveros-personalizados-<nombre>.webp (+ "-grande"). La portada y las 3 fotos comunes van primero;
  // al elegir un modelo, la galería pasa a la foto de ese modelo. Con «Sin foto» no hay nada que enviar, así que se esconde la nota.
  { id:"llavero", categoria:"Llaveros", nombre:"Llavero de acrílico con foto",
    descripcion:"Llavero de acrílico con argolla de metal y tu foto por ambos lados: la misma o dos distintas. Elige entre 5 modelos y envíanos tu imagen después de pagar. También lo puedes pedir sin foto, por el mismo precio.",
    imagen:["imagenes/llaveros-personalizados-modelos.webp","imagenes/llaveros-personalizados-misma-foto-o-distinta.webp","imagenes/llaveros-personalizados-medidas.webp","imagenes/llaveros-personalizados-tu-foto-aqui.webp"],
    alt:"Llaveros de acrílico con foto en 5 modelos: rectangular facetado, redondo, corazón, cuadrado y rectangular curvo",
    vistaGrande:true,
    fotosGrandes:{ sufijo:"-grande", salvo:[] },
    precioBase:1290,
    opciones:[
      { nombre:"Modelo", valores:["Rectangular facetado","Redondo","Corazón","Cuadrado","Rectangular curvo"] },
      { nombre:"Foto", valores:["La misma por ambos lados","Dos fotos distintas","Sin foto"] }
    ],
    imagenesPorOpcion:{ "Modelo":{
      "Rectangular facetado":"imagenes/llaveros-personalizados-rectangular-facetado.webp",
      "Redondo":"imagenes/llaveros-personalizados-redondo.webp",
      "Corazón":"imagenes/llaveros-personalizados-corazon.webp",
      "Cuadrado":"imagenes/llaveros-personalizados-cuadrado.webp",
      "Rectangular curvo":"imagenes/llaveros-personalizados-rectangular-curvo.webp"
    } },
    personalizable:true,
    sinNotaCuando:{ opcion:"Foto", valor:"Sin foto" } },

  { id:"tarjetas-presentacion", categoria:"Tarjetas de presentación", nombre:"Tarjetas de presentación personalizadas",
    descripcion:"Pack de 100 tarjetas de presentación de 9 x 5,5 cm, impresas por una cara en papel fotográfico glossy de 230 gr, con tu diseño para tu negocio o tu marca personal.",
    imagen:"imagenes/tarjetas-de-presentacion-portada.webp",
    alt:"Tarjetas de presentación personalizadas, una negra y una blanca con logo y código QR, apiladas sobre fondo gris",
    precioBase:7990,
    unidades:100, // pack de 100 tarjetas: la tarjeta muestra cuánto sale cada una
    opciones:[],
    personalizable:true },

  // Photocards personalizadas: ya no se venden en el carrito, se cotizan por WhatsApp (el precio base es $800 por unidad y puede bajar según
  // la cantidad y el diseño). Las fotos están en imagenes/photocards-personalizadas-<nombre>.webp (+ "-grande").
  { id:"photocards", categoria:"Photocards", nombre:"Photocards personalizadas con tu foto",
    descripcion:"Photocards de 5,5 x 8,5 cm con tus fotos o tus diseños, impresas por ambos lados y laminadas. Desde 1 unidad. Arma tu cotización y la recibes por WhatsApp.",
    imagen:["imagenes/photocards-personalizadas-portada.webp","imagenes/photocards-personalizadas-un-reverso.webp","imagenes/photocards-personalizadas-reversos-distintos.webp","imagenes/photocards-personalizadas-como-cotizar.webp","imagenes/photocards-personalizadas-medidas-material.webp"],
    alt:"Photocards personalizadas de colores con los textos «Tu foto aquí» y «Tu reverso aquí», sobre un fondo gris",
    vistaGrande:true,
    fotosGrandes:{ sufijo:"-grande", salvo:[] },
    opciones:[],
    accionPersonalizada:{
      tipo:"whatsapp",
      mensaje:"Hola! Quiero cotizar photocards personalizadas."
    },
    notaBoton:"Precio base: $800 por unidad. Puede bajar según la cantidad y el diseño.",
    cotizador:{
      titulo:"Arma tu cotización",
      intro:"Cuéntanos cuántas necesitas, qué fotos quieres y cómo será el reverso. Se arma un mensaje de WhatsApp con tus respuestas y te confirmamos el precio. Todavía no se cobra nada.",
      campos:[
        { id:"cantidad", tipo:"numero", etiqueta:"Cantidad de photocards", resumen:"Cantidad de photocards", min:1, max:9999, placeholder:"Ej.: 10",
          error:"Escribe cuántas photocards necesitas (un número, por ejemplo 10)." },
        { id:"diseno", tipo:"elegir", etiqueta:"Diseño", resumen:"Diseño", opciones:["Todas iguales","Fotos distintas"],
          error:"Elige si serán todas iguales o con fotos distintas." },
        { id:"reverso", tipo:"elegir", etiqueta:"Reverso", resumen:"Reverso", opciones:["El mismo para todas","Uno distinto para cada una"],
          error:"Elige si el reverso será el mismo para todas o uno distinto para cada una." },
        { id:"texto", tipo:"texto", etiqueta:"Texto: nombre, fecha o frase (opcional)", resumen:"Texto", max:80, placeholder:"Ej.: Camila, 2027" },
        { id:"comentarios", tipo:"textarea", etiqueta:"Comentarios (opcional)", resumen:"Comentarios", max:300, placeholder:"Cualquier detalle que debamos saber." }
      ]
    },
    sinPrecio:true,
    personalizable:false },

  // Photocards de K-pop y de cantantes: un producto por artista; sus sets salen de la tabla PHOTOCARDS_SETS (más arriba).
  ...PHOTOCARDS_ARTISTAS,

  { id:"album", categoria:"Álbum fotográfico", nombre:"Álbum fotográfico personalizado",
    descripcion:"Envía tus fotos y armamos tu álbum.",
    imagen:"", precioBase:19950,
    opciones:[
      { nombre:"Diseño de tapa", valores:["1","2","3","4","5"] }
    ],
    personalizable:true },

  // --- Despedidas de soltera y de soltero ---
  // Precio por cantidad: la lista de cada tipo son pares [desde cuántas unidades, precio por unidad]; el cliente escribe la cantidad
  // (o la suma de 1 en 1, sin tope) y el precio por unidad baja solo. Para cambiar un precio o una escala, se cambia aquí.
  { id:"caritas", categoria:"Despedidas", nombre:"Caritas personalizadas 15x20 cm",
    descripcion:"Caritas de 15 x 20 cm con la foto que elijas, para tu despedida de soltera o de soltero. Elige si las quieres con varilla o sin varilla y escribe cuántas necesitas: mientras más pides, menos cuesta cada una.",
    imagen:"imagenes/caritas-despedida-portada.webp",
    alt:"Caritas de 15x20 cm con fotos, unas con varilla y otras sin varilla, para una despedida de soltera",
    opciones:[
      { nombre:"Varilla", valores:["Con varilla","Sin varilla"] }
    ],
    cantidadLibre:true,
    escalasPrecio:{ opcion:"Varilla", listas:{
      "Con varilla":[ [1,1000], [10,900], [20,800] ],
      "Sin varilla":[ [1,800],  [10,700], [20,600] ]
    } },
    personalizable:true },

  // Un diseño cuesta $1.500 y cada diseño adicional suma $500. Las unidades del pack se reparten entre los diseños.
  { id:"sticker-vaso-shot", categoria:"Despedidas", nombre:"Stickers para vaso de shots",
    descripcion:"Stickers para decorar los vasos de shots de tu despedida o tu fiesta. Elige el tamaño (3x3 cm trae 40 stickers y 4x4 cm trae 24) y cuántos diseños quieres: las unidades se reparten entre los diseños y cada diseño adicional suma al valor.",
    imagen:"imagenes/stickers-vaso-shot-portada.webp",
    alt:"Stickers cuadrados con distintos diseños pegados en vasos de shots",
    opciones:[
      { nombre:"Tamaño", valores:["3x3 cm (40 unidades)","4x4 cm (24 unidades)"] },
      { nombre:"Cantidad de diseños", valores:["1 diseño", ...Array.from({ length:11 }, (_, i) => `${i + 2} diseños`)] }
    ],
    combinacionPrecio:["Cantidad de diseños"],
    preciosPorCombinacion:Object.fromEntries(["1 diseño", ...Array.from({ length:11 }, (_, i) => `${i + 2} diseños`)].map((v, i) => [v, 1500 + 500 * i])),
    personalizable:true },

  // --- Cumpleaños (próximamente): se ven en la tienda con la etiqueta "Próximamente" y un botón para que el cliente pregunte por WhatsApp.
  // Cuando estén listos, se quita "proximamente" y "sinPrecio", se agrega el precio (precioBase u opciones) y la foto, y se borra "accionPersonalizada".
  { id:"banderines-cumpleanos", categoria:"Cumpleaños", nombre:"Banderines de cumpleaños",
    descripcion:"Los estamos preparando. Escríbenos por WhatsApp y te avisamos cuando estén disponibles.",
    imagen:"", opciones:[], proximamente:true, sinPrecio:true, personalizable:false,
    accionPersonalizada:{ tipo:"whatsapp", boton:"Avísame por WhatsApp", mensaje:"Hola! Quiero que me avisen cuando estén disponibles los banderines de cumpleaños." } },

  { id:"numeros-velita", categoria:"Cumpleaños", nombre:"Números de velita",
    descripcion:"Los estamos preparando. Escríbenos por WhatsApp y te avisamos cuando estén disponibles.",
    imagen:"", opciones:[], proximamente:true, sinPrecio:true, personalizable:false,
    accionPersonalizada:{ tipo:"whatsapp", boton:"Avísame por WhatsApp", mensaje:"Hola! Quiero que me avisen cuando estén disponibles los números de velita." } },

  { id:"cajas-dulces", categoria:"Cumpleaños", nombre:"Cajas de dulces",
    descripcion:"Las estamos preparando. Escríbenos por WhatsApp y te avisamos cuando estén disponibles.",
    imagen:"", opciones:[], proximamente:true, sinPrecio:true, personalizable:false,
    accionPersonalizada:{ tipo:"whatsapp", boton:"Avísame por WhatsApp", mensaje:"Hola! Quiero que me avisen cuando estén disponibles las cajas de dulces." } },

  { id:"toppers", categoria:"Cumpleaños", nombre:"Toppers",
    descripcion:"Los estamos preparando. Escríbenos por WhatsApp y te avisamos cuando estén disponibles.",
    imagen:"", opciones:[], proximamente:true, sinPrecio:true, personalizable:false,
    accionPersonalizada:{ tipo:"whatsapp", boton:"Avísame por WhatsApp", mensaje:"Hola! Quiero que me avisen cuando estén disponibles los toppers." } },

  // --- Combos de San Valentín (ver COMBO_* más arriba) ---
  // El precio de cada combo sale de sus partes con un pequeño descuento. Para cambiar un precio, cambia el número de "precioBase".
  crearComboSanValentin({ id:"combo-primer-flechazo", nombre:"Primer flechazo",
    descripcion:"Un detalle con su foto para llevar siempre: llavero de acrílico y una tira con 3 momentos juntos. Incluye 1 llavero con foto y 1 tira de 3 fotos.",
    imagen:["imagenes/combo-san-valentin-primer-flechazo.webp","imagenes/combo-san-valentin-primer-flechazo-real.webp"],
    alt:"Combo Primer flechazo: una tira de 3 fotos de pareja junto a un llavero de acrílico en forma de corazón con foto",
    opciones:[ { nombre:"Modelo del llavero", valores:COMBO_MODELOS_LLAVERO } ],
    precioBase:1990, precioAntes:2280,   // 1.290 (llavero) + 990 (tira)
    notaFotos:"hasta 5 fotos (hasta 2 para el llavero y 3 para la tira)" }),

  crearComboSanValentin({ id:"combo-pololeo-oficial", nombre:"Pololeo oficial",
    descripcion:"Un llavero para cada uno y 10 fotos de su historia. Incluye 2 llaveros con foto y 10 fotos estilo Polaroid.",
    imagen:["imagenes/combo-san-valentin-pololeo-oficial.webp","imagenes/combo-san-valentin-pololeo-oficial-real.webp"],
    alt:"Combo Pololeo oficial: 10 fotos estilo Polaroid y dos llaveros de acrílico en forma de corazón con foto",
    opciones:[ { nombre:"Modelo del llavero 1", valores:COMBO_MODELOS_LLAVERO }, { nombre:"Modelo del llavero 2", valores:COMBO_MODELOS_LLAVERO } ],
    precioBase:4290, precioAntes:4570,   // 2 x 1.290 (llaveros) + 1.990 (10 fotos Polaroid)
    notaFotos:"hasta 14 fotos (hasta 2 para cada llavero y 10 para las fotos Polaroid)" }),

  crearComboSanValentin({ id:"combo-mariposas", nombre:"Mariposas en la guata",
    descripcion:"Un llavero para cada uno, 10 fotos laminadas y una flor eterna. Incluye 2 llaveros con foto, 10 fotos estilo Polaroid laminadas y 1 rosa eterna.",
    imagen:["imagenes/combo-san-valentin-mariposas.webp","imagenes/combo-san-valentin-mariposas-real.webp"],
    alt:"Combo Mariposas en la guata: 10 fotos laminadas, dos llaveros de acrílico en forma de corazón con foto y una rosa eterna",
    opciones:[ { nombre:"Modelo del llavero 1", valores:COMBO_MODELOS_LLAVERO }, { nombre:"Modelo del llavero 2", valores:COMBO_MODELOS_LLAVERO } ],
    precioBase:6790, precioAntes:7360,   // 2 x 1.290 (llaveros) + 2.990 (10 fotos laminadas) + 1.790 (rosa)
    notaFotos:"hasta 14 fotos (hasta 2 para cada llavero y 10 para las fotos laminadas)" }),

  crearComboSanValentin({ id:"combo-nuestra-cancion", nombre:"Nuestra canción",
    descripcion:"Su canción convertida en cuadro, con una tira de fotos laminada. Incluye 1 cuadro Spotify de 20x30 cm y 1 tira laminada de 3 fotos.",
    imagen:["imagenes/combo-san-valentin-nuestra-cancion.webp","imagenes/combo-san-valentin-nuestra-cancion-real.webp","imagenes/combo-san-valentin-caja.webp"],
    alt:"Combo Nuestra canción: un cuadro Spotify con la foto de una pareja y los datos de su canción, junto a una tira laminada de 3 fotos",
    opciones:[ { nombre:"Color del marco", valores:COMBO_COLORES_MARCO_SPOTIFY }, { nombre:"Número de diseño", valores:rango(1, 14) } ],
    precioBase:10990, precioAntes:12480,   // 10.990 (cuadro 20x30 gris o beige) + 1.490 (tira laminada)
    marco:COMBO_MARCO_FIJO,
    notaFotos:"1 foto para el cuadro, 3 fotos para la tira y los datos de tu canción" }),

  crearComboSanValentin({ id:"combo-aniversario", nombre:"Aniversario soñado",
    descripcion:"Un cuadro con las fotos de los dos, un llavero y 10 fotos para revivir su historia. Incluye 1 cuadro de 20x30 o 21x29 cm, 1 llavero con foto y 10 fotos estilo Polaroid.",
    imagen:["imagenes/combo-san-valentin-aniversario.webp","imagenes/combo-san-valentin-aniversario-real.webp","imagenes/combo-san-valentin-caja.webp"],
    alt:"Combo Aniversario soñado: un cuadro con las fotos de una pareja, 10 fotos estilo Polaroid y un llavero de acrílico en forma de corazón",
    opciones:[ ...COMBO_OPCIONES_CUADRO, { nombre:"Modelo del llavero", valores:COMBO_MODELOS_LLAVERO } ],
    precioBase:12490, precioAntes:13270,   // 9.990 (cuadro) + 1.290 (llavero) + 1.990 (10 fotos Polaroid)
    marco:MARCO_TAMANO_Y_COLOR,
    notaFotos:"las fotos del cuadro, hasta 2 para el llavero y 10 para las fotos Polaroid" }),

  crearComboSanValentin({ id:"combo-amor-eterno", nombre:"Amor eterno",
    descripcion:"El regalo completo: un cuadro, un calendario imantado con 12 fotos y una flor eterna. Con envío gratis en Santiago. Incluye 1 cuadro de 20x30 o 21x29 cm, 1 calendario imantado 2027 de 12 tarjetas y 1 rosa eterna.",
    imagen:["imagenes/combo-san-valentin-amor-eterno.webp","imagenes/combo-san-valentin-amor-eterno-real.webp","imagenes/combo-san-valentin-amor-eterno-calendario-boda-real.webp","imagenes/combo-san-valentin-caja.webp"],
    alt:"Combo Amor eterno: un cuadro con un collage de fotos en forma de corazón, un calendario imantado 2027 de 12 tarjetas y una rosa eterna",
    opciones:[ ...COMBO_OPCIONES_CUADRO, { nombre:"Diseño del calendario", valores:["Romántico","Boda","Viajes"] } ],
    precioBase:24990, precioAntes:26770,   // 9.990 (cuadro) + 14.990 (calendario imantado 2027) + 1.790 (rosa)
    marco:MARCO_TAMANO_Y_COLOR,
    envioGratis:{ opcion:"Cuadro", motivo:"con tu combo Amor eterno", desde:{ "Enamorados":1, "San Valentín":1, "Spotify":1 } },   // siempre: se elija el cuadro que se elija
    notaFotos:"las fotos del cuadro y 12 fotos para el calendario" }),
];

// -----------------------------------------------------------
// Vista previa de los combos con cuadro (Nuestra canción, Aniversario soñado y Amor eterno).
// Al elegir cuadro, diseño y marco, la tarjeta muestra la foto de ese diseño: la misma que ve quien compra el cuadro suelto. Se arma aquí, a partir de los
// cuadros personalizados, para no repetir las rutas de las fotos (si cambias las fotos de un cuadro, el combo las toma solo).
//   - imagenesPorCombinacion: la foto del diseño elegido. La llave es "Cuadro|Color del marco|Número de diseño" ("Color del marco|Número de diseño" en Nuestra canción).
//   - imagenesExtraPorOpcion: fotos que van justo detrás: la del calendario elegido (Amor eterno) y las láminas con todos los diseños del cuadro elegido.
//   - Después van las fotos del combo (afiche, fotos reales y caja). Al abrir la página se ve primero el afiche.
//   - opcionesDeFoto: solo estas opciones mueven la foto; saltarAFotoDe: al elegir el calendario se muestra su foto.
// -----------------------------------------------------------
(function () {
  const buscar = id => TODOS_LOS_PRODUCTOS.find(p => p.id === id);
  const laminas = cuadro => cuadro.imagen.slice(1);   // las fotos de portada de un cuadro, menos el afiche: las láminas con los diseños
  const CUADROS = { "Enamorados":buscar("cuadro-enamorados"), "San Valentín":buscar("cuadro-sanvalentin"), "Spotify":buscar("cuadro-spotify") };
  const DISENOS = COMBO_OPCIONES_CUADRO[1].valoresPorPadre;
  { // Nuestra canción: cuadro Spotify, marco Gris o Beige
    const c = buscar("combo-nuestra-cancion"), spotify = CUADROS["Spotify"], fotos = {}, extra = {};
    COMBO_COLORES_MARCO_SPOTIFY.forEach(color => { extra[color] = laminas(spotify); rango(1, 14).forEach(n => { fotos[`${color}|${n}`] = spotify.imagenesPorCombinacion[`${color}|${n}`]; }); });
    Object.assign(c, { galeriaConOpciones:true, combinacionImagen:["Color del marco","Número de diseño"], imagenesPorCombinacion:fotos,
      imagenesExtraPorOpcion:{ "Color del marco":extra }, opcionesDeFoto:["Número de diseño"] });   // Gris y Beige comparten la foto del diseño: elegir el color no mueve la foto
  }
  ["combo-aniversario", "combo-amor-eterno"].forEach(id => { // Aniversario soñado y Amor eterno: los 3 cuadros, con los 4 colores de marco
    const c = buscar(id), fotos = {}, extra = { "Cuadro":{} };
    Object.keys(CUADROS).forEach(nombre => {
      extra["Cuadro"][nombre] = laminas(CUADROS[nombre]);
      COMBO_COLORES_MARCO.forEach(color => DISENOS[nombre].forEach(n => { fotos[`${nombre}|${color}|${n}`] = CUADROS[nombre].imagenesPorCombinacion[`${color}|${n}`]; }));
    });
    Object.assign(c, { galeriaConOpciones:true, combinacionImagen:["Cuadro","Color del marco","Número de diseño"], imagenesPorCombinacion:fotos,
      imagenesExtraPorOpcion:extra, opcionesDeFoto:["Cuadro","Número de diseño"] });   // los 4 colores comparten la foto del diseño: elegir el color no mueve la foto
  });
  { // Amor eterno: además, la foto del calendario imantado elegido (las del producto «Calendario imantado 2027»)
    const c = buscar("combo-amor-eterno"), calendario = buscar("calendario-imantado-2027").imagenesPorOpcion["Diseño"];
    const delCalendario = {}; ["Romántico","Boda","Viajes"].forEach(d => { delCalendario[d] = calendario[d]; });
    c.imagenesExtraPorOpcion = { "Diseño del calendario":delCalendario, ...c.imagenesExtraPorOpcion };   // el calendario va antes que las láminas
    c.opcionesDeFoto = [...c.opcionesDeFoto, "Diseño del calendario"]; c.saltarAFotoDe = ["Diseño del calendario"];
  }
})();

// ===========================================================
// 2) PÁGINAS DE CATEGORÍA
// Cada categoría que tiene su propia página (con su propia dirección en Google)
// va aquí:   "Nombre de la categoría": "carpeta/"
// Las categorías que aún no tienen página propia van a la sección de la portada donde se muestran
// (por ejemplo "regalos-personalizados/#mas-regalos"). Con esto la búsqueda y los enlaces de la tienda saben a dónde llevar.
// ===========================================================
const PAGINAS_DE_CATEGORIA = {
  "Calendarios": "calendarios-personalizados/",
  "Etiquetas navideñas": "etiquetas-navidenas/",
  "Cuadros": "cuadros-con-foto/",
  "Cuadros personalizados": "cuadros-personalizados/por-ocasion/",
  "Fotografías": "impresion-de-fotos/",
  "Fotografías Polaroid": "fotos-polaroid/",
  "Posters": "posters-personalizados/",
  "Stickers": "stickers-troquelados/",
  "Stickers personalizados": "stickers-personalizados/",
  "Llaveros": "llaveros-personalizados/",
  "Marcapáginas": "marcapaginas-personalizados/",
  "Flores eternas": "flores-eternas/",
  "Libretas": "libretas/",
  "Photocards": "photocards-personalizadas/",
  "Photocards K-pop": "photocards-kpop/",
  "Photocards cantantes": "photocards-cantantes/",
  "Combos San Valentín": "regalos-de-san-valentin/",
  "Tarjetas de presentación": "tarjetas-de-presentacion/",
  "Imanes": "imanes-personalizados/",
  "Envoltorio de regalo": "regalos-personalizados/#papel-y-envoltorio",
  "Pizarra infantil": "regalos-personalizados/#mas-regalos",
  "Álbum fotográfico": "regalos-personalizados/#mas-regalos",
  "Encendedores": "regalos-personalizados/#mas-regalos",
  "Despedidas": "despedida-de-soltera/",
  "Cumpleaños": "fiestas/#cumpleanos",
};

// ===========================================================
// 2a) SECCIONES PRINCIPALES
// Son las 6 secciones grandes de la tienda: salen en el menú de arriba y como tarjetas en el inicio.
// Cada una abre su portada. El "Desde $" lo calcula la tienda sola con el precio más bajo de los productos de las
// categorías de esa sección (los ocultos y los que se cotizan por WhatsApp no cuentan), así que no hay que escribirlo.
//   nombre: lo que se ve en el menú (tituloInicio: el nombre de la tarjeta del inicio, si es otro) · href: la portada · categorias: las categorías que cuentan para el "Desde"
//   imagen / alt: la foto cuadrada (1:1) de la tarjeta del inicio y su descripción
// Si una sección se queda sin productos disponibles, desaparece sola del menú y del inicio.
// ===========================================================
const SECCIONES_PRINCIPALES = [
  { id:"cuadros", nombre:"Cuadros", tituloInicio:"Cuadros personalizados", href:"cuadros-personalizados/",
    categorias:["Cuadros","Cuadros personalizados"],
    imagen:"imagenes/cuadro-con-foto-elige-tu-cuadro-afiche.webp", alt:"Elige tu cuadro: marcos vacíos de madera en tres estilos, plano grande café, gris y beige, y con profundidad en cuatro colores" },
  { id:"stickers", nombre:"Stickers", href:"stickers/",
    categorias:["Stickers","Stickers personalizados"],
    imagen:"imagenes/stickers-anime-portada.webp", alt:"Dos sets de stickers de anime y varios stickers troquelados sueltos" },
  { id:"fotografias", nombre:"Fotografías", href:"fotografias/",
    categorias:["Fotografías","Fotografías Polaroid"],
    imagen:"imagenes/fotos-polaroid-portada.webp", alt:"Fotos estilo Polaroid colgadas de un cordel con un gancho de madera, sobre una pila de fotos" },
  { id:"calendarios", nombre:"Calendarios", href:"calendarios-personalizados/",
    categorias:["Calendarios"],
    imagen:"imagenes/calendario-imantado-2027-v2-portada.webp", alt:"Calendario imantado 2027 con tus fotos: seis diseños de tarjetas mensuales de 10 por 8 cm" },
  { id:"photocards", nombre:"Photocards", href:"photocards-personalizadas/",
    categorias:["Photocards","Photocards K-pop","Photocards cantantes"],
    imagen:"imagenes/photocards-personalizadas.webp", alt:"Photocards con retratos de jóvenes con camisa y corbata, una sostenida en la mano y varias apiladas" },
  { id:"regalos", nombre:"Regalos", href:"regalos-personalizados/",
    categorias:["Libretas","Posters","Marcapáginas","Flores eternas","Llaveros","Envoltorio de regalo","Etiquetas navideñas","Pizarra infantil","Álbum fotográfico","Encendedores"],
    imagen:"imagenes/llaveros-personalizados-portada.webp", alt:"Tres llaveros acrílicos con fotos y diseños personalizados" },
  { id:"pymes", nombre:"Pymes", href:"pymes/",
    categorias:["Stickers personalizados","Imanes","Tarjetas de presentación"],
    imagen:"imagenes/tarjetas-de-presentacion-portada.webp", alt:"Tarjetas de presentación personalizadas con logo" },
  { id:"fiestas", nombre:"Fiestas", href:"fiestas/",
    categorias:["Despedidas","Cumpleaños"],
    imagen:"imagenes/caritas-despedida-portada.webp", alt:"Caritas de 15x20 cm con fotos, unas con varilla y otras sin varilla, para una despedida de soltera" },
];

// ===========================================================
// 2b) PÁGINAS DE PRODUCTO
// Productos que tienen su propia página (una "ficha"). En el inicio y en la página de cuadros,
// la foto y el nombre de esa tarjeta llevan a la ficha:   "id del producto": "carpeta/"
// ===========================================================
const PAGINAS_DE_PRODUCTO = {
  "cuadro-navideno": "cuadros-personalizados/navidad/",
  "cuadro-enamorados": "cuadros-personalizados/aniversario/",   // también se vende en /cuadros-personalizados/san-valentin/ (el producto es el mismo)
  "cuadro-sanvalentin": "cuadros-personalizados/san-valentin/",
  "cuadro-spotify": "cuadros-personalizados/spotify/",
  "cuadro-diamadre": "cuadros-personalizados/dia-de-la-madre/",
  "cuadro-dianino": "cuadros-personalizados/dia-del-nino/",
  "cuadro-funebre": "cuadros-personalizados/funebre/",
  "cuadro-graduacion": "cuadros-personalizados/graduacion/",
  "cuadro-nacimiento": "cuadros-personalizados/nacimiento/",
  "cuadro-diapadre": "cuadros-personalizados/dia-del-padre/",
  "cuadro-cumpleanos": "cuadros-personalizados/cumpleanos/",
  "calendario-imantado-2027": "calendarios-personalizados/calendario-imantado-2027/",
};
