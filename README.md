# Atlas — mapas de juegos

Atlas te permite organizar mapas de juegos, colocar puntos de interés, trazar rutas y llevar un registro de objetos.

## Demo

La [demo en vivo](https://lornark.github.io/atlas-mapas/?demo=1) carga un mapa ficticio de Brumaria. Los cambios de la demo se guardan solo en el navegador que la visita; usa **Exportar respaldo** para llevar tus cambios a otro equipo.

## Ejecutar Atlas en tu equipo

1. Instala Node.js si aún no está instalado.
2. En Windows, abre `Iniciar Atlas.bat`.
3. La app abre en `http://127.0.0.1:4173` y guarda tus mapas en `local-data/`.

También puedes ejecutar `node server.js` desde esta carpeta y abrir esa dirección en el navegador.

## Respaldos

Usa **Exportar respaldo** para guardar una copia JSON de tus juegos y mapas. Los archivos locales de `local-data/` y los respaldos personales están excluidos de Git para evitar que tus mapas privados se publiquen por accidente.

## Publicación

La demo pública se despliega con GitHub Pages cuando se actualiza la rama `main`. GitHub Pages solo aloja la interfaz estática; no comparte los datos locales entre visitantes.

