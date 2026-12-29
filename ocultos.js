/* ===========================================================
     PRODUCTOS NO DISPONIBLES · ocultar sin borrar
     Escribe más abajo (después de las explicaciones), una línea por producto que NO tengas por ahora.
     Cuando vuelva el stock, borra esa línea (o ponle # al comienzo) y
     el producto reaparece con su precio y sus opciones intactos.
     =========================================================== */
const PRODUCTOS_OCULTOS = `
# ----------------------------------------------------------------
# Todo lo que empiece con # se ignora. No uses comillas ni comas.
#
# FORMAS DE ESCRIBIR UNA LÍNEA (escríbelas debajo de esta explicación):
#
#   1) Solo el producto: queda oculto hasta que borres la línea.
#        Cuadro personalizado navideño
#
#   2) Producto + fecha de regreso: reaparece solo ese día.
#        Set de stickers anime | vuelve 15-12-2026
#
#   3) Una categoría completa:
#        categoria: Libretas
#
# El producto se escribe como se ve en la tienda (da igual si usas
# mayúsculas o tildes) o con su código, por ejemplo: cuadro-navideno
#
# Después de guardar, abre tu tienda con ?ocultos al final de la
# dirección (accesorizate.cl/?ocultos). Arriba verás qué se está
# ocultando y si alguna línea quedó mal escrita.
# ----------------------------------------------------------------

categoria: Encendedores
Pizarra infantil + plumones
Álbum fotográfico personalizado

`;

// ===========================================================
// STOCK DE CUADROS (por marco)
// Una línea por marco, así:   tamaño y color: unidades          (0 = agotado)
//     Ejemplo:   30x40 Negro: 2
//   - El stock es por MARCO, no por producto: lo comparten «Cuadro + foto» y todos los cuadros personalizados que usan ese marco.
//   - Un marco que NO está en esta lista no tiene límite (se puede pedir sin tope).
//   - Cuando vendas, baja la cifra aquí; cuando repongas, súbela. El sitio se actualiza solo en 1 o 2 minutos.
//   - Las líneas que empiezan con # son comentarios (no se leen).
//   - Los nombres se escriben como en la tienda: Blanco, Negro, Madera clara, Madera naranjo, Gris, Beige, Café, Café con blanco.
// ===========================================================
const STOCK_MARCOS = `
# Marcos pequeños (Cuadro + foto)
10x15 Café con blanco: 10
13x18 Café con blanco: 0
15x20 Café con blanco: 11
18x24 Café con blanco: 9
13x18 Café: 3
18x24 Café: 3

# 20x30
20x30 Blanco: 5
20x30 Negro: 1
20x30 Madera clara: 7
20x30 Madera naranjo: 0
20x30 Gris: 2
20x30 Beige: 2

# 21x29
21x29 Blanco: 0
21x29 Negro: 0
21x29 Madera clara: 0
21x29 Madera naranjo: 3

# 30x40
30x40 Blanco: 0
30x40 Negro: 2
30x40 Madera clara: 0
30x40 Madera naranjo: 0

# 33x48
33x48 Café: 10

# Tienes estos marcos pero todavía NO están en la web (cuando los subas, quita el # de adelante):
# 30x30 Fondo: 2
# 10x15 Otro modelo: 3
`;
