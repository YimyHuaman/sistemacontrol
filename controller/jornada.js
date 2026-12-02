// Variable global para almacenar los carteros de la jornada actual
let carterosJornada = [];
let carteroEnEdicion = null;
let textoBusquedaFiltro = "";

const MAX_CARACTERES_CODIGO = 20;
let codigosDevueltos = [];
let codigosIntentos = [];

// Llamada automáticamente por el router al abrir "jornada"
window.cargarMensajeros = async function () {
  await obtenerCarterosDesdeSupabase();
  verificarCierreAutomatico();
};

async function obtenerCarterosDesdeSupabase() {
  if (typeof mostrarSpinner === "function") {
    mostrarSpinner("Cargando carteros y estados...");
  }

  try {
    const { data: carterosData, error: errorCarteros } =
      await window.supabaseClient
        .from("colaborador")
        .select("*")
        .eq("cargo", "MENSAJERO")
        .order("id", { ascending: true });

    if (errorCarteros) throw errorCarteros;

    const hoyInicio = new Date();
    hoyInicio.setHours(0, 0, 0, 0);

    const { data: entregasHoy, error: errorEntregas } =
      await window.supabaseClient
        .from("entregas")
        .select("*")
        .gte("fecha", hoyInicio.toISOString());

    if (errorEntregas) throw errorEntregas;

    carterosJornada = (carterosData || []).map((item) => {
      const entregaHoy = (entregasHoy || []).find(
        (e) => e.colaborador_id === item.id,
      );
      const estaCerrado = !!entregaHoy;

      let horaFormateada = null;
      if (entregaHoy && entregaHoy.fecha) {
        const fechaObj = new Date(entregaHoy.fecha);
        horaFormateada = fechaObj.toLocaleTimeString([], {
          hour: "2-digit",
          minute: "2-digit",
        });
      }

      const entregados = entregaHoy ? (entregaHoy.entregados ?? 0) : 0;
      const devueltos = entregaHoy ? (entregaHoy.devueltos ?? 0) : 0;
      const intentos = entregaHoy ? (entregaHoy.intentos ?? 0) : 0;
      const total = entregaHoy
        ? (entregaHoy.total ?? entregados + devueltos + intentos)
        : 0;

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
      };
    });

    renderizarTarjetasCarteros();
  } catch (error) {
    console.error("Error al cargar carteros:", error.message);
    if (window.mostrarToast) {
      window.mostrarToast("Error al cargar la información", "error");
    } else {
      alert("Error al cargar los datos: " + error.message);
    }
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
            <button type="button" onclick="abrirModalRendicion(${c.id})" 
              class="w-full py-1.5 bg-red-50 text-red-600 font-semibold text-[10px] rounded-lg hover:bg-red-600 hover:text-white transition flex items-center justify-center gap-1 border border-red-100 shadow-xs">
              <i data-lucide="package-check" class="w-3 h-3"></i> Cierre
            </button>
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
        c.estado = "cerrado";
        c.entregados = 0;
        c.devueltos = 0;
        c.intentos = 0;
        c.total = 0;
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

function abrirModalRendicion(id) {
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

  if (codigosDevueltos.includes(codigo) || codigosIntentos.includes(codigo)) {
    mostrarAvisoModal(`El código "${codigo}" ya fue agregado en este cierre.`);
    input.value = "";
    input.focus();
    return;
  }

  if (tipo === "devueltos") {
    codigosDevueltos.push(codigo);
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
    codigosDevueltos = codigosDevueltos.filter((c) => c !== codigo);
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
    ...codigosDevueltos.map((codigo) => ({
      codigo,
      tipo: "devueltos",
      etiqueta: "Devuelto",
      badgeClass: "bg-rose-100 text-rose-700 border border-rose-200",
    })),
    ...codigosIntentos.map((codigo) => ({
      codigo,
      tipo: "intentos",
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
          <button type="button" onclick="eliminarCodigoPorTipo('${item.tipo}', '${item.codigo}')"
            title="Quitar código"
            class="text-slate-400 hover:text-rose-600 font-bold text-xs px-1 transition">&times;</button>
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
  const listaDevueltos = Array.isArray(codigosDevueltos)
    ? codigosDevueltos
    : [];
  const listaIntentos = Array.isArray(codigosIntentos) ? codigosIntentos : [];

  const totalDevueltos = listaDevueltos.length;
  const totalIntentos = listaIntentos.length;
  const totalCalculado = entregados + totalDevueltos + totalIntentos;

  try {
    const hoyInicio = new Date();
    hoyInicio.setHours(0, 0, 0, 0);

    const { data: registrosExistentes, error: errorConsulta } =
      await window.supabaseClient
        .from("entregas")
        .select("id, fecha")
        .eq("colaborador_id", carteroEnEdicion.id)
        .gte("fecha", hoyInicio.toISOString());

    if (errorConsulta) throw errorConsulta;

    if (registrosExistentes && registrosExistentes.length > 0) {
      if (window.mostrarToast) {
        window.mostrarToast(
          "¡Ya existe un registro de cierre para este cartero hoy!",
          "error",
        );
      } else {
        alert(
          "Ya existe un registro de cierre para este cartero el día de hoy.",
        );
      }
      cerrarModalRendicion();
      return;
    }

    const fechaCierre = new Date().toISOString();
    const { data: entregaCreada, error: errorEntrega } =
      await window.supabaseClient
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

    const filasDetalle = [
      ...listaDevueltos.map((codigo) => ({
        entrega_id: entregaCreada.id,
        colaborador_id: carteroEnEdicion.id,
        codigo: codigo.trim().toUpperCase().slice(0, 20),
        estado: "DEVUELTO",
        fecha: fechaCierre,
      })),
      ...listaIntentos.map((codigo) => ({
        entrega_id: entregaCreada.id,
        colaborador_id: carteroEnEdicion.id,
        codigo: codigo.trim().toUpperCase().slice(0, 20),
        estado: "INTENTO ENTREGA",
        fecha: fechaCierre,
      })),
    ];

    if (filasDetalle.length > 0) {
      const { error: errorDetalle } = await window.supabaseClient
        .from("detalle_entregas")
        .insert(filasDetalle);

      if (errorDetalle) {
        await window.supabaseClient
          .from("entregas")
          .delete()
          .eq("id", entregaCreada.id);
        throw errorDetalle;
      }
    }

    const ahora = new Date();
    carteroEnEdicion.entregados = entregados;
    carteroEnEdicion.devueltos = totalDevueltos;
    carteroEnEdicion.intentos = totalIntentos;
    carteroEnEdicion.codigosDevueltos = [...listaDevueltos];
    carteroEnEdicion.codigosIntentos = [...listaIntentos];
    carteroEnEdicion.total = totalCalculado;
    carteroEnEdicion.estado = "cerrado";
    carteroEnEdicion.hora = ahora.toLocaleTimeString([], {
      hour: "2-digit",
      minute: "2-digit",
    });
    carteroEnEdicion.tipoCierre = "MANUAL";

    if (window.mostrarToast) {
      window.mostrarToast(
        "¡Rendición y detalle guardados con éxito!",
        "success",
      );
    }

    cerrarModalRendicion();
    renderizarTarjetasCarteros();
  } catch (error) {
    console.error("Error al guardar la rendición:", error);
    const mensaje = error?.message || "Error inesperado al guardar.";
    if (window.mostrarToast) {
      window.mostrarToast("Error al guardar: " + mensaje, "error");
    } else {
      alert("Hubo un error al guardar en la base de datos: " + mensaje);
    }
  } finally {
    setEstadoGuardandoRendicion(false);
  }
}



let listaTodosDevueltos = [];

async function obtenerPaquetesDevueltos(soloHoy = false) {
  let query = window.supabaseClient
    .from("detalle_entregas")
    .select("id, entrega_id, colaborador_id, codigo, estado, fecha")
    .eq("estado", "DEVUELTO")
    .order("fecha", { ascending: false });

  if (soloHoy) {
    const hoyInicio = new Date();
    hoyInicio.setHours(0, 0, 0, 0);
    query = query.gte("fecha", hoyInicio.toISOString());
  }

  const { data, error } = await query;
  if (error) throw error;

  const mapaNombres = new Map(
    (Array.isArray(carterosJornada) ? carterosJornada : []).map((c) => [
      c.id,
      c.nombre,
    ]),
  );

  return (data || []).map((row) => ({
    ...row,
    nombreCartero: mapaNombres.get(row.colaborador_id) || `ID #${row.colaborador_id}`,
  }));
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
        <td colspan="4" class="py-6 px-3 text-center text-[11px] text-slate-400">
          Consultando paquetes devueltos...
        </td>
      </tr>
    `;
  }

  try {
    // Cambia a `true` si solo quieres ver los devueltos del día actual
    listaTodosDevueltos = await obtenerPaquetesDevueltos(false);
    renderizarTablaDevueltos(listaTodosDevueltos);
  } catch (error) {
    console.error("Error al obtener paquetes devueltos:", error);
    if (tbody) {
      tbody.innerHTML = `
        <tr>
          <td colspan="4" class="py-5 px-3 text-center text-[11px] text-rose-600">
            Error al cargar los paquetes devueltos.
          </td>
        </tr>
      `;
    }
  }
}

function cerrarModalPaquetesDevueltos() {
  const modal = document.getElementById("modal-paquetes-devueltos");
  if (modal) {
    modal.classList.add("hidden");
    modal.classList.remove("flex");
  }
}

function filtrarTablaDevueltos() {
  const texto = (
    document.getElementById("input-buscar-devuelto")?.value || ""
  )
    .toLowerCase()
    .trim();

  if (!texto) {
    renderizarTablaDevueltos(listaTodosDevueltos);
    return;
  }

  const filtrados = listaTodosDevueltos.filter(
    (item) =>
      (item.codigo || "").toLowerCase().includes(texto) ||
      (item.nombreCartero || "").toLowerCase().includes(texto),
  );

  renderizarTablaDevueltos(filtrados);
}

function renderizarTablaDevueltos(filas) {
  const tbody = document.getElementById("tabla-todos-devueltos");
  const contador = document.getElementById("contador-modal-devueltos");

  if (contador) {
    contador.innerText = `${filas.length} ${filas.length === 1 ? "devuelto" : "devueltos"}`;
  }

  if (!tbody) return;

  if (!filas || filas.length === 0) {
    tbody.innerHTML = `
      <tr>
        <td colspan="4" class="py-6 px-3 text-center text-[11px] text-slate-400">
          No hay envíos devueltos para mostrar.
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
          ? fechaObj.toLocaleString([], {
              day: "2-digit",
              month: "2-digit",
              year: "numeric",
              hour: "2-digit",
              minute: "2-digit",
            })
          : "-";

      return `
        <tr class="hover:bg-rose-50/30 transition">
          <td class="py-1.5 px-2.5 text-[10px] text-slate-400 font-medium">${index + 1}</td>
          <td class="py-1.5 px-2.5 font-mono text-[11px] font-bold text-rose-700">${item.codigo}</td>
          <td class="py-1.5 px-2.5 text-[11px] text-slate-700 font-medium">${item.nombreCartero}</td>
          <td class="py-1.5 px-2.5 text-[10px] text-slate-500">${fechaTexto}</td>
        </tr>
      `;
    })
    .join("");
}