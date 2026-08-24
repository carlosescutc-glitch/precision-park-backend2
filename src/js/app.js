/**
 * ==============================================================================
 * ARCHIVO PRINCIPAL DE JAVASCRIPT - PRECISION PARK (PROTOTIPO 3)
 * Reingeniería Integral: Base de Datos Relacional Local (localStorage),
 * Roles Independientes (Usuario vs Admin), Editor Visual de Mapa,
 * Cajones Especiales (Discapacidad/Mantenimiento), Selección Directa de Mapa,
 * Gestión de Vehículos, Billetera con Recargas (Tarjetas, OXXO, SPEI), Recompensas,
 * Botón de Pánico, Normas de Uso y Trazado BFS Corregido en Cuadrícula 4x2 Horizontal.
 * Documentado línea por línea en Español.
 * ==============================================================================
 */

document.addEventListener('DOMContentLoaded', () => {

  // Inicializar Firebase
  const firebaseConfig = {
    projectId: "presicion-park1",
    appId: "1:578758108224:web:042a53164ee538e82a2ba5",
    storageBucket: "presicion-park1.firebasestorage.app",
    apiKey: "AIzaSyA7ZHYhmIGdxaTlARSPV-Z9lZarLeCQdjY",
    authDomain: "presicion-park1.firebaseapp.com",
    messagingSenderId: "578758108224",
    measurementId: "G-RS8TQ1VGDQ"
  };
  
  if (typeof firebase !== 'undefined') {
    firebase.initializeApp(firebaseConfig);
    console.log('[FIREBASE INFO] Firebase inicializado en el Frontend.');
  }

  const db = (typeof firebase !== 'undefined') ? firebase.firestore() : null;
  const auth = (typeof firebase !== 'undefined') ? firebase.auth() : null;
  const rdb = (typeof firebase !== 'undefined') ? firebase.database() : null;

  /* ==========================================================================
     1. SISTEMA DE BASE DE DATOS LOCAL PERSISTENTE (JSDB)
     Maneja el almacenamiento y consulta de las tablas del sistema en localStorage.
     ========================================================================== */
  const ParkingDB = {
    // Inicializa las tablas si no existen en localStorage
    init() {
      // 1. Tabla de Usuarios (Soporta roles de Usuario y Administrador con balance)
      if (!localStorage.getItem('parking_db_users')) {
        const defaultUsers = [
          {
            id: 'usr_alex',
            email: 'alex.rivera@example.com',
            password: 'password',
            name: 'Alex',
            paternal: 'Rivera',
            maternal: 'Gomez',
            phone: '5512345678',
            role: 'user',
            level: 1,
            points: 12,
            visits: 12,
            balance: 150.00,
            avatar: ''
          },
          {
            id: 'adm_carlos',
            email: 'carlos@admin.com',
            password: '132457',
            name: 'Carlos',
            paternal: 'Admin',
            maternal: 'Park',
            phone: '1234567890',
            role: 'admin',
            level: 5,
            points: 500,
            visits: 150,
            balance: 0.00,
            avatar: ''
          }
        ];
        localStorage.setItem('parking_db_users', JSON.stringify(defaultUsers));
      }

      // 2. Tabla de Configuración de Cajones (Cargado en el editor visual)
      if (!localStorage.getItem('parking_db_spots')) {
        const initialSpots = [];
        const floors = [1, 2, 3, 4];
        const sections = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'];
        
        // Coordenadas de origen para el diseño horizontal de 4x2 columnas
        const sectionXCoords = {
          'A': 40, 'B': 220, 'E': 420, 'F': 580,
          'C': 40, 'D': 220, 'G': 420, 'H': 580
        };
        const sectionYCoords = {
          'A': 40, 'B': 40, 'E': 40, 'F': 40,
          'C': 300, 'D': 300, 'G': 300, 'H': 300
        };

        floors.forEach(fl => {
          sections.forEach(sec => {
            const secX = sectionXCoords[sec];
            const secY = sectionYCoords[sec];

            for (let i = 1; i <= 10; i++) {
              const col = (i - 1) % 2;
              const row = Math.floor((i - 1) / 2);
              const spotId = `P${fl}-${sec}-${i < 10 ? '0' : ''}${i}`;

              // Configurar cajones especiales iniciales
              let type = 'Disponible';
              if (sec === 'A' && (i === 1 || i === 2)) {
                type = 'Discapacidad'; // Cajón azul
              } else if (sec === 'H' && i === 10) {
                type = 'Fuera de Servicio'; // Cajón gris de mantenimiento
              }

              initialSpots.push({
                id: spotId,
                floor: fl,
                section: sec,
                index: i,
                x: secX + col * 35,
                y: secY + row * 42,
                width: 30,
                height: 38,
                type: type
              });
            }
          });
        });
        localStorage.setItem('parking_db_spots', JSON.stringify(initialSpots));
      }

      // 3. Inicializar tablas relacionales vacías si no existen
      if (!localStorage.getItem('parking_db_tickets')) localStorage.setItem('parking_db_tickets', JSON.stringify([]));
      if (!localStorage.getItem('parking_db_reservations')) localStorage.setItem('parking_db_reservations', JSON.stringify([]));
      if (!localStorage.getItem('parking_db_payments')) localStorage.setItem('parking_db_payments', JSON.stringify([]));
      if (!localStorage.getItem('parking_db_accessHistory')) localStorage.setItem('parking_db_accessHistory', JSON.stringify([]));
      
      // 4. Tabla de Vehículos Registrados
      if (!localStorage.getItem('parking_db_vehicles')) {
        const defaultVehicles = [
          {
            id: 'veh_default',
            userId: 'usr_alex',
            plate: 'YXS-992-B',
            brand: 'Toyota',
            model: 'Prius',
            year: '2022',
            color: 'Blanco',
            owner: 'Alex Rivera',
            type: 'Sedán',
            photo: '',
            isDefault: true
          }
        ];
        localStorage.setItem('parking_db_vehicles', JSON.stringify(defaultVehicles));
      }

      // 5. Tabla de Alertas de Pánico / Emergencia
      if (!localStorage.getItem('parking_db_support_alerts')) {
        localStorage.setItem('parking_db_support_alerts', JSON.stringify([]));
      }

      // 6. Tabla de Cupones de Recompensas
      if (!localStorage.getItem('parking_db_coupons')) {
        const initialCoupons = [
          { id: 'cup_1', name: '1 Hora de Estacionamiento Gratis', pointsCost: 30, code: 'FREE1HR', redeemed: false },
          { id: 'cup_2', name: '10% de Descuento en Recarga de Billetera', pointsCost: 15, code: 'CASH10', redeemed: false },
          { id: 'cup_3', name: 'Lugar Preferente Reservado Semanal', pointsCost: 50, code: 'VIPSPOT', redeemed: false }
        ];
        localStorage.setItem('parking_db_coupons', JSON.stringify(initialCoupons));
      }
      
      // 7. Tabla de Historial de Transacciones de Billetera
      if (!localStorage.getItem('parking_db_wallet_transactions')) {
        const initialTransactions = [
          { id: 'tx_init', userId: 'usr_alex', date: new Date().toISOString(), concept: 'Saldo Inicial de Cortesía', method: 'Sistema', amount: 150.00 }
        ];
        localStorage.setItem('parking_db_wallet_transactions', JSON.stringify(initialTransactions));
      }

      // Asegurar que el usuario administrador carlos@admin.com existe y tiene la clave correcta
      const currentUsers = JSON.parse(localStorage.getItem('parking_db_users') || '[]');
      if (currentUsers.length > 0) {
        const adminIndex = currentUsers.findIndex(u => u.email === 'carlos@admin.com');
        if (adminIndex === -1) {
          currentUsers.push({
            id: 'adm_carlos',
            email: 'carlos@admin.com',
            password: '132457',
            name: 'Carlos',
            paternal: 'Admin',
            maternal: 'Park',
            phone: '1234567890',
            role: 'admin',
            level: 5,
            points: 500,
            visits: 150,
            balance: 0.00,
            avatar: ''
          });
          localStorage.setItem('parking_db_users', JSON.stringify(currentUsers));
        } else {
          currentUsers[adminIndex].password = '132457';
          currentUsers[adminIndex].role = 'admin';
          localStorage.setItem('parking_db_users', JSON.stringify(currentUsers));
        }
      }
    },

    // Obtener tabla parseada
    getTable(name) {
      return JSON.parse(localStorage.getItem(`parking_db_${name}`) || '[]');
    },

    // Guardar tabla serializada
    saveTable(name, data) {
      localStorage.setItem(`parking_db_${name}`, JSON.stringify(data));
    },

    // Insertar un nuevo elemento
    insert(table, item) {
      const data = this.getTable(table);
      item.id = item.id || Date.now().toString(36) + Math.random().toString(36).substr(2, 5);
      item.createdAt = item.createdAt || new Date().toISOString();
      data.push(item);
      this.saveTable(table, data);

      // Sincronización asíncrona a Firestore
      if (db && currentUser) {
        if (['vehicles', 'tickets', 'payments', 'wallet_transactions', 'cards', 'support_alerts'].includes(table)) {
          if (!item.userId && currentUser.id) item.userId = currentUser.id;
          if (table === 'tickets' && !item.userEmail) item.userEmail = currentUser.email;
        }
        db.collection(table).doc(item.id).set(item)
          .then(() => console.log(`[FIRESTORE] Insertado en ${table}: ${item.id}`))
          .catch(err => console.error(`[FIRESTORE ERROR] Error al insertar en ${table}:`, err));
      }
      return item;
    },

    // Actualizar un elemento por ID
    update(table, id, updates) {
      const data = this.getTable(table);
      const index = data.findIndex(item => item.id === id);
      if (index !== -1) {
        const updatedItem = { ...data[index], ...updates, updatedAt: new Date().toISOString() };
        data[index] = updatedItem;
        this.saveTable(table, data);

        // Sincronización asíncrona a Firestore
        if (db) {
          db.collection(table).doc(id).update(updates)
            .then(() => console.log(`[FIRESTORE] Actualizado en ${table}: ${id}`))
            .catch(err => {
              // Si no existe el doc, lo creamos completo
              db.collection(table).doc(id).set(updatedItem)
                .then(() => console.log(`[FIRESTORE] Seteado tras fallo de update en ${table}: ${id}`))
                .catch(e => console.error(`[FIRESTORE ERROR] Error al setear en ${table}:`, e));
            });
        }
        return data[index];
      }
      return null;
    },

    // Eliminar un elemento por ID
    delete(table, id) {
      const data = this.getTable(table);
      const filtered = data.filter(item => item.id !== id);
      this.saveTable(table, filtered);

      // Sincronización asíncrona a Firestore
      if (db) {
        db.collection(table).doc(id).delete()
          .then(() => console.log(`[FIRESTORE] Eliminado de ${table}: ${id}`))
          .catch(err => console.error(`[FIRESTORE ERROR] Error al eliminar de ${table}:`, err));
      }
    },

    // Buscar coincidencia simple
    find(table, predicate) {
      return this.getTable(table).find(predicate);
    },

    // Filtrar elementos de tabla
    filter(table, predicate) {
      return this.getTable(table).filter(predicate);
    },

    // Reiniciar base de datos a estado inicial
    clearAll() {
      localStorage.removeItem('parking_db_tickets');
      localStorage.removeItem('parking_db_reservations');
      localStorage.removeItem('parking_db_payments');
      localStorage.removeItem('parking_db_accessHistory');
      localStorage.removeItem('parking_db_vehicles');
      localStorage.removeItem('parking_db_users');
      localStorage.removeItem('parking_db_spots');
      localStorage.removeItem('parking_db_support_alerts');
      localStorage.removeItem('parking_db_coupons');
      localStorage.removeItem('parking_db_wallet_transactions');
      this.init();
    }
  };

  // Inicializar DB
  ParkingDB.init();

  // Lógica de Modo Oscuro (Añadido)
  const btnDarkMode = document.getElementById('btn-dark-mode');
  if (btnDarkMode) {
    // Cargar preferencia persistente
    const savedTheme = localStorage.getItem('parking_theme') || 'light';
    if (savedTheme === 'dark') {
      document.body.setAttribute('data-theme', 'dark');
      btnDarkMode.innerHTML = '<i class="fas fa-sun"></i>';
    } else {
      document.body.removeAttribute('data-theme');
      btnDarkMode.innerHTML = '<i class="fas fa-moon"></i>';
    }

    btnDarkMode.addEventListener('click', () => {
      const isDark = document.body.getAttribute('data-theme') === 'dark';
      if (isDark) {
        document.body.removeAttribute('data-theme');
        btnDarkMode.innerHTML = '<i class="fas fa-moon"></i>';
        localStorage.setItem('parking_theme', 'light');
        showToast('Modo claro activado');
      } else {
        document.body.setAttribute('data-theme', 'dark');
        btnDarkMode.innerHTML = '<i class="fas fa-sun"></i>';
        localStorage.setItem('parking_theme', 'dark');
        showToast('Modo oscuro activado');
      }
    });
  }

  /* ==========================================================================
     2. GESTIÓN DE SESIONES Y ACCESO (LOGIN, REGISTRO, RECOVERY)
     ========================================================================== */
  let currentUser = null;
  let currentLoginRole = 'user'; // Rol seleccionado en las pestañas

  const loginScreen = document.getElementById('login-screen');
  const mainApp = document.getElementById('main-app');
  const toastContainer = document.getElementById('toast-container');

  // Pestañas de Selección de Rol
  const tabRoleUser = document.getElementById('tab-role-user');
  const tabRoleAdmin = document.getElementById('tab-role-admin');
  const registerView = document.getElementById('register-view');
  const loginView = document.getElementById('login-view');
  const recoveryView = document.getElementById('recovery-view');

  // Mostrar Notificaciones Flotantes (Toasts)
  function showToast(message, type = 'success') {
    const toast = document.createElement('div');
    toast.className = 'toast';
    if (type === 'warning') {
      toast.style.background = '#f59e0b';
      toast.innerHTML = `<i class="fas fa-exclamation-triangle"></i> ${message}`;
    } else if (type === 'danger') {
      toast.style.background = '#ef4444';
      toast.innerHTML = `<i class="fas fa-times-circle"></i> ${message}`;
    } else {
      toast.style.background = '#22c55e';
      toast.innerHTML = `<i class="fas fa-check-circle"></i> ${message}`;
    }
    toastContainer.appendChild(toast);
    setTimeout(() => {
      toast.style.animation = 'slideIn 0.3s ease reverse forwards';
      setTimeout(() => toast.remove(), 300);
    }, 4000);
  }

  // Alternar pestañas de Rol
  tabRoleUser.addEventListener('click', () => {
    currentLoginRole = 'user';
    tabRoleUser.classList.add('active');
    tabRoleAdmin.classList.remove('active');
    document.getElementById('link-show-register').style.display = 'inline';
  });

  tabRoleAdmin.addEventListener('click', () => {
    currentLoginRole = 'admin';
    tabRoleAdmin.classList.add('active');
    tabRoleUser.classList.remove('active');
    // Los administradores no se registran en caliente, deben usar cuentas existentes
    document.getElementById('link-show-register').style.display = 'none';
    if (registerView.style.display === 'block') {
      showLoginView();
    }
  });

  // Mostrar pantallas específicas
  function showRegisterView() {
    loginView.style.display = 'none';
    registerView.style.display = 'block';
    recoveryView.style.display = 'none';
  }

  function showLoginView() {
    loginView.style.display = 'block';
    registerView.style.display = 'none';
    recoveryView.style.display = 'none';
  }

  function showRecoveryView() {
    loginView.style.display = 'none';
    registerView.style.display = 'none';
    recoveryView.style.display = 'block';
  }

  document.getElementById('link-show-register').addEventListener('click', (e) => { e.preventDefault(); showRegisterView(); });
  document.getElementById('link-show-login').addEventListener('click', (e) => { e.preventDefault(); showLoginView(); });
  document.getElementById('link-forgot-pass').addEventListener('click', (e) => { e.preventDefault(); showRecoveryView(); });
  document.getElementById('link-back-login').addEventListener('click', (e) => { e.preventDefault(); showLoginView(); });

  // Mostrar / Ocultar contraseñas
  const btnToggleLoginPass = document.getElementById('btn-toggle-login-pass');
  const loginPassInput = document.getElementById('login-password');
  btnToggleLoginPass.addEventListener('click', () => {
    const type = loginPassInput.getAttribute('type') === 'password' ? 'text' : 'password';
    loginPassInput.setAttribute('type', type);
    btnToggleLoginPass.querySelector('i').className = type === 'password' ? 'fas fa-eye' : 'fas fa-eye-slash';
  });

  const btnToggleRegPass = document.getElementById('btn-toggle-reg-pass');
  const regPassInput = document.getElementById('reg-password');
  btnToggleRegPass.addEventListener('click', () => {
    const type = regPassInput.getAttribute('type') === 'password' ? 'text' : 'password';
    regPassInput.setAttribute('type', type);
    btnToggleRegPass.querySelector('i').className = type === 'password' ? 'fas fa-eye' : 'fas fa-eye-slash';
  });

  // Procesar Login
  const loginForm = document.getElementById('login-form');
  loginForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const email = document.getElementById('login-email').value.trim();
    const pass = loginPassInput.value;

    if (auth) {
      showToast('Iniciando sesión...', 'info');
      auth.signInWithEmailAndPassword(email, pass)
        .then(() => {
          // El listener de onAuthStateChanged se encarga de cambiar la pantalla
        })
        .catch(async (err) => {
          console.warn('[FIREBASE LOGIN ERROR]:', err.code, err.message);

          // Auto-registro/migración para las cuentas demo si fallan en Firebase
          const demoUsers = [
            { email: 'alex.rivera@example.com', pass: 'password', name: 'Alex', paternal: 'Rivera', maternal: 'Gomez', phone: '5512345678', role: 'user' },
            { email: 'carlos@admin.com', pass: '132457', name: 'Carlos', paternal: 'Admin', maternal: 'Park', phone: '1234567890', role: 'admin' }
          ];

          const demoMatch = demoUsers.find(d => d.email === email && d.pass === pass);
          if (demoMatch && (err.code === 'auth/user-not-found' || err.code === 'auth/wrong-password' || err.code === 'auth/invalid-credential')) {
            showToast('Sincronizando cuenta demo con Firebase...', 'info');
            try {
              const cred = await auth.createUserWithEmailAndPassword(email, pass);
              const uid = cred.user.uid;
              const newUser = {
                id: uid,
                email: email,
                name: demoMatch.name,
                paternal: demoMatch.paternal,
                maternal: demoMatch.maternal,
                phone: demoMatch.phone,
                role: demoMatch.role,
                level: demoMatch.role === 'admin' ? 5 : 1,
                points: demoMatch.role === 'admin' ? 500 : 12,
                visits: demoMatch.role === 'admin' ? 150 : 12,
                balance: demoMatch.role === 'admin' ? 0.00 : 150.00,
                avatar: '',
                createdAt: new Date().toISOString()
              };

              await db.collection('users').doc(uid).set(newUser);
              
              if (demoMatch.role !== 'admin') {
                const defaultVeh = {
                  id: 'veh_' + uid.substring(0, 5) + Math.floor(100 + Math.random() * 900),
                  userId: uid,
                  plate: 'REG-' + Math.floor(100 + Math.random() * 900),
                  brand: 'Sin registrar',
                  model: 'Vehículo Demo',
                  year: new Date().getFullYear().toString(),
                  color: 'Gris',
                  owner: `${demoMatch.name} ${demoMatch.paternal}`,
                  type: 'Sedán',
                  photo: '',
                  isDefault: true,
                  createdAt: new Date().toISOString()
                };
                await db.collection('vehicles').doc(defaultVeh.id).set(defaultVeh);
              }

              showToast('Cuenta demo sincronizada con éxito.', 'success');
              // Intentar login de nuevo
              await auth.signInWithEmailAndPassword(email, pass);
            } catch (regErr) {
              console.error('Error al auto-registrar cuenta demo:', regErr);
              showToast('Error al autenticar o sincronizar cuenta.', 'danger');
            }
          } else {
            showToast('Credenciales incorrectas o error de conexión.', 'danger');
          }
        });
    } else {
      // Fallback local (simulado)
      const user = ParkingDB.find('users', u => u.email === email && u.password === pass);
      if (user) {
        currentUser = user;
        currentLoginRole = user.role;
        sessionStorage.setItem('current_user', JSON.stringify(currentUser));
        loginScreen.style.display = 'none';
        mainApp.style.display = 'flex';
        showToast(`Sesión iniciada (modo simulación). Bienvenido ${user.name}`);
        
        ParkingDB.insert('accessHistory', {
          ticketId: 'SYS',
          type: `Login (${user.role.toUpperCase()})`,
          spotId: 'N/A'
        });
        setupSessionUI();
      } else {
        showToast('Credenciales incorrectas', 'danger');
      }
    }
  });

  // Variables de estado para flujos de verificación
  let registrationPendingUser = null;
  let registrationCode = '';
  let recoveryEmailPending = '';
  let recoveryCode = '';

  const verificationView = document.getElementById('verification-view');
  const recoveryConfirmView = document.getElementById('recovery-confirm-view');

  function showVerificationView() {
    loginView.style.display = 'none';
    registerView.style.display = 'none';
    recoveryView.style.display = 'none';
    verificationView.style.display = 'block';
    recoveryConfirmView.style.display = 'none';
  }

  function showRecoveryConfirmView() {
    loginView.style.display = 'none';
    registerView.style.display = 'none';
    recoveryView.style.display = 'none';
    verificationView.style.display = 'none';
    recoveryConfirmView.style.display = 'block';
  }

  const linkRecoveryBackLogin = document.getElementById('link-recovery-back-login');
  if (linkRecoveryBackLogin) {
    linkRecoveryBackLogin.addEventListener('click', (e) => {
      e.preventDefault();
      showLoginView();
    });
  }

  // Procesar Registro de Usuario
  const registerForm = document.getElementById('register-form');
  registerForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const name = document.getElementById('reg-name').value.trim();
    const paternal = document.getElementById('reg-paternal').value.trim();
    const maternal = document.getElementById('reg-maternal').value.trim();
    const email = document.getElementById('reg-email').value.trim();
    const phone = document.getElementById('reg-phone').value.trim();
    const password = regPassInput.value;
    const confirm = document.getElementById('reg-confirm').value;

    if (password !== confirm) {
      showToast('Las contraseñas no coinciden', 'danger');
      return;
    }

    // Comprobar existencia en local antes de verificar
    const exists = ParkingDB.find('users', u => u.email === email);
    if (exists) {
      showToast('El correo ya está registrado', 'danger');
      return;
    }

    if (auth) {
      showToast('Creando cuenta de usuario...', 'info');
      auth.createUserWithEmailAndPassword(email, password)
        .then(async (cred) => {
          const uid = cred.user.uid;
          const newUser = {
            id: uid,
            email,
            name,
            paternal,
            maternal,
            phone,
            role: (email === 'carlos@admin.com') ? 'admin' : 'user',
            level: 1,
            points: 12,
            visits: 12,
            balance: 150.00,
            avatar: '',
            createdAt: new Date().toISOString()
          };

          // Registrar en Firestore
          await db.collection('users').doc(uid).set(newUser);

          // Registrar vehículo predeterminado para el nuevo usuario
          const defaultVeh = {
            id: 'veh_' + uid.substring(0, 5) + Math.floor(100 + Math.random() * 900),
            userId: uid,
            plate: 'REG-' + Math.floor(100 + Math.random() * 900),
            brand: 'Sin registrar',
            model: 'Vehículo Demo',
            year: new Date().getFullYear().toString(),
            color: 'Gris',
            owner: `${name} ${paternal}`,
            type: 'Sedán',
            photo: '',
            isDefault: true,
            createdAt: new Date().toISOString()
          };

          await db.collection('vehicles').doc(defaultVeh.id).set(defaultVeh);

          // Enviar correo de verificación nativo de Firebase
          await cred.user.sendEmailVerification();

          showToast('Registro completado. Por favor verifica tu correo electrónico.', 'success');
          alert(`[VERIFICACIÓN ENVIADA]\nHemos enviado un enlace de verificación a: ${email}\nPor favor, abre tu bandeja de entrada y confirma tu correo.`);
          
          showLoginView();
          loginForm.reset();
          registerForm.reset();
          
          // Cerrar sesión para que deban verificar antes de entrar
          await auth.signOut();
        })
        .catch(err => {
          console.error('[FIREBASE REGISTER ERROR]:', err);
          showToast(err.message || 'Error al registrar tu cuenta.', 'danger');
        });
    } else {
      // Fallback local (simulado)
      registrationCode = Math.floor(100000 + Math.random() * 900000).toString();
      registrationPendingUser = { name, paternal, maternal, email, phone, password };
      showToast('Código generado (Simulado)', 'success');
      alert(`[VERIFICACIÓN DEMO LOCAL]\nCódigo de 6 dígitos: ${registrationCode}`);
      showVerificationView();
    }
  });

  // Procesar Formulario de Verificación de Correo (Registro)
  const verificationForm = document.getElementById('verification-form');
  verificationForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const enteredCode = document.getElementById('verification-code').value.trim();

    if (enteredCode !== registrationCode) {
      showToast('Código de verificación incorrecto', 'danger');
      return;
    }

    if (!registrationPendingUser) {
      showToast('No hay ningún registro pendiente', 'danger');
      return;
    }

    const { name, paternal, maternal, email, phone, password } = registrationPendingUser;

    if (auth) {
      showToast('Registrando usuario en la nube...', 'info');
      auth.createUserWithEmailAndPassword(email, password)
        .then(async (cred) => {
          const uid = cred.user.uid;
          const newUser = {
            id: uid,
            email,
            name,
            paternal,
            maternal,
            phone,
            role: (email === 'carlos@admin.com') ? 'admin' : 'user',
            level: 1,
            points: 12,
            visits: 12,
            balance: 150.00,
            avatar: '',
            createdAt: new Date().toISOString()
          };

          // Registrar en Firestore
          await db.collection('users').doc(uid).set(newUser);

          // Registrar vehículo predeterminado para el nuevo usuario
          const defaultVeh = {
            id: 'veh_' + uid.substring(0, 5) + Math.floor(100 + Math.random() * 900),
            userId: uid,
            plate: 'REG-' + Math.floor(100 + Math.random() * 900),
            brand: 'Sin registrar',
            model: 'Vehículo Demo',
            year: new Date().getFullYear().toString(),
            color: 'Gris',
            owner: `${name} ${paternal}`,
            type: 'Sedán',
            photo: '',
            isDefault: true,
            createdAt: new Date().toISOString()
          };

          await db.collection('vehicles').doc(defaultVeh.id).set(defaultVeh);

          showToast('Registro completado. Se te han abonado $150.00 de bienvenida.');
          showLoginView();
          loginForm.reset();
          registerForm.reset();
          verificationForm.reset();
          registrationPendingUser = null;
        })
        .catch(err => {
          console.error('[FIREBASE REGISTER ERROR]:', err);
          showToast(err.message || 'Error al registrar tu cuenta.', 'danger');
        });
    } else {
      // Fallback local (simulado)
      const newUser = ParkingDB.insert('users', {
        email,
        password,
        name,
        paternal,
        maternal,
        phone,
        role: 'user',
        level: 1,
        points: 12,
        visits: 12,
        balance: 150.00,
        avatar: ''
      });

      ParkingDB.insert('vehicles', {
        userId: newUser.id,
        plate: 'REG-' + Math.floor(100 + Math.random() * 900),
        brand: 'Sin registrar',
        model: 'Vehículo Demo',
        year: new Date().getFullYear().toString(),
        color: 'Gris',
        owner: `${name} ${paternal}`,
        type: 'Sedán',
        photo: '',
        isDefault: true
      });

      showToast('Registro simulado completado. Se te han abonado $150.00 de bienvenida.');
      showLoginView();
      loginForm.reset();
      registerForm.reset();
      verificationForm.reset();
      registrationPendingUser = null;
    }
  });

  // Reenviar código de verificación
  document.getElementById('link-resend-verification').addEventListener('click', (e) => {
    e.preventDefault();
    if (!registrationPendingUser) return;
    
    registrationCode = Math.floor(100000 + Math.random() * 900000).toString();
    showToast('Reenviando código...', 'info');

    fetch('http://localhost:3000/api/send_code', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: registrationPendingUser.email,
        code: registrationCode,
        type: 'register'
      })
    })
    .then(res => res.json())
    .then(data => {
      if (data.success) {
        if (data.demoMode) {
          alert(`[VERIFICACIÓN DEMO - REENVIADO]\nCódigo de 6 dígitos: ${registrationCode}`);
        } else {
          showToast('Código de verificación reenviado', 'success');
        }
      } else {
        alert(`[VERIFICACIÓN FALLBACK - REENVIADO]\nCódigo: ${registrationCode}`);
      }
    })
    .catch(err => {
      alert(`[VERIFICACIÓN DEMO - REENVIADO]\nCódigo: ${registrationCode}`);
    });
  });

  // Recuperación de Contraseña (Generar y enviar código)
  const recoveryForm = document.getElementById('recovery-form');
  recoveryForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const email = document.getElementById('recovery-email').value.trim();
    
    // Comprobar existencia
    const localUser = ParkingDB.find('users', u => u.email === email);
    if (!localUser && !auth) {
      showToast('El correo no se encuentra registrado en el sistema', 'danger');
      return;
    }

    if (auth) {
      showToast('Enviando enlace de restablecimiento...', 'info');
      auth.sendPasswordResetEmail(email)
        .then(() => {
          showToast(`Correo de restablecimiento enviado a ${email}`, 'success');
          alert(`[RESTABLECER CONTRASEÑA]\nHemos enviado un enlace para restablecer tu contraseña a: ${email}\nRevisa tu bandeja de entrada.`);
          showLoginView();
          recoveryForm.reset();
        })
        .catch(err => {
          console.error('[FIREBASE RECOVERY ERROR]:', err);
          showToast('El correo no está registrado o hay problemas de red', 'danger');
        });
    } else {
      // Fallback local (simulado)
      recoveryEmailPending = email;
      recoveryCode = Math.floor(100000 + Math.random() * 900000).toString();
      showToast('Código generado (Simulado)', 'success');
      alert(`[RECUPERACIÓN DEMO LOCAL]\nCódigo de 6 dígitos: ${recoveryCode}`);
      showRecoveryConfirmView();
    }
  });

  // Procesar Formulario de Cambio de Contraseña (Confirmación de recuperación)
  const recoveryConfirmForm = document.getElementById('recovery-confirm-form');
  recoveryConfirmForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const enteredCode = document.getElementById('recovery-confirm-code').value.trim();
    const newPassword = document.getElementById('recovery-new-password').value;
    const confirmNewPassword = document.getElementById('recovery-new-password-confirm').value;

    if (enteredCode !== recoveryCode) {
      showToast('Código de recuperación incorrecto', 'danger');
      return;
    }

    if (newPassword !== confirmNewPassword) {
      showToast('Las contraseñas no coinciden', 'danger');
      return;
    }

    showToast('Actualizando contraseña...', 'info');

    fetch('http://localhost:3000/api/update_password', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: recoveryEmailPending,
        password: newPassword
      })
    })
    .then(res => res.json())
    .then(data => {
      if (data.success) {
        // Actualizar localmente si existe
        const localUser = ParkingDB.find('users', u => u.email === recoveryEmailPending);
        if (localUser) {
          ParkingDB.update('users', localUser.id, { password: newPassword });
        }
        showToast('Contraseña restablecida con éxito. Inicia sesión con tu nueva contraseña.', 'success');
        showLoginView();
        recoveryForm.reset();
        recoveryConfirmForm.reset();
        recoveryEmailPending = '';
        recoveryCode = '';
      } else {
        showToast('Error al actualizar contraseña: ' + (data.error || 'error desconocido'), 'danger');
      }
    })
    .catch(err => {
      console.error('Error al actualizar contraseña:', err);
      showToast('Error al actualizar contraseña', 'danger');
    });
  });

  // Configuración de UI tras Inicio de Sesión
  function setupSessionUI() {
    if (!currentUser) return;

    // Actualizar datos del perfil
    document.getElementById('display-user-name').innerText = `${currentUser.name} ${currentUser.paternal || ''}`;
    document.getElementById('display-user-email').innerText = currentUser.email;

    // Modificar sidebar según rol
    const menuUser = document.getElementById('menu-user');
    const menuAdmin = document.getElementById('menu-admin');
    const userProfileCard = document.querySelector('.user-profile-card');
    const btnSidebarReserve = document.getElementById('btn-reserve-spot');

    if (currentUser.role === 'admin') {
      menuUser.style.display = 'none';
      menuAdmin.style.display = 'block';
      userProfileCard.style.display = 'none';
      btnSidebarReserve.style.display = 'none';
      
      // Administradores inician en Dashboard Admin
      switchToView('admin-stats');
    } else {
      menuUser.style.display = 'block';
      menuAdmin.style.display = 'none';
      userProfileCard.style.display = 'block';
      btnSidebarReserve.style.display = 'block';

      // Clientes inician en Monitoreo
      switchToView('list');
      updateLevelUI();
      refreshWalletUI();
      refreshVehiclesUI();
      refreshRewardsUI();
    }

    // Inicializar boleto activo si el cliente ya tiene uno en curso
    const activeTkt = ParkingDB.find('tickets', t => t.conductor === currentUser.name && t.status === 'active');
    activeTicket = activeTkt || null;
    refreshActiveTicketUI();
  }

  // Sincronizar colecciones desde Firestore para el usuario actual
  async function syncFromFirestore(uid) {
    if (!db || !currentUser) return;
    console.log(`[FIRESTORE] Sincronizando datos para el usuario ${currentUser.email}...`);
    try {
      // 1. Sincronizar vehículos
      const vehiclesSnap = await db.collection('vehicles').where('userId', '==', uid).get();
      const vehicles = [];
      vehiclesSnap.forEach(doc => {
        vehicles.push({ id: doc.id, ...doc.data() });
      });
      if (vehicles.length > 0) {
        ParkingDB.saveTable('vehicles', vehicles);
      }

      // 2. Sincronizar tickets
      const tickets = [];
      const ticketsSnap1 = await db.collection('tickets').where('conductor', '==', currentUser.name).get();
      ticketsSnap1.forEach(doc => {
        tickets.push({ id: doc.id, ...doc.data() });
      });
      const ticketsSnap2 = await db.collection('tickets').where('userEmail', '==', currentUser.email).get();
      ticketsSnap2.forEach(doc => {
        if (!tickets.some(t => t.id === doc.id)) {
          tickets.push({ id: doc.id, ...doc.data() });
        }
      });
      if (tickets.length > 0) {
        ParkingDB.saveTable('tickets', tickets);
      }

      // 3. Sincronizar pagos
      const paymentsSnap = await db.collection('payments').where('usuario', '==', currentUser.email).get();
      const payments = [];
      paymentsSnap.forEach(doc => {
        payments.push({ id: doc.id, ...doc.data() });
      });
      if (payments.length > 0) {
        ParkingDB.saveTable('payments', payments);
      }

      // 4. Sincronizar transacciones de billetera
      const txSnap = await db.collection('wallet_transactions').where('userId', '==', uid).get();
      const transactions = [];
      txSnap.forEach(doc => {
        transactions.push({ id: doc.id, ...doc.data() });
      });
      if (transactions.length > 0) {
        ParkingDB.saveTable('wallet_transactions', transactions);
      }

      // 5. Sincronizar tarjetas guardadas
      const cardsSnap = await db.collection('cards').where('userId', '==', uid).get();
      const cards = [];
      cardsSnap.forEach(doc => {
        cards.push({ id: doc.id, ...doc.data() });
      });
      ParkingDB.saveTable('cards', cards);

      console.log('[FIRESTORE] Sincronización completada exitosamente.');
    } catch (err) {
      console.error('[FIRESTORE ERROR] Fallo al sincronizar desde Firestore:', err);
    }
  }

  // Botón para cerrar sesión
  const btnLogoutProfile = document.getElementById('btn-logout-profile');
  btnLogoutProfile.addEventListener('click', () => {
    if (auth) {
      auth.signOut().then(() => {
        document.getElementById('user-profile-modal').style.display = 'none';
        stopGeolocation();
        document.querySelectorAll('.sidebar-nav li').forEach(li => li.classList.remove('active'));
        showLoginView();
        loginForm.reset();
      }).catch(err => {
        showToast('Error al cerrar sesión: ' + err.message, 'danger');
      });
    } else {
      currentUser = null;
      sessionStorage.removeItem('current_user');
      document.getElementById('user-profile-modal').style.display = 'none';
      loginScreen.style.display = 'flex';
      mainApp.style.display = 'none';
      stopGeolocation();
      document.querySelectorAll('.sidebar-nav li').forEach(li => li.classList.remove('active'));
      showLoginView();
      loginForm.reset();
      showToast('Sesión cerrada correctamente');
    }
  });

  // Detección física en tiempo real mediante Firebase Realtime Database (IoT)
  const physicalSpotsStatus = {
    'P1-A-01': 'disponible',
    'P1-A-02': 'disponible',
    'P1-A-03': 'disponible',
    'P1-A-04': 'disponible'
  };

  const spotMapping = {
    'A1': 'P1-A-01',
    'A2': 'P1-A-02',
    'A3': 'P1-A-03',
    'A4': 'P1-A-04'
  };

  if (rdb) {
    console.log('[FIREBASE RDB] Escuchando cambios en parking/ en tiempo real...');
    rdb.ref('parking').on('value', (snapshot) => {
      const data = snapshot.val();
      if (!data) return;
      
      let changed = false;
      Object.keys(data).forEach(key => {
        const spotId = spotMapping[key];
        if (!spotId) return;

        const val = data[key];
        const newStatus = (val && val.estado) ? val.estado.toLowerCase() : 'disponible';
        const oldStatus = physicalSpotsStatus[spotId];

        if (newStatus !== oldStatus) {
          physicalSpotsStatus[spotId] = newStatus;
          changed = true;
          console.log(`[IoT Spot ${key}] Estado físico cambió: ${oldStatus} -> ${newStatus}`);

          // Si pasó a ocupado, checar si tiene reservación activa para hacer Check-in automático
          if (newStatus === 'ocupado') {
            const activeTkt = ParkingDB.find('tickets', t => t.spotId === spotId && t.status === 'active');
            if (activeTkt && activeTkt.vehicleStatus === 'Reservado') {
              console.log(`[IoT Auto-CheckIn] Detección física en ${key} coincide con reserva. Activando llegada.`);
              registerArrivalIoT(activeTkt.id);
            }
          }
        }
      });

      if (changed) {
        // Redibujar el mapa de cajones si está en pantalla
        initSectorsGrid();
      }
    });
  }

  // Función auxiliar de check-in para el sensor físico
  function registerArrivalIoT(ticketId) {
    const ticket = ParkingDB.find('tickets', t => t.id === ticketId);
    if (!ticket || ticket.vehicleStatus !== 'Reservado') return;

    ParkingDB.update('tickets', ticket.id, {
      vehicleStatus: 'Estacionado',
      entryTime: new Date().toISOString()
    });

    const res = ParkingDB.find('reservations', r => r.ticketId === ticket.id);
    if (res) {
      ParkingDB.update('reservations', res.id, { status: 'Completada' });
    }

    ParkingDB.insert('accessHistory', {
      ticketId: ticket.id,
      type: 'Entrada',
      spotId: ticket.spotId
    });

    showToast(`Vehículo detectado en cajón ${ticket.spotId.substring(3)}. Entrada validada automáticamente por sensor.`);
    
    // Si el ticket modificado es el del usuario actual, actualizar la variable global
    if (activeTicket && activeTicket.id === ticket.id) {
      activeTicket = ParkingDB.find('tickets', t => t.id === activeTicket.id);
    }
  }

  // Escuchar estado de autenticación real de Firebase
  if (auth) {
    auth.onAuthStateChanged(async (firebaseUser) => {
      if (firebaseUser) {
        // Bloquear ingreso de usuarios si el correo no está verificado (excepto admin para pruebas)
        if (!firebaseUser.emailVerified && firebaseUser.email !== 'carlos@admin.com') {
          showToast('Por favor, verifica tu correo electrónico en tu bandeja de entrada antes de ingresar.', 'warning');
          await auth.signOut();
          showLoginView();
          return;
        }
        console.log('[FIREBASE AUTH] Usuario autenticado:', firebaseUser.email);
        
        try {
          let userDoc = await db.collection('users').doc(firebaseUser.uid).get();
          if (!userDoc.exists) {
            const localUsers = ParkingDB.getTable('users');
            const localUser = localUsers.find(u => u.email === firebaseUser.email);
            const defaultProfile = {
              id: firebaseUser.uid,
              email: firebaseUser.email,
              name: localUser ? localUser.name : firebaseUser.displayName || 'Usuario',
              paternal: localUser ? localUser.paternal : '',
              maternal: localUser ? localUser.maternal : '',
              phone: localUser ? localUser.phone : '',
              role: (firebaseUser.email === 'carlos@admin.com') ? 'admin' : 'user',
              level: localUser ? localUser.level : 1,
              points: localUser ? localUser.points : 12,
              visits: localUser ? localUser.visits : 12,
              balance: localUser ? localUser.balance : 150.00,
              avatar: '',
              createdAt: new Date().toISOString()
            };
            await db.collection('users').doc(firebaseUser.uid).set(defaultProfile);
            userDoc = await db.collection('users').doc(firebaseUser.uid).get();
          }
          
          currentUser = userDoc.data();
          currentUser.id = firebaseUser.uid;
          currentLoginRole = currentUser.role;
          sessionStorage.setItem('current_user', JSON.stringify(currentUser));
          
          // Sincronizar el perfil del usuario en la base de datos local (ParkingDB)
          const localUsers = ParkingDB.getTable('users') || [];
          const localUserIndex = localUsers.findIndex(u => u.id === currentUser.id);
          if (localUserIndex !== -1) {
            localUsers[localUserIndex] = { ...localUsers[localUserIndex], ...currentUser };
            ParkingDB.saveTable('users', localUsers);
          } else {
            localUsers.push(currentUser);
            ParkingDB.saveTable('users', localUsers);
          }
          
          // Sincronizar colecciones desde Firestore
          await syncFromFirestore(firebaseUser.uid);
          
          loginScreen.style.display = 'none';
          mainApp.style.display = 'flex';
          setupSessionUI();
          
          // Refrescar vistas del sistema
          refreshWalletUI();
          refreshVehiclesUI();
          refreshRewardsUI();
          updateLevelUI();
          refreshSavedCardsUI();
          
          // Inicializar boleto activo
          const activeTkt = ParkingDB.find('tickets', t => (t.userId === currentUser.id || t.conductor === currentUser.name) && t.status === 'active');
          activeTicket = activeTkt || null;
          refreshActiveTicketUI();
        } catch (err) {
          console.error('[FIREBASE AUTH ERROR] Error al cargar perfil:', err);
          showToast('Error al cargar perfil de usuario.', 'danger');
        }
      } else {
        currentUser = null;
        sessionStorage.removeItem('current_user');
        loginScreen.style.display = 'flex';
        mainApp.style.display = 'none';
      }
    });
  } else {
    // Fallback local
    const savedUser = sessionStorage.getItem('current_user');
    if (savedUser) {
      currentUser = JSON.parse(savedUser);
      currentLoginRole = currentUser.role;
      loginScreen.style.display = 'none';
      mainApp.style.display = 'flex';
      setupSessionUI();
      
      const activeTkt = ParkingDB.find('tickets', t => t.conductor === currentUser.name && t.status === 'active');
      activeTicket = activeTkt || null;
      refreshActiveTicketUI();
    }
  }

  /* ==========================================================================
     3. NIVELES Y EXPERIENCIA (XP)
     ========================================================================== */
  const levels = [
    { level: 1, req: 0 },
    { level: 2, req: 50 },
    { level: 3, req: 100 },
    { level: 4, req: 250 },
    { level: 5, req: 500 }
  ];

  function updateLevelUI() {
    if (!currentUser) return;
    
    // Cargar usuario fresco
    const user = ParkingDB.find('users', u => u.id === currentUser.id);
    if (!user) return;

    let currentLvl = levels[0], nextLvl = levels[1];
    for (let i = 0; i < levels.length; i++) {
      if (user.points >= levels[i].req) {
        currentLvl = levels[i];
        nextLvl = levels[i + 1] || levels[i];
      }
    }

    if (user.level !== currentLvl.level) {
      ParkingDB.update('users', user.id, { level: currentLvl.level });
      showToast(`¡Felicidades! Subiste al nivel ${currentLvl.level}`, 'success');
    }

    // UI del sidebar
    document.getElementById('current-level').innerText = currentLvl.level;
    document.getElementById('current-points').innerText = user.points;
    document.getElementById('next-level-points').innerText = nextLvl.req;
    document.getElementById('visit-count').innerText = user.visits;

    const remaining = Math.max(0, nextLvl.req - user.points);
    if (document.getElementById('points-remaining')) document.getElementById('points-remaining').innerText = remaining;
    if (document.getElementById('next-level-display')) document.getElementById('next-level-display').innerText = nextLvl.level;

    let progress = 100;
    if (nextLvl.level !== currentLvl.level) {
      progress = ((user.points - currentLvl.req) / (nextLvl.req - currentLvl.req)) * 100;
    }
    document.getElementById('level-progress').style.width = `${progress}%`;
  }

  function addPoints(pts) {
    if (!currentUser) return;
    const user = ParkingDB.find('users', u => u.id === currentUser.id);
    if (user) {
      ParkingDB.update('users', user.id, { points: user.points + pts });
      updateLevelUI();
    }
  }

  /* ==========================================================================
     4. RENDERIZADO HORIZONTAL 4x2 DEL CROQUIS
     Alinea las secciones A-H horizontalmente para aprovechar la pantalla en 2D.
     ========================================================================== */
  let currentFloor = 1;
  let selectedSpotId = null;
  let savedCarSpotId = null;
  let activeTicket = null;
  let mapBlocksData = [];
  let mapGenerated = false;

  // Renderizar la lista de sectores para la Vista de Lista
  function initSectorsGrid() {
    const container = document.getElementById('list-view-container');
    if (!container) return;
    container.innerHTML = '';

    // Cargar spots desde la DB relacional
    const spots = ParkingDB.filter('spots', s => s.floor === currentFloor);
    const sections = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'];

    sections.forEach(secName => {
      const secSpots = spots.filter(s => s.section === secName);
      if (secSpots.length === 0) return;

      const sectorDiv = document.createElement('div');
      sectorDiv.className = 'sector';
      sectorDiv.id = `sector-${secName.toLowerCase()}`;

      const headerDiv = document.createElement('div');
      headerDiv.className = 'sector-header';
      headerDiv.innerHTML = `
        <span class="sector-icon" style="background:${secName > 'D' ? '#0b5e40':'#1e3a8a'}">${secName}</span>
        <div class="sector-info">
          <h3>Sección ${secName}</h3>
          <p>Nivel ${currentFloor} • ALTA DENSIDAD</p>
        </div>
      `;

      const gridDiv = document.createElement('div');
      gridDiv.className = 'spots-grid';

      secSpots.forEach(s => {
        const spotDiv = document.createElement('div');
        spotDiv.className = 'spot';
        spotDiv.dataset.id = s.id;

        // Comprobar estado real de ocupación en base a tickets activos
        const activeTkt = ParkingDB.find('tickets', t => t.spotId === s.id && t.status === 'active');
        const physicalStatus = physicalSpotsStatus[s.id] || 'disponible';

        // Aplicar estilos según estado o tipo de cajón
        if (s.type === 'Fuera de Servicio') {
          spotDiv.classList.add('maintenance');
          spotDiv.innerHTML = `<span class="spot-id">${s.id.substring(3)}</span><span class="spot-status">MANTENIMIENTO</span><i class="fas fa-tools lock-icon" style="display:block;"></i>`;
        } else if (activeTkt) {
          if (activeTkt.vehicleStatus === 'Reservado') {
            spotDiv.classList.add('reserved');
            spotDiv.innerHTML = `<span class="spot-id">${s.id.substring(3)}</span><span class="spot-status">RESERVADO</span><i class="fas fa-calendar-check lock-icon" style="display:block; color:#f59e0b;"></i>`;
          } else if (activeTkt.vehicleStatus === 'Expiración Pendiente') {
            spotDiv.classList.add('reserved');
            spotDiv.style.border = '2px solid #ef4444';
            spotDiv.innerHTML = `<span class="spot-id">${s.id.substring(3)}</span><span class="spot-status" style="color:#ef4444; font-weight:800;">EXPIRADO</span><i class="fas fa-exclamation-triangle lock-icon" style="display:block; color:#ef4444; animation: blink 1s infinite;"></i>`;
          } else {
            spotDiv.classList.add('locked');
            spotDiv.innerHTML = `<span class="spot-id">${s.id.substring(3)}</span><span class="spot-status">OCUPADO</span><i class="fas fa-lock lock-icon" style="display:block;"></i>`;
          }
        } else if (physicalStatus === 'ocupado') {
          // Cajón ocupado físicamente por sensor (bloqueado, sin reserva activa)
          spotDiv.classList.add('locked');
          spotDiv.innerHTML = `<span class="spot-id">${s.id.substring(3)}</span><span class="spot-status">OCUPADO (S)</span><i class="fas fa-lock lock-icon" style="display:block;"></i>`;
        } else {
          // Cajón libre: distinguir Estándar vs Discapacidad
          if (s.type === 'Discapacidad') {
            spotDiv.classList.add('handicapped');
            spotDiv.innerHTML = `<span class="spot-id">${s.id.substring(3)}</span><span class="spot-status">DISCAPACIDAD</span><i class="fas fa-wheelchair lock-icon" style="display:block; color:#3b82f6;"></i>`;
          } else {
            spotDiv.innerHTML = `<span class="spot-id">${s.id.substring(3)}</span><span class="spot-status">LIBRE</span><i class="fas fa-lock lock-icon"></i>`;
          }
        }

        // Evento de clic en cajón
        spotDiv.addEventListener('click', () => {
          if (activeTicket) {
            showToast('Ya tienes una reservación activa en curso', 'warning');
            return;
          }
          if (s.type === 'Fuera de Servicio') {
            showToast('Este cajón se encuentra inhabilitado', 'warning');
            return;
          }
          if (physicalStatus === 'ocupado' && (!activeTkt || activeTkt.conductor !== currentUser.name)) {
            showToast('Lugar ocupado por otro vehículo (Sensor)', 'warning');
            return;
          }
          if (activeTkt && activeTkt.conductor !== currentUser.name) {
            showToast('Lugar ocupado por otro vehículo', 'warning');
            return;
          }
          handleSpotClick(s.id);
        });

        gridDiv.appendChild(spotDiv);
      });

      sectorDiv.appendChild(headerDiv);
      sectorDiv.appendChild(gridDiv);
      container.appendChild(sectorDiv);
    });

    // Sincronizar cajón seleccionado visualmente
    if (selectedSpotId) {
      const el = document.querySelector(`.spot[data-id="${selectedSpotId}"]`);
      if (el) {
        el.classList.add('selected');
        const st = el.querySelector('.spot-status');
        if (st) st.innerText = 'ELEGIDO';
      }
    }

    updateStats();
  }

  // Procesar Clic de Selección de Cajón
  function handleSpotClick(spotId) {
    if (activeTicket) return;

    const allSpots = document.querySelectorAll('.spot');

    if (selectedSpotId === spotId) {
      // Doble clic o deselección
      selectedSpotId = null;
      allSpots.forEach(s => s.classList.remove('selected'));
      initSectorsGrid();
      syncMapSelection();
      return;
    }

    selectedSpotId = spotId;
    initSectorsGrid();
    syncMapSelection();
    showToast(`Cajón ${spotId.substring(3)} seleccionado. Pulsa 'Reservar Lugar'`);
  }

  // Recalcular métricas de ocupación para la cabecera
  function updateStats() {
    const spots = ParkingDB.filter('spots', s => s.floor === currentFloor);
    const activeTkts = ParkingDB.filter('tickets', t => t.status === 'active' && t.spotId.startsWith(`P${currentFloor}-`));
    
    const total = spots.length;
    let occupied = activeTkts.length;

    // Sumar spots ocupados físicamente que no tengan ticket activo en este piso
    spots.forEach(s => {
      const hasActiveTkt = activeTkts.some(t => t.spotId === s.id);
      const isPhysicallyOccupied = (physicalSpotsStatus[s.id] === 'ocupado');
      if (isPhysicallyOccupied && !hasActiveTkt) {
        occupied++;
      }
    });

    const available = Math.max(0, total - occupied);

    if (document.getElementById('header-available-text')) {
      document.getElementById('header-available-text').innerText = `${available}/${total}`;
    }
    if (document.getElementById('val-available')) document.getElementById('val-available').innerText = available < 10 ? '0' + available : available;
    if (document.getElementById('val-occupied')) document.getElementById('val-occupied').innerText = occupied < 10 ? '0' + occupied : occupied;

    if (document.getElementById('occupancy-fill')) {
      const occupiedPercent = (occupied / total) * 100;
      document.getElementById('occupancy-fill').style.width = `${occupiedPercent}%`;
    }
  }

  /* ==========================================================================
     5. RUTEADO INTELIGENTE BFS SIN COLISIONES (EVITA CAJONES)
     Dibuja la ruta desde la entrada sin atravesar diagonalmente ningún cajón.
     ========================================================================== */
  let pathPoints = [];
  let pathProgress = 0;

  // Generar cuadrícula de bloques en el Canvas Visual Map
  function generateMapGrid() {
    if (mapGenerated) { syncMapSelection(); return; }
    mapGenerated = true;

    const blocksContainer = document.getElementById('map-grid-blocks');
    const svgPath = document.getElementById('map-path-svg');
    if (!blocksContainer || !svgPath) return;

    blocksContainer.innerHTML = '';
    const oldPath = document.getElementById('dynamic-path');
    if (oldPath) oldPath.remove();

    mapBlocksData = [];

    // Cargar spots configurados en base de datos
    const spots = ParkingDB.filter('spots', s => s.floor === currentFloor);

    spots.forEach(s => {
      mapBlocksData.push({
        id: s.id,
        x: s.x,
        y: s.y,
        width: s.width,
        height: s.height,
        type: s.type
      });
    });

    // Renderizar div absolute para cada bloque
    mapBlocksData.forEach(b => {
      const el = document.createElement('div');
      el.className = `map-block`;
      el.id = `map-block-${b.id}`;
      el.style.left = `${b.x}px`;
      el.style.top = `${b.y}px`;
      el.style.width = `${b.width}px`;
      el.style.height = `${b.height}px`;
      el.innerText = b.id.substring(3);

      // Evento de selección directa en el mapa
      el.addEventListener('click', () => {
        if (activeTicket) {
          showToast('Ya tienes un boleto activo en curso', 'warning');
          return;
        }
        if (b.type === 'Fuera de Servicio') {
          showToast('Este cajón está inhabilitado por mantenimiento', 'warning');
          return;
        }
        
        const activeT = ParkingDB.find('tickets', t => t.spotId === b.id && t.status === 'active');
        if (activeT && activeT.conductor !== currentUser.name) {
          showToast('Cajón ocupado', 'warning');
          return;
        }

        handleSpotClick(b.id);
      });

      blocksContainer.appendChild(el);
    });

    // Añadir línea polilínea SVG
    const pathEl = document.createElementNS("http://www.w3.org/2000/svg", "polyline");
    pathEl.setAttribute('class', 'path-line');
    pathEl.setAttribute('id', 'dynamic-path');
    svgPath.appendChild(pathEl);

    syncMapSelection();
  }

  // Sincronizar colores en el mapa 2D
  function syncMapSelection() {
    if (!mapGenerated) return;

    mapBlocksData.forEach(b => {
      const el = document.getElementById(`map-block-${b.id}`);
      if (!el) return;

      el.classList.remove('flashing', 'reserved', 'occupied', 'available', 'handicapped', 'maintenance');
      el.style.border = '';
      el.style.animation = '';

      const activeTkt = ParkingDB.find('tickets', t => t.spotId === b.id && t.status === 'active');

      if (b.type === 'Fuera de Servicio') {
        el.classList.add('maintenance');
      } else if (activeTkt) {
        if (activeTkt.vehicleStatus === 'Reservado') {
          el.classList.add('reserved');
        } else if (activeTkt.vehicleStatus === 'Expiración Pendiente') {
          el.classList.add('reserved');
          el.style.border = '2px solid #ef4444';
          el.style.animation = 'pulse-border 1s infinite';
        } else {
          el.classList.add('occupied');
        }
      } else {
        if (b.type === 'Discapacidad') {
          el.classList.add('handicapped');
        } else {
          el.classList.add('available');
        }
      }
    });

    const targetId = activeTicket ? activeTicket.spotId : selectedSpotId;

    if (targetId && targetId.startsWith(`P${currentFloor}-`)) {
      const el = document.getElementById(`map-block-${targetId}`);
      if (el && (!activeTicket || activeTicket.spotId !== targetId)) {
        el.classList.add('flashing');
      }

      const targetBlock = mapBlocksData.find(b => b.id === targetId);
      if (targetBlock) {
        calculateIntelligentPathTo(targetBlock.x, targetBlock.y);
      }
    } else {
      pathPoints = [];
      const dynPath = document.getElementById('dynamic-path');
      if (dynPath) dynPath.setAttribute('points', '');
      document.getElementById('player-triangle').style.display = 'none';
    }
  }

  // Trazado de Ruta BFS Evitando las Cajas del Mapa
  function calculateIntelligentPathTo(targetX, targetY) {
    const gridScale = 10;
    const cols = 80; // Ancho de 800px / 10px
    const rows = 55; // Alto de 550px / 10px
    const grid = Array.from({ length: rows }, () => Array(cols).fill(0));

    // Rellenar obstáculos con un margen de seguridad de 1 celda
    mapBlocksData.forEach(b => {
      const startC = Math.floor(b.x / gridScale);
      const endC = Math.ceil((b.x + b.width) / gridScale);
      const startR = Math.floor(b.y / gridScale);
      const endR = Math.ceil((b.y + b.height) / gridScale);

      for (let r = startR - 1; r <= endR; r++) {
        for (let c = startC - 1; c <= endC; c++) {
          if (r >= 0 && r < rows && c >= 0 && c < cols) {
            grid[r][c] = 1; // 1 = Obstáculo
          }
        }
      }
    });

    // Entrada del mapa ubicada en pasillo inferior (X=400, Y=530)
    const startC = 40;
    const startR = 53;
    grid[startR][startC] = 0; // Garantizar libre el inicio

    // Fin
    const endC = Math.floor((targetX + 15) / gridScale);
    const endR = Math.floor((targetY + 19) / gridScale);

    // Conectar el cajón a los pasillos liberando una columna vertical local
    if (endR >= 0 && endR < rows && endC >= 0 && endC < cols) {
      for (let r = Math.max(0, endR - 3); r <= Math.min(rows - 1, endR + 3); r++) {
        grid[r][endC] = 0;
        if (endC - 1 >= 0) grid[r][endC - 1] = 0;
        if (endC + 1 < cols) grid[r][endC + 1] = 0;
      }
    }

    const queue = [[startR, startC]];
    const cameFrom = new Map();
    cameFrom.set(`${startR},${startC}`, null);
    const dirs = [[-1,0],[1,0],[0,-1],[0,1]]; // Direcciones cardinales

    let found = false;
    while(queue.length > 0) {
      const [r, c] = queue.shift();
      if (r === endR && c === endC) { found = true; break; }

      for (let [dr, dc] of dirs) {
        const nr = r + dr, nc = c + dc;
        if (nr >= 0 && nr < rows && nc >= 0 && nc < cols) {
          if (grid[nr][nc] === 0 && !cameFrom.has(`${nr},${nc}`)) {
            queue.push([nr, nc]);
            cameFrom.set(`${nr},${nc}`, [r, c]);
          }
        }
      }
    }

    pathPoints = [];
    if (found) {
      let curr = [endR, endC];
      while(curr) {
        pathPoints.push({ x: curr[1] * gridScale, y: curr[0] * gridScale });
        curr = cameFrom.get(`${curr[0]},${curr[1]}`);
      }
      pathPoints.reverse();
      pathPoints.push({ x: targetX + 15, y: targetY + 19 });
    } else {
      // Ruta de respaldo lineal en caso de bloqueo extremo
      pathPoints = [
        { x: 400, y: 530 },
        { x: 400, y: targetY + 19 },
        { x: targetX + 15, y: targetY + 19 }
      ];
    }

    document.getElementById('player-triangle').style.display = 'flex';
    updatePlayerPosition(0);
  }

  // Interpolar puntos en el trazado
  function getPathPoint(progress) {
    if (pathPoints.length === 0) return { x: 0, y: 0, segmentIndex: 0 };
    let totalLen = 0;
    const segLens = [];

    for (let i = 0; i < pathPoints.length - 1; i++) {
      const dx = pathPoints[i+1].x - pathPoints[i].x;
      const dy = pathPoints[i+1].y - pathPoints[i].y;
      const len = Math.sqrt(dx*dx + dy*dy);
      segLens.push(len);
      totalLen += len;
    }

    if (totalLen === 0) return { ...pathPoints[0], segmentIndex: 0 };

    const targetLen = progress * totalLen;
    let currentLen = 0;

    for (let i = 0; i < segLens.length; i++) {
      if (currentLen + segLens[i] >= targetLen) {
        const segProgress = segLens[i] === 0 ? 0 : (targetLen - currentLen) / segLens[i];
        return {
          x: pathPoints[i].x + (pathPoints[i+1].x - pathPoints[i].x) * segProgress,
          y: pathPoints[i].y + (pathPoints[i+1].y - pathPoints[i].y) * segProgress,
          segmentIndex: i
        };
      }
      currentLen += segLens[i];
    }
    return { ...pathPoints[pathPoints.length - 1], segmentIndex: segLens.length - 1 };
  }

  // Mover el avatar "TÚ"
  function updatePlayerPosition(progress) {
    if (pathPoints.length === 0) return;
    progress = Math.max(0, Math.min(1, progress));
    pathProgress = progress;

    const pos = getPathPoint(progress);

    const playerEl = document.getElementById('player-triangle');
    playerEl.style.left = `${pos.x}px`;
    playerEl.style.top = `${pos.y}px`;

    // Checar proximidad
    checkProximity(pos.x, pos.y);

    const pathEl = document.getElementById('dynamic-path');
    if (pathEl) {
      let pointsStr = `${pos.x},${pos.y} `;
      for (let i = pos.segmentIndex + 1; i < pathPoints.length; i++) {
        pointsStr += `${pathPoints[i].x},${pathPoints[i].y} `;
      }
      pathEl.setAttribute('points', pointsStr.trim());
    }
  }

  // Validar proximidad física al cajón
  function checkProximity(px, py) {
    if (!activeTicket || activeTicket.vehicleStatus !== 'Reservado') return;
    const b = mapBlocksData.find(block => block.id === activeTicket.spotId);
    if (!b) return;

    const centerX = b.x + 15;
    const centerY = b.y + 19;
    const dist = Math.sqrt(Math.pow(px - centerX, 2) + Math.pow(py - centerY, 2));

    if (dist < 20) {
      registerArrival();
    }
  }

  // Registrar arribo del vehículo
  function registerArrival() {
    if (!activeTicket || activeTicket.vehicleStatus !== 'Reservado') return;

    ParkingDB.update('tickets', activeTicket.id, {
      vehicleStatus: 'Estacionado',
      entryTime: new Date().toISOString()
    });

    const res = ParkingDB.find('reservations', r => r.ticketId === activeTicket.id);
    if (res) {
      ParkingDB.update('reservations', res.id, { status: 'Completada' });
    }

    ParkingDB.insert('accessHistory', {
      ticketId: activeTicket.id,
      type: 'Entrada',
      spotId: activeTicket.spotId
    });

    showToast('Vehículo estacionado. Entrada validada digitalmente.');
    
    // Recargar ticket activo
    activeTicket = ParkingDB.find('tickets', t => t.id === activeTicket.id);

    initSectorsGrid();
    if (mapGenerated) generateMapGrid();
    refreshActiveTicketUI();
  }

  /* ==========================================================================
     6. SISTEMA DE CANCELACIÓN DE RESERVACIONES Y REEMBOLSO
     Libera el cajón reservado y devuelve el saldo descontado a la Billetera.
     ========================================================================== */
  const btnCancelReservation = document.getElementById('btn-cancel-reservation');

  btnCancelReservation.addEventListener('click', () => {
    if (!activeTicket) return;
    if (activeTicket.vehicleStatus !== 'Reservado' && activeTicket.vehicleStatus !== 'Expiración Pendiente') {
      showToast('Solo puedes cancelar reservaciones activas', 'warning');
      return;
    }

    const confirmCancel = confirm('¿Estás seguro de que deseas cancelar esta reservación? Se te reembolsará el 100% de la tarifa cobrada.');
    if (!confirmCancel) return;

    // 1. Liberar el ticket poniéndolo como cancelado
    ParkingDB.update('tickets', activeTicket.id, {
      status: 'cancelled',
      vehicleStatus: 'Cancelado',
      exitTime: new Date().toISOString()
    });

    // 2. Marcar reserva como Cancelada
    const res = ParkingDB.find('reservations', r => r.ticketId === activeTicket.id);
    if (res) {
      ParkingDB.update('reservations', res.id, { status: 'Cancelado' });
    }

    // 3. Reembolso económico al monedero del usuario
    const user = ParkingDB.find('users', u => u.id === currentUser.id);
    if (user) {
      const tarifaReembolsada = activeTicket.tarifa;
      const nuevoSaldo = user.balance + tarifaReembolsada;
      ParkingDB.update('users', user.id, { balance: nuevoSaldo });
      
      // Registrar transacción en billetera
      ParkingDB.insert('wallet_transactions', {
        userId: user.id,
        date: new Date().toISOString(),
        concept: `Reembolso por Cancelación Ticket ${activeTicket.code.substring(0, 7)}`,
        method: 'Billetera',
        amount: tarifaReembolsada
      });

      showToast(`Reservación cancelada. Se reembolsaron $${tarifaReembolsada.toFixed(2)} a tu billetera.`);
    }

    // 4. Registrar salida/cancelación en historial
    ParkingDB.insert('accessHistory', {
      ticketId: activeTicket.id,
      type: 'Cancelación',
      spotId: activeTicket.spotId
    });

    // Limpiar variables de reserva
    activeTicket = null;
    selectedSpotId = null;

    // Refrescar layouts
    initSectorsGrid();
    if (mapGenerated) generateMapGrid();
    refreshActiveTicketUI();
    refreshWalletUI();
  });

  /* ==========================================================================
     7. VISTA DE VEHÍCULOS (REGISTRO, EDICIÓN Y SELECCIÓN)
     ========================================================================== */
  const btnAddVehicleModal = document.getElementById('btn-add-vehicle-modal');
  const vehicleModal = document.getElementById('vehicle-modal');
  const btnCloseVehModal = document.getElementById('btn-close-vehicle-modal');
  const btnSaveVehicle = document.getElementById('btn-save-vehicle');

  // Cargar lista de vehículos
  function refreshVehiclesUI() {
    const listGrid = document.getElementById('user-vehicles-list-grid');
    if (!listGrid || !currentUser) return;

    listGrid.innerHTML = '';
    const vehicles = ParkingDB.filter('vehicles', v => v.userId === currentUser.id);

    if (vehicles.length === 0) {
      listGrid.innerHTML = `
        <div class="no-ticket-state" style="grid-column: 1/-1;">
          <i class="fas fa-car empty-icon"></i>
          <p>No tienes vehículos registrados</p>
          <span class="subtext">Registra un vehículo para automatizar tus reservas de cajón.</span>
        </div>
      `;
      return;
    }

    vehicles.forEach(v => {
      const card = document.createElement('div');
      card.className = `vehicle-card ${v.isDefault ? 'default' : ''}`;
      
      const photoPlaceholder = v.photo || 'https://images.unsplash.com/photo-1503376780353-7e6692767b70?auto=format&fit=crop&q=80&w=200';

      card.innerHTML = `
        ${v.isDefault ? '<span class="vehicle-badge-default"><i class="fas fa-star"></i> Predeterminado</span>' : ''}
        <div style="display: flex; gap: 1rem; align-items: center;">
          <img src="${photoPlaceholder}" alt="Foto Coche" style="width:70px; height:70px; border-radius:8px; object-fit:cover; border: 1px solid var(--border-color);">
          <div class="vehicle-card-details">
            <h4>${v.brand} ${v.model}</h4>
            <span class="plate-tag">${v.plate}</span>
            <p><strong>Color:</strong> ${v.color}</p>
            <p><strong>Año:</strong> ${v.year}</p>
          </div>
        </div>
        <div class="vehicle-actions">
          <button class="btn-veh-action btn-veh-default btn-set-default" data-id="${v.id}"><i class="fas fa-check"></i> Activar</button>
          <button class="btn-veh-action btn-veh-delete btn-delete-veh" data-id="${v.id}"><i class="fas fa-trash"></i> Eliminar</button>
        </div>
      `;

      listGrid.appendChild(card);
    });

    // Listeners de acción
    document.querySelectorAll('.btn-set-default').forEach(btn => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.id;
        const list = ParkingDB.filter('vehicles', v => v.userId === currentUser.id);
        list.forEach(v => {
          ParkingDB.update('vehicles', v.id, { isDefault: (v.id === id) });
        });
        showToast('Vehículo predeterminado actualizado');
        refreshVehiclesUI();
      });
    });

    document.querySelectorAll('.btn-delete-veh').forEach(btn => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.id;
        ParkingDB.delete('vehicles', id);
        showToast('Vehículo eliminado', 'warning');
        refreshVehiclesUI();
      });
    });
  }

  btnAddVehicleModal.addEventListener('click', () => {
    document.getElementById('vehicle-edit-id').value = '';
    document.getElementById('veh-plate').value = '';
    document.getElementById('veh-brand').value = '';
    document.getElementById('veh-model').value = '';
    document.getElementById('veh-year').value = new Date().getFullYear();
    document.getElementById('veh-color').value = '';
    document.getElementById('veh-owner').value = `${currentUser.name} ${currentUser.paternal}`;
    document.getElementById('veh-photo').value = '';
    
    document.getElementById('vehicle-modal-title').innerText = 'Registrar Vehículo';
    vehicleModal.style.display = 'flex';
  });

  btnCloseVehModal.addEventListener('click', () => vehicleModal.style.display = 'none');

  btnSaveVehicle.addEventListener('click', () => {
    const plate = document.getElementById('veh-plate').value.trim().toUpperCase();
    const brand = document.getElementById('veh-brand').value.trim();
    const model = document.getElementById('veh-model').value.trim();
    const year = document.getElementById('veh-year').value;
    const color = document.getElementById('veh-color').value.trim();
    const owner = document.getElementById('veh-owner').value.trim();
    const type = document.getElementById('veh-type').value;
    const photo = document.getElementById('veh-photo').value.trim();

    if (!plate || !brand || !model || !year || !color || !owner) {
      showToast('Completa los campos obligatorios del vehículo', 'warning');
      return;
    }

    const currentVehicles = ParkingDB.filter('vehicles', v => v.userId === currentUser.id);
    const isDefault = (currentVehicles.length === 0); // Si es el primero, es por defecto

    ParkingDB.insert('vehicles', {
      userId: currentUser.id,
      plate,
      brand,
      model,
      year,
      color,
      owner,
      type,
      photo,
      isDefault
    });

    showToast('Vehículo guardado correctamente');
    vehicleModal.style.display = 'none';
    refreshVehiclesUI();
  });

  // Autocompletar datos de vehículos en el modal de reservas
  const btnSidebarReserve = document.getElementById('btn-reserve-spot');
  btnSidebarReserve.addEventListener('click', () => {
    if (activeTicket) return;
    if (!selectedSpotId) return;

    // Buscar si el usuario tiene vehículos en su cuenta
    const vehicles = ParkingDB.filter('vehicles', v => v.userId === currentUser.id);
    const defaultVeh = vehicles.find(v => v.isDefault) || vehicles[0];

    if (defaultVeh) {
      document.getElementById('reserve-vehicle-plate').value = defaultVeh.plate;
      document.getElementById('reserve-vehicle-model').value = `${defaultVeh.brand} ${defaultVeh.model}`;
      document.getElementById('reserve-vehicle-color').value = defaultVeh.color;
    }
  });

  /* ==========================================================================
     7.5 GESTIÓN DE TARJETA Y DETECCIÓN DE BIN (MERCADO PAGO)
     ========================================================================== */
  const linkCardModal = document.getElementById('link-card-modal');
  const btnShowLinkCardModal = document.getElementById('btn-show-link-card-modal');
  const btnCloseLinkCardModal = document.getElementById('btn-close-link-card-modal');
  const btnSubmitLinkCard = document.getElementById('btn-submit-link-card');

  // Metadata de Bancos y Marcas de Tarjeta
  const BANK_METADATA = {
    bbva: { name: 'BBVA', color: '#004481', textColor: '#ffffff' },
    santander: { name: 'Santander', color: '#ec0000', textColor: '#ffffff' },
    banorte: { name: 'Banorte', color: '#eb1c24', textColor: '#ffffff' },
    citibanamex: { name: 'Citibanamex', color: '#002f6c', textColor: '#ffffff' },
    hsbc: { name: 'HSBC', color: '#db0011', textColor: '#ffffff' },
    scotiabank: { name: 'Scotiabank', color: '#ee1c25', textColor: '#ffffff' },
    nu: { name: 'Nu México', color: '#820ad1', textColor: '#ffffff' },
    banco_azteca: { name: 'Banco Azteca', color: '#007a33', textColor: '#ffffff' },
    inbursa: { name: 'Inbursa', color: '#005fa9', textColor: '#ffffff' },
    afirme: { name: 'Afirme', color: '#00853f', textColor: '#ffffff' },
    banregio: { name: 'Banregio', color: '#e37222', textColor: '#ffffff' },
    hey_banco: { name: 'Hey Banco', color: '#000000', textColor: '#ffffff' },
    unknown: { name: 'Banco Emisor', color: '#475569', textColor: '#ffffff' }
  };

  const BRAND_METADATA = {
    visa: { name: 'Visa', icon: 'fab fa-cc-visa', color: '#1a1f71' },
    mastercard: { name: 'Mastercard', icon: 'fab fa-cc-mastercard', color: '#eb001b' },
    amex: { name: 'American Express', icon: 'fab fa-cc-amex', color: '#007bc1' },
    carnet: { name: 'Carnet', icon: 'fas fa-credit-card', color: '#00a3e0' },
    unknown: { name: 'Tarjeta', icon: 'fas fa-credit-card', color: '#475569' }
  };

  // Función para detectar marca y banco por número de tarjeta (BIN)
  function detectCardDetails(cardNumber) {
    const clean = cardNumber.replace(/\s+/g, '');
    let brand = 'unknown';
    let bank = 'unknown';
    let type = 'Crédito / Débito';

    if (/^4/.test(clean)) {
      brand = 'visa';
    } else if (/^(5[0-9]|2[2-7]|67)/.test(clean)) {
      brand = 'mastercard';
    } else if (/^3[47]/.test(clean)) {
      brand = 'amex';
    } else if (/^(5062|5063|5064|6363)/.test(clean)) {
      brand = 'carnet';
    }

    if (clean.length >= 6) {
      const bin = clean.substring(0, 6);
      if (/^(415231|402766|455626|4532|491382|4152|4556|5013)/.test(bin)) {
        bank = 'bbva';
        type = bin.startsWith('4152') || bin.startsWith('5013') ? 'Débito' : 'Crédito';
      } else if (/^(5462|5492|5491|520412|525678|5288|4150|4555|4107)/.test(bin)) {
        bank = 'citibanamex';
        type = bin.startsWith('4150') ? 'Débito' : 'Crédito';
      } else if (/^(5579|5231|5244|4915|4016|4166)/.test(bin)) {
        bank = 'santander';
      } else if (/^(4913|4931|5273|5521|5526|4027)/.test(bin)) {
        bank = 'banorte';
      } else if (/^(4214|5202|5525|4038)/.test(bin)) {
        bank = 'hsbc';
      } else if (/^(4342|5256|5549|4465)/.test(bin)) {
        bank = 'scotiabank';
      } else if (/^(523620|528205)/.test(bin)) {
        bank = 'nu';
        type = 'Crédito';
      } else if (/^(4040|5174|5284)/.test(bin)) {
        bank = 'banco_azteca';
      } else if (/^(4026|5064|4272)/.test(bin)) {
        bank = 'inbursa';
      } else if (/^(4165|5230|5524)/.test(bin)) {
        bank = 'afirme';
      } else if (/^409858/.test(bin)) {
        bank = 'hey_banco';
        type = 'Débito';
      } else if (/^(4098|5204|5524)/.test(bin)) {
        bank = 'banregio';
      }
    }

    return { brand, bank, type };
  }

  // Helper para enlazar detección en inputs de tarjeta
  function setupCardInputDetection(inputId, detectorId, brandIconId, bankNameId, cardTypeId) {
    const input = document.getElementById(inputId);
    const detector = document.getElementById(detectorId);
    const brandIcon = document.getElementById(brandIconId);
    const bankName = document.getElementById(bankNameId);
    const cardType = document.getElementById(cardTypeId);

    if (!input || !detector) return;

    input.addEventListener('input', () => {
      const val = input.value.trim();
      const clean = val.replace(/\s+/g, '');
      if (clean.length >= 6) {
        const details = detectCardDetails(clean);
        const bank = BANK_METADATA[details.bank];
        const brand = BRAND_METADATA[details.brand];

        detector.style.display = 'flex';
        detector.style.backgroundColor = bank.color;
        detector.style.color = bank.textColor;
        
        if (brandIcon) {
          brandIcon.className = brand.icon;
          brandIcon.style.color = brand.color;
          brandIcon.style.marginRight = '0.5rem';
        }
        if (bankName) bankName.innerText = bank.name;
        if (cardType) cardType.innerText = details.type;
      } else {
        detector.style.display = 'none';
      }
    });
  }

  // Inicializar detectores
  setupCardInputDetection('card-number', 'payment-card-detector', 'payment-detector-brand-icon', 'payment-detector-bank-name', 'payment-detector-card-type');
  setupCardInputDetection('recharge-card-num', 'recharge-card-detector', 'recharge-detector-brand-icon', 'recharge-detector-bank-name', 'recharge-detector-card-type');
  setupCardInputDetection('link-card-number', 'link-card-detector', 'link-detector-brand-icon', 'link-detector-bank-name', 'link-detector-card-type');

  // Controladores de modal de vinculación
  if (btnShowLinkCardModal) {
    btnShowLinkCardModal.addEventListener('click', () => {
      if (linkCardModal) {
        linkCardModal.style.display = 'flex';
        document.getElementById('link-card-number').value = '';
        document.getElementById('link-card-holder').value = '';
        document.getElementById('link-card-expiry').value = '';
        document.getElementById('link-card-cvv').value = '';
        document.getElementById('link-card-doc-number').value = '';
        document.getElementById('link-card-email').value = currentUser ? currentUser.email : '';
        document.getElementById('link-card-alias').value = '';
        document.getElementById('link-card-detector').style.display = 'none';
      }
    });
  }

  if (btnCloseLinkCardModal) {
    btnCloseLinkCardModal.addEventListener('click', () => {
      if (linkCardModal) linkCardModal.style.display = 'none';
    });
  }

  // Vincular Tarjeta submit
  if (btnSubmitLinkCard) {
    btnSubmitLinkCard.addEventListener('click', async () => {
      const cardNumber = document.getElementById('link-card-number').value.trim();
      const cardHolder = document.getElementById('link-card-holder').value.trim();
      const expiry = document.getElementById('link-card-expiry').value.trim();
      const cvv = document.getElementById('link-card-cvv').value.trim();
      const docType = document.getElementById('link-card-doc-type').value;
      const docNumber = document.getElementById('link-card-doc-number').value.trim();
      const email = document.getElementById('link-card-email').value.trim();
      const alias = document.getElementById('link-card-alias').value.trim();

      if (!cardNumber || !cardHolder || !expiry || !cvv || !docNumber || !email) {
        showToast('Por favor completa todos los campos obligatorios.', 'warning');
        return;
      }

      try {
        showToast('Validando tarjeta de forma segura con Mercado Pago...', 'info');
        const tokenData = await createCardToken(cardNumber, expiry, cvv);
        const cardDetails = detectCardDetails(cardNumber);

        const newCard = {
          id: 'card_' + Date.now().toString(36),
          userId: currentUser.id,
          cardNumber: cardNumber.replace(/\s+/g, ''),
          lastFour: tokenData.last_four_digits,
          paymentMethodId: tokenData.payment_method_id,
          expiryMonth: expiry.split('/')[0],
          expiryYear: expiry.split('/')[1],
          cardholderName: cardHolder,
          docType,
          docNumber,
          email,
          alias: alias || `${BANK_METADATA[cardDetails.bank].name} **** ${tokenData.last_four_digits}`,
          bankName: BANK_METADATA[cardDetails.bank].name,
          bankKey: cardDetails.bank,
          token: tokenData.id,
          isDefault: ParkingDB.getTable('cards').filter(c => c.userId === currentUser.id).length === 0
        };

        // Guardar tarjeta
        ParkingDB.insert('cards', newCard);
        showToast('¡Tarjeta vinculada correctamente!', 'success');
        if (linkCardModal) linkCardModal.style.display = 'none';
        
        refreshSavedCardsUI();
        refreshCardSelectors();
      } catch (err) {
        console.error('Error al vincular tarjeta:', err);
        showToast(err.message || 'Error al validar la tarjeta.', 'danger');
      }
    });
  }

  // Refrescar lista de tarjetas guardadas en Mi Billetera
  function refreshSavedCardsUI() {
    const container = document.getElementById('saved-cards-list-grid');
    if (!container || !currentUser) return;

    container.innerHTML = '';
    const cards = ParkingDB.filter('cards', c => c.userId === currentUser.id);

    if (cards.length === 0) {
      container.innerHTML = `
        <div style="grid-column: 1/-1; text-align: center; padding: 2rem; color: var(--text-muted); background: var(--sidebar-bg); border-radius: 12px; border: 1px dashed var(--border-color);">
          <i class="fas fa-credit-card" style="font-size: 2rem; margin-bottom: 0.5rem; display: block; color: var(--text-muted);"></i>
          No tienes tarjetas vinculadas. Vincula una para simplificar tus pagos.
        </div>
      `;
      return;
    }

    cards.forEach(card => {
      const isDefault = card.isDefault;
      const bank = BANK_METADATA[card.bankKey || 'unknown'];
      const brand = BRAND_METADATA[card.paymentMethodId || 'unknown'];

      const cardDiv = document.createElement('div');
      cardDiv.className = 'vehicle-card';
      cardDiv.style.borderLeft = `5px solid ${bank.color}`;
      cardDiv.style.padding = '1.5rem';

      cardDiv.innerHTML = `
        <div style="display: flex; justify-content: space-between; align-items: start; margin-bottom: 1rem;">
          <div>
            <span style="font-size: 0.75rem; font-weight: bold; padding: 0.2rem 0.5rem; border-radius: 4px; background: ${bank.color}; color: ${bank.textColor}; text-transform: uppercase;">
              ${bank.name}
            </span>
            <h5 style="margin: 0.5rem 0 0.2rem 0; font-size: 1rem; color: white;">${card.alias}</h5>
            <p style="margin: 0; font-size: 0.8rem; color: var(--text-muted);">Termina en <strong>${card.lastFour}</strong></p>
          </div>
          <i class="${brand.icon}" style="font-size: 2rem; color: ${brand.color};"></i>
        </div>
        <div style="display: flex; justify-content: space-between; align-items: center; font-size: 0.8rem; margin-top: 1rem; border-top: 1px solid var(--border-color); padding-top: 0.8rem;">
          <span style="color: var(--text-muted);">Expira: ${card.expiryMonth}/${card.expiryYear}</span>
          ${isDefault ? 
            `<span style="color: #10b981; font-weight: bold;"><i class="fas fa-check-circle"></i> Predeterminada</span>` : 
            `<button class="btn-make-default btn-card-action" data-id="${card.id}" style="background: none; border: none; color: #3b82f6; cursor: pointer; font-weight: bold; padding: 0;"><i class="fas fa-star"></i> Predeterminada</button>`
          }
        </div>
        <div style="display: flex; gap: 0.5rem; margin-top: 1rem; justify-content: flex-end;">
          <button class="btn-change-alias btn-card-action" data-id="${card.id}" style="background: rgba(255,255,255,0.05); border: 1px solid var(--border-color); color: white; border-radius: 6px; padding: 0.4rem 0.8rem; font-size: 0.75rem; cursor: pointer;"><i class="fas fa-edit"></i> Alias</button>
          <button class="btn-delete-card btn-card-action" data-id="${card.id}" style="background: rgba(239,68,68,0.1); border: 1px solid rgba(239,68,68,0.2); color: #ef4444; border-radius: 6px; padding: 0.4rem 0.8rem; font-size: 0.75rem; cursor: pointer;"><i class="fas fa-trash-alt"></i> Eliminar</button>
        </div>
      `;
      container.appendChild(cardDiv);
    });

    // Eventos de acciones de tarjeta
    container.querySelectorAll('.btn-make-default').forEach(btn => {
      btn.addEventListener('click', () => {
        const cardId = btn.dataset.id;
        const userCards = ParkingDB.filter('cards', c => c.userId === currentUser.id);
        userCards.forEach(c => {
          ParkingDB.update('cards', c.id, { isDefault: (c.id === cardId) });
        });
        showToast('Tarjeta predeterminada actualizada.', 'success');
        refreshSavedCardsUI();
        refreshCardSelectors();
      });
    });

    container.querySelectorAll('.btn-change-alias').forEach(btn => {
      btn.addEventListener('click', () => {
        const cardId = btn.dataset.id;
        const card = ParkingDB.find('cards', c => c.id === cardId);
        const newAlias = prompt('Ingresa el nuevo alias para tu tarjeta:', card.alias);
        if (newAlias && newAlias.trim()) {
          ParkingDB.update('cards', cardId, { alias: newAlias.trim() });
          showToast('Alias actualizado.', 'success');
          refreshSavedCardsUI();
          refreshCardSelectors();
        }
      });
    });

    container.querySelectorAll('.btn-delete-card').forEach(btn => {
      btn.addEventListener('click', () => {
        const cardId = btn.dataset.id;
        if (confirm('¿Estás seguro de que deseas eliminar esta tarjeta vinculada?')) {
          ParkingDB.delete('cards', cardId);
          showToast('Tarjeta eliminada correctamente.', 'success');
          
          const remaining = ParkingDB.filter('cards', c => c.userId === currentUser.id);
          if (remaining.length > 0 && !remaining.some(c => c.isDefault)) {
            ParkingDB.update('cards', remaining[0].id, { isDefault: true });
          }
          refreshSavedCardsUI();
          refreshCardSelectors();
        }
      });
    });
  }

  // Refrescar selectores de tarjetas guardadas
  function refreshCardSelectors() {
    const paymentSelect = document.getElementById('payment-saved-card-select');
    const paymentWrapper = document.getElementById('payment-saved-card-selector-wrapper');
    const rechargeSelect = document.getElementById('recharge-saved-card-select');
    const rechargeWrapper = document.getElementById('recharge-saved-card-selector-wrapper');

    if (!currentUser) return;
    const cards = ParkingDB.filter('cards', c => c.userId === currentUser.id);

    const setupSelector = (selectEl, wrapperEl, inputFieldsId, cvvFieldId) => {
      if (!selectEl || !wrapperEl) return;
      
      selectEl.innerHTML = '<option value="new">-- Ingresar nueva tarjeta --</option>';
      const inputFields = document.getElementById(inputFieldsId);
      const cvvField = document.getElementById(cvvFieldId);

      if (cards.length > 0) {
        wrapperEl.style.display = 'block';
        cards.forEach(card => {
          const opt = document.createElement('option');
          opt.value = card.id;
          opt.innerText = `${card.alias} (**** ${card.lastFour}) - ${card.bankName}`;
          if (card.isDefault) opt.selected = true;
          selectEl.appendChild(opt);
        });

        const handleChange = () => {
          if (selectEl.value === 'new') {
            if (inputFields) inputFields.style.display = 'block';
            if (cvvField) cvvField.style.display = 'none';
          } else {
            if (inputFields) inputFields.style.display = 'none';
            if (cvvField) cvvField.style.display = 'block';
          }
        };
        selectEl.addEventListener('change', handleChange);
        handleChange();
      } else {
        wrapperEl.style.display = 'none';
        if (inputFields) inputFields.style.display = 'block';
        if (cvvField) cvvField.style.display = 'none';
      }
    };

    setupSelector(paymentSelect, paymentWrapper, 'payment-new-card-fields', 'payment-saved-card-cvv-field');
    setupSelector(rechargeSelect, rechargeWrapper, 'recharge-new-card-fields', 'recharge-saved-card-cvv-field');
  }

  /* ==========================================================================
     8. BILLETERA DIGITAL (PREPAGO Y MÉTODOS DE RECARGA: CARD, SPEI, OXXO)
     ========================================================================== */
  const btnWalletRecharge = document.getElementById('btn-wallet-recharge');
  const rechargeModal = document.getElementById('wallet-recharge-modal');
  const btnCloseRechargeModal = document.getElementById('btn-close-recharge-modal');
  const selectRechargeMethod = document.getElementById('recharge-method');
  const btnSubmitRecharge = document.getElementById('btn-submit-recharge');

  function refreshWalletUI() {
    if (!currentUser) return;
    const user = ParkingDB.find('users', u => u.id === currentUser.id);
    if (!user) return;

    document.getElementById('wallet-balance-display').innerText = `$${user.balance.toFixed(2)}`;

    // Transacciones
    const txBody = document.getElementById('wallet-transactions-body');
    txBody.innerHTML = '';
    const txList = ParkingDB.filter('wallet_transactions', tx => tx.userId === currentUser.id);

    if (txList.length === 0) {
      txBody.innerHTML = '<tr><td colspan="4" style="text-align:center;">No hay transacciones aún.</td></tr>';
      return;
    }

    txList.reverse().forEach(tx => {
      const date = new Date(tx.date).toLocaleDateString([], { hour: '2-digit', minute: '2-digit' });
      const row = document.createElement('tr');
      row.innerHTML = `
        <td>${date}</td>
        <td>${tx.concept}</td>
        <td><span class="plate-tag" style="font-size:0.65rem;">${tx.method}</span></td>
        <td style="color:${tx.amount > 0 ? '#10b981':'#ef4444'}; font-weight:700;">
          ${tx.amount > 0 ? '+' : ''}$${tx.amount.toFixed(2)}
        </td>
      `;
      txBody.appendChild(row);
    });
  }

  btnWalletRecharge.addEventListener('click', () => {
    rechargeModal.style.display = 'flex';
    selectRechargeMethod.value = 'Tarjeta';
    document.getElementById('recharge-card-details').style.display = 'block';
    btnSubmitRecharge.style.display = 'block';
    
    // Limpiar campos de tarjeta en recarga
    document.getElementById('recharge-card-num').value = '';
    document.getElementById('recharge-card-expiry').value = '';
    document.getElementById('recharge-card-cvv').value = '';
  });

  btnCloseRechargeModal.addEventListener('click', () => {
    rechargeModal.style.display = 'none';
  });

  // Alternar paneles informativos del método de recarga
  selectRechargeMethod.addEventListener('change', () => {
    const val = selectRechargeMethod.value;
    document.getElementById('recharge-card-details').style.display = val === 'Tarjeta' ? 'block' : 'none';
    document.getElementById('recharge-spei-details').style.display = val === 'SPEI' ? 'block' : 'none';
    document.getElementById('recharge-oxxo-details').style.display = val === 'OXXO' ? 'block' : 'none';
  });

  // Enviar recarga
  btnSubmitRecharge.addEventListener('click', async () => {
    const amountVal = parseFloat(document.getElementById('recharge-amount').value);
    const method = selectRechargeMethod.value;

    if (isNaN(amountVal) || amountVal < 10) {
      showToast('El monto mínimo a recargar es $10.00 MXN', 'warning');
      return;
    }

    if (!navigator.onLine) {
      showToast('No hay conexión a Internet. Por favor verifica tu red.', 'danger');
      return;
    }

    if (method === 'Tarjeta') {
      const savedCardSelect = document.getElementById('recharge-saved-card-select');
      const isSavedCard = savedCardSelect && savedCardSelect.value !== 'new';
      
      let token = '';
      let paymentMethodId = 'credit_card';
      let docType = 'RFC';
      let docNumber = '123456';
      let cardEmail = currentUser ? currentUser.email : 'carlosescutc@gmail.com';

      if (isSavedCard) {
        // Tarjeta Guardada
        const savedCardId = savedCardSelect.value;
        const savedCard = ParkingDB.find('cards', c => c.id === savedCardId);
        
        if (!savedCard) {
          showToast('Tarjeta seleccionada no válida.', 'danger');
          return;
        }

        const cvv = document.getElementById('recharge-card-cvv-saved').value.trim();
        if (!cvv || cvv.length < 3 || cvv.length > 4) {
          showToast('Por favor, ingresa el CVV de tu tarjeta guardada.', 'warning');
          return;
        }

        if (!savedCard.cardNumber) {
          showToast('Esta tarjeta guardada requiere ser vinculada nuevamente por seguridad.', 'danger');
          return;
        }

        try {
          showProcessing('Procesando pago...', 'Validando tarjeta guardada de forma segura...', 20);
          const expiryString = `${savedCard.expiryMonth}/${savedCard.expiryYear}`;
          const cardToken = await createCardToken(savedCard.cardNumber, expiryString, cvv);
          token = cardToken.id;
          paymentMethodId = cardToken.payment_method_id;
          docType = savedCard.docType;
          docNumber = savedCard.docNumber;
          cardEmail = savedCard.email;
        } catch (err) {
          console.error('Error de tokenización de tarjeta guardada para recarga:', err);
          showProcessing('No se realizó el pago.', err.message || 'Error al validar tarjeta guardada.', 100, false);
          return;
        }
      } else {
        // Nueva Tarjeta
        const cardNumber = document.getElementById('recharge-card-num').value.trim();
        const cardExpiry = document.getElementById('recharge-card-expiry').value.trim();
        const cardCvv = document.getElementById('recharge-card-cvv').value.trim();

        if (!cardNumber || !cardExpiry || !cardCvv) {
          showToast('Por favor, ingresa todos los campos de tu tarjeta.', 'warning');
          return;
        }

        try {
          showProcessing('Procesando pago...', 'Validando tarjeta de forma segura con Mercado Pago...', 20);
          const cardToken = await createCardToken(cardNumber, cardExpiry, cardCvv);
          token = cardToken.id;
          paymentMethodId = cardToken.payment_method_id;
        } catch (err) {
          console.error('Error de tokenización:', err);
          showProcessing('No se realizó el pago.', err.message || 'Error al validar tarjeta en Mercado Pago.', 100, false);
          return;
        }
      }

      try {
        showProcessing('Procesando pago...', 'Por favor no cierres la aplicación. Estamos validando la transacción de forma segura...', 50);

        // Generar Idempotency Key único para recargas
        const idempotencyKey = 'rec-idemp-' + Date.now() + '-' + Math.random().toString(36).substr(2, 9);

        const payRes = await fetch(`${BACKEND_URL}/api/process_payment`, {
          method: 'POST',
          headers: { 
            'Content-Type': 'application/json',
            'X-Idempotency-Key': idempotencyKey
          },
          body: JSON.stringify({
            amount: amountVal,
            id_usuario: currentUser ? currentUser.email : cardEmail,
            ticket: 'RECARGA',
            vehicle: 'Billetera',
            placas: 'RECARGA',
            cajon: 'BILLETERA',
            idempotencyKey: idempotencyKey,
            mercadoPagoData: {
              token: token,
              payment_method_id: paymentMethodId,
              installments: 1,
              payer: (isSavedCard && docNumber && docNumber.trim().length >= 10) ? {
                email: cardEmail,
                identification: { type: docType, number: docNumber.trim() }
              } : {
                email: cardEmail
              }
            }
          })
        });

        if (!payRes.ok) {
          const errText = await payRes.text();
          throw new Error(errText || 'Fallo en la comunicación con el servidor.');
        }

        const payData = await payRes.json();
        
        if (payData.status === 'approved') {
          showProcessing('Pago realizado correctamente.', 'Tu transacción fue procesada correctamente.', 100);
          
          // Actualizar Firestore
          if (db && currentUser) {
            const userRef = db.collection('users').doc(currentUser.id);
            const userDoc = await userRef.get();
            if (userDoc.exists) {
              const newBalance = Number(userDoc.data().balance || 0) + amountVal;
              const newPoints = Number(userDoc.data().points || 0) + Math.floor(amountVal * 0.1);
              await userRef.update({ balance: newBalance, points: newPoints });
            }
          }
          
          // Actualizar LocalDB
          const user = ParkingDB.find('users', u => u.id === currentUser.id);
          if (user) {
            const nuevoSaldo = user.balance + amountVal;
            ParkingDB.update('users', user.id, { balance: nuevoSaldo });
            
            ParkingDB.insert('wallet_transactions', {
              userId: user.id,
              date: new Date().toISOString(),
              concept: 'Recarga de Saldo Real',
              method: paymentMethodId.toUpperCase(),
              amount: amountVal
            });
            
            currentUser.balance = nuevoSaldo;
            sessionStorage.setItem('current_user', JSON.stringify(currentUser));
          }

          setTimeout(() => {
            hideProcessing();
            rechargeModal.style.display = 'none';
            refreshWalletUI();
            showToast(`Se acreditaron $${amountVal.toFixed(2)} a tu Billetera.`, 'success');
          }, 1500);
        } else {
          // Mapear los errores específicos
          let failMessage = 'Tarjeta rechazada.';
          if (payData.status_detail === 'cc_rejected_bad_filled_card_number') failMessage = 'Número de tarjeta incorrecto.';
          else if (payData.status_detail === 'cc_rejected_bad_filled_date') failMessage = 'Fecha de expiración incorrecta.';
          else if (payData.status_detail === 'cc_rejected_bad_filled_other') failMessage = 'CVV o número de tarjeta incorrecto.';
          else if (payData.status_detail === 'cc_rejected_bad_filled_security_code') failMessage = 'CVV incorrecto.';
          else if (payData.status_detail === 'cc_rejected_blacklist') failMessage = 'Tarjeta en lista negra. Por favor usa otro medio.';
          else if (payData.status_detail === 'cc_rejected_call_for_authorize') failMessage = 'Llamar al banco emisor para autorizar el cobro.';
          else if (payData.status_detail === 'cc_rejected_card_disabled') failMessage = 'Tarjeta inactiva o desactivada.';
          else if (payData.status_detail === 'cc_rejected_card_error') failMessage = 'Error interno en la tarjeta.';
          else if (payData.status_detail === 'cc_rejected_duplicated_payment') failMessage = 'Pago duplicado detectado.';
          else if (payData.status_detail === 'cc_rejected_high_risk') failMessage = 'Pago rechazado por seguridad (alto riesgo).';
          else if (payData.status_detail === 'cc_rejected_insufficient_amount') failMessage = 'Fondos insuficientes.';
          else if (payData.status_detail === 'cc_rejected_invalid_installments') failMessage = 'Número de cuotas inválido.';
          else if (payData.status_detail === 'cc_rejected_max_attempts') failMessage = 'Superó el límite de intentos de cobro.';
          else if (payData.status_detail === 'cc_rejected_other_reason') failMessage = 'Rechazo general del banco emisor.';

          showProcessing('No se realizó el pago.', failMessage, 100, false);
        }
      } catch (err) {
        console.error('Error en proceso de recarga:', err);
        showProcessing('No se realizó el pago.', err.message || 'Error interno del servidor.', 100, false);
      }
    } else {
      // Simulación de SPEI / OXXO
      const user = ParkingDB.find('users', u => u.id === currentUser.id);
      if (user) {
        const nuevoSaldo = user.balance + amountVal;
        ParkingDB.update('users', user.id, { balance: nuevoSaldo });
        
        ParkingDB.insert('wallet_transactions', {
          userId: user.id,
          date: new Date().toISOString(),
          concept: `Recarga de Saldo (Simulada ${method})`,
          method: method,
          amount: amountVal
        });

        showToast(`Recarga procesada. Se acreditaron $${amountVal.toFixed(2)} a tu Billetera.`);
        rechargeModal.style.display = 'none';
        refreshWalletUI();
      }
    }
  });

  /* ==========================================================================
     9. SISTEMA DE RECOMPENSAS (CANJE DE CUPONES POR PUNTOS)
     ========================================================================== */
  function refreshRewardsUI() {
    if (!currentUser) return;
    const user = ParkingDB.find('users', u => u.id === currentUser.id);
    if (!user) return;

    // Barra de nivel del panel
    document.getElementById('rewards-level-badge').innerText = user.level;
    document.getElementById('rewards-points-display').innerText = `${user.points} Puntos`;
    document.getElementById('rewards-points-current').innerText = user.points;

    let currentLvl = levels[0], nextLvl = levels[1];
    for (let i = 0; i < levels.length; i++) {
      if (user.points >= levels[i].req) {
        currentLvl = levels[i];
        nextLvl = levels[i + 1] || levels[i];
      }
    }

    document.getElementById('rewards-next-level').innerText = nextLvl.level;
    document.getElementById('rewards-points-needed').innerText = nextLvl.req;

    let progress = 100;
    if (nextLvl.level !== currentLvl.level) {
      progress = ((user.points - currentLvl.req) / (nextLvl.req - currentLvl.req)) * 100;
    }
    document.getElementById('rewards-progress-fill').style.width = `${progress}%`;

    // Renderizar cupones de premios
    const couponsContainer = document.getElementById('coupons-list-container');
    couponsContainer.innerHTML = '';
    const coupons = ParkingDB.getTable('coupons');

    coupons.forEach(c => {
      const card = document.createElement('div');
      card.className = 'coupon-card';
      
      const isAffordable = user.points >= c.pointsCost;

      card.innerHTML = `
        <div class="coupon-info">
          <h5>${c.name}</h5>
          <p><i class="fas fa-gem" style="color:#10b981;"></i> Costo: <strong>${c.pointsCost} Puntos</strong></p>
        </div>
        <button class="btn-coupon-redeem btn-redeem-coupon ${c.redeemed ? 'redeemed' : ''}" data-id="${c.id}" ${c.redeemed || !isAffordable ? 'disabled':''}>
          ${c.redeemed ? 'Canjeado' : `Canjear (${c.pointsCost} pts)`}
        </button>
      `;

      couponsContainer.appendChild(card);
    });

    // Eventos canjes
    document.querySelectorAll('.btn-redeem-coupon').forEach(btn => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.id;
        const coupon = ParkingDB.find('coupons', cp => cp.id === id);
        
        if (coupon && user.points >= coupon.pointsCost) {
          const nuevosPuntos = user.points - coupon.pointsCost;
          ParkingDB.update('users', user.id, { points: nuevosPuntos });
          ParkingDB.update('coupons', id, { redeemed: true });
          
          showToast(`¡Cupón canjeado con éxito! Código: ${coupon.code}`);
          refreshRewardsUI();
          updateLevelUI();
        }
      });
    });
  }

  /* ==========================================================================
     10. AYUDA Y SOPORTE (BOTÓN DE PÁNICO Y ENVÍO DE UBICACIÓN AL ADMIN)
     ========================================================================== */
  const btnEmergencyPanic = document.getElementById('btn-emergency-panic');
  btnEmergencyPanic.addEventListener('click', () => {
    if (!currentUser) return;

    let spotId = 'Ninguno';
    let floorNum = currentFloor;

    if (activeTicket) {
      spotId = activeTicket.spotId;
      const fm = spotId.match(/^P(\d)-/);
      if (fm) floorNum = fm[1];
    }

    // Registrar la alerta en la base de datos de soporte
    const alertItem = ParkingDB.insert('support_alerts', {
      userId: currentUser.id,
      name: `${currentUser.name} ${currentUser.paternal}`,
      email: currentUser.email,
      phone: currentUser.phone,
      floor: floorNum,
      spotId: spotId,
      status: 'Activa'
    });

    showToast('¡ALERTA DE EMERGENCIA ENVIADA! Un oficial va en camino a tu ubicación.', 'warning');

    // Registrar en auditoría
    ParkingDB.insert('accessHistory', {
      ticketId: alertItem.id,
      type: 'ALERTA DE EMERGENCIA',
      spotId: spotId
    });
  });

  /* ==========================================================================
     11. PANEL DEL ADMINISTRADOR (KPI, EDICIÓN Y GESTIÓN)
     ========================================================================== */
  const btnEditorAddSpot = document.getElementById('btn-editor-add-spot');
  const btnEditorSave = document.getElementById('btn-editor-save');
  const btnEditorDelete = document.getElementById('btn-editor-delete');

  const editorSelectedForm = document.getElementById('editor-selected-form');
  const editorNoSelected = document.getElementById('editor-no-selected');
  let selectedEditorSpotId = null;

  // Renderizar mapa visual interactivo y editable (con soporte de arrastrar y soltar)
  function generateEditorMapGrid() {
    const blocksContainer = document.getElementById('editor-map-grid-blocks');
    if (!blocksContainer) return;

    blocksContainer.innerHTML = '';
    const spots = ParkingDB.filter('spots', s => s.floor === currentFloor);

    spots.forEach(s => {
      const el = document.createElement('div');
      el.className = `map-block editor-spot-block`;
      el.id = `editor-map-block-${s.id}`;
      el.style.left = `${s.x}px`;
      el.style.top = `${s.y}px`;
      el.style.width = `${s.width}px`;
      el.style.height = `${s.height}px`;
      el.style.cursor = 'move';
      el.innerText = s.id.substring(3);

      // Cargar estilo según tipo
      if (s.type === 'Fuera de Servicio') el.classList.add('maintenance');
      else if (s.type === 'Discapacidad') el.classList.add('handicapped');
      else el.classList.add('available');

      if (selectedEditorSpotId === s.id) {
        el.classList.add('selected-in-editor');
      }

      // Soporte para arrastrar y soltar en tiempo real
      let isDragging = false;
      let startX = 0, startY = 0;
      let initialLeft = s.x, initialTop = s.y;

      const onMouseMove = (e) => {
        if (!isDragging) return;
        const dx = e.clientX - startX;
        const dy = e.clientY - startY;

        // Alinear a cuadrícula de 5px (Snapping)
        const snap = 5;
        let newX = Math.round((initialLeft + dx) / snap) * snap;
        let newY = Math.round((initialTop + dy) / snap) * snap;

        // Limites del área de scroll
        newX = Math.max(0, Math.min(760, newX));
        newY = Math.max(0, Math.min(500, newY));

        el.style.left = `${newX}px`;
        el.style.top = `${newY}px`;

        document.getElementById('edit-spot-x').value = newX;
        document.getElementById('edit-spot-y').value = newY;
      };

      const onMouseUp = () => {
        if (!isDragging) return;
        isDragging = false;

        const finalX = parseInt(document.getElementById('edit-spot-x').value);
        const finalY = parseInt(document.getElementById('edit-spot-y').value);

        // Guardar la nueva posición en la DB
        const spot = ParkingDB.find('spots', sp => sp.id === s.id);
        if (spot) {
          ParkingDB.update('spots', spot.id, { x: finalX, y: finalY });
          s.x = finalX;
          s.y = finalY;
          mapGenerated = false; // Forzar regeneración del croquis principal
        }

        window.removeEventListener('mousemove', onMouseMove);
        window.removeEventListener('mouseup', onMouseUp);
      };

      el.addEventListener('mousedown', (e) => {
        selectedEditorSpotId = s.id;

        // Cargar datos en el formulario del panel lateral del editor
        document.getElementById('edit-spot-name').value = s.id;
        document.getElementById('edit-spot-type').value = s.type;
        document.getElementById('edit-spot-x').value = s.x;
        document.getElementById('edit-spot-y').value = s.y;
        document.getElementById('edit-spot-w').value = s.width;
        document.getElementById('edit-spot-h').value = s.height;

        editorNoSelected.style.display = 'none';
        editorSelectedForm.style.display = 'block';

        // Re-generar editor para reflejar borde dorado de selección
        document.querySelectorAll('.editor-spot-block').forEach(b => b.classList.remove('selected-in-editor'));
        el.classList.add('selected-in-editor');

        isDragging = true;
        startX = e.clientX;
        startY = e.clientY;
        initialLeft = s.x;
        initialTop = s.y;

        e.preventDefault();
        
        window.addEventListener('mousemove', onMouseMove);
        window.addEventListener('mouseup', onMouseUp);
      });

      // Clic sencillo de selección alternativa (para móviles o clics sin arrastre)
      el.addEventListener('click', (e) => {
        if (e.defaultPrevented) return;
        selectedEditorSpotId = s.id;
        document.getElementById('edit-spot-name').value = s.id;
        document.getElementById('edit-spot-type').value = s.type;
        document.getElementById('edit-spot-x').value = s.x;
        document.getElementById('edit-spot-y').value = s.y;
        document.getElementById('edit-spot-w').value = s.width;
        document.getElementById('edit-spot-h').value = s.height;

        editorNoSelected.style.display = 'none';
        editorSelectedForm.style.display = 'block';
        document.querySelectorAll('.editor-spot-block').forEach(b => b.classList.remove('selected-in-editor'));
        el.classList.add('selected-in-editor');
      });

      blocksContainer.appendChild(el);
    });
  }

  // Guardar cambios sobre un cajón del editor
  btnEditorSave.addEventListener('click', () => {
    if (!selectedEditorSpotId) return;

    const newId = document.getElementById('edit-spot-name').value.trim();
    const type = document.getElementById('edit-spot-type').value;
    const x = parseInt(document.getElementById('edit-spot-x').value);
    const y = parseInt(document.getElementById('edit-spot-y').value);
    const w = parseInt(document.getElementById('edit-spot-w').value);
    const h = parseInt(document.getElementById('edit-spot-h').value);

    const spot = ParkingDB.find('spots', s => s.id === selectedEditorSpotId);

    if (spot) {
      ParkingDB.update('spots', spot.id, {
        id: newId, // Actualizar nombre identificador
        type,
        x, y,
        width: w,
        height: h
      });

      showToast('Cajón de estacionamiento actualizado correctamente.');
      selectedEditorSpotId = newId;

      // Actualizar croquis
      mapGenerated = false;
      initSectorsGrid();
      generateEditorMapGrid();
    }
  });

  // Eliminar cajón del editor
  btnEditorDelete.addEventListener('click', () => {
    if (!selectedEditorSpotId) return;

    const confirmDel = confirm(`¿Estás seguro de que deseas eliminar permanentemente el cajón ${selectedEditorSpotId}?`);
    if (!confirmDel) return;

    const spot = ParkingDB.find('spots', s => s.id === selectedEditorSpotId);
    if (spot) {
      ParkingDB.delete('spots', spot.id);
      showToast('Cajón de estacionamiento eliminado permanentemente', 'warning');
      selectedEditorSpotId = null;

      editorSelectedForm.style.display = 'none';
      editorNoSelected.style.display = 'block';

      mapGenerated = false;
      initSectorsGrid();
      generateEditorMapGrid();
    }
  });

  // Agregar cajón nuevo al editor
  btnEditorAddSpot.addEventListener('click', () => {
    const randId = `P${currentFloor}-N-${Math.floor(10 + Math.random() * 90)}`;
    
    // Crear el cajón en la DB
    ParkingDB.insert('spots', {
      id: randId,
      floor: currentFloor,
      section: 'N',
      index: 99,
      x: 100,
      y: 100,
      width: 30,
      height: 38,
      type: 'Disponible'
    });

    showToast('Nuevo cajón insertado en X=100 Y=100. Edita sus coordenadas.');
    selectedEditorSpotId = randId;

    document.getElementById('edit-spot-name').value = randId;
    document.getElementById('edit-spot-type').value = 'Disponible';
    document.getElementById('edit-spot-x').value = 100;
    document.getElementById('edit-spot-y').value = 100;
    document.getElementById('edit-spot-w').value = 30;
    document.getElementById('edit-spot-h').value = 38;

    editorNoSelected.style.display = 'none';
    editorSelectedForm.style.display = 'block';

    mapGenerated = false;
    initSectorsGrid();
    generateEditorMapGrid();
  });

  // Tablas del Administrador
  function refreshAdminTables() {
    // 1. Cargar Usuarios
    const usersBody = document.getElementById('admin-users-table-body');
    if (usersBody) {
      usersBody.innerHTML = '';
      const list = ParkingDB.getTable('users');
      list.forEach(u => {
        const row = document.createElement('tr');
        row.innerHTML = `
          <td><strong>${u.name} ${u.paternal || ''}</strong></td>
          <td>${u.email}</td>
          <td>${u.phone || 'N/A'}</td>
          <td><span class="plate-tag" style="background:${u.role === 'admin' ? '#ef4444':'#10b981'}; color:white;">${u.role.toUpperCase()}</span></td>
          <td>Nivel ${u.level} (${u.points} XP)</td>
          <td>
            <button class="btn-change-photo btn-change-role" data-id="${u.id}" style="padding:4px 8px; font-size:0.75rem;"><i class="fas fa-user-tag"></i> Cambiar Rol</button>
          </td>
        `;
        usersBody.appendChild(row);
      });

      // Listener de cambio de rol
      document.querySelectorAll('.btn-change-role').forEach(btn => {
        btn.addEventListener('click', () => {
          const id = btn.dataset.id;
          const user = ParkingDB.find('users', us => us.id === id);
          if (user) {
            const nuevoRol = user.role === 'admin' ? 'user' : 'admin';
            ParkingDB.update('users', user.id, { role: nuevoRol });
            showToast(`Rol de ${user.name} modificado a ${nuevoRol}`);
            refreshAdminTables();
          }
        });
      });
    }

    // 2. Cargar Reservaciones Activas
    const resBody = document.getElementById('admin-reservations-table-body');
    if (resBody) {
      resBody.innerHTML = '';
      const reservations = ParkingDB.getTable('reservations');
      if (reservations.length === 0) {
        resBody.innerHTML = '<tr><td colspan="5" style="text-align:center;">No hay reservas registradas.</td></tr>';
      } else {
        reservations.reverse().forEach(r => {
          const row = document.createElement('tr');
          row.innerHTML = `
            <td><strong>${r.username}</strong></td>
            <td><strong>${r.spotId}</strong></td>
            <td>${new Date(r.startTime).toLocaleTimeString()}</td>
            <td><span class="plate-tag" style="background:#f59e0b; color:black;">${r.status}</span></td>
            <td>${r.status === 'Activa' ? `${r.remainingSeconds}s` : '--'}</td>
          `;
          resBody.appendChild(row);
        });
      }
    }

    // 3. Cargar Auditoría de Pagos
    const payBody = document.getElementById('admin-payments-table-body');
    if (payBody) {
      payBody.innerHTML = '';
      const payments = ParkingDB.getTable('payments');
      if (payments.length === 0) {
        payBody.innerHTML = '<tr><td colspan="5" style="text-align:center;">Ningún pago registrado aún.</td></tr>';
      } else {
        payments.reverse().forEach(p => {
          const row = document.createElement('tr');
          const tkt = ParkingDB.find('tickets', t => t.id === p.ticketId);
          row.innerHTML = `
            <td>TX-${p.id.toUpperCase()}</td>
            <td><strong style="font-family:monospace;">${tkt ? tkt.code : 'EXPIRED'}</strong></td>
            <td><span class="plate-tag">${p.metodoPago}</span></td>
            <td>${new Date(p.timestamp).toLocaleString()}</td>
            <td style="font-weight:700; color:#10b981;">$${p.monto.toFixed(2)}</td>
          `;
          payBody.appendChild(row);
        });
      }
    }

    // Mostrar Banner de Alerta de Emergencia activa en el Panel Admin
    const activeAlerts = ParkingDB.filter('support_alerts', a => a.status === 'Activa');
    const existingBanner = document.getElementById('admin-panic-alert-banner');
    if (existingBanner) existingBanner.remove();

    if (activeAlerts.length > 0) {
      const banner = document.createElement('div');
      banner.id = 'admin-panic-alert-banner';
      banner.style.cssText = `
        background: #ef4444;
        color: white;
        padding: 1rem;
        border-radius: 8px;
        margin-bottom: 2rem;
        font-weight: bold;
        display: flex;
        justify-content: space-between;
        align-items: center;
        animation: blink 1.5s infinite;
      `;
      
      const lastAlert = activeAlerts[activeAlerts.length - 1];
      banner.innerHTML = `
        <div>
          <i class="fas fa-exclamation-triangle"></i> ¡EMERGENCIA ACTIVA! Conductor ${lastAlert.name} solicita apoyo en el Cajón ${lastAlert.spotId} (Piso ${lastAlert.floor}). Tel: ${lastAlert.phone}
        </div>
        <button id="btn-resolve-panic" style="background:white; color:#ef4444; border:none; padding:0.4rem 0.8rem; border-radius:6px; font-weight:800; cursor:pointer;">Atendido</button>
      `;

      const dashArea = document.querySelector('#admin-view-container .admin-header');
      if (dashArea) dashArea.after(banner);

      document.getElementById('btn-resolve-panic').addEventListener('click', () => {
        activeAlerts.forEach(al => {
          ParkingDB.update('support_alerts', al.id, { status: 'Atendido' });
        });
        showToast('Alertas marcadas como atendidas.');
        refreshAdminTables();
      });
    }
  }

  /* ==========================================================================
     12. NAVEGACIÓN GENERAL ENTRE VISTAS Y REDIRECCIÓN DE ROLES
     ========================================================================== */
  const listView = document.getElementById('list-view-container');
  const visualMap = document.getElementById('visual-map-container');
  const activityView = document.getElementById('activity-view-container');
  const ticketsView = document.getElementById('tickets-view-container');
  const adminView = document.getElementById('admin-view-container');
  const dashboardHeader = document.getElementById('dashboard-header');
  const floorSelector = document.getElementById('floor-selector-container');

  const vehiclesView = document.getElementById('vehicles-view-container');
  const walletView = document.getElementById('wallet-view-container');
  const rewardsView = document.getElementById('rewards-view-container');
  const policiesView = document.getElementById('policies-view-container');
  const supportView = document.getElementById('support-view-container');
  const adminEditorView = document.getElementById('admin-editor-container');
  const adminUsersView = document.getElementById('admin-users-container');
  const adminReservationsView = document.getElementById('admin-reservations-container');
  const adminPaymentsView = document.getElementById('admin-payments-container');

  let currentView = 'list';

  // Cambiar contenedores visibles
  function switchToView(viewName) {
    currentView = viewName;

    // Ocultar todas las vistas
    listView.style.display = 'none';
    visualMap.style.display = 'none';
    activityView.style.display = 'none';
    ticketsView.style.display = 'none';
    adminView.style.display = 'none';
    dashboardHeader.style.display = 'none';
    floorSelector.style.display = 'none';

    vehiclesView.style.display = 'none';
    walletView.style.display = 'none';
    rewardsView.style.display = 'none';
    policiesView.style.display = 'none';
    supportView.style.display = 'none';
    adminEditorView.style.display = 'none';
    adminUsersView.style.display = 'none';
    adminReservationsView.style.display = 'none';
    adminPaymentsView.style.display = 'none';

    // Desmarcar elementos activos del sidebar
    document.querySelectorAll('.sidebar-nav li').forEach(li => li.classList.remove('active'));

    // Mostrar contenedor según ID
    switch(viewName) {
      case 'list':
        listView.style.display = 'grid';
        dashboardHeader.style.display = 'block';
        floorSelector.style.display = 'flex';
        document.getElementById('nav-sector-status').classList.add('active');
        initSectorsGrid();
        stopGeolocation();
        break;
      case 'map':
        visualMap.style.display = 'block';
        dashboardHeader.style.display = 'block';
        floorSelector.style.display = 'flex';
        generateMapGrid();
        startGeolocation();
        break;
      case 'tickets':
        ticketsView.style.display = 'block';
        document.getElementById('nav-tickets').classList.add('active');
        populateSimSpotDropdown();
        refreshActiveTicketUI();
        refreshTicketsHistoryTable();
        stopGeolocation();
        break;
      case 'activity':
        activityView.style.display = 'block';
        document.getElementById('nav-mi-actividad').classList.add('active');
        renderHistoryTable();
        stopGeolocation();
        break;
      case 'vehicles':
        vehiclesView.style.display = 'block';
        document.getElementById('nav-vehicles').classList.add('active');
        refreshVehiclesUI();
        stopGeolocation();
        break;
      case 'wallet':
        walletView.style.display = 'block';
        document.getElementById('nav-wallet').classList.add('active');
        refreshWalletUI();
        stopGeolocation();
        break;
      case 'rewards':
        rewardsView.style.display = 'block';
        document.getElementById('nav-rewards').classList.add('active');
        refreshRewardsUI();
        stopGeolocation();
        break;
      case 'policies':
        policiesView.style.display = 'block';
        document.getElementById('nav-policies').classList.add('active');
        stopGeolocation();
        break;
      case 'support':
        supportView.style.display = 'block';
        document.getElementById('nav-support').classList.add('active');
        stopGeolocation();
        break;
      
      // Vistas de Administrador
      case 'admin-editor':
        adminEditorView.style.display = 'block';
        floorSelector.style.display = 'flex';
        document.getElementById('nav-admin-editor').classList.add('active');
        generateEditorMapGrid();
        stopGeolocation();
        break;
      case 'admin-users':
        adminUsersView.style.display = 'block';
        document.getElementById('nav-admin-users').classList.add('active');
        refreshAdminTables();
        stopGeolocation();
        break;
      case 'admin-reservations':
        adminReservationsView.style.display = 'block';
        document.getElementById('nav-admin-reservations').classList.add('active');
        refreshAdminTables();
        stopGeolocation();
        break;
      case 'admin-payments':
        adminPaymentsView.style.display = 'block';
        document.getElementById('nav-admin-payments').classList.add('active');
        refreshAdminTables();
        stopGeolocation();
        break;
      case 'admin-stats':
        adminView.style.display = 'block';
        document.getElementById('nav-admin-stats').classList.add('active');
        loadAdminDashboard();
        stopGeolocation();
        break;
    }
  }

  // Clics de Navegación Sidebar Cliente
  document.getElementById('nav-sector-status').addEventListener('click', () => switchToView('list'));
  document.getElementById('nav-tickets').addEventListener('click', () => switchToView('tickets'));
  document.getElementById('nav-mi-actividad').addEventListener('click', () => switchToView('activity'));
  document.getElementById('nav-vehicles').addEventListener('click', () => switchToView('vehicles'));
  document.getElementById('nav-wallet').addEventListener('click', () => switchToView('wallet'));
  document.getElementById('nav-rewards').addEventListener('click', () => switchToView('rewards'));
  document.getElementById('nav-policies').addEventListener('click', () => switchToView('policies'));
  document.getElementById('nav-support').addEventListener('click', () => switchToView('support'));

  // Clics de Navegación Sidebar Administrador
  document.getElementById('nav-admin-editor').addEventListener('click', () => switchToView('admin-editor'));
  document.getElementById('nav-admin-users').addEventListener('click', () => switchToView('admin-users'));
  document.getElementById('nav-admin-reservations').addEventListener('click', () => switchToView('admin-reservations'));
  document.getElementById('nav-admin-payments').addEventListener('click', () => switchToView('admin-payments'));
  document.getElementById('nav-admin-stats').addEventListener('click', () => switchToView('admin-stats'));

  // Botón flotante verde de Mapa
  const btnToggleMap = document.getElementById('btn-toggle-map');
  btnToggleMap.addEventListener('click', () => {
    if (currentView !== 'map') switchToView('map');
    else switchToView('list');
  });

  // Selector de Piso (Tabs superiores)
  document.querySelectorAll('.floor-tab').forEach(tab => {
    tab.addEventListener('click', function() {
      document.querySelectorAll('.floor-tab').forEach(t => t.classList.remove('active'));
      currentFloor = parseInt(this.dataset.floor);

      // Activar tabs correspondientes
      document.querySelectorAll(`.floor-tab[data-floor="${currentFloor}"]`).forEach(t => t.classList.add('active'));

      // Título cabecera
      const mapTitle = document.getElementById('map-floor-title');
      const mapSubtitle = document.getElementById('map-floor-subtitle');
      if (mapTitle) mapTitle.innerText = `NORTH WING DECK - PISO ${currentFloor}`;
      if (mapSubtitle) mapSubtitle.innerText = `LEVEL 0${currentFloor} • ALTA DENSIDAD`;

      showToast(`Visualizando Piso ${currentFloor}`);

      // Actualizar grids
      initSectorsGrid();
      if (currentView === 'map') {
        mapGenerated = false;
        generateMapGrid();
      } else if (currentView === 'admin-editor') {
        generateEditorMapGrid();
      }
    });
  });

  // Botón de Perfil de Cabecera
  document.getElementById('btn-user-modal').addEventListener('click', () => {
    const userModal = document.getElementById('user-profile-modal');
    if (!currentUser) return;

    // Cargar apellidos y teléfono del localStorage fresco
    const user = ParkingDB.find('users', u => u.id === currentUser.id);
    if (user) {
      document.getElementById('input-edit-name').value = user.name;
      document.getElementById('input-edit-paternal').value = user.paternal || '';
      document.getElementById('input-edit-maternal').value = user.maternal || '';
      document.getElementById('input-edit-phone').value = user.phone || '';
      document.getElementById('input-edit-email').value = user.email;
    }
    userModal.style.display = 'flex';
  });

  document.getElementById('btn-close-modal').addEventListener('click', () => {
    document.getElementById('user-profile-modal').style.display = 'none';
  });

  // Guardar datos del Perfil
  document.getElementById('btn-save-profile').addEventListener('click', () => {
    if (!currentUser) return;

    const name = document.getElementById('input-edit-name').value.trim();
    const paternal = document.getElementById('input-edit-paternal').value.trim();
    const maternal = document.getElementById('input-edit-maternal').value.trim();
    const phone = document.getElementById('input-edit-phone').value.trim();
    const email = document.getElementById('input-edit-email').value.trim();

    if (!name || !email) {
      showToast('Nombre y correo son obligatorios', 'warning');
      return;
    }

    ParkingDB.update('users', currentUser.id, {
      name, paternal, maternal, phone, email
    });

    // Actualizar sesión actual
    currentUser = ParkingDB.find('users', u => u.id === currentUser.id);
    sessionStorage.setItem('current_user', JSON.stringify(currentUser));

    setupSessionUI();
    document.getElementById('user-profile-modal').style.display = 'none';
    showToast('Perfil actualizado correctamente');
  });

  // Lógica para simular cambio de foto en el perfil
  document.getElementById('btn-change-photo').addEventListener('click', () => {
    const newPhotoUrl = prompt('Ingresa la URL ficticia de tu foto de perfil:', 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?auto=format&fit=crop&q=80&w=200');
    if (newPhotoUrl) {
      ParkingDB.update('users', currentUser.id, { avatar: newPhotoUrl });
      const avatarEl = document.querySelector('.user-profile-card .avatar');
      if (avatarEl) {
        avatarEl.innerHTML = `<img src="${newPhotoUrl}" style="width:100%; height:100%; border-radius:50%; object-fit:cover;">`;
      }
      document.getElementById('modal-avatar-preview').innerHTML = `<img src="${newPhotoUrl}" style="width:100%; height:100%; border-radius:50%; object-fit:cover;">`;
      showToast('Foto de perfil actualizada correctamente');
    }
  });

  /* ==========================================================================
     13. TICKETS DIGITALES, CONTADORES Y TIMERS DE ACCESO
     ========================================================================== */
  const reservePlate = document.getElementById('reserve-vehicle-plate');
  const reserveModel = document.getElementById('reserve-vehicle-model');
  const reserveColor = document.getElementById('reserve-vehicle-color');
  const reserveUserName = document.getElementById('reserve-user-name');
  const reserveDuration = document.getElementById('reserve-duration');
  const reservationModal = document.getElementById('reservation-modal');

  // Escuchar cambios en selector de duración para hora de llegada específica
  if (reserveDuration) {
    reserveDuration.addEventListener('change', () => {
      const timeGroup = document.getElementById('reserve-time-group');
      if (timeGroup) {
        timeGroup.style.display = reserveDuration.value === 'custom_time' ? 'block' : 'none';
      }
    });
  }

  // Renderizar selector de autos guardados
  const renderSavedVehiclesSelector = () => {
    const container = document.getElementById('saved-vehicles-selector-container');
    if (!container) return;
    container.innerHTML = '';

    const vehicles = ParkingDB.filter('vehicles', v => v.userId === currentUser.id);
    
    // Botón para Nuevo Auto
    const btnNew = document.createElement('button');
    btnNew.className = 'btn-action-car';
    btnNew.style.background = '#4b5563';
    btnNew.style.margin = '0';
    btnNew.style.fontSize = '0.75rem';
    btnNew.style.padding = '0.4rem 0.8rem';
    btnNew.style.border = 'none';
    btnNew.style.borderRadius = '4px';
    btnNew.style.color = 'white';
    btnNew.style.cursor = 'pointer';
    btnNew.innerHTML = `<i class="fas fa-plus"></i> Nuevo Auto`;
    btnNew.onclick = (e) => {
      e.preventDefault();
      const nickInput = document.getElementById('reserve-vehicle-nickname');
      if (nickInput) nickInput.value = '';
      reservePlate.value = '';
      reserveModel.value = '';
      reserveColor.value = '';
      showToast('Campos de coche vacíos para agregar nuevo', 'info');
    };
    container.appendChild(btnNew);

    // Botones para cada vehículo guardado
    vehicles.forEach(v => {
      const btn = document.createElement('button');
      btn.className = 'btn-action-car';
      btn.style.background = 'var(--primary-color)';
      btn.style.margin = '0';
      btn.style.fontSize = '0.75rem';
      btn.style.padding = '0.4rem 0.8rem';
      btn.style.border = 'none';
      btn.style.borderRadius = '4px';
      btn.style.color = 'white';
      btn.style.cursor = 'pointer';
      
      const nicknameDisplay = v.nickname || `${v.brand} ${v.model}`;
      btn.innerHTML = `<i class="fas fa-car"></i> ${nicknameDisplay}`;
      btn.onclick = (e) => {
        e.preventDefault();
        const nickInput = document.getElementById('reserve-vehicle-nickname');
        if (nickInput) nickInput.value = v.nickname || '';
        reservePlate.value = v.plate || '';
        reserveModel.value = `${v.brand || ''} ${v.model || ''}`.trim();
        reserveColor.value = v.color || '';
        showToast(`Cargado: ${nicknameDisplay}`, 'success');
      };
      container.appendChild(btn);
    });
  };

  // Abre el modal de reserva desde el Sidebar o Mapa
  const btnReserveSpot = document.getElementById('btn-reserve-spot');
  btnReserveSpot.addEventListener('click', () => {
    if (activeTicket) {
      showToast('Ya tienes un boleto activo en curso', 'warning');
      return;
    }
    if (!selectedSpotId) {
      showToast('Selecciona un cajón libre en el croquis', 'warning');
      return;
    }
    
    document.getElementById('reserve-spot-display').value = selectedSpotId;
    reserveUserName.value = `${currentUser.name} ${currentUser.paternal || ''}`;

    // Rellenar datos del vehículo si existe predeterminado
    const defaultVeh = ParkingDB.filter('vehicles', v => v.userId === currentUser.id).find(v => v.isDefault);
    if (defaultVeh) {
      reservePlate.value = defaultVeh.plate;
      reserveModel.value = `${defaultVeh.brand} ${defaultVeh.model}`;
      reserveColor.value = defaultVeh.color;
      const nickInput = document.getElementById('reserve-vehicle-nickname');
      if (nickInput) nickInput.value = defaultVeh.nickname || '';
    }

    renderSavedVehiclesSelector();
    reservationModal.style.display = 'flex';
  });

  // Elegir Lugar desde el Sidebar
  const btnSelectSpot = document.getElementById('btn-select-spot');
  if (btnSelectSpot) {
    btnSelectSpot.addEventListener('click', () => {
      if (activeTicket) {
        showToast('Ya tienes una reservación activa en curso', 'warning');
        return;
      }
      const spotId = `P${currentFloor}-A-01`;
      handleSpotClick(spotId);
    });
  }

  // Elegir Lugar desde el Mapa
  const btnMapSelectSpot = document.getElementById('btn-map-select-spot');
  if (btnMapSelectSpot) {
    btnMapSelectSpot.addEventListener('click', () => {
      if (activeTicket) {
        showToast('Ya tienes una reservación activa en curso', 'warning');
        return;
      }
      const spotId = `P${currentFloor}-A-01`;
      handleSpotClick(spotId);
    });
  }

  document.getElementById('btn-close-reservation-modal').addEventListener('click', () => {
    reservationModal.style.display = 'none';
  });

  // Confirmar y crear la Reservación con ticket digital
  document.getElementById('btn-confirm-reservation').addEventListener('click', () => {
    const plate = reservePlate.value.trim().toUpperCase();
    const model = reserveModel.value.trim();
    const color = reserveColor.value.trim();
    const conductor = reserveUserName.value.trim();
    const nickname = document.getElementById('reserve-vehicle-nickname').value.trim();

    if (!plate || !model || !color || !conductor) {
      showToast('Completa los campos del coche', 'warning');
      return;
    }

    // Guardar / actualizar auto en ParkingDB
    const existingVeh = ParkingDB.filter('vehicles', v => v.userId === currentUser.id).find(v => v.plate === plate);
    const vehicleData = {
      userId: currentUser.id,
      plate: plate,
      brand: model.split(' ')[0] || 'Sin marca',
      model: model.split(' ').slice(1).join(' ') || 'Modelo',
      color: color,
      owner: conductor,
      type: 'Sedán',
      nickname: nickname || model,
      isDefault: true
    };
    if (existingVeh) {
      ParkingDB.update('vehicles', existingVeh.id, vehicleData);
    } else {
      // Desmarcar otros vehículos predeterminados
      const userVehicles = ParkingDB.filter('vehicles', v => v.userId === currentUser.id);
      userVehicles.forEach(v => {
        if (v.isDefault) ParkingDB.update('vehicles', v.id, { isDefault: false });
      });
      ParkingDB.insert('vehicles', vehicleData);
    }

    // 1. Generación de Código alfanumérico único
    const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
    let codePart = '';
    for (let k = 0; k < 7; k++) codePart += chars.charAt(Math.floor(Math.random() * chars.length));
    
    const today = new Date();
    const dd = String(today.getDate()).padStart(2, '0');
    const mm = String(today.getMonth() + 1).padStart(2, '0');
    const yyyy = today.getFullYear();
    const ticketCode = codePart + dd + mm + yyyy;

    const durationVal = reserveDuration.value;
    let limit = 60; // Tolerancia de llegada
    let tarifa = 10;

    if (durationVal === "1") {
      limit = 6; // 1 min = 6 segundos reales demo
      tarifa = 5.00;
    } else if (durationVal === "10") {
      limit = 60; // 10 min = 60 segundos reales demo
      tarifa = 10.00;
    } else if (durationVal === "30") {
      limit = 180; // 30 min = 180 segundos reales demo
      tarifa = 20.00;
    } else if (durationVal === "60") {
      limit = 360; // 1 hora = 360 segundos reales demo
      tarifa = 50.00;
    } else if (durationVal === "custom_time") {
      tarifa = 60.00;
      const timeInput = document.getElementById('reserve-custom-time').value;
      if (timeInput) {
        const now = new Date();
        const [h, m] = timeInput.split(':').map(Number);
        const targetDate = new Date(now.getFullYear(), now.getMonth(), now.getDate(), h, m, 0);
        let diffMs = targetDate.getTime() - now.getTime();
        if (diffMs < 0) {
          // Si ya pasó la hora hoy, asumimos que es para mañana
          targetDate.setDate(targetDate.getDate() + 1);
          diffMs = targetDate.getTime() - now.getTime();
        }
        limit = Math.floor(diffMs / 1000);
      } else {
        limit = 300; // 5 minutos default
      }
    }

    // Comprobar saldo en billetera
    const user = ParkingDB.find('users', u => u.id === currentUser.id);
    if (user.balance < tarifa) {
      showToast('Saldo insuficiente en tu billetera digital', 'danger');
      return;
    }

    // Cobrar tarifa de reservación
    const nuevoSaldo = user.balance - tarifa;
    ParkingDB.update('users', user.id, { balance: nuevoSaldo });

    // Registrar cobro en billetera
    ParkingDB.insert('wallet_transactions', {
      userId: user.id,
      date: new Date().toISOString(),
      concept: `Reserva Cajón ${selectedSpotId.substring(3)}`,
      method: 'Billetera',
      amount: -tarifa
    });

    // Crear el boleto activo
    const newTkt = ParkingDB.insert('tickets', {
      code: ticketCode,
      spotId: selectedSpotId,
      status: 'active',
      vehicleStatus: 'Reservado',
      entryTime: new Date().toISOString(),
      exitTime: null,
      paymentMethod: 'Billetera',
      tarifa: tarifa,
      totalPaid: tarifa,
      vehiclePlate: plate,
      vehicleModel: model,
      vehicleColor: color,
      conductor: conductor,
      userId: currentUser.id, // Guardar ID de usuario
      isSimulated: false
    });

    // Insertar reservación
    ParkingDB.insert('reservations', {
      ticketId: newTkt.id,
      spotId: selectedSpotId,
      username: conductor,
      startTime: new Date().toISOString(),
      limitSeconds: limit,
      remainingSeconds: limit,
      decisionSeconds: 0,
      status: 'Activa'
    });

    // Registrar en auditoría
    ParkingDB.insert('accessHistory', {
      ticketId: newTkt.id,
      type: 'Reserva',
      spotId: selectedSpotId
    });

    activeTicket = newTkt;
    addPoints(15); // Otorgar XP

    // Limpiar variables de selección
    selectedSpotId = null;
    reservationModal.style.display = 'none';

    // Refrescar
    initSectorsGrid();
    if (mapGenerated) generateMapGrid();
    refreshActiveTicketUI();
    refreshWalletUI();

    switchToView('tickets');
    showToast(`¡Reserva creada! Boleto: ${ticketCode}`);
  });

  // Hilo principal secundario: Ticker del temporizador de tolerancia
  setInterval(() => {
    const reservations = ParkingDB.getTable('reservations');
    const tickets = ParkingDB.getTable('tickets');
    let needsUpdate = false;

    reservations.forEach(res => {
      if (res.status === 'Activa') {
        res.remainingSeconds--;
        needsUpdate = true;

        // Mandar avisos sonoros/visuales de tiempo restante
        if (res.remainingSeconds === 15) {
          showToast('Tolerancia por vencer: quedan 15 segundos', 'warning');
        } else if (res.remainingSeconds === 5) {
          showToast('Tolerancia crítica: quedan 5 segundos', 'warning');
        }

        if (res.remainingSeconds <= 0) {
          res.status = 'Expirada_Pendiente';
          res.decisionSeconds = 60; // 60 segundos de tolerancia definitiva
          
          const tIdx = tickets.findIndex(t => t.id === res.ticketId);
          if (tIdx !== -1) {
            tickets[tIdx].vehicleStatus = 'Expiración Pendiente';
          }
          showToast('¡Tiempo de llegada agotado! Cajón liberándose...', 'warning');
        }
      } else if (res.status === 'Expirada_Pendiente') {
        res.decisionSeconds--;
        needsUpdate = true;

        if (res.decisionSeconds <= 0) {
          res.status = 'Perdida';
          const tIdx = tickets.findIndex(t => t.id === res.ticketId);
          if (tIdx !== -1) {
            tickets[tIdx].status = 'expired';
            tickets[tIdx].vehicleStatus = 'Expirado';
            tickets[tIdx].exitTime = new Date().toISOString();
          }

          ParkingDB.insert('accessHistory', {
            ticketId: res.ticketId,
            type: 'Expiración',
            spotId: res.spotId
          });

          if (activeTicket && activeTicket.id === res.ticketId) {
            activeTicket = null;
          }
        }
      }
    });

    if (needsUpdate) {
      ParkingDB.saveTable('reservations', reservations);
      ParkingDB.saveTable('tickets', tickets);
      initSectorsGrid();
      if (mapGenerated) generateMapGrid();
      
      if (currentUser && currentUser.role === 'admin') {
        refreshAdminTables();
      }
    }

    // Refrescar ticket activo en pantalla de cliente
    if (activeTicket) {
      const freshTkt = ParkingDB.find('tickets', t => t.id === activeTicket.id);
      if (freshTkt) {
        activeTicket = freshTkt;
        if (activeTicket.status === 'expired' || activeTicket.status === 'paid') {
          activeTicket = null;
          refreshActiveTicketUI();
        } else {
          updateActiveTicketUIValues();
        }
      }
    }
  }, 1000);

  // Botones de fase de Expiración Pendiente
  document.getElementById('btn-reserve-again').addEventListener('click', () => {
    if (!activeTicket) return;
    const res = ParkingDB.find('reservations', r => r.ticketId === activeTicket.id);
    if (res) {
      // Validar saldo para cobro de renovación de tolerancia
      const user = ParkingDB.find('users', u => u.id === currentUser.id);
      if (user.balance < activeTicket.tarifa) {
        showToast('Saldo insuficiente para renovar reservación', 'danger');
        return;
      }

      const nuevoSaldo = user.balance - activeTicket.tarifa;
      ParkingDB.update('users', user.id, { balance: nuevoSaldo });
      
      ParkingDB.insert('wallet_transactions', {
        userId: user.id,
        date: new Date().toISOString(),
        concept: `Renovación Cajón ${activeTicket.spotId.substring(3)}`,
        method: 'Billetera',
        amount: -activeTicket.tarifa
      });

      ParkingDB.update('reservations', res.id, {
        status: 'Activa',
        remainingSeconds: res.limitSeconds,
        decisionSeconds: 0
      });

      ParkingDB.update('tickets', activeTicket.id, {
        vehicleStatus: 'Reservado'
      });

      activeTicket = ParkingDB.find('tickets', t => t.id === activeTicket.id);

      showToast('Reserva renovada con éxito.');
      initSectorsGrid();
      if (mapGenerated) generateMapGrid();
      refreshActiveTicketUI();
      refreshWalletUI();
    }
  });

  document.getElementById('btn-lose-reservation').addEventListener('click', () => {
    if (!activeTicket) return;
    const res = ParkingDB.find('reservations', r => r.ticketId === activeTicket.id);
    if (res) {
      ParkingDB.update('reservations', res.id, { status: 'Perdida' });
      ParkingDB.update('tickets', activeTicket.id, {
        status: 'expired',
        vehicleStatus: 'Expirado',
        exitTime: new Date().toISOString()
      });

      ParkingDB.insert('accessHistory', {
        ticketId: activeTicket.id,
        type: 'Expiración',
        spotId: activeTicket.spotId
      });

      showToast('Has liberado la reservación del cajón.', 'warning');
      activeTicket = null;
      
      initSectorsGrid();
      if (mapGenerated) generateMapGrid();
      refreshActiveTicketUI();
    }
  });

  // Mostrar ticket físico
  function refreshActiveTicketUI() {
    const noTicket = document.getElementById('no-active-ticket');
    const wrapper = document.getElementById('active-ticket-wrapper');

    if (!activeTicket) {
      noTicket.style.display = 'block';
      wrapper.style.display = 'none';
      return;
    }

    noTicket.style.display = 'none';
    wrapper.style.display = 'block';

    document.getElementById('ticket-alphanumeric-code').innerText = activeTicket.code;
    document.getElementById('ticket-spot-id').innerText = activeTicket.spotId;
    document.getElementById('ticket-vehicle-plate').innerText = activeTicket.vehiclePlate;
    document.getElementById('ticket-vehicle-model').innerText = activeTicket.vehicleModel;

    const entry = new Date(activeTicket.entryTime);
    document.getElementById('ticket-entry-time').innerText = entry.toLocaleTimeString();

    // Rellenar QR
    const qrImg = document.getElementById('ticket-qr-img');
    const fallback = document.getElementById('ticket-barcode-fallback');
    
    qrImg.style.display = 'block';
    fallback.style.display = 'none';
    qrImg.src = `https://api.qrserver.com/v1/create-qr-code/?size=150x150&data=${encodeURIComponent(activeTicket.code)}`;

    qrImg.onerror = () => {
      qrImg.style.display = 'none';
      fallback.style.display = 'block';
      document.getElementById('barcode-text').innerText = activeTicket.code;
    };
  }

  // Refrescar tiempo transcurrido en el ticket activo
  function updateActiveTicketUIValues() {
    if (!activeTicket) return;

    const statusBadge = document.getElementById('ticket-status-badge');
    const alertEl = document.getElementById('ticket-expiration-alert');
    const decisionEl = document.getElementById('ticket-expired-decision');
    const counterEl = document.getElementById('ticket-timer-counter');
    const priceEl = document.getElementById('ticket-price-counter');
    const timeLabelEl = document.getElementById('timer-kpi-label');

    statusBadge.innerText = activeTicket.vehicleStatus;
    
    // Ocultar/Mostrar botones de cancelación
    if (activeTicket.vehicleStatus === 'Reservado' || activeTicket.vehicleStatus === 'Expiración Pendiente') {
      btnCancelReservation.style.display = 'flex';
    } else {
      btnCancelReservation.style.display = 'none';
    }

    if (activeTicket.vehicleStatus === 'Expiración Pendiente') {
      statusBadge.style.background = '#ef4444';
      statusBadge.style.color = 'white';
      
      alertEl.style.display = 'none';
      decisionEl.style.display = 'flex';
      timeLabelEl.innerText = 'TIEMPO EXPENDIDO';

      const res = ParkingDB.find('reservations', r => r.ticketId === activeTicket.id);
      if (res) {
        document.getElementById('ticket-decision-countdown').innerText = res.decisionSeconds;
        counterEl.innerText = 'EXPIRED';
        priceEl.innerText = `$${activeTicket.tarifa.toFixed(2)}`;
      }
    } else if (activeTicket.vehicleStatus === 'Reservado') {
      statusBadge.style.background = '';
      statusBadge.style.color = '';
      
      alertEl.style.display = 'flex';
      decisionEl.style.display = 'none';
      timeLabelEl.innerText = 'TOLERANCIA DE LLEGADA';

      const res = ParkingDB.find('reservations', r => r.ticketId === activeTicket.id);
      if (res) {
        document.getElementById('ticket-expiration-countdown').innerText = res.remainingSeconds;
        const m = Math.floor(res.remainingSeconds / 60);
        const s = res.remainingSeconds % 60;
        counterEl.innerText = `00:${m < 10 ? '0':''}${m}:${s < 10 ? '0':''}${s}`;
        priceEl.innerText = `$${activeTicket.tarifa.toFixed(2)}`;
      }
    } else {
      // Estado: Estacionado
      statusBadge.style.background = '';
      statusBadge.style.color = '';
      
      alertEl.style.display = 'none';
      decisionEl.style.display = 'none';
      timeLabelEl.innerText = 'TIEMPO ACUMULADO';

      const entryTime = new Date(activeTicket.entryTime).getTime();
      const elapsedSec = Math.floor((Date.now() - entryTime) / 1000);

      const h = Math.floor(elapsedSec / 3600);
      const m = Math.floor((elapsedSec % 3600) / 60);
      const s = elapsedSec % 60;
      counterEl.innerText = `${h < 10 ? '0':''}${h}:${m < 10 ? '0':''}${m}:${s < 10 ? '0':''}${s}`;

      // Costo acumulado: Tarifa base + parquímetro (los primeros 30 min se cobra 5 pesos, luego 1 peso por minuto)
      const simulatedMinutes = elapsedSec / 6;
      let parkingMeterCost = 0;
      if (simulatedMinutes <= 30) {
        parkingMeterCost = 5.00;
      } else {
        parkingMeterCost = 5.00 + (simulatedMinutes - 30) * 1.00;
      }
      const calculatedPrice = activeTicket.tarifa + parkingMeterCost;
      priceEl.innerText = `$${calculatedPrice.toFixed(2)}`;
    }
  }

  /* ==========================================================================
     14. PASARELA DE PAGOS Y FACTURA SIMULADA
     ========================================================================== */
  const btnPayTicket = document.getElementById('btn-pay-ticket');
  const paymentModal = document.getElementById('payment-modal');
  const btnClosePayModal = document.getElementById('btn-close-payment-modal');

  const payTicketCode = document.getElementById('pay-ticket-code');
  const payTicketSpot = document.getElementById('pay-ticket-spot');
  const payTicketTime = document.getElementById('pay-ticket-time');
  const paySubtotal = document.getElementById('pay-subtotal');
  const payTax = document.getElementById('pay-tax');
  const payTotal = document.getElementById('pay-total');
  const payBtnAmount = document.getElementById('pay-btn-amount');

  const methodCard = document.getElementById('method-card');
  const methodCash = document.getElementById('method-cash');
  const cardFields = document.getElementById('card-fields-wrapper');
  const cashFields = document.getElementById('cash-fields-wrapper');
  const btnInsertCash = document.getElementById('btn-insert-cash');
  const btnSubmitPayment = document.getElementById('btn-submit-payment');
  
  // Configuración dinámica del backend (Render para producción, localhost para desarrollo)
  let BACKEND_URL = 'https://precision-park-backend2-1.onrender.com';
  
  if (typeof window !== 'undefined' && window.location.hostname) {
    if (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1') {
      BACKEND_URL = 'http://localhost:3000';
    } else if (!window.location.hostname.endsWith('.web.app') && !window.location.hostname.endsWith('.firebaseapp.com')) {
      BACKEND_URL = `http://${window.location.hostname}:3000`;
    }
  }

  // Configuración de elementos del modal de procesamiento
  const processingModal = document.getElementById('processing-payment-modal');
  const processingTitle = document.getElementById('processing-title');
  const processingDesc = document.getElementById('processing-desc');
  const processingBar = document.getElementById('processing-bar');
  const processingIconContainer = document.getElementById('processing-icon-container');
  const btnCloseProcessing = document.getElementById('btn-close-processing');

  if (btnCloseProcessing) {
    btnCloseProcessing.addEventListener('click', () => {
      if (processingModal) processingModal.style.display = 'none';
    });
  }

  function showProcessing(title, desc, progress, isSuccess = true) {
    if (!processingModal) return;
    processingModal.style.display = 'flex';
    
    if (processingTitle) processingTitle.innerText = title;
    if (processingDesc) processingDesc.innerText = desc;
    if (processingBar) {
      processingBar.style.width = progress + '%';
      processingBar.style.backgroundColor = isSuccess ? '#3b82f6' : '#ef4444';
    }
    
    if (processingIconContainer) {
      if (!isSuccess) {
        processingIconContainer.innerHTML = `<i class="fas fa-times-circle" style="font-size: 3.5rem; color: #ef4444; margin-bottom: 1.5rem; display: block;"></i>`;
      } else if (progress === 100) {
        processingIconContainer.innerHTML = `<i class="fas fa-check-circle" style="font-size: 3.5rem; color: #10b981; margin-bottom: 1.5rem; display: block;"></i>`;
      } else {
        processingIconContainer.innerHTML = `<i class="fas fa-spinner fa-spin" style="font-size: 3.5rem; color: #3b82f6; margin-bottom: 1.5rem; display: block;"></i>`;
      }
    }
    
    if (btnCloseProcessing) {
      btnCloseProcessing.style.display = isSuccess ? 'none' : 'block';
    }
  }

  function hideProcessing() {
    if (processingModal) processingModal.style.display = 'none';
  }

  // Formateadores automáticos en vivo para números de tarjeta y vencimiento
  const cardNumInput = document.getElementById('card-number');
  if (cardNumInput) {
    cardNumInput.addEventListener('input', (e) => {
      let val = e.target.value.replace(/\s+/g, '').replace(/\D/g, '');
      let formatted = '';
      for (let i = 0; i < val.length; i++) {
        if (i > 0 && i % 4 === 0) formatted += ' ';
        formatted += val[i];
      }
      e.target.value = formatted.substring(0, 19);
    });
  }

  const cardExpiryInput = document.getElementById('card-expiry');
  if (cardExpiryInput) {
    cardExpiryInput.addEventListener('input', (e) => {
      let val = e.target.value.replace(/\D/g, '');
      if (val.length >= 2) {
        e.target.value = val.substring(0, 2) + '/' + val.substring(2, 4);
      } else {
        e.target.value = val;
      }
    });
  }

  const rechargeCardNumInput = document.getElementById('recharge-card-num');
  if (rechargeCardNumInput) {
    rechargeCardNumInput.addEventListener('input', (e) => {
      let val = e.target.value.replace(/\s+/g, '').replace(/\D/g, '');
      let formatted = '';
      for (let i = 0; i < val.length; i++) {
        if (i > 0 && i % 4 === 0) formatted += ' ';
        formatted += val[i];
      }
      e.target.value = formatted.substring(0, 19);
    });
  }

  const rechargeCardExpiryInput = document.getElementById('recharge-card-expiry');
  if (rechargeCardExpiryInput) {
    rechargeCardExpiryInput.addEventListener('input', (e) => {
      let val = e.target.value.replace(/\D/g, '');
      if (val.length >= 2) {
        e.target.value = val.substring(0, 2) + '/' + val.substring(2, 4);
      } else {
        e.target.value = val;
      }
    });
  }

  const linkCardNumInput = document.getElementById('link-card-number');
  if (linkCardNumInput) {
    linkCardNumInput.addEventListener('input', (e) => {
      let val = e.target.value.replace(/\s+/g, '').replace(/\D/g, '');
      let formatted = '';
      for (let i = 0; i < val.length; i++) {
        if (i > 0 && i % 4 === 0) formatted += ' ';
        formatted += val[i];
      }
      e.target.value = formatted.substring(0, 19);
    });
  }

  const linkCardExpiryInput = document.getElementById('link-card-expiry');
  if (linkCardExpiryInput) {
    linkCardExpiryInput.addEventListener('input', (e) => {
      let val = e.target.value.replace(/\D/g, '');
      if (val.length >= 2) {
        e.target.value = val.substring(0, 2) + '/' + val.substring(2, 4);
      } else {
        e.target.value = val;
      }
    });
  }

  // Detectar marca de tarjeta por BIN
  function getPaymentMethodIdByBin(bin) {
    const clean = bin.replace(/\s+/g, '');
    
    // Detectar si es Visa
    if (/^4/.test(clean)) {
      // Determinar si es Débito Visa
      if (/^(4152|4150|4026|409858)/.test(clean)) {
        return 'debvisa';
      }
      return 'visa';
    }
    
    // Detectar si es Carnet
    if (/^(5062|5063|5064|6363)/.test(clean)) return 'carnet';
    
    // Detectar si es Mastercard
    if (/^(5[0-9]|2[2-7]|67)/.test(clean)) {
      // Determinar si es Débito Mastercard
      if (/^(5013|5579|5462|5492|5491|5256)/.test(clean)) {
        return 'debmaster';
      }
      return 'master';
    }
    
    if (/^3[47]/.test(clean)) return 'amex';
    if (/^(6011|65|64[4-9]|622)/.test(clean)) return 'discover';
    return 'visa';
  }

  // Obtener payment_method_id oficial usando el SDK de Mercado Pago
  async function getOfficialPaymentMethodId(bin) {
    if (typeof MercadoPago !== 'undefined') {
      try {
        const mp = new MercadoPago('APP_USR-1bf37a6e-2fc7-4123-a221-870a2497d4fb');
        const methods = await mp.getPaymentMethods({ bin: bin });
        if (methods && methods.length > 0) {
          console.log('[MERCADO PAGO SDK] Método detectado:', methods[0].id, methods[0].name);
          return methods[0].id;
        }
      } catch (err) {
        console.warn('[MERCADO PAGO SDK ERROR] Fallo al buscar método:', err);
      }
    }
    // Fallback si no carga el SDK o falla
    return getPaymentMethodIdByBin(bin);
  }

  // Traductor de respuestas de error de la API de Mercado Pago
  function translateMercadoPagoError(errorData) {
    if (!errorData) return 'Error desconocido al validar la tarjeta.';
    if (errorData.cause && Array.isArray(errorData.cause) && errorData.cause.length > 0) {
      const code = String(errorData.cause[0].code);
      const desc = errorData.cause[0].description || '';
      
      switch (code) {
        case '205':
        case '324':
        case 'E301':
          return 'El número de tarjeta ingresado es inválido o no es real. Verifícalo.';
        case '208':
        case '325':
          return 'El mes de expiración es incorrecto o está vacío.';
        case '209':
        case '326':
          return 'El año de expiración es incorrecto o está vacío.';
        case '212':
        case '214':
        case '224':
        case 'E302':
        case 'E203':
          return 'El código de seguridad (CVV) es incorrecto (debe tener 3 o 4 dígitos).';
        default:
          if (desc.includes('cardNumber')) return 'El número de tarjeta es inválido.';
          if (desc.includes('securityCode')) return 'El código CVV es incorrecto.';
          if (desc.includes('expirationMonth') || desc.includes('expirationYear')) return 'La fecha de expiración es inválida.';
          return desc || 'Los datos de la tarjeta son incorrectos. Por favor verifícalos.';
      }
    }
    return errorData.message || 'Error al validar los datos de la tarjeta.';
  }

  // Tokenizar tarjeta usando API REST de Mercado Pago
  async function createCardToken(cardNumber, expiryVal, cvv) {
    const cardNumberClean = cardNumber.replace(/\s+/g, '');
    const cvvClean = cvv.replace(/\s+/g, '');
    const expiryParts = expiryVal.trim().split('/');
    
    if (cardNumberClean.length < 15 || cardNumberClean.length > 19) {
      throw new Error('El número de tarjeta es incompleto o inválido (debe tener entre 15 y 19 dígitos).');
    }
    if (expiryParts.length !== 2) {
      throw new Error('Formato de fecha de vencimiento incorrecto. Use MM/AA (ej: 09/30).');
    }
    
    const month = parseInt(expiryParts[0], 10);
    let year = parseInt(expiryParts[1], 10);
    
    if (isNaN(month) || month < 1 || month > 12) {
      throw new Error('El mes de vencimiento ingresado no es válido (debe ser entre 01 y 12).');
    }
    if (isNaN(year)) {
      throw new Error('El año de vencimiento no es válido.');
    }
    
    if (year < 100) {
      year = 2000 + year;
    }
    
    const currentYear = new Date().getFullYear();
    const currentMonth = new Date().getMonth() + 1;
    if (year < currentYear || (year === currentYear && month < currentMonth)) {
      throw new Error('La tarjeta ingresada ya se encuentra vencida.');
    }

    if (cvvClean.length < 3 || cvvClean.length > 4) {
      throw new Error('El código CVV es incorrecto (debe ser de 3 o 4 dígitos).');
    }

    const body = {
      card_number: cardNumberClean,
      expiration_month: month,
      expiration_year: year,
      security_code: cvvClean,
      cardholder: {
        name: currentUser ? (currentUser.name + ' ' + (currentUser.paternal || 'H')) : 'CARLOS H'
      }
    };

    const res = await fetch(`https://api.mercadopago.com/v1/card_tokens?public_key=APP_USR-1bf37a6e-2fc7-4123-a221-870a2497d4fb`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(body)
    });

    if (!res.ok) {
      const errData = await res.json();
      console.error('Error de tokenización de Mercado Pago:', errData);
      throw new Error(translateMercadoPagoError(errData));
    }

    const data = await res.json();
    const paymentMethodId = await getOfficialPaymentMethodId(cardNumberClean.substring(0, 6));
    return {
      id: data.id,
      last_four_digits: data.last_four_digits,
      payment_method_id: paymentMethodId
    };
  }

  function handleSuccessfulPayment(pmtRecord, totalCost) {
    if (!activeTicket) return;

    let elapsedSec = 0;
    if (activeTicket.vehicleStatus === 'Estacionado') {
      const entryTime = new Date(activeTicket.entryTime).getTime();
      elapsedSec = Math.floor((Date.now() - entryTime) / 1000);
    }

    const user = ParkingDB.find('users', u => u.id === currentUser.id);

    const pmt = ParkingDB.insert('payments', {
      ticketId: activeTicket.id,
      monto: totalCost,
      metodoPago: pmtRecord.payment_method || 'Tarjeta Real (MP)',
      timestamp: new Date().toISOString(),
      payment_id: pmtRecord.payment_id || pmtRecord.id,
      status: pmtRecord.status,
      status_detail: pmtRecord.status_detail,
      card_last_four: pmtRecord.card_last_four_digits || pmtRecord.card_last_four || '0000',
      userId: currentUser ? currentUser.id : 'usr_anon'
    });

    ParkingDB.update('tickets', activeTicket.id, {
      status: 'paid',
      vehicleStatus: 'Liquidado',
      exitTime: new Date().toISOString(),
      paymentMethod: pmtRecord.payment_method || 'Tarjeta Real (MP)',
      totalPaid: totalCost
    });

    ParkingDB.insert('accessHistory', {
      ticketId: activeTicket.id,
      type: 'Salida',
      spotId: activeTicket.spotId
    });

    if (user) {
      ParkingDB.update('users', user.id, {
        points: user.points + 25,
        visits: user.visits + 1
      });
    }

    updateLevelUI();
    refreshWalletUI();

    // Rellenar comprobante en la interfaz
    const operationId = pmtRecord.payment_id || pmtRecord.id || ('MP-' + pmt.id);
    document.getElementById('rec-trans-id').innerText = operationId;
    document.getElementById('rec-ticket-code').innerText = activeTicket.code;
    document.getElementById('rec-spot').innerText = activeTicket.spotId;
    document.getElementById('rec-vehicle').innerText = activeTicket.vehicleModel;
    document.getElementById('rec-plate').innerText = activeTicket.vehiclePlate;
    
    const h = Math.floor(elapsedSec / 3600);
    const m = Math.floor((elapsedSec % 3600) / 60);
    const s = elapsedSec % 60;
    document.getElementById('rec-duration').innerText = `${h}h ${m}m ${s}s`;
    
    document.getElementById('rec-method').innerText = (pmtRecord.payment_method || 'Tarjeta').toUpperCase() + ' (MP)';
    document.getElementById('rec-amount').innerText = `$${totalCost.toFixed(2)}`;

    // Cargar Código QR
    const qrUrl = `https://api.qrserver.com/v1/create-qr-code/?size=130x130&data=${encodeURIComponent(`ParkNexus|Tkt:${activeTicket.code}|Placa:${activeTicket.vehiclePlate}|Total:$${totalCost.toFixed(2)}|Op:${operationId}`)}`;
    document.getElementById('receipt-qr').src = qrUrl;

    // Configurar botones de acción del recibo
    document.getElementById('btn-download-pdf').onclick = () => {
      const { jsPDF } = window.jspdf;
      const doc = new jsPDF({
        unit: 'mm',
        format: [80, 180]
      });

      doc.setFont("helvetica", "bold");
      doc.setFontSize(14);
      doc.text("PARKNEXUS", 40, 12, { align: "center" });

      doc.setFont("helvetica", "normal");
      doc.setFontSize(8);
      doc.text("Sistema de Estacionamiento PWA", 40, 16, { align: "center" });
      doc.text("------------------------------------------", 40, 20, { align: "center" });

      doc.setFontSize(9);
      doc.text(`ID Pago: ${operationId}`, 10, 26);
      doc.text(`Fecha: ${new Date().toLocaleDateString()}`, 10, 31);
      doc.text(`Hora: ${new Date().toLocaleTimeString()}`, 10, 36);
      doc.text(`Ticket Ref: ${activeTicket.code}`, 10, 41);
      doc.text(`Conductor: ${currentUser ? currentUser.name + ' ' + (currentUser.paternal || '') : 'Cliente'}`, 10, 46);
      doc.text(`Cajón: ${activeTicket.spotId}`, 10, 51);
      doc.text(`Vehículo: ${activeTicket.vehicleModel}`, 10, 56);
      doc.text(`Placas: ${activeTicket.vehiclePlate}`, 10, 61);
      doc.text(`Método: ${(pmtRecord.payment_method || 'Tarjeta').toUpperCase()}`, 10, 66);
      doc.text(`Terminación Tarjeta: ${pmtRecord.card_last_four || '****'}`, 10, 71);

      doc.text("------------------------------------------", 40, 77, { align: "center" });
      doc.setFont("helvetica", "bold");
      doc.setFontSize(11);
      doc.text(`TOTAL PAGADO: $${totalCost.toFixed(2)} MXN`, 10, 83);
      
      doc.setFont("helvetica", "normal");
      doc.setFontSize(8);
      doc.text("------------------------------------------", 40, 89, { align: "center" });
      doc.text("¡Buen viaje y gracias por su preferencia!", 40, 95, { align: "center" });

      doc.save(`ticket-${activeTicket.code}.pdf`);

      // Auto-imprimir usando un iframe oculto
      try {
        const blobUrl = doc.output('bloburl');
        const iframe = document.createElement('iframe');
        iframe.style.display = 'none';
        iframe.src = blobUrl;
        document.body.appendChild(iframe);
        iframe.onload = () => {
          iframe.contentWindow.focus();
          iframe.contentWindow.print();
          setTimeout(() => document.body.removeChild(iframe), 2000);
        };
      } catch (printErr) {
        console.warn('Fallo al abrir la ventana de impresión:', printErr);
      }
      showToast('Comprobante descargado e impresión iniciada.', 'success');
    };

    document.getElementById('share-options-panel').style.display = 'none'; // ocultar por defecto

    document.getElementById('btn-share-receipt').onclick = () => {
      const shareText = `Comprobante de pago ParkNexus.\n- Ticket: ${activeTicket.code}\n- Cajón: ${activeTicket.spotId}\n- Placas: ${activeTicket.vehiclePlate}\n- Total: $${totalCost.toFixed(2)} MXN\n- Transacción: ${operationId}`;
      
      if (navigator.share) {
        navigator.share({
          title: 'Recibo Digital ParkNexus',
          text: shareText,
          url: window.location.href
        }).then(() => showToast('¡Recibo compartido!', 'success'))
          .catch(err => console.log('Error compartiendo:', err));
      } else {
        const panel = document.getElementById('share-options-panel');
        panel.style.display = panel.style.display === 'grid' ? 'none' : 'grid';
        
        document.getElementById('share-whatsapp').href = `https://api.whatsapp.com/send?text=${encodeURIComponent(shareText)}`;
        document.getElementById('share-telegram').href = `https://t.me/share/url?url=${encodeURIComponent(window.location.origin)}&text=${encodeURIComponent(shareText)}`;
        document.getElementById('share-copy').onclick = (e) => {
          e.preventDefault();
          navigator.clipboard.writeText(shareText);
          showToast('Comprobante copiado al portapapeles.', 'success');
        };
      }
    };

    document.getElementById('btn-email-receipt').onclick = () => {
      const email = currentUser ? currentUser.email : 'cliente@parknexus.com';
      const subject = encodeURIComponent('Tu recibo de estacionamiento ParkNexus');
      const body = encodeURIComponent(`Hola,\n\nTu pago de estacionamiento fue aprobado exitosamente.\n\nDetalles del servicio:\n- Código Ticket: ${activeTicket.code}\n- Cajón: ${activeTicket.spotId}\n- Placas: ${activeTicket.vehiclePlate}\n- Monto Pagado: $${totalCost.toFixed(2)} MXN\n- ID Operación: ${operationId}\n- Fecha: ${new Date().toLocaleDateString()}\n\n¡Gracias por tu preferencia!\nParkNexus`);
      window.open(`mailto:${email}?subject=${subject}&body=${body}`);
      showToast('Abriendo cliente de correo...', 'success');
    };

    paymentModal.style.display = 'none';
    document.getElementById('receipt-modal').style.display = 'flex';

    activeTicket = null;
    selectedSpotId = null;

    initSectorsGrid();
    if (mapGenerated) generateMapGrid();
    refreshActiveTicketUI();
    
    showToast('Pago aprobado correctamente. Salida habilitada.', 'success');
  }


  let selectedMethod = 'Tarjeta';

  btnPayTicket.addEventListener('click', () => {
    if (!activeTicket) return;

    let elapsedSec = 0;
    let totalCost = activeTicket.tarifa;

    if (activeTicket.vehicleStatus === 'Estacionado') {
      const entryTime = new Date(activeTicket.entryTime).getTime();
      elapsedSec = Math.floor((Date.now() - entryTime) / 1000);
      const simulatedMinutes = elapsedSec / 6;
      let parkingMeterCost = 0;
      if (simulatedMinutes <= 30) {
        parkingMeterCost = 5.00;
      } else {
        parkingMeterCost = 5.00 + (simulatedMinutes - 30) * 1.00;
      }
      totalCost = activeTicket.tarifa + parkingMeterCost;
    }

    const sub = totalCost / 1.16;
    const tax = totalCost - sub;

    payTicketCode.innerText = activeTicket.code;
    payTicketSpot.innerText = activeTicket.spotId;

    const h = Math.floor(elapsedSec / 3600);
    const m = Math.floor((elapsedSec % 3600) / 60);
    const s = elapsedSec % 60;
    payTicketTime.innerText = `${h < 10 ? '0':''}${h}:${m < 10 ? '0':''}${m}:${s < 10 ? '0':''}${s}`;

    paySubtotal.innerText = `$${sub.toFixed(2)}`;
    payTax.innerText = `$${tax.toFixed(2)}`;
    payTotal.innerText = `$${totalCost.toFixed(2)}`;
    payBtnAmount.innerText = `$${totalCost.toFixed(2)}`;

    selectedMethod = 'Tarjeta';
    methodCard.classList.add('active');
    methodCash.classList.remove('active');
    cardFields.style.display = 'block';
    cashFields.style.display = 'none';
    btnSubmitPayment.style.display = 'block';

    document.getElementById('card-number').value = '';
    document.getElementById('card-expiry').value = '';
    document.getElementById('card-cvv').value = '';

    paymentModal.style.display = 'flex';
  });

  methodCard.addEventListener('click', () => {
    selectedMethod = 'Tarjeta';
    methodCard.classList.add('active');
    methodCash.classList.remove('active');
    cardFields.style.display = 'block';
    cashFields.style.display = 'none';
    btnSubmitPayment.style.display = 'block';
  });

  methodCash.addEventListener('click', () => {
    selectedMethod = 'Efectivo';
    methodCash.classList.add('active');
    methodCard.classList.remove('active');
    cardFields.style.display = 'none';
    cashFields.style.display = 'block';
    btnSubmitPayment.style.display = 'block';
  });

  btnInsertCash.addEventListener('click', () => {
    showToast('Billetes procesados por la validadora física.');
  });

  btnClosePayModal.addEventListener('click', () => {
    paymentModal.style.display = 'none';
  });

  btnSubmitPayment.addEventListener('click', async () => {
    if (!activeTicket) return;

    // Validar conexión a internet
    if (!navigator.onLine) {
      showToast('No hay conexión a Internet. Por favor verifica tu red.', 'danger');
      return;
    }

    let elapsedSec = 0;
    let totalCost = activeTicket.tarifa;

    if (activeTicket.vehicleStatus === 'Estacionado') {
      const entryTime = new Date(activeTicket.entryTime).getTime();
      elapsedSec = Math.floor((Date.now() - entryTime) / 1000);
      const simulatedMinutes = elapsedSec / 6;
      let parkingMeterCost = 0;
      if (simulatedMinutes <= 30) {
        parkingMeterCost = 5.00;
      } else {
        parkingMeterCost = 5.00 + (simulatedMinutes - 30) * 1.00;
      }
      totalCost = activeTicket.tarifa + parkingMeterCost;
    }

    if (selectedMethod === 'Tarjeta') {
      const savedCardSelect = document.getElementById('payment-saved-card-select');
      const isSavedCard = savedCardSelect && savedCardSelect.value !== 'new';
      
      let token = '';
      let paymentMethodId = 'credit_card';
      let docType = 'RFC';
      let docNumber = '123456';
      let cardEmail = currentUser ? currentUser.email : 'carlosescutc@gmail.com';
      let cardLastFour = '0000';

      if (isSavedCard) {
        // Tarjeta Guardada
        const savedCardId = savedCardSelect.value;
        const savedCard = ParkingDB.find('cards', c => c.id === savedCardId);
        
        if (!savedCard) {
          showToast('Tarjeta seleccionada no válida.', 'danger');
          return;
        }

        const cvv = document.getElementById('card-cvv-saved').value.trim();
        if (!cvv || cvv.length < 3 || cvv.length > 4) {
          showToast('Por favor, ingresa el CVV de tu tarjeta guardada.', 'warning');
          return;
        }

        if (!savedCard.cardNumber) {
          showToast('Esta tarjeta guardada requiere ser vinculada nuevamente por seguridad.', 'danger');
          return;
        }

        try {
          showProcessing('Procesando pago...', 'Validando tarjeta guardada de forma segura...', 20);
          const expiryString = `${savedCard.expiryMonth}/${savedCard.expiryYear}`;
          const cardToken = await createCardToken(savedCard.cardNumber, expiryString, cvv);
          token = cardToken.id;
          paymentMethodId = cardToken.payment_method_id;
          cardLastFour = cardToken.last_four_digits;
          docType = savedCard.docType;
          docNumber = savedCard.docNumber;
          cardEmail = savedCard.email;
        } catch (err) {
          console.error('Error de tokenización de tarjeta guardada:', err);
          showProcessing('No se realizó el pago.', err.message || 'Error al validar tarjeta guardada.', 100, false);
          return;
        }
      } else {
        // Nueva Tarjeta
        const cardNumber = document.getElementById('card-number').value.trim();
        const cardExpiry = document.getElementById('card-expiry').value.trim();
        const cardCvv = document.getElementById('card-cvv').value.trim();

        if (!cardNumber || !cardExpiry || !cardCvv) {
          showToast('Por favor, ingresa todos los campos de tu tarjeta.', 'warning');
          return;
        }

        try {
          showProcessing('Procesando pago...', 'Validando tarjeta de forma segura con Mercado Pago...', 20);
          const cardToken = await createCardToken(cardNumber, cardExpiry, cardCvv);
          token = cardToken.id;
          paymentMethodId = cardToken.payment_method_id;
          cardLastFour = cardToken.last_four_digits;
        } catch (err) {
          console.error('Error de tokenización:', err);
          showProcessing('No se realizó el pago.', err.message || 'Error al validar tarjeta en Mercado Pago.', 100, false);
          return;
        }
      }

      try {
        showProcessing('Procesando pago...', 'Por favor no cierres la aplicación. Estamos validando la transacción de forma segura...', 50);

        // Generar Idempotency Key único
        const idempotencyKey = 'idemp-' + Date.now() + '-' + Math.random().toString(36).substr(2, 9);

        const payRes = await fetch(`${BACKEND_URL}/api/process_payment`, {
          method: 'POST',
          headers: { 
            'Content-Type': 'application/json',
            'X-Idempotency-Key': idempotencyKey
          },
          body: JSON.stringify({
            amount: totalCost,
            id_usuario: currentUser ? currentUser.email : cardEmail,
            ticket: activeTicket.code,
            vehicle: activeTicket.vehicleModel,
            placas: activeTicket.vehiclePlate,
            cajon: activeTicket.spotId,
            idempotencyKey: idempotencyKey,
            mercadoPagoData: {
              token: token,
              payment_method_id: paymentMethodId,
              installments: 1,
              payer: (isSavedCard && docNumber && docNumber.trim().length >= 10) ? {
                email: cardEmail,
                identification: { type: docType, number: docNumber.trim() }
              } : {
                email: cardEmail
              }
            }
          })
        });

        if (!payRes.ok) {
          const errText = await payRes.text();
          throw new Error(errText || 'Fallo en la comunicación con el servidor.');
        }

        const payData = await payRes.json();
        
        if (payData.status === 'approved') {
          showProcessing('Pago realizado correctamente.', 'Tu transacción fue procesada correctamente.', 100);
          setTimeout(() => {
            hideProcessing();
            handleSuccessfulPayment(payData, totalCost);
          }, 1500);
        } else {
          // Mapear los errores específicos
          let failMessage = 'Tarjeta rechazada.';
          if (payData.status_detail === 'cc_rejected_bad_filled_card_number') failMessage = 'Número de tarjeta incorrecto.';
          else if (payData.status_detail === 'cc_rejected_bad_filled_date') failMessage = 'Fecha de expiración incorrecta.';
          else if (payData.status_detail === 'cc_rejected_bad_filled_other') failMessage = 'CVV o número de tarjeta incorrecto.';
          else if (payData.status_detail === 'cc_rejected_bad_filled_security_code') failMessage = 'CVV incorrecto.';
          else if (payData.status_detail === 'cc_rejected_blacklist') failMessage = 'Tarjeta en lista negra. Por favor usa otro medio.';
          else if (payData.status_detail === 'cc_rejected_call_for_authorize') failMessage = 'Llamar al banco emisor para autorizar el cobro.';
          else if (payData.status_detail === 'cc_rejected_card_disabled') failMessage = 'Tarjeta inactiva o desactivada.';
          else if (payData.status_detail === 'cc_rejected_card_error') failMessage = 'Error interno en la tarjeta.';
          else if (payData.status_detail === 'cc_rejected_duplicated_payment') failMessage = 'Pago duplicado detectado.';
          else if (payData.status_detail === 'cc_rejected_high_risk') failMessage = 'Pago rechazado por seguridad (alto riesgo).';
          else if (payData.status_detail === 'cc_rejected_insufficient_amount') failMessage = 'Fondos insuficientes.';
          else if (payData.status_detail === 'cc_rejected_invalid_installments') failMessage = 'Número de cuotas inválido.';
          else if (payData.status_detail === 'cc_rejected_max_attempts') failMessage = 'Superó el límite de intentos de cobro.';
          else if (payData.status_detail === 'cc_rejected_other_reason') failMessage = 'Rechazo general del banco emisor.';

          showProcessing('No se realizó el pago.', failMessage, 100, false);
        }
      } catch (err) {
        console.error('Error en proceso de pago:', err);
        showProcessing('No se realizó el pago.', err.message || 'Error interno del servidor.', 100, false);
      }
    } else {
      // Efectivo (Simulación)
      const user = ParkingDB.find('users', u => u.id === currentUser.id);
      
      const pmt = ParkingDB.insert('payments', {
        ticketId: activeTicket.id,
        monto: totalCost,
        metodoPago: selectedMethod,
        timestamp: new Date().toISOString(),
        payment_id: 'CASH-' + Math.random().toString(36).substr(2, 9).toUpperCase(),
        status: 'approved',
        status_detail: 'accredited',
        card_last_four: '0000',
        userId: currentUser ? currentUser.id : 'usr_anon'
      });

      // Actualizar ticket
      ParkingDB.update('tickets', activeTicket.id, {
        status: 'paid',
        vehicleStatus: 'Liquidado',
        exitTime: new Date().toISOString(),
        paymentMethod: selectedMethod,
        totalPaid: totalCost
      });

      // Historial accesos
      ParkingDB.insert('accessHistory', {
        ticketId: activeTicket.id,
        type: 'Salida',
        spotId: activeTicket.spotId
      });

      // Sumar XP por completar el ciclo
      if (user) {
        ParkingDB.update('users', user.id, {
          points: user.points + 25,
          visits: user.visits + 1
        });
      }

      updateLevelUI();
      refreshWalletUI();

      // Rellenar comprobante para modal impreso
      const operationId = 'CASH-' + pmt.id.toUpperCase();
      document.getElementById('rec-trans-id').innerText = operationId;
      document.getElementById('rec-ticket-code').innerText = activeTicket.code;
      document.getElementById('rec-spot').innerText = activeTicket.spotId;
      document.getElementById('rec-vehicle').innerText = activeTicket.vehicleModel;
      document.getElementById('rec-plate').innerText = activeTicket.vehiclePlate;
      
      const h = Math.floor(elapsedSec / 3600);
      const m = Math.floor((elapsedSec % 3600) / 60);
      const s = elapsedSec % 60;
      document.getElementById('rec-duration').innerText = `${h}h ${m}m ${s}s`;
      
      document.getElementById('rec-method').innerText = selectedMethod.toUpperCase();
      document.getElementById('rec-amount').innerText = `$${totalCost.toFixed(2)}`;

      // Cargar Código QR
      const qrUrl = `https://api.qrserver.com/v1/create-qr-code/?size=130x130&data=${encodeURIComponent(`ParkNexus|Tkt:${activeTicket.code}|Placa:${activeTicket.vehiclePlate}|Total:$${totalCost.toFixed(2)}|Op:${operationId}`)}`;
      document.getElementById('receipt-qr').src = qrUrl;

      // Configurar botones del recibo para efectivo
      document.getElementById('btn-download-pdf').onclick = () => {
        const { jsPDF } = window.jspdf;
        const doc = new jsPDF({ unit: 'mm', format: [80, 180] });
        doc.setFont("helvetica", "bold");
        doc.setFontSize(14);
        doc.text("PARKNEXUS", 40, 12, { align: "center" });
        doc.setFont("helvetica", "normal");
        doc.setFontSize(8);
        doc.text("Comprobante Físico Simulado", 40, 16, { align: "center" });
        doc.text("------------------------------------------", 40, 20, { align: "center" });
        doc.setFontSize(9);
        doc.text(`ID Pago: ${operationId}`, 10, 26);
        doc.text(`Fecha: ${new Date().toLocaleDateString()}`, 10, 31);
        doc.text(`Hora: ${new Date().toLocaleTimeString()}`, 10, 36);
        doc.text(`Ticket Ref: ${activeTicket.code}`, 10, 41);
        doc.text(`Cajón: ${activeTicket.spotId}`, 10, 46);
        doc.text(`Placas: ${activeTicket.vehiclePlate}`, 10, 51);
        doc.text(`Método: EFECTIVO`, 10, 56);
        doc.text("------------------------------------------", 40, 62, { align: "center" });
        doc.setFont("helvetica", "bold");
        doc.text(`TOTAL PAGADO: $${totalCost.toFixed(2)} MXN`, 10, 68);
        doc.setFont("helvetica", "normal");
        doc.text("------------------------------------------", 40, 74, { align: "center" });
        doc.text("¡Buen viaje y gracias!", 40, 80, { align: "center" });
        
        doc.save(`ticket-${activeTicket.code}.pdf`);

        // Auto-imprimir usando un iframe oculto
        try {
          const blobUrl = doc.output('bloburl');
          const iframe = document.createElement('iframe');
          iframe.style.display = 'none';
          iframe.src = blobUrl;
          document.body.appendChild(iframe);
          iframe.onload = () => {
            iframe.contentWindow.focus();
            iframe.contentWindow.print();
            setTimeout(() => document.body.removeChild(iframe), 2000);
          };
        } catch (printErr) {
          console.warn('Fallo al abrir la ventana de impresión:', printErr);
        }
        showToast('Comprobante descargado e impresión iniciada.', 'success');
      };

      document.getElementById('share-options-panel').style.display = 'none'; // ocultar por defecto

      document.getElementById('btn-share-receipt').onclick = () => {
        const shareText = `Comprobante de pago ParkNexus.\n- Ticket: ${activeTicket.code}\n- Cajón: ${activeTicket.spotId}\n- Placas: ${activeTicket.vehiclePlate}\n- Total: $${totalCost.toFixed(2)} MXN\n- Método: EFECTIVO\n- Transacción: ${operationId}`;
        
        if (navigator.share) {
          navigator.share({
            title: 'Recibo Digital ParkNexus',
            text: shareText,
            url: window.location.href
          }).then(() => showToast('¡Recibo compartido!', 'success'))
            .catch(err => console.log('Error compartiendo:', err));
        } else {
          const panel = document.getElementById('share-options-panel');
          panel.style.display = panel.style.display === 'grid' ? 'none' : 'grid';
          
          document.getElementById('share-whatsapp').href = `https://api.whatsapp.com/send?text=${encodeURIComponent(shareText)}`;
          document.getElementById('share-telegram').href = `https://t.me/share/url?url=${encodeURIComponent(window.location.origin)}&text=${encodeURIComponent(shareText)}`;
          document.getElementById('share-copy').onclick = (e) => {
            e.preventDefault();
            navigator.clipboard.writeText(shareText);
            showToast('Comprobante copiado al portapapeles.', 'success');
          };
        }
      };
      
      document.getElementById('btn-email-receipt').onclick = () => {
        showToast('Enviando recibo simulado por correo...', 'success');
      };

      paymentModal.style.display = 'none';
      document.getElementById('receipt-modal').style.display = 'flex';

      activeTicket = null;
      selectedSpotId = null;

      initSectorsGrid();
      if (mapGenerated) generateMapGrid();
      refreshActiveTicketUI();
      showToast('Pago simulado en efectivo procesado.', 'success');
    }
  });

  const closeReceiptModal = () => {
    document.getElementById('receipt-modal').style.display = 'none';
    const sharePanel = document.getElementById('share-options-panel');
    if (sharePanel) sharePanel.style.display = 'none';
    switchToView('list');
    showToast('Ciclo completado. Comprobante impreso.');
  };
  document.getElementById('btn-close-receipt').addEventListener('click', closeReceiptModal);
  const btnCloseReceiptX = document.getElementById('btn-close-receipt-x');
  if (btnCloseReceiptX) {
    btnCloseReceiptX.addEventListener('click', closeReceiptModal);
  }

  /* ==========================================================================
     15. SIMULADORES DE ENTRADA Y SALIDA FÍSICOS (BARRERAS)
     ========================================================================== */
  const btnSimEntry = document.getElementById('btn-sim-entry');
  const btnSimExit = document.getElementById('btn-sim-exit');
  const btnSimSearch = document.getElementById('btn-sim-search');
  const simSpotSelect = document.getElementById('sim-spot-select');
  const simPlate = document.getElementById('sim-plate');
  const simVehicle = document.getElementById('sim-vehicle');
  const simCodeInput = document.getElementById('sim-ticket-code-input');

  function populateSimSpotDropdown() {
    if (!simSpotSelect) return;
    simSpotSelect.innerHTML = '';

    const spots = ParkingDB.getTable('spots');
    const activeTkts = ParkingDB.filter('tickets', t => t.status === 'active');
    const occupiedIds = activeTkts.map(t => t.spotId);

    spots.forEach(s => {
      if (!occupiedIds.includes(s.id) && s.type !== 'Fuera de Servicio') {
        const opt = document.createElement('option');
        opt.value = s.id;
        opt.innerText = s.id;
        simSpotSelect.appendChild(opt);
      }
    });
  }

  // Simular ingreso de vehículo en cajón
  btnSimEntry.addEventListener('click', () => {
    const spot = simSpotSelect.value;
    const plate = simPlate.value.trim().toUpperCase() || 'SIM-' + Math.floor(100 + Math.random() * 900);
    const model = simVehicle.value.trim() || 'Simulado Coche';

    if (!spot) {
      showToast('No hay cajones libres', 'warning');
      return;
    }

    const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
    let code = '';
    for (let k = 0; k < 7; k++) code += chars.charAt(Math.floor(Math.random() * chars.length));
    code += '20052026';

    const tkt = ParkingDB.insert('tickets', {
      code: code,
      spotId: spot,
      status: 'active',
      vehicleStatus: 'Estacionado',
      entryTime: new Date().toISOString(),
      exitTime: null,
      paymentMethod: 'N/A',
      tarifa: 15.00,
      totalPaid: 0,
      vehiclePlate: plate,
      vehicleModel: model,
      vehicleColor: 'Negro',
      conductor: currentUser.name,
      userId: currentUser.id, // Guardar ID de usuario
      isSimulated: true
    });

    ParkingDB.insert('accessHistory', {
      ticketId: tkt.id,
      type: 'Entrada Directa',
      spotId: spot
    });

    activeTicket = tkt;

    // Reset inputs
    simPlate.value = '';
    simVehicle.value = '';

    initSectorsGrid();
    if (mapGenerated) generateMapGrid();
    populateSimSpotDropdown();
    refreshActiveTicketUI();
    refreshTicketsHistoryTable();

    showToast(`Vehículo ingresado de forma simulada en ${spot}`);
  });

  // Buscar boleto existente
  btnSimSearch.addEventListener('click', () => {
    const q = simCodeInput.value.trim();
    if (!q) return;

    const tkt = ParkingDB.find('tickets', t => (t.code === q || t.vehiclePlate === q) && t.status === 'active');
    if (tkt) {
      activeTicket = tkt;
      refreshActiveTicketUI();
      showToast(`Boleto cargado: ${tkt.code}`);
    } else {
      showToast('Boleto no encontrado', 'danger');
    }
  });

  // Simular Salida
  btnSimExit.addEventListener('click', () => {
    const q = simCodeInput.value.trim();
    const target = q ? ParkingDB.find('tickets', t => (t.code === q || t.vehiclePlate === q) && t.status === 'active') : activeTicket;

    if (!target) {
      showToast('Introduce un código o selecciona un boleto activo', 'warning');
      return;
    }

    activeTicket = target;
    btnPayTicket.click();
    simCodeInput.value = '';
  });

  function refreshTicketsHistoryTable() {
    const tickets = ParkingDB.getTable('tickets');
    const tbody = document.getElementById('tickets-table-body');
    if (!tbody) return;

    tbody.innerHTML = '';
    if (tickets.length === 0) {
      tbody.innerHTML = '<tr><td colspan="7" style="text-align:center;">No hay registros en la base de datos.</td></tr>';
      return;
    }

    tickets.reverse().forEach(t => {
      const row = document.createElement('tr');
      const inTime = new Date(t.entryTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      const outTime = t.exitTime ? new Date(t.exitTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '--:--';
      
      let badge = `<span class="badge-available" style="padding:2px 8px; font-size:0.65rem;">ACTIVO</span>`;
      if (t.status === 'paid') badge = `<span class="badge-available" style="padding:2px 8px; font-size:0.65rem;">PAGADO</span>`;
      else if (t.status === 'expired') badge = `<span class="badge-occupied" style="padding:2px 8px; font-size:0.65rem; background:rgba(220,38,38,0.1); color:#ef4444;">EXPIRADO</span>`;
      else if (t.status === 'cancelled') badge = `<span class="badge-occupied" style="padding:2px 8px; font-size:0.65rem; background:rgba(220,38,38,0.1); color:#ef4444;">CANCELADO</span>`;

      row.innerHTML = `
        <td><strong style="font-family:monospace;">${t.code}</strong></td>
        <td><strong>${t.spotId}</strong></td>
        <td>${badge}</td>
        <td>${t.vehiclePlate} (${t.vehicleModel})</td>
        <td>${inTime} / ${outTime}</td>
        <td>$${t.totalPaid.toFixed(2)}</td>
        <td><button class="btn-change-photo btn-view-old-ticket" data-id="${t.id}" style="padding:3px 8px; font-size:0.7rem;"><i class="fas fa-eye"></i></button></td>
      `;
      tbody.appendChild(row);
    });

    document.querySelectorAll('.btn-view-old-ticket').forEach(btn => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.id;
        const fresh = ParkingDB.find('tickets', t => t.id === id);
        if (fresh) {
          activeTicket = fresh;
          refreshActiveTicketUI();
          showToast(`Boleto de historial cargado: ${fresh.code}`);
        }
      });
    });
  }

  /* ==========================================================================
     16. GUARDAR Y ENCONTRAR VEHÍCULO
     ========================================================================== */
  document.getElementById('btn-save-car').addEventListener('click', () => {
    if (!activeTicket) {
      showToast('Necesitas tener un cajón reservado u ocupado primero', 'warning');
      return;
    }
    savedCarSpotId = activeTicket.spotId;
    registerArrival(); // Simular arribo en caso de guardado directo
    showToast('Ubicación del vehículo guardada exitosamente.', 'success');
  });

  document.getElementById('btn-find-car').addEventListener('click', () => {
    if (!savedCarSpotId) {
      showToast('No has guardado ninguna ubicación de vehículo', 'warning');
      return;
    }

    const fm = savedCarSpotId.match(/^P(\d)-/);
    if (fm) {
      const fl = parseInt(fm[1]);
      if (currentFloor !== fl) {
        document.querySelector(`.floor-tab[data-floor="${fl}"]`).click();
      }
    }

    switchToView('map');
    showToast(`Ubicación de tu auto encontrada en cajón ${savedCarSpotId.substring(3)}. Trazando ruta...`);
    
    const block = mapBlocksData.find(b => b.id === savedCarSpotId);
    if (block) {
      calculateIntelligentPathTo(block.x, block.y);
    }
  });

  // Botón encontrar lugar
  document.getElementById('btn-find-spot').addEventListener('click', () => {
    if (!activeTicket) {
      showToast('Debes tener una reservación para poder guiarte', 'warning');
      return;
    }

    const fm = activeTicket.spotId.match(/^P(\d)-/);
    if (fm) {
      const fl = parseInt(fm[1]);
      if (currentFloor !== fl) {
        document.querySelector(`.floor-tab[data-floor="${fl}"]`).click();
      }
    }

    switchToView('map');
    showToast(`Trazando ruta de guiado al cajón reservado ${activeTicket.spotId.substring(3)}`);
    
    const block = mapBlocksData.find(b => b.id === activeTicket.spotId);
    if (block) {
      calculateIntelligentPathTo(block.x, block.y);
    }
  });

  // Botón del Mapa alternativo para reservar
  document.getElementById('btn-map-reserve-spot').addEventListener('click', () => {
    document.getElementById('btn-reserve-spot').click();
  });

  /* ==========================================================================
     17. CONTROLES DE MOVIMIENTO TECLADO Y GPS SIMULADOS
     ========================================================================== */
  window.addEventListener('keydown', (e) => {
    if (currentView !== 'map' || pathPoints.length === 0) return;
    if (e.key === 'ArrowUp' || e.key === 'ArrowRight') {
      updatePlayerPosition(pathProgress + 0.03);
      addPoints(1);
    }
    if (e.key === 'ArrowDown' || e.key === 'ArrowLeft') {
      updatePlayerPosition(pathProgress - 0.03);
    }
  });

  let geoWatchId = null;
  let lastLat = null, lastLon = null;

  function startGeolocation() {
    if ("geolocation" in navigator) {
      geoWatchId = navigator.geolocation.watchPosition((pos) => {
        const lat = pos.coords.latitude, lon = pos.coords.longitude;
        if (lastLat !== null && lastLon !== null) {
          const dist = Math.abs(lat - lastLat) + Math.abs(lon - lastLon);
          if (dist > 0.000002 && pathPoints.length > 0) {
            updatePlayerPosition(pathProgress + 0.02);
            addPoints(2);
          }
        }
        lastLat = lat; lastLon = lon;
      }, (err) => console.warn(err), { enableHighAccuracy: true });
    }
  }

  function stopGeolocation() {
    if (geoWatchId !== null && "geolocation" in navigator) {
      navigator.geolocation.clearWatch(geoWatchId);
      geoWatchId = null;
    }
  }

  /* ==========================================================================
     18. PANEL KPI ESTADÍSTICOS ADMINISTRADOR
     ========================================================================== */
  function loadAdminDashboard() {
    const tickets = ParkingDB.getTable('tickets');
    const payments = ParkingDB.getTable('payments');
    const reservations = ParkingDB.getTable('reservations');
    const access = ParkingDB.getTable('accessHistory');

    let totalRevenue = 0;
    payments.forEach(p => totalRevenue += p.monto);

    const activeResCount = reservations.filter(r => r.status === 'Activa').length;
    const occupiedCount = tickets.filter(t => t.status === 'active').length;

    document.getElementById('kpi-revenue').innerText = `$${totalRevenue.toFixed(2)}`;
    document.getElementById('kpi-occupancy').innerText = `${occupiedCount}/320`;
    document.getElementById('kpi-occupancy-percent').innerText = `${((occupiedCount / 320) * 100).toFixed(0)}% ocupación`;
    document.getElementById('kpi-reservations').innerText = activeResCount;
    document.getElementById('kpi-access-count').innerText = access.length;

    // 1. Calcular estadísticas detalladas (Añadido)
    const paidTickets = tickets.filter(t => t.status === 'paid' && t.exitTime && t.entryTime);
    let avgTimeStr = '0s';
    if (paidTickets.length > 0) {
      let totalElapsed = 0;
      paidTickets.forEach(t => {
        const entry = new Date(t.entryTime).getTime();
        const exit = new Date(t.exitTime).getTime();
        totalElapsed += Math.max(0, Math.floor((exit - entry) / 1000));
      });
      const avgElapsed = Math.floor(totalElapsed / paidTickets.length);
      if (avgElapsed >= 3600) {
        avgTimeStr = `${(avgElapsed / 3600).toFixed(1)}h`;
      } else if (avgElapsed >= 60) {
        avgTimeStr = `${(avgElapsed / 60).toFixed(1)}m`;
      } else {
        avgTimeStr = `${avgElapsed}s`;
      }
    }
    const statAvgTimeEl = document.getElementById('stat-avg-time');
    if (statAvgTimeEl) statAvgTimeEl.innerText = avgTimeStr;

    const sectorCounts = {};
    tickets.forEach(t => {
      const parts = t.spotId.split('-');
      if (parts.length > 1) {
        const sec = parts[1];
        sectorCounts[sec] = (sectorCounts[sec] || 0) + 1;
      }
    });
    let popularSector = 'Ninguno';
    let maxCount = 0;
    for (const sec in sectorCounts) {
      if (sectorCounts[sec] > maxCount) {
        maxCount = sectorCounts[sec];
        popularSector = `Sector ${sec}`;
      }
    }
    const statPopularSectorEl = document.getElementById('stat-most-popular-sector');
    if (statPopularSectorEl) statPopularSectorEl.innerText = popularSector;

    const totalRes = reservations.length;
    let efficiencyStr = '0%';
    if (totalRes > 0) {
      const completedRes = reservations.filter(r => r.status === 'Completada').length;
      efficiencyStr = `${((completedRes / totalRes) * 100).toFixed(0)}%`;
    }
    const statEfficiencyEl = document.getElementById('stat-reservation-efficiency');
    if (statEfficiencyEl) statEfficiencyEl.innerText = efficiencyStr;

    // 2. Renderizar usuarios dentro del estacionamiento (Añadido)
    const activeParkedUsersBody = document.getElementById('active-parked-users-body');
    if (activeParkedUsersBody) {
      activeParkedUsersBody.innerHTML = '';
      const activeTickets = ParkingDB.filter('tickets', t => t.status === 'active' && t.vehicleStatus === 'Estacionado');
      if (activeTickets.length === 0) {
        activeParkedUsersBody.innerHTML = '<tr><td colspan="5" style="text-align:center;">No hay usuarios dentro del estacionamiento actualmente.</td></tr>';
      } else {
        activeTickets.forEach(t => {
          const user = ParkingDB.find('users', u => u.id === t.userId) || ParkingDB.find('users', u => `${u.name} ${u.paternal || ''}`.trim() === t.conductor);
          const userName = user ? `${user.name} ${user.paternal || ''}`.trim() : t.conductor;
          const userEmail = user ? user.email : 'carlos@admin.com'; // Admin fallback or similar if simulation
          const entryDate = new Date(t.entryTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
          
          const row = document.createElement('tr');
          row.innerHTML = `
            <td><strong>${userName}</strong></td>
            <td>${userEmail}</td>
            <td><span class="plate-tag" style="background:var(--primary-color); color:white;">${t.spotId}</span></td>
            <td>${t.vehiclePlate} (${t.vehicleModel})</td>
            <td>${entryDate}</td>
          `;
          activeParkedUsersBody.appendChild(row);
        });
      }
    }

    // Actualizar gráficos SVG de sector
    let countA = 0, countB = 0, countC = 0;
    tickets.filter(t => t.status === 'active').forEach(t => {
      const parts = t.spotId.split('-');
      if (parts.length > 1) {
        const sec = parts[1];
        if (sec === 'A') countA++;
        else if (sec === 'B') countB++;
        else if (sec === 'C') countC++;
      }
    });

    const pctA = (countA / 40) * 100;
    const pctB = (countB / 40) * 100;
    const pctC = (countC / 40) * 100;

    const barA = document.getElementById('bar-sector-a');
    const barB = document.getElementById('bar-sector-b');
    const barC = document.getElementById('bar-sector-c');

    const hA = (pctA / 100) * 150;
    const hB = (pctB / 100) * 150;
    const hC = (pctC / 100) * 150;

    if (barA) {
      barA.setAttribute('height', hA);
      barA.setAttribute('y', 170 - hA);
    }
    const lblA = document.getElementById('lbl-sector-a');
    if (lblA) {
      lblA.innerText = `${pctA.toFixed(0)}%`;
      lblA.setAttribute('y', 160 - hA);
    }

    if (barB) {
      barB.setAttribute('height', hB);
      barB.setAttribute('y', 170 - hB);
    }
    const lblB = document.getElementById('lbl-sector-b');
    if (lblB) {
      lblB.innerText = `${pctB.toFixed(0)}%`;
      lblB.setAttribute('y', 160 - hB);
    }

    if (barC) {
      barC.setAttribute('height', hC);
      barC.setAttribute('y', 170 - hC);
    }
    const lblC = document.getElementById('lbl-sector-c');
    if (lblC) {
      lblC.innerText = `${pctC.toFixed(0)}%`;
      lblC.setAttribute('y', 160 - hC);
    }

    renderDatabaseTable();
  }

  // 19. Registrar el Service Worker de la PWA (Añadido)
  if ('serviceWorker' in navigator) {
    const registerSW = () => {
      navigator.serviceWorker.register('./service-worker.js?v=6')
        .then(reg => {
          console.log('Service Worker registrado con éxito. Scope:', reg.scope);
          // Forzar recarga automática si se instala una versión nueva del Service Worker
          reg.addEventListener('updatefound', () => {
            const newWorker = reg.installing;
            newWorker.addEventListener('statechange', () => {
              if (newWorker.state === 'installed' && navigator.serviceWorker.controller) {
                console.log('[PWA] Nueva versión detectada. Recargando de forma automática...');
                window.location.reload();
              }
            });
          });
        })
        .catch(err => {
          console.error('Error al registrar el Service Worker:', err);
        });
    };
    if (document.readyState === 'complete') {
      registerSW();
    } else {
      window.addEventListener('load', registerSW);
    }
  }

});
