-- ==============================================================================
-- INFORMACIÓN DEL ARCHIVO (database.sql)
-- - Qué hace: Define el esquema de la base de datos 'precision_park' y la tabla
--   'pagos' para almacenar la placa, monto, fecha y estado de cada pago.
--   Incluye ejemplos de consultas para insertar, actualizar y ver historial.
-- - Dónde agregar credenciales de Mercado Pago: En el backend ('app.py', líneas 38-39).
-- - Dónde conectar MySQL: La conexión se realiza en 'app.py' (líneas 45-48) usando
--   las credenciales del servidor MySQL local.
-- - Dónde activar pagos reales: Configurando credenciales reales en 'app.py'.
-- ==============================================================================

-- 1. CREACIÓN DE LA BASE DE DATOS
-- Ejecuta esta sección en tu servidor MySQL para crear y seleccionar la base de datos.
CREATE DATABASE IF NOT EXISTS precision_park
  CHARACTER SET utf8mb4 
  COLLATE utf8mb4_unicode_ci;

USE precision_park;

-- 2. CREACIÓN DE LA TABLA 'pagos'
-- Esta tabla almacena la información de cada transacción de pago del estacionamiento.
CREATE TABLE IF NOT EXISTS pagos (
    id_pago INT AUTO_INCREMENT PRIMARY KEY,          -- Identificador único incremental del pago
    id_usuario VARCHAR(100) NOT NULL,               -- Identificador/correo del usuario que realiza el pago
    placa VARCHAR(20) NOT NULL,                      -- Matrícula/Placa del vehículo asociado
    monto DECIMAL(10, 2) NOT NULL,                   -- Monto cobrado en formato decimal (ej: 15.00, 120.00)
    fecha_pago TIMESTAMP DEFAULT CURRENT_TIMESTAMP,  -- Fecha y hora del registro del pago (autogenerado)
    metodo_pago VARCHAR(50) NOT NULL,                -- Método de pago (ej: credit_card, ticket, spei, tarjeta_simulada)
    estado_pago VARCHAR(50) NOT NULL,                -- Estado de la transacción (aprobado, rechazado, pendiente)
    referencia_pago VARCHAR(100) NOT NULL            -- Referencia de la pasarela de pagos (ej: MP-123456, TX-SIM-123)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ==============================================================================
-- CONSULTAS REQUERIDAS DEL SISTEMA (Ejemplos de referencia)
-- ==============================================================================

-- A. INSERTAR PAGO (Se ejecuta cuando se procesa un nuevo cobro)
-- Parámetros a reemplazar:
-- :id_usuario -> Email/Username del usuario (ej: 'carlos@mail.com')
-- :placa -> Placa del vehículo (ej: 'HFD-342')
-- :monto -> Costo del servicio (ej: 15.00)
-- :metodo_pago -> Vía utilizada ('credit_card', 'tarjeta_simulada', etc.)
-- :estado_pago -> Resultado del pago ('aprobado', 'rechazado', 'pendiente')
-- :referencia_pago -> ID de transacción retornado por la pasarela (ej: 'TX-SIM-982183')
-- SQL:
-- INSERT INTO pagos (id_usuario, placa, monto, metodo_pago, estado_pago, referencia_pago) VALUES ('carlos@mail.com', 'HFD-342', 15.00, 'tarjeta_simulada', 'aprobado', 'TX-SIM-982183');

-- B. ACTUALIZAR PAGO (Se ejecuta si cambia el estado del pago, por ejemplo de 'pendiente' a 'aprobado')
-- Parámetros a reemplazar:
-- :estado_pago -> Nuevo estado ('aprobado', 'rechazado')
-- :id_pago -> ID del registro a modificar
-- SQL:
-- UPDATE pagos SET estado_pago = 'aprobado' WHERE id_pago = 1;

-- C. CONSULTAR HISTORIAL (Se ejecuta para listar todos los pagos registrados ordenados por fecha más reciente)
-- SQL:
-- SELECT id_pago, id_usuario, placa, monto, fecha_pago, metodo_pago, estado_pago, referencia_pago FROM pagos ORDER BY fecha_pago DESC;

-- D. CONSULTAR PAGO POR PLACA (Útil para saber el último estado de pago de una placa en específico)
-- Parámetros a reemplazar:
-- :placa -> Placa a buscar
-- SQL:
-- SELECT * FROM pagos WHERE placa = 'HFD-342' ORDER BY fecha_pago DESC LIMIT 1;
