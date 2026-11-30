// ==========================================
// MÓDULO DE REPORTES Y GRÁFICOS (JavaScript)
// ==========================================
let chartTotalesGenerales = null;
let chartColaboradoresFechas = null;
let tablaMaximizada = false;

function inicializarModuloReportes() {
  if (typeof lucide !== "undefined") {
    lucide.createIcons();
  }

  inicializarGraficos();
  actualizarCifrasConsolidado(0, 0, 0);
  configurarBotonMaximizarTabla();

  // Controlar la activación del input numérico mediante el Checkbox por defecto inactivo
  const checkTotalSemanal = document.getElementById("check-total-semanal");
  const inputTotalSemanal = document.getElementById("input-total-semanal");

  if (checkTotalSemanal && inputTotalSemanal) {
    inputTotalSemanal.disabled = !checkTotalSemanal.checked;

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
      }
    });
  }

  // Evento del botón Buscar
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

      consultarReportePorFechas(fechaDesde, fechaHasta, usarMetaManual, valorMetaManual);
    });
  }
}

function obtenerFechaFila(row, fechaFallback = "") {
  const raw =
    row?.fecha ??
    row?.fecha_reparto ??
    row?.fecha_registro ??
    row?.created_at ??
    fechaFallback;
  if (!raw) return "";
  return String(raw).slice(0, 10);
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

function actualizarCifrasConsolidado(entregados, devueltos, totalEnvios = null) {
  const numEntregados = Number(entregados) || 0;
  const numDevueltos = Number(devueltos) || 0;
  const numTotal = totalEnvios !== null ? Number(totalEnvios) || 0 : numEntregados + numDevueltos;

  const elEntregados = document.getElementById("consolidado-entregados");
  const elDevueltos = document.getElementById("consolidado-devueltos");
  const elTotal = document.getElementById("consolidado-total");

  if (elEntregados) elEntregados.innerText = numEntregados;
  if (elDevueltos) elDevueltos.innerText = numDevueltos;
  if (elTotal) elTotal.innerText = numTotal;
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
        labels: ["Entregados", "Devueltos"],
        datasets: [{
          data: [0, 0],
          backgroundColor: ["#10b981", "#f43f5e"],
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
              boxWidth: 10,
              font: { size: 10 },
              generateLabels: (chart) => {
                const data = chart.data;
                const values = data.datasets[0]?.data || [];
                const entregadosVal = Number(values[0]) || 0;
                const devueltosVal = Number(values[1]) || 0;
                const totalVal = entregadosVal + devueltosVal;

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

async function consultarReportePorFechas(desde, hasta, usarMetaManual, valorMetaManual) {
  const tablaCuerpo = document.getElementById("tabla-reportes-cuerpo");
  if (!tablaCuerpo) return;

  tablaCuerpo.innerHTML = `<tr><td colspan="6" class="p-4 text-center text-slate-400">Consultando información...</td></tr>`;

  const fechasRango = generarRangoFechas(desde, hasta);

  try {
    const { data, error } = await window.supabaseClient.rpc(
      "obtener_reporte_detallado",
      {
        p_desde: desde,
        p_hasta: hasta,
      }
    );

    if (error) throw error;

    const filas = Array.isArray(data) ? data : [];

    if (filas.length === 0) {
      const mensajeVacio = desde === hasta
        ? `No hay datos para la fecha ${desde}.`
        : `No hay datos en este rango de fechas (${desde} a ${hasta}).`;

      tablaCuerpo.innerHTML = `<tr><td colspan="6" class="p-4 text-center text-slate-400">${mensajeVacio}</td></tr>`;

      actualizarCifrasConsolidado(0, 0, 0);

      if (chartTotalesGenerales) {
        chartTotalesGenerales.data.datasets[0].data = [0, 0];
        chartTotalesGenerales.update();
      }

      const labelEfectividad = document.getElementById("label-efectividad-general");
      if (labelEfectividad) labelEfectividad.innerText = `Efectividad: 0%`;

      if (chartColaboradoresFechas) {
        chartColaboradoresFechas.data.labels = fechasRango;
        chartColaboradoresFechas.data.datasets = [];
        chartColaboradoresFechas.update();
      }
      return;
    }

    let sumaEntregadosGeneral = 0;
    let sumaDevueltosGeneral = 0;
    let sumaEnviosReales = 0;

    const colaboradoresUnicos = [...new Set(filas.map(item => item.colaborador))];
    const coloresPalette = ["#3b82f6", "#10b981", "#f59e0b", "#8b5cf6", "#ec4899", "#06b6d4"];

    const datasetsColaboradores = colaboradoresUnicos.map((colab, index) => {
      const datosPorFecha = fechasRango.map((fecha) => {
        const registrosDiaColab = filas.filter(
          (item) => obtenerFechaFila(item, desde) === fecha && item.colaborador === colab
        );
        return registrosDiaColab.reduce((acc, r) => acc + (Number(r.total_entregados) || 0), 0);
      });

      return {
        label: colab,
        data: datosPorFecha,
        borderColor: coloresPalette[index % coloresPalette.length],
        backgroundColor: coloresPalette[index % coloresPalette.length],
        tension: 0.2,
        fill: false
      };
    });

    tablaCuerpo.innerHTML = "";

    filas.forEach((row) => {
      const fechaLimpia = obtenerFechaFila(row, desde);
      const entregadosFila = Number(row.total_entregados) || 0;
      const devueltosFila = Number(row.total_devueltos) || 0;
      const enviosFila = Number(row.total_envios) || (entregadosFila + devueltosFila);

      sumaEntregadosGeneral += entregadosFila;
      sumaDevueltosGeneral += devueltosFila;
      sumaEnviosReales += enviosFila;

      let efectividadFila = row.efectividad_porcentaje;
      if (usarMetaManual && valorMetaManual > 0) {
        efectividadFila = ((entregadosFila / valorMetaManual) * 100).toFixed(2);
      }

      tablaCuerpo.innerHTML += `
        <tr class="hover:bg-slate-50 transition">
          <td class="p-2.5 font-medium">${fechaLimpia}</td>
          <td class="p-2.5 font-semibold text-slate-800">${row.colaborador}</td>
          <td class="p-2.5 text-center font-bold text-slate-800">${enviosFila}</td>
          <td class="p-2.5 text-center text-emerald-600 font-semibold">${entregadosFila}</td>
          <td class="p-2.5 text-center text-rose-600 font-semibold">${devueltosFila}</td>
          <td class="p-2.5 text-center">
            <span class="px-2 py-0.5 bg-emerald-50 text-emerald-700 rounded-full font-bold text-[10px]">${efectividadFila}%</span>
          </td>
        </tr>
      `;
    });

    const totalConsolidado = sumaEntregadosGeneral + sumaDevueltosGeneral;
    actualizarCifrasConsolidado(sumaEntregadosGeneral, sumaDevueltosGeneral, totalConsolidado);

    if (chartTotalesGenerales) {
      chartTotalesGenerales.data.datasets[0].data = [
        sumaEntregadosGeneral,
        sumaDevueltosGeneral,
      ];
      chartTotalesGenerales.update();
    }

    let divisorBase = sumaEnviosReales > 0 ? sumaEnviosReales : totalConsolidado;
    let infoMetaTexto = "";

    if (usarMetaManual && valorMetaManual > 0) {
      divisorBase = valorMetaManual;
      const diferenciaFaltante = valorMetaManual - sumaEntregadosGeneral;
      infoMetaTexto = ` | Meta Semanal: ${valorMetaManual} (Faltante: ${diferenciaFaltante >= 0 ? diferenciaFaltante : 0})`;
    }

    const efectividadGeneral = divisorBase > 0
      ? ((sumaEntregadosGeneral / divisorBase) * 100).toFixed(2)
      : 0;

    const labelEfectividad = document.getElementById("label-efectividad-general");
    if (labelEfectividad) {
      labelEfectividad.innerText = `Efectividad General: ${efectividadGeneral}%${infoMetaTexto}`;
    }

    if (chartColaboradoresFechas) {
      chartColaboradoresFechas.data.labels = fechasRango;
      chartColaboradoresFechas.data.datasets = datasetsColaboradores;
      chartColaboradoresFechas.update();
    }

  } catch (error) {
    console.error("Error al consultar Supabase:", error);
    tablaCuerpo.innerHTML = `<tr><td colspan="6" class="p-4 text-center text-rose-500">Error al procesar los reportes.</td></tr>`;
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
    return celdas.length >= 6;
  });

  if (filasDatos.length === 0) {
    alert("No hay datos renderizados en la tabla para generar el reporte en PDF.");
    return;
  }

  const fechaDesde = document.getElementById("fecha-desde-reporte")?.value || "sin_fecha";
  const fechaHasta = document.getElementById("fecha-hasta-reporte")?.value || "sin_fecha";
  const entregadosCons = document.getElementById("consolidado-entregados")?.innerText?.trim() || "0";
  const devueltosCons = document.getElementById("consolidado-devueltos")?.innerText?.trim() || "0";
  const totalCons = document.getElementById("consolidado-total")?.innerText?.trim() || "0";
  const efectividadTexto = document.getElementById("label-efectividad-general")?.innerText?.trim() || "";

  let sumaEnviosTabla = 0;
  let sumaEntregadosTabla = 0;
  let sumaDevueltosTabla = 0;

  const cuerpoPDF = filasDatos.map((tr) => {
    const tds = tr.querySelectorAll("td");
    const fecha = tds[0]?.innerText?.trim() || "";
    const colaborador = tds[1]?.innerText?.trim() || "";
    const totalEnvios = Number(tds[2]?.innerText?.replace(/[^0-9.-]+/g, "")) || 0;
    const entregados = Number(tds[3]?.innerText?.replace(/[^0-9.-]+/g, "")) || 0;
    const devueltos = Number(tds[4]?.innerText?.replace(/[^0-9.-]+/g, "")) || 0;
    const efectividad = tds[5]?.innerText?.trim() || "0%";

    sumaEnviosTabla += totalEnvios;
    sumaEntregadosTabla += entregados;
    sumaDevueltosTabla += devueltos;

    return [fecha, colaborador, String(totalEnvios), String(entregados), String(devueltos), efectividad];
  });

  const efectividadTotalTabla = sumaEnviosTabla > 0
    ? `${((sumaEntregadosTabla / sumaEnviosTabla) * 100).toFixed(2)}%`
    : "0%";

  const filaTotales = [
    "TOTAL",
    "",
    String(sumaEnviosTabla),
    String(sumaEntregadosTabla),
    String(sumaDevueltosTabla),
    efectividadTotalTabla
  ];

  const nombreArchivo = `reporte_repartos_${fechaDesde}_a_${fechaHasta}.pdf`;

  // 1. Si tienes jsPDF + autoTable cargados, descarga el .pdf directamente
  const jsPDFClass = window.jspdf?.jsPDF || window.jsPDF;
  if (jsPDFClass) {
    const doc = new jsPDFClass({ orientation: "portrait", unit: "pt", format: "a4" });

    doc.setFontSize(14);
    doc.setFont("helvetica", "bold");
    doc.text("Módulo de Reparto y Reportes", 40, 42);

    doc.setFontSize(10);
    doc.setFont("helvetica", "normal");
    doc.text(`Rango de fechas: ${fechaDesde} a ${fechaHasta}`, 40, 60);
    if (efectividadTexto) {
      doc.text(efectividadTexto, 40, 75);
    }
    doc.text(
      `Consolidado — Entregados: ${entregadosCons} | Devueltos: ${devueltosCons} | Total: ${totalCons}`,
      40,
      90
    );

    if (typeof doc.autoTable === "function") {
      doc.autoTable({
        startY: 105,
        head: [["FECHA", "COLABORADOR", "TOTAL ENVÍOS", "ENTREGADOS", "DEVUELTOS", "% EFECTIVIDAD"]],
        body: [...cuerpoPDF, filaTotales],
        styles: { fontSize: 8.5, cellPadding: 5 },
        headStyles: { fillColor: [30, 41, 59], textColor: [255, 255, 255] },
        didParseCell: (data) => {
          if (data.row.index === cuerpoPDF.length) {
            data.cell.styles.fontStyle = "bold";
            data.cell.styles.fillColor = [241, 245, 249];
          }
        }
      });

      doc.save(nombreArchivo);
      return;
    }
  }

  // 2. Fallback sin librerías externas: abre ventana formateada lista para "Guardar como PDF"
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
        <td style="padding:6px;border:1px solid #cbd5e1;text-align:center;">${escapeHTML(fila[5])}</td>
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
        .resumen { display: flex; gap: 12px; margin-bottom: 16px; font-size: 12px; }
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
        ${efectividadTexto ? ` — <strong>${escapeHTML(efectividadTexto)}</strong>` : ""}
      </div>
      <div class="resumen">
        <div class="caja">Entregados: <strong style="color:#059669;">${escapeHTML(entregadosCons)}</strong></div>
        <div class="caja">Devueltos: <strong style="color:#e11d48;">${escapeHTML(devueltosCons)}</strong></div>
        <div class="caja">Total: <strong>${escapeHTML(totalCons)}</strong></div>
      </div>
      <table>
        <thead>
          <tr>
            <th>FECHA</th>
            <th>COLABORADOR</th>
            <th class="center">TOTAL ENVÍOS</th>
            <th class="center">ENTREGADOS</th>
            <th class="center">DEVUELTOS</th>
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