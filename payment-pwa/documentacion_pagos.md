# Documentación Técnica: Módulo de Pagos Electrónicos Integrado con Mercado Pago (PWA)

Este documento detalla el diseño, la arquitectura, el funcionamiento técnico y los beneficios de la integración del módulo de pagos electrónicos dentro de la Aplicación Web Progresiva (PWA) de **Precision Park**. Este material está redactado con un enfoque formal y estructurado para servir como sustento teórico y técnico para la tesis.

---

## 1. Objetivo del Módulo

El objetivo principal de este módulo es dotar a la plataforma **Precision Park** de una pasarela de pagos digitales segura y eficiente que permita a los conductores liquidar el cobro de su estancia en el estacionamiento (por horas, media estancia, día completo o pases premium) directamente desde sus dispositivos móviles o computadoras.

A nivel de negocio y técnico, busca:
*   **Automatización de Cobros:** Reducir la dependencia de cajeros físicos o personal manual, optimizando los tiempos operativos del estacionamiento.
*   **Seguridad Transaccional:** Delegar el procesamiento de datos sensibles de tarjetas bancarias a una plataforma certificada PCI-DSS (Mercado Pago).
*   **Conciliación Inmediata:** Actualizar de forma automática el estado del pago en la base de datos central de MySQL para permitir la salida física del vehículo una vez aprobado el cobro.

---

## 2. Tecnologías Utilizadas

La solución tecnológica se ha diseñado utilizando un stack robusto y compatible con arquitecturas de aplicaciones modernas y de alto rendimiento:

1.  **Frontend (PWA):**
    *   **HTML5 y CSS3 (Vanilla):** Para la estructura semántica y la interfaz de usuario moderna, adaptativa (Responsive Design) y con soporte para modo oscuro/claro.
    *   **JavaScript (ES6+):** Control dinámico de la interfaz de usuario, control de sesión de usuario (`sessionStorage`), gestión de la red y persistencia fuera de línea.
    *   **PWA Technologies:**
        *   `manifest.json`: Proporciona los metadatos para la instalación nativa del sistema en dispositivos móviles y de escritorio.
        *   `service-worker.js`: Intercepta peticiones del navegador, permitiendo el almacenamiento de recursos estáticos en caché y la consulta del historial de transacciones en modo offline mediante `LocalStorage`.
2.  **SDK de Mercado Pago (Checkout Bricks):**
    *   Carga asíncrona del script oficial de Mercado Pago para inicializar pasarelas seguras e interactivas de cobro por tarjeta de crédito, débito y medios alternativos (OXXO/SPEI).
3.  **Backend (Servidor Flask):**
    *   **Python + Flask:** Framework minimalista para la exposición de endpoints tipo RESTful API (`/api/create_preference`, `/api/process_payment`, `/api/history`, etc.).
    *   **PyMySQL:** Biblioteca de Python para interactuar de forma nativa con el servidor MySQL local de la tesis.
    *   **Requests:** Para la comunicación HTTP segura hacia la API de Mercado Pago en la nube.
4.  **Base de Datos (MySQL):**
    *   Motor relacional para el registro persistente de las transacciones bajo un esquema optimizado con campos específicos para auditorías financieras y de control de accesos.

---

## 3. Arquitectura y Diagrama de Flujo del Proceso

El flujo de pago involucra una comunicación tripartita entre el **Cliente (Frontend de la PWA)**, el **Servidor de Precision Park (Backend Flask)**, y la **Pasarela de Mercado Pago (API)**. 

### Diagrama de Secuencia y Flujo del Proceso (Mermaid)

El siguiente diagrama detalla cómo se procesa una solicitud de pago real y el comportamiento del simulador en caso de ausencia de credenciales reales:

```mermaid
sequenceDiagram
    autonumber
    actor Usuario as Conductor (PWA)
    participant Front as Frontend (script.js)
    participant Back as Backend Flask (app.py)
    participant MP as API Mercado Pago
    database BD as MySQL (pagos)

    Usuario->>Front: Ingresa Placa, selecciona Servicio y presiona "Iniciar Pago"
    Front->>Back: POST /api/create_preference (Placa, Monto)
    
    alt Credenciales "PENDIENTE" (Modo Simulado)
        Back-->>Front: Retorna Preference ID simulado
        Front->>Front: Renderiza Simulador de Tarjetas de Crédito
        Usuario->>Front: Selecciona "Simular Aprobado" o "Simular Rechazado"
        Front->>Back: POST /api/process_payment (Monto, Placa, Simulador Status, Usuario)
        Back->>BD: INSERT INTO pagos (Nuevo Pago con referencia simulada)
        Back-->>Front: Retorna JSON del pago guardado con estado simulado
    else Credenciales Oficiales (Modo Real)
        Back->>MP: POST /checkout/preferences (Token, Monto, Detalle)
        MP-->>Back: Retorna Preference ID Real de Mercado Pago
        Back-->>Front: Retorna Preference ID Real
        Front->>Front: Inicializa SDK y monta Payment Brick en el contenedor HTML
        Usuario->>Front: Digita datos reales de Tarjeta y hace clic en "Pagar"
        Front->>MP: Tokeniza tarjeta de forma segura en servidores de Mercado Pago
        MP-->>Front: Retorna Datos de Transacción Tokenizados (formData)
        Front->>Back: POST /api/process_payment (Placa, Monto, Usuario, formData)
        Back->>MP: POST /v1/payments (Procesar cobro con ACCESS_TOKEN)
        MP-->>Back: Retorna Respuesta del Pago (approved / rejected)
        Back->>BD: INSERT INTO pagos (Placa, Monto, id_usuario, metodo_pago, estado_pago, referencia_pago)
        Back-->>Front: Retorna JSON de la transacción persistida en MySQL
    end
    
    Front->>Front: Oculta formulario y renderiza Pantalla de Resultado (Aprobado/Rechazado)
    Front->>Usuario: Muestra Recibo Digital (Placa, Monto, ID Transacción y Fecha)
```

---

## 4. Estructura de la Base de Datos (Tabla `pagos`)

La tabla `pagos` ha sido adaptada al estándar de auditoría requerido por la tesis, incorporando las columnas que permiten rastrear el quién, cómo, cuándo y cuánto de cada transacción:

| Campo | Tipo de Datos | Descripción |
| :--- | :--- | :--- |
| **`id_pago`** | `INT AUTO_INCREMENT PRIMARY KEY` | Llave primaria incremental para identificar la fila internamente. |
| **`id_usuario`** | `VARCHAR(100)` | Correo electrónico o identificador del usuario que realizó la transacción (vinculado a la sesión). |
| **`placa`** | `VARCHAR(20)` | Matrícula/Placa del vehículo al que se le aplicará el saldo o liberación. |
| **`monto`** | `DECIMAL(10, 2)` | Valor total cobrado por el servicio (ejemplo: `15.00` o `120.00`). |
| **`fecha_pago`** | `TIMESTAMP DEFAULT CURRENT` | Fecha y hora en la que el registro fue ingresado a la BD (autogenerado). |
| **`metodo_pago`** | `VARCHAR(50)` | Tipo de medio de cobro seleccionado (ej: `credit_card`, `tarjeta_simulada`, `ticket`, `spei`). |
| **`estado_pago`** | `VARCHAR(50)` | Estado transaccional (`pendiente`, `aprobado`, `rechazado`). |
| **`referencia_pago`**| `VARCHAR(100)` | Código único de transacción generado por la pasarela de pagos (ej: `MP-12345678` o `TX-SIM-123456`). |

---

## 5. Ventajas de Implementar Pagos Electrónicos

La incorporación de este módulo proporciona ventajas estratégicas y operativas clave para el sistema de estacionamiento inteligente de la tesis:

1.  **Disponibilidad 24/7:** Al ser una PWA, los usuarios pueden pagar desde cualquier lugar y en cualquier momento, eliminando cuellos de botella en horas pico.
2.  **Reducción de Costos Operativos:** Minimiza la necesidad de contar con infraestructuras costosas como cajeros físicos automáticos de monedas y billetes, los cuales requieren mantenimiento constante y recolección de efectivo.
3.  **Seguridad y Transparencia:** Reduce el riesgo de robo o pérdida de efectivo. Además, el historial del sistema permite realizar auditorías inmediatas de recaudación en tiempo real.
4.  **Experiencia de Usuario de Primer Nivel:** Ofrece un flujo simplificado en el que el cliente ingresa su placa, paga en 3 clics y recibe un ticket digital instantáneo.
5.  **Modularidad y Escalabilidad:** El backend está preparado para que la transición entre el modo de simulación y el cobro real sea inmediata mediante la inyección de las variables de entorno oficiales de Mercado Pago.

---

## 6. Integración con Mercado Pago mediante Checkout Bricks

**Checkout Bricks** es un conjunto de módulos modulares y personalizables proporcionados por Mercado Pago para construir pasarelas de pago directamente dentro de la aplicación, manteniendo el control visual de la plataforma sin redirigir al usuario fuera de la aplicación.

### Detalle del Flujo de Inicialización y Activación Real:

1.  **Detección de Credenciales (Backend):**
    El servidor backend Flask analiza las siguientes constantes en `app.py`:
    ```python
    PUBLIC_KEY = "PENDIENTE"
    ACCESS_TOKEN = "PENDIENTE"
    ```
    Si el valor de estas variables permanece en `"PENDIENTE"`, el backend y el frontend inician de forma coordinada el **modo simulador de contingencia**. Esto permite probar todas las capacidades del sistema (escritura en base de datos, actualización por administrador, renderizado de recibos, etc.) de manera totalmente funcional.
2.  **Activación de Pagos Reales:**
    Para habilitar las transacciones financieras reales de tarjetas y transferencias bancarias en producción, solo es necesario reemplazar el valor `"PENDIENTE"` con las claves oficiales generadas en el panel de desarrolladores de Mercado Pago:
    *   **PUBLIC_KEY:** Utilizada por el SDK del Frontend en JavaScript para cargar el componente visual seguro.
    *   **ACCESS_TOKEN:** Utilizada por las rutas del Backend Flask en Python para autenticar las peticiones directas de cobro ante el servidor de Mercado Pago de forma segura en la nube.
3.  **Seguridad de Datos Bancarios:**
    Los números de tarjetas y códigos CVV digitados por el usuario en los Bricks son tokenizados directamente en los servidores seguros de Mercado Pago. El frontend de la PWA de Precision Park nunca interactúa ni almacena información bancaria sensible, cumpliendo estrictamente con la normativa internacional PCI-DSS y garantizando la protección de datos personales de los conductores.
