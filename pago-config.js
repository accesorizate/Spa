/* ===========================================================
   PAGO CON TARJETA (Flow) · interruptor
   Cambia SOLO la palabra que está entre comillas, en la línea de abajo:

     "apagado"  → no se muestra nada: el carrito funciona como siempre (solo transferencia por WhatsApp).
     "prueba"   → el botón "Pagar con tarjeta" SOLO lo ves tú, entrando a la tienda con  ?probarflow=1
                  (por ejemplo https://accesorizate.cl/?probarflow=1). Sirve para probar en el sandbox de Flow.
                  Para dejar de verlo en tu navegador: entra una vez con  ?probarflow=0
     "activo"   → todos los clientes ven "Pagar con tarjeta" (úsalo cuando ya funcione en producción).

   Este archivo es tuyo: las actualizaciones del sitio no lo reemplazan.
   =========================================================== */
window.PAGO_CONFIG = { modo: "activo" };
