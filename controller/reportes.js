// ==========================================
// MÓDULO DE REPORTES Y GRÁFICOS (JavaScript)
// ==========================================
let chartTotalesGenerales = null;
let chartColaboradoresFechas = null;

function inicializarModuloReportes() {
  if (typeof lucide !== "undefined") {
    lucide.createIcons();
  }

  inicializarGraficos();

  // Controlar la activación del input numérico mediante el Checkbox por defecto inactivo
  const checkTotalSemanal = document.getElementById("check-total-semanal");
  const inputTotalSemanal = document.getElementById("input-total-semanal");

  if (checkTotalSemanal && inputTotalSemanal) {
    // Asegurar estado inicial inactivo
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

document.addEventListener("DOMContentLoaded", () => {
  inicializarModuloReportes();
});

window.cargarReportes = inicializarModuloReportes;

function inicializarGraficos() {
  // Gráfico 1: Anillo (Consolidado General)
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
          legend: { position: "bottom", labels: { boxWidth: 10, font: { size: 10 } } },
        },
      },
    });
  }

  // Gráfico 2: Líneas / Picos (Evolución por Colaborador a lo largo de las fechas)
  const canvasColab = document.getElementById("chartColaboradoresFechas");
  if (canvasColab) {
    if (chartColaboradoresFechas) chartColaboradoresFechas.destroy();
    const ctxColab = canvasColab.getContext("2d");
    chartColaboradoresFechas = new Chart(ctxColab, {
      type: "line", // Gráfico de líneas (picos)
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

  try {
    const { data, error } = await window.supabaseClient.rpc(
      "obtener_reporte_detallado",
      {
        p_desde: desde,
        p_hasta: hasta,
      }
    );

    if (error) throw error;

    if (!data || data.length === 0) {
      tablaCuerpo.innerHTML = `<tr><td colspan="6" class="p-4 text-center text-slate-400">No hay datos en este rango de fechas.</td></tr>`;
      
      if (chartTotalesGenerales) {
        chartTotalesGenerales.data.datasets[0].data = [0, 0];
        chartTotalesGenerales.update();
      }
      
      const labelEfectividad = document.getElementById("label-efectividad-general");
      if (labelEfectividad) labelEfectividad.innerText = `Efectividad: 0%`;

      if (chartColaboradoresFechas) {
        chartColaboradoresFechas.data.labels = [];
        chartColaboradoresFechas.data.datasets = [];
        chartColaboradoresFechas.update();
      }
      return;
    }

    let sumaEntregadosGeneral = 0;
    let sumaDevueltosGeneral = 0;
    let sumaEnviosReales = 0;

    // Procesamiento para el Gráfico 2 (Evolución de Entregados por Colaborador y Fechas)
    const fechasUnicas = [...new Set(data.map(item => item.fecha))].sort();
    const colaboradoresUnicos = [...new Set(data.map(item => item.colaborador))];

    // Colores automáticos para las líneas de los colaboradores
    const coloresPalette = ["#3b82f6", "#10b981", "#f59e0b", "#8b5cf6", "#ec4899", "#06b6d4"];

    const datasetsColaboradores = colaboradoresUnicos.map((colab, index) => {
      // Para cada fecha, buscar los entregados de este colaborador (considerando solo entregados)
      const datosPorFecha = fechasUnicas.map(fecha => {
        const registro = data.find(item => item.fecha === fecha && item.colaborador === colab);
        return registro ? Number(registro.total_entregados) : 0;
      });

      return {
        label: colab,
        data: datosPorFecha,
        borderColor: coloresPalette[index % coloresPalette.length],
        backgroundColor: coloresPalette[index % coloresPalette.length],
        tension: 0.2, // Da el efecto de curvas/picos suaves
        fill: false
      };
    });

    tablaCuerpo.innerHTML = "";

    data.forEach((row) => {
      sumaEntregadosGeneral += Number(row.total_entregados);
      sumaDevueltosGeneral += Number(row.total_devueltos);
      sumaEnviosReales += Number(row.total_envios);

      // Si el check está activo, ajustamos la efectividad individual frente a la meta o cálculo proporcional
      let efectividadFila = row.efectividad_porcentaje;
      if (usarMetaManual && valorMetaManual > 0) {
        // Cálculo de efectividad basado en la meta manual frente a los entregados de la fila
        efectividadFila = ((Number(row.total_entregados) / valorMetaManual) * 100).toFixed(2);
      }

      tablaCuerpo.innerHTML += `
        <tr class="hover:bg-slate-50 transition">
          <td class="p-2.5 font-medium">${row.fecha}</td>
          <td class="p-2.5 font-semibold text-slate-800">${row.colaborador}</td>
          <td class="p-2.5 text-center font-bold text-slate-800">${row.total_envios}</td>
          <td class="p-2.5 text-center text-emerald-600 font-semibold">${row.total_entregados}</td>
          <td class="p-2.5 text-center text-rose-600 font-semibold">${row.total_devueltos}</td>
          <td class="p-2.5 text-center">
            <span class="px-2 py-0.5 bg-emerald-50 text-emerald-700 rounded-full font-bold text-[10px]">${efectividadFila}%</span>
          </td>
        </tr>
      `;
    });

    // 1. Actualizar Gráfico 1 (Consolidado General: Entregados y Devueltos)
    if (chartTotalesGenerales) {
      chartTotalesGenerales.data.datasets[0].data = [
        sumaEntregadosGeneral,
        sumaDevueltosGeneral,
      ];
      chartTotalesGenerales.update();
    }

    // Calcular efectividad global según el checkbox
    let divisorBase = sumaEnviosReales;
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

    // 2. Actualizar Gráfico 2 (Evolución de Picos por Colaborador)
    if (chartColaboradoresFechas) {
      chartColaboradoresFechas.data.labels = fechasUnicas;
      chartColaboradoresFechas.data.datasets = datasetsColaboradores;
      chartColaboradoresFechas.update();
    }

  } catch (error) {
    console.error("Error al consultar Supabase:", error);
    tablaCuerpo.innerHTML = `<tr><td colspan="6" class="p-4 text-center text-rose-500">Error al procesar los reportes.</td></tr>`;
  }
}