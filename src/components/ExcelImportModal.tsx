import React, { useState, useRef } from 'react';
import {
  FileSpreadsheet, FolderArchive, Upload, CheckCircle2, AlertTriangle,
  FileDown, X, RefreshCw, ImageIcon, Check, Ban, HelpCircle, Trash2, RotateCcw
} from 'lucide-react';
import * as XLSX from 'xlsx';
import JSZip from 'jszip';
import { Store as StoreType, Category, Product } from '../types';
import { getProductsByStore, batchImportProducts, addCategory, getCategories } from '../firebase/firestore';
import toast from 'react-hot-toast';

interface ExcelImportModalProps {
  isOpen: boolean;
  stores: StoreType[];
  categories: Category[];
  defaultStoreId?: string;
  onClose: () => void;
  onSuccess: () => void;
}

export interface ParsedImportRow {
  category: string;
  code: string;
  name: string;
  imageFileName: string;
  price: number;
  comment: string;
  isAvailable: boolean;
  imageUrl?: string;
  matchedZipImageName?: string;
}

export const ExcelImportModal: React.FC<ExcelImportModalProps> = ({
  isOpen,
  stores,
  categories,
  defaultStoreId = '',
  onClose,
  onSuccess,
}) => {
  const [storeId, setStoreId] = useState<string>(defaultStoreId || (stores[0]?.id || ''));
  const [excelFile, setExcelFile] = useState<File | null>(null);
  const [zipFile, setZipFile] = useState<File | null>(null);
  const [parsedRows, setParsedRows] = useState<ParsedImportRow[]>([]);
  const [extractedZipImages, setExtractedZipImages] = useState<Map<string, string>>(new Map());
  const [parsingExcel, setParsingExcel] = useState(false);
  const [parsingZip, setParsingZip] = useState(false);
  const [importing, setImporting] = useState(false);

  const excelInputRef = useRef<HTMLInputElement>(null);
  const zipInputRef = useRef<HTMLInputElement>(null);

  const resetAllState = () => {
    setExcelFile(null);
    setZipFile(null);
    setParsedRows([]);
    setExtractedZipImages(new Map());
    setParsingExcel(false);
    setParsingZip(false);
    if (excelInputRef.current) excelInputRef.current.value = '';
    if (zipInputRef.current) zipInputRef.current.value = '';
  };

  const handleClose = () => {
    resetAllState();
    onClose();
  };

  React.useEffect(() => {
    if (isOpen) {
      resetAllState();
      if (defaultStoreId) {
        setStoreId(defaultStoreId);
      } else if (stores.length > 0 && !storeId) {
        setStoreId(stores[0].id || '');
      }
    }
  }, [isOpen, defaultStoreId]);

  if (!isOpen) return null;

  const currentStore = stores.find(s => s.id === storeId);

  // Normalize column name to standard keys
  const getNormalizedKey = (rawKey: string): string => {
    const k = rawKey.trim().toLowerCase();

    // 1. Image File Name check FIRST so headers like "Rasm fayl nomi", "Rasm nomi", "Fayl nomi" don't get matched to 'name'
    if (k.includes('rasm') || k.includes('fayl') || k.includes('file') || k.includes('image') || k.includes('foto') || k.includes('photo')) {
      return 'imageFileName';
    }
    // 2. Category
    if (k.includes('kategoriya') || k.includes('category') || k.includes('bo\'lim') || k.includes('bolim')) {
      return 'category';
    }
    // 3. ID / Code
    if (k === 'id' || k.includes('kod') || k.includes('code') || k.includes('artikul')) {
      return 'code';
    }
    // 4. Product Name
    if (k.includes('nomi') || k.includes('name') || k.includes('mahsulot') || k.includes('title')) {
      return 'name';
    }
    // 5. Price
    if (k.includes('narx') || k.includes('price') || k.includes('summa')) {
      return 'price';
    }
    // 6. Comment
    if (k.includes('izoh') || k.includes('description') || k.includes('tavsif') || k.includes('comment') || k.includes('haqida')) {
      return 'comment';
    }
    // 7. Availability
    if (k.includes('mavjud') || k.includes('available') || k.includes('sotuv') || k.includes('stock')) {
      return 'isAvailable';
    }
    return rawKey.trim();
  };

  // Parse Excel/CSV ArrayBuffer into structured rows and match images against a given ZIP map
  const parseExcelBuffer = (data: ArrayBuffer, imagesMap: Map<string, string>): ParsedImportRow[] => {
    const workbook = XLSX.read(data, { type: 'array' });
    const firstSheetName = workbook.SheetNames[0];
    const worksheet = workbook.Sheets[firstSheetName];
    const rawJson = XLSX.utils.sheet_to_json<Record<string, any>>(worksheet, { defval: '' });

    if (!rawJson || rawJson.length === 0) {
      return [];
    }

    return rawJson
      .map((row) => {
        const normObj: Record<string, any> = {};
        Object.keys(row).forEach((colName) => {
          normObj[getNormalizedKey(colName)] = row[colName];
        });

        // Category
        const category = String(normObj['category'] || 'Boshqa').trim();

        // Code (5 digits or string)
        let code = String(normObj['code'] || '').trim().replace(/\D/g, '');
        if (code.length > 5) code = code.slice(0, 5);
        if (code.length < 5 && code.length > 0) code = code.padStart(5, '0');

        // Name
        const name = String(normObj['name'] || '').trim();

        // Image file name
        const imageFileName = String(normObj['imageFileName'] || '').trim();

        // Price
        const rawPrice = String(normObj['price'] || '').replace(/\D/g, '');
        const price = parseInt(rawPrice, 10) || 0;

        // Comment
        const comment = String(normObj['comment'] || '').trim();

        // Mavjud (1 = true, 0 = false)
        const mavjudVal = String(normObj['isAvailable']).trim().toLowerCase();
        let isAvailable = true;
        if (mavjudVal === '0' || mavjudVal === 'false' || mavjudVal === 'yoq' || mavjudVal === 'no' || mavjudVal === 'n') {
          isAvailable = false;
        }

        // Match with ZIP images if available
        let imageUrl: string | undefined = undefined;
        let matchedZipImageName: string | undefined = undefined;

        if (imageFileName && imagesMap.size > 0) {
          const matchKey = findImageKeyInZip(imageFileName, imagesMap);
          if (matchKey) {
            imageUrl = imagesMap.get(matchKey);
            matchedZipImageName = matchKey;
          }
        }

        return {
          category,
          code,
          name,
          imageFileName,
          price,
          comment,
          isAvailable,
          imageUrl,
          matchedZipImageName
        };
      })
      .filter((r) => r.name || r.code);
  };

  // Process Excel/CSV File
  const handleExcelChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setExcelFile(file);
    setParsingExcel(true);

    try {
      const data = await file.arrayBuffer();
      const rows = parseExcelBuffer(data, extractedZipImages);

      if (rows.length === 0) {
        toast.error('Excel fayli bo\'sh yoki ustunlar topilmadi!');
        setParsingExcel(false);
        return;
      }

      setParsedRows(rows);
      toast.success(`Excel o'qildi: ${rows.length} ta mahsulot topildi! 📊`);
    } catch (err) {
      console.error('Excel parsing error:', err);
      toast.error('Excel/CSV faylini o\'qishda xatolik yuz berdi!');
    } finally {
      setParsingExcel(false);
    }
  };

  // Find image in ZIP map ignoring folder path
  const findImageKeyInZip = (imageFileName: string, zipMap: Map<string, string>): string | undefined => {
    if (!imageFileName) return undefined;
    const targetName = imageFileName.split('/').pop()?.split('\\').pop()?.trim().toLowerCase();
    if (!targetName) return undefined;

    for (const [key] of zipMap.entries()) {
      const zipImgName = key.split('/').pop()?.split('\\').pop()?.trim().toLowerCase();
      if (zipImgName === targetName) {
        return key;
      }
    }
    return undefined;
  };

  // Process ZIP File (supports both image-only ZIP and exported combined Excel+Images ZIP)
  const handleZipChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setZipFile(file);
    setParsingZip(true);

    try {
      const zip = await JSZip.loadAsync(file);
      const newImagesMap = new Map<string, string>();
      let embeddedExcelEntry: { name: string; entry: JSZip.JSZipObject } | null = null;

      const filePromises: Promise<void>[] = [];

      zip.forEach((relativePath, zipEntry) => {
        if (zipEntry.dir) return;

        const baseName = relativePath.split('/').pop() || relativePath;
        if (relativePath.startsWith('__MACOSX/') || baseName.startsWith('._') || baseName.startsWith('~$')) {
          return;
        }

        const lowerName = relativePath.toLowerCase();
        if (
          lowerName.endsWith('.jpg') ||
          lowerName.endsWith('.jpeg') ||
          lowerName.endsWith('.png') ||
          lowerName.endsWith('.webp') ||
          lowerName.endsWith('.gif') ||
          lowerName.endsWith('.svg')
        ) {
          const promise = zipEntry.async('base64').then((base64) => {
            let mime = 'image/jpeg';
            if (lowerName.endsWith('.png')) mime = 'image/png';
            if (lowerName.endsWith('.webp')) mime = 'image/webp';
            if (lowerName.endsWith('.svg')) mime = 'image/svg+xml';
            if (lowerName.endsWith('.gif')) mime = 'image/gif';

            const dataUrl = `data:${mime};base64,${base64}`;
            newImagesMap.set(relativePath, dataUrl);
          });
          filePromises.push(promise);
        } else if (
          !embeddedExcelEntry &&
          (lowerName.endsWith('.xlsx') || lowerName.endsWith('.xls') || lowerName.endsWith('.csv'))
        ) {
          embeddedExcelEntry = { name: baseName, entry: zipEntry };
        }
      });

      await Promise.all(filePromises);
      setExtractedZipImages(newImagesMap);

      // If this ZIP is a full export bundle containing an Excel file and no separate Excel was uploaded yet, auto-load it!
      if (embeddedExcelEntry && !excelFile) {
        const excelBuffer = await (embeddedExcelEntry as { name: string; entry: JSZip.JSZipObject }).entry.async('arraybuffer');
        const rows = parseExcelBuffer(excelBuffer, newImagesMap);
        if (rows.length > 0) {
          const excelName = (embeddedExcelEntry as { name: string; entry: JSZip.JSZipObject }).name;
          setExcelFile(new File([excelBuffer], excelName));
          setParsedRows(rows);
          const matchedCount = rows.filter((r) => Boolean(r.imageUrl)).length;
          toast.success(
            `ZIP paketdan ${rows.length} ta mahsulot va ${matchedCount} ta rasm avtomatik o'qildi! 📦`,
            { duration: 4500 }
          );
          return;
        }
      }

      // Re-match already loaded rows with extracted zip images
      setParsedRows((prevRows) => {
        return prevRows.map((row) => {
          if (row.imageFileName) {
            const matchKey = findImageKeyInZip(row.imageFileName, newImagesMap);
            if (matchKey) {
              return {
                ...row,
                imageUrl: newImagesMap.get(matchKey),
                matchedZipImageName: matchKey,
              };
            }
          }
          return row;
        });
      });

      toast.success(`ZIP fayl atroflicha o'qildi: ${newImagesMap.size} ta rasm topildi! 🖼️`);
    } catch (err) {
      console.error('ZIP parsing error:', err);
      toast.error('ZIP faylini o\'qishda xatolik yuz berdi!');
    } finally {
      setParsingZip(false);
    }
  };

  // Download Sample Excel Template
  const handleDownloadExcelSample = () => {
    const storeCode = currentStore?.kodi || 'S1';
    const sampleData = [
      {
        'Kategoriya': 'Ichimliklar',
        'ID': '10001',
        'Nomi': 'Muzdek Coca-Cola 1.5L',
        'Rasm fayl nomi': 'cola_1L.jpg',
        'Narxi': 14000,
        'Izoh': 'Muzdek salqin gazlangan ichimlik',
        'Mavjud': 1
      },
      {
        'Kategoriya': 'Ichimliklar',
        'ID': '10002',
        'Nomi': 'Fanta Orange 1.0L',
        'Rasm fayl nomi': 'fanta_1L.jpg',
        'Narxi': 12000,
        'Izoh': 'Apelsin ta\'mli gazlangan ichimlik',
        'Mavjud': 1
      },
      {
        'Kategoriya': 'Nonlar',
        'ID': '10003',
        'Nomi': 'Issiq Samarqand Noni',
        'Rasm fayl nomi': 'non_samarqand.jpg',
        'Narxi': 8000,
        'Izoh': 'Tandirdan uzilgan barra non',
        'Mavjud': 1
      },
      {
        'Kategoriya': 'Sut mahsulotlari',
        'ID': '10004',
        'Nomi': 'Sut 3.2% 1L',
        'Rasm fayl nomi': 'sut_3.2.jpg',
        'Narxi': 11000,
        'Izoh': 'Tabiiy pasterizatsiyalangan sut',
        'Mavjud': 0
      }
    ];

    const worksheet = XLSX.utils.json_to_sheet(sampleData);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Mahsulotlar');

    XLSX.writeFile(workbook, `${storeCode}_mahsulotlar_namuna.xlsx`);
    toast.success('Namuna Excel shabloni yuklab olindi! 📄');
  };

  // Download Sample ZIP structure
  const handleDownloadZipSample = async () => {
    const storeCode = currentStore?.kodi || 'S1';
    const zip = new JSZip();

    // Create a simple SVG placeholder image as sample jpg
    const sampleSvgData = (title: string) => `<svg xmlns="http://www.w3.org/2000/svg" width="300" height="300" viewBox="0 0 300 300">
      <rect width="300" height="300" fill="#0ea5e9"/>
      <text x="50%" y="45%" dominant-baseline="middle" text-anchor="middle" fill="#ffffff" font-size="20" font-family="sans-serif" font-weight="bold">${storeCode}</text>
      <text x="50%" y="60%" dominant-baseline="middle" text-anchor="middle" fill="#ffffff" font-size="16" font-family="sans-serif">${title}</text>
    </svg>`;

    const ichimliklar = zip.folder('Ichimliklar');
    ichimliklar?.file('cola_1L.jpg', sampleSvgData('cola_1L.jpg'));
    ichimliklar?.file('fanta_1L.jpg', sampleSvgData('fanta_1L.jpg'));

    const nonlar = zip.folder('Nonlar');
    nonlar?.file('non_samarqand.jpg', sampleSvgData('non_samarqand.jpg'));

    const sut = zip.folder('Sut_mahsulotlari');
    sut?.file('sut_3.2.jpg', sampleSvgData('sut_3.2.jpg'));

    const blob = await zip.generateAsync({ type: 'blob' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${storeCode}_rasmlar_namuna.zip`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);

    toast.success('Namuna ZIP rasmlar papkasi yuklab olindi! 📦');
  };

  // Run Import
  const handleExecuteImport = async () => {
    if (!storeId) {
      toast.error('Iltimos, do\'konni tanlang!');
      return;
    }
    if (parsedRows.length === 0) {
      toast.error('Import qilish uchun kamida 1 ta mahsulot bo\'lishi kerak!');
      return;
    }

    setImporting(true);
    try {
      // 1. Fetch current categories and products for this store ONLY
      const allCategories = await getCategories();
      const existingStoreCategories = allCategories.filter(c => c.storeId === storeId);
      const categoryMap = new Map<string, string>(); // categoryName -> categoryId
      existingStoreCategories.forEach(c => categoryMap.set(c.name.trim().toLowerCase(), c.id!));

      // 2. Fetch current store products to prevent duplicates (match by productCode or name)
      const existingStoreProducts = await getProductsByStore(storeId);

      let createdCatCount = 0;
      const itemsToBatch: Array<Omit<Product, 'id' | 'createdAt'> & { id?: string }> = [];

      // 3. Process each row into structured batch items
      for (const row of parsedRows) {
        if (!row.name) continue;

        // Ensure Category exists
        const catNameTrim = row.category.trim();
        let catId = categoryMap.get(catNameTrim.toLowerCase());

        if (!catId) {
          try {
            const newCatId = await addCategory({
              storeId,
              name: catNameTrim,
              listName: catNameTrim
            });
            catId = newCatId;
            categoryMap.set(catNameTrim.toLowerCase(), newCatId);
            createdCatCount++;
          } catch (err) {
            console.error('Error creating category:', err);
          }
        }

        // Generate 5-digit product code if missing
        let prodCode = row.code;
        if (!prodCode) {
          prodCode = String(Math.floor(10000 + Math.random() * 90000));
        }

        // Check if product exists in this store
        const existingProd = existingStoreProducts.find(
          p => (p.productCode && p.productCode === prodCode) || (p.name.trim().toLowerCase() === row.name.trim().toLowerCase())
        );

        const prodData: Omit<Product, 'id' | 'createdAt'> & { id?: string } = {
          ...(existingProd?.id ? { id: existingProd.id } : {}),
          storeId,
          categoryName: catNameTrim,
          productCode: prodCode,
          name: row.name,
          price: row.price,
          comment: row.comment || existingProd?.comment || '',
          description: row.comment || existingProd?.description || row.name,
          type: 'ovqat',
          isAvailable: row.isAvailable
        };

        if (catId) {
          prodData.categoryId = catId;
        } else if (existingProd?.categoryId) {
          prodData.categoryId = existingProd.categoryId;
        }

        if (row.imageFileName) {
          prodData.imageFileName = row.imageFileName;
        } else if (existingProd?.imageFileName) {
          prodData.imageFileName = existingProd.imageFileName;
        }

        const finalImageUrl = row.imageUrl || existingProd?.imageUrl;
        if (finalImageUrl) {
          prodData.imageUrl = finalImageUrl;
        }

        itemsToBatch.push(prodData);
      }

      // 4. Batch import with writeBatch (chunked)
      const { added, updated } = await batchImportProducts(storeId, itemsToBatch, (done, total) => {
        toast.loading(`Import qilinmoqda: ${done} / ${total}...`, { id: 'batchProgress' });
      });
      toast.dismiss('batchProgress');

      toast.success(
        `Import muvaffaqiyatli yakunlandi! 🎉\n` +
        `• Qo'shildi: ${added} ta yangi mahsulot\n` +
        `• Yangilandi: ${updated} ta mahsulot\n` +
        `• Yangi bo'limlar: ${createdCatCount} ta`
      );

      onSuccess();
      handleClose();
    } catch (err) {
      console.error('Import process error:', err);
      toast.dismiss('batchProgress');
      toast.error('Import qilishda xatolik yuz berdi!');
    } finally {
      setImporting(false);
    }
  };

  return (
    <div className="modal-overlay" style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.85)', zIndex: 2200, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16 }}>
      <div className="modal" style={{ width: '100%', maxWidth: 880, background: '#0b1120', border: '1px solid #0ea5e9', borderRadius: 20, padding: 24, color: '#f8fafc', boxShadow: '0 25px 50px rgba(0,0,0,0.9)', maxHeight: '92vh', overflowY: 'auto' }}>
        
        {/* Header */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16, borderBottom: '1px solid #1e293b', paddingBottom: 12 }}>
          <div>
            <h3 style={{ fontWeight: 800, fontSize: 20, color: '#38bdf8', display: 'flex', alignItems: 'center', gap: 10, margin: 0 }}>
              <FileSpreadsheet size={24} color="#0ea5e9" /> Excel / CSV + ZIP Rasmlar Import Tizimi
            </h3>
            <div style={{ fontSize: 13, color: '#94a3b8', marginTop: 4 }}>
              Do'kon mahsulotlarini Excel jadvali va ZIP rasm papkasi orqali bittada avtomatik sinxronizatsiya qiling.
            </div>
          </div>
          <button onClick={handleClose} style={{ background: 'none', border: 'none', color: '#94a3b8', cursor: 'pointer', padding: 4 }}><X size={22}/></button>
        </div>

        {/* STEP 1: Select Store & Sample Templates */}
        <div style={{ background: '#1e293b', borderRadius: 14, padding: 16, marginBottom: 20, border: '1px solid #334155' }}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: 16, alignItems: 'center' }}>
            
            {/* Store selector */}
            <div>
              <label style={{ display: 'block', fontSize: 13, fontWeight: 700, color: '#f1f5f9', marginBottom: 6 }}>
                1. Qaysi do'kon uchun import qilinadi? *
              </label>
              <select
                className="form-select"
                value={storeId}
                onChange={e => setStoreId(e.target.value)}
                style={{ background: '#0b1120', color: '#38bdf8', fontWeight: 700, borderColor: '#0ea5e9' }}
              >
                {stores.map(s => (
                  <option key={s.id} value={s.id}>
                    🏪 {s.name} ({s.kodi || s.id?.slice(0, 4) || 'Do\'kon'})
                  </option>
                ))}
              </select>
            </div>

            {/* Template Downloaders */}
            <div>
              <label style={{ display: 'block', fontSize: 13, fontWeight: 700, color: '#f1f5f9', marginBottom: 6 }}>
                2. Namuna shablonlarni yuklab olish:
              </label>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <button
                  type="button"
                  onClick={handleDownloadExcelSample}
                  style={{
                    padding: '8px 12px',
                    borderRadius: 8,
                    background: 'rgba(16, 185, 129, 0.15)',
                    border: '1px solid #10b981',
                    color: '#34d399',
                    fontSize: 12,
                    fontWeight: 700,
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    gap: 6
                  }}
                >
                  <FileDown size={15} /> Namuna Excel (.xlsx)
                </button>

                <button
                  type="button"
                  onClick={handleDownloadZipSample}
                  style={{
                    padding: '8px 12px',
                    borderRadius: 8,
                    background: 'rgba(168, 85, 247, 0.15)',
                    border: '1px solid #a855f7',
                    color: '#c084fc',
                    fontSize: 12,
                    fontWeight: 700,
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    gap: 6
                  }}
                >
                  <FolderArchive size={15} /> Namuna ZIP Rasmlar
                </button>
              </div>
            </div>

          </div>
        </div>

        {/* STEP 2: File Uploaders */}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16, marginBottom: 20 }}>
          
          {/* Excel Input Box */}
          <div
            onClick={() => excelInputRef.current?.click()}
            style={{
              border: `2px dashed ${excelFile ? '#10b981' : '#0ea5e9'}`,
              background: excelFile ? 'rgba(16, 185, 129, 0.08)' : 'rgba(14, 165, 233, 0.05)',
              borderRadius: 14,
              padding: 20,
              textAlign: 'center',
              cursor: 'pointer',
              transition: 'all 0.2s'
            }}
          >
            <input
              ref={excelInputRef}
              type="file"
              accept=".xlsx, .xls, .csv"
              onChange={handleExcelChange}
              style={{ display: 'none' }}
            />
            <FileSpreadsheet size={36} color={excelFile ? '#10b981' : '#0ea5e9'} style={{ margin: '0 auto 8px' }} />
            <div style={{ fontWeight: 700, fontSize: 14, color: excelFile ? '#34d399' : '#38bdf8' }}>
              {excelFile ? excelFile.name : "1. Excel/CSV Faylni Tanlang (.xlsx, .csv)"}
            </div>
            <div style={{ fontSize: 11, color: '#94a3b8', marginTop: 4 }}>
              {excelFile ? `${parsedRows.length} ta mahsulot jadvaldan o'qildi` : "Ustunlar: Kategoriya, ID, Nomi, Rasm fayl nomi, Narxi, Izoh, Mavjud (1/0)"}
            </div>
          </div>

          {/* ZIP Input Box */}
          <div
            onClick={() => zipInputRef.current?.click()}
            style={{
              border: `2px dashed ${zipFile ? '#a855f7' : '#6366f1'}`,
              background: zipFile ? 'rgba(168, 85, 247, 0.08)' : 'rgba(99, 102, 241, 0.05)',
              borderRadius: 14,
              padding: 20,
              textAlign: 'center',
              cursor: 'pointer',
              transition: 'all 0.2s'
            }}
          >
            <input
              ref={zipInputRef}
              type="file"
              accept=".zip"
              onChange={handleZipChange}
              style={{ display: 'none' }}
            />
            <FolderArchive size={36} color={zipFile ? '#a855f7' : '#6366f1'} style={{ margin: '0 auto 8px' }} />
            <div style={{ fontWeight: 700, fontSize: 14, color: zipFile ? '#c084fc' : '#818cf8' }}>
              {zipFile ? zipFile.name : "2. ZIP Rasmlar yoki Tayyor Eksport Paketi (.zip)"}
            </div>
            <div style={{ fontSize: 11, color: '#94a3b8', marginTop: 4 }}>
              {zipFile ? `${extractedZipImages.size} ta rasm topildi` : "Rasmlar ZIP yoki ichida Excel + rasmlar bo'lgan eksport ZIP faylini yuklang"}
            </div>
          </div>

        </div>

        {/* STEP 3: PREVIEW TABLE */}
        {parsedRows.length > 0 && (
          <div style={{ marginBottom: 20 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
              <h4 style={{ fontSize: 15, fontWeight: 700, color: '#38bdf8', margin: 0, display: 'flex', alignItems: 'center', gap: 6 }}>
                <CheckCircle2 size={18} color="#10b981" /> Import qilinadigan mahsulotlar ko'rinishi ({parsedRows.length} ta):
              </h4>
              <div style={{ fontSize: 12, color: '#94a3b8' }}>
                Mos kelgan rasmlar: <strong style={{ color: '#c084fc' }}>{parsedRows.filter(r => r.imageUrl).length} / {parsedRows.length}</strong>
              </div>
            </div>

            <div style={{ border: '1px solid #1e293b', borderRadius: 12, overflow: 'hidden', maxHeight: 320, overflowY: 'auto', background: '#020617' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12, textWrap: 'nowrap' }}>
                <thead>
                  <tr style={{ background: '#0f172a', color: '#94a3b8', textAlign: 'left', borderBottom: '1px solid #1e293b' }}>
                    <th style={{ padding: '8px 12px' }}>#</th>
                    <th style={{ padding: '8px 12px' }}>Rasm</th>
                    <th style={{ padding: '8px 12px' }}>Kategoriya</th>
                    <th style={{ padding: '8px 12px' }}>ID (Kod)</th>
                    <th style={{ padding: '8px 12px' }}>Nomi</th>
                    <th style={{ padding: '8px 12px' }}>Rasm Fayli</th>
                    <th style={{ padding: '8px 12px' }}>Narxi</th>
                    <th style={{ padding: '8px 12px' }}>Mavjudlik</th>
                    <th style={{ padding: '8px 12px' }}>Izoh</th>
                  </tr>
                </thead>
                <tbody>
                  {parsedRows.map((row, idx) => (
                    <tr key={idx} style={{ borderBottom: '1px solid #1e293b', background: idx % 2 === 0 ? 'transparent' : 'rgba(255,255,255,0.02)' }}>
                      <td style={{ padding: '8px 12px', color: '#64748b' }}>{idx + 1}</td>
                      <td style={{ padding: '8px 12px' }}>
                        {row.imageUrl ? (
                          <img src={row.imageUrl} alt={row.name} style={{ width: 32, height: 32, objectFit: 'cover', borderRadius: 6, border: '1px solid #a855f7' }} />
                        ) : (
                          <div style={{ width: 32, height: 32, borderRadius: 6, background: '#1e293b', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#64748b' }}>
                            <ImageIcon size={16} />
                          </div>
                        )}
                      </td>
                      <td style={{ padding: '8px 12px', color: '#a855f7', fontWeight: 600 }}>{row.category}</td>
                      <td style={{ padding: '8px 12px', color: '#38bdf8', fontFamily: 'monospace', fontWeight: 700 }}>{row.code || '—'}</td>
                      <td style={{ padding: '8px 12px', color: '#f8fafc', fontWeight: 700 }}>{row.name}</td>
                      <td style={{ padding: '8px 12px', color: '#94a3b8', fontFamily: 'monospace' }}>{row.imageFileName || '—'}</td>
                      <td style={{ padding: '8px 12px', color: '#10b981', fontWeight: 700 }}>
                        {row.price ? row.price.toLocaleString() + " so'm" : "0 so'm"}
                      </td>
                      <td style={{ padding: '8px 12px' }}>
                        {row.isAvailable ? (
                          <span style={{ background: 'rgba(34,197,94,0.15)', color: '#4ade80', border: '1px solid rgba(34,197,94,0.3)', padding: '2px 8px', borderRadius: 10, fontWeight: 700, fontSize: 10 }}>
                            1 - Mavjud ✅
                          </span>
                        ) : (
                          <span style={{ background: 'rgba(239,68,68,0.15)', color: '#f87171', border: '1px solid rgba(239,68,68,0.3)', padding: '2px 8px', borderRadius: 10, fontWeight: 700, fontSize: 10 }}>
                            0 - Tugagan ❌
                          </span>
                        )}
                      </td>
                      <td style={{ padding: '8px 12px', color: '#94a3b8', maxWidth: 150, overflow: 'hidden', textOverflow: 'ellipsis' }}>{row.comment || '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* FOOTER ACTIONS */}
        <div style={{ display: 'flex', gap: 12, justifyContent: 'space-between', alignItems: 'center', borderTop: '1px solid #1e293b', paddingTop: 16 }}>
          <div>
            {(excelFile || zipFile || parsedRows.length > 0) && (
              <button
                type="button"
                onClick={resetAllState}
                disabled={importing}
                style={{
                  padding: '8px 14px',
                  borderRadius: 8,
                  background: 'rgba(239, 68, 68, 0.15)',
                  border: '1px solid rgba(239, 68, 68, 0.4)',
                  color: '#f87171',
                  fontSize: 13,
                  fontWeight: 700,
                  cursor: 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 6
                }}
              >
                <Trash2 size={16} /> Tozalash (Fayllarni o'chirish)
              </button>
            )}
          </div>
          <div style={{ display: 'flex', gap: 12 }}>
            <button type="button" className="btn btn-ghost" onClick={handleClose} disabled={importing}>
              Bekor qilish
            </button>
            <button
              type="button"
              className={`btn btn-primary ${importing ? 'btn-loading' : ''}`}
              onClick={handleExecuteImport}
              disabled={importing || parsedRows.length === 0}
              style={{ background: 'linear-gradient(135deg, #0ea5e9, #2563eb)', borderColor: '#0ea5e9', padding: '10px 24px', fontWeight: 800, fontSize: 14 }}
            >
              {importing ? <span className="spinner"/> : <Upload size={18}/>}
              {importing ? 'Import qilinmoqda...' : `Importni Boshlash (${parsedRows.length} ta mahsulot)`}
            </button>
          </div>
        </div>

      </div>
    </div>
  );
};
export default ExcelImportModal;
