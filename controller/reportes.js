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
    // Si la cadena viene sin offset desde timestamptz en UTC, asume UTC para convertir a Lima (-05:00)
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

// Completa la hora individual de descargo en hora Perú desde la tabla `entregas` por colaborador y fecha
async function completarHorasDescargoDesdeEntregas(clienteSupabase, filas, desde, hasta) {
  if (!clienteSupabase || !Array.isArray(filas) || filas.length === 0) return filas;

  const filasSinHora = filas.filter((r) => !/\d{2}:\d{2}/.test(formatearFechaHoraDDMMYYYY(r, desde)));
  if (filasSinHora.length === 0) return filas;

  try {
    // Rango UTC ampliado para cubrir medianoche/tarde en Lima (UTC-5)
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

    // Mapa "fechaPeru||identificadorColaborador" -> Date de descargo de ese colaborador en ese día
    const mapaDescargo = new Map();

    entregasData.forEach((ent) => {
      const dtPeru = parsearTimestampPeru(ent.fecha);
      if (!dtPeru) return;

      const fechaPeruIso = obtenerFechaIsoPeru(dtPeru);
      const colabIdStr = String(ent.colaborador_id ?? "").trim();
      const colabNombreNorm = nombrePorId.get(colabIdStr) || "";

      const llaves = [];
      if (colabIdStr) llaves.push(`${fechaPeruIso}||id:${colabIdStr}`);
      if (colabNombreNorm) llaves.push(`${fechaPeruIso}||nom:${colabNombreNorm}`);

      llaves.forEach((k) => {
        const prev = mapaDescargo.get(k);
        if (!prev || dtPeru.getTime() > prev.getTime()) {
          mapaDescargo.set(k, dtPeru);
        }
      });
    });

    if (mapaDescargo.size === 0) return filas;

    return filas.map((fila) => {
      if (/\d{2}:\d{2}/.test(formatearFechaHoraDDMMYYYY(fila, desde))) {
        return fila;
      }

      const fechaIso = obtenerFechaIsoFila(fila, desde);
      const colabNombreNorm = normalizarNombreColaborador(fila.colaborador);
      const colabIdFila = String(
        fila.colaborador_id ?? idPorNombre.get(colabNombreNorm) ?? ""
      ).trim();

      const dtEncontrado =
        (colabIdFila ? mapaDescargo.get(`${fechaIso}||id:${colabIdFila}`) : null) ||
        (colabNombreNorm ? mapaDescargo.get(`${fechaIso}||nom:${colabNombreNorm}`) : null);

      if (!dtEncontrado) return fila;

      return {
        ...fila,
        fecha_hora_descargo: formatearDatePeruDDMMYYYYHHmm(dtEncontrado),
      };
    });
  } catch (err) {
    console.warn("No se pudieron obtener las horas individuales de entregas:", err);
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
      const intentosFila = Number(row.total_intentos ?? row.intentos) || 0;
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
window.miFuncionReporte = function () {
  const tablaCuerpo = document.getElementById("tabla-reportes-cuerpo");
  const filasDOM = tablaCuerpo ? Array.from(tablaCuerpo.querySelectorAll("tr")) : [];

  const filasDatos = filasDOM.filter((tr) => {
    const celdas = tr.querySelectorAll("td");
    return celdas.length >= 7;
  });

  if (filasDatos.length === 0) {
    alert("No hay datos renderizados en la tabla para generar el reporte en PDF.");
    return;
  }

  const fechaDesdeRaw = document.getElementById("fecha-desde-reporte")?.value || "";
  const fechaHastaRaw = document.getElementById("fecha-hasta-reporte")?.value || "";
  const fechaDesde = fechaDesdeRaw ? formatearSoloFechaDDMMYYYY(fechaDesdeRaw) : "sin_fecha";
  const fechaHasta = fechaHastaRaw ? formatearSoloFechaDDMMYYYY(fechaHastaRaw) : "sin_fecha";

  const seleccionCarteros = obtenerCarterosSeleccionados();
  const carteroFiltroPDF = seleccionCarteros
    ? seleccionCarteros.join(", ")
    : "Todos los carteros";

  const entregadosCons = document.getElementById("consolidado-entregados")?.innerText?.trim() || "0";
  const devueltosCons = document.getElementById("consolidado-devueltos")?.innerText?.trim() || "0";
  const intentosCons = document.getElementById("consolidado-intentos")?.innerText?.trim() || "0";
  const totalCons = document.getElementById("consolidado-total")?.innerText?.trim() || "0";
  const efectividadTexto = document.getElementById("label-efectividad-general")?.innerText?.trim() || "";

  let sumaEnviosTabla = 0;
  let sumaEntregadosTabla = 0;
  let sumaDevueltosTabla = 0;
  let sumaIntentosTabla = 0;

  const cuerpoPDF = filasDatos.map((tr) => {
    const tds = tr.querySelectorAll("td");
    const fechaHora = tds[0]?.innerText?.trim() || "";
    const colaborador = tds[1]?.innerText?.trim() || "";
    const totalEnvios = Number(tds[2]?.innerText?.replace(/[^0-9.-]+/g, "")) || 0;
    const entregados = Number(tds[3]?.innerText?.replace(/[^0-9.-]+/g, "")) || 0;
    const devueltos = Number(tds[4]?.innerText?.replace(/[^0-9.-]+/g, "")) || 0;
    const intentos = Number(tds[5]?.innerText?.replace(/[^0-9.-]+/g, "")) || 0;
    const efectividad = tds[6]?.innerText?.trim() || "0%";

    sumaEnviosTabla += totalEnvios;
    sumaEntregadosTabla += entregados;
    sumaDevueltosTabla += devueltos;
    sumaIntentosTabla += intentos;

    return [
      fechaHora,
      colaborador,
      String(totalEnvios),
      String(entregados),
      String(devueltos),
      String(intentos),
      efectividad,
    ];
  });

  const baseTotalTabla = sumaEntregadosTabla + sumaDevueltosTabla + sumaIntentosTabla;
  const efectividadTotalTabla =
    baseTotalTabla > 0
      ? `${((sumaEntregadosTabla / baseTotalTabla) * 100).toFixed(2)}%`
      : "0%";

  const filaTotales = [
    "TOTAL",
    "",
    String(sumaEnviosTabla),
    String(sumaEntregadosTabla),
    String(sumaDevueltosTabla),
    String(sumaIntentosTabla),
    efectividadTotalTabla,
  ];

  const nombreArchivo = `reporte_repartos_${fechaDesde.replace(/\//g, "-")}_a_${fechaHasta.replace(/\//g, "-")}.pdf`;

  const jsPDFClass = window.jspdf?.jsPDF || window.jsPDF;
  if (jsPDFClass) {
    const doc = new jsPDFClass({ orientation: "portrait", unit: "pt", format: "a4" });

    doc.setFontSize(14);
    doc.setFont("helvetica", "bold");
    doc.text("Módulo de Reparto y Reportes", 40, 42);

    doc.setFontSize(10);
    doc.setFont("helvetica", "normal");
    doc.text(`Rango de fechas: ${fechaDesde} a ${fechaHasta} | Cartero(s): ${carteroFiltroPDF}`, 40, 60);
    if (efectividadTexto) {
      doc.text(efectividadTexto, 40, 75);
    }
    doc.text(
      `Consolidado — Entregados: ${entregadosCons} | Devueltos: ${devueltosCons} | Intentos: ${intentosCons} | Total: ${totalCons}`,
      40,
      90
    );

    if (typeof doc.autoTable === "function") {
      doc.autoTable({
        startY: 105,
        head: [["FECHA Y HORA", "COLABORADOR", "TOTAL ENVÍOS", "ENTREGADOS", "DEVUELTOS", "INTENTOS", "% EFECTIVIDAD"]],
        body: [...cuerpoPDF, filaTotales],
        styles: { fontSize: 8, cellPadding: 4.5 },
        headStyles: { fillColor: [30, 41, 59], textColor: [255, 255, 255] },
        didParseCell: (data) => {
          if (data.row.index === cuerpoPDF.length) {
            data.cell.styles.fontStyle = "bold";
            data.cell.styles.fillColor = [241, 245, 249];
          }
        },
      });

      doc.save(nombreArchivo);
      return;
    }
  }

  const escapeHTML = (str) =>
    String(str ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;");

  const filasHTML = [...cuerpoPDF, filaTotales]
    .map((fila, idx) => {
      const esTotal = idx === cuerpoPDF.length;
      const claseExtra = esTotal ? 'style="font-weight:bold;background:#f1f5f9;"' : "";
      return `<tr ${claseExtra}>
        <td style="padding:6px;border:1px solid #cbd5e1;">${escapeHTML(fila[0])}</td>
        <td style="padding:6px;border:1px solid #cbd5e1;">${escapeHTML(fila[1])}</td>
        <td style="padding:6px;border:1px solid #cbd5e1;text-align:center;">${escapeHTML(fila[2])}</td>
        <td style="padding:6px;border:1px solid #cbd5e1;text-align:center;color:#059669;">${escapeHTML(fila[3])}</td>
        <td style="padding:6px;border:1px solid #cbd5e1;text-align:center;color:#e11d48;">${escapeHTML(fila[4])}</td>
        <td style="padding:6px;border:1px solid #cbd5e1;text-align:center;color:#b45309;">${escapeHTML(fila[5])}</td>
        <td style="padding:6px;border:1px solid #cbd5e1;text-align:center;">${escapeHTML(fila[6])}</td>
      </tr>`;
    })
    .join("");

  const ventanaPDF = window.open("", "_blank", "width=900,height=700");
  if (!ventanaPDF) {
    alert("Permite las ventanas emergentes del navegador para generar el PDF.");
    return;
  }

  ventanaPDF.document.write(`
    <!DOCTYPE html>
    <html lang="es">
    <head>
      <meta charset="UTF-8" />
      <title>${escapeHTML(nombreArchivo)}</title>
      <style>
        body { font-family: Arial, sans-serif; padding: 24px; color: #0f172a; }
        h2 { margin: 0 0 6px 0; font-size: 18px; }
        .meta { font-size: 12px; color: #475569; margin-bottom: 12px; }
        .resumen { display: flex; flex-wrap: wrap; gap: 10px; margin-bottom: 16px; font-size: 12px; }
        .caja { border: 1px solid #cbd5e1; border-radius: 6px; padding: 8px 12px; background: #f8fafc; }
        table { width: 100%; border-collapse: collapse; font-size: 11px; }
        th { background: #1e293b; color: #fff; padding: 7px 6px; border: 1px solid #1e293b; text-align: left; }
        th.center { text-align: center; }
        @media print {
          body { padding: 10px; }
        }
      </style>
    </head>
    <body>
      <h2>Módulo de Reparto y Reportes</h2>
      <div class="meta">
        Rango: <strong>${escapeHTML(fechaDesde)}</strong> a <strong>${escapeHTML(fechaHasta)}</strong>
        — Cartero(s): <strong>${escapeHTML(carteroFiltroPDF)}</strong>
        ${efectividadTexto ? ` — <strong>${escapeHTML(efectividadTexto)}</strong>` : ""}
      </div>
      <div class="resumen">
        <div class="caja">Entregados: <strong style="color:#059669;">${escapeHTML(entregadosCons)}</strong></div>
        <div class="caja">Devueltos: <strong style="color:#e11d48;">${escapeHTML(devueltosCons)}</strong></div>
        <div class="caja">Intentos: <strong style="color:#b45309;">${escapeHTML(intentosCons)}</strong></div>
        <div class="caja">Total: <strong>${escapeHTML(totalCons)}</strong></div>
      </div>
      <table>
        <thead>
          <tr>
            <th>FECHA Y HORA</th>
            <th>COLABORADOR</th>
            <th class="center">TOTAL ENVÍOS</th>
            <th class="center">ENTREGADOS</th>
            <th class="center">DEVUELTOS</th>
            <th class="center">INTENTOS</th>
            <th class="center">% EFECTIVIDAD</th>
          </tr>
        </thead>
        <tbody>${filasHTML}</tbody>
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
  ventanaPDF.document.close();
};

// ==========================================
// GENERAR REPORTE DE PASAJES
// ==========================================
window.generarReportePasajes = async function () {
  const fechaDesdeRaw = document.getElementById("fecha-desde-reporte")?.value || "";
  const fechaHastaRaw = document.getElementById("fecha-hasta-reporte")?.value || "";

  if (!fechaDesdeRaw || !fechaHastaRaw) {
    alert("Por favor selecciona las fechas 'Desde' y 'Hasta' para generar el reporte de pasajes.");
    return;
  }

  if (fechaDesdeRaw > fechaHastaRaw) {
    alert("La fecha 'Desde' no puede ser mayor que la fecha 'Hasta'.");
    return;
  }

  const clienteSupabase =
    typeof obtenerClienteSupabase === "function"
      ? obtenerClienteSupabase()
      : window.supabaseClient ||
        window.supabase ||
        (typeof supabase !== "undefined" ? supabase : null);

  if (!clienteSupabase) {
    alert("No se encontró conexión con Supabase para generar el reporte de pasajes.");
    return;
  }

  const fechasRango =
    typeof generarRangoFechas === "function"
      ? generarRangoFechas(fechaDesdeRaw, fechaHastaRaw)
      : [fechaDesdeRaw];
  const fechaDesdeFmt = formatearSoloFechaDDMMYYYY(fechaDesdeRaw);
  const fechaHastaFmt = formatearSoloFechaDDMMYYYY(fechaHastaRaw);

  const seleccionCarteros =
    typeof obtenerCarterosSeleccionados === "function"
      ? obtenerCarterosSeleccionados()
      : null;

  const normalizar = (v) =>
    String(v || "")
      .trim()
      .replace(/\s+/g, " ")
      .toLowerCase();

  const setFiltroCarteros = Array.isArray(seleccionCarteros)
    ? new Set(seleccionCarteros.map((n) => normalizar(n)))
    : null;

  const evaluarPasaje = (entregados) => {
    const n = Number(entregados) || 0;
    if (n === 0) return "no";
    if (n >= 15) return "si";
    return "quiza";
  };

  try {
    const { data: mensajerosData, error: errMensajeros } = await clienteSupabase
      .from("colaborador")
      .select("id, nombres")
      .eq("cargo", "MENSAJERO")
      .order("nombres", { ascending: true });

    if (errMensajeros) throw errMensajeros;

    const { data: rpcData, error: errRpc } = await clienteSupabase.rpc(
      "obtener_reporte_detallado",
      {
        p_desde: fechaDesdeRaw,
        p_hasta: fechaHastaRaw,
      }
    );

    if (errRpc) throw errRpc;

    const filasRpc = Array.isArray(rpcData) ? rpcData : [];
    const mapaEntregados = new Map();
    const nombresEnRpc = new Map();

    filasRpc.forEach((item) => {
      const colabOrig = String(item.colaborador || "").trim();
      const colabNorm = normalizar(colabOrig);
      if (!colabNorm) return;

      nombresEnRpc.set(colabNorm, colabOrig);
      const fechaIso =
        typeof obtenerFechaIsoFila === "function"
          ? obtenerFechaIsoFila(item, fechaDesdeRaw)
          : String(item.fecha || fechaDesdeRaw).slice(0, 10);
      const entregados = Number(item.total_entregados) || 0;
      const clave = `${fechaIso}||${colabNorm}`;
      mapaEntregados.set(clave, (mapaEntregados.get(clave) || 0) + entregados);
    });

    const mapaMensajeros = new Map();
    (mensajerosData || []).forEach((m) => {
      const nom = String(m.nombres || "").trim();
      const norm = normalizar(nom);
      if (!norm) return;
      if (setFiltroCarteros && !setFiltroCarteros.has(norm)) return;
      mapaMensajeros.set(norm, nom);
    });

    if (mapaMensajeros.size === 0) {
      nombresEnRpc.forEach((nom, norm) => {
        if (setFiltroCarteros && !setFiltroCarteros.has(norm)) return;
        mapaMensajeros.set(norm, nom);
      });
    }

    const listaMensajeros = Array.from(mapaMensajeros.entries());
    if (listaMensajeros.length === 0) {
      alert("No hay mensajeros disponibles para generar el reporte de pasajes.");
      return;
    }

    const escapeHTML = (str) =>
      String(str ?? "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;");

    const estiloCelda = (estado) => {
      if (estado === "si") return "color:#059669;font-weight:600;";
      if (estado === "quiza") return "color:#b45309;font-weight:600;";
      return "color:#e11d48;font-weight:600;";
    };

    const encabezadosFechasHTML = fechasRango
      .map(
        (fechaIso) => `
        <th class="th-fecha">
          <div class="texto-vertical">${escapeHTML(formatearSoloFechaDDMMYYYY(fechaIso))}</div>
        </th>`
      )
      .join("");

    const filasHTML = listaMensajeros
      .map(([colabNorm, colabNombre]) => {
        const celdasDias = fechasRango
          .map((fechaIso) => {
            const entregadosDia = mapaEntregados.get(`${fechaIso}||${colabNorm}`) || 0;
            const estado = evaluarPasaje(entregadosDia);
            return `<td class="celda-estado" style="${estiloCelda(estado)}">${escapeHTML(estado)}</td>`;
          })
          .join("");

        return `
          <tr>
            <td class="celda-cartero">${escapeHTML(colabNombre)}</td>
            ${celdasDias}
          </tr>`;
      })
      .join("");

    const ventanaPasajes = window.open("", "_blank", "width=1150,height=720");
    if (!ventanaPasajes) {
      alert("Permite las ventanas emergentes del navegador para generar el reporte de pasajes.");
      return;
    }

    ventanaPasajes.document.write(`
      <!DOCTYPE html>
      <html lang="es">
      <head>
        <meta charset="UTF-8" />
        <title>reporte_pasajes_${escapeHTML(fechaDesdeFmt.replace(/\//g, "-"))}_a_${escapeHTML(fechaHastaFmt.replace(/\//g, "-"))}</title>
        <style>
          body { font-family: Arial, sans-serif; padding: 20px; color: #0f172a; }
          h2 { margin: 0 0 4px 0; font-size: 16px; }
          .meta { font-size: 11px; color: #475569; margin-bottom: 12px; }
          table { border-collapse: collapse; font-size: 10.5px; }
          th, td { border: 1px solid #cbd5e1; }
          .th-cartero {
            background: #e2e8f0;
            color: #0f172a;
            text-align: left;
            vertical-align: bottom;
            padding: 8px 10px;
            min-width: 190px;
            font-weight: bold;
          }
          .th-fecha {
            background: #e2e8f0;
            color: #0f172a;
            padding: 6px 2px;
            width: 26px;
            height: 92px;
            vertical-align: bottom;
            text-align: center;
          }
          .texto-vertical {
            writing-mode: vertical-rl;
            transform: rotate(180deg);
            white-space: nowrap;
            display: inline-block;
            font-size: 9.5px;
            font-weight: 600;
            line-height: 1;
          }
          .celda-cartero {
            padding: 5px 8px;
            white-space: nowrap;
            background: #f8fafc;
            font-weight: 500;
          }
          .celda-estado {
            padding: 5px 2px;
            text-align: center;
            white-space: nowrap;
            font-size: 9.5px;
          }
          @page { size: landscape; margin: 10mm; }
          @media print {
            body { padding: 0; }
          }
        </style>
      </head>
      <body>
        <h2>Reporte de Pasajes</h2>
        <div class="meta">
          Rango: <strong>${escapeHTML(fechaDesdeFmt)}</strong> a <strong>${escapeHTML(fechaHastaFmt)}</strong>
          | Regla: <strong>&gt;= 15 = si</strong>, <strong>&lt; 15 = quiza</strong>, <strong>= 0 = no</strong>
        </div>
        <table>
          <thead>
            <tr>
              <th class="th-cartero">cartero</th>
              ${encabezadosFechasHTML}
            </tr>
          </thead>
          <tbody>
            ${filasHTML}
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
  } catch (error) {
    console.error("Error al generar reporte de pasajes:", error);
    alert("Ocurrió un error al generar el reporte de pasajes.");
  }
};