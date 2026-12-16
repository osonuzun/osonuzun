import * as XLSX from 'xlsx';
import JSZip from 'jszip';
import { Product, Store as StoreType } from '../types';

export type ProductExportMode = 'zip_bundle' | 'separate' | 'excel_only';

export interface ProductExportResult {
  totalProducts: number;
  exportedImages: number;
  failedImages: number;
  missingImages: number;
  downloadedFiles: string[];
}

interface ExtractedImage {
  data: string | ArrayBuffer;
  isBase64: boolean;
  ext: string;
}

const MIME_TO_EXT: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/gif': 'gif',
  'image/svg+xml': 'svg',
};

const KNOWN_IMAGE_EXT_REGEX = /\.(jpe?g|png|webp|gif|svg)$/i;

export function sanitizeFileSegment(raw: string, fallback = 'umumiy'): string {
  const cleaned = (raw || '')
    .trim()
    .replace(/[\/\\:*?"<>|]/g, '_')
    .replace(/\s+/g, '_')
    .replace(/_+/g, '_')
    .replace(/^[._-]+|[._-]+$/g, '')
    .slice(0, 60);
  return cleaned || fallback;
}

function inferExtFromUrl(url: string): string {
  const cleanUrl = url.split('?')[0].split('#')[0];
  const match = cleanUrl.match(KNOWN_IMAGE_EXT_REGEX);
  if (!match) return 'jpg';
  const ext = match[1].toLowerCase();
  return ext === 'jpeg' ? 'jpg' : ext;
}

function inferExtFromDataUrl(dataUrl: string): string | null {
  const match = dataUrl.match(/^data:([^;,]+)[;,]/i);
  if (!match) return null;
  const mime = match[1].trim().toLowerCase();
  return MIME_TO_EXT[mime] || null;
}

async function extractProductImage(imageUrl: string): Promise<ExtractedImage | null> {
  const trimmed = (imageUrl || '').trim();
  if (!trimmed) return null;

  // 1. Base64 or inline Data URL
  if (trimmed.startsWith('data:')) {
    const commaIdx = trimmed.indexOf(',');
    if (commaIdx === -1) return null;

    const header = trimmed.slice(5, commaIdx); // e.g. "image/webp;base64"
    const payload = trimmed.slice(commaIdx + 1);
    const isBase64 = /;base64$/i.test(header);
    const mime = header.split(';')[0].trim().toLowerCase();
    const ext = MIME_TO_EXT[mime] || 'jpg';

    if (!payload) return null;

    if (isBase64) {
      return { data: payload, isBase64: true, ext };
    }
    try {
      return { data: decodeURIComponent(payload), isBase64: false, ext };
    } catch {
      return { data: payload, isBase64: false, ext };
    }
  }

  // 2. Remote HTTP(S) or relative URL
  if (trimmed.startsWith('http://') || trimmed.startsWith('https://') || trimmed.startsWith('/')) {
    try {
      const response = await fetch(trimmed);
      if (!response.ok) return null;
      const contentType = (response.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
      const ext = MIME_TO_EXT[contentType] || inferExtFromUrl(trimmed);
      const buffer = await response.arrayBuffer();
      if (!buffer || buffer.byteLength === 0) return null;
      return { data: buffer, isBase64: false, ext };
    } catch {
      return null;
    }
  }

  return null;
}

function buildUniqueImageFileName(
  product: Product,
  index: number,
  ext: string,
  usedNamesLower: Set<string>
): string {
  const rawName = (product.imageFileName || '').trim();
  const safeCode = (product.productCode || (product.id ? product.id.slice(-5) : String(index + 1).padStart(5, '0')))
    .replace(/[^a-zA-Z0-9_-]/g, '');

  let stem = '';
  if (rawName && !rawName.startsWith('data:') && !rawName.startsWith('http://') && !rawName.startsWith('https://')) {
    const baseOnly = rawName.split('/').pop()?.split('\\').pop() || '';
    const withoutExt = baseOnly.replace(KNOWN_IMAGE_EXT_REGEX, '');
    stem = sanitizeFileSegment(withoutExt, '');
  }

  if (!stem) {
    const prodSlug = sanitizeFileSegment(product.name || 'mahsulot', 'mahsulot');
    stem = safeCode ? `${safeCode}_${prodSlug}` : `${String(index + 1).padStart(4, '0')}_${prodSlug}`;
  }

  let candidate = `${stem}.${ext}`;
  if (!usedNamesLower.has(candidate.toLowerCase())) {
    usedNamesLower.add(candidate.toLowerCase());
    return candidate;
  }

  if (safeCode) {
    candidate = `${stem}_${safeCode}.${ext}`;
    if (!usedNamesLower.has(candidate.toLowerCase())) {
      usedNamesLower.add(candidate.toLowerCase());
      return candidate;
    }
  }

  let counter = 2;
  while (usedNamesLower.has(`${stem}_${counter}.${ext}`.toLowerCase())) {
    counter++;
  }
  candidate = `${stem}_${counter}.${ext}`;
  usedNamesLower.add(candidate.toLowerCase());
  return candidate;
}

function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export async function exportProductsPackage(params: {
  products: Product[];
  stores: StoreType[];
  targetStoreId: string;
  mode: ProductExportMode;
  onProgress?: (statusText: string) => void;
}): Promise<ProductExportResult> {
  const { products, stores, targetStoreId, mode, onProgress } = params;

  const isAllStores = targetStoreId === 'all';
  const targetStore = isAllStores ? undefined : stores.find((s) => s.id === targetStoreId);
  const baseName = isAllStores
    ? 'barcha_dokonlar'
    : sanitizeFileSegment(targetStore?.name || 'dokon', 'dokon');

  const includeImages = mode === 'zip_bundle' || mode === 'separate';
  const zip = includeImages ? new JSZip() : null;
  const imagesRoot = zip ? zip.folder('rasmlar') : null;

  const usedImageNamesLower = new Set<string>();
  const excelRows: Array<Record<string, string | number>> = [];

  let exportedImages = 0;
  let failedImages = 0;
  let missingImages = 0;

  for (let idx = 0; idx < products.length; idx++) {
    const p = products[idx];
    const storeObj = stores.find((s) => s.id === p.storeId || (s.kodi && String(s.kodi) === String(p.storeId)));
    const storeName = storeObj ? storeObj.name : (p.storeId || 'Umumiy');
    const categoryName =
      p.categoryName ||
      (p.type && p.type !== 'ovqat' && p.type !== 'ichimlik' && p.type !== 'desert' ? p.type : 'Umumiy');
    const productCode = p.productCode || (p.id ? p.id.slice(-5) : String(idx + 1).padStart(5, '0'));

    let finalImageFileName = '';

    if (includeImages && imagesRoot) {
      if (idx % 5 === 0 || idx === products.length - 1) {
        onProgress?.(`Rasmlar tayyorlanmoqda: ${idx + 1} / ${products.length}...`);
      }

      if (p.imageUrl && p.imageUrl.trim()) {
        const extracted = await extractProductImage(p.imageUrl);
        if (extracted) {
          finalImageFileName = buildUniqueImageFileName(p, idx, extracted.ext, usedImageNamesLower);
          const catFolderName = sanitizeFileSegment(categoryName, 'Umumiy');
          const targetFolder = isAllStores
            ? imagesRoot.folder(sanitizeFileSegment(storeName, 'Dokon'))?.folder(catFolderName)
            : imagesRoot.folder(catFolderName);

          if (targetFolder) {
            if (extracted.isBase64) {
              targetFolder.file(finalImageFileName, extracted.data as string, { base64: true });
            } else {
              targetFolder.file(finalImageFileName, extracted.data);
            }
          }
          exportedImages++;
        } else {
          failedImages++;
          // Keep safe filename reference if available (never dump raw data: URL into Excel)
          if (p.imageFileName && !p.imageFileName.startsWith('data:')) {
            finalImageFileName = p.imageFileName.trim();
          }
        }
      } else {
        missingImages++;
        if (p.imageFileName && !p.imageFileName.startsWith('data:')) {
          finalImageFileName = p.imageFileName.trim();
        }
      }
    } else {
      // Excel-only mode: never write huge base64 data: URLs into Excel cells (32,767 char limit)
      if (p.imageFileName && !p.imageFileName.startsWith('data:')) {
        finalImageFileName = p.imageFileName.trim();
      } else if (p.imageUrl && p.imageUrl.startsWith('data:')) {
        const ext = inferExtFromDataUrl(p.imageUrl) || 'webp';
        finalImageFileName = buildUniqueImageFileName(p, idx, ext, usedImageNamesLower);
      } else if (p.imageUrl && !p.imageUrl.startsWith('data:') && p.imageUrl.length < 2000) {
        finalImageFileName = p.imageUrl.trim();
      }
    }

    excelRows.push({
      '№': idx + 1,
      "Do'kon": storeName,
      'Kategoriya': categoryName,
      'ID': productCode,
      'Nomi': p.name || "Noma'lum",
      'Rasm fayl nomi': finalImageFileName,
      'Narxi': typeof p.price === 'number' ? p.price : Number(p.price) || 0,
      'Izoh': p.comment || p.description || '',
      'Mavjud': p.isAvailable !== false ? 1 : 0,
    });
  }

  onProgress?.('Excel jadvali yaratilmoqda...');

  const worksheet = XLSX.utils.json_to_sheet(excelRows);
  worksheet['!cols'] = [
    { wch: 5 },
    { wch: 22 },
    { wch: 20 },
    { wch: 10 },
    { wch: 32 },
    { wch: 28 },
    { wch: 14 },
    { wch: 35 },
    { wch: 10 },
  ];

  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, 'Mahsulotlar');

  const excelFileName = `${baseName}_mahsulotlar.xlsx`;
  const downloadedFiles: string[] = [];

  if (mode === 'excel_only') {
    XLSX.writeFile(workbook, excelFileName);
    downloadedFiles.push(excelFileName);
  } else if (mode === 'zip_bundle' && zip) {
    const excelArrayBuffer = XLSX.write(workbook, { bookType: 'xlsx', type: 'array' });
    zip.file(excelFileName, excelArrayBuffer);

    onProgress?.('ZIP arxiv siqilmoqda...');
    const zipBlob = await zip.generateAsync({
      type: 'blob',
      compression: 'DEFLATE',
      compressionOptions: { level: 6 },
    });
    const zipFileName = `${baseName}_mahsulotlar_va_rasmlar.zip`;
    triggerBlobDownload(zipBlob, zipFileName);
    downloadedFiles.push(zipFileName);
  } else if (mode === 'separate' && zip) {
    XLSX.writeFile(workbook, excelFileName);
    downloadedFiles.push(excelFileName);

    if (exportedImages > 0) {
      onProgress?.('Rasmlar ZIP arxivi yaratilmoqda...');
      const zipBlob = await zip.generateAsync({
        type: 'blob',
        compression: 'DEFLATE',
        compressionOptions: { level: 6 },
      });
      // Slight delay so browser allows consecutive file downloads cleanly
      await new Promise((resolve) => setTimeout(resolve, 350));
      const zipFileName = `${baseName}_rasmlar.zip`;
      triggerBlobDownload(zipBlob, zipFileName);
      downloadedFiles.push(zipFileName);
    }
  }

  return {
    totalProducts: products.length,
    exportedImages,
    failedImages,
    missingImages,
    downloadedFiles,
  };
}
