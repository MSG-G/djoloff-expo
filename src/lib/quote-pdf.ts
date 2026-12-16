import { amount, total, type Quote } from "./quote";
import type { TDocumentDefinitions, TableCell } from "pdfmake/interfaces";
import { SITE_URL } from "./visitors";

const navy = "#003460",
  gold = "#efb800",
  muted = "#486077";
export async function buildQuotePdf(q: Quote, suppliedLogo?: string) {
  const [{ default: pdf }, { default: fonts }, response] = await Promise.all([
    import("pdfmake/build/pdfmake"),
    import("pdfmake/build/vfs_fonts"),
    suppliedLogo ? null : fetch("/djoloff-relax.jpeg"),
  ]);
  if (response && !response.ok) throw Error("Logo indisponible.");
  pdf.addVirtualFileSystem(fonts);
  const logo =
    suppliedLogo ||
    (await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => reject(reader.error);
      void response!
        .blob()
        .then((b) => reader.readAsDataURL(b))
        .catch(reject);
    }));
  const rows: TableCell[][] = q.items.map((l, i) =>
    [l.label, amount(l.quantity), amount(l.price), amount(l.quantity * l.price)].map((text, j) => ({
      text,
      alignment: j ? "right" : "left",
      bold: j === 3,
      fillColor: i % 2 ? "#f1f6f8" : "#ffffff",
    })),
  );
  const definition: TDocumentDefinitions = {
    pageSize: "A4",
    pageMargins: [40, 54, 40, 75],
    info: { title: (q.orderNumber ? "Facture " : "Devis ") + q.number, author: "Djoloff Relax" },
    defaultStyle: { font: "Roboto", color: navy, fontSize: 10, lineHeight: 1.2 },
    header: (page) => ({
      margin: [40, 20, 40, 0],
      columns: [
        { text: page === 1 ? "" : "Djoloff Relax", bold: true },
        { text: page === 1 ? "" : q.number, alignment: "right" },
      ],
    }),
    footer: (page, count) => ({
      margin: [40, 12, 40, 0],
      stack: [
        {
          canvas: [{ type: "line", x1: 0, x2: 515, y1: 0, y2: 0, lineWidth: 1.5, lineColor: gold }],
        },
        {
          margin: [0, 10, 0, 0],
          columns: [
            { text: "Djoloff Relax Ameublement", bold: true },
            { text: SITE_URL.replace("https://", ""), alignment: "center", link: SITE_URL },
            { text: "Page " + page + " / " + count, alignment: "right" },
          ],
          fontSize: 9,
        },
      ],
    }),
    content: [
      {
        columns: [
          { image: logo, width: 125, margin: [0, -21, 0, -20] },
          {
            alignment: "right",
            stack: [
              {
                text: q.orderNumber ? "FACTURE" : "DEVIS",
                fontSize: q.orderNumber ? 24 : 30,
                bold: true,
                characterSpacing: 2,
              },
              { text: q.number, bold: true, fontSize: 12 },
              {
                text:
                  "Émis le " +
                  new Date(q.issued).toLocaleDateString("fr-FR", { timeZone: "Africa/Dakar" }),
                color: muted,
                margin: [0, 4, 0, 0],
              },
            ],
          },
        ],
      },
      {
        canvas: [{ type: "line", x1: 0, x2: 515, y1: 0, y2: 0, lineWidth: 2, lineColor: gold }],
        margin: [0, 15, 0, 18],
      },
      {
        columnGap: 22,
        columns: [
          {
            stack: [
              { text: "CLIENT", style: "caption" },
              { text: q.client, fontSize: 14, bold: true, margin: [0, 4, 0, 3] },
              { text: q.phone },
            ],
          },
          {
            alignment: "right",
            stack: [
              { text: "VOTRE CONTACT", style: "caption" },
              {
                text: q.author === "Administration locale" ? "Équipe Djoloff Relax" : q.author,
                fontSize: 14,
                bold: true,
                margin: [0, 4, 0, 3],
              },
              { text: q.contact || "Djoloff Relax Ameublement" },
            ],
          },
        ],
        margin: [0, 0, 0, 25],
      },
      {
        table: {
          widths: ["*", 40, 90, 100],
          headerRows: 1,
          keepWithHeaderRows: 1,
          dontBreakRows: true,
          body: [
            ["Désignation", "Qté", "P.U. (FCFA)", "Montant (FCFA)"].map((text, i) => ({
              text,
              alignment: i ? "right" : "left",
              fillColor: navy,
              color: "white",
              fontSize: 9,
              bold: true,
            })),
            ...rows,
          ],
        },
        layout: {
          hLineWidth: () => 0,
          vLineWidth: () => 0,
          paddingLeft: () => 8,
          paddingRight: () => 8,
          paddingTop: () => 10,
          paddingBottom: () => 10,
        },
      },
      {
        unbreakable: true,
        stack: [
          {
            margin: [0, 14, 0, 0],
            table: {
              widths: ["*", "auto"],
              body: [
                [
                  { text: "TOTAL", bold: true, fontSize: 13, fillColor: gold },
                  {
                    text: amount(total(q.items)) + " FCFA",
                    fontSize: 15,
                    bold: true,
                    alignment: "right",
                    fillColor: gold,
                  },
                ],
              ],
            },
            layout: {
              hLineWidth: () => 0,
              vLineWidth: () => 0,
              paddingLeft: () => 12,
              paddingRight: () => 12,
              paddingTop: () => 11,
              paddingBottom: () => 11,
            },
          },
          {
            text: q.orderNumber
              ? q.orderNumber + " · " + q.issuer + "\nMerci pour votre confiance."
              : "Merci pour votre confiance.",
            fontSize: 11,
            color: muted,
            margin: [0, 22, 0, 0],
          },
        ],
      },
    ],
    styles: { caption: { fontSize: 9, bold: true, characterSpacing: 1.4, color: muted } },
  };
  return pdf.createPdf(definition);
}

export async function downloadQuote(q: Quote) {
  await (await buildQuotePdf(q)).download(q.number + ".pdf");
}
export async function quoteFile(q: Quote) {
  const blob = await (await buildQuotePdf(q)).getBlob();
  return new File([blob], q.number + ".pdf", { type: "application/pdf" });
}
