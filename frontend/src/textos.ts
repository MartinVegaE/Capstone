// Textos visibles del sistema, reunidos aquí para poder cambiarlos sin tocar
// cada pantalla. Si cambias un término (por ejemplo "obra" por "proyecto"),
// cámbialo en este archivo.

// A quién deben pedir ayuda los trabajadores (cuenta nueva, contraseña olvidada)
const CONTACTO_AYUDA = "el administrador del sistema";

export const TEXTOS = {
  empresa: "Fire Prevention",
  sistema: "Inventario de bodega",

  login: {
    titulo: "Ingreso al sistema",
    fecha: "Fecha",
    correo: "Tu correo",
    clave: "Tu contraseña",
    verClave: "Ver",
    ocultarClave: "Ocultar",
    verClaveLargo: "Ver contraseña",
    ocultarClaveLargo: "Ocultar contraseña",
    entrar: "Entrar",
    entrando: "Entrando…",
    mayusculas: "Tienes las MAYÚSCULAS activadas.",

    faltaCorreo: "Escribe tu correo.",
    correoInvalido:
      "Revisa el correo: le falta la @ (por ejemplo, nombre@fireprevention.cl).",
    faltaClave: "Escribe tu contraseña.",

    errorCredenciales:
      "El correo o la contraseña no coinciden. Revisa que estén bien escritos y vuelve a intentar.",
    errorBloqueo: `Hubo demasiados intentos fallidos. Por seguridad, espera 15 minutos o pide ayuda a ${CONTACTO_AYUDA}.`,
    errorConexion:
      "No hay conexión con el sistema. Revisa que el equipo esté conectado a internet o a la red de la empresa y vuelve a intentar.",
    errorServidor: `El sistema tuvo un problema. Intenta de nuevo en unos minutos y, si sigue, avisa a ${CONTACTO_AYUDA}.`,
    errorInesperado: "No se pudo entrar. Vuelve a intentar.",

    olvidoClave: "¿Olvidaste tu contraseña o no tienes cuenta?",
    ayudaClave: `Pídesela a ${CONTACTO_AYUDA}. Por seguridad, solo un administrador puede crear cuentas y cambiar contraseñas.`,

    motivoInactividad:
      "Tu sesión se cerró porque pasaron 15 minutos sin uso. Vuelve a entrar para seguir.",
    motivoExpirada: "Tu sesión terminó. Vuelve a entrar para seguir.",
    motivoSalida: "Cerraste tu sesión. ¡Hasta pronto!",
  },

  menu: {
    inicio: "Inicio",
    productos: "Productos",
    recepciones: "Recepciones",
    salidas: "Salidas a obra",
    salidasCorto: "Salidas",
    devolucionesProveedor: "Devoluciones a proveedor",
    obras: "Obras",
    proveedores: "Proveedores",
    usuarios: "Usuarios",
    mas: "Más",
    abrirMenu: "Abrir menú",
    cerrarMenu: "Cerrar menú",
    navegacion: "Menú principal",
    cambiarClave: "Cambiar contraseña",
    cerrarSesion: "Cerrar sesión",
  },

  inicio: {
    saludo: "Hola",
    pregunta: "¿Qué necesitas hacer?",
    recibir: "Recibir material",
    recibirDetalle: "Llegó una compra del proveedor",
    sacar: "Sacar material a una obra",
    sacarDetalle: "Material que sale de bodega",
    devolver: "Recibir devolución de obra",
    devolverDetalle: "Material que vuelve a bodega",
    buscar: "Buscar un producto",
    buscarDetalle: "Ver stock, ubicación y foto",
    verSalidas: "Ver salidas y devoluciones",
    verSalidasDetalle: "Qué material fue a cada obra",
    stockBajo: "Productos con stock bajo",
    stockBajoEtiqueta: "Stock bajo",
    stockBajoNada: "Ningún producto está bajo su stock mínimo.",
    stockBajoError: "No se pudo revisar el stock. Recarga la página para intentar de nuevo.",
    stockBajoCargando: "Revisando el stock…",
    quedan: "Quedan",
    minimo: "mínimo",
    verTodos: "Ver todos los productos",
  },

  tema: {
    usarOscuro: "Usar tema oscuro",
    usarClaro: "Usar tema claro",
  },
} as const;
