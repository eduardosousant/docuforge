import jsPDF from 'jspdf';
import html2canvas from 'html2canvas-pro';

export interface PdfExportOptions {
  filename?: string;
  onStart?: () => void;
  onFinish?: () => void;
  onError?: (err: Error) => void;
}

/**
 * Offscreen canvas context to reliably convert any browser CSS color
 * (including modern oklch, oklab, display-p3) to standard RGB/RGBA.
 */
let colorConverterCtx: CanvasRenderingContext2D | null = null;
function getConverterCtx(): CanvasRenderingContext2D | null {
  if (typeof document === 'undefined') return null;
  if (!colorConverterCtx) {
    const canvas = document.createElement('canvas');
    canvas.width = 1;
    canvas.height = 1;
    colorConverterCtx = canvas.getContext('2d', { willReadFrequently: true });
  }
  return colorConverterCtx;
}

const colorCache = new Map<string, string>();

/**
 * Converts any CSS color string to sRGB (rgb/rgba/#hex).
 * html2canvas throws on oklch/oklab functions.
 */
export function sanitizeColorToRgb(colorStr: string): string {
  if (!colorStr || typeof colorStr !== 'string') return colorStr;
  if (!colorStr.includes('oklch') && !colorStr.includes('oklab')) return colorStr;
  
  if (colorCache.has(colorStr)) return colorCache.get(colorStr)!;

  const ctx = getConverterCtx();
  if (!ctx) return '#171717';

  try {
    ctx.fillStyle = '#000000';
    ctx.fillStyle = colorStr;
    const computed = ctx.fillStyle;
    colorCache.set(colorStr, computed);
    return computed;
  } catch {
    return '#171717';
  }
}

/**
 * Recursively cleans cloned DOM nodes before html2canvas parses them:
 * 1. Replaces oklch/oklab in stylesheets
 * 2. Overrides inline and computed styles that use oklch
 * 3. Removes paper drop shadows (shadow-xl) which are only for screen preview
 */
export function sanitizeClonedDocumentForCanvas(clonedDoc: Document, clonedElement: HTMLElement): void {
  // 1. Sanitize all <style> tags in the cloned document
  const styleTags = clonedDoc.querySelectorAll('style');
  styleTags.forEach((styleTag) => {
    if (styleTag.textContent && (styleTag.textContent.includes('oklch') || styleTag.textContent.includes('oklab'))) {
      styleTag.textContent = styleTag.textContent
        .replace(/oklch\([^)]+\)/g, (match) => sanitizeColorToRgb(match))
        .replace(/oklab\([^)]+\)/g, (match) => sanitizeColorToRgb(match));
    }
  });

  // 2. Remove paper container shadows (only needed for screen display, not PDF output)
  clonedElement.style.boxShadow = 'none';
  clonedElement.style.filter = 'none';

  // 3. Properties html2canvas inspects for colors
  const colorProperties = [
    'color',
    'backgroundColor',
    'borderColor',
    'borderTopColor',
    'borderRightColor',
    'borderBottomColor',
    'borderLeftColor',
    'outlineColor',
    'textDecorationColor',
  ] as const;

  const allElements = [clonedElement, ...Array.from(clonedElement.querySelectorAll('*'))];
  
  for (const node of allElements) {
    if (!(node instanceof HTMLElement || node instanceof SVGElement)) continue;

    // Reset box shadow if it has oklch or default
    if (node.style.boxShadow && node.style.boxShadow.includes('oklch')) {
      node.style.boxShadow = 'none';
    }

    try {
      const computed = window.getComputedStyle(node);
      
      if (computed.boxShadow && computed.boxShadow.includes('oklch')) {
        node.style.boxShadow = 'none';
      }

      for (const prop of colorProperties) {
        const val = (computed as any)[prop];
        if (val && typeof val === 'string' && (val.includes('oklch') || val.includes('oklab'))) {
          const rgbColor = sanitizeColorToRgb(val);
          (node.style as any)[prop] = rgbColor;
        }
      }
    } catch {
      // Continue safely
    }

    // Check SVG attributes
    if (node instanceof SVGElement) {
      for (const attr of ['fill', 'stroke']) {
        const val = node.getAttribute(attr);
        if (val && (val.includes('oklch') || val.includes('oklab'))) {
          node.setAttribute(attr, sanitizeColorToRgb(val));
        }
      }
    }
  }
}

/**
 * Downloads any Blob file in the browser
 */
export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * Calcula os pontos seguros de corte vertical (evita quebrar linhas de texto, imagens ou tabelas).
 */
function calculatePageBreaks(
  element: HTMLElement,
  totalCanvasHeight: number,
  pageCanvasHeight: number,
  scale: number
): number[] {
  const breaks: number[] = [0];
  const containerRect = element.getBoundingClientRect();

  // Elementos atômicos que não devem ser fatiados ao meio
  const targets = Array.from(
    element.querySelectorAll('p, tr, li, h1, h2, h3, h4, h5, h6, img, figure, table, blockquote')
  );

  let currentY = 0;

  while (currentY + pageCanvasHeight < totalCanvasHeight) {
    const theoreticalBottom = currentY + pageCanvasHeight;
    let safeCut = theoreticalBottom;

    // Procura por algum elemento que atravesse a linha do corte
    for (const el of targets) {
      const rect = el.getBoundingClientRect();
      const top = (rect.top - containerRect.top) * scale;
      const bottom = (rect.bottom - containerRect.top) * scale;

      // Se o elemento cruza a linha de corte:
      if (top < theoreticalBottom && bottom > theoreticalBottom) {
        // Se o elemento couber na próxima página, corta antes dele
        if (bottom - top <= pageCanvasHeight) {
          safeCut = Math.min(safeCut, Math.floor(top));
        }
      }
    }

    // Se o corte seguro não avançar ou for muito pequeno, força avanço mínimo de 60% da página
    if (safeCut <= currentY + pageCanvasHeight * 0.4) {
      safeCut = theoreticalBottom;
    }

    breaks.push(safeCut);
    currentY = safeCut;
  }

  breaks.push(totalCanvasHeight);
  return breaks;
}

/**
 * High-resolution direct PDF Blob generation from an HTML element sem cortes em texto/tabelas
 */
export async function generatePdfBlobFromElement(element: HTMLElement): Promise<Blob> {
  const a4WidthPx = 794;
  const pageWidthMm = 210;
  const pageHeightMm = 297;
  const renderScale = 2;

  let clonedRootElement: HTMLElement | null = null;

  const canvas = await html2canvas(element, {
    scale: renderScale,
    useCORS: true,
    logging: false,
    backgroundColor: '#ffffff',
    width: a4WidthPx,
    windowWidth: 1200,
    onclone: (clonedDoc, clonedEl) => {
      clonedRootElement = clonedEl;

      clonedEl.style.position = 'static';
      clonedEl.style.left = '0';
      clonedEl.style.top = '0';
      clonedEl.style.width = `${a4WidthPx}px`;
      clonedEl.style.minWidth = `${a4WidthPx}px`;
      clonedEl.style.maxWidth = `${a4WidthPx}px`;
      clonedEl.style.boxSizing = 'border-box';
      clonedEl.style.margin = '0';
      clonedEl.style.paddingTop = '38px';
      clonedEl.style.paddingBottom = '36px';
      clonedEl.style.paddingLeft = '36px';
      clonedEl.style.paddingRight = '36px';
      clonedEl.style.boxShadow = 'none';
      clonedEl.style.border = 'none';
      clonedEl.style.opacity = '1';
      clonedEl.style.visibility = 'visible';

      let parent = clonedEl.parentElement;
      while (parent) {
        parent.style.opacity = '1';
        parent.style.visibility = 'visible';
        parent = parent.parentElement;
      }

      if (clonedDoc.body) {
        clonedDoc.body.style.width = '1200px';
        clonedDoc.body.style.minWidth = '1200px';
        clonedDoc.body.style.opacity = '1';
        clonedDoc.body.style.visibility = 'visible';
      }

      // Atualiza o contador de páginas no documento clonado para refletir o total correto
      const counterEl = clonedEl.querySelector('.doc-page-counter');
      if (counterEl) {
        const estPages = clonedEl.scrollHeight <= 1180 ? 1 : clonedEl.scrollHeight <= 2360 ? 2 : Math.ceil(clonedEl.scrollHeight / 1180);
        counterEl.textContent = `Página ${estPages} de ${estPages}`;
      }

      sanitizeClonedDocumentForCanvas(clonedDoc, clonedEl);
    },
  });

  const pdf = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
    compress: true,
  });

  const a4Ratio = pageHeightMm / pageWidthMm;
  const pageCanvasHeight = Math.round(canvas.width * a4Ratio);

  // Se cabe em 1 página
  if (canvas.height <= pageCanvasHeight * 1.05) {
    const imgHeightMm = (canvas.height * pageWidthMm) / canvas.width;
    const finalHeightMm = Math.min(pageHeightMm, imgHeightMm);
    const imgData = canvas.toDataURL('image/jpeg', 0.98);
    pdf.addImage(imgData, 'JPEG', 0, 0, pageWidthMm, finalHeightMm, undefined, 'FAST');
    return pdf.output('blob');
  }

  // Multi-página: calcular pontos de corte inteligentes
  const targetEl = clonedRootElement || element;
  const minTopMarginPx = Math.round(canvas.width * (7 / pageWidthMm)); // ~27px (0.7 cm > 0.5 cm)
  const minBottomMarginPx = Math.round(canvas.width * (7 / pageWidthMm)); // ~27px
  const effectivePageHeight = pageCanvasHeight - minTopMarginPx - minBottomMarginPx;

  const breakPoints = calculatePageBreaks(targetEl, canvas.height, effectivePageHeight, renderScale);
  const totalPdfPages = Math.max(1, breakPoints.length - 1);

  for (let i = 0; i < breakPoints.length - 1; i++) {
    const startY = breakPoints[i];
    const endY = breakPoints[i + 1];
    const sliceHeight = endY - startY;

    if (sliceHeight <= 0) continue;
    if (i > 0) pdf.addPage();

    const sliceCanvas = document.createElement('canvas');
    sliceCanvas.width = canvas.width;
    sliceCanvas.height = pageCanvasHeight;
    const ctx = sliceCanvas.getContext('2d');

    if (ctx) {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, sliceCanvas.width, sliceCanvas.height);

      // Página 0 já contém o preenchimento superior do documento (38px ≈ 1.0 cm)
      // Páginas 1+ usam destY com minTopMarginPx garantindo ao menos 0,5 cm de borda superior
      const destY = i === 0 ? 0 : minTopMarginPx;

      ctx.drawImage(
        canvas,
        0, startY, canvas.width, sliceHeight,
        0, destY, canvas.width, sliceHeight
      );

      const sliceData = sliceCanvas.toDataURL('image/jpeg', 0.98);
      pdf.addImage(sliceData, 'JPEG', 0, 0, pageWidthMm, pageHeightMm, undefined, 'FAST');

      // Se for multi-página, imprime a numeração de página nas páginas anteriores (a última página já contém o rodapé institucional renderizado)
      if (totalPdfPages > 1 && i < totalPdfPages - 1) {
        pdf.setFont('helvetica', 'normal');
        pdf.setFontSize(8);
        pdf.setTextColor(156, 163, 175);
        pdf.text(`Página ${i + 1} de ${totalPdfPages}`, pageWidthMm - 14, pageHeightMm - 8, { align: 'right' });
      }
    }
  }

  return pdf.output('blob');
}

/**
 * High-resolution direct PDF generation from an HTML element and triggers file download
 */
export async function exportElementToPdf(
  element: HTMLElement,
  options: PdfExportOptions = {}
): Promise<void> {
  const filename = options.filename || `documento-${Date.now()}.pdf`;

  try {
    options.onStart?.();
    const blob = await generatePdfBlobFromElement(element);
    downloadBlob(blob, filename);
    options.onFinish?.();
  } catch (error) {
    console.error('Erro ao gerar PDF:', error);
    options.onError?.(error as Error);
    // Fallback to native window.print if any issue occurs
    window.print();
  }
}

/**
 * Standard browser print dialog - ideal for native OS vector PDF printing
 */
export function triggerNativePrint(): void {
  window.print();
}

/**
 * Copy HTML text to clipboard
 */
export async function copyToClipboard(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch (err) {
    console.error('Falha ao copiar:', err);
    return false;
  }
}
