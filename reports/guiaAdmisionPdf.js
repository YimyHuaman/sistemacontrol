// Función puente para disparar desde la tabla
function imprimirGuiaAdmision(idGuia) {
  console.log("Imprimiendo guía de admisión con ID:", idGuia);
  if (typeof generarReporteGuiaAdmision === "function") {
    generarReporteGuiaAdmision(idGuia);
  } else {
    alert("La función de reporte de admisión no está disponible.");
  }
}
window.imprimirGuiaAdmision = imprimirGuiaAdmision;
// Lógica principal del reporte de Admisión con Supabase
window.generarReporteGuiaAdmision = async function(idGuia) {
  try {
    const clienteSupabase =
      window.supabaseClient ||
      window.supabase ||
      (typeof supabase !== "undefined" ? supabase : null);
    if (!clienteSupabase) {
      if (typeof window.mostrarToast === "function") {
        window.mostrarToast("Error: Supabase no está disponible.", "error");
      } else {
        alert("Error: Supabase no está disponible.");
      }
      return;
    }

    const { data, error } = await clienteSupabase
      .from("guia_documento")
      .select(
        `
        documento:documento_id (
          peso,
          doc_emitido,
          destinatario,
          direccion,
          hoja_ruta,
          ubigeo:ubigeo_id (
            departamento,
            provincia,
            distrito
          )
        ),
        guia:guia_id (
          id,
          correlativo,
          tipo,
          cantidad,
          fecha,
          guia_fisica,
          codigo_barras,
          sucursal:sucursal_id (nombre)
        )
      `,
      )
      .eq("guia_id", idGuia);

    if (error) throw new Error(error.message);
    if (!data || data.length === 0) {
      if (typeof window.mostrarToast === "function") {
        window.mostrarToast(
          "No se encontraron registros para esta guía.",
          "warning",
        );
      } else {
        alert("No se encontraron registros para esta guía.");
      }
      return;
    }

    const primerItem = data[0];
    const guiaInfo = primerItem.guia || {};
    const sucursalNombre = guiaInfo.sucursal?.nombre || "CUSCO";
    const fechaGuia = guiaInfo.fecha
      ? guiaInfo.fecha.split("T")[0].split("-").reverse().join("/")
      : "";
    const correlativoGuia = guiaInfo.correlativo || "1";
    const guiaRecepcion = guiaInfo.guia_fisica || "-";
    const codigoBarras = guiaInfo.codigo_barras || "-";
    const anioActual = new Date().getFullYear();
    const tipoOperacion = (guiaInfo.tipo || "admision").toUpperCase();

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

    // ⚡️ Altura aumentada a 50 para alargarlas verticalmente
    function generarBarcodeBase64(texto) {
      try {
        const canvas = document.createElement("canvas");
        JsBarcode(canvas, texto, {
          format: "CODE128",
          lineColor: "#000",
          width: 2,
          height: 50, // 👈 Barras más altas
          displayValue: false,
          margin: 2
        });
        return canvas.toDataURL("image/png");
      } catch (e) {
        console.error("Error generando barcode:", e);
        return null;
      }
    }

    const imagenLogoBase64 = await obtenerImagenBase64("resources/images.png");
    const imagenBarcodeBase64 = generarBarcodeBase64(codigoBarras);

    const filasDetalle = data.map((item, index) => {
      const doc = item.documento || {};
      const ubigeo = doc.ubigeo || {};
      const ubicacionCompleta =
        [ubigeo.distrito, ubigeo.provincia, ubigeo.departamento]
          .filter(Boolean)
          .join(", ") || "-";
      const textoDetalle = `Doc: ${doc.doc_emitido || "-"} / Destinatario: ${doc.destinatario || "-"}\nDir: ${doc.direccion || "-"}\n${ubicacionCompleta}`;

      const hojaRutaItem = doc.hoja_ruta || "-";

      let pesoNum = parseFloat(doc.peso) || 0;
      let pesoTexto =
        pesoNum <= 1 && pesoNum > 0
          ? `${pesoNum.toFixed(3)} gr`
          : `${pesoNum.toFixed(3)} kgr`;

      return [
        {
          text: (index + 1).toString(),
          fontSize: 8,
          alignment: "center",
          margin: [0, 4, 0, 4],
        },
        {
          text: hojaRutaItem,
          fontSize: 8,
          alignment: "center",
          margin: [2, 4, 2, 4],
        },
        { text: textoDetalle, fontSize: 8, margin: [4, 4, 4, 4] },
        {
          text: pesoTexto,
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
          columns: [
            // 1. Logo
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
            // 2. Código de barras centrado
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
                  : { text: codigoBarras, fontSize: 9, bold: true, alignment: "center" }
              ]
            },
            // 3. Cuadro de Guía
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
        // Datos generales y sucursal con espacio reducido hacia la tabla
        {
          stack: [
            {
              text: "CLIENTE: CONTRALORIA GENERAL DE LA REPUBLICA",
              fontSize: 8,
              bold: true,
              margin: [0, 4, 0, 2],
            },
            {
              columns: [
                {
                  text: `Sucursal: ${sucursalNombre}`,
                  fontSize: 8,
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
                {
                  text: `Guía de Recepción: ${guiaRecepcion}`,
                  fontSize: 8,
                  bold: true,
                },
              ],
              margin: [0, 1, 0, 4], // 👈 Margen inferior más corto para acercar el título de la tabla
            },
          ]
        },
        {
          text: "DETALLE DE DOCUMENTOS",
          fontSize: 9,
          bold: true,
          alignment: "center",
          margin: [0, 0, 0, 4], // 👈 Espacio reducido antes de la tabla
        },
        {
          table: {
            headerRows: 1,
            widths: [30, 65, "*", 70],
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
                  text: "HOJA RUTA",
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
    console.error("❌ Error al generar reporte de admisión:", error);
    if (typeof window.mostrarToast === "function") {
      window.mostrarToast(
        "Hubo un error al generar el reporte: " + error.message,
        "error",
      );
    } else {
      alert("Hubo un error al generar el reporte: " + error.message);
    }
  }
};
window.generarReporteGuiaAdmision = generarReporteGuiaAdmision;
