import { ref, uploadBytesResumable, getDownloadURL } from 'firebase/storage';
import { storage } from './config';

/**
 * Rasmni brauzerda (Client-side Canvas) siqib Blob holatiga keltiradi (WebP / JPEG, ~50-120KB).
 * Bu Firebase Storage va foydalanuvchi internet trafigini 80-90% gacha tejaydi.
 */
export const compressImageToBlob = async (file: File, maxWidth = 1000, quality = 0.8): Promise<Blob> => {
  return new Promise((resolve) => {
    // Agar fayl rasm bo'lmasa yoki SVG bo'lsa, o'z holicha qoldiramiz
    if (!file.type.startsWith('image/') || file.type === 'image/svg+xml') {
      resolve(file);
      return;
    }

    const reader = new FileReader();
    reader.onload = (e) => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        let width = img.width;
        let height = img.height;

        if (width > maxWidth) {
          height = Math.round((height * maxWidth) / width);
          width = maxWidth;
        }

        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          // Yuqori sifatli smoothing
          ctx.imageSmoothingEnabled = true;
          ctx.imageSmoothingQuality = 'high';
          ctx.drawImage(img, 0, 0, width, height);

          // WebP ga o'tkazish, agar brauzer qo'llasa, aks holda JPEG
          canvas.toBlob(
            (blob) => {
              if (blob && blob.size < file.size) {
                resolve(blob);
              } else {
                resolve(file);
              }
            },
            'image/webp',
            quality
          );
          return;
        }
        resolve(file);
      };
      img.onerror = () => resolve(file);
      img.src = e.target?.result as string;
    };
    reader.onerror = () => resolve(file);
    reader.readAsDataURL(file);
  });
};

/**
 * Rasmni mijoz brauzerida sifatini saqlagan holda 50-100KB gacha siqish (Canvas yordamida DataURL)
 * Agar Firebase Storage ishlamasa yoki sozlanmagan bo'lsa, bu avtomatik zaxira sifatida ishlaydi.
 */
export const compressImageToDataUrl = async (file: File, maxWidth = 1000, quality = 0.78): Promise<string> => {
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      const rawResult = (e.target?.result as string) || '';
      if (file.type === 'image/svg+xml') {
        resolve(rawResult);
        return;
      }

      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        let width = img.naturalWidth || img.width;
        let height = img.naturalHeight || img.height;

        if (!width || !height) {
          resolve(rawResult);
          return;
        }

        if (width > maxWidth) {
          height = Math.round((height * maxWidth) / width);
          width = maxWidth;
        }

        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.imageSmoothingEnabled = true;
          ctx.imageSmoothingQuality = 'high';
          ctx.drawImage(img, 0, 0, width, height);
          try {
            const webpUrl = canvas.toDataURL('image/webp', quality);
            if (webpUrl && webpUrl.startsWith('data:image/webp')) {
              resolve(webpUrl);
              return;
            }
          } catch {
            // fallback to JPEG below
          }

          // Composite onto white background before JPEG export so transparent PNGs do not turn black
          const jpegCanvas = document.createElement('canvas');
          jpegCanvas.width = width;
          jpegCanvas.height = height;
          const jpegCtx = jpegCanvas.getContext('2d');
          if (jpegCtx) {
            jpegCtx.fillStyle = '#ffffff';
            jpegCtx.fillRect(0, 0, width, height);
            jpegCtx.imageSmoothingEnabled = true;
            jpegCtx.imageSmoothingQuality = 'high';
            jpegCtx.drawImage(img, 0, 0, width, height);
            resolve(jpegCanvas.toDataURL('image/jpeg', quality));
            return;
          }
        }
        resolve(rawResult);
      };
      img.onerror = () => {
        resolve(rawResult);
      };
      img.src = rawResult;
    };
    reader.onerror = () => resolve('');
    reader.readAsDataURL(file);
  });
};

/**
 * Mahsulot rasmini yuklash:
 * Rasmni brauzerda siqib (Canvas WebP/JPEG), bazaga saqlash uchun qulay Base64 Data URL ga o'tkazadi.
 */
export const uploadProductImage = async (file: File): Promise<string> => {
  try {
    return await compressImageToDataUrl(file, 900, 0.78);
  } catch (err) {
    console.error("Rasm siqishda xato:", err);
    return '';
  }
};

/**
 * Chek rasmini yuklash (Avtomatik siqilgan Base64)
 */
export const uploadReceiptImage = async (file: File): Promise<string> => {
  try {
    return await compressImageToDataUrl(file, 1000, 0.78);
  } catch (err) {
    console.error("Chek rasmini siqishda xato:", err);
    return '';
  }
};

/**
 * Chat rasmini yuklash (Avtomatik siqilgan Base64)
 */
export const uploadChatImage = async (file: File): Promise<string> => {
  try {
    return await compressImageToDataUrl(file, 800, 0.75);
  } catch (err) {
    console.error("Chat rasmini siqishda xato:", err);
    return '';
  }
};

/**
 * Banner rasmini yuklash (Avtomatik siqilgan Base64)
 */
export const uploadBannerImage = async (file: File): Promise<string> => {
  try {
    return await compressImageToDataUrl(file, 1200, 0.80);
  } catch (err) {
    console.error("Banner rasmini siqishda xato:", err);
    return '';
  }
};

