/**
 * ==============================================================================
 * INFORMACIÓN DEL ARCHIVO (service-worker.js)
 * - Qué hace: Intercepta peticiones del navegador para habilitar el soporte offline.
 *   Cachea recursos estáticos (HTML, CSS, JS, Iconos) y maneja estrategias de
 *   red/caché para la PWA de Precision Park.
 * - Dónde agregar credenciales de Mercado Pago: En el backend ('app.py', líneas 38-39).
 * - Dónde conectar MySQL: En el backend ('app.py', líneas 45-48).
 * - Dónde activar pagos reales: Configurando credenciales reales en 'app.py'. Las
 *   peticiones de cobros reales se saltan el caché y se envían directo a la red.
 * ==============================================================================
 */

// Nombre de la caché (se incrementa la versión al hacer modificaciones importantes)
const CACHE_NAME = 'precision-park-payments-v1';

// Recursos estáticos esenciales que se guardan en la caché al instalar la app
const STATIC_ASSETS = [
  '/',                          // Ruta raíz (renderizada por Flask)
  '/static/css/styles.css',      // Estilos CSS de la PWA
  '/static/js/script.js',        // Código JavaScript del frontend
  '/static/manifest.json',      // Archivo manifest de la PWA
  '/static/icons/icon-192.png', // Icono mediano de la PWA
  '/static/icons/icon-512.png'  // Icono grande de la PWA
];

// 1. EVENTO 'INSTALL': Se ejecuta cuando el navegador detecta por primera vez el Service Worker
self.addEventListener('install', (event) => {
  console.log('[Service Worker] Instalando y cacheando recursos estáticos...');
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => {
        // Añadir todos los recursos esenciales a la caché
        return cache.addAll(STATIC_ASSETS);
      })
      .then(() => {
        // Obliga al Service Worker activo a tomar el control inmediatamente
        return self.skipWaiting();
      })
  );
});

// 2. EVENTO 'ACTIVATE': Se ejecuta cuando el SW toma el control de la página
self.addEventListener('activate', (event) => {
  console.log('[Service Worker] Activando y limpiando cachés antiguas...');
  event.waitUntil(
    caches.keys().then((cacheNames) => {
      return Promise.all(
        cacheNames.map((cache) => {
          // Si hay cachés de versiones anteriores, eliminarlas
          if (cache !== CACHE_NAME) {
            console.log('[Service Worker] Eliminando caché obsoleta:', cache);
            return caches.delete(cache);
          }
        })
      );
    }).then(() => {
      // Reclamar el control de los clientes abiertos de forma inmediata
      return self.clients.claim();
    })
  );
});

// 3. EVENTO 'FETCH': Intercepta las solicitudes de red para buscar en la caché primero
self.addEventListener('fetch', (event) => {
  // Ignorar peticiones de la API de Mercado Pago o solicitudes POST que no se pueden cachear
  if (
    event.request.url.includes('mercadopago.com') || 
    event.request.method !== 'GET' ||
    event.request.url.includes('/api/history') ||
    event.request.url.includes('/api/process_payment') ||
    event.request.url.includes('/api/create_preference')
  ) {
    // Estas llamadas deben ir siempre directamente a la red sin pasar por el caché estático
    return;
  }

  event.respondWith(
    caches.match(event.request)
      .then((cachedResponse) => {
        // Retornar el recurso cacheado si existe
        if (cachedResponse) {
          return cachedResponse;
        }

        // Si no está en caché, realizar la petición HTTP regular a la red
        return fetch(event.request).then((networkResponse) => {
          // Si la respuesta es inválida o es de origen externo, no cachearla
          if (!networkResponse || networkResponse.status !== 200 || networkResponse.type !== 'basic') {
            return networkResponse;
          }

          // Clonar la respuesta de la red para guardarla en caché dinámicamente
          const responseToCache = networkResponse.clone();
          caches.open(CACHE_NAME).then((cache) => {
            cache.put(event.request, responseToCache);
          });

          return networkResponse;
        }).catch((err) => {
          console.log('[Service Worker] Error al buscar recurso en la red (offline):', err);
          // Si falla y la petición es por la página principal, retornar el caché del index '/'
          if (event.request.mode === 'navigate') {
            return caches.match('/');
          }
        });
      })
  );
});
