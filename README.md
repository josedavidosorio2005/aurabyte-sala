# Aurabyte Sala

Aplicación de portafolio para operar un restaurante o bar colombiano. El propietario personaliza la marca, organiza sus mesas por zona y mantiene la carta. Durante el servicio, el personal toma pedidos y registra el cobro en pesos colombianos.

[Probar la demo interactiva](https://josedavidosorio2005.github.io/aurabyte-sala/)

## Recorrido de dos minutos

1. En **Personalizar**, cambia Casa Laurel por el nombre de tu negocio y elige un color.
2. En **Carta**, crea una bebida con su categoría y precio.
3. En **Mesas**, abre una mesa de la terraza, indica los comensales y agrega dos bebidas.
4. Edita el precio desde la carta. Al volver a la mesa, el pedido conserva el precio original.
5. Registra el cobro por efectivo, tarjeta o transferencia. En **Caja** puedes consultar el detalle de la venta y en **Mesas** vuelve a aparecer libre.

## Ejecutar con base de datos

Requiere Node.js 24 o posterior y Git. Desde PowerShell, macOS o Linux:

```sh
git clone https://github.com/josedavidosorio2005/aurabyte-sala.git
cd aurabyte-sala
npm test
npm start
```

Abre http://127.0.0.1:3000. El servidor crea el archivo local `sala.sqlite`. Las variables `PORT` y `SALA_DB` permiten cambiar el puerto y la ruta de la base de datos. El proyecto utiliza módulos incluidos en Node.js.

## Diseño y decisiones

| Componente | Responsabilidad |
| --- | --- |
| Interfaz web | HTML semántico, CSS adaptable y módulos JavaScript. Diálogos de servicio, carta por categorías y caja histórica. |
| Dominio compartido | Valida aforo, disponibilidad, precios, cantidades y cierre. Cada línea guarda el precio y nombre al tomar el pedido. |
| Servidor HTTP | Expone el estado y recibe comandos con versión esperada. El servidor calcula los totales y valida cada operación. |
| SQLite | Un documento versionado por instalación. Un UPDATE condicional guarda la venta y la liberación de la mesa en una única escritura. Un conflicto devuelve HTTP 409. |
| Demo pública | Cada navegador administra su propia copia en localStorage. Web Locks coordina las escrituras entre pestañas del mismo origen. |

### API local

- `GET /api/state` devuelve el negocio, la carta, las mesas, las ventas y la versión.
- `POST /api/actions` recibe JSON como `{"version":0,"action":{"type":"open","table":1,"guests":2}}`. Las acciones admitidas se encuentran en `docs/domain.mjs`.
- `npm test` verifica reglas de negocio, precio histórico, artículos agotados, cobro concurrente y persistencia tras reiniciar.

## Alcance de la versión

Cada instalación administra un establecimiento. La demo pública guarda datos en el navegador y el servidor escucha en la interfaz local. Los medios de pago se registran manualmente. Para una puesta en producción multiusuario quedarían autenticación por roles, conciliación de pagos, respaldo automático y facturación electrónica.

## Asistente e integraciones

El asistente funciona en español mediante consultas guiadas sobre los datos del establecimiento. Busca mesas por zona y aforo, consulta precios, productos agotados, consumo abierto y ventas del día en hora colombiana. Funciona en el dispositivo sin claves de API.

En **Integraciones**, el equipo puede abrir un mensaje de WhatsApp o un correo con la carta disponible, copiar su texto, imprimirla o guardarla como PDF. La caja exporta un CSV compatible con Excel y Google Sheets. Desde el detalle de una venta se puede imprimir el comprobante interno. El envío final del mensaje se realiza en la aplicación elegida.

**Carta para clientes** genera un enlace de solo lectura con una copia de la carta disponible. El cliente puede buscar por producto o categoría y filtrar por presupuesto. El enlace contiene nombre comercial, color, productos y precios. Cuando se modifica la carta, hay que generar y compartir un enlace nuevo.

## Pase de servicio

En Mesas, agrega productos y usa **Enviar a preparación**. Cada envío agrupa las nuevas unidades por estación. La estación de cada producto se configura en Carta. En **Comandas**, cocina y barra pueden filtrar su bandeja, empezar una preparación, marcarla lista y confirmar su entrega. El salón muestra cuáles están listas para llevar. Las pestañas del mismo navegador se actualizan al recibir cambios y el servidor local consulta las novedades cada cinco segundos en Mesas y Comandas, fuera de los formularios.

El asistente responde a **Comandas listas**. Desde una mesa, **Dividir la cuenta** calcula partes iguales en pesos enteros y asigna el sobrante de un peso a las primeras partes. El cobro conserva un solo medio de pago.

## Carta visual y venta asistida

En **Carta → Editar** puedes cargar fotos JPG, PNG y WebP desde el dispositivo, usar una URL HTTPS o elegir imágenes ilustrativas de la galería. Configura descripción, recomendación de la casa, precio habitual y precio en oferta. El precio vigente se aplica al agregar nuevas unidades, incluso cuando la mesa ya está abierta. Las unidades anteriores conservan su importe.

En **Personalizar** elige galería o lista, presentación, color y número público de WhatsApp con indicativo internacional. **Vista previa de cliente** permite probar el diseño y armar una selección. El cliente ve el total estimado y puede preparar una consulta por WhatsApp si se configuró el número. La confirmación del pedido queda en manos del establecimiento.

Los enlaces públicos contienen una copia de la carta. Para compartir cambios, genera un enlace nuevo. Con fotos cargadas que excedan el tamaño del enlace, usa la opción de imprimir como PDF con imágenes, o utiliza direcciones HTTPS para las fotos.

**Descargar carta interactiva** crea un HTML para enviar como archivo. Conserva búsqueda, filtros, selección y cálculo de total. Incluye las fotos subidas y las de la galería dentro del archivo. Las imágenes por URL y el envío a WhatsApp requieren conexión.
