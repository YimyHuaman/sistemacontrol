// ==========================================
// MÓDULO DE REPORTES Y GRÁFICOS (JavaScript)
// ==========================================
let chartTotalesGenerales = null;
let chartColaboradoresFechas = null;
let tablaMaximizada = false;

const ZONA_HORARIA_PERU = "America/Lima";

function obtenerClienteSupabase() {
  return (
    window.supabaseClient ||
    window.supabase ||
    (typeof supabase !== "undefined" ? supabase : null)
  );
}

function inicializarModuloReportes() {
  if (typeof lucide !== "undefined") {
    lucide.createIcons();
  }

  inicializarGraficos();
  actualizarCifrasConsolidado(0, 0, 0, 0);
  actualizarResumenMetaSemanal(0, 0, false);
  configurarBotonMaximizarTabla();
  configurarDropdownCarteros();
  cargarCarterosFiltroReporte();

  const checkTotalSemanal = document.getElementById("check-total-semanal");
  const inputTotalSemanal = document.getElementById("input-total-semanal");

  if (checkTotalSemanal && inputTotalSemanal) {
    inputTotalSemanal.disabled = !checkTotalSemanal.checked;

    if (!checkTotalSemanal.dataset.listenerAttached) {
      checkTotalSemanal.dataset.listenerAttached = "true";
      checkTotalSemanal.addEventListener("change", (e) => {
        if (e.target.checked) {
          inputTotalSemanal.disabled = false;
          inputTotalSemanal.classList.remove("bg-slate-100", "text-slate-400", "cursor-not-allowed");
          inputTotalSemanal.classList.add("bg-white", "text-slate-700", "cursor-text");
          inputTotalSemanal.focus();
        } else {
          inputTotalSemanal.disabled = true;
          inputTotalSemanal.classList.remove("bg-white", "text-slate-700", "cursor-text");
          inputTotalSemanal.classList.add("bg-slate-100", "text-slate-400", "cursor-not-allowed");
          actualizarResumenMetaSemanal(0, 0, false);
        }
      });
    }
  }

  const btnBuscar = document.getElementById("btn-buscar-fechas-reporte");
  if (btnBuscar && !btnBuscar.dataset.listenerAttached) {
    btnBuscar.dataset.listenerAttached = "true";
    btnBuscar.addEventListener("click", () => {
      const fechaDesde = document.getElementById("fecha-desde-reporte")?.value;
      const fechaHasta = document.getElementById("fecha-hasta-reporte")?.value;

      const usarMetaManual = checkTotalSemanal ? checkTotalSemanal.checked : false;
      const valorMetaManual = inputTotalSemanal ? Number(inputTotalSemanal.value) || 0 : 0;

      if (!fechaDesde || !fechaHasta) {
        alert("Por favor selecciona ambas fechas (Desde y Hasta).");
        return;
      }

      if (usarMetaManual && valorMetaManual <= 0) {
        alert("Por favor ingresa un valor válido para el total de envíos semanales.");
        inputTotalSemanal.focus();
        return;
      }

      if (fechaDesde > fechaHasta) {
        alert("La fecha 'Desde' no puede ser mayor que la fecha 'Hasta'.");
        return;
      }

      const carterosSeleccionados = obtenerCarterosSeleccionados();
      consultarReportePorFechas(
        fechaDesde,
        fechaHasta,
        usarMetaManual,
        valorMetaManual,
        carterosSeleccionados
      );
    });
  }
}

// ==========================================
// MULTI-SELECCIÓN DE CARTEROS CON CHECKBOXES
// ==========================================
function configurarDropdownCarteros() {
  const wrapper = document.getElementById("dropdown-carteros-wrapper");
  const btnDropdown = document.getElementById("btn-dropdown-carteros");
  const panel = document.getElementById("panel-dropdown-carteros");
  const checkTodos = document.getElementById("check-todos-carteros");
  const btnLimpiar = document.getElementById("btn-limpiar-carteros");
  const inputFiltro = document.getElementById("input-buscar-cartero-lista");

  if (!wrapper || !btnDropdown || !panel || wrapper.dataset.listenerAttached) return;
  wrapper.dataset.listenerAttached = "true";

  btnDropdown.addEventListener("click", (e) => {
    e.stopPropagation();
    panel.classList.toggle("hidden");
  });

  panel.addEventListener("click", (e) => {
    e.stopPropagation();
  });

  document.addEventListener("click", (e) => {
    if (!wrapper.contains(e.target)) {
      panel.classList.add("hidden");
    }
  });

  if (checkTodos) {
    checkTodos.addEventListener("change", (e) => {
      const marcar = e.target.checked;
      const items = document.querySelectorAll(".check-cartero-item");
      items.forEach((chk) => {
        chk.checked = marcar;
      });
      actualizarTextoSeleccionCarteros();
    });
  }

  if (btnLimpiar) {
    btnLimpiar.addEventListener("click", () => {
      if (checkTodos) checkTodos.checked = false;
      const items = document.querySelectorAll(".check-cartero-item");
      items.forEach((chk) => {
        chk.checked = false;
      });
      actualizarTextoSeleccionCarteros();
    });
  }

  if (inputFiltro) {
    inputFiltro.addEventListener("input", (e) => {
      const termino = e.target.value.trim().toLowerCase();
      const filasCheck = document.querySelectorAll("#lista-checks-carteros label");
      filasCheck.forEach((lbl) => {
        const nombre = (lbl.dataset.nombre || "").toLowerCase();
        lbl.classList.toggle("hidden", termino !== "" && !nombre.includes(termino));
      });
    });
  }
}

async function cargarCarterosFiltroReporte() {
  const listaContenedor = document.getElementById("lista-checks-carteros");
  const checkTodos = document.getElementById("check-todos-carteros");
  const clienteSupabase = obtenerClienteSupabase();
  if (!listaContenedor || !clienteSupabase) return;

  try {
    const { data, error } = await clienteSupabase
      .from("colaborador")
      .select("id, nombres")
      .eq("cargo", "MENSAJERO")
      .order("nombres", { ascending: true });

    if (error) throw error;

    listaContenedor.innerHTML = "";
    const todosMarcado = checkTodos ? checkTodos.checked : true;

    (data || []).forEach((colab) => {
      const label = document.createElement("label");
      label.dataset.nombre = colab.nombres;
      label.dataset.id = String(colab.id ?? "");
      label.className =
        "flex items-center gap-2 px-2 py-1.5 rounded-lg hover:bg-indigo-50/70 cursor-pointer select-none transition";

      label.innerHTML = `
        <input type="checkbox" value="${colab.nombres.replace(/"/g, "&quot;")}" data-id="${String(colab.id ?? "")}"
          ${todosMarcado ? "checked" : ""}
          class="check-cartero-item w-3.5 h-3.5 text-indigo-600 rounded border-slate-300 focus:ring-indigo-500 cursor-pointer">
        <span class="text-slate-700 font-medium truncate">${colab.nombres}</span>
      `;

      const inputChk = label.querySelector("input");
      inputChk.addEventListener("change", () => {
        const todosLosChecks = Array.from(document.querySelectorAll(".check-cartero-item"));
        const marcados = todosLosChecks.filter((c) => c.checked);
        if (checkTodos) {
          checkTodos.checked = todosLosChecks.length > 0 && marcados.length === todosLosChecks.length;
        }
        actualizarTextoSeleccionCarteros();
      });

      listaContenedor.appendChild(label);
    });

    actualizarTextoSeleccionCarteros();
  } catch (err) {
    console.warn("No se pudo cargar la lista de carteros para el filtro:", err);
  }
}

function obtenerCarterosSeleccionados() {
  const checkTodos = document.getElementById("check-todos-carteros");
  const todosLosChecks = Array.from(document.querySelectorAll(".check-cartero-item"));
  if (todosLosChecks.length === 0) return null;

  const marcados = todosLosChecks.filter((c) => c.checked).map((c) => c.value.trim());

  if ((checkTodos && checkTodos.checked) || marcados.length === todosLosChecks.length || marcados.length === 0) {
    return null;
  }

  return marcados;
}

function actualizarTextoSeleccionCarteros() {
  const elTexto = document.getElementById("texto-seleccion-carteros");
  if (!elTexto) return;

  const seleccion = obtenerCarterosSeleccionados();
  if (!seleccion) {
    elTexto.innerText = "Todos los carteros";
    return;
  }

  if (seleccion.length === 1) {
    elTexto.innerText = seleccion[0];
  } else {
    elTexto.innerText = `${seleccion.length} carteros seleccionados`;
  }
}

// ==========================================
// FORMATEO DE FECHA Y HORA EN HORA PERÚ (DD/MM/YYYY HH:mm)
// ==========================================
function formatearSoloFechaDDMMYYYY(fechaStr) {
  if (!fechaStr) return "";
  const limpio = String(fechaStr).trim().slice(0, 10);
  const partes = limpio.split("-");
  if (partes.length === 3 && partes[0].length === 4) {
    return `${partes[2]}/${partes[1]}/${partes[0]}`;
  }
  return limpio;
}

function parsearTimestampPeru(texto) {
  const limpio = String(texto || "").trim();
  if (!/^\d{4}-\d{2}-\d{2}[T\s]\d{2}:\d{2}/.test(limpio)) return null;

  let iso = limpio.replace(" ", "T");
  if (/(?:Z|[+-]\d{2}(?::?\d{2})?)$/i.test(iso)) {
    iso = iso.replace(/([+-]\d{2})$/, "$1:00");
  } else {
    iso = `${iso}Z`;
  }

  const dt = new Date(iso);
  return Number.isNaN(dt.getTime()) ? null : dt;
}

function formatearDatePeruDDMMYYYYHHmm(dateObj) {
  if (!(dateObj instanceof Date) || Number.isNaN(dateObj.getTime())) return "";

  const partes = new Intl.DateTimeFormat("en-GB", {
    timeZone: ZONA_HORARIA_PERU,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(dateObj);

  const mapa = {};
  partes.forEach((p) => {
    if (p.type !== "literal") mapa[p.type] = p.value;
  });

  const hh = mapa.hour === "24" ? "00" : mapa.hour;
  return `${mapa.day}/${mapa.month}/${mapa.year} ${hh}:${mapa.minute}`;
}

function obtenerFechaIsoPeru(dateObj) {
  if (!(dateObj instanceof Date) || Number.isNaN(dateObj.getTime())) return "";

  const partes = new Intl.DateTimeFormat("en-CA", {
    timeZone: ZONA_HORARIA_PERU,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(dateObj);

  const mapa = {};
  partes.forEach((p) => {
    if (p.type !== "literal") mapa[p.type] = p.value;
  });

  return `${mapa.year}-${mapa.month}-${mapa.day}`;
}

function tieneHoraExplicitamente(texto) {
  const limpio = String(texto || "").trim();
  if (!limpio) return false;
  if (/^\d{2}\/\d{2}\/\d{4}[\sT]+\d{2}:\d{2}/.test(limpio)) return true;
  if (/^\d{4}-\d{2}-\d{2}[T\s]\d{2}:\d{2}/.test(limpio)) {
    return !/^\d{4}-\d{2}-\d{2}(?:T00:00:00(?:\.0+)?|\s00:00:00(?:\.0+)?)$/.test(limpio);
  }
  return false;
}

function formatearFechaHoraDDMMYYYY(row, fechaFallback = "") {
  if (!row || typeof row !== "object") {
    return formatearSoloFechaDDMMYYYY(fechaFallback);
  }

  const clavesPrioritarias = [
    "fecha_hora_descargo",
    "fecha_descargo",
    "descargo_fecha",
    "hora_descargo",
    "descargo_hora",
    "fecha_cierre",
    "fecha_hora",
    "fecha",
    "fecha_reparto",
    "updated_at",
    "created_at",
  ];

  const clavesDinamicas = Object.keys(row).filter((k) =>
    /(descargo|cierre|fecha|hora|timestamp|time)/i.test(k)
  );

  const todasLasClaves = [...new Set([...clavesPrioritarias, ...clavesDinamicas])];

  for (const clave of todasLasClaves) {
    const valor = row[clave];
    if (valor === null || valor === undefined || String(valor).trim() === "") continue;
    const texto = String(valor).trim();

    if (/^\d{2}\/\d{2}\/\d{4}[\sT]+\d{2}:\d{2}/.test(texto)) {
      return texto.slice(0, 16);
    }

    if (tieneHoraExplicitamente(texto)) {
      const dtPeru = parsearTimestampPeru(texto);
      if (dtPeru) {
        return formatearDatePeruDDMMYYYYHHmm(dtPeru);
      }
    }
  }

  const rawSoloFecha =
    row?.fecha ??
    row?.fecha_descargo ??
    row?.fecha_reparto ??
    fechaFallback;

  const textoFecha = String(rawSoloFecha || "").trim();
  const matchLatam = textoFecha.match(/^(\d{2}\/\d{2}\/\d{4})/);
  if (matchLatam) return matchLatam[1];

  const matchIso = textoFecha.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (matchIso) return `${matchIso[3]}/${matchIso[2]}/${matchIso[1]}`;

  return formatearSoloFechaDDMMYYYY(fechaFallback);
}

function obtenerFechaIsoFila(row, fechaFallback = "") {
  const raw =
    row?.fecha ??
    row?.fecha_descargo ??
    row?.fecha_reparto ??
    row?.fecha_registro ??
    row?.created_at ??
    fechaFallback;
  if (!raw) return "";

  if (tieneHoraExplicitamente(raw)) {
    const dtPeru = parsearTimestampPeru(raw);
    if (dtPeru) return obtenerFechaIsoPeru(dtPeru);
  }

  return String(raw).slice(0, 10);
}

function normalizarNombreColaborador(val) {
  return String(val || "")
    .trim()
    .replace(/\s+/g, " ")
    .toLowerCase();
}

function obtenerIntentosFila(row) {
  if (!row || typeof row !== "object") return 0;
  const valor =
    row.intentos ??
    row.total_intentos ??
    row.total_intento ??
    row.intento ??
    0;
  return Number(valor) || 0;
}

// Completa la hora individual de descargo y los `intentos` desde `entregas` en hora Perú
async function completarHorasDescargoDesdeEntregas(clienteSupabase, filas, desde, hasta) {
  if (!clienteSupabase || !Array.isArray(filas) || filas.length === 0) return filas;

  const necesitaComplemento = filas.some(
    (r) =>
      !/\d{2}:\d{2}/.test(formatearFechaHoraDDMMYYYY(r, desde)) ||
      (r.intentos === undefined && r.total_intentos === undefined)
  );
  if (!necesitaComplemento) return filas;

  try {
    const inicioUtc = `${desde}T00:00:00Z`;
    const finUtc = `${hasta}T23:59:59.999Z`;

    const [{ data: entregasData, error: errEntregas }, { data: colabsData }] = await Promise.all([
      clienteSupabase
        .from("entregas")
        .select("id, colaborador_id, fecha, entregados, devueltos, total, intentos")
        .gte("fecha", inicioUtc)
        .lte("fecha", finUtc)
        .order("fecha", { ascending: false })
        .limit(1000),
      clienteSupabase
        .from("colaborador")
        .select("id, nombres")
        .limit(1000),
    ]);

    if (errEntregas || !Array.isArray(entregasData) || entregasData.length === 0) {
      return filas;
    }

    const nombrePorId = new Map();
    const idPorNombre = new Map();
    if (Array.isArray(colabsData)) {
      colabsData.forEach((c) => {
        const idStr = String(c.id ?? "").trim();
        const nomNorm = normalizarNombreColaborador(c.nombres);
        if (idStr) nombrePorId.set(idStr, nomNorm);
        if (nomNorm && idStr) idPorNombre.set(nomNorm, idStr);
      });
    }

    const mapaDescargo = new Map();
    const mapaIntentos = new Map();

    entregasData.forEach((ent) => {
      const dtPeru = parsearTimestampPeru(ent.fecha);
      if (!dtPeru) return;

      const fechaPeruIso = obtenerFechaIsoPeru(dtPeru);
      const colabIdStr = String(ent.colaborador_id ?? "").trim();
      const colabNombreNorm = nombrePorId.get(colabIdStr) || "";
      const intentosEnt = Number(ent.intentos) || 0;

      const llaves = [];
      if (colabIdStr) llaves.push(`${fechaPeruIso}||id:${colabIdStr}`);
      if (colabNombreNorm) llaves.push(`${fechaPeruIso}||nom:${colabNombreNorm}`);

      llaves.forEach((k) => {
        const prev = mapaDescargo.get(k);
        if (!prev || dtPeru.getTime() > prev.getTime()) {
          mapaDescargo.set(k, dtPeru);
        }
        mapaIntentos.set(k, (mapaIntentos.get(k) || 0) + intentosEnt);
      });
    });

    return filas.map((fila) => {
      const fechaIso = obtenerFechaIsoFila(fila, desde);
      const colabNombreNorm = normalizarNombreColaborador(fila.colaborador);
      const colabIdFila = String(
        fila.colaborador_id ?? idPorNombre.get(colabNombreNorm) ?? ""
      ).trim();

      const dtEncontrado =
        (colabIdFila ? mapaDescargo.get(`${fechaIso}||id:${colabIdFila}`) : null) ||
        (colabNombreNorm ? mapaDescargo.get(`${fechaIso}||nom:${colabNombreNorm}`) : null);

      const intentosDesdeEntregas =
        (colabIdFila ? mapaIntentos.get(`${fechaIso}||id:${colabIdFila}`) : undefined) ??
        (colabNombreNorm ? mapaIntentos.get(`${fechaIso}||nom:${colabNombreNorm}`) : undefined);

      const filaActualizada = { ...fila };

      if (!/\d{2}:\d{2}/.test(formatearFechaHoraDDMMYYYY(filaActualizada, desde)) && dtEncontrado) {
        filaActualizada.fecha_hora_descargo = formatearDatePeruDDMMYYYYHHmm(dtEncontrado);
      }

      if (
        filaActualizada.intentos === undefined &&
        filaActualizada.total_intentos === undefined &&
        intentosDesdeEntregas !== undefined
      ) {
        filaActualizada.intentos = intentosDesdeEntregas;
      }

      return filaActualizada;
    });
  } catch (err) {
    console.warn("No se pudieron obtener las horas o intentos individuales de entregas:", err);
    return filas;
  }
}

function generarRangoFechas(desdeStr, hastaStr) {
  if (desdeStr === hastaStr) {
    return [desdeStr];
  }

  const fechas = [];
  const [y1, m1, d1] = desdeStr.split("-").map(Number);
  const [y2, m2, d2] = hastaStr.split("-").map(Number);

  const actual = new Date(Date.UTC(y1, m1 - 1, d1));
  const fin = new Date(Date.UTC(y2, m2 - 1, d2));

  while (actual <= fin) {
    const yyyy = actual.getUTCFullYear();
    const mm = String(actual.getUTCMonth() + 1).padStart(2, "0");
    const dd = String(actual.getUTCDate()).padStart(2, "0");
    fechas.push(`${yyyy}-${mm}-${dd}`);
    actual.setUTCDate(actual.getUTCDate() + 1);
  }

  return fechas;
}

function configurarBotonMaximizarTabla() {
  const btnMax = document.getElementById("btn-toggle-maximizar-tabla");
  const contenedorTabla = document.getElementById("contenedor-tabla-reportes");
  const headerFiltros = document.getElementById("header-filtros-reportes");
  const seccionGraficos = document.getElementById("seccion-graficos-reportes");
  const rootModulo = document.getElementById("modulo-reportes-root");

  if (!btnMax || !contenedorTabla || btnMax.dataset.listenerAttached) return;
  btnMax.dataset.listenerAttached = "true";

  btnMax.addEventListener("click", () => {
    tablaMaximizada = !tablaMaximizada;

    if (tablaMaximizada) {
      headerFiltros?.classList.add("hidden");
      seccionGraficos?.classList.add("hidden");
      rootModulo?.classList.remove("gap-2.5");
      rootModulo?.classList.add("gap-0");
      contenedorTabla.classList.remove("rounded-2xl");
      contenedorTabla.classList.add("rounded-xl", "h-full");
    } else {
      headerFiltros?.classList.remove("hidden");
      seccionGraficos?.classList.remove("hidden");
      rootModulo?.classList.remove("gap-0");
      rootModulo?.classList.add("gap-2.5");
      contenedorTabla.classList.remove("rounded-xl", "h-full");
      contenedorTabla.classList.add("rounded-2xl");
    }

    actualizarEstadoVisualBotonMaximizar();

    if (!tablaMaximizada) {
      setTimeout(() => {
        chartTotalesGenerales?.resize();
        chartColaboradoresFechas?.resize();
      }, 50);
    }
  });

  actualizarEstadoVisualBotonMaximizar();
}

function actualizarEstadoVisualBotonMaximizar() {
  const btnMax = document.getElementById("btn-toggle-maximizar-tabla");
  const textoBtn = document.getElementById("texto-maximizar-tabla");
  const iconoWrap = document.getElementById("icono-maximizar-tabla");

  if (!btnMax || !textoBtn || !iconoWrap) return;

  if (tablaMaximizada) {
    textoBtn.innerText = "Minimizar";
    btnMax.title = "Minimizar tabla";
    iconoWrap.innerHTML = `<i data-lucide="minimize-2" class="w-3 h-3"></i>`;
  } else {
    textoBtn.innerText = "Maximizar";
    btnMax.title = "Maximizar tabla";
    iconoWrap.innerHTML = `<i data-lucide="square" class="w-3 h-3"></i>`;
  }

  if (typeof lucide !== "undefined") {
    lucide.createIcons();
  }
}

function actualizarCifrasConsolidado(entregados, devueltos, intentos, totalEnvios = null) {
  const numEntregados = Number(entregados) || 0;
  const numDevueltos = Number(devueltos) || 0;
  const numIntentos = Number(intentos) || 0;
  const numTotal =
    totalEnvios !== null
      ? Number(totalEnvios) || 0
      : numEntregados + numDevueltos + numIntentos;

  const elEntregados = document.getElementById("consolidado-entregados");
  const elDevueltos = document.getElementById("consolidado-devueltos");
  const elIntentos = document.getElementById("consolidado-intentos");
  const elTotal = document.getElementById("consolidado-total");

  if (elEntregados) elEntregados.innerText = numEntregados;
  if (elDevueltos) elDevueltos.innerText = numDevueltos;
  if (elIntentos) elIntentos.innerText = numIntentos;
  if (elTotal) elTotal.innerText = numTotal;
}

function actualizarResumenMetaSemanal(metaSemana, entregados, activa) {
  const box = document.getElementById("resumen-meta-semanal");
  if (!box) return;

  if (!activa || metaSemana <= 0) {
    box.classList.add("hidden");
    return;
  }

  const avancePct = ((entregados / metaSemana) * 100).toFixed(2);
  const restante = Math.max(0, metaSemana - entregados);

  const elMeta = document.getElementById("meta-semanal-valor");
  const elPct = document.getElementById("meta-semanal-avance-pct");
  const elRest = document.getElementById("meta-semanal-restante");

  if (elMeta) elMeta.innerText = metaSemana;
  if (elPct) elPct.innerText = `${avancePct}%`;
  if (elRest) elRest.innerText = restante;

  box.classList.remove("hidden");
}

document.addEventListener("DOMContentLoaded", () => {
  inicializarModuloReportes();
});

window.cargarReportes = inicializarModuloReportes;

function inicializarGraficos() {
  const canvasTotales = document.getElementById("chartTotalesGenerales");
  if (canvasTotales) {
    if (chartTotalesGenerales) chartTotalesGenerales.destroy();
    const ctxTotales = canvasTotales.getContext("2d");
    chartTotalesGenerales = new Chart(ctxTotales, {
      type: "doughnut",
      data: {
        labels: ["Entregados", "Devueltos", "Intentos"],
        datasets: [{
          data: [0, 0, 0],
          backgroundColor: ["#10b981", "#f43f5e", "#f59e0b"],
          borderWidth: 2,
          borderColor: "#ffffff",
        }],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: {
            position: "bottom",
            labels: {
              boxWidth: 9,
              font: { size: 9.5 },
              generateLabels: (chart) => {
                const data = chart.data;
                const values = data.datasets[0]?.data || [];
                const entregadosVal = Number(values[0]) || 0;
                const devueltosVal = Number(values[1]) || 0;
                const intentosVal = Number(values[2]) || 0;
                const totalVal = entregadosVal + devueltosVal + intentosVal;

                const baseItems = data.labels.map((label, i) => ({
                  text: `${label}: ${Number(values[i]) || 0}`,
                  fillStyle: data.datasets[0].backgroundColor[i],
                  strokeStyle: data.datasets[0].borderColor,
                  lineWidth: data.datasets[0].borderWidth,
                  hidden: !chart.getDataVisibility(i),
                  index: i,
                }));

                baseItems.push({
                  text: `Total: ${totalVal}`,
                  fillStyle: "#e2e8f0",
                  strokeStyle: "#cbd5e1",
                  lineWidth: 1,
                  hidden: false,
                  index: -1,
                });

                return baseItems;
              },
            },
          },
        },
      },
    });
  }

  const canvasColab = document.getElementById("chartColaboradoresFechas");
  if (canvasColab) {
    if (chartColaboradoresFechas) chartColaboradoresFechas.destroy();
    const ctxColab = canvasColab.getContext("2d");
    chartColaboradoresFechas = new Chart(ctxColab, {
      type: "line",
      data: { labels: [], datasets: [] },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        scales: {
          x: { grid: { display: false }, ticks: { font: { size: 10 } } },
          y: { grid: { color: "#f1f5f9" }, ticks: { font: { size: 10 } } },
        },
        plugins: {
          legend: { position: "top", labels: { boxWidth: 10, font: { size: 10 } } },
        },
      },
    });
  }
}

async function consultarReportePorFechas(
  desde,
  hasta,
  usarMetaManual,
  valorMetaManual,
  carterosSeleccionados = null
) {
  const tablaCuerpo = document.getElementById("tabla-reportes-cuerpo");
  if (!tablaCuerpo) return;

  tablaCuerpo.innerHTML = `<tr><td colspan="7" class="p-4 text-center text-slate-400">Consultando información...</td></tr>`;

  const fechasRango = generarRangoFechas(desde, hasta);
  const etiquetasFechas = fechasRango.map(formatearSoloFechaDDMMYYYY);
  const clienteSupabase = obtenerClienteSupabase();

  try {
    const { data, error } = await clienteSupabase.rpc(
      "obtener_reporte_detallado",
      {
        p_desde: desde,
        p_hasta: hasta,
      }
    );

    if (error) throw error;

    const todasLasFilas = Array.isArray(data) ? data : [];

    const setCarteros = Array.isArray(carterosSeleccionados)
      ? new Set(carterosSeleccionados.map((n) => normalizarNombreColaborador(n)))
      : null;

    let filas = setCarteros
      ? todasLasFilas.filter((item) =>
          setCarteros.has(normalizarNombreColaborador(item.colaborador))
        )
      : todasLasFilas;

    if (filas.length === 0) {
      const sufijoCartero = setCarteros
        ? ` para ${carterosSeleccionados.join(", ")}`
        : "";
      const desdeFmt = formatearSoloFechaDDMMYYYY(desde);
      const hastaFmt = formatearSoloFechaDDMMYYYY(hasta);
      const mensajeVacio =
        desde === hasta
          ? `No hay datos${sufijoCartero} en la fecha ${desdeFmt}.`
          : `No hay datos${sufijoCartero} en este rango de fechas (${desdeFmt} a ${hastaFmt}).`;

      tablaCuerpo.innerHTML = `<tr><td colspan="7" class="p-4 text-center text-slate-400">${mensajeVacio}</td></tr>`;

      actualizarCifrasConsolidado(0, 0, 0, 0);
      actualizarResumenMetaSemanal(0, 0, false);

      if (chartTotalesGenerales) {
        chartTotalesGenerales.data.datasets[0].data = [0, 0, 0];
        chartTotalesGenerales.update();
      }

      const labelEfectividad = document.getElementById("label-efectividad-general");
      if (labelEfectividad) labelEfectividad.innerText = `Efectividad: 0%`;

      if (chartColaboradoresFechas) {
        chartColaboradoresFechas.data.labels = etiquetasFechas;
        chartColaboradoresFechas.data.datasets = [];
        chartColaboradoresFechas.update();
      }
      return;
    }

    filas = await completarHorasDescargoDesdeEntregas(clienteSupabase, filas, desde, hasta);

    let sumaEntregadosGeneral = 0;
    let sumaDevueltosGeneral = 0;
    let sumaIntentosGeneral = 0;
    let sumaEnviosReales = 0;

    const colaboradoresUnicos = [...new Set(filas.map((item) => item.colaborador))];
    const coloresPalette = ["#3b82f6", "#10b981", "#f59e0b", "#8b5cf6", "#ec4899", "#06b6d4"];

    const datasetsColaboradores = colaboradoresUnicos.map((colab, index) => {
      const datosPorFecha = fechasRango.map((fecha) => {
        const registrosDiaColab = filas.filter(
          (item) => obtenerFechaIsoFila(item, desde) === fecha && item.colaborador === colab
        );
        return registrosDiaColab.reduce((acc, r) => acc + (Number(r.total_entregados) || 0), 0);
      });

      return {
        label: colab,
        data: datosPorFecha,
        borderColor: coloresPalette[index % coloresPalette.length],
        backgroundColor: coloresPalette[index % coloresPalette.length],
        tension: 0.2,
        fill: false,
      };
    });

    tablaCuerpo.innerHTML = "";

    filas.forEach((row) => {
      const fechaHoraVisible = formatearFechaHoraDDMMYYYY(row, desde);
      const entregadosFila = Number(row.total_entregados) || 0;
      const devueltosFila = Number(row.total_devueltos) || 0;
      const intentosFila = obtenerIntentosFila(row);
      const totalFila = entregadosFila + devueltosFila + intentosFila;
      const enviosFila = Number(row.total_envios) || totalFila;

      sumaEntregadosGeneral += entregadosFila;
      sumaDevueltosGeneral += devueltosFila;
      sumaIntentosGeneral += intentosFila;
      sumaEnviosReales += enviosFila;

      const baseFila = totalFila > 0 ? totalFila : enviosFila;
      let efectividadFila =
        baseFila > 0 ? ((entregadosFila / baseFila) * 100).toFixed(2) : "0.00";

      if (usarMetaManual && valorMetaManual > 0) {
        efectividadFila = ((entregadosFila / valorMetaManual) * 100).toFixed(2);
      }

      tablaCuerpo.innerHTML += `
        <tr class="hover:bg-slate-50 transition">
          <td class="p-2.5 font-medium whitespace-nowrap">${fechaHoraVisible}</td>
          <td class="p-2.5 font-semibold text-slate-800">${row.colaborador}</td>
          <td class="p-2.5 text-center font-bold text-slate-800">${enviosFila}</td>
          <td class="p-2.5 text-center text-emerald-600 font-semibold">${entregadosFila}</td>
          <td class="p-2.5 text-center text-rose-600 font-semibold">${devueltosFila}</td>
          <td class="p-2.5 text-center text-amber-700 font-semibold">${intentosFila}</td>
          <td class="p-2.5 text-center">
            <span class="px-2 py-0.5 bg-emerald-50 text-emerald-700 rounded-full font-bold text-[10px]">${efectividadFila}%</span>
          </td>
        </tr>
      `;
    });

    const totalConsolidado =
      sumaEntregadosGeneral + sumaDevueltosGeneral + sumaIntentosGeneral;
    actualizarCifrasConsolidado(
      sumaEntregadosGeneral,
      sumaDevueltosGeneral,
      sumaIntentosGeneral,
      totalConsolidado
    );

    if (chartTotalesGenerales) {
      chartTotalesGenerales.data.datasets[0].data = [
        sumaEntregadosGeneral,
        sumaDevueltosGeneral,
        sumaIntentosGeneral,
      ];
      chartTotalesGenerales.update();
    }

    let divisorBase = totalConsolidado > 0 ? totalConsolidado : sumaEnviosReales;
    let infoMetaTexto = "";

    if (usarMetaManual && valorMetaManual > 0) {
      divisorBase = valorMetaManual;
      const restanteSemanal = Math.max(0, valorMetaManual - sumaEntregadosGeneral);
      infoMetaTexto = ` vs Semana (${valorMetaManual}) | Restante: ${restanteSemanal}`;
      actualizarResumenMetaSemanal(valorMetaManual, sumaEntregadosGeneral, true);
    } else {
      actualizarResumenMetaSemanal(0, 0, false);
    }

    const efectividadGeneral =
      divisorBase > 0
        ? ((sumaEntregadosGeneral / divisorBase) * 100).toFixed(2)
        : "0.00";

    const labelEfectividad = document.getElementById("label-efectividad-general");
    if (labelEfectividad) {
      labelEfectividad.innerText = `Efectividad: ${efectividadGeneral}%${infoMetaTexto}`;
    }

    if (chartColaboradoresFechas) {
      chartColaboradoresFechas.data.labels = etiquetasFechas;
      chartColaboradoresFechas.data.datasets = datasetsColaboradores;
      chartColaboradoresFechas.update();
    }
  } catch (error) {
    console.error("Error al consultar Supabase:", error);
    tablaCuerpo.innerHTML = `<tr><td colspan="7" class="p-4 text-center text-rose-500">Error al procesar los reportes.</td></tr>`;
  }
}

// ==========================================
// EXPORTAR REPORTE RENDERIZADO A PDF
// ==========================================
// Columnas por fecha en el reporte:
// EE = Entrega Efectiva | D = Devueltos | I = Intentos | TE = Total Envíos

function obtenerClienteSupabaseReporte() {
  return (
    (typeof obtenerClienteSupabase === "function" &&
      obtenerClienteSupabase()) ||
    window.supabaseClient ||
    window.supabase ||
    (typeof supabase !== "undefined" ? supabase : null)
  );
}

function obtenerFechaLimaDesdeISO(isoString) {
  if (!isoString) return "";
  const fecha = new Date(isoString);
  if (Number.isNaN(fecha.getTime())) return "";
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Lima",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(fecha);
}

function formatearFechaCortaDDMM(yyyyMmDd) {
  if (!yyyyMmDd || !/^\d{4}-\d{2}-\d{2}$/.test(yyyyMmDd)) return yyyyMmDd || "";
  const [, m, d] = yyyyMmDd.split("-");
  return `${d}/${m}`;
}

function listarFechasEnRango(desdeStr, hastaStr) {
  const inicio = new Date(`${desdeStr}T12:00:00-05:00`);
  const fin = new Date(`${hastaStr}T12:00:00-05:00`);
  if (Number.isNaN(inicio.getTime()) || Number.isNaN(fin.getTime())) return [];

  const fechas = [];
  const cursor = new Date(inicio);
  while (cursor <= fin) {
    const partes = new Intl.DateTimeFormat("en-CA", {
      timeZone: "America/Lima",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).formatToParts(cursor);
    const y = partes.find((p) => p.type === "year")?.value;
    const m = partes.find((p) => p.type === "month")?.value;
    const d = partes.find((p) => p.type === "day")?.value;
    fechas.push(`${y}-${m}-${d}`);
    cursor.setDate(cursor.getDate() + 1);
  }
  return fechas;
}

async function construirMatrizReportePorFechas(fechaDesdeRaw, fechaHastaRaw) {
  const sb = obtenerClienteSupabaseReporte();
  if (!sb) {
    throw new Error("No se encontró el cliente de Supabase.");
  }

  const hoyLima = obtenerFechaLimaDesdeISO(new Date().toISOString());
  let desde = (fechaDesdeRaw || fechaHastaRaw || hoyLima).trim();
  let hasta = (fechaHastaRaw || fechaDesdeRaw || hoyLima).trim();
  if (desde > hasta) {
    [desde, hasta] = [hasta, desde];
  }

  const inicioISO = new Date(`${desde}T00:00:00-05:00`).toISOString();
  const finISO = new Date(`${hasta}T23:59:59.999-05:00`).toISOString();

  const { data: carterosData, error: errorCarteros } = await sb
    .from("colaborador")
    .select("id, nombres, cargo")
    .eq("cargo", "MENSAJERO")
    .order("nombres", { ascending: true });

  if (errorCarteros) throw errorCarteros;

  const { data: entregasData, error: errorEntregas } = await sb
    .from("entregas")
    .select("colaborador_id, entregados, devueltos, intentos, total, fecha")
    .gte("fecha", inicioISO)
    .lte("fecha", finISO)
    .order("fecha", { ascending: true });

  if (errorEntregas) throw errorEntregas;

  const seleccionCarteros =
    typeof obtenerCarterosSeleccionados === "function"
      ? obtenerCarterosSeleccionados()
      : null;

  const carterosFiltrados = (carterosData || []).filter((c) => {
    if (!seleccionCarteros || seleccionCarteros.length === 0) return true;
    return (
      seleccionCarteros.includes(String(c.id)) ||
      seleccionCarteros.includes(c.nombres)
    );
  });

  // Mapa: colaborador_id -> Map(fechaYYYYMMDD -> { ee, d, i, te })
  const datosPorCartero = new Map();
  const fechasConDatos = new Set();

  carterosFiltrados.forEach((c) => {
    datosPorCartero.set(String(c.id), {
      id: c.id,
      nombre: c.nombres,
      porFecha: new Map(),
    });
  });

  (entregasData || []).forEach((reg) => {
    const keyColab = String(reg.colaborador_id);
    if (!datosPorCartero.has(keyColab)) return;

    const fechaDia = obtenerFechaLimaDesdeISO(reg.fecha);
    if (!fechaDia) return;

    fechasConDatos.add(fechaDia);

    const ee = Number(reg.entregados ?? 0) || 0;
    const d = Number(reg.devueltos ?? 0) || 0;
    const i = Number(reg.intentos ?? 0) || 0;
    const te =
      reg.total !== null && reg.total !== undefined
        ? Number(reg.total) || 0
        : ee + d + i;

    const entradaCartero = datosPorCartero.get(keyColab);
    const actual = entradaCartero.porFecha.get(fechaDia) || {
      ee: 0,
      d: 0,
      i: 0,
      te: 0,
    };

    entradaCartero.porFecha.set(fechaDia, {
      ee: actual.ee + ee,
      d: actual.d + d,
      i: actual.i + i,
      te: actual.te + te,
    });
  });

  // Si el rango es corto (<= 10 días), muestra todas las fechas del rango; si es más amplio, muestra las fechas con registros ordenadas
  const fechasRango = listarFechasEnRango(desde, hasta);
  const fechasColumnas =
    fechasRango.length > 0 && fechasRango.length <= 10
      ? fechasRango
      : [...fechasConDatos].sort();

  const filas = [...datosPorCartero.values()].map((c) => {
    let totalEE = 0;
    let totalD = 0;
    let totalI = 0;
    let totalTE = 0;

    const celdasFecha = fechasColumnas.map((fecha) => {
      const m = c.porFecha.get(fecha) || { ee: 0, d: 0, i: 0, te: 0 };
      totalEE += m.ee;
      totalD += m.d;
      totalI += m.i;
      totalTE += m.te;
      return { fecha, ...m };
    });

    const efectividad =
      totalTE > 0 ? `${Math.round((totalEE / totalTE) * 100)}%` : "0%";

    return {
      id: c.id,
      nombre: c.nombre,
      celdasFecha,
      totalEE,
      totalD,
      totalI,
      totalTE,
      efectividad,
    };
  });

  const totalesPorFecha = fechasColumnas.map((fecha) => {
    let ee = 0;
    let d = 0;
    let i = 0;
    let te = 0;
    filas.forEach((f) => {
      const celda = f.celdasFecha.find((x) => x.fecha === fecha);
      if (celda) {
        ee += celda.ee;
        d += celda.d;
        i += celda.i;
        te += celda.te;
      }
    });
    return { fecha, ee, d, i, te };
  });

  const granTotalEE = totalesPorFecha.reduce((acc, x) => acc + x.ee, 0);
  const granTotalD = totalesPorFecha.reduce((acc, x) => acc + x.d, 0);
  const granTotalI = totalesPorFecha.reduce((acc, x) => acc + x.i, 0);
  const granTotalTE = totalesPorFecha.reduce((acc, x) => acc + x.te, 0);

  return {
    desde,
    hasta,
    fechasColumnas,
    filas,
    totalesPorFecha,
    granTotalEE,
    granTotalD,
    granTotalI,
    granTotalTE,
  };
}

// Renderiza la tabla matricial sin repetir mensajeros en pantalla si existe el contenedor
window.renderizarReporteMatrizFechas = async function () {
  const tbody = document.getElementById("tabla-reportes-cuerpo");
  const thead = document.getElementById("tabla-reportes-cabecera");
  const fechaDesdeRaw =
    document.getElementById("fecha-desde-reporte")?.value || "";
  const fechaHastaRaw =
    document.getElementById("fecha-hasta-reporte")?.value || "";

  const matriz = await construirMatrizReportePorFechas(
    fechaDesdeRaw,
    fechaHastaRaw,
  );

  if (thead) {
    const grupoFechasTH = matriz.fechasColumnas
      .map(
        (f) =>
          `<th colspan="4" class="text-center border border-slate-300 px-2 py-1 bg-slate-100">${formatearFechaCortaDDMM(f)}</th>`,
      )
      .join("");

    const subColumnasTH = matriz.fechasColumnas
      .map(
        () => `
        <th class="text-center border border-slate-300 px-1.5 py-1 text-[10px]">EE</th>
        <th class="text-center border border-slate-300 px-1.5 py-1 text-[10px]">D</th>
        <th class="text-center border border-slate-300 px-1.5 py-1 text-[10px]">I</th>
        <th class="text-center border border-slate-300 px-1.5 py-1 text-[10px]">TE</th>
      `,
      )
      .join("");

    thead.innerHTML = `
      <tr>
        <th rowspan="2" class="border border-slate-300 px-2.5 py-1.5 text-left align-middle">Colaborador</th>
        ${grupoFechasTH}
        <th colspan="4" class="text-center border border-slate-300 px-2 py-1 bg-blue-50">Total Rango</th>
      </tr>
      <tr>
        ${subColumnasTH}
        <th class="text-center border border-slate-300 px-1.5 py-1 text-[10px] bg-blue-50">EE</th>
        <th class="text-center border border-slate-300 px-1.5 py-1 text-[10px] bg-blue-50">D</th>
        <th class="text-center border border-slate-300 px-1.5 py-1 text-[10px] bg-blue-50">I</th>
        <th class="text-center border border-slate-300 px-1.5 py-1 text-[10px] bg-blue-50">TE</th>
      </tr>
    `;
  }

  if (tbody) {
    if (matriz.filas.length === 0) {
      const cols = 1 + matriz.fechasColumnas.length * 4 + 4;
      tbody.innerHTML = `<tr><td colspan="${cols}" class="py-4 text-center text-slate-400 text-xs">No hay registros en el rango seleccionado.</td></tr>`;
    } else {
      const cuerpoFilas = matriz.filas
        .map((f) => {
          const celdas = f.celdasFecha
            .map(
              (c) => `
              <td class="text-center border border-slate-200 px-1.5 py-1">${c.ee}</td>
              <td class="text-center border border-slate-200 px-1.5 py-1">${c.d}</td>
              <td class="text-center border border-slate-200 px-1.5 py-1">${c.i}</td>
              <td class="text-center border border-slate-200 px-1.5 py-1 font-semibold">${c.te}</td>
            `,
            )
            .join("");

          return `
            <tr class="hover:bg-slate-50">
              <td class="border border-slate-200 px-2.5 py-1 font-medium text-slate-800 whitespace-nowrap">${f.nombre}</td>
              ${celdas}
              <td class="text-center border border-slate-200 px-1.5 py-1 bg-blue-50/50">${f.totalEE}</td>
              <td class="text-center border border-slate-200 px-1.5 py-1 bg-blue-50/50">${f.totalD}</td>
              <td class="text-center border border-slate-200 px-1.5 py-1 bg-blue-50/50">${f.totalI}</td>
              <td class="text-center border border-slate-200 px-1.5 py-1 font-bold bg-blue-50/50">${f.totalTE}</td>
            </tr>
          `;
        })
        .join("");

      const totalesCeldas = matriz.totalesPorFecha
        .map(
          (t) => `
          <td class="text-center border border-slate-300 px-1.5 py-1 font-bold bg-slate-100">${t.ee}</td>
          <td class="text-center border border-slate-300 px-1.5 py-1 font-bold bg-slate-100">${t.d}</td>
          <td class="text-center border border-slate-300 px-1.5 py-1 font-bold bg-slate-100">${t.i}</td>
          <td class="text-center border border-slate-300 px-1.5 py-1 font-bold bg-slate-100">${t.te}</td>
        `,
        )
        .join("");

      tbody.innerHTML = `
        ${cuerpoFilas}
        <tr>
          <td class="border border-slate-300 px-2.5 py-1.5 font-bold bg-slate-100">TOTAL GENERAL</td>
          ${totalesCeldas}
          <td class="text-center border border-slate-300 px-1.5 py-1.5 font-bold bg-blue-100">${matriz.granTotalEE}</td>
          <td class="text-center border border-slate-300 px-1.5 py-1.5 font-bold bg-blue-100">${matriz.granTotalD}</td>
          <td class="text-center border border-slate-300 px-1.5 py-1.5 font-bold bg-blue-100">${matriz.granTotalI}</td>
          <td class="text-center border border-slate-300 px-1.5 py-1.5 font-bold bg-blue-100">${matriz.granTotalTE}</td>
        </tr>
      `;
    }
  }

  return matriz;
};

// Función principal de exportación a PDF / Impresión por fechas sin repetir mensajeros
window.miFuncionReporte = async function () {
  const fechaDesdeRaw =
    document.getElementById("fecha-desde-reporte")?.value || "";
  const fechaHastaRaw =
    document.getElementById("fecha-hasta-reporte")?.value || "";

  let matriz;
  try {
    matriz = await window.renderizarReporteMatrizFechas();
  } catch (err) {
    console.error("Error generando reporte matricial:", err);
    alert("No se pudo generar el reporte por fechas.");
    return;
  }

  if (!matriz || matriz.filas.length === 0) {
    alert("No hay datos para generar el reporte en el rango seleccionado.");
    return;
  }

  const fechaDesdeFmt =
    typeof formatearSoloFechaDDMMYYYY === "function"
      ? formatearSoloFechaDDMMYYYY(matriz.desde)
      : matriz.desde;
  const fechaHastaFmt =
    typeof formatearSoloFechaDDMMYYYY === "function"
      ? formatearSoloFechaDDMMYYYY(matriz.hasta)
      : matriz.hasta;

  const seleccionCarteros =
    typeof obtenerCarterosSeleccionados === "function"
      ? obtenerCarterosSeleccionados()
      : null;
  const carteroFiltroPDF = seleccionCarteros
    ? seleccionCarteros.join(", ")
    : "Todos los mensajeros";

  const efectividadGeneral =
    matriz.granTotalTE > 0
      ? `${Math.round((matriz.granTotalEE / matriz.granTotalTE) * 100)}%`
      : "0%";

  const fmtNum = (val) =>
    val === 0 ? `<span class="cero">0</span>` : String(val);

  const thFechas = matriz.fechasColumnas
    .map(
      (f) =>
        `<th colspan="4" class="grupo-fecha">${formatearFechaCortaDDMM(f)}</th>`,
    )
    .join("");

  const thSub = matriz.fechasColumnas
    .map(
      () =>
        `<th class="sub grupo-start">EE</th>` +
        `<th class="sub">D</th>` +
        `<th class="sub">I</th>` +
        `<th class="sub grupo-end">TE</th>`,
    )
    .join("");

  const filasHTML = matriz.filas
    .map((f) => {
      const celdasFechasHTML = f.celdasFecha
        .map(
          (c) => `
          <td class="num grupo-start">${fmtNum(c.ee)}</td>
          <td class="num">${fmtNum(c.d)}</td>
          <td class="num">${fmtNum(c.i)}</td>
          <td class="num total-dia grupo-end">${fmtNum(c.te)}</td>
        `,
        )
        .join("");

      return `
        <tr>
          <td class="colab">${f.nombre}</td>
          ${celdasFechasHTML}
          <td class="num total-rango rango-start">${fmtNum(f.totalEE)}</td>
          <td class="num total-rango">${fmtNum(f.totalD)}</td>
          <td class="num total-rango">${fmtNum(f.totalI)}</td>
          <td class="num total-rango total-rango-te bold rango-end">${fmtNum(f.totalTE)}</td>
        </tr>
      `;
    })
    .join("");

  const totalesDiaHTML = matriz.totalesPorFecha
    .map(
      (t) => `
      <td class="num pie grupo-start">${fmtNum(t.ee)}</td>
      <td class="num pie">${fmtNum(t.d)}</td>
      <td class="num pie">${fmtNum(t.i)}</td>
      <td class="num pie bold grupo-end">${fmtNum(t.te)}</td>
    `,
    )
    .join("");

  const ventanaImpresion = window.open("", "_blank", "width=1180,height=760");
  if (!ventanaImpresion) {
    alert("Permite las ventanas emergentes para exportar el reporte en PDF.");
    return;
  }

  ventanaImpresion.document.write(`
    <!DOCTYPE html>
    <html lang="es">
    <head>
      <meta charset="UTF-8" />
      <title>Reporte por Fechas (${fechaDesdeFmt} - ${fechaHastaFmt})</title>
      <style>
        @page { size: A4 landscape; margin: 8mm; }
        * {
          box-sizing: border-box;
          -webkit-print-color-adjust: exact;
          print-color-adjust: exact;
        }
        body {
          font-family: Arial, sans-serif;
          font-size: 10.5px;
          color: #0f172a;
          margin: 10px;
        }
        h1 { font-size: 15px; margin: 0 0 4px 0; color: #0f172a; }
        .meta { font-size: 10.5px; color: #334155; margin-bottom: 8px; }
        .leyenda {
          font-size: 10px;
          color: #0f172a;
          background: #f1f5f9;
          border: 1.5px solid #475569;
          padding: 5px 8px;
          border-radius: 4px;
          margin-bottom: 8px;
        }
        .resumen { display: flex; gap: 10px; margin-bottom: 10px; font-size: 10.5px; }
        .resumen div {
          background: #f8fafc;
          border: 1.5px solid #475569;
          padding: 5px 10px;
          border-radius: 4px;
        }

        table {
          width: 100%;
          border-collapse: collapse;
          border: 2px solid #0f172a;
          font-size: 9.5px;
        }
        th, td {
          border: 1px solid #94a3b8;
          padding: 3.5px 4px;
        }

        /* Encabezados */
        thead th {
          background: #e2e8f0;
          color: #0f172a;
          text-align: center;
          border-bottom: 1.5px solid #0f172a;
        }
        th.grupo-fecha {
          background: #cbd5e1;
          font-weight: 700;
          border-left: 2px solid #1e293b;
          border-right: 2px solid #1e293b;
        }
        th.sub {
          font-size: 8.5px;
          background: #f1f5f9;
          color: #1e293b;
        }
        th.rango-hdr {
          background: #bfdbfe !important;
          border-left: 2.5px solid #0f172a;
          border-right: 2px solid #0f172a;
        }
        th.rango-sub {
          background: #dbeafe !important;
        }

        /* Márgenes verticales entre bloques de días */
        .grupo-start { border-left: 2px solid #1e293b !important; }
        .grupo-end   { border-right: 2px solid #1e293b !important; }

        /* Columna mensajero */
        td.colab, th.colab-hdr {
          text-align: left;
          font-weight: 700;
          white-space: nowrap;
          background: #f8fafc;
          border-right: 2.5px solid #0f172a !important;
        }

        /* Celdas numéricas */
        td.num { text-align: center; }
        tbody tr:nth-child(even) td { background: #f8fafc; }
        tbody tr:hover td { background: #eef2ff; }

        td.total-dia {
          font-weight: 700;
          background: #e2e8f0 !important;
          color: #0f172a;
        }

        /* Bloque Total Rango */
        .rango-start { border-left: 2.5px solid #0f172a !important; }
        .rango-end   { border-right: 2px solid #0f172a !important; }
        td.total-rango {
          background: #eff6ff !important;
          font-weight: 600;
        }
        td.total-rango-te {
          background: #dbeafe !important;
          color: #0f172a;
        }

        /* Fila TOTAL GENERAL */
        tr.fila-total td {
          border-top: 2.5px solid #0f172a !important;
          border-bottom: 2px solid #0f172a !important;
        }
        td.pie {
          background: #cbd5e1 !important;
          font-weight: 700;
          color: #0f172a;
        }
        td.pie-rango {
          background: #93c5fd !important;
          font-weight: 700;
          color: #0f172a;
        }

        .cero { color: #94a3b8; font-weight: 400; }
        .bold { font-weight: 700; }

        @media print {
          body { margin: 0; }
          thead { display: table-header-group; }
          tr { break-inside: avoid; page-break-inside: avoid; }
        }
      </style>
    </head>
    <body>
      <h1>Reporte Consolidado de Mensajeros por Fechas</h1>
      <div class="meta">Rango: ${fechaDesdeFmt} al ${fechaHastaFmt} | Mensajeros: ${carteroFiltroPDF} | Efectividad: ${efectividadGeneral}</div>
      <div class="leyenda">
        <b>Leyenda:</b> <b>EE</b> = Entrega Efectiva &nbsp;|&nbsp; <b>D</b> = Devueltos &nbsp;|&nbsp; <b>I</b> = Intentos &nbsp;|&nbsp; <b>TE</b> = Total Envíos
      </div>
      <div class="resumen">
        <div><b>Total EE:</b> ${matriz.granTotalEE}</div>
        <div><b>Total D:</b> ${matriz.granTotalD}</div>
        <div><b>Total I:</b> ${matriz.granTotalI}</div>
        <div><b>Total Envíos (TE):</b> ${matriz.granTotalTE}</div>
      </div>
      <table>
        <thead>
          <tr>
            <th rowspan="2" class="colab-hdr">Mensajero</th>
            ${thFechas}
            <th colspan="4" class="rango-hdr">Total Rango</th>
          </tr>
          <tr>
            ${thSub}
            <th class="sub rango-sub rango-start">EE</th>
            <th class="sub rango-sub">D</th>
            <th class="sub rango-sub">I</th>
            <th class="sub rango-sub rango-end">TE</th>
          </tr>
        </thead>
        <tbody>
          ${filasHTML}
          <tr class="fila-total">
            <td class="pie colab" style="text-align:left;">TOTAL GENERAL</td>
            ${totalesDiaHTML}
            <td class="num pie-rango rango-start">${matriz.granTotalEE}</td>
            <td class="num pie-rango">${matriz.granTotalD}</td>
            <td class="num pie-rango">${matriz.granTotalI}</td>
            <td class="num pie-rango rango-end">${matriz.granTotalTE}</td>
          </tr>
        </tbody>
      </table>
      <script>
        window.onload = function () {
          window.print();
        };
      </script>
    </body>
    </html>
  `);
  ventanaImpresion.document.close();
};

// ==========================================
// GENERAR REPORTE DE PASAJES
// ==========================================
window.generarReportePasajes = function () {
  const tablaCuerpo = document.getElementById("tabla-reportes-cuerpo");
  const filasDOM = tablaCuerpo ? Array.from(tablaCuerpo.querySelectorAll("tr")) : [];

  const filasDatos = filasDOM.filter((tr) => {
    const celdas = tr.querySelectorAll("td");
    return celdas.length >= 7;
  });

  if (filasDatos.length === 0) {
    alert("Primero busca un rango de fechas o cartero(s) para generar el reporte de pasajes.");
    return;
  }

  const fechaDesdeRaw = document.getElementById("fecha-desde-reporte")?.value || "";
  const fechaHastaRaw = document.getElementById("fecha-hasta-reporte")?.value || "";
  const fechaDesde = fechaDesdeRaw ? formatearSoloFechaDDMMYYYY(fechaDesdeRaw) : "sin_fecha";
  const fechaHasta = fechaHastaRaw ? formatearSoloFechaDDMMYYYY(fechaHastaRaw) : "sin_fecha";

  const seleccionCarteros = obtenerCarterosSeleccionados();
  const carteroFiltro = seleccionCarteros
    ? seleccionCarteros.join(", ")
    : "Todos los carteros";

  const registrosPasajes = filasDatos.map((tr) => {
    const tds = tr.querySelectorAll("td");
    return {
      fechaHora: tds[0]?.innerText?.trim() || "",
      colaborador: tds[1]?.innerText?.trim() || "",
      totalEnvios: Number(tds[2]?.innerText?.replace(/[^0-9.-]+/g, "")) || 0,
      entregados: Number(tds[3]?.innerText?.replace(/[^0-9.-]+/g, "")) || 0,
    };
  });

  const escapeHTML = (str) =>
    String(str ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;");

  const filasHTML = registrosPasajes
    .map(
      (r) => `
      <tr>
        <td style="padding:6px;border:1px solid #cbd5e1;">${escapeHTML(r.fechaHora)}</td>
        <td style="padding:6px;border:1px solid #cbd5e1;">${escapeHTML(r.colaborador)}</td>
        <td style="padding:6px;border:1px solid #cbd5e1;text-align:center;">${r.totalEnvios}</td>
        <td style="padding:6px;border:1px solid #cbd5e1;text-align:center;color:#059669;">${r.entregados}</td>
        <td style="padding:6px;border:1px solid #cbd5e1;text-align:right;color:#64748b;">________</td>
      </tr>`
    )
    .join("");

  const totalJornadas = registrosPasajes.length;
  const totalEnviosSum = registrosPasajes.reduce((acc, r) => acc + r.totalEnvios, 0);
  const totalEntregadosSum = registrosPasajes.reduce((acc, r) => acc + r.entregados, 0);

  const ventanaPasajes = window.open("", "_blank", "width=850,height=680");
  if (!ventanaPasajes) {
    alert("Permite las ventanas emergentes del navegador para generar el reporte de pasajes.");
    return;
  }

  ventanaPasajes.document.write(`
    <!DOCTYPE html>
    <html lang="es">
    <head>
      <meta charset="UTF-8" />
      <title>reporte_pasajes_${escapeHTML(fechaDesde.replace(/\//g, "-"))}_a_${escapeHTML(fechaHasta.replace(/\//g, "-"))}</title>
      <style>
        body { font-family: Arial, sans-serif; padding: 24px; color: #0f172a; }
        h2 { margin: 0 0 6px 0; font-size: 18px; }
        .meta { font-size: 12px; color: #475569; margin-bottom: 14px; }
        table { width: 100%; border-collapse: collapse; font-size: 11px; }
        th { background: #1e293b; color: #fff; padding: 7px 6px; border: 1px solid #1e293b; text-align: left; }
        th.center { text-align: center; }
        th.right { text-align: right; }
        .total-row { font-weight: bold; background: #f1f5f9; }
      </style>
    </head>
    <body>
      <h2>Reporte de Pasajes — Reparto</h2>
      <div class="meta">
        Rango: <strong>${escapeHTML(fechaDesde)}</strong> a <strong>${escapeHTML(fechaHasta)}</strong>
        — Cartero(s): <strong>${escapeHTML(carteroFiltro)}</strong>
      </div>
      <table>
        <thead>
          <tr>
            <th>FECHA Y HORA</th>
            <th>COLABORADOR</th>
            <th class="center">TOTAL ENVÍOS</th>
            <th class="center">ENTREGADOS</th>
            <th class="right">MONTO PASAJE</th>
          </tr>
        </thead>
        <tbody>
          ${filasHTML}
          <tr class="total-row">
            <td style="padding:6px;border:1px solid #cbd5e1;">TOTAL (${totalJornadas} reg.)</td>
            <td style="padding:6px;border:1px solid #cbd5e1;"></td>
            <td style="padding:6px;border:1px solid #cbd5e1;text-align:center;">${totalEnviosSum}</td>
            <td style="padding:6px;border:1px solid #cbd5e1;text-align:center;">${totalEntregadosSum}</td>
            <td style="padding:6px;border:1px solid #cbd5e1;text-align:right;">________</td>
          </tr>
        </tbody>
      </table>
      <script>
        window.onload = function () {
          setTimeout(function () {
            window.print();
          }, 200);
        };
      <\/script>
    </body>
    </html>
  `);
  ventanaPasajes.document.close();
};