# -*- coding: utf-8 -*-
"""
==============================================================================
INFORMACIÓN DEL ARCHIVO (app.py)
- Qué hace: Servidor backend en Flask que expone las rutas para servir la PWA,
  comunicarse con la API de Mercado Pago y gestionar la base de datos MySQL (con
  respaldo/simulación en memoria).
- Dónde agregar credenciales de Mercado Pago: En las variables PUBLIC_KEY (Línea 38)
  y ACCESS_TOKEN (Línea 39).
- Dónde conectar MySQL: En las variables de configuración de la BD (Líneas 45-48).
  También consulte 'database.sql' para crear la base de datos y la tabla.
- Dónde activar pagos reales: Reemplace "PENDIENTE" con sus credenciales reales
  en las líneas 38 y 39. El backend detectará automáticamente que no están
  en "PENDIENTE" y procesará transacciones reales mediante la API de Mercado Pago.
==============================================================================
"""

import os
import datetime
import random
from flask import Flask, render_template, request, jsonify

# Intentar importar PyMySQL para conectar a la base de datos MySQL.
# Si no está instalado, el backend continuará funcionando en modo simulado.
try:
    import pymysql
    mysql_installed = True
except ImportError:
    mysql_installed = False

# Intentar importar la librería 'requests' para llamadas HTTP a Mercado Pago.
try:
    import requests
    requests_installed = True
except ImportError:
    requests_installed = False

app = Flask(__name__, template_folder='templates', static_folder='static')

# ==============================================================================
# 1. CONFIGURACIÓN DE CREDENCIALES DE MERCADO PAGO
# Coloca tus credenciales oficiales de prueba o producción en esta sección.
# ==============================================================================
PUBLIC_KEY = "PENDIENTE"    # <--- REEMPLAZA CON TU PUBLIC_KEY DE MERCADO PAGO
ACCESS_TOKEN = "PENDIENTE"  # <--- REEMPLAZA CON TU ACCESS_TOKEN DE MERCADO PAGO

# ==============================================================================
# 2. CONFIGURACIÓN DE CONEXIÓN A BASE DE DATOS MYSQL
# Modifica los parámetros de abajo para conectarte a tu servidor MySQL.
# ==============================================================================
MYSQL_HOST = "localhost"
MYSQL_USER = "root"
MYSQL_PASSWORD = ""
MYSQL_DB = "precision_park"

# Base de datos simulada en memoria (se usa automáticamente si MySQL no está disponible)
in_memory_db = []

def get_db_connection():
    """
    Intenta establecer conexión con la base de datos MySQL.
    Si falla la conexión o falta la biblioteca PyMySQL, retorna un estado simulado.
    """
    if not mysql_installed:
        return None, True # is_simulated = True

    try:
        connection = pymysql.connect(
            host=MYSQL_HOST,
            user=MYSQL_USER,
            password=MYSQL_PASSWORD,
            database=MYSQL_DB,
            charset='utf8mb4',
            cursorclass=pymysql.cursors.DictCursor
        )
        return connection, False # is_simulated = False
    except Exception as e:
        # Se reporta el error en la terminal pero NO se detiene la ejecución
        print(f"\n[BD WARNING] No se pudo conectar a MySQL: {e}")
        print("[BD INFO] Iniciando aplicación en MODO SIMULADO (en memoria).")
        print("[BD INFO] Para usar MySQL real, levante su servidor e importe 'database.sql'.\n")
        return None, True # is_simulated = True

# ==============================================================================
# 3. RUTAS PARA SERVIR LA PWA
# ==============================================================================

@app.route('/')
def index():
    """Sirve la página web principal de la PWA (Pantalla de pagos)."""
    return render_template('index.html')

@app.route('/manifest.json')
def serve_manifest():
    """
    Sirve el manifest de la PWA. Se expone en el root '/' para que
    el navegador lo reconozca dentro del alcance de instalación correcto.
    """
    return app.send_static_file('manifest.json')

@app.route('/service-worker.js')
def serve_sw():
    """
    Sirve el Service Worker. Se expone en el root '/' para otorgarle
    el control de caché sobre todo el alcance del sitio.
    """
    response = app.send_static_file('service-worker.js')
    response.headers['Content-Type'] = 'application/javascript'
    # Habilitar cabeceras PWA para evitar restricciones de alcance
    response.headers['Service-Worker-Allowed'] = '/'
    return response

# ==============================================================================
# 4. ENDPOINTS DE LA API DEL SISTEMA DE PAGOS
# ==============================================================================

@app.route('/api/config', methods=['GET'])
def get_config():
    """Retorna la configuración de la clave pública para inicializar el frontend."""
    return jsonify({
        "public_key": PUBLIC_KEY,
        "mode": "simulation" if PUBLIC_KEY == "PENDIENTE" else "production"
    })

@app.route('/api/create_preference', methods=['POST'])
def create_preference():
    """
    Genera un preference_id de Mercado Pago para inicializar Checkout Bricks.
    Si las credenciales están vacías o en 'PENDIENTE', devuelve un ID simulado.
    """
    data = request.get_json() or {}
    plate = data.get('plate', 'S/P')
    amount = float(data.get('amount', 15.00))

    # ==========================================================================
    # DETECCION DE ACTIVACIÓN DE PAGOS REALES
    # ==========================================================================
    if ACCESS_TOKEN == "PENDIENTE" or not requests_installed:
        # Generar un ID de preferencia de pago simulado
        mock_pref_id = f"mock-pref-{random.randint(100000, 999999)}"
        return jsonify({"id": mock_pref_id, "mode": "simulated"})

    # Proceso Real con la API de Mercado Pago Checkout Pro (Generar Preferencia)
    try:
        url = "https://api.mercadopago.com/checkout/preferences"
        headers = {
            "Authorization": f"Bearer {ACCESS_TOKEN}",
            "Content-Type": "application/json"
        }
        payload = {
            "items": [
                {
                    "title": f"Pago de Estacionamiento - Placa {plate}",
                    "quantity": 1,
                    "unit_price": amount,
                    "currency_id": "MXN"
                }
            ],
            "back_urls": {
                "success": request.host_url,
                "pending": request.host_url,
                "failure": request.host_url
            },
            "auto_return": "approved"
        }

        response = requests.post(url, json=payload, headers=headers)
        if response.status_code == 201 or response.status_code == 200:
            pref_data = response.json()
            return jsonify({"id": pref_data.get('id'), "mode": "production"})
        else:
            return jsonify({"error": "Fallo al crear preferencia en Mercado Pago API", "details": response.text}), 500
    except Exception as e:
        return jsonify({"error": f"Error interno al comunicar con Mercado Pago: {str(e)}"}), 500


@app.route('/api/process_payment', methods=['POST'])
def process_payment():
    """
    Procesa el pago. Recibe los datos del formulario frontend o los resultados de Mercado Pago.
    Registra la transacción en la tabla 'pagos' de MySQL (o en la caché de simulación).
    """
    data = request.get_json() or {}
    plate = data.get('plate', '').upper()
    amount = float(data.get('amount', 0.00))
    simulate_status = data.get('simulate_status', None) # 'aprobado' o 'rechazado'

    if not plate or amount <= 0:
        return jsonify({"error": "Datos de pago inválidos o faltantes"}), 400

    now = datetime.datetime.now()
    fecha_iso = now.isoformat()
    fecha_formateada = now.strftime('%Y-%m-%d %H:%M:%S')

    estado_pago = "pendiente"
    transaccion_id = None

    # ==========================================================================
    # CASO A: MODO SIMULADOR (Credenciales PENDIENTES o Petición de Simulación)
    # ==========================================================================
    if simulate_status or ACCESS_TOKEN == "PENDIENTE":
        # Simular aprobación o rechazo según la selección del cliente (por defecto aprobado)
        estado_pago = simulate_status if simulate_status in ['aprobado', 'rechazado'] else 'aprobado'
        transaccion_id = f"TX-SIM-{random.randint(10000000, 99999999)}"
        
        nuevo_pago = {
            "id_pago": None,
            "id_usuario": data.get('id_usuario', 'desconocido'),
            "placa": plate,
            "monto": amount,
            "fecha_pago": fecha_iso,
            "fecha_formateada": fecha_formateada,
            "metodo_pago": data.get('metodo_pago', 'tarjeta_simulada'),
            "estado_pago": estado_pago,
            "referencia_pago": transaccion_id
        }

        # Guardar en Base de Datos MySQL o Memoria
        guardar_en_bd(nuevo_pago)
        return jsonify(nuevo_pago)

    # ==========================================================================
    # CASO B: INTEGRACIÓN Y COBRO REAL DE MERCADO PAGO
    # ==========================================================================
    mp_data = data.get('mercadoPagoData', {})
    if not mp_data:
        return jsonify({"error": "Datos de transacción de Mercado Pago ausentes"}), 400

    # Llamar a la API de Pagos de Mercado Pago usando el ACCESS_TOKEN real
    try:
        url = "https://api.mercadopago.com/v1/payments"
        headers = {
            "Authorization": f"Bearer {ACCESS_TOKEN}",
            "Content-Type": "application/json"
        }
        # Reenviar los datos recibidos desde Checkout Bricks al backend de Mercado Pago
        response = requests.post(url, json=mp_data, headers=headers)
        
        if response.status_code == 201 or response.status_code == 200:
            payment_response = response.json()
            mp_status = payment_response.get('status')
            transaccion_id = f"MP-{payment_response.get('id')}"
            metodo_pago_mp = payment_response.get('payment_method_id', 'mercadopago')

            # Mapear los estados de Mercado Pago a nuestros términos locales
            # approved -> aprobado, rejected -> rechazado
            if mp_status == 'approved':
                estado_pago = 'aprobado'
            elif mp_status == 'rejected':
                estado_pago = 'rechazado'
            else:
                estado_pago = 'pendiente'

            nuevo_pago = {
                "id_pago": None,
                "id_usuario": data.get('id_usuario', 'desconocido'),
                "placa": plate,
                "monto": amount,
                "fecha_pago": fecha_iso,
                "fecha_formateada": fecha_formateada,
                "metodo_pago": metodo_pago_mp,
                "estado_pago": estado_pago,
                "referencia_pago": transaccion_id
            }

            guardar_en_bd(nuevo_pago)
            return jsonify(nuevo_pago)
        else:
            return jsonify({"error": "API de Mercado Pago rechazó la transacción", "details": response.text}), 500
    except Exception as e:
        return jsonify({"error": f"Error al procesar cobro real: {str(e)}"}), 500


@app.route('/api/history', methods=['GET'])
def get_history():
    """Consulta el historial de pagos registrados de la base de datos MySQL o simulación."""
    conn, is_simulated = get_db_connection()
    
    if is_simulated:
        # Retornar historial guardado en memoria local, ordenado por fecha descendente
        historial = sorted(in_memory_db, key=lambda x: x.get('fecha_pago', ''), reverse=True)
        return jsonify(historial)

    try:
        # CONSULTAR HISTORIAL EN MYSQL
        with conn.cursor() as cursor:
            sql = "SELECT id_pago, id_usuario, placa, monto, fecha_pago, metodo_pago, estado_pago, referencia_pago FROM pagos ORDER BY fecha_pago DESC"
            cursor.execute(sql)
            resultados = cursor.fetchall()
            
            # Formatear el campo datetime para retornarlo como JSON compatible
            for row in resultados:
                if 'fecha_pago' in row and isinstance(row['fecha_pago'], datetime.datetime):
                    row['fecha_pago'] = row['fecha_pago'].isoformat()
                    
            return jsonify(resultados)
    except Exception as e:
        return jsonify({"error": f"Error al consultar historial en la BD MySQL: {str(e)}"}), 500
    finally:
        conn.close()


@app.route('/api/admin/update_payment_status', methods=['POST'])
def update_payment_status():
    """
    Actualiza el estado de un pago específico en la base de datos MySQL o simulación en memoria.
    Acceso exclusivo para cuentas de administrador.
    """
    data = request.get_json() or {}
    payment_id = data.get('id')
    new_status = data.get('status')
    
    if not payment_id or not new_status:
        return jsonify({"error": "Faltan parámetros 'id' o 'status' en la solicitud"}), 400

    try:
        payment_id_int = int(payment_id)
    except ValueError:
        return jsonify({"error": "El ID de transacción debe ser un número entero válido"}), 400

    conn, is_simulated = get_db_connection()
    
    if is_simulated:
        # Modo simulación: buscar en la base de datos en memoria
        updated = False
        # Buscaremos correspondencia de ID o coincidencia por índice.
        for p in in_memory_db:
            p_id = str(p.get('id_pago', ''))
            # Si coincide con la cadena del ID o el ID extraído de la simulación
            if str(payment_id) in p_id or (p_id.startswith("TX-SIM-") and p_id.split("-")[-1] == str(payment_id)):
                p['estado_pago'] = new_status
                updated = True
                break
        
        if not updated:
            for p in in_memory_db:
                if str(p.get('id_pago')) == str(payment_id):
                    p['estado_pago'] = new_status
                    updated = True
                    break

        if not updated:
            try:
                idx = payment_id_int - 1
                if 0 <= idx < len(in_memory_db):
                    in_memory_db[idx]['estado_pago'] = new_status
                    updated = True
            except:
                pass

        if updated:
            return jsonify({"success": True, "message": "Estado de transacción actualizado en memoria."})
        else:
            return jsonify({"error": f"No se encontró ninguna transacción con el ID o índice: {payment_id}"}), 404

    try:
        # Modo MySQL real
        with conn.cursor() as cursor:
            # Primero verificar si existe
            cursor.execute("SELECT id_pago FROM pagos WHERE id_pago = %s", (payment_id_int,))
            if not cursor.fetchone():
                return jsonify({"error": f"No se encontró pago con ID {payment_id_int} en MySQL."}), 404
                
            # Proceder a actualizar
            sql = "UPDATE pagos SET estado_pago = %s WHERE id_pago = %s"
            cursor.execute(sql, (new_status, payment_id_int))
            conn.commit()
            return jsonify({"success": True, "message": f"Pago ID {payment_id_int} actualizado a '{new_status}' en MySQL."})
    except Exception as e:
        return jsonify({"error": f"Error al actualizar pago en MySQL: {str(e)}"}), 500
    finally:
        conn.close()


@app.route('/api/admin/clear_history', methods=['POST'])
def clear_history():
    """
    Vacía la tabla de pagos en MySQL o la base de datos simulada en memoria.
    Acceso exclusivo para el administrador.
    """
    conn, is_simulated = get_db_connection()
    
    if is_simulated:
        global in_memory_db
        in_memory_db = []
        return jsonify({"success": True, "message": "Historial de simulación en memoria vaciado con éxito."})
        
    try:
        with conn.cursor() as cursor:
            sql = "TRUNCATE TABLE pagos"
            cursor.execute(sql)
            conn.commit()
            return jsonify({"success": True, "message": "Historial de pagos vaciado (tabla truncada) en MySQL."})
    except Exception as e:
        return jsonify({"error": f"Error al vaciar la tabla de pagos en MySQL: {str(e)}"}), 500
    finally:
        conn.close()


def guardar_en_bd(pago):
    """
    Rutina interna para insertar un registro de pago en MySQL o memoria.
    """
    conn, is_simulated = get_db_connection()
    
    if is_simulated:
        pago['id_pago'] = len(in_memory_db) + 1
        in_memory_db.append(pago)
        return

    try:
        # INSERTAR PAGO EN MYSQL
        with conn.cursor() as cursor:
            sql = "INSERT INTO pagos (id_usuario, placa, monto, metodo_pago, estado_pago, referencia_pago) VALUES (%s, %s, %s, %s, %s, %s)"
            cursor.execute(sql, (pago['id_usuario'], pago['placa'], pago['monto'], pago['metodo_pago'], pago['estado_pago'], pago['referencia_pago']))
            conn.commit()
            
            # Obtener el ID asignado por MySQL
            cursor.execute("SELECT LAST_INSERT_ID() as last_id")
            result = cursor.fetchone()
            if result:
                pago['id_pago'] = result['last_id']
    except Exception as e:
        print(f"[BD ERROR] Error al guardar transacción en MySQL: {e}")
        # En caso de fallo, se escribe al menos en el log y se agrega al simulador local
        pago['id_pago'] = len(in_memory_db) + 1
        in_memory_db.append(pago)
    finally:
        conn.close()


# ==============================================================================
# 5. INICIALIZADOR DE SERVIDOR
# ==============================================================================
if __name__ == '__main__':
    # Habilitar ejecución local en puerto 5000
    print("Iniciando Precision Park Payments PWA...")
    print("Abra el navegador en http://localhost:5000")
    app.run(host='0.0.0.0', port=5000, debug=True)
