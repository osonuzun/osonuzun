import React, { useState, useRef } from 'react';
import {
  Download,
  Upload,
  Database,
  CheckCircle2,
  AlertTriangle,
  RefreshCw,
  FileJson,
  Layers,
  ShoppingBag,
  Store,
  FolderPlus,
  Users,
  Megaphone,
  Truck,
  MessageSquare,
  ShieldAlert,
} from 'lucide-react';
import toast from 'react-hot-toast';
import {
  exportFullDatabaseBackup,
  downloadBackupAsJsonFile,
  importFullDatabaseBackup,
  initializeEmptyDatabase,
  FullDatabaseBackup,
} from '../firebase/backupRestore';

interface DatabaseMigrationCardProps {
  onRefreshAllData?: () => void;
}

export const DatabaseMigrationCard: React.FC<DatabaseMigrationCardProps> = ({ onRefreshAllData }) => {
  const [exporting, setExporting] = useState(false);
  const [exportProgress, setExportProgress] = useState<{ text: string; pct: number }>({ text: '', pct: 0 });

  const [importing, setImporting] = useState(false);
  const [importProgress, setImportProgress] = useState<{ text: string; pct: number }>({ text: '', pct: 0 });
  const [selectedBackup, setSelectedBackup] = useState<FullDatabaseBackup | null>(null);
  const [selectedFileName, setSelectedFileName] = useState<string>('');
  const [importStats, setImportStats] = useState<Record<string, number> | null>(null);

  const [initializing, setInitializing] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);

  // 1. To'liq eksport qilish
  const handleExportBackup = async () => {
    setExporting(true);
    setExportProgress({ text: 'Eksport tayyorlanmoqda...', pct: 5 });
    try {
      const data = await exportFullDatabaseBackup((text, pct) => {
        setExportProgress({ text, pct });
      });

      downloadBackupAsJsonFile(data, 'uzun_market_full_backup');
      toast.success("Barcha ma'lumotlar to'liq JSON faylga nusxalandi! 📥");
    } catch (err: any) {
      console.error(err);
      toast.error("Eksport qilishda xato: " + (err?.message || 'Nomaʼlum'));
    } finally {
      setExporting(false);
      setExportProgress({ text: '', pct: 0 });
    }
  };

  // 2. Fayl tanlanganda o'qish
  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setSelectedFileName(file.name);
    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const json = JSON.parse(event.target?.result as string) as FullDatabaseBackup;
        if (!json.collections) {
          throw new Error("Noto'g'ri zaxira fayl formati (collections topilmadi)");
        }
        setSelectedBackup(json);
        toast.success(`Fayl muvaffaqiyatli o'qildi: ${file.name}`);
      } catch (err: any) {
        console.error(err);
        toast.error("Faylni o'qishda xato: JSON formati to'g'ri emas!");
        setSelectedBackup(null);
      }
    };
    reader.readAsText(file);
  };

  // 3. Yangi bazaga tiklash (Import)
  const handleImportBackup = async () => {
    if (!selectedBackup) {
      toast.error("Iltimos, avval zaxira .json faylini tanlang!");
      return;
    }

    setImporting(true);
    setImportStats(null);
    setImportProgress({ text: 'Tiklash jarayoni boshlanmoqda...', pct: 5 });

    try {
      const res = await importFullDatabaseBackup(selectedBackup, (text, pct) => {
        setImportProgress({ text, pct });
      });

      setImportStats(res.stats);
      if (res.success) {
        toast.success("Barcha ma'lumotlar yangi bazaga 100% to'liq tiklandi! 🎉");
      } else {
        toast.success("Ma'lumotlar qisman tiklandi. " + (res.errors.length > 0 ? `Xatolar: ${res.errors.length}` : ''));
      }

      onRefreshAllData?.();
    } catch (err: any) {
      console.error(err);
      toast.error("Tiklashda xato yuz berdi: " + (err?.message || 'Nomaʼlum'));
    } finally {
      setImporting(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  // 4. Bo'sh bazani initsializatsiya qilish (A holati)
  const handleInitEmptyDb = async () => {
    setInitializing(true);
    try {
      await initializeEmptyDatabase();
      toast.success("Baza boshlang'ich ma'lumotlar bilan ishga tushirildi! ✅");
      onRefreshAllData?.();
    } catch (err: any) {
      console.error(err);
      toast.error("Initsializatsiya xatosi: " + err.message);
    } finally {
      setInitializing(false);
    }
  };

  const getBackupSummaryCounts = () => {
    if (!selectedBackup || !selectedBackup.collections) return null;
    const c = selectedBackup.collections;
    return {
      stores: c.stores?.length || 0,
      categories: c.categories?.length || 0,
      products: c.products?.length || 0,
      banners: c.banners?.length || 0,
      users: c.users?.length || 0,
      orders: c.orders?.length || 0,
      couriers: c.courierUsers?.length || 0,
      subAdmins: c.sub_admins?.length || 0,
      chats: c.chats?.length || 0,
    };
  };

  const summary = getBackupSummaryCounts();

  return (
    <div
      className="admin-card"
      style={{
        background: '#090d16',
        border: '1px solid #0284c7',
        borderRadius: 16,
        padding: 24,
        marginTop: 24,
        color: '#f8fafc',
        boxShadow: '0 10px 30px rgba(2, 132, 199, 0.15)',
      }}
    >
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: 12,
          borderBottom: '1px solid #1e293b',
          paddingBottom: 16,
          marginBottom: 20,
        }}
      >
        <div>
          <h3
            style={{
              fontWeight: 800,
              fontSize: 20,
              color: '#38bdf8',
              margin: 0,
              display: 'flex',
              alignItems: 'center',
              gap: 10,
            }}
          >
            <Database size={24} color="#38bdf8" /> Baza Nusxalash va Yangi Bazaga O'tkazish (Full Backup & Migration)
          </h3>
          <p style={{ margin: '6px 0 0 0', fontSize: 13, color: '#94a3b8' }}>
            Saytdagi barcha do'konlar, mahsulotlar, kategoriyalar, buyurtmalar, mijozlar va bannerlarni to'liq saqlab olish va yangi bazangizga nuqsonsiz ko'chirish
          </p>
        </div>

        <button
          type="button"
          className="btn btn-outline btn-sm"
          onClick={handleInitEmptyDb}
          disabled={initializing}
          style={{ borderColor: '#38bdf8', color: '#38bdf8', display: 'flex', alignItems: 'center', gap: 6 }}
        >
          <RefreshCw size={14} className={initializing ? 'spin' : ''} />
          {initializing ? 'Ishlanmoqda...' : "Bo'sh bazani ishga tushirish (Auto-Init)"}
        </button>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: 20 }}>
        {/* EXPORT CARD (B holati uchun nusxalash) */}
        <div
          style={{
            background: '#0f172a',
            border: '1px solid #1e293b',
            borderRadius: 14,
            padding: 20,
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
          }}
        >
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 12 }}>
              <div
                style={{
                  background: 'rgba(56, 189, 248, 0.15)',
                  padding: 10,
                  borderRadius: 10,
                  color: '#38bdf8',
                }}
              >
                <Download size={24} />
              </div>
              <div>
                <h4 style={{ margin: 0, fontSize: 16, fontWeight: 700, color: '#f8fafc' }}>
                  1. Hozirgi Bazani To'liq Nusxalash (Export)
                </h4>
                <div style={{ fontSize: 12, color: '#94a3b8' }}>Barcha kolleksiyalar bitta JSON faylga tushadi</div>
              </div>
            </div>

            <p style={{ fontSize: 13, color: '#94a3b8', lineHeight: 1.5, marginBottom: 16 }}>
              Ushbu tugmani bosganingizda saytdagi <strong>barcha mahsulotlar</strong>, <strong>do'konlar</strong>, <strong>kategoriyalar</strong>, <strong>rasm havolalari</strong>, <strong>bannerlar</strong> va <strong>foydalanuvchilar</strong> kompyuteringizga .json fayl bo'lib yuklab olinadi.
            </p>

            {exporting && (
              <div style={{ marginBottom: 16, background: '#1e293b', padding: 12, borderRadius: 8 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, marginBottom: 6 }}>
                  <span style={{ color: '#38bdf8' }}>{exportProgress.text}</span>
                  <span style={{ fontWeight: 700, color: '#fff' }}>{exportProgress.pct}%</span>
                </div>
                <div style={{ width: '100%', height: 6, background: '#334155', borderRadius: 3, overflow: 'hidden' }}>
                  <div style={{ width: `${exportProgress.pct}%`, height: '100%', background: '#38bdf8', transition: 'width 0.3s' }} />
                </div>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={handleExportBackup}
            disabled={exporting}
            style={{
              width: '100%',
              padding: '12px',
              background: '#0284c7',
              color: '#fff',
              border: 'none',
              borderRadius: 10,
              fontWeight: 700,
              fontSize: 14,
              cursor: exporting ? 'not-allowed' : 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 8,
              boxShadow: '0 4px 12px rgba(2, 132, 199, 0.3)',
            }}
          >
            {exporting ? <RefreshCw size={18} className="spin" /> : <Download size={18} />}
            {exporting ? 'Eksport qilinmoqda...' : "Barcha Ma'lumotlarni Yuklab Olish (.JSON)"}
          </button>
        </div>

        {/* IMPORT CARD (Yangi bazaga tiklash) */}
        <div
          style={{
            background: '#0f172a',
            border: '1px solid #1e293b',
            borderRadius: 14,
            padding: 20,
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
          }}
        >
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 12 }}>
              <div
                style={{
                  background: 'rgba(34, 197, 94, 0.15)',
                  padding: 10,
                  borderRadius: 10,
                  color: '#22c55e',
                }}
              >
                <Upload size={24} />
              </div>
              <div>
                <h4 style={{ margin: 0, fontSize: 16, fontWeight: 700, color: '#f8fafc' }}>
                  2. Yangi Bazaga Tiklash (Import / Migrate)
                </h4>
                <div style={{ fontSize: 12, color: '#94a3b8' }}>Zaxira faylini yangi bazaga o'tkazish</div>
              </div>
            </div>

            <p style={{ fontSize: 13, color: '#94a3b8', lineHeight: 1.5, marginBottom: 14 }}>
              Yangi Firebase kalitlarini ulaganingizdan so'ng, avval yuklab olingan .json zaxira faylini tanlang va "Tiklash" tugmasini bosing.
            </p>

            {/* File Input */}
            <input
              type="file"
              ref={fileInputRef}
              accept=".json"
              onChange={handleFileSelect}
              style={{ display: 'none' }}
              id="backup-file-picker"
            />

            <div style={{ marginBottom: 14 }}>
              <label
                htmlFor="backup-file-picker"
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 8,
                  padding: '10px 14px',
                  background: '#1e293b',
                  border: '1px dashed #475569',
                  borderRadius: 8,
                  cursor: 'pointer',
                  color: selectedFileName ? '#38bdf8' : '#94a3b8',
                  fontSize: 13,
                  fontWeight: 600,
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap',
                }}
              >
                <FileJson size={18} />
                {selectedFileName || 'Zaxira JSON faylini tanlash...'}
              </label>
            </div>

            {/* Summary preview */}
            {summary && (
              <div
                style={{
                  background: '#1e293b',
                  padding: '10px 12px',
                  borderRadius: 8,
                  marginBottom: 14,
                  fontSize: 12,
                  color: '#e2e8f0',
                }}
              >
                <div style={{ fontWeight: 700, color: '#22c55e', marginBottom: 6 }}>
                  📦 Fayl ichidagi ma'lumotlar:
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 6, fontSize: 11 }}>
                  <span>🏪 Do'konlar: <strong>{summary.stores}</strong></span>
                  <span>📁 Kategoriyalar: <strong>{summary.categories}</strong></span>
                  <span>🍔 Mahsulotlar: <strong>{summary.products}</strong></span>
                  <span>🎨 Bannerlar: <strong>{summary.banners}</strong></span>
                  <span>👥 Mijozlar: <strong>{summary.users}</strong></span>
                  <span>🚴 Kuryerlar: <strong>{summary.couriers}</strong></span>
                  <span>📦 Buyurtmalar: <strong>{summary.orders}</strong></span>
                  <span>💬 Chatlar: <strong>{summary.chats}</strong></span>
                  <span>🛡️ SubAdminlar: <strong>{summary.subAdmins}</strong></span>
                </div>
              </div>
            )}

            {importing && (
              <div style={{ marginBottom: 14, background: '#1e293b', padding: 12, borderRadius: 8 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, marginBottom: 6 }}>
                  <span style={{ color: '#22c55e' }}>{importProgress.text}</span>
                  <span style={{ fontWeight: 700, color: '#fff' }}>{importProgress.pct}%</span>
                </div>
                <div style={{ width: '100%', height: 6, background: '#334155', borderRadius: 3, overflow: 'hidden' }}>
                  <div style={{ width: `${importProgress.pct}%`, height: '100%', background: '#22c55e', transition: 'width 0.3s' }} />
                </div>
              </div>
            )}

            {importStats && (
              <div style={{ background: 'rgba(34, 197, 94, 0.15)', border: '1px solid rgba(34, 197, 94, 0.4)', padding: 10, borderRadius: 8, marginBottom: 14, fontSize: 12, color: '#4ade80' }}>
                <CheckCircle2 size={16} style={{ display: 'inline', marginRight: 6 }} />
                Muvaffaqiyatli tiklandi: {Object.entries(importStats).map(([k, v]) => `${k}: ${v}`).join(', ')}
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={handleImportBackup}
            disabled={importing || !selectedBackup}
            style={{
              width: '100%',
              padding: '12px',
              background: selectedBackup ? '#16a34a' : '#334155',
              color: '#fff',
              border: 'none',
              borderRadius: 10,
              fontWeight: 700,
              fontSize: 14,
              cursor: importing || !selectedBackup ? 'not-allowed' : 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 8,
              boxShadow: selectedBackup ? '0 4px 12px rgba(22, 163, 74, 0.3)' : 'none',
            }}
          >
            {importing ? <RefreshCw size={18} className="spin" /> : <Upload size={18} />}
            {importing ? 'Tiklanmoqda...' : "Yangi Bazaga To'liq Tiklash (Restore)"}
          </button>
        </div>
      </div>

      {/* Qo'llanma */}
      <div
        style={{
          marginTop: 20,
          background: '#0f172a',
          border: '1px solid #1e293b',
          borderRadius: 10,
          padding: 14,
          fontSize: 13,
          color: '#94a3b8',
          lineHeight: 1.6,
        }}
      >
        <div style={{ fontWeight: 700, color: '#f8fafc', marginBottom: 4, display: 'flex', alignItems: 'center', gap: 6 }}>
          <AlertTriangle size={16} color="#f59e0b" /> Bazani xavfsiz ko'chirish tartibi:
        </div>
        <ol style={{ margin: 0, paddingLeft: 20 }}>
          <li>Hozirgi ishlab turgan holatda <strong>"1. Hozirgi Bazani To'liq Nusxalash"</strong> tugmasini bosing va faylni saqlang.</li>
          <li><code>src/firebase/config.ts</code> fayliga yangi Firebase kalitlaringizni kiriting.</li>
          <li>Ushbu bo'limga qaytib, yuklab olgan .json faylingizni tanlang va <strong>"2. Yangi Bazaga To'liq Tiklash"</strong> tugmasini bosing.</li>
          <li>Barcha do'konlar, menyular va rasmlar yangi bazangizda avvalgidek nuqsonsiz ishlay boshlaydi!</li>
        </ol>
      </div>
    </div>
  );
};

export default DatabaseMigrationCard;
