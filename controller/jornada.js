// Variable global para almacenar los carteros de la jornada actual
let carterosJornada = [];
let carteroEnEdicion = null;
let textoBusquedaFiltro = "";

const MAX_CARACTERES_CODIGO = 20;
let codigosDevueltos = []; // Objetos: { codigo: string, desdeSede: boolean }
let codigosIntentos = []; // Strings: string

// Llamada automáticamente por el router al abrir "jornada"
window.cargarMensajeros = async function () {
  await obtenerCarterosDesdeSupabase();
  verificarCierreAutomatico();
  await actualizarContadorBarraDevueltos();
};

function obtenerClienteSupabaseJornada() {
  return (
    (typeof obtenerClienteSupabase === "function" &&
      obtenerClienteSupabase()) ||
    window.supabaseClient ||
    window.supabase ||
    (typeof supabase !== "undefined" ? supabase : null)
  );
}

function formatearInputCodigo(input) {
  if (!input) return;
  const limpio = input.value
    .replace(/[\r\n]+/g, "")
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "")
    .slice(0, MAX_CARACTERES_CODIGO);

  if (input.value !== limpio) {
    input.value = limpio;
  }
}

function notificarJornada(mensaje, tipo = "info") {
  if (typeof window.mostrarToast === "function") {
    window.mostrarToast(mensaje, tipo);
  } else {
    alert(mensaje);
  }
}

async function obtenerCarterosDesdeSupabase() {
  if (typeof mostrarSpinner === "function") {
    mostrarSpinner("Cargando carteros y estados...");
  }

  try {
    const sb = obtenerClienteSupabaseJornada();
    const { data: carterosData, error: errorCarteros } = await sb
      .from("colaborador")
      .select("*")
      .eq("cargo", "MENSAJERO")
      .order("id", { ascending: true });

    if (errorCarteros) throw errorCarteros;

    const hoyInicio = new Date();
    hoyInicio.setHours(0, 0, 0, 0);

    const { data: entregasHoy, error: errorEntregas } = await sb
      .from("entregas")
      .select("*")
      .gte("fecha", hoyInicio.toISOString());

    if (errorEntregas) throw errorEntregas;

    // Consultar códigos dejados en sede hoy (NO_ENTREGADO) para saber qué carteros solo dejaron en sede
    const { data: sedeHoy, error: errorSede } = await sb
      .from("detalle_entregas")
      .select("colaborador_id, codigo")
      .eq("estado", "NO_ENTREGADO")
      .gte("fecha", hoyInicio.toISOString());

    if (errorSede) throw errorSede;

    const mapaSedePorCartero = new Map();
    (sedeHoy || []).forEach((fila) => {
      const cod = String(fila.codigo || "")
        .trim()
        .toUpperCase()
        .slice(0, MAX_CARACTERES_CODIGO);
      if (!cod) return;
      const listaActual = mapaSedePorCartero.get(fila.colaborador_id) || [];
      if (!listaActual.includes(cod)) {
        listaActual.push(cod);
      }
      mapaSedePorCartero.set(fila.colaborador_id, listaActual);
    });

    carterosJornada = (carterosData || []).map((item) => {
      const entregaHoy = (entregasHoy || []).find(
        (e) => e.colaborador_id === item.id,
      );
      const codigosSedeCartero = mapaSedePorCartero.get(item.id) || [];
      const tieneSoloDejoEnSede = codigosSedeCartero.length > 0;

      // Dejar en sede NO cierra la jornada: solo queda cerrado si ya hizo cierre real
      const estaCerrado = !!entregaHoy && !tieneSoloDejoEnSede;

      let horaFormateada = null;
      if (estaCerrado && entregaHoy && entregaHoy.fecha) {
        const fechaObj = new Date(entregaHoy.fecha);
        horaFormateada = fechaObj.toLocaleTimeString([], {
          hour: "2-digit",
          minute: "2-digit",
        });
      }

      const entregados =
        estaCerrado && entregaHoy ? (entregaHoy.entregados ?? 0) : 0;
      const intentos =
        estaCerrado && entregaHoy ? (entregaHoy.intentos ?? 0) : 0;
      const devueltos = tieneSoloDejoEnSede
        ? codigosSedeCartero.length
        : entregaHoy
          ? (entregaHoy.devueltos ?? 0)
          : 0;
      const total =
        estaCerrado && entregaHoy
          ? (entregaHoy.total ?? entregados + devueltos + intentos)
          : devueltos;

      return {
        id: item.id,
        nombre: item.nombres,
        cargo: item.cargo,
        estado: estaCerrado ? "cerrado" : "pendiente",
        entregados,
        devueltos,
        intentos,
        total,
        hora: horaFormateada,
        tipoCierre: estaCerrado ? "MANUAL" : null,
        codigosDejoEnSede: codigosSedeCartero,
      };
    });

    renderizarTarjetasCarteros();
  } catch (error) {
    console.error("Error al cargar carteros:", error.message);
    notificarJornada("Error al cargar la información", "error");
  } finally {
    if (typeof ocultarSpinner === "function") {
      ocultarSpinner();
    }
  }
}

function filtrarCarteros() {
  const input = document.getElementById("input-buscar-cartero");
  textoBusquedaFiltro = input ? input.value.toLowerCase().trim() : "";
  renderizarTarjetasCarteros();
}

function renderizarTarjetasCarteros() {
  const contenedor = document.getElementById("contenedor-tarjetas-carteros");
  if (!contenedor) return;

  contenedor.innerHTML = "";

  const carterosFiltrados = carterosJornada.filter((c) =>
    c.nombre.toLowerCase().includes(textoBusquedaFiltro),
  );

  if (carterosFiltrados.length === 0) {
    contenedor.innerHTML = `
      <div class="col-span-full bg-white p-3 rounded-xl border border-slate-200 text-center text-slate-500 text-xs">
        No se encontraron carteros que coincidan con la búsqueda.
      </div>
    `;
    return;
  }

  const carterosOrdenados = [...carterosFiltrados].sort((a, b) => {
    if (a.estado === "pendiente" && b.estado !== "pendiente") return -1;
    if (a.estado !== "pendiente" && b.estado === "pendiente") return 1;
    return 0;
  });

  carterosOrdenados.forEach((c) => {
    const estaCerrado = c.estado === "cerrado";
    const entregados = c.entregados ?? 0;
    const devueltos = c.devueltos ?? 0;
    const intentos = c.intentos ?? 0;
    const total = c.total ?? entregados + devueltos + intentos;
    const tieneSedePendiente =
      !estaCerrado &&
      Array.isArray(c.codigosDejoEnSede) &&
      c.codigosDejoEnSede.length > 0;

    contenedor.innerHTML += `
      <div class="bg-white p-2 rounded-xl shadow-xs border ${estaCerrado ? "bg-slate-50/70 border-slate-200 opacity-80" : "border-slate-200 hover:border-red-300"} transition flex flex-col justify-between h-full text-center">
        <div>
          <div class="flex justify-between items-center mb-1.5 gap-1">
            <span class="text-[8px] font-bold text-slate-400 bg-slate-100 px-1.5 py-0.5 rounded uppercase truncate">#${c.id}</span>
            <span class="text-[8px] font-semibold px-1.5 py-0.5 rounded leading-none ${
              estaCerrado
                ? c.tipoCierre === "AUTOMATICO_8PM" ||
                  c.tipoCierre === "AUTOMATICO_7PM"
                  ? "bg-amber-100 text-amber-800"
                  : "bg-emerald-100 text-emerald-700 border border-emerald-200"
                : "bg-red-100 text-red-600 border border-red-200 animate-pulse"
            }">
              ${estaCerrado ? (c.tipoCierre === "AUTOMATICO_8PM" ? "8 PM" : c.tipoCierre === "AUTOMATICO_7PM" ? "7 PM" : "Cerrado") : "Pendiente"}
            </span>
          </div>

          <div class="flex flex-col items-center justify-center my-1.5 gap-1">
            <div class="w-8 h-8 flex-shrink-0 bg-blue-50 border border-blue-100 rounded-full overflow-hidden flex items-center justify-center p-0.5 shadow-xs">
              <img src="resources/avatar.png" alt="Avatar" class="w-full h-full object-cover">
            </div>
            <h3 class="text-[10px] font-bold text-slate-800 leading-tight line-clamp-2 px-1" title="${c.nombre}">
              ${c.nombre}
            </h3>
          </div>

          ${
            tieneSedePendiente
              ? `
            <div class="text-[9px] text-amber-800 bg-amber-50/90 px-1.5 py-1 rounded-md border border-amber-200 my-1 flex justify-between items-center">
              <span>En sede (Devueltos):</span>
              <b>${devueltos}</b>
            </div>
          `
              : ""
          }

          ${
            estaCerrado
              ? `
            <div class="text-[9px] text-slate-600 space-y-0.5 bg-slate-50 p-1.5 rounded-md border border-slate-200/80 my-1.5 text-left">
              <div class="flex justify-between"><span>Entregados:</span> <b class="text-slate-800">${entregados}</b></div>
              <div class="flex justify-between"><span>Devueltos:</span> <b class="text-rose-700">${devueltos}</b></div>
              <div class="flex justify-between"><span>Intentos:</span> <b class="text-amber-700">${intentos}</b></div>
              <div class="flex justify-between border-t pt-0.5 font-semibold text-slate-700"><span>Total:</span> <b class="text-blue-600">${total}</b></div>
              <div class="flex justify-between text-slate-400 text-[8px] border-t pt-0.5"><span>Hora:</span> <span>${c.hora || ""}</span></div>
            </div>
          `
              : ""
          }
        </div>

        <div class="mt-1.5">
          ${
            !estaCerrado
              ? `
            <div class="flex flex-col gap-1">
              <button type="button" onclick="abrirModalRendicion(${c.id})"
                class="w-full py-1 px-1.5 bg-red-50 text-red-600 font-semibold text-[9px] leading-tight rounded-lg hover:bg-red-600 hover:text-white transition flex items-center justify-center gap-1 border border-red-100 shadow-xs whitespace-nowrap">
                <i data-lucide="package-check" class="w-3 h-3 shrink-0"></i>
                <span>Cierre</span>
              </button>
              <button type="button" onclick="abrirModalDejoEnSede(${c.id})"
                class="w-full py-1 px-1.5 bg-amber-50 text-amber-700 font-semibold text-[9px] leading-tight rounded-lg hover:bg-amber-600 hover:text-white transition flex items-center justify-center gap-1 border border-amber-200 shadow-xs whitespace-nowrap"
                title="Pistolear envíos dejados en sede (no entregados)">
                <i data-lucide="scan-barcode" class="w-3 h-3 shrink-0"></i>
                <span>Dejó en sede</span>
              </button>
            </div>
          `
              : `
            <div class="text-center text-[9px] text-emerald-600 font-medium py-1 flex items-center justify-center gap-1 bg-emerald-50/50 rounded-lg border border-emerald-100">
              <i data-lucide="check-circle-2" class="w-3 h-3 text-emerald-500"></i> Listo
            </div>
          `
          }
        </div>
      </div>
    `;
  });

  if (typeof lucide !== "undefined") lucide.createIcons();
}

// Reloj y verificación del cierre automático a las 8:00 PM (20:00 hrs)
function verificarCierreAutomatico() {
  const ahora = new Date();
  const relojEl = document.getElementById("reloj-jornada");
  if (relojEl) relojEl.innerText = ahora.toLocaleTimeString();

  if (ahora.getHours() >= 20) {
    const badge = document.getElementById("badge-estado-jornada");
    if (badge) {
      badge.innerText = "Jornada Cerrada (8 PM)";
      badge.className =
        "text-[11px] font-medium px-2.5 py-1 rounded-lg bg-amber-100 text-amber-800";
    }

    let huboCambios = false;
    carterosJornada.forEach((c) => {
      if (c.estado === "pendiente") {
        const devueltosSede = Array.isArray(c.codigosDejoEnSede)
          ? c.codigosDejoEnSede.length
          : Number(c.devueltos) || 0;
        c.estado = "cerrado";
        c.entregados = 0;
        c.devueltos = devueltosSede;
        c.intentos = 0;
        c.total = devueltosSede;
        c.hora = "20:00";
        c.tipoCierre = "AUTOMATICO_8PM";
        huboCambios = true;
      }
    });

    if (huboCambios) {
      cerrarModalRendicion();
      renderizarTarjetasCarteros();
    }
  }
}

setInterval(verificarCierreAutomatico, 1000);
verificarCierreAutomatico();

function mostrarAvisoModal(texto) {
  const aviso = document.getElementById("mensaje-modal-rendicion");
  if (!aviso) return;
  aviso.innerText = texto;
  aviso.classList.remove("hidden");
}

function limpiarAvisoModal() {
  const aviso = document.getElementById("mensaje-modal-rendicion");
  if (!aviso) return;
  aviso.innerText = "";
  aviso.classList.add("hidden");
}

function limpiarCamposModalRendicion() {
  const inputCarteroId = document.getElementById("input-cartero-id");
  if (inputCarteroId) inputCarteroId.value = "";

  const inputEntregados = document.getElementById("input-entregados");
  if (inputEntregados) inputEntregados.value = "";

  const inputCodDevuelto = document.getElementById("input-codigo-devuelto");
  if (inputCodDevuelto) inputCodDevuelto.value = "";

  const inputCodIntento = document.getElementById("input-codigo-intento");
  if (inputCodIntento) inputCodIntento.value = "";

  codigosDevueltos = [];
  codigosIntentos = [];

  limpiarAvisoModal();
  renderizarTablaCodigos();
  actualizarContadorEntregados();
  calcularTotalModal();
}

function obtenerCodigosDevueltosPlano() {
  return (Array.isArray(codigosDevueltos) ? codigosDevueltos : []).map(
    (item) =>
      typeof item === "string"
        ? item.trim().toUpperCase().slice(0, MAX_CARACTERES_CODIGO)
        : String(item?.codigo || "")
            .trim()
            .toUpperCase()
            .slice(0, MAX_CARACTERES_CODIGO),
  );
}

async function abrirModalRendicion(id) {
  carteroEnEdicion = carterosJornada.find((c) => c.id === id);
  if (!carteroEnEdicion || carteroEnEdicion.estado === "cerrado") return;

  limpiarCamposModalRendicion();

  const titulo = document.getElementById("modal-titulo-cartero");
  if (titulo) titulo.innerText = `Rendición: ${carteroEnEdicion.nombre}`;

  const inputCarteroId = document.getElementById("input-cartero-id");
  if (inputCarteroId) inputCarteroId.value = id;

  const modal = document.getElementById("modal-rendicion");
  if (modal) {
    modal.classList.remove("hidden");
    modal.classList.add("flex");
  }

  if (typeof lucide !== "undefined") lucide.createIcons();

  // Traer los envíos que dejó en sede (NO_ENTREGADO) y bloquear su eliminación en el cierre
  try {
    const sb = obtenerClienteSupabaseJornada();
    const hoyInicio = new Date();
    hoyInicio.setHours(0, 0, 0, 0);

    const { data: detallesSede, error } = await sb
      .from("detalle_entregas")
      .select("codigo")
      .eq("colaborador_id", carteroEnEdicion.id)
      .eq("estado", "NO_ENTREGADO")
      .gte("fecha", hoyInicio.toISOString());

    if (error) throw error;

    const codigosSedeBD = (detallesSede || [])
      .map((r) =>
        String(r.codigo || "")
          .trim()
          .toUpperCase()
          .slice(0, MAX_CARACTERES_CODIGO),
      )
      .filter(Boolean);

    const codigosSedeUnicos = [
      ...new Set([
        ...(Array.isArray(carteroEnEdicion.codigosDejoEnSede)
          ? carteroEnEdicion.codigosDejoEnSede
          : []),
        ...codigosSedeBD,
      ]),
    ];

    carteroEnEdicion.codigosDejoEnSede = codigosSedeUnicos;
    codigosDevueltos = codigosSedeUnicos.map((codigo) => ({
      codigo,
      desdeSede: true,
    }));

    renderizarTablaCodigos();
    calcularTotalModal();
  } catch (err) {
    console.warn("No se pudieron cargar envíos de sede al abrir cierre:", err);
  }

  const inputEntregados = document.getElementById("input-entregados");
  if (inputEntregados) inputEntregados.focus();
}

function cerrarModalRendicion() {
  limpiarCamposModalRendicion();
  carteroEnEdicion = null;

  const modal = document.getElementById("modal-rendicion");
  if (modal) {
    modal.classList.add("hidden");
    modal.classList.remove("flex");
  }
}

// Impide que un Enter accidental guarde el cierre al escribir entregados
function bloquearEnterEnEntregados(event) {
  if (event.key === "Enter") {
    event.preventDefault();
    event.stopPropagation();
  }
}

function formatearInputCodigo(input) {
  if (!input) return;
  const limpio = input.value
    .replace(/[\r\n]+/g, "")
    .trimStart()
    .toUpperCase()
    .slice(0, MAX_CARACTERES_CODIGO);

  if (input.value !== limpio) {
    input.value = limpio;
  }
}

function manejarEnterCodigo(event, tipo) {
  if (event.key === "Enter") {
    event.preventDefault();
    event.stopPropagation();
    agregarCodigo(tipo);
  }
}

function actualizarContadorEntregados() {
  const inputEntregados = document.getElementById("input-entregados");
  const countEntregados = document.getElementById("count-entregados");
  const entregados = inputEntregados
    ? Math.max(0, parseInt(inputEntregados.value, 10) || 0)
    : 0;
  if (countEntregados) countEntregados.innerText = entregados;
}

function calcularTotalModal() {
  const inputEntregados = document.getElementById("input-entregados");
  const entregados = inputEntregados
    ? Math.max(0, parseInt(inputEntregados.value, 10) || 0)
    : 0;
  const devueltos = Array.isArray(codigosDevueltos)
    ? codigosDevueltos.length
    : 0;
  const intentos = Array.isArray(codigosIntentos) ? codigosIntentos.length : 0;

  const total = entregados + devueltos + intentos;
  const labelTotal = document.getElementById("label-total-modal");
  if (labelTotal) labelTotal.innerText = total;
}

function agregarCodigo(tipo) {
  const inputId =
    tipo === "devueltos" ? "input-codigo-devuelto" : "input-codigo-intento";
  const input = document.getElementById(inputId);
  if (!input) return;

  const codigo = input.value
    .replace(/[\r\n]+/g, "")
    .trim()
    .toUpperCase()
    .slice(0, MAX_CARACTERES_CODIGO);

  limpiarAvisoModal();

  if (!codigo) {
    input.value = "";
    input.focus();
    return;
  }

  const devueltosPlanos = obtenerCodigosDevueltosPlano();
  if (devueltosPlanos.includes(codigo) || codigosIntentos.includes(codigo)) {
    mostrarAvisoModal(`El código "${codigo}" ya fue agregado en este cierre.`);
    input.value = "";
    input.focus();
    return;
  }

  if (tipo === "devueltos") {
    codigosDevueltos.push({ codigo, desdeSede: false });
  } else {
    codigosIntentos.push(codigo);
  }

  input.value = "";
  input.focus();
  renderizarTablaCodigos();
  calcularTotalModal();
}

function eliminarCodigoPorTipo(tipo, codigo) {
  limpiarAvisoModal();

  if (tipo === "devueltos") {
    const objetivo = codigosDevueltos.find(
      (item) => (typeof item === "string" ? item : item.codigo) === codigo,
    );
    if (objetivo && typeof objetivo === "object" && objetivo.desdeSede) {
      mostrarAvisoModal(
        `El código "${codigo}" fue dejado en sede y no se puede eliminar en el cierre.`,
      );
      return;
    }
    codigosDevueltos = codigosDevueltos.filter(
      (item) => (typeof item === "string" ? item : item.codigo) !== codigo,
    );
  } else {
    codigosIntentos = codigosIntentos.filter((c) => c !== codigo);
  }

  renderizarTablaCodigos();
  calcularTotalModal();
}

function renderizarTablaCodigos() {
  const tbody = document.getElementById("tabla-codigos-rendicion");
  const countDev = document.getElementById("count-devueltos");
  const countInt = document.getElementById("count-intentos");
  const countTotalCod = document.getElementById("count-total-codigos");

  if (countDev) countDev.innerText = codigosDevueltos.length;
  if (countInt) countInt.innerText = codigosIntentos.length;

  const filas = [
    ...codigosDevueltos.map((item) => {
      const cod = typeof item === "string" ? item : item.codigo;
      const desdeSede = typeof item === "object" && !!item.desdeSede;
      return {
        codigo: cod,
        tipo: "devueltos",
        desdeSede,
        etiqueta: desdeSede ? "Devuelto (En sede)" : "Devuelto",
        badgeClass: desdeSede
          ? "bg-amber-100 text-amber-800 border border-amber-200"
          : "bg-rose-100 text-rose-700 border border-rose-200",
      };
    }),
    ...codigosIntentos.map((codigo) => ({
      codigo,
      tipo: "intentos",
      desdeSede: false,
      etiqueta: "Intento de entrega",
      badgeClass: "bg-amber-100 text-amber-800 border border-amber-200",
    })),
  ];

  if (countTotalCod) {
    countTotalCod.innerText = `${filas.length} ${filas.length === 1 ? "código" : "códigos"}`;
  }

  if (!tbody) return;

  if (filas.length === 0) {
    tbody.innerHTML = `
      <tr>
        <td colspan="4" class="py-3 px-2 text-center text-[10px] text-slate-400">
          Aún no hay códigos de devueltos ni intentos agregados.
        </td>
      </tr>
    `;
    return;
  }

  tbody.innerHTML = filas
    .map(
      (item, idx) => `
      <tr class="hover:bg-slate-50/80 transition">
        <td class="py-1.5 px-2 text-[10px] text-slate-400 font-medium">${idx + 1}</td>
        <td class="py-1.5 px-2 font-mono text-[11px] font-semibold text-slate-800">${item.codigo}</td>
        <td class="py-1.5 px-2">
          <span class="inline-block text-[10px] font-semibold px-1.5 py-0.5 rounded ${item.badgeClass}">
            ${item.etiqueta}
          </span>
        </td>
        <td class="py-1.5 px-2 text-right">
          ${
            item.desdeSede
              ? `<span title="Dejado en sede (no se puede eliminar)" class="text-[9px] text-amber-700 font-semibold px-1">Sede</span>`
              : `<button type="button" onclick="eliminarCodigoPorTipo('${item.tipo}', '${item.codigo}')"
                  title="Quitar código"
                  class="text-slate-400 hover:text-rose-600 font-bold text-xs px-1 transition">&times;</button>`
          }
        </td>
      </tr>
    `,
    )
    .join("");
}

function setEstadoGuardandoRendicion(guardando) {
  const btnSubmit = document.getElementById("btn-guardar-rendicion");
  const btnCancelar = document.getElementById("btn-cancelar-rendicion");
  const btnCerrar = document.getElementById("btn-cerrar-modal-rendicion");
  const spinner = document.getElementById("spinner-guardar-rendicion");
  const textoBtn = document.getElementById("texto-guardar-rendicion");

  if (btnSubmit) btnSubmit.disabled = guardando;
  if (btnCancelar) btnCancelar.disabled = guardando;
  if (btnCerrar) btnCerrar.disabled = guardando;

  if (spinner) {
    spinner.classList.toggle("hidden", !guardando);
  }
  if (textoBtn) {
    textoBtn.innerText = guardando ? "Guardando..." : "Guardar Cierre";
  }
}

async function guardarRendicionCartero(e) {
  e.preventDefault();
  if (!carteroEnEdicion) return;

  setEstadoGuardandoRendicion(true);

  const entregados = Math.max(
    0,
    parseInt(document.getElementById("input-entregados")?.value, 10) || 0,
  );

  try {
    const sb = obtenerClienteSupabaseJornada();
    const hoyInicio = new Date();
    hoyInicio.setHours(0, 0, 0, 0);
    const fechaCierre = new Date().toISOString();

    // 1. Traer lo que ya había dejado en sede hoy en detalle_entregas (NO_ENTREGADO)
    const { data: detallesSedeHoy, error: errorSede } = await sb
      .from("detalle_entregas")
      .select("codigo")
      .eq("colaborador_id", carteroEnEdicion.id)
      .eq("estado", "NO_ENTREGADO")
      .gte("fecha", hoyInicio.toISOString());

    if (errorSede) throw errorSede;

    const codigosSede = (detallesSedeHoy || [])
      .map((r) =>
        String(r.codigo || "")
          .trim()
          .toUpperCase()
          .slice(0, MAX_CARACTERES_CODIGO),
      )
      .filter(Boolean);

    const codigosModal = obtenerCodigosDevueltosPlano().filter(Boolean);

    // Garantizar que los dejados en sede se mantengan y se sumen los nuevos no entregados al cierre
    const listaDevueltos = [...new Set([...codigosSede, ...codigosModal])];
    const listaIntentos = [
      ...new Set(
        (Array.isArray(codigosIntentos) ? codigosIntentos : [])
          .map((c) =>
            String(c || "")
              .trim()
              .toUpperCase()
              .slice(0, MAX_CARACTERES_CODIGO),
          )
          .filter(Boolean),
      ),
    ];

    const totalDevueltos = listaDevueltos.length;
    const totalIntentos = listaIntentos.length;
    const totalCalculado = entregados + totalDevueltos + totalIntentos;

    // 2. Verificar si ya existe registro hoy en `entregas`
    const { data: registrosExistentes, error: errorConsulta } = await sb
      .from("entregas")
      .select("id, fecha")
      .eq("colaborador_id", carteroEnEdicion.id)
      .gte("fecha", hoyInicio.toISOString())
      .order("id", { ascending: false })
      .limit(1);

    if (errorConsulta) throw errorConsulta;

    let entregaId = null;

    if (registrosExistentes && registrosExistentes.length > 0) {
      entregaId = registrosExistentes[0].id;

      const { error: errorUpdate } = await sb
        .from("entregas")
        .update({
          entregados,
          devueltos: totalDevueltos,
          intentos: totalIntentos,
          total: totalCalculado,
          fecha: fechaCierre,
        })
        .eq("id", entregaId);

      if (errorUpdate) throw errorUpdate;

      const { error: errorLimpiar } = await sb
        .from("detalle_entregas")
        .delete()
        .eq("colaborador_id", carteroEnEdicion.id)
        .in("estado", ["DEVUELTO", "NO_ENTREGADO", "INTENTO ENTREGA"])
        .gte("fecha", hoyInicio.toISOString());

      if (errorLimpiar) throw errorLimpiar;
    } else {
      const { data: entregaCreada, error: errorEntrega } = await sb
        .from("entregas")
        .insert([
          {
            colaborador_id: carteroEnEdicion.id,
            entregados,
            devueltos: totalDevueltos,
            intentos: totalIntentos,
            total: totalCalculado,
            fecha: fechaCierre,
          },
        ])
        .select("id")
        .single();

      if (errorEntrega) {
        if (errorEntrega.code === "23505") {
          throw new Error(
            "Ya existe un registro registrado para hoy en la base de datos.",
          );
        }
        throw errorEntrega;
      }
      entregaId = entregaCreada.id;
    }

    // 3. Insertar detalle consolidado (los de sede + nuevos devueltos + intentos)
    const filasDetalle = [
      ...listaDevueltos.map((codigo) => ({
        entrega_id: entregaId,
        colaborador_id: carteroEnEdicion.id,
        codigo,
        estado: "DEVUELTO",
        fecha: fechaCierre,
      })),
      ...listaIntentos.map((codigo) => ({
        entrega_id: entregaId,
        colaborador_id: carteroEnEdicion.id,
        codigo,
        estado: "INTENTO ENTREGA",
        fecha: fechaCierre,
      })),
    ];

    if (filasDetalle.length > 0) {
      const { error: errorDetalle } = await sb
        .from("detalle_entregas")
        .insert(filasDetalle);

      if (errorDetalle) throw errorDetalle;
    }

    const ahora = new Date();
    carteroEnEdicion.entregados = entregados;
    carteroEnEdicion.devueltos = totalDevueltos;
    carteroEnEdicion.intentos = totalIntentos;
    carteroEnEdicion.codigosDevueltos = [...listaDevueltos];
    carteroEnEdicion.codigosDejoEnSede = [];
    carteroEnEdicion.codigosIntentos = [...listaIntentos];
    carteroEnEdicion.total = totalCalculado;
    carteroEnEdicion.estado = "cerrado";
    carteroEnEdicion.hora = ahora.toLocaleTimeString([], {
      hour: "2-digit",
      minute: "2-digit",
    });
    carteroEnEdicion.tipoCierre = "MANUAL";

    notificarJornada("¡Rendición y detalle guardados con éxito!", "success");
    cerrarModalRendicion();
    renderizarTarjetasCarteros();
    await actualizarContadorBarraDevueltos();
  } catch (error) {
    console.error("Error al guardar la rendición:", error);
    const mensaje = error?.message || "Error inesperado al guardar.";
    notificarJornada("Error al guardar: " + mensaje, "error");
  } finally {
    setEstadoGuardandoRendicion(false);
  }
}

let listaTodosDevueltos = [];

function obtenerClienteSupabaseListaDevueltos() {
  return (
    (typeof obtenerClienteSupabase === "function" &&
      obtenerClienteSupabase()) ||
    window.supabaseClient ||
    window.supabase ||
    (typeof supabase !== "undefined" ? supabase : null)
  );
}




async function actualizarContadorBarraDevueltos() {
  const badge = document.getElementById("badge-total-devueltos-barra");
  if (!badge) return;

  try {
    const devueltosHoy = await obtenerPaquetesDevueltos(true);
    badge.innerText = devueltosHoy.length;
  } catch (err) {
    console.warn("No se pudo actualizar contador de devueltos:", err);
  }
}

function cerrarModalPaquetesDevueltos() {
  const modal = document.getElementById("modal-paquetes-devueltos");
  if (modal) {
    modal.classList.add("hidden");
    modal.classList.remove("flex");
  }
}

async function abrirModalPaquetesDevueltos() {
  const modal = document.getElementById("modal-paquetes-devueltos");
  const tbody = document.getElementById("tabla-todos-devueltos");
  const inputBuscar = document.getElementById("input-buscar-devuelto");

  if (inputBuscar) inputBuscar.value = "";

  if (modal) {
    modal.classList.remove("hidden");
    modal.classList.add("flex");
  }
  if (typeof lucide !== "undefined") lucide.createIcons();

  if (tbody) {
    tbody.innerHTML = `
      <tr>
        <td colspan="5" class="py-6 px-3 text-center text-[11px] text-slate-400">
          Consultando paquetes devueltos...
        </td>
      </tr>
    `;
  }

  try {
    listaTodosDevueltos = await obtenerPaquetesDevueltos(false);
    renderizarTablaDevueltos(listaTodosDevueltos);
  } catch (error) {
    console.error("Error al obtener paquetes devueltos:", error);
    if (tbody) {
      tbody.innerHTML = `
        <tr>
          <td colspan="5" class="py-5 px-3 text-center text-[11px] text-rose-600">
            Error al cargar los paquetes devueltos.
          </td>
        </tr>
      `;
    }
  }
}

async function obtenerPaquetesDevueltos(soloHoy = false) {
  const sb = obtenerClienteSupabaseListaDevueltos();
  if (!sb) {
    throw new Error("No se encontró el cliente de Supabase.");
  }

  let query = sb
    .from("detalle_entregas")
    .select("id, entrega_id, colaborador_id, codigo, estado, fecha")
    .order("fecha", { ascending: false });

  if (soloHoy) {
    const hoyInicio = new Date();
    hoyInicio.setHours(0, 0, 0, 0);
    query = query.gte("fecha", hoyInicio.toISOString());
  }

  const { data, error } = await query;
  if (error) throw error;

  const filas = Array.isArray(data) ? data : [];
  if (filas.length === 0) return [];

  const mapaNombres = new Map(
    (Array.isArray(carterosJornada) ? carterosJornada : []).map((c) => [
      String(c.id),
      c.nombre,
    ]),
  );

  const idsFaltantes = [
    ...new Set(
      filas
        .map((r) => r.colaborador_id)
        .filter(
          (id) =>
            id !== null &&
            id !== undefined &&
            !mapaNombres.has(String(id)),
        ),
    ),
  ];

  if (idsFaltantes.length > 0) {
    const { data: colabsData, error: errorColabs } = await sb
      .from("colaborador")
      .select("id, nombres")
      .in("id", idsFaltantes);

    if (!errorColabs && Array.isArray(colabsData)) {
      colabsData.forEach((col) => {
        mapaNombres.set(String(col.id), col.nombres);
      });
    }
  }

  return filas.map((item) => {
    const nombreCartero =
      mapaNombres.get(String(item.colaborador_id)) ||
      `ID #${item.colaborador_id ?? "-"}`;

    return {
      ...item,
      nombreCartero,
      colaborador_nombre: nombreCartero,
      estadoTexto: item.estado || "SIN ESTADO",
    };
  });
}

function filtrarTablaDevueltos() {
  const texto = (document.getElementById("input-buscar-devuelto")?.value || "")
    .toLowerCase()
    .trim();

  if (!texto) {
    renderizarTablaDevueltos(listaTodosDevueltos);
    return;
  }

  const filtrados = listaTodosDevueltos.filter(
    (item) =>
      (item.codigo || "").toLowerCase().includes(texto) ||
      (item.nombreCartero || "").toLowerCase().includes(texto) ||
      (item.estadoTexto || "").toLowerCase().includes(texto),
  );

  renderizarTablaDevueltos(filtrados);
}

function renderizarTablaDevueltos(filas) {
  const tbody = document.getElementById("tabla-todos-devueltos");
  const contador = document.getElementById("contador-modal-devueltos");

  if (contador) {
    contador.innerText = `${filas.length} ${filas.length === 1 ? "paquete" : "paquetes"}`;
  }

  if (!tbody) return;

  if (!filas || filas.length === 0) {
    tbody.innerHTML = `
      <tr>
        <td colspan="5" class="py-6 px-3 text-center text-[11px] text-slate-400">
          No hay paquetes para mostrar.
        </td>
      </tr>
    `;
    return;
  }

  tbody.innerHTML = filas
    .map((item, index) => {
      const fechaObj = item.fecha ? new Date(item.fecha) : null;
      const fechaTexto =
        fechaObj && !Number.isNaN(fechaObj.getTime())
          ? fechaObj.toLocaleString("es-PE", {
              timeZone: "America/Lima",
              day: "2-digit",
              month: "2-digit",
              year: "numeric",
              hour: "2-digit",
              minute: "2-digit",
            })
          : "-";

      return `
        <tr class="hover:bg-slate-50 transition">
          <td class="py-1.5 px-2.5 text-[10px] text-slate-400 font-medium">${index + 1}</td>
          <td class="py-1.5 px-2.5 font-mono text-[11px] font-bold text-slate-800">${item.codigo}</td>
          <td class="py-1.5 px-2.5 text-[11px] text-slate-700 font-medium">${item.nombreCartero}</td>
          <td class="py-1.5 px-2.5">
            <span class="inline-block text-[10px] font-semibold px-2 py-0.5 rounded bg-slate-100 text-slate-700 border border-slate-200">${item.estadoTexto}</span>
          </td>
          <td class="py-1.5 px-2.5 text-[10px] text-slate-500">${fechaTexto}</td>
        </tr>
      `;
    })
    .join("");
}





// ==========================================
// MODAL "DEJÓ EN SEDE" (PISTOLEO = NO ENTREGADO -> DEVUELTOS)
// ==========================================
let estadoModalSede = {
  carteroId: null,
  codigos: [],
};

async function consultarCodigosSedeHoy(clienteSupabase, carteroId) {
  if (!clienteSupabase || !carteroId) return [];

  const hoyInicio = new Date();
  hoyInicio.setHours(0, 0, 0, 0);

  const { data, error } = await clienteSupabase
    .from("detalle_entregas")
    .select("codigo")
    .eq("colaborador_id", carteroId)
    .eq("estado", "NO_ENTREGADO")
    .gte("fecha", hoyInicio.toISOString())
    .order("id", { ascending: false });

  if (error) {
    console.warn("No se pudieron consultar códigos de sede de hoy:", error);
    return [];
  }

  return [
    ...new Set(
      (data || [])
        .map((fila) =>
          String(fila.codigo || "")
            .trim()
            .toUpperCase()
            .slice(0, MAX_CARACTERES_CODIGO),
        )
        .filter(Boolean),
    ),
  ];
}

function asegurarModalDejoEnSede() {
  if (document.getElementById("modal-dejo-en-sede")) return;

  const modalHTML = `
    <div id="modal-dejo-en-sede" class="fixed inset-0 z-50 hidden bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-3">
      <div class="bg-white rounded-2xl shadow-xl border border-slate-200 w-full max-w-md overflow-hidden">
        <div class="px-4 py-3 bg-amber-50 border-b border-amber-100 flex items-center justify-between">
          <div>
            <h3 class="text-sm font-bold text-slate-800 flex items-center gap-1.5">
              <span>Dejó en sede</span>
              <span class="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-rose-100 text-rose-700 border border-rose-200">
                No entregado (Devueltos)
              </span>
            </h3>
            <p id="sede-subtitulo-cartero" class="text-[11px] text-slate-600 mt-0.5"></p>
          </div>
          <button type="button" onclick="cerrarModalDejoEnSede()" class="text-slate-400 hover:text-slate-700 text-lg leading-none px-1">&times;</button>
        </div>

        <div class="p-4 space-y-3">
          <div>
            <label for="input-pistola-sede" class="block text-[11px] font-semibold text-slate-700 mb-1">
              Pistolear o ingresar código de envío
            </label>
            <div class="flex gap-2">
              <input
                type="text"
                id="input-pistola-sede"
                autocomplete="off"
                placeholder="Pistolea aquí y presiona Enter..."
                class="flex-1 px-3 py-2 text-xs border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-500 font-mono uppercase"
              />
              <button
                type="button"
                onclick="agregarCodigoSedeDesdeInput()"
                class="px-3 py-2 bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold rounded-lg transition">
                Agregar
              </button>
            </div>
            <p id="sede-mensaje-estado" class="text-[10px] text-slate-500 mt-1 min-h-[14px]"></p>
          </div>

          <div class="border border-slate-200 rounded-xl overflow-hidden">
            <div class="bg-slate-50 px-3 py-1.5 border-b border-slate-200 flex justify-between items-center text-[11px]">
              <span class="font-semibold text-slate-700">Envíos dejados en sede (Devueltos)</span>
              <span id="sede-contador-codigos" class="font-bold text-amber-700 bg-amber-100 px-2 py-0.5 rounded-full">0</span>
            </div>
            <ul id="lista-codigos-sede" class="max-h-44 overflow-y-auto divide-y divide-slate-100 text-xs">
              <li class="p-3 text-center text-slate-400 text-[11px]">Aún no se han pistoleado envíos.</li>
            </ul>
          </div>
        </div>

        <div class="px-4 py-3 bg-slate-50 border-t border-slate-200 flex justify-end gap-2">
          <button
            type="button"
            onclick="cerrarModalDejoEnSede()"
            class="px-3 py-1.5 text-xs font-semibold text-slate-600 bg-white border border-slate-300 rounded-lg hover:bg-slate-100 transition">
            Cancelar
          </button>
          <button
            type="button"
            id="btn-guardar-sede"
            onclick="guardarEnviosDejadosEnSede()"
            class="px-4 py-1.5 text-xs font-semibold text-white bg-rose-600 hover:bg-rose-700 rounded-lg transition shadow-xs">
            Registrar como No Entregado
          </button>
        </div>
      </div>
    </div>
  `;

  document.body.insertAdjacentHTML("beforeend", modalHTML);

  const inputPistola = document.getElementById("input-pistola-sede");
  if (inputPistola && !inputPistola.dataset.listenerAttached) {
    inputPistola.dataset.listenerAttached = "true";
    inputPistola.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        agregarCodigoSedeDesdeInput();
      }
    });
  }
}

window.abrirModalDejoEnSede = async function (carteroId) {
  asegurarModalDejoEnSede();

  const cartero = Array.isArray(carterosJornada)
    ? carterosJornada.find((item) => String(item.id) === String(carteroId))
    : null;

  if (!cartero || cartero.estado === "cerrado") {
    notificarJornada(
      "No se encontró la información del cartero o ya está cerrado.",
      "error",
    );
    return;
  }

  estadoModalSede = {
    carteroId: cartero.id,
    codigos: Array.isArray(cartero.codigosDejoEnSede)
      ? [...cartero.codigosDejoEnSede]
      : [],
  };

  const subtitulo = document.getElementById("sede-subtitulo-cartero");
  if (subtitulo) {
    subtitulo.innerText = `Cartero: ${cartero.nombre} (#${cartero.id}) — Se suma a Devueltos y no cierra jornada.`;
  }

  const msg = document.getElementById("sede-mensaje-estado");
  if (msg) {
    msg.className = "text-[10px] text-slate-500 mt-1 min-h-[14px]";
    msg.innerText = "";
  }

  renderizarListaCodigosSede();

  const modal = document.getElementById("modal-dejo-en-sede");
  modal?.classList.remove("hidden");

  const sb = obtenerClienteSupabaseJornada();
  if (sb) {
    const codigosBD = await consultarCodigosSedeHoy(sb, cartero.id);
    if (codigosBD.length > 0) {
      estadoModalSede.codigos = [
        ...new Set([...estadoModalSede.codigos, ...codigosBD]),
      ];
      renderizarListaCodigosSede();
    }
  }

  setTimeout(() => {
    const input = document.getElementById("input-pistola-sede");
    if (input) {
      input.value = "";
      input.focus();
    }
  }, 50);
};

window.cerrarModalDejoEnSede = function () {
  const modal = document.getElementById("modal-dejo-en-sede");
  modal?.classList.add("hidden");
  estadoModalSede = { carteroId: null, codigos: [] };
};

window.agregarCodigoSedeDesdeInput = function () {
  const input = document.getElementById("input-pistola-sede");
  const msg = document.getElementById("sede-mensaje-estado");
  if (!input) return;

  const codigo = input.value
    .replace(/[\r\n]+/g, "")
    .trim()
    .toUpperCase()
    .slice(0, MAX_CARACTERES_CODIGO);
  if (!codigo) return;

  if (estadoModalSede.codigos.includes(codigo)) {
    if (msg) {
      msg.className =
        "text-[10px] text-amber-600 font-medium mt-1 min-h-[14px]";
      msg.innerText = `El código "${codigo}" ya fue pistoleado en esta lista.`;
    }
    input.select();
    return;
  }

  estadoModalSede.codigos.unshift(codigo);
  input.value = "";
  input.focus();

  if (msg) {
    msg.className =
      "text-[10px] text-emerald-600 font-medium mt-1 min-h-[14px]";
    msg.innerText = `Agregado "${codigo}" a Devueltos.`;
  }

  renderizarListaCodigosSede();
};

window.eliminarCodigoSede = function (index) {
  estadoModalSede.codigos.splice(index, 1);
  renderizarListaCodigosSede();
  document.getElementById("input-pistola-sede")?.focus();
};

function renderizarListaCodigosSede() {
  const lista = document.getElementById("lista-codigos-sede");
  const contador = document.getElementById("sede-contador-codigos");
  if (!lista) return;

  if (contador) {
    contador.innerText = String(estadoModalSede.codigos.length);
  }

  if (estadoModalSede.codigos.length === 0) {
    lista.innerHTML = `<li class="p-3 text-center text-slate-400 text-[11px]">Aún no se han pistoleado envíos.</li>`;
    return;
  }

  lista.innerHTML = estadoModalSede.codigos
    .map(
      (cod, idx) => `
      <li class="px-3 py-1.5 flex items-center justify-between gap-2 hover:bg-slate-50">
        <div class="flex items-center gap-2 min-w-0">
          <span class="font-mono font-semibold text-slate-800 truncate">${cod}</span>
          <span class="text-[9px] px-1.5 py-0.5 rounded bg-rose-50 text-rose-700 border border-rose-200 font-semibold shrink-0">
            No entregado
          </span>
        </div>
        <button
          type="button"
          onclick="eliminarCodigoSede(${idx})"
          class="text-slate-400 hover:text-rose-600 text-xs font-bold px-1.5"
          title="Quitar código">
          &times;
        </button>
      </li>
    `,
    )
    .join("");
}

window.guardarEnviosDejadosEnSede = async function () {
  if (!estadoModalSede.carteroId) return;

  if (estadoModalSede.codigos.length === 0) {
    notificarJornada("¡Pistolea al menos un envío antes de guardar!", "error");
    document.getElementById("input-pistola-sede")?.focus();
    return;
  }

  const btnGuardar = document.getElementById("btn-guardar-sede");
  if (btnGuardar) {
    btnGuardar.disabled = true;
    btnGuardar.innerText = "Guardando...";
  }

  try {
    const codigosUnicos = [
      ...new Set(
        estadoModalSede.codigos
          .map((c) =>
            String(c || "")
              .trim()
              .toUpperCase()
              .slice(0, MAX_CARACTERES_CODIGO),
          )
          .filter(Boolean),
      ),
    ];
    const cantidadSede = codigosUnicos.length;
    const fechaRegistro = new Date().toISOString();
    const hoyInicio = new Date();
    hoyInicio.setHours(0, 0, 0, 0);

    const cartero = Array.isArray(carterosJornada)
      ? carterosJornada.find(
          (item) => String(item.id) === String(estadoModalSede.carteroId),
        )
      : null;

    const sb = obtenerClienteSupabaseJornada();

    if (sb) {
      const { error: errorBorrarPrevios } = await sb
        .from("detalle_entregas")
        .delete()
        .eq("colaborador_id", estadoModalSede.carteroId)
        .eq("estado", "NO_ENTREGADO")
        .gte("fecha", hoyInicio.toISOString());

      if (errorBorrarPrevios) throw errorBorrarPrevios;

      const filasDetalle = codigosUnicos.map((codigo) => ({
        entrega_id: null,
        colaborador_id: estadoModalSede.carteroId,
        codigo,
        estado: "NO_ENTREGADO",
        fecha: fechaRegistro,
      }));

      const { error: errorDetalle } = await sb
        .from("detalle_entregas")
        .insert(filasDetalle);

      if (errorDetalle) throw errorDetalle;
    }

    if (cartero) {
      cartero.codigosDejoEnSede = [...codigosUnicos];
      cartero.devueltos = cantidadSede;
      cartero.total =
        (Number(cartero.entregados) || 0) +
        (Number(cartero.devueltos) || 0) +
        (Number(cartero.intentos) || 0);
      cartero.estado = "pendiente";
    }

    renderizarTarjetasCarteros();
    await actualizarContadorBarraDevueltos();

    notificarJornada(
      `¡Se guardaron ${cantidadSede} envío(s) como Devueltos para ${cartero?.nombre || "el cartero"}!`,
      "success",
    );
    cerrarModalDejoEnSede();
  } catch (err) {
    console.error("Error al registrar envíos dejados en sede:", err);
    notificarJornada(
      "Error al guardar en sede: " + (err?.message || "Error inesperado."),
      "error",
    );
  } finally {
    if (btnGuardar) {
      btnGuardar.disabled = false;
      btnGuardar.innerText = "Registrar como No Entregado";
    }
  }
};
