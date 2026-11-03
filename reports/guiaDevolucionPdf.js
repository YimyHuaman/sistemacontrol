// Función puente para disparar desde la tabla
function imprimirGuiaDevolucion(idGuia) {
  console.log("Imprimiendo guía de devolución con ID:", idGuia);
  if (typeof generarReporteGuiaDevolucion === "function") {
    generarReporteGuiaDevolucion(idGuia);
  } else {
    alert("La función de reporte de devolución no está disponible.");
  }
}
window.imprimirGuiaDevolucion = imprimirGuiaDevolucion;

// Lógica principal del reporte de Devolución
window.generarReporteGuiaDevolucion = async function(idGuia) {
  try {
    const clienteSupabase =
      window.supabaseClient ||
      window.supabase ||
      (typeof supabase !== "undefined" ? supabase : null);
    if (!clienteSupabase) {
      alert("Error: Supabase no está disponible.");
      return;
    }

    // Consulta adaptada a tu estructura SQL exacta (corregido dogigo_barras -> codigo_barras)
    const { data, error } = await clienteSupabase
      .from("guia_documento")
      .select(
        `
        documento:documento_id (
          peso,
          codigo_barras,
          doc_emitido,
          destinatario,
          direccion,
          fecha_entrega,
          ubigeo:ubigeo_id (
            departamento,
            provincia,
            distrito
          ),
          estado:estado_id (
            nombre_estado
          )
        ),
        guia:guia_id (
          id,
          correlativo,
          tipo,
          cantidad,
          fecha,
          codigo_barras,
          sucursal:sucursal_id (
            nombre
          )
        )
      `,
      )
      .eq("guia_id", idGuia);

    if (error) throw new Error(error.message);
    if (!data || data.length === 0) {
      alert("No se encontraron registros para esta guía.");
      return;
    }

    const primerItem = data[0];
    const guiaInfo = primerItem.guia || {};

    const nombreSucursal = guiaInfo.sucursal?.nombre || "CUSCO";
    const fechaGuia = guiaInfo.fecha
      ? guiaInfo.fecha.split("T")[0].split("-").reverse().join("/")
      : "";
    const correlativoGuia = guiaInfo.correlativo || "1";
    const anioActual = new Date().getFullYear();
    const tipoOperacion = (guiaInfo.tipo || "devolucion").toUpperCase();
    const codigoBarrasGuia = guiaInfo.codigo_barras || "-";

    // Función auxiliar para cargar el logo en Base64
    async function obtenerImagenBase64(url) {
      try {
        const respuesta = await fetch(url);
        const blob = await respuesta.blob();
        return new Promise((resolve) => {
          const lector = new FileReader();
          lector.onloadend = () => resolve(lector.result);
          lector.readAsDataURL(blob);
        });
      } catch (e) {
        return null;
      }
    }

    // Función para generar el código de barras en Base64 con altura vertical alargada y sin texto flotante
    function generarBarcodeBase64(texto) {
      try {
        const canvas = document.createElement("canvas");
        JsBarcode(canvas, texto, {
          format: "CODE128",
          lineColor: "#000",
          width: 2,
          height: 50, // 👈 Barras altas estéticas
          displayValue: false, // 👈 Sin texto debajo
          margin: 2
        });
        return canvas.toDataURL("image/png");
      } catch (e) {
        console.error("Error generando barcode:", e);
        return null;
      }
    }

    const imagenLogoBase64 = await obtenerImagenBase64("resources/images.png");
    const imagenBarcodeBase64 = generarBarcodeBase64(codigoBarrasGuia);

    // Mapeo de filas transformando la fecha a formato DD-MM-YYYY
    const filasDetalle = data.map((item, index) => {
      const doc = item.documento || {};
      const ubigeo = doc.ubigeo || {};
      const estado = doc.estado || {};

      const ubicacionCompleta =
        [ubigeo.distrito, ubigeo.provincia, ubigeo.departamento]
          .filter(Boolean)
          .join(", ") || "-";

      let fechaFormateada = "-";
      if (doc.fecha_entrega) {
        const partesFecha = doc.fecha_entrega.split("T")[0].split("-");
        if (partesFecha.length === 3) {
          fechaFormateada = `${partesFecha[2]}-${partesFecha[1]}-${partesFecha[0]}`;
        }
      }

      const nombreEstado = estado.nombre_estado || "-";
      const codigoBarrasDoc = doc.codigo_barras || "-";

      let pesoNum = parseFloat(doc.peso) || 0;
      let pesoTexto =
        pesoNum <= 1 && pesoNum > 0
          ? `${pesoNum.toFixed(3)} gr`
          : `${pesoNum.toFixed(3)} kgr`;

      const textoDescripcion = `Doc: ${doc.doc_emitido || "-"}\nDestinatario: ${doc.destinatario || "-"}\nDir: ${doc.direccion || "-"}\n${ubicacionCompleta}`;

      return [
        {
          text: (index + 1).toString(),
          fontSize: 8,
          alignment: "center",
          margin: [0, 4, 0, 4],
        },
        {
          text: codigoBarrasDoc,
          fontSize: 8,
          alignment: "center",
          margin: [2, 4, 2, 4],
        },
        { text: textoDescripcion, fontSize: 8, margin: [4, 4, 4, 4] },
        {
          text: pesoTexto,
          fontSize: 8,
          alignment: "center",
          margin: [0, 4, 0, 4],
        },
        {
          text: fechaFormateada,
          fontSize: 8,
          alignment: "center",
          margin: [0, 4, 0, 4],
        },
        {
          text: nombreEstado,
          fontSize: 8,
          alignment: "center",
          margin: [0, 4, 0, 4],
        },
      ];
    });

    const definicionPdf = {
      pageOrientation: "portrait",
      pageSize: "A4",
      pageMargins: [30, 30, 30, 30],
      content: [
        {
          // Cabecera estructurada en 3 columnas
          columns: [
            // 1. Columna Izquierda (Logo)
            {
              width: 130,
              stack: [
                imagenLogoBase64
                  ? {
                      image: imagenLogoBase64,
                      width: 130,
                      margin: [0, 0, 0, 4],
                    }
                  : { text: "Serpost", fontSize: 20, bold: true }
              ]
            },
            // 2. Columna Central (Código de barras de la guía centrado)
            {
              width: "*",
              alignment: "center",
              stack: [
                imagenBarcodeBase64
                  ? {
                      image: imagenBarcodeBase64,
                      width: 150,
                      alignment: "center",
                      margin: [0, 2, 0, 2],
                    }
                  : { text: codigoBarrasGuia, fontSize: 9, bold: true, alignment: "center" }
              ]
            },
            // 3. Columna Derecha (Recuadro de la guía)
            {
              width: 180,
              stack: [
                {
                  table: {
                    widths: ["*"],
                    body: [
                      [
                        {
                          text: [
                            {
                              text: "R.U.C. 20256136865\n",
                              fontSize: 9,
                              bold: true,
                            },
                            {
                              text: `GUÍA DE ${tipoOperacion}\n`,
                              fontSize: 11,
                              bold: true,
                              color: "#990000",
                            },
                            {
                              text: `SERIE ${anioActual}    Nº ${correlativoGuia}`,
                              fontSize: 10,
                              bold: true,
                            },
                          ],
                          alignment: "center",
                          margin: [5, 5, 5, 5],
                        },
                      ],
                    ],
                  },
                },
              ],
            },
          ],
        },
        // Datos generales del cliente y sucursal con espaciado ajustado
        {
          stack: [
            {
              text: "CLIENTE: CONTRALORIA GENERAL DE LA REPUBLICA",
              fontSize: 9,
              bold: true,
              margin: [0, 4, 0, 2],
            },
            {
              columns: [
                {
                  text: `Sucursal: ${nombreSucursal}`,
                  fontSize: 9,
                  bold: true,
                },
                { text: `Fecha: ${fechaGuia}`, fontSize: 8, bold: true },
              ],
              margin: [0, 1, 0, 1],
            },
            {
              columns: [
                {
                  text: `Cantidad de Ítems: ${data.length}`,
                  fontSize: 8,
                  bold: true,
                },
                { text: "", fontSize: 8 },
              ],
              margin: [0, 1, 0, 4],
            },
          ]
        },
        {
          text: "DETALLE DE DOCUMENTOS - DEVOLUCIÓN",
          fontSize: 9,
          bold: true,
          alignment: "center",
          margin: [0, 0, 0, 4],
        },
        {
          table: {
            headerRows: 1,
            widths: [25, 75, "*", 50, 60, 60],
            body: [
              [
                {
                  text: "ÍTEM",
                  bold: true,
                  fontSize: 8,
                  alignment: "center",
                  fillColor: "#f0f0f0",
                },
                {
                  text: "CÓD. BARRAS",
                  bold: true,
                  fontSize: 8,
                  alignment: "center",
                  fillColor: "#f0f0f0",
                },
                {
                  text: "DESCRIPCIÓN / DESTINATARIO / UBICACIÓN",
                  bold: true,
                  fontSize: 8,
                  alignment: "center",
                  fillColor: "#f0f0f0",
                },
                {
                  text: "PESO",
                  bold: true,
                  fontSize: 8,
                  alignment: "center",
                  fillColor: "#f0f0f0",
                },
                {
                  text: "FECHA",
                  bold: true,
                  fontSize: 8,
                  alignment: "center",
                  fillColor: "#f0f0f0",
                },
                {
                  text: "ESTADO",
                  bold: true,
                  fontSize: 8,
                  alignment: "center",
                  fillColor: "#f0f0f0",
                },
              ],
              ...filasDetalle,
            ],
          },
        },
      ],
      defaultStyle: { font: "Roboto" },
    };

    pdfMake.createPdf(definicionPdf).open();
  } catch (error) {
    console.error("❌ Error al generar reporte de devolución:", error);
    alert(
      "Hubo un error al generar el reporte de devolución: " + error.message,
    );
  }
};
window.generarReporteGuiaDevolucion = generarReporteGuiaDevolucion;
