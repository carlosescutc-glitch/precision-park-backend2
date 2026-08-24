/**
 * ==============================================================================
 * INFORMACIÓN DEL ARCHIVO (script.js)
 * - Qué hace: Lógica del lado del cliente. Gestiona el inicio de sesión,
 *   el renderizado condicional de la UI según el rol (Cliente/Admin con '@admin'),
 *   la inicialización del SDK de Mercado Pago (Checkout Bricks) o del Simulador,
 *   el almacenamiento offline (LocalStorage) y la instalación de la PWA.
 * - Dónde agregar credenciales de Mercado Pago: En 'app.py' (líneas 38-39). El frontend
 *   las obtiene dinámicamente llamando a la ruta '/api/config'.
 * - Dónde conectar MySQL: En el backend ('app.py', líneas 45-48).
 * - Dónde activar pagos reales: Configurando las credenciales reales en 'app.py'.
 * ==============================================================================
 */

// VARIABLES DE CONFIGURACIÓN DE MERCADO PAGO
// NOTA: Esta variable se sincroniza automáticamente con el backend Flask.
// Si permanece en "PENDIENTE", el frontend activará el panel de simulación interactivo.
let PUBLIC_KEY = "PENDIENTE"; 

// Elementos de Inicio de Sesión y Sesión PWA
const pwaLoginScreen = document.getElementById('pwa-login-screen');
const pwaLoginForm = document.getElementById('pwa-login-form');
const pwaLoginEmailInput = document.getElementById('pwa-login-email');
const pwaHeaderUserBadge = document.getElementById('pwa-header-user-badge');
const pwaHeaderUserEmail = document.getElementById('pwa-header-user-email');
const btnPwaLogout = document.getElementById('btn-pwa-logout');

// Elementos del Panel del Administrador
const adminControlPanel = document.getElementById('admin-control-panel');
const adminTotalRevenueText = document.getElementById('admin-total-revenue');
const adminApprovedCountText = document.getElementById('admin-approved-count');
const adminTargetPaymentIdInput = document.getElementById('admin-target-payment-id');
const adminTargetPaymentStatusSelect = document.getElementById('admin-target-payment-status');
const btnAdminUpdateStatus = document.getElementById('btn-admin-update-status');
const btnAdminClearHistory = document.getElementById('btn-admin-clear-history');

// Elementos de la Interfaz del Cliente (DOM)
const themeToggleBtn = document.getElementById('btn-theme-toggle');
const paymentSetupForm = document.getElementById('payment-setup-form');
const vehiclePlateInput = document.getElementById('vehicle-plate');
const serviceTypeSelect = document.getElementById('service-type');
const selectedServiceNameText = document.getElementById('selected-service-name');
const serviceAmountDisplayText = document.getElementById('service-amount-display');

// Paneles de Cobro del Cliente
const btnSubmitPayment = document.getElementById('btn-submit-payment');
const checkoutBrickWrapper = document.getElementById('checkout-brick-wrapper');
const simulationPaymentPanel = document.getElementById('simulation-payment-panel');
const btnCancelBrickBtn = document.getElementById('btn-cancel-brick');
const btnCancelSimulatorBtn = document.getElementById('btn-cancel-simulator');

// Botones de Simulación
const btnSimApprove = document.getElementById('btn-sim-approve');
const btnSimReject = document.getElementById('btn-sim-reject');

// Pantalla de Resultados
const paymentStatusScreen = document.getElementById('payment-status-screen');
const statusApprovedView = document.getElementById('status-approved-view');
const statusRejectedView = document.getElementById('status-rejected-view');
const btnRestartFlow = document.getElementById('btn-restart-flow');

// Recibo de transacción
const receiptPlate = document.getElementById('receipt-plate');
const receiptAmount = document.getElementById('receipt-amount');
const receiptDate = document.getElementById('receipt-date');
const receiptTxId = document.getElementById('receipt-tx-id');

// Historial y PWA
const pwaHistoryBody = document.getElementById('pwa-history-body');
const btnRefreshHistory = document.getElementById('btn-refresh-history');
const pwaInstallBanner = document.getElementById('pwa-install-banner');
const btnPwaInstall = document.getElementById('btn-pwa-install');
const btnPwaDismiss = document.getElementById('btn-pwa-dismiss');
const offlineToast = document.getElementById('offline-toast');
const syncStatusText = document.querySelector('.sync-status');

// Variables de Estado de la Sesión
let currentPaymentAmount = 15.00;
let deferredPrompt = null; // Guarda el evento de instalación PWA

document.addEventListener('DOMContentLoaded', () => {
  // 1. Inicializar Tema (Oscuro por defecto o el guardado)
  initTheme();

  // 2. Registrar el Service Worker de la PWA
  registerServiceWorker();

  // 3. Obtener la Public Key de Mercado Pago desde el Backend
  fetchPublicKey();

  // 4. Checar e Inicializar Sesión de Usuario/Admin
  checkSessionState();

  // 5. Escuchar Cambios en el selector de Servicios
  serviceTypeSelect.addEventListener('change', handleServiceChange);

  // 6. Enviar Formulario de Datos para iniciar el cobro (Cliente)
  paymentSetupForm.addEventListener('submit', handlePaymentInitiation);

  // 7. Acciones del Simulador de Pagos (Cliente)
  btnSimApprove.addEventListener('click', () => processMockPayment('aprobado'));
  btnSimReject.addEventListener('click', () => processMockPayment('rechazado'));

  // 8. Botones de cancelación y reinicio (Cliente)
  btnCancelBrickBtn.addEventListener('click', resetToForm);
  btnCancelSimulatorBtn.addEventListener('click', resetToForm);
  btnRestartFlow.addEventListener('click', resetToForm);
  btnRefreshHistory.addEventListener('click', loadPaymentsHistory);

  // 9. Manejar Conectividad de Red
  window.addEventListener('online', updateOnlineStatus);
  window.addEventListener('offline', updateOnlineStatus);
  updateOnlineStatus();

  // 10. Lógica de Submit del Formulario de Inicio de Sesión
  pwaLoginForm.addEventListener('submit', handleLoginSubmit);

  // 11. Botón de Cerrar Sesión
  btnPwaLogout.addEventListener('click', handleLogout);

  // 12. Acciones del Administrador (Cambiar Estado & Limpiar Historial)
  btnAdminUpdateStatus.addEventListener('click', handleAdminStatusUpdate);
  btnAdminClearHistory.addEventListener('click', handleAdminClearHistory);
});

/* ==========================================================================
   1. INICIO DE SESIÓN Y CONTROL DE ACCESO
   ========================================================================== */

// Validar si existe sesión guardada
function checkSessionState() {
  const session = sessionStorage.getItem('pwa_session');
  if (session) {
    applySessionUI(JSON.parse(session));
  } else {
    pwaLoginScreen.style.display = 'flex';
  }
}

// Procesar el Submit del formulario de Login
function handleLoginSubmit(e) {
  e.preventDefault();
  const email = pwaLoginEmailInput.value.trim();
  const password = document.getElementById('pwa-login-password').value;

  if (!email || !password) {
    showToast("Por favor ingresa usuario y contraseña", "danger");
    return;
  }

  // Determinar el rol: si el email contiene '@admin' es administrador, sino usuario estándar
  const role = email.includes('@admin') ? 'admin' : 'user';
  const sessionUser = { email: email, role: role };
  
  sessionStorage.setItem('pwa_session', JSON.stringify(sessionUser));
  showToast(`Sesión iniciada correctamente como ${role === 'admin' ? 'Administrador' : 'Usuario'}`, 'success');
  
  applySessionUI(sessionUser);
}

// Aplicar los cambios en la interfaz según el Rol de la sesión activa
function applySessionUI(session) {
  pwaLoginScreen.style.display = 'none';
  
  // Mostrar información de sesión en el header
  pwaHeaderUserBadge.style.display = 'inline-block';
  pwaHeaderUserEmail.style.display = 'inline-block';
  btnPwaLogout.style.display = 'flex';

  pwaHeaderUserEmail.innerText = session.email;

  if (session.role === 'admin') {
    // Modo Administrador
    pwaHeaderUserBadge.innerText = "ADMINISTRADOR";
    pwaHeaderUserBadge.className = "status-pill rechazado"; // Color rojo
    
    // Ocultar paneles de cliente y mostrar panel del administrador
    paymentSetupForm.style.display = 'none';
    simulationPaymentPanel.style.display = 'none';
    checkoutBrickWrapper.style.display = 'none';
    paymentStatusScreen.style.display = 'none';
    adminControlPanel.style.display = 'block';
  } else {
    // Modo Cliente / Usuario común
    pwaHeaderUserBadge.innerText = "CLIENTE";
    pwaHeaderUserBadge.className = "status-pill aprobado"; // Color verde
    
    // Mostrar formulario de pago y ocultar panel del administrador
    paymentSetupForm.style.display = 'block';
    adminControlPanel.style.display = 'none';
    resetToForm();
  }

  // Cargar el historial de pagos
  loadPaymentsHistory();
}

// Obtener el correo del usuario activo en la sesión
function getActiveUserEmail() {
  const session = sessionStorage.getItem('pwa_session');
  if (session) {
    try {
      const parsed = JSON.parse(session);
      return parsed.email || 'desconocido';
    } catch (e) {
      return 'desconocido';
    }
  }
  return 'desconocido';
}

// Cerrar sesión
function handleLogout() {
  sessionStorage.removeItem('pwa_session');
  pwaLoginForm.reset();
  
  // Revertir UI al estado original
  pwaHeaderUserBadge.style.display = 'none';
  pwaHeaderUserEmail.style.display = 'none';
  btnPwaLogout.style.display = 'none';
  adminControlPanel.style.display = 'none';
  paymentSetupForm.style.display = 'block';
  
  pwaLoginScreen.style.display = 'flex';
  showToast("Sesión cerrada correctamente", "success");
}

/* ==========================================================================
   2. ACCIONES EXCLUSIVAS DEL ADMINISTRADOR (UPDATE & TRUNCATE)
   ========================================================================== */

// Actualizar el estado de una transacción seleccionada
async function handleAdminStatusUpdate() {
  const paymentId = adminTargetPaymentIdInput.value.trim();
  const newStatus = adminTargetPaymentStatusSelect.value;

  if (!paymentId) {
    showToast("Por favor, ingresa el ID del pago a modificar", "danger");
    return;
  }

  showToast("Actualizando transacción en el servidor...", "warning");

  try {
    const response = await fetch('/api/admin/update_payment_status', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: paymentId, status: newStatus })
    });

    if (!response.ok) {
      const err = await response.json();
      throw new Error(err.error || "Error en el servidor");
    }

    showToast(`Transacción ID ${paymentId} actualizada a '${newStatus}'`, "success");
    adminTargetPaymentIdInput.value = '';
    loadPaymentsHistory();
  } catch (error) {
    console.error("Error al actualizar pago:", error);
    showToast(error.message, "danger");
  }
}

// Vaciar historial completo
async function handleAdminClearHistory() {
  const confirmClear = confirm("¿Estás seguro de que deseas eliminar permanentemente todo el historial de pagos? Esta acción vaciará la tabla en MySQL.");
  if (!confirmClear) return;

  showToast("Vaciando base de datos...", "warning");

  try {
    const response = await fetch('/api/admin/clear_history', { method: 'POST' });
    if (!response.ok) throw new Error("Fallo en el servidor");

    showToast("Base de datos de pagos vaciada correctamente", "success");
    loadPaymentsHistory();
  } catch (error) {
    console.error("Error al vaciar BD:", error);
    showToast("Error al vaciar historial de pagos", "danger");
  }
}

/* ==========================================================================
   3. GESTIÓN DEL TEMA (LIGHT / DARK)
   ========================================================================== */
function initTheme() {
  const savedTheme = localStorage.getItem('pwa_payment_theme') || 'dark';
  document.body.setAttribute('data-theme', savedTheme);
  updateThemeIcon(savedTheme);

  themeToggleBtn.addEventListener('click', () => {
    const currentTheme = document.body.getAttribute('data-theme');
    const newTheme = currentTheme === 'dark' ? 'light' : 'dark';
    document.body.setAttribute('data-theme', newTheme);
    localStorage.setItem('pwa_payment_theme', newTheme);
    updateThemeIcon(newTheme);
    showToast(`Modo ${newTheme === 'dark' ? 'oscuro' : 'claro'} activado`, 'success');
  });
}

function updateThemeIcon(theme) {
  const icon = themeToggleBtn.querySelector('i');
  if (theme === 'dark') {
    icon.className = 'fas fa-sun';
  } else {
    icon.className = 'fas fa-moon';
  }
}

/* ==========================================================================
   4. CONFIGURACION DE MERCADO PAGO
   ========================================================================== */
async function fetchPublicKey() {
  try {
    const response = await fetch('/api/config');
    const data = await response.json();
    PUBLIC_KEY = data.public_key;
    console.log("Mercado Pago Public Key cargada:", PUBLIC_KEY);
  } catch (error) {
    console.error("Error al obtener configuración del backend:", error);
    PUBLIC_KEY = "PENDIENTE"; 
  }
}

/* ==========================================================================
   5. SELECCIÓN DE SERVICIOS (FORMULARIO CLIENTE)
   ========================================================================== */
function handleServiceChange() {
  const selectedOption = serviceTypeSelect.options[serviceTypeSelect.selectedIndex];
  const amount = parseFloat(selectedOption.getAttribute('data-amount'));
  const text = selectedOption.text.split(' - ')[0];

  currentPaymentAmount = amount;
  selectedServiceNameText.innerText = text;
  serviceAmountDisplayText.innerText = `$${amount.toFixed(2)} MXN`;
}

/* ==========================================================================
   6. FLUJO DE PAGO DE CLIENTE (REAL O SIMULADO)
   ========================================================================== */
function handlePaymentInitiation(e) {
  e.preventDefault();
  
  const plate = vehiclePlateInput.value.trim().toUpperCase();
  if (!plate) {
    showToast("Por favor, ingresa una placa válida", "danger");
    return;
  }

  toggleFormInputs(true);

  if (PUBLIC_KEY === "PENDIENTE") {
    // Modo Simulación: Mostrar el panel de simulación de tarjetas
    showToast("Iniciando simulador de pagos (Credenciales PENDIENTES)", "warning");
    setTimeout(() => {
      simulationPaymentPanel.style.display = 'block';
      scrollToElement(simulationPaymentPanel);
    }, 600);
  } else {
    // Inicializar checkout oficial
    showToast("Inicializando Mercado Pago Checkout Bricks...", "success");
    initializeMercadoPagoCheckout(plate, currentPaymentAmount);
  }
}

// Inicialización de Checkout Bricks oficial de Mercado Pago
async function initializeMercadoPagoCheckout(plate, amount) {
  try {
    const response = await fetch('/api/create_preference', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ plate: plate, amount: amount })
    });
    
    if (!response.ok) throw new Error("No se pudo crear la preferencia de pago");
    const preference = await response.json();
    const preferenceId = preference.id;

    const mp = new MercadoPago(PUBLIC_KEY, { locale: 'es-MX' });
    const bricksBuilder = mp.bricks();
    
    const container = document.getElementById('paymentBrick_container');
    container.innerHTML = '';
    
    checkoutBrickWrapper.style.display = 'block';
    scrollToElement(checkoutBrickWrapper);

    window.paymentBrickController = await bricksBuilder.create(
      'payment',
      'paymentBrick_container',
      {
        initialization: {
          amount: amount,
          preferenceId: preferenceId,
        },
        customization: {
          paymentMethods: {
            creditCard: 'all',
            debitCard: 'all',
            mercadoPago: 'all',
            ticket: ['oxxo'],
            bankTransfer: ['spei']
          },
        },
        callbacks: {
          onReady: () => {
            console.log("Mercado Pago Brick cargado exitosamente");
          },
          onSubmit: ({ selectedPaymentMethod, formData }) => {
            return new Promise((resolve, reject) => {
              fetch('/api/process_payment', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  plate: plate,
                  amount: amount,
                  id_usuario: getActiveUserEmail(),
                  metodo_pago: selectedPaymentMethod || 'mercadopago',
                  mercadoPagoData: formData
                })
              })
              .then(res => res.json())
              .then(result => {
                resolve();
                showPaymentResult(result);
              })
              .catch(err => {
                reject();
                console.error("Error al procesar pago:", err);
                showToast("Fallo en la comunicación con la pasarela de pagos", "danger");
                toggleFormInputs(false);
              });
            });
          },
          onError: (error) => {
            console.error("Error en Mercado Pago Brick:", error);
            showToast("Ocurrió un error en el módulo de pagos", "danger");
            toggleFormInputs(false);
          },
        },
      }
    );
  } catch (error) {
    console.error("Error al iniciar checkout real:", error);
    showToast("Error al inicializar pasarela de pagos. Contacte a soporte.", "danger");
    resetToForm();
  }
}

// Procesar el Pago simulado (cuando no hay credenciales)
async function processMockPayment(status) {
  const plate = vehiclePlateInput.value.trim().toUpperCase();
  const amount = currentPaymentAmount;
  const userEmail = getActiveUserEmail();

  showToast(`Enviando simulación de pago (${status.toUpperCase()})...`, "warning");

  try {
    const response = await fetch('/api/process_payment', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        plate: plate,
        amount: amount,
        id_usuario: userEmail,
        metodo_pago: 'tarjeta_simulada',
        simulate_status: status 
      })
    });

    if (!response.ok) throw new Error("Error en el servidor");
    const result = await response.json();
    
    simulationPaymentPanel.style.display = 'none';
    showPaymentResult(result);
  } catch (error) {
    console.error("Error en simulación:", error);
    showToast("Error al conectar con el servidor backend", "danger");
    resetToForm();
  }
}

// Mostrar Pantalla del Estado del Pago
function showPaymentResult(transaction) {
  paymentSetupForm.style.display = 'none';
  checkoutBrickWrapper.style.display = 'none';
  simulationPaymentPanel.style.display = 'none';
  paymentStatusScreen.style.display = 'block';

  // Llenar campos del recibo con valores por defecto para evitar errores
  receiptPlate.innerText = transaction.placa || vehiclePlateInput.value.trim().toUpperCase() || 'S/P';
  receiptAmount.innerText = `$${parseFloat(transaction.monto || currentPaymentAmount || 0).toFixed(2)} MXN`;
  receiptDate.innerText = transaction.fecha_formateada || new Date(transaction.fecha_pago || transaction.fecha || Date.now()).toLocaleString();
  receiptTxId.innerText = transaction.referencia_pago || transaction.id_pago || transaction.id || 'N/A';

  // Si el backend devolvió un objeto de error o el pago fue rechazado
  if (transaction.error) {
    statusApprovedView.style.display = 'none';
    statusRejectedView.style.display = 'block';
    showToast(transaction.error || "El pago ha sido rechazado", "danger");
    toggleFormInputs(false);
    return;
  }

  if (transaction.estado_pago === 'aprobado') {
    statusApprovedView.style.display = 'block';
    statusRejectedView.style.display = 'none';
    showToast("¡Pago procesado y aprobado con éxito!", "success");
  } else {
    statusApprovedView.style.display = 'none';
    statusRejectedView.style.display = 'block';
    showToast("El pago ha sido rechazado", "danger");
    toggleFormInputs(false);
  }

  // Recargar el historial
  loadPaymentsHistory();
}

// Resetear y Volver al Formulario de Inicio
function resetToForm() {
  vehiclePlateInput.value = '';
  toggleFormInputs(false);

  paymentSetupForm.style.display = 'block';
  checkoutBrickWrapper.style.display = 'none';
  simulationPaymentPanel.style.display = 'none';
  paymentStatusScreen.style.display = 'none';
  statusApprovedView.style.display = 'none';
  statusRejectedView.style.display = 'none';

  if (window.paymentBrickController) {
    window.paymentBrickController.unmount();
    window.paymentBrickController = null;
  }
}

function toggleFormInputs(disabled) {
  vehiclePlateInput.disabled = disabled;
  serviceTypeSelect.disabled = disabled;
  btnSubmitPayment.disabled = disabled;
}

/* ==========================================================================
   7. CONSULTA E HISTORIAL DE PAGOS (CON RESPALDO OFFLINE)
   ========================================================================== */
async function loadPaymentsHistory() {
  try {
    const response = await fetch('/api/history');
    if (!response.ok) throw new Error("Error al consultar API de historial");
    const data = await response.json();
    
    // Guardar en LocalStorage para disponibilidad Offline
    localStorage.setItem('pwa_payments_cache', JSON.stringify(data));
    renderHistoryTable(data);
    syncStatusText.innerHTML = '<i class="fas fa-check-circle"></i> Sincronizado en la nube';
  } catch (error) {
    console.warn("Fallo al conectar al backend. Cargando historial local offline:", error);
    const cachedData = JSON.parse(localStorage.getItem('pwa_payments_cache') || '[]');
    renderHistoryTable(cachedData);
    syncStatusText.innerHTML = '<i class="fas fa-exclamation-circle text-yellow"></i> Modo Offline (Datos locales)';
  }
}

function renderHistoryTable(payments) {
  pwaHistoryBody.innerHTML = '';
  
  if (payments.length === 0) {
    pwaHistoryBody.innerHTML = `
      <tr class="empty-row">
        <td colspan="4">No se encontraron transacciones registradas.</td>
      </tr>`;
    
    // Resetear KPIs de admin
    const session = JSON.parse(sessionStorage.getItem('pwa_session') || '{}');
    if (session.role === 'admin') {
      if (adminTotalRevenueText) adminTotalRevenueText.innerText = "$0.00 MXN";
      if (adminApprovedCountText) adminApprovedCountText.innerText = "0 / 0";
    }
    return;
  }

  payments.forEach(p => {
    const tr = document.createElement('tr');
    const fechaStr = new Date(p.fecha_pago || p.fecha).toLocaleString();
    const statusClass = p.estado_pago.toLowerCase(); 
    
    // Si somos administrador, mostramos el ID de pago en la placa para facilitar auditoría
    const session = JSON.parse(sessionStorage.getItem('pwa_session') || '{}');
    const displayIdText = session.role === 'admin' ? `[ID: ${p.id_pago || p.id}] ` : '';

    tr.innerHTML = `
      <td style="font-weight: 700; font-family: monospace;">${displayIdText}${p.placa}</td>
      <td style="font-size: 0.75rem; color: var(--text-muted);">${fechaStr}</td>
      <td style="font-weight: 600;">$${parseFloat(p.monto).toFixed(2)}</td>
      <td><span class="status-pill ${statusClass}">${p.estado_pago}</span></td>
    `;
    pwaHistoryBody.appendChild(tr);
  });

  // Calcular y actualizar estadísticas administrativas si es administrador
  const session = JSON.parse(sessionStorage.getItem('pwa_session') || '{}');
  if (session.role === 'admin') {
    let totalRevenue = 0;
    let approvedCount = 0;
    
    payments.forEach(p => {
      if (p.estado_pago === 'aprobado') {
        totalRevenue += parseFloat(p.monto);
        approvedCount++;
      }
    });
    
    if (adminTotalRevenueText) {
      adminTotalRevenueText.innerText = `$${totalRevenue.toFixed(2)} MXN`;
    }
    if (adminApprovedCountText) {
      adminApprovedCountText.innerText = `${approvedCount} / ${payments.length}`;
    }
  }
}

/* ==========================================================================
   8. CARACTERÍSTICAS PWA (INSTALACIÓN Y OFFLINE)
   ========================================================================== */
function registerServiceWorker() {
  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('/service-worker.js')
        .then(reg => {
          console.log('Service Worker registrado con éxito. Scope:', reg.scope);
        })
        .catch(err => {
          console.error('Error al registrar el Service Worker:', err);
        });
    });
  }
}

// Capturar el prompt de instalacion
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  deferredPrompt = e;
  
  const isDismissed = localStorage.getItem('pwa_install_dismissed');
  if (!isDismissed) {
    pwaInstallBanner.style.display = 'flex';
  }
});

btnPwaInstall.addEventListener('click', async () => {
  if (!deferredPrompt) return;
  deferredPrompt.prompt();
  
  const { outcome } = await deferredPrompt.userChoice;
  console.log(`Respuesta del usuario ante la instalación: ${outcome}`);
  
  deferredPrompt = null;
  pwaInstallBanner.style.display = 'none';
});

btnPwaDismiss.addEventListener('click', () => {
  pwaInstallBanner.style.display = 'none';
  localStorage.setItem('pwa_install_dismissed', 'true');
});

// Actualizar UI según el estado de la conexión de red
function updateOnlineStatus() {
  if (navigator.onLine) {
    offlineToast.style.display = 'none';
    toggleFormInputs(false);
  } else {
    offlineToast.style.display = 'flex';
    showToast("Conexión perdida. Los pagos digitales requieren acceso a Internet.", "danger");
  }
  loadPaymentsHistory();
}

/* ==========================================================================
   9. UTILIDADES (TOASTS & SCROLL)
   ========================================================================== */
function showToast(message, type = 'success') {
  const container = document.getElementById('toast-container');
  if (!container) return;

  const toast = document.createElement('div');
  toast.className = 'toast';
  
  if (type === 'warning') {
    toast.style.background = 'var(--warning-color)';
    toast.innerHTML = `<i class="fas fa-exclamation-triangle"></i> ${message}`;
  } else if (type === 'danger') {
    toast.style.background = 'var(--danger-color)';
    toast.innerHTML = `<i class="fas fa-times-circle"></i> ${message}`;
  } else {
    toast.style.background = 'var(--primary-color)';
    toast.innerHTML = `<i class="fas fa-check-circle"></i> ${message}`;
  }
  
  container.appendChild(toast);
  
  setTimeout(() => {
    toast.style.animation = 'slideIn 0.3s ease reverse forwards';
    setTimeout(() => toast.remove(), 300);
  }, 4000);
}

function scrollToElement(el) {
  el.scrollIntoView({ behavior: 'smooth', block: 'start' });
}
