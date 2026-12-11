// Variable global para almacenar los carteros de la jornada actual
let carterosJornada = [];
let carteroEnEdicion = null;
let textoBusquedaFiltro = "";

const MAX_CARACTERES_CODIGO = 20;
const ESTADO_SEDE_BD = "DEJADO EN SEDE";
const ESTADOS_SEDE_LECTURA = [
  "DEJADO EN SEDE",
  "DEJADO_EN_SEDE",
  "NO_ENTREGADO",
];
const ESTADO_DEVUELTO_CIERRE = "DEVUELTO";
const ESTADO_INTENTO_CIERRE = "INTENTO ENTREGA";

let codigosDevueltos = []; // Objetos: { codigo: string, desdeSede: boolean }
let codigosIntentos = []; // Strings: string

let estadoModalSede = {
  carteroId: null,
  entregaId: null,
  codigos: [],
  codigosGuardadosBD: [],
};

function obtenerRangoHoyLocalISO() {
  const ahora = new Date();
  const partes = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Lima",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(ahora);

  const y = partes.find((p) => p.type === "year")?.value;
  const m = partes.find((p) => p.type === "month")?.value;
  const d = partes.find((p) => p.type === "day")?.value;

  const inicioISO = new Date(`${y}-${m}-${d}T00:00:00-05:00`).toISOString();
  const finISO = new Date(`${y}-${m}-${d}T23:59:59.999-05:00`).toISOString();
  return { inicioISO, finISO };
}

function normalizarCodigoEnvio(raw) {
  return String(raw || "")
    .replace(/[\r\n]+/g, "")
    .trim()
    .toUpperCase()
    .slice(0, MAX_CARACTERES_CODIGO);
}

// Llamada automáticamente por el router al abrir "jornada"
window.cargarMensajeros = async function () {
  await obtenerCarterosDesdeSupabase();
  verificarCierreAutomatico();
  if (typeof actualizarContadorBarraDevueltos === "function") {
    await actualizarContadorBarraDevueltos();
  }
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
    .trimStart()
    .toUpperCase()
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
    const { inicioISO, finISO } = obtenerRangoHoyLocalISO();

    const { data: carterosData, error: errorCarteros } = await sb
      .from("colaborador")
      .select("*")
      .eq("cargo", "MENSAJERO")
      .order("id", { ascending: true });

    if (errorCarteros) throw errorCarteros;

    const { data: entregasHoy, error: errorEntregas } = await sb
      .from("entregas")
      .select("*")
      .gte("fecha", inicioISO)
      .lte("fecha", finISO)
      .order("id", { ascending: false });

    if (errorEntregas) throw errorEntregas;

    const { data: detallesHoy, error: errorDetalles } = await sb
      .from("detalle_entregas")
      .select("colaborador_id, codigo, estado, entrega_id")
      .in("estado", [
        ...ESTADOS_SEDE_LECTURA,
        ESTADO_DEVUELTO_CIERRE,
        ESTADO_INTENTO_CIERRE,
      ])
      .gte("fecha", inicioISO)
      .lte("fecha", finISO)
      .order("id", { ascending: true });

    if (errorDetalles) throw errorDetalles;

    const mapaSedePendiente = new Map();
    const mapaDetalleCierrePorCartero = new Set();
    const mapaEntregaIdPorCartero = new Map();

    (detallesHoy || []).forEach((fila) => {
      const cod = normalizarCodigoEnvio(fila.codigo);
      if (fila.entrega_id) {
        mapaEntregaIdPorCartero.set(fila.colaborador_id, fila.entrega_id);
      }

      if (ESTADOS_SEDE_LECTURA.includes(fila.estado) && cod) {
        const lista = mapaSedePendiente.get(fila.colaborador_id) || [];
        if (!lista.includes(cod)) lista.push(cod);
        mapaSedePendiente.set(fila.colaborador_id, lista);
      } else if (
        fila.estado === ESTADO_DEVUELTO_CIERRE ||
        fila.estado === ESTADO_INTENTO_CIERRE
      ) {
        mapaDetalleCierrePorCartero.add(fila.colaborador_id);
      }
    });

    const mapaEntregaHoy = new Map();
    (entregasHoy || []).forEach((e) => {
      if (!mapaEntregaHoy.has(e.colaborador_id)) {
        mapaEntregaHoy.set(e.colaborador_id, e);
      }
    });

    carterosJornada = (carterosData || []).map((item) => {
      const entregaHoy = mapaEntregaHoy.get(item.id) || null;
      const codigosSede = mapaSedePendiente.get(item.id) || [];
      const tieneDetalleCierreHoy = mapaDetalleCierrePorCartero.has(item.id);

      const tieneMovimientoCierreEnEntrega =
        !!entregaHoy &&
        (Number(entregaHoy.entregados ?? 0) > 0 ||
          Number(entregaHoy.intentos ?? 0) > 0);

      const estaCerrado =
        !!entregaHoy &&
        (tieneDetalleCierreHoy || tieneMovimientoCierreEnEntrega) &&
        codigosSede.length === 0;

      let horaFormateada = null;
      if (estaCerrado && entregaHoy && entregaHoy.fecha) {
        const fechaObj = new Date(entregaHoy.fecha);
        horaFormateada = fechaObj.toLocaleTimeString([], {
          hour: "2-digit",
          minute: "2-digit",
        });
      }

      const entregados = estaCerrado ? Number(entregaHoy?.entregados ?? 0) : 0;
      const intentos = estaCerrado ? Number(entregaHoy?.intentos ?? 0) : 0;
      const devueltos = estaCerrado
        ? Number(entregaHoy?.devueltos ?? 0)
        : codigosSede.length > 0
          ? codigosSede.length
          : Number(entregaHoy?.devueltos ?? 0);
      const total = estaCerrado
        ? Number(entregaHoy?.total ?? entregados + devueltos + intentos)
        : devueltos;

      return {
        id: item.id,
        nombre: item.nombres,
        cargo: item.cargo,
        entregaId:
          entregaHoy?.id ?? mapaEntregaIdPorCartero.get(item.id) ?? null,
        estado: estaCerrado ? "cerrado" : "pendiente",
        entregados,
        devueltos,
        intentos,
        total,
        hora: horaFormateada,
        tipoCierre: estaCerrado ? "MANUAL" : null,
        codigosDejoEnSede: estaCerrado ? [] : codigosSede,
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
      (devueltos > 0 ||
        (Array.isArray(c.codigosDejoEnSede) && c.codigosDejoEnSede.length > 0));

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

// ==========================================
// MODAL "DEJÓ EN SEDE" (TRAE EXISTENTES, AGREGA MÁS, NO ELIMINA EXISTENTES, NO CIERRA)
// ==========================================
async function consultarEstadoSedeHoy(clienteSupabase, carteroId) {
  if (!clienteSupabase || !carteroId) {
    return { entrega: null, codigos: [] };
  }

  const { inicioISO, finISO } = obtenerRangoHoyLocalISO();

  const { data: entregaHoy, error: errorEntrega } = await clienteSupabase
    .from("entregas")
    .select("id, entregados, devueltos, intentos, total")
    .eq("colaborador_id", carteroId)
    .gte("fecha", inicioISO)
    .lte("fecha", finISO)
    .order("id", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (errorEntrega) {
    console.warn("No se pudo consultar entrega de hoy:", errorEntrega);
  }

  const { data: detallesHoy, error: errorDetalles } = await clienteSupabase
    .from("detalle_entregas")
    .select("codigo, entrega_id, estado")
    .eq("colaborador_id", carteroId)
    .in("estado", ESTADOS_SEDE_LECTURA)
    .gte("fecha", inicioISO)
    .lte("fecha", finISO)
    .order("id", { ascending: true });

  if (errorDetalles) {
    console.warn(
      "No se pudieron consultar códigos de sede de hoy:",
      errorDetalles,
    );
  }

  const codigos = [
    ...new Set(
      (detallesHoy || [])
        .map((fila) => normalizarCodigoEnvio(fila.codigo))
        .filter(Boolean),
    ),
  ];

  return {
    entrega: entregaHoy || null,
    codigos,
  };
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
                Devueltos (No cierra jornada)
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
            Registrar Dejó en Sede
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

  const codigosLocales = Array.isArray(cartero.codigosDejoEnSede)
    ? [
        ...new Set(
          cartero.codigosDejoEnSede.map(normalizarCodigoEnvio).filter(Boolean),
        ),
      ]
    : [];

  estadoModalSede = {
    carteroId: cartero.id,
    entregaId: cartero.entregaId ?? null,
    codigos: [...codigosLocales],
    codigosGuardadosBD: [...codigosLocales],
  };

  const subtitulo = document.getElementById("sede-subtitulo-cartero");
  if (subtitulo) {
    subtitulo.innerText = `Cartero: ${cartero.nombre} (#${cartero.id}) — Trae lo ya dejado en sede; puedes agregar más (no elimina existentes).`;
  }

  const msg = document.getElementById("sede-mensaje-estado");
  if (msg) {
    msg.className = "text-[10px] text-slate-500 mt-1 min-h-[14px]";
    msg.innerText = "Cargando envíos dejados en sede...";
  }

  renderizarListaCodigosSede();

  const modal = document.getElementById("modal-dejo-en-sede");
  modal?.classList.remove("hidden");

  const sb = obtenerClienteSupabaseJornada();
  if (sb) {
    const { entrega, codigos: codigosBD } = await consultarEstadoSedeHoy(
      sb,
      cartero.id,
    );

    if (entrega?.id) {
      estadoModalSede.entregaId = entrega.id;
      cartero.entregaId = entrega.id;
    }

    estadoModalSede.codigosGuardadosBD = [
      ...new Set([...codigosBD, ...estadoModalSede.codigosGuardadosBD]),
    ];
    estadoModalSede.codigos = [
      ...new Set([...codigosBD, ...estadoModalSede.codigos]),
    ];
    cartero.codigosDejoEnSede = [...estadoModalSede.codigos];

    renderizarListaCodigosSede();

    if (msg) {
      if (estadoModalSede.codigos.length > 0) {
        msg.className = "text-[10px] text-slate-600 mt-1 min-h-[14px]";
        msg.innerText = `Mostrando ${estadoModalSede.codigos.length} envío(s) en sede. Agrega más y guarda.`;
      } else {
        msg.className = "text-[10px] text-slate-500 mt-1 min-h-[14px]";
        msg.innerText = "";
      }
    }
  } else if (msg) {
    msg.innerText = "";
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
  estadoModalSede = {
    carteroId: null,
    entregaId: null,
    codigos: [],
    codigosGuardadosBD: [],
  };
};

window.agregarCodigoSedeDesdeInput = function () {
  const input = document.getElementById("input-pistola-sede");
  const msg = document.getElementById("sede-mensaje-estado");
  if (!input) return;

  const codigo = normalizarCodigoEnvio(input.value);
  if (!codigo) return;

  if (estadoModalSede.codigos.includes(codigo)) {
    if (msg) {
      msg.className =
        "text-[10px] text-amber-600 font-medium mt-1 min-h-[14px]";
      msg.innerText = `El código "${codigo}" ya está en la lista.`;
    }
    input.select();
    return;
  }

  estadoModalSede.codigos.push(codigo);
  input.value = "";
  input.focus();

  if (msg) {
    msg.className =
      "text-[10px] text-emerald-600 font-medium mt-1 min-h-[14px]";
    msg.innerText = `Agregado "${codigo}" a Devueltos (Dejó en sede).`;
  }

  renderizarListaCodigosSede();
};

window.eliminarCodigoSede = function (index) {
  const codigoObjetivo = estadoModalSede.codigos[index];
  const msg = document.getElementById("sede-mensaje-estado");

  if (
    codigoObjetivo &&
    estadoModalSede.codigosGuardadosBD.includes(codigoObjetivo)
  ) {
    if (msg) {
      msg.className =
        "text-[10px] text-amber-600 font-medium mt-1 min-h-[14px]";
      msg.innerText = `El código "${codigoObjetivo}" ya existe y no se puede eliminar.`;
    }
    return;
  }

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

  const setGuardados = new Set(estadoModalSede.codigosGuardadosBD);

  lista.innerHTML = estadoModalSede.codigos
    .map((cod, idx) => {
      const yaGuardado = setGuardados.has(cod);
      return `
      <li class="px-3 py-1.5 flex items-center justify-between gap-2 hover:bg-slate-50">
        <div class="flex items-center gap-2 min-w-0">
          <span class="font-mono font-semibold text-slate-800 truncate">${cod}</span>
          <span class="text-[9px] px-1.5 py-0.5 rounded ${
            yaGuardado
              ? "bg-slate-100 text-slate-600 border border-slate-200"
              : "bg-rose-50 text-rose-700 border border-rose-200"
          } font-semibold shrink-0">
            ${yaGuardado ? "Ya registrado" : "Nuevo"}
          </span>
        </div>
        ${
          yaGuardado
            ? `<span title="Ya registrado (no se puede eliminar)" class="text-[9px] text-slate-400 font-semibold px-1">Fijo</span>`
            : `<button
                type="button"
                onclick="eliminarCodigoSede(${idx})"
                class="text-slate-400 hover:text-rose-600 text-xs font-bold px-1.5"
                title="Quitar código nuevo">
                &times;
              </button>`
        }
      </li>
    `;
    })
    .join("");
}

window.guardarEnviosDejadosEnSede = async function () {
  if (!estadoModalSede.carteroId) return;

  const codigosUnicos = [
    ...new Set(
      [...estadoModalSede.codigosGuardadosBD, ...estadoModalSede.codigos]
        .map(normalizarCodigoEnvio)
        .filter(Boolean),
    ),
  ];

  if (codigosUnicos.length === 0) {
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
    const cantidadSede = codigosUnicos.length;
    const fechaRegistro = new Date().toISOString();
    const { inicioISO, finISO } = obtenerRangoHoyLocalISO();

    const cartero = Array.isArray(carterosJornada)
      ? carterosJornada.find(
          (item) => String(item.id) === String(estadoModalSede.carteroId),
        )
      : null;

    const sb = obtenerClienteSupabaseJornada();
    if (!sb) {
      throw new Error("No se encontró el cliente de Supabase.");
    }

    const { data: entregaExistente, error: errorBuscar } = await sb
      .from("entregas")
      .select("id, entregados, devueltos, intentos, total")
      .eq("colaborador_id", estadoModalSede.carteroId)
      .gte("fecha", inicioISO)
      .lte("fecha", finISO)
      .order("id", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (errorBuscar) throw errorBuscar;

    const entregadosBase = Number(entregaExistente?.entregados ?? 0) || 0;
    const intentosBase = Number(entregaExistente?.intentos ?? 0) || 0;
    const totalCalculado = entregadosBase + cantidadSede + intentosBase;

    let entregaFinal = null;

    if (entregaExistente?.id) {
      const { data: actualizada, error: errorUpdate } = await sb
        .from("entregas")
        .update({
          devueltos: cantidadSede,
          total: totalCalculado,
        })
        .eq("id", entregaExistente.id)
        .select("id, entregados, devueltos, intentos, total")
        .single();

      if (errorUpdate) throw errorUpdate;
      entregaFinal = actualizada;
    } else {
      const { data: insertada, error: errorInsert } = await sb
        .from("entregas")
        .insert([
          {
            colaborador_id: estadoModalSede.carteroId,
            entregados: entregadosBase,
            devueltos: cantidadSede,
            intentos: intentosBase,
            total: totalCalculado,
            fecha: fechaRegistro,
          },
        ])
        .select("id, entregados, devueltos, intentos, total")
        .single();

      if (errorInsert) throw errorInsert;
      entregaFinal = insertada;
    }

    // INSERT en "detalle_entregas" SOLO de los códigos nuevos que aún no estaban en BD
    const setYaGuardados = new Set(estadoModalSede.codigosGuardadosBD);
    const codigosNuevosParaInsertar = codigosUnicos.filter(
      (cod) => !setYaGuardados.has(cod),
    );

    if (codigosNuevosParaInsertar.length > 0) {
      const filasDetalleNuevas = codigosNuevosParaInsertar.map((codigo) => ({
        entrega_id: entregaFinal.id,
        colaborador_id: estadoModalSede.carteroId,
        codigo,
        estado: ESTADO_SEDE_BD,
        fecha: fechaRegistro,
      }));

      const { error: errorDetalle } = await sb
        .from("detalle_entregas")
        .insert(filasDetalleNuevas);

      if (errorDetalle) throw errorDetalle;
    }

    if (cartero) {
      cartero.entregaId = entregaFinal.id;
      cartero.codigosDejoEnSede = [...codigosUnicos];
      cartero.devueltos = cantidadSede;
      cartero.entregados = entregadosBase;
      cartero.intentos = intentosBase;
      cartero.total = totalCalculado;
      cartero.estado = "pendiente";
      cartero.hora = null;
      cartero.tipoCierre = null;
    }

    renderizarTarjetasCarteros();
    if (typeof actualizarContadorBarraDevueltos === "function") {
      await actualizarContadorBarraDevueltos();
    }

    notificarJornada(
      `¡Se guardaron ${cantidadSede} envío(s) en sede para ${cartero?.nombre || "el cartero"}! Aún pendiente de Cierre.`,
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
      btnGuardar.innerText = "Registrar Dejó en Sede";
    }
  }
};

// ==========================================
// MODAL RENDICIÓN / CIERRE (TRAE EXISTENTES, AGREGA MÁS, NO ELIMINA EXISTENTES)
// ==========================================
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
        ? normalizarCodigoEnvio(item)
        : normalizarCodigoEnvio(item?.codigo),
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

  try {
    const sb = obtenerClienteSupabaseJornada();
    const { inicioISO, finISO } = obtenerRangoHoyLocalISO();

    const { data: detallesHoy, error } = await sb
      .from("detalle_entregas")
      .select("codigo, estado")
      .eq("colaborador_id", carteroEnEdicion.id)
      .in("estado", [
        ...ESTADOS_SEDE_LECTURA,
        ESTADO_DEVUELTO_CIERRE,
        ESTADO_INTENTO_CIERRE,
      ])
      .gte("fecha", inicioISO)
      .lte("fecha", finISO);

    if (error) throw error;

    const devueltosDesdeBD = new Set(
      (detallesHoy || [])
        .filter(
          (r) =>
            ESTADOS_SEDE_LECTURA.includes(r.estado) ||
            r.estado === ESTADO_DEVUELTO_CIERRE,
        )
        .map((r) => normalizarCodigoEnvio(r.codigo))
        .filter(Boolean),
    );

    const intentosDesdeBD = new Set(
      (detallesHoy || [])
        .filter((r) => r.estado === ESTADO_INTENTO_CIERRE)
        .map((r) => normalizarCodigoEnvio(r.codigo))
        .filter(Boolean),
    );

    (carteroEnEdicion.codigosDejoEnSede || []).forEach((cod) => {
      const limpio = normalizarCodigoEnvio(cod);
      if (limpio) devueltosDesdeBD.add(limpio);
    });

    carteroEnEdicion.codigosDejoEnSede = [...devueltosDesdeBD];
    codigosDevueltos = [...devueltosDesdeBD].map((codigo) => ({
      codigo,
      desdeSede: true,
    }));
    codigosIntentos = [...intentosDesdeBD];

    renderizarTablaCodigos();
    calcularTotalModal();
  } catch (err) {
    console.warn("No se pudieron cargar envíos al abrir cierre:", err);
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

function bloquearEnterEnEntregados(event) {
  if (event.key === "Enter") {
    event.preventDefault();
    event.stopPropagation();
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

  const codigo = normalizarCodigoEnvio(input.value);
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
        `El código "${codigo}" ya existe y no se puede eliminar en el cierre.`,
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
              ? `<span title="Ya registrado (no se puede eliminar)" class="text-[9px] text-amber-700 font-semibold px-1">Fijo</span>`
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
    const { inicioISO, finISO } = obtenerRangoHoyLocalISO();
    const fechaCierre = new Date().toISOString();

    const { data: detallesSedeHoy, error: errorSede } = await sb
      .from("detalle_entregas")
      .select("codigo")
      .eq("colaborador_id", carteroEnEdicion.id)
      .in("estado", ESTADOS_SEDE_LECTURA)
      .gte("fecha", inicioISO)
      .lte("fecha", finISO);

    if (errorSede) throw errorSede;

    const codigosSede = (detallesSedeHoy || [])
      .map((r) => normalizarCodigoEnvio(r.codigo))
      .filter(Boolean);

    const codigosModal = obtenerCodigosDevueltosPlano().filter(Boolean);

    const listaDevueltos = [...new Set([...codigosSede, ...codigosModal])];
    const listaIntentos = [
      ...new Set(
        (Array.isArray(codigosIntentos) ? codigosIntentos : [])
          .map(normalizarCodigoEnvio)
          .filter(Boolean),
      ),
    ];

    const totalDevueltos = listaDevueltos.length;
    const totalIntentos = listaIntentos.length;
    const totalCalculado = entregados + totalDevueltos + totalIntentos;

    const { data: registrosExistentes, error: errorConsulta } = await sb
      .from("entregas")
      .select("id, fecha")
      .eq("colaborador_id", carteroEnEdicion.id)
      .gte("fecha", inicioISO)
      .lte("fecha", finISO)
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
        .in("estado", [
          ...ESTADOS_SEDE_LECTURA,
          ESTADO_DEVUELTO_CIERRE,
          ESTADO_INTENTO_CIERRE,
        ])
        .gte("fecha", inicioISO)
        .lte("fecha", finISO);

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

      if (errorEntrega) throw errorEntrega;
      entregaId = entregaCreada.id;
    }

    const filasDetalle = [
      ...listaDevueltos.map((codigo) => ({
        entrega_id: entregaId,
        colaborador_id: carteroEnEdicion.id,
        codigo,
        estado: ESTADO_DEVUELTO_CIERRE,
        fecha: fechaCierre,
      })),
      ...listaIntentos.map((codigo) => ({
        entrega_id: entregaId,
        colaborador_id: carteroEnEdicion.id,
        codigo,
        estado: ESTADO_INTENTO_CIERRE,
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
    carteroEnEdicion.entregaId = entregaId;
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
    if (typeof actualizarContadorBarraDevueltos === "function") {
      await actualizarContadorBarraDevueltos();
    }
  } catch (error) {
    console.error("Error al guardar la rendición:", error);
    const mensaje = error?.message || "Error inesperado al guardar.";
    notificarJornada("Error al guardar: " + mensaje, "error");
  } finally {
    setEstadoGuardandoRendicion(false);
  }
}

let listaTodosDevueltos = [];
let rangoFechaActivo = { desde: "", hasta: "" };

function obtenerClienteSupabaseListaDevueltos() {
  return (
    (typeof obtenerClienteSupabase === "function" &&
      obtenerClienteSupabase()) ||
    window.supabaseClient ||
    window.supabase ||
    (typeof supabase !== "undefined" ? supabase : null)
  );
}

function obtenerFechaHoyLimaInput() {
  const ahora = new Date();
  const partes = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Lima",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(ahora);

  const y = partes.find((p) => p.type === "year")?.value;
  const m = partes.find((p) => p.type === "month")?.value;
  const d = partes.find((p) => p.type === "day")?.value;
  return `${y}-${m}-${d}`;
}

function construirRangoISODesdeFechas(fechaDesde, fechaHasta) {
  const hoyStr = obtenerFechaHoyLimaInput();
  const desdeStr = (fechaDesde || fechaHasta || hoyStr).trim();
  const hastaStr = (fechaHasta || fechaDesde || hoyStr).trim();

  const inicioReal = desdeStr <= hastaStr ? desdeStr : hastaStr;
  const finReal = desdeStr <= hastaStr ? hastaStr : desdeStr;

  return {
    desdeNormalizado: inicioReal,
    hastaNormalizado: finReal,
    inicioISO: new Date(`${inicioReal}T00:00:00-05:00`).toISOString(),
    finISO: new Date(`${finReal}T23:59:59.999-05:00`).toISOString(),
  };
}

function asegurarEstructuraEstilizadaModalDevueltos() {
  const modal = document.getElementById("modal-paquetes-devueltos");
  if (!modal) return;

  const cajaModal = modal.firstElementChild;
  if (cajaModal && !cajaModal.dataset.estilizado) {
    cajaModal.dataset.estilizado = "true";
    cajaModal.classList.add(
      "rounded-2xl",
      "shadow-2xl",
      "border",
      "border-slate-200/90",
      "overflow-hidden",
    );
  }

  // 1. Total de envíos en el header del modal (sin duplicar)
  const contadorViejo = document.getElementById("contador-modal-devueltos");
  if (contadorViejo) {
    contadorViejo.remove();
  }

  if (!document.getElementById("total-envios-header-devueltos") && cajaModal) {
    const headerModal =
      cajaModal.querySelector("[data-modal-header]") ||
      cajaModal.firstElementChild;

    if (headerModal) {
      headerModal.classList.add(
        "flex",
        "items-center",
        "justify-between",
        "gap-3",
        "px-4",
        "py-3",
        "bg-slate-50",
        "border-b",
        "border-slate-200",
      );

      const badgeTotal = document.createElement("div");
      badgeTotal.className =
        "flex items-center gap-2 px-3 py-1 rounded-full bg-white border border-slate-200 shadow-2xs shrink-0";
      badgeTotal.innerHTML = `
        <span class="text-[11px] font-medium text-slate-500">Total de envíos:</span>
        <span id="total-envios-header-devueltos" class="text-xs font-bold text-blue-700">0</span>
      `;

      const botonCerrar = headerModal.querySelector(
        'button[onclick*="cerrarModalPaquetesDevueltos"]',
      );
      if (botonCerrar) {
        botonCerrar.insertAdjacentElement("beforebegin", badgeTotal);
      } else {
        headerModal.appendChild(badgeTotal);
      }
    }
  }

  // 2. Una sola fila: Buscador + píldora Desde: + píldora Hasta: + botón Buscar
  if (document.getElementById("fila-unica-filtros-devueltos")) return;

  const inputBuscar = document.getElementById("input-buscar-devuelto");
  const tabla = document
    .getElementById("tabla-todos-devueltos")
    ?.closest("table");

  const filaUnica = document.createElement("div");
  filaUnica.id = "fila-unica-filtros-devueltos";
  filaUnica.className = "flex flex-wrap lg:flex-nowrap items-center gap-2 mb-3";

  // Contenedor del buscador (va primero)
  const contenedorBuscador = document.createElement("div");
  contenedorBuscador.className =
    "flex items-center gap-2 flex-1 min-w-[200px] px-3 py-1.5 bg-white border border-slate-200 rounded-xl shadow-2xs focus-within:border-blue-400 focus-within:ring-2 focus-within:ring-blue-500/20 transition";
  contenedorBuscador.innerHTML = `<i data-lucide="search" class="w-3.5 h-3.5 text-slate-400 shrink-0"></i>`;

  if (inputBuscar) {
    const wrapperAnterior = inputBuscar.parentElement;
    inputBuscar.className =
      "w-full text-xs bg-transparent border-0 text-slate-700 placeholder:text-slate-400 focus:outline-none";
    contenedorBuscador.appendChild(inputBuscar);
    if (wrapperAnterior && wrapperAnterior !== filaUnica) {
      wrapperAnterior.replaceWith(filaUnica);
    }
  } else {
    contenedorBuscador.innerHTML += `
      <input
        type="text"
        id="input-buscar-devuelto"
        oninput="filtrarTablaDevueltos()"
        placeholder="Buscar código, cartero o estado..."
        class="w-full text-xs bg-transparent border-0 text-slate-700 placeholder:text-slate-400 focus:outline-none"
      />
    `;
    if (tabla) {
      tabla.insertAdjacentElement("beforebegin", filaUnica);
    }
  }

  // Píldora Desde:
  const pildoraDesde = document.createElement("label");
  pildoraDesde.htmlFor = "input-fecha-desde";
  pildoraDesde.className =
    "flex items-center gap-1.5 px-3 py-1.5 bg-white border border-slate-200 rounded-xl shadow-2xs hover:border-blue-300 focus-within:border-blue-400 focus-within:ring-2 focus-within:ring-blue-500/20 transition cursor-pointer shrink-0";
  pildoraDesde.innerHTML = `
    <i data-lucide="calendar" class="w-3.5 h-3.5 text-blue-600 shrink-0"></i>
    <span class="text-xs font-medium text-slate-600 select-none">Desde:</span>
    <input
      type="date"
      id="input-fecha-desde"
      class="text-xs text-slate-700 bg-transparent border-0 focus:outline-none cursor-pointer"
    />
  `;

  // Píldora Hasta:
  const pildoraHasta = document.createElement("label");
  pildoraHasta.htmlFor = "input-fecha-hasta";
  pildoraHasta.className =
    "flex items-center gap-1.5 px-3 py-1.5 bg-white border border-slate-200 rounded-xl shadow-2xs hover:border-blue-300 focus-within:border-blue-400 focus-within:ring-2 focus-within:ring-blue-500/20 transition cursor-pointer shrink-0";
  pildoraHasta.innerHTML = `
    <i data-lucide="calendar" class="w-3.5 h-3.5 text-blue-600 shrink-0"></i>
    <span class="text-xs font-medium text-slate-600 select-none">Hasta:</span>
    <input
      type="date"
      id="input-fecha-hasta"
      class="text-xs text-slate-700 bg-transparent border-0 focus:outline-none cursor-pointer"
    />
  `;

  // Botón Buscar
  const btnBuscar = document.createElement("button");
  btnBuscar.type = "button";
  btnBuscar.id = "btn-buscar-fechas-devueltos";
  btnBuscar.setAttribute("onclick", "buscarDevueltosPorFecha()");
  btnBuscar.className =
    "px-3.5 py-1.5 text-xs font-semibold bg-blue-600 hover:bg-blue-700 active:scale-[0.99] text-white rounded-xl shadow-xs transition flex items-center gap-1.5 shrink-0";
  btnBuscar.innerHTML = `
    <i data-lucide="search" class="w-3.5 h-3.5"></i>
    <span>Buscar</span>
  `;

  filaUnica.appendChild(contenedorBuscador);
  filaUnica.appendChild(pildoraDesde);
  filaUnica.appendChild(pildoraHasta);
  filaUnica.appendChild(btnBuscar);
}

async function actualizarContadorBarraDevueltos() {
  const badge = document.getElementById("badge-total-devueltos-barra");
  if (!badge) return;

  try {
    const devueltosHoy = await obtenerPaquetesDevueltos({ soloHoy: true });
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

  asegurarEstructuraEstilizadaModalDevueltos();

  const hoyStr = obtenerFechaHoyLimaInput();
  rangoFechaActivo = { desde: hoyStr, hasta: hoyStr };

  const inputDesde = document.getElementById("input-fecha-desde");
  const inputHasta = document.getElementById("input-fecha-hasta");
  const inputBuscar = document.getElementById("input-buscar-devuelto");
  if (inputDesde) inputDesde.value = hoyStr;
  if (inputHasta) inputHasta.value = hoyStr;
  if (inputBuscar) inputBuscar.value = "";

  if (modal) {
    modal.classList.remove("hidden");
    modal.classList.add("flex");
  }
  if (typeof lucide !== "undefined") lucide.createIcons();

  if (tbody) {
    tbody.innerHTML = `
      <tr>
        <td colspan="5" class="py-8 px-3 text-center text-xs text-slate-400">
          Consultando envíos del día...
        </td>
      </tr>
    `;
  }

  try {
    listaTodosDevueltos = await obtenerPaquetesDevueltos({ soloHoy: true });
    renderizarTablaDevueltos(listaTodosDevueltos);
  } catch (error) {
    console.error("Error al obtener paquetes devueltos:", error);
    if (tbody) {
      tbody.innerHTML = `
        <tr>
          <td colspan="5" class="py-6 px-3 text-center text-xs text-rose-600">
            Error al cargar los envíos.
          </td>
        </tr>
      `;
    }
  }
}

async function buscarDevueltosPorFecha() {
  asegurarEstructuraEstilizadaModalDevueltos();

  const tbody = document.getElementById("tabla-todos-devueltos");
  const btnBuscar = document.getElementById("btn-buscar-fechas-devueltos");
  const fechaDesde = document.getElementById("input-fecha-desde")?.value || "";
  const fechaHasta = document.getElementById("input-fecha-hasta")?.value || "";

  const { desdeNormalizado, hastaNormalizado, inicioISO, finISO } =
    construirRangoISODesdeFechas(fechaDesde, fechaHasta);

  rangoFechaActivo = { desde: desdeNormalizado, hasta: hastaNormalizado };

  if (btnBuscar) btnBuscar.disabled = true;

  if (tbody) {
    tbody.innerHTML = `
      <tr>
        <td colspan="5" class="py-8 px-3 text-center text-xs text-slate-400">
          Buscando envíos del ${desdeNormalizado} al ${hastaNormalizado}...
        </td>
      </tr>
    `;
  }

  try {
    listaTodosDevueltos = await obtenerPaquetesDevueltos({
      soloHoy: false,
      inicioISO,
      finISO,
    });
    filtrarTablaDevueltos();
  } catch (error) {
    console.error("Error al buscar paquetes por fecha:", error);
    if (tbody) {
      tbody.innerHTML = `
        <tr>
          <td colspan="5" class="py-6 px-3 text-center text-xs text-rose-600">
            Error al consultar envíos por rango de fecha.
          </td>
        </tr>
      `;
    }
  } finally {
    if (btnBuscar) btnBuscar.disabled = false;
  }
}

async function obtenerPaquetesDevueltos(opciones = {}) {
  const soloHoy =
    typeof opciones === "boolean" ? opciones : Boolean(opciones?.soloHoy);
  let inicioISO = opciones?.inicioISO || null;
  let finISO = opciones?.finISO || null;

  const sb = obtenerClienteSupabaseListaDevueltos();
  if (!sb) {
    throw new Error("No se encontró el cliente de Supabase.");
  }

  if (soloHoy || (!inicioISO && !finISO)) {
    const hoyStr = obtenerFechaHoyLimaInput();
    const rangoHoy = construirRangoISODesdeFechas(hoyStr, hoyStr);
    inicioISO = rangoHoy.inicioISO;
    finISO = rangoHoy.finISO;
  }

  let query = sb
    .from("detalle_entregas")
    .select("id, entrega_id, colaborador_id, codigo, estado, fecha")
    .order("fecha", { ascending: false })
    .order("id", { ascending: false });

  if (inicioISO) query = query.gte("fecha", inicioISO);
  if (finISO) query = query.lte("fecha", finISO);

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
            id !== null && id !== undefined && !mapaNombres.has(String(id)),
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

function obtenerEstiloBadgeEstado(estado) {
  const normalizado = String(estado || "").toUpperCase();
  if (normalizado.includes("DEJADO")) {
    return "bg-amber-50 text-amber-700 border-amber-200";
  }
  if (normalizado.includes("DEVUELTO")) {
    return "bg-rose-50 text-rose-700 border-rose-200";
  }
  if (normalizado.includes("INTENTO")) {
    return "bg-sky-50 text-sky-700 border-sky-200";
  }
  return "bg-slate-100 text-slate-700 border-slate-200";
}

function renderizarTablaDevueltos(filas) {
  const tbody = document.getElementById("tabla-todos-devueltos");
  const totalHeaderEl = document.getElementById(
    "total-envios-header-devueltos",
  );

  const total = Array.isArray(filas) ? filas.length : 0;

  if (totalHeaderEl) {
    totalHeaderEl.innerText = String(total);
  }

  if (!tbody) return;

  if (total === 0) {
    tbody.innerHTML = `
      <tr>
        <td colspan="5" class="py-8 px-3 text-center text-xs text-slate-400">
          No hay envíos para mostrar en el rango seleccionado.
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

      const badgeEstadoClass = obtenerEstiloBadgeEstado(item.estadoTexto);

      return `
        <tr class="hover:bg-slate-50/90 transition border-b border-slate-100 last:border-b-0">
          <td class="py-2 px-3 text-[11px] text-slate-400 font-medium">${index + 1}</td>
          <td class="py-2 px-3 font-mono text-xs font-bold text-slate-800">${item.codigo}</td>
          <td class="py-2 px-3 text-xs text-slate-700 font-medium">${item.nombreCartero}</td>
          <td class="py-2 px-3">
            <span class="inline-flex items-center text-[10px] font-semibold px-2 py-0.5 rounded-full border ${badgeEstadoClass}">
              ${item.estadoTexto}
            </span>
          </td>
          <td class="py-2 px-3 text-[11px] text-slate-500 whitespace-nowrap">${fechaTexto}</td>
        </tr>
      `;
    })
    .join("");
}
