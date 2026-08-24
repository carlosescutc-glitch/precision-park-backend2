require('dotenv').config();
const express = require('express');
const cors = require('cors');
const fs = require('fs');
const path = require('path');
const mysql = require('mysql2/promise');
const { MercadoPagoConfig, Preference, Payment } = require('mercadopago');
const nodemailer = require('nodemailer');

// Inicializar Firebase Admin de forma segura (solo si hay credenciales disponibles o entorno GCP)
let firestoreDb = null;
try {
  const admin = require('firebase-admin');
  const { getFirestore } = require('firebase-admin/firestore');
  if (process.env.GOOGLE_APPLICATION_CREDENTIALS || process.env.FIREBASE_CONFIG || process.env.GAE_ENV) {
    admin.initializeApp({
      projectId: 'presicion-park1'
    });
    firestoreDb = getFirestore();
    console.log('[FIREBASE INFO] Firebase Admin inicializado correctamente.');
  } else {
    console.log('[FIREBASE INFO] Ejecutando localmente sin credenciales de Google. Firestore en el backend desactivado (los datos se sincronizan desde el frontend).');
  }
} catch (error) {
  console.warn(`[FIREBASE WARNING] No se pudo inicializar Firebase Admin: ${error.message}`);
}

const app = express();
const PORT = process.env.PORT || 3000;

// Habilitar CORS y JSON parsing
app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, 'src')));

// Archivo fallback para base de datos local en JSON
const FALLBACK_DB_PATH = path.join(__dirname, 'database', 'payments.json');

// Crear la carpeta database si no existe
if (!fs.existsSync(path.join(__dirname, 'database'))) {
  fs.mkdirSync(path.join(__dirname, 'database'), { recursive: true });
}

// Inicializar el archivo JSON local si no existe
if (!fs.existsSync(FALLBACK_DB_PATH)) {
  fs.writeFileSync(FALLBACK_DB_PATH, JSON.stringify([]));
}

// ==============================================================================
// 1. CONFIGURACIÓN DE MERCADO PAGO
// ==============================================================================
const ACCESS_TOKEN = process.env.MERCADO_PAGO_ACCESS_TOKEN || 'APP_USR-3125263750690600-070101-5a4b53cca78817ae4bd18cbd909d8fe4-3506635741';

const client = new MercadoPagoConfig({
  accessToken: ACCESS_TOKEN,
  options: { timeout: 10000 }
});

const preferenceClient = new Preference(client);
const paymentClient = new Payment(client);

// ==============================================================================
// 2. CONFIGURACIÓN Y CONEXIÓN DE BASE DE DATOS MYSQL
// ==============================================================================
const dbConfig = {
  host: process.env.MYSQL_HOST || 'localhost',
  user: process.env.MYSQL_USER || 'root',
  password: process.env.MYSQL_PASSWORD || '',
  database: process.env.MYSQL_DATABASE || 'precision_park'
};

let dbConnection = null;

async function getDBConnection() {
  try {
    if (!dbConnection) {
      dbConnection = await mysql.createConnection(dbConfig);
      console.log('[BD INFO] Conectado exitosamente a la base de datos MySQL.');
    }
    return dbConnection;
  } catch (error) {
    console.warn(`[BD WARNING] No se pudo conectar a MySQL: ${error.message}`);
    console.log('[BD INFO] El backend utilizará la base de datos local fallback JSON.');
    return null;
  }
}

// ==============================================================================
// 3. RUTAS DE LA API DE PAGOS
// ==============================================================================

// Endpoint para obtener información básica de configuración
app.get('/api/config', (req, res) => {
  res.json({
    mode: ACCESS_TOKEN === 'PENDIENTE' ? 'simulation' : 'production',
    message: 'Backend Precision Park conectado y configurado.'
  });
});

// Endpoint para enviar código de verificación de 6 dígitos por correo
app.post('/api/send_code', async (req, res) => {
  const { email, code, type } = req.body;
  
  if (!email || !code) {
    return res.status(400).json({ error: 'Faltan parámetros requeridos: email, code' });
  }

  console.log(`[VERIFICATION CODE] Código para ${email} (${type}): ${code}`);

  const smtpHost = process.env.SMTP_HOST;
  const smtpPort = process.env.SMTP_PORT || 587;
  const smtpUser = process.env.SMTP_USER;
  const smtpPass = process.env.SMTP_PASS;

  let transporter;

  try {
    if (smtpHost && smtpUser && smtpPass) {
      transporter = nodemailer.createTransport({
        host: smtpHost,
        port: parseInt(smtpPort),
        secure: parseInt(smtpPort) === 465,
        auth: {
          user: smtpUser,
          pass: smtpPass
        }
      });
    } else {
      let testAccount = await nodemailer.createTestAccount();
      transporter = nodemailer.createTransport({
        host: "smtp.ethereal.email",
        port: 587,
        secure: false,
        auth: {
          user: testAccount.user,
          pass: testAccount.pass
        }
      });
    }

    const isRecovery = type === 'recovery';
    const subject = isRecovery 
      ? 'Código de recuperación de contraseña - Precision Park' 
      : 'Código de verificación de correo - Precision Park';
    
    const message = isRecovery
      ? `Hola,\n\nHas solicitado restablecer tu contraseña. Ingresa el siguiente código de 6 dígitos en la aplicación para proceder:\n\n👉  ${code}  👈\n\nSi no solicitaste este cambio, puedes ignorar este correo.\n\nSaludos,\nEquipo Precision Park`
      : `Hola,\n\nGracias por registrarte en Precision Park. Para completar la creación de tu cuenta, ingresa el siguiente código de verificación de 6 dígitos:\n\n👉  ${code}  👈\n\nSaludos,\nEquipo Precision Park`;

    const info = await transporter.sendMail({
      from: smtpUser ? `"Precision Park" <${smtpUser}>` : '"Precision Park Demo" <no-reply@precisionpark.com>',
      to: email,
      subject: subject,
      text: message
    });

    console.log(`[EMAIL SENT] Enviado a ${email}. ID: ${info.messageId}`);
    
    if (!smtpHost) {
      const previewUrl = nodemailer.getTestMessageUrl(info);
      console.log(`[DEMO PREVIEW URL] Puedes ver el correo aquí: ${previewUrl}`);
      return res.json({ 
        success: true, 
        messageId: info.messageId, 
        previewUrl: previewUrl, 
        demoMode: true,
        code: code
      });
    }

    res.json({ success: true, messageId: info.messageId, demoMode: false });

  } catch (error) {
    console.error('[EMAIL ERROR] Error al enviar correo:', error);
    res.json({ 
      success: false, 
      error: error.message, 
      message: 'Fallo el envío real de correo, se utiliza fallback simulado', 
      demoMode: true,
      code: code 
    });
  }
});

// Endpoint para actualizar contraseña en Firebase Auth (Admin SDK) o Local Storage
app.post('/api/update_password', async (req, res) => {
  const { email, password } = req.body;
  
  if (!email || !password) {
    return res.status(400).json({ error: 'Faltan parámetros requeridos: email, password' });
  }

  try {
    const admin = require('firebase-admin');
    if (admin && admin.apps && admin.apps.length > 0) {
      const userRecord = await admin.auth().getUserByEmail(email);
      await admin.auth().updateUser(userRecord.uid, { password: password });
      console.log(`[AUTH INFO] Contraseña de ${email} actualizada en Firebase Auth.`);
      return res.json({ success: true, message: 'Contraseña actualizada en Firebase Auth.' });
    } else {
      console.log(`[AUTH INFO] Modo demo/local: Contraseña de ${email} simulada.`);
      return res.json({ success: true, message: 'Contraseña actualizada (modo simulación).' });
    }
  } catch (error) {
    console.error('[AUTH ERROR] Error al actualizar contraseña:', error);
    res.status(500).json({ error: error.message });
  }
});

// Endpoint para crear una preferencia de pago (Checkout Pro)
app.post('/api/create_preference', async (req, res) => {
  const { ticketCode, amount, spotId, placas, tipo, usuario, vehicle } = req.body;

  if (!amount) {
    return res.status(400).json({ error: 'Faltan parámetros requeridos: amount' });
  }

  try {
    const isRecharge = tipo === 'recharge';
    const preferenceResponse = await preferenceClient.create({
      body: {
        items: [
          {
            id: ticketCode || 'RECARGA',
            title: isRecharge 
              ? `Recarga de Billetera ParkNexus - ${usuario || 'Usuario'}` 
              : `Pago de Estacionamiento - Cajón ${spotId || 'S/E'} - Placa ${placas || 'S/P'}`,
            quantity: 1,
            unit_price: Number(amount),
            currency_id: 'MXN'
          }
        ],
        back_urls: {
          success: 'https://presicion-park1.web.app/',
          pending: 'https://presicion-park1.web.app/',
          failure: 'https://presicion-park1.web.app/'
        },
        auto_return: 'approved',
        notification_url: 'https://presicion-park1.web.app/api/mercadopago/webhook',
        metadata: {
          id_usuario: usuario || 'desconocido@mail.com',
          ticket: ticketCode || (isRecharge ? 'RECARGA' : 'S/T'),
          cajon: spotId || (isRecharge ? 'BILLETERA' : 'S/C'),
          placas: placas || (isRecharge ? 'RECARGA' : 'S/P'),
          vehicle: isRecharge ? 'Billetera' : (vehicle || 'Automóvil'),
          tipo: tipo || 'ticket'
        }
      }
    });

    res.json({ id: preferenceResponse.id, init_point: preferenceResponse.init_point });
  } catch (error) {
    console.error('[MP ERROR] Error al crear preferencia:', error);
    res.status(500).json({ error: 'Error al comunicarse con Mercado Pago para crear preferencia', details: error.message });
  }
});

// Endpoint para consultar el estado real de un pago usando la API oficial
app.get('/api/payment_status', async (req, res) => {
  const { id } = req.query;
  if (!id) {
    return res.status(400).json({ error: 'Falta el parámetro id' });
  }

  try {
    const paymentInfo = await paymentClient.get({ id: id });
    res.json(paymentInfo);
  } catch (error) {
    console.error('[MP ERROR] Error al consultar estado de pago:', error);
    res.status(500).json({ error: 'Error al consultar estado de pago', details: error.message });
  }
});

// Endpoint para procesar el pago directamente con el Payment Brick
app.post('/api/process_payment', async (req, res) => {
  const { amount, id_usuario, ticket, vehicle, placas, cajon, mercadoPagoData } = req.body;

  if (!amount || !mercadoPagoData) {
    console.warn('[BACKEND WARNING] Intento de pago sin datos obligatorios:', req.body);
    return res.status(400).json({ error: 'Faltan datos de cobro obligatorios.' });
  }

  console.log('\n--- NUEVO INTENTO DE PAGO ---');
  console.log('Monto:', amount);
  console.log('Usuario:', id_usuario);
  console.log('Método recibido en backend:', mercadoPagoData.payment_method_id);
  console.log('Token recibido en backend:', mercadoPagoData.token);
  console.log('Cuotas:', mercadoPagoData.installments);

  // Generar la llamada de creación de pago a Mercado Pago con idempotencia
  const idempotencyKey = req.body.idempotencyKey || req.headers['x-idempotency-key'] || ('idemp-' + Date.now() + '-' + Math.random().toString(36).substr(2, 9));

  try {
    const paymentResponse = await paymentClient.create({
      body: {
        transaction_amount: Number(amount),
        token: mercadoPagoData.token,
        description: `Pago Estacionamiento - Ticket ${ticket || 'S/T'} - Cajón ${cajon || 'S/C'}`,
        installments: Number(mercadoPagoData.installments),
        payment_method_id: mercadoPagoData.payment_method_id,
        issuer_id: mercadoPagoData.issuer_id ? Number(mercadoPagoData.issuer_id) : undefined,
        payer: {
          email: mercadoPagoData.payer.email,
          identification: mercadoPagoData.payer.identification
        },
        metadata: {
          ticket: ticket || 'S/T',
          cajon: cajon || 'S/C',
          placas: placas || 'S/P',
          vehicle: vehicle || 'Automóvil',
          id_usuario: id_usuario || 'desconocido@mail.com'
        }
      },
      requestOptions: {
        idempotencyKey: idempotencyKey
      }
    });

    const mpStatus = paymentResponse.status;
    const mpStatusDetail = paymentResponse.status_detail;
    
    // Obtener la fecha y hora actuales en hora estándar
    const now = new Date();
    const fecha = now.toISOString().split('T')[0];
    const hora = now.toTimeString().split(' ')[0];

    const cardLastFour = (paymentResponse.card && paymentResponse.card.last_four_digits) || '0000';
    const paymentMethodId = paymentResponse.payment_method_id || 'credit_card';

    const pmtRecord = {
      usuario: id_usuario || 'desconocido@mail.com',
      ticket: ticket || 'S/T',
      payment_id: String(paymentResponse.id),
      preference_id: req.body.preference_id || 'N/A',
      status: mpStatus,
      status_detail: mpStatusDetail,
      amount: Number(amount),
      currency: paymentResponse.currency_id || 'MXN',
      payment_method: paymentMethodId,
      card_last_four_digits: cardLastFour,
      vehicle: vehicle || 'Automóvil',
      placas: placas || 'S/P',
      cajon: cajon || 'S/C',
      fecha: fecha,
      hora: hora
    };

    // Guardar transacción en la base de datos (se guardan aprobados, rechazados, etc.)
    await savePaymentRecord(pmtRecord);

    console.log('[BACKEND SUCCESS] Pago procesado con éxito:', paymentResponse.id, 'Estado:', mpStatus);

    res.json({
      id: paymentResponse.id,
      status: mpStatus,
      status_detail: mpStatusDetail,
      payment_method: paymentMethodId,
      card_last_four: cardLastFour,
      fecha: fecha,
      hora: hora,
      record: pmtRecord
    });
  } catch (error) {
    console.error('[MP ERROR] Error al procesar pago:', error);
    if (error.cause) {
      console.error('[MP ERROR CAUSE]:', JSON.stringify(error.cause, null, 2));
    }
    if (error.response) {
      console.error('[MP ERROR RESPONSE]:', JSON.stringify(error.response, null, 2));
    }
    res.status(500).json({ error: 'Error al comunicarse con Mercado Pago para procesar pago', details: error.message });
  }
});

// Endpoint de Webhooks (IPN) para Mercado Pago (Soporta múltiples alias de ruta)
app.post(['/api/webhooks', '/api/mercadopago/webhook'], async (req, res) => {
  const { action, data, type } = req.body;
  const paymentId = (data && data.id) || req.query.id;

  if (paymentId && (type === 'payment' || action === 'payment.created' || action === 'payment.updated' || !type)) {
    console.log(`[WEBHOOK INFO] Recibida notificación de pago ID: ${paymentId}`);
    try {
      const paymentInfo = await paymentClient.get({ id: paymentId });
      
      if (paymentInfo) {
        const now = new Date();
        const fecha = now.toISOString().split('T')[0];
        const hora = now.toTimeString().split(' ')[0];
        
        const cardLastFour = (paymentInfo.card && paymentInfo.card.last_four_digits) || '0000';
        const paymentMethodId = paymentInfo.payment_method_id || 'credit_card';

        const pmtRecord = {
          usuario: (paymentInfo.metadata && paymentInfo.metadata.id_usuario) || (paymentInfo.payer && paymentInfo.payer.email) || 'desconocido@mail.com',
          ticket: (paymentInfo.metadata && paymentInfo.metadata.ticket) || 'WEBHOOK',
          payment_id: String(paymentInfo.id),
          preference_id: paymentInfo.preference_id || 'N/A',
          status: paymentInfo.status,
          status_detail: paymentInfo.status_detail,
          amount: Number(paymentInfo.transaction_amount),
          currency: paymentInfo.currency_id || 'MXN',
          payment_method: paymentMethodId,
          card_last_four_digits: cardLastFour,
          vehicle: (paymentInfo.metadata && paymentInfo.metadata.vehicle) || 'N/A',
          placas: (paymentInfo.metadata && paymentInfo.metadata.placas) || 'N/P',
          cajon: (paymentInfo.metadata && paymentInfo.metadata.cajon) || 'N/C',
          fecha: fecha,
          hora: hora
        };

        // Guardar/Actualizar transacción
        await savePaymentRecord(pmtRecord);
      }
    } catch (err) {
      console.error(`[WEBHOOK ERROR] Error al consultar pago ${paymentId}:`, err);
    }
  }

  // Responder siempre 200 OK a Mercado Pago para confirmar recepción
  res.sendStatus(200);
});

// Endpoint para consultar el historial de pagos
app.get('/api/history', async (req, res) => {
  const conn = await getDBConnection();
  
  if (conn) {
    try {
      const [rows] = await conn.query('SELECT * FROM pagos ORDER BY id DESC');
      return res.json(rows);
    } catch (error) {
      console.error('[BD ERROR] Fallo al consultar pagos en MySQL:', error);
    }
  }

  // Fallback a JSON local
  try {
    const rawData = fs.readFileSync(FALLBACK_DB_PATH, 'utf-8');
    const payments = JSON.parse(rawData);
    res.json(payments.reverse());
  } catch (error) {
    res.status(500).json({ error: 'Error al consultar historial en memoria local JSON', details: error.message });
  }
});

// ==============================================================================
// 4. RUTINAS DE ESCRITURA EN BASE DE DATOS
// ==============================================================================
async function savePaymentRecord(record) {
  // 1. ESCRIBIR EN CLOUD FIRESTORE
  if (firestoreDb) {
    try {
      const pmtRef = firestoreDb.collection('payments').doc(record.payment_id);
      const pmtDoc = await pmtRef.get();
      
      if (!pmtDoc.exists) {
        await pmtRef.set({
          ...record,
          createdAt: new Date().toISOString()
        });
        console.log(`[FIREBASE INFO] Pago ID ${record.payment_id} guardado en Firestore con estado ${record.status}.`);
      } else {
        await pmtRef.update({
          status: record.status,
          status_detail: record.status_detail,
          updatedAt: new Date().toISOString()
        });
        console.log(`[FIREBASE INFO] Pago ID ${record.payment_id} actualizado en Firestore con estado ${record.status}.`);
      }

      // Procesar actualizaciones si es aprobado
      if (record.status === 'approved') {
        // A) Caso Ticket de Estacionamiento
        if (record.ticket && record.ticket !== 'S/T' && record.ticket !== 'WEBHOOK' && record.ticket !== 'RECARGA') {
          const ticketQuery = await firestoreDb.collection('tickets').where('code', '==', record.ticket).get();
          for (const doc of ticketQuery.docs) {
            await doc.ref.update({
              status: 'paid',
              vehicleStatus: 'Liquidado',
              exitTime: new Date().toISOString(),
              paymentMethod: record.payment_method || 'Tarjeta Real (MP)',
              totalPaid: record.amount
            });
            console.log(`[FIREBASE INFO] Ticket ${record.ticket} actualizado a liquidado en Firestore.`);
          }
        }
        // B) Caso Recarga de Billetera
        else if (record.ticket === 'RECARGA') {
          const userQuery = await firestoreDb.collection('users').where('email', '==', record.usuario).get();
          for (const doc of userQuery.docs) {
            const userData = doc.data();
            const newBalance = Number(userData.balance || 0) + Number(record.amount);
            
            await doc.ref.update({
              balance: newBalance,
              points: (userData.points || 0) + Math.floor(record.amount * 0.1)
            });
            console.log(`[FIREBASE INFO] Saldo del usuario ${record.usuario} actualizado a $${newBalance} en Firestore.`);
            
            // Buscar si ya existe la transacción de recarga
            const txQuery = await firestoreDb.collection('wallet_transactions')
              .where('userId', '==', doc.id)
              .where('concept', '==', 'Recarga de Saldo Real')
              .where('amount', '==', Number(record.amount))
              .get();
              
            if (txQuery.empty) {
              await firestoreDb.collection('wallet_transactions').add({
                userId: doc.id,
                date: new Date().toISOString(),
                concept: 'Recarga de Saldo Real',
                method: record.payment_method.toUpperCase(),
                amount: Number(record.amount)
              });
              console.log(`[FIREBASE INFO] Transacción de recarga agregada a Firestore.`);
            }
          }
        }
      }
    } catch (error) {
      console.error('[FIREBASE ERROR] Error en la escritura de Firestore:', error);
    }
  }

  // 2. ESCRIBIR EN MYSQL
  const conn = await getDBConnection();
  if (conn) {
    try {
      const [existing] = await conn.query('SELECT id, status FROM pagos WHERE payment_id = ?', [record.payment_id]);
      if (existing.length > 0) {
        if (existing[0].status !== record.status) {
          await conn.query('UPDATE pagos SET status = ?, status_detail = ? WHERE payment_id = ?', [record.status, record.status_detail, record.payment_id]);
          console.log(`[BD INFO] Pago ID ${record.payment_id} actualizado en MySQL.`);
        }
      } else {
        const query = `
          INSERT INTO pagos (
            usuario, ticket, payment_id, preference_id, status, status_detail, 
            amount, currency, payment_method, card_last_four_digits, 
            vehicle, placas, cajon, fecha, hora
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `;
        await conn.query(query, [
          record.usuario, record.ticket, record.payment_id, record.preference_id, record.status, record.status_detail,
          record.amount, record.currency, record.payment_method, record.card_last_four_digits,
          record.vehicle, record.placas, record.cajon, record.fecha, record.hora
        ]);
        console.log(`[BD INFO] Pago ID ${record.payment_id} insertado en MySQL.`);
      }
    } catch (error) {
      console.error('[BD ERROR] Error al guardar transacción en MySQL:', error);
    }
  }

  // 3. ESCRIBIR EN FALLBACK JSON LOCAL
  try {
    const rawData = fs.readFileSync(FALLBACK_DB_PATH, 'utf-8');
    const payments = JSON.parse(rawData);
    const index = payments.findIndex(p => p.payment_id === record.payment_id);
    
    if (index !== -1) {
      if (payments[index].status !== record.status) {
        payments[index].status = record.status;
        payments[index].status_detail = record.status_detail;
        fs.writeFileSync(FALLBACK_DB_PATH, JSON.stringify(payments, null, 2));
        console.log(`[BD INFO] Pago ID ${record.payment_id} actualizado en JSON local.`);
      }
    } else {
      record.id = payments.length + 1;
      payments.push(record);
      fs.writeFileSync(FALLBACK_DB_PATH, JSON.stringify(payments, null, 2));
      console.log(`[BD INFO] Pago ID ${record.payment_id} guardado exitosamente en JSON local.`);
    }
  } catch (error) {
    console.error('[BD ERROR] Fallo en la escritura del fallback JSON:', error);
  }
}

// Iniciar servidor express
app.listen(PORT, () => {
  console.log(`\n=============================================================`);
  console.log(`Servidor de Precision Park Payments ejecutándose en puerto ${PORT}`);
  console.log(`URL local: http://localhost:${PORT}`);
  console.log(`URL Webhook Mercado Pago: http://localhost:${PORT}/api/webhooks`);
  console.log(`=============================================================\n`);
});
