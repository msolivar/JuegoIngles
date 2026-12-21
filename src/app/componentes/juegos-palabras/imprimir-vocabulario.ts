import type { GamePair } from './modelos';
import { escapeHtml } from './utilidades';

export function imprimirVocabulario(pairs: GamePair[], category: string): void {
  if (!pairs || pairs.length === 0) {
    return;
  }

  const vocabularyRows = pairs
    .map((pair, index) => {
      const imageHtml = pair.image
        ? `
        <img
          src="${pair.image}"
          alt="${pair.left}"
          class="vocabulary-image"
        >
      `
        : '';

      return `
      <tr>
        <td>${index + 1}</td>

        <td class="image-cell">
          ${imageHtml}
        </td>

        <td class="english-word">
          ${escapeHtml(pair.left)}
        </td>

        <td>
          ${escapeHtml(pair.right)}
        </td>

        <td>
          ${escapeHtml(pair.meaning)}
        </td>

        <td>
          ${escapeHtml(pair.categoriaPalabra)}
        </td>
      </tr>
    `;
    })
    .join('');

  const printWindow = window.open('', '_blank', 'width=1000,height=800');

  if (!printWindow) {
    alert(
      'El navegador bloqueó la ventana de impresión. Permite las ventanas emergentes e inténtalo nuevamente.',
    );
    return;
  }

  printWindow.document.open();

  printWindow.document.write(`
  <!DOCTYPE html>

  <html lang="es">

  <head>

    <meta charset="UTF-8">

    <meta
      name="viewport"
      content="width=device-width, initial-scale=1.0"
    >

    <title>Vocabulario - ${escapeHtml(category)}</title>

    <style>

      @page {
        size: A4;
        margin: 15mm;
      }

      * {
        box-sizing: border-box;
      }

      body {
        margin: 0;
        font-family: Arial, sans-serif;
        color: #222;
        background: white;
      }

      .print-container {
        width: 100%;
      }

      h1 {
        margin: 0 0 8px;
        text-align: center;
        font-size: 26px;
      }

      .category {
        margin: 0 0 22px;
        text-align: center;
        font-size: 18px;
      }

      .category strong {
        color: #2f8f00;
      }

      table {
        width: 100%;
        border-collapse: collapse;
        table-layout: fixed;
      }

      th {
        background: #4f72b8;
        color: black;
        font-size: 15px;
        padding: 10px 6px;
        border: 1px solid #d5d5d5;
      }

      td {
        padding: 8px 6px;
        border: 1px solid #d5d5d5;
        text-align: center;
        vertical-align: middle;
        font-size: 15px;
        text-transform: capitalize;
      }

      th:nth-child(1),
      td:nth-child(1) {
        width: 6%;
      }

      th:nth-child(2),
      td:nth-child(2) {
        width: 12%;
      }

      th:nth-child(3),
      td:nth-child(3) {
        width: 20%;
      }

      th:nth-child(4),
      td:nth-child(4) {
        width: 20%;
      }

      th:nth-child(5),
      td:nth-child(5) {
        width: 24%;
      }

      th:nth-child(6),
      td:nth-child(6) {
        width: 18%;
      }

      .vocabulary-image {
        width: 55px;
        height: 55px;
        object-fit: contain;
        display: block;
        margin: auto;
      }

      .english-word {
        font-weight: bold;
      }

      tr {
        page-break-inside: avoid;
      }

      .print-footer {
        margin-top: 15px;
        text-align: center;
        font-size: 12px;
        color: #666;
      }

    </style>

  </head>

  <body>

    <div class="print-container">

      <h1>📚 Vocabulario</h1>

      <p class="category">
        Categoria Palabra:
        <strong>
          ${escapeHtml(category)}
        </strong>
      </p>

      <table>

        <thead>
          <tr>
            <th>N.º</th>
            <th>Imagen</th>
            <th>Palabra</th>
            <th>Pareja</th>
            <th>Significado</th>
            <th>Categoria</th>
          </tr>
        </thead>

        <tbody>
          ${vocabularyRows}
        </tbody>

      </table>

    </div>

    <script>

      window.addEventListener('load', function () {

        const images = Array.from(
          document.querySelectorAll('img')
        );

        if (images.length === 0) {
          window.print();
          return;
        }

        Promise.all(
          images.map(function (img) {

            if (img.complete) {
              return Promise.resolve();
            }

            return new Promise(function (resolve) {
              img.onload = resolve;
              img.onerror = resolve;
            });

          })
        ).then(function () {

          setTimeout(function () {
            window.print();
          }, 300);

        });

      });

    <\/script>

  </body>

  </html>
`);

  printWindow.document.close();
}
