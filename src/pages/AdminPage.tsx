import React, { useState, useEffect, useRef, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  LayoutDashboard, Package, Users, LogOut, Plus, Trash2,
  Upload, ImageIcon, Save, X, Shield, MapPin, Store,
  ShoppingBag, RefreshCw, FileText, MessageSquare, ShoppingBasket,
  PanelLeftClose, PanelLeftOpen, Edit3, Eye, FolderPlus, Tag, Megaphone, ExternalLink,
  Search, ArrowUpDown, ArrowUp, ArrowDown,
  Settings, Key, Phone, UserCheck, Lock, ShieldCheck, CheckCircle2, EyeOff, AlertCircle,
  UserPlus, ToggleLeft, ToggleRight, ShieldAlert, User, FileSpreadsheet, Truck, Send, Loader2, Database, Archive,
  Clock, Calendar, CalendarDays, Copy, CreditCard, Compass, Map as MapIcon,
  Wallet, Percent, BadgePercent, TrendingUp, BarChart3, CircleDollarSign, Receipt, Coins, Calculator, Check, FileDown, Star, ArrowLeftRight, FolderArchive
} from 'lucide-react';
import { exportProductsPackage, ProductExportMode } from '../utils/productExport';
import ExcelImportModal from '../components/ExcelImportModal';
import DatabaseMigrationCard from '../components/DatabaseMigrationCard';
import { SystemPurgeCard } from '../components/SystemPurgeCard';
import RatingDetailModal from '../components/RatingDetailModal';
import ServiceSystemMap from '../components/ServiceSystemMap';
import { FinanceReportsSection } from '../components/FinanceReportsSection';
import { KirimChiqimSection } from '../components/KirimChiqimSection';
import { MonitoringSection } from '../components/MonitoringSection';
import { UzunshopLogo } from '../components/UzunshopLogo';
import { logoutUser, loginUser } from '../firebase/auth';
import {
  addProduct, getProducts, getProductsByStore, getProductsPaginated, deleteProduct, deleteAllProductsByStore, updateProduct, subscribePendingPriceProducts,
  addCourierUser, getCourierUsers, deleteCourierUser, updateCourierUser, checkCourierUsernameExists,
  addStore, getStores, deleteStore, updateStore, checkStoreLoginExists, getOrders, getRecentOrders, subscribeRecentOrders, subscribeAdminWeeklyOrders, subscribeAllOrders, subscribeStores,
  addCategory, getCategories, deleteCategory,
  updateOrderStatus, subscribeToChats, markChatRead, sendMessage, clearChatMessages, updateOrderReceipt, subscribeToMessages,
  getAdminSettings, updateAdminSettings,
  getSubAdmins, addSubAdmin, updateSubAdmin, deleteSubAdmin,
  getUserProfiles, deleteUserProfile, updateUserProfile, toggleBlockUserProfile, resolvePasswordReset, isPhoneRegistered,
  syncAndCleanupUserProfiles,
  subscribeToBanners, addBanner, updateBanner, deleteBanner, saveBannerWithReorder, deleteBannerWithReorder
} from '../firebase/firestore';
import { uploadProductImage, uploadBannerImage, uploadChatImage } from '../firebase/storage';
import { Product, CourierUser, Store as StoreType, Order, Chat, Message, Category, AdminSettings, SubAdmin, SubAdminPermissions, UserProfile, BannerItem, TransportType, TRANSPORT_TYPES } from '../types';
import { TRANSPORT_OPTIONS, getTransportEmoji, getTransportLabel, getTransportIcon } from '../utils/transportUtils';
import { formatUzPhone } from '../utils/validators';
import { formatHoursString } from '../components/StoresSection';
import {
  formatOrderId,
  isStoreUsingStandardMin,
  isStoreUsingStandardMax,
  getEffectiveMinOrderAmount,
  getEffectiveMaxOrderAmount
} from '../utils/orderUtils';
import { playOrderNotificationSound } from '../utils/audioAlert';
import { sendOrderSystemNotification } from '../utils/notificationHelper';
import toast from 'react-hot-toast';

export { formatUzPhone };

type AdminTab = 'dashboard' | 'monitoring' | 'customers' | 'banners' | 'products' | 'users' | 'stores' | 'delivery' | 'kirim_chiqim' | 'service_system' | 'orders' | 'receipts' | 'chats' | 'ratings' | 'settings';
type OrderTimeRange = 'today' | '7days' | '30days' | 'all';

/* AddCategoryModal for adding new category linked to a store */
const AddCategoryModal: React.FC<{
  isOpen: boolean;
  stores: StoreType[];
  onClose: () => void;
  onSuccess: () => void;
}> = ({ isOpen, stores, onClose, onSuccess }) => {
  const [storeId, setStoreId] = useState('');
  const [categoryName, setCategoryName] = useState('');
  const [listName, setListName] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (isOpen && stores.length > 0 && !storeId) {
      setStoreId(stores[0].id || '');
    }
  }, [isOpen, stores, storeId]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!storeId) {
      toast.error("Iltimos, do'konni tanlang!");
      return;
    }
    if (!categoryName.trim()) {
      toast.error("Kategoriya nomini kiriting!");
      return;
    }

    setLoading(true);
    try {
      await addCategory({
        storeId,
        name: categoryName.trim(),
        listName: listName.trim() || categoryName.trim()
      });
      toast.success("Kategoriya muvaffaqiyatli qo'shildi! ✅");
      setCategoryName('');
      setListName('');
      onSuccess();
      onClose();
    } catch (err) {
      console.error(err);
      toast.error("Kategoriya qo'shishda xato yuz berdi");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="modal-overlay" style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.85)', zIndex: 2000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16 }}>
      <div className="modal" style={{ width: '100%', maxWidth: 480, background: '#0b1120', border: '1px solid #0ea5e9', borderRadius: 16, padding: 24, color: '#f8fafc', boxShadow: '0 25px 50px rgba(0,0,0,0.9)' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16, borderBottom: '1px solid #1e293b', paddingBottom: 12 }}>
          <h3 style={{ fontWeight: 800, fontSize: 18, color: '#38bdf8', display: 'flex', alignItems: 'center', gap: 8, margin: 0 }}>
            <FolderPlus size={20} /> Yangi Kategoriya Qo'shish
          </h3>
          <button onClick={onClose} style={{ background: 'none', border: 'none', color: '#94a3b8', cursor: 'pointer', padding: 4 }}><X size={20}/></button>
        </div>

        <form onSubmit={handleSubmit}>
          {/* 1. Do'kon tanlang */}
          <div className="form-group" style={{ marginBottom: 16 }}>
            <label className="form-label" style={{ fontWeight: 600, color: '#f1f5f9' }}>1. Do'kon tanlang *</label>
            {stores.length === 0 ? (
              <div style={{ fontSize: 13, color: '#f87171' }}>⚠️ Avval do'kon qo'shishingiz kerak</div>
            ) : (
              <select
                className="form-select"
                value={storeId}
                onChange={e => setStoreId(e.target.value)}
                required
                style={{ background: '#1e293b', color: '#fff', border: '1px solid #334155' }}
              >
                {stores.map(s => (
                  <option key={s.id} value={s.id}>
                    🏪 {s.name}
                  </option>
                ))}
              </select>
            )}
          </div>

          {/* 2. Kategoriya nomi */}
          <div className="form-group" style={{ marginBottom: 16 }}>
            <label className="form-label" style={{ fontWeight: 600, color: '#f1f5f9' }}>2. Kategoriya nomi *</label>
            <input
              type="text"
              className="form-input"
              placeholder="Masalan: Milliy taomlar, Fast Food, Ichimliklar"
              value={categoryName}
              onChange={e => setCategoryName(e.target.value)}
              required
            />
          </div>

          {/* 3. listdagi nomi */}
          <div className="form-group" style={{ marginBottom: 20 }}>
            <label className="form-label" style={{ fontWeight: 600, color: '#f1f5f9' }}>3. Listdagi nomi</label>
            <input
              type="text"
              className="form-input"
              placeholder="Masalan: Issiq taomlar va Sho'rvalar"
              value={listName}
              onChange={e => setListName(e.target.value)}
            />
            <div style={{ fontSize: 11, color: '#94a3b8', marginTop: 4 }}>Bo'sh qoldirilsa, kategoriya nomi ishlatiladi</div>
          </div>

          <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end', borderTop: '1px solid #1e293b', paddingTop: 14 }}>
            <button type="button" className="btn btn-ghost" onClick={onClose} disabled={loading}>
              Bekor qilish
            </button>
            <button type="submit" className={`btn btn-primary ${loading ? 'btn-loading' : ''}`} disabled={loading || stores.length === 0} style={{ background: '#0ea5e9', borderColor: '#0ea5e9' }}>
              {loading ? <span className="spinner"/> : <Plus size={16}/>}
              {loading ? 'Saqlanmoqda...' : 'Kategoriyani Saqlash'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

/* SubAdminModal for adding and editing Sub-Admins with permissions */
const SubAdminModal: React.FC<{
  isOpen: boolean;
  subAdminToEdit: SubAdmin | null;
  onClose: () => void;
  onSuccess: () => void;
}> = ({ isOpen, subAdminToEdit, onClose, onSuccess }) => {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('+998 ');
  const [showPass, setShowPass] = useState(false);
  const [loading, setLoading] = useState(false);

  const [permissions, setPermissions] = useState<SubAdminPermissions>({
    addStore: true,
    addProduct: true,
    manageOrders: true,
    manageUsers: false,
    manageReceipts: true,
    manageChats: true,
    viewRatings: true,
    manageSettings: false,
  });

  useEffect(() => {
    if (subAdminToEdit) {
      setUsername(subAdminToEdit.username || '');
      setPassword(subAdminToEdit.password || '');
      setName(subAdminToEdit.name || '');
      setPhone(subAdminToEdit.phone || '+998 ');
      setPermissions(subAdminToEdit.permissions || {
        addStore: true,
        addProduct: true,
        manageOrders: true,
        manageUsers: false,
        manageReceipts: true,
        manageChats: true,
        viewRatings: true,
        manageSettings: false,
      });
    } else {
      setUsername('');
      setPassword('');
      setName('');
      setPhone('+998 ');
      setPermissions({
        addStore: true,
        addProduct: true,
        manageOrders: true,
        manageUsers: false,
        manageReceipts: true,
        manageChats: true,
        viewRatings: true,
        manageSettings: false,
      });
    }
  }, [subAdminToEdit, isOpen]);

  if (!isOpen) return null;

  const togglePermission = (key: keyof SubAdminPermissions) => {
    setPermissions(prev => ({
      ...prev,
      [key]: !prev[key]
    }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!username.trim()) {
      toast.error("Login kiritilishi shart!");
      return;
    }
    if (!password.trim()) {
      toast.error("Parol kiritilishi shart!");
      return;
    }
    if (!name.trim()) {
      toast.error("Ism kiritilishi shart!");
      return;
    }

    setLoading(true);
    try {
      if (subAdminToEdit && subAdminToEdit.id) {
        await updateSubAdmin(subAdminToEdit.id, {
          username: username.trim(),
          password: password.trim(),
          name: name.trim(),
          phone: phone.trim(),
          permissions,
        });
        toast.success("Yordamchi admin ma'lumotlari yangilandi! ✅");
      } else {
        await addSubAdmin({
          username: username.trim(),
          password: password.trim(),
          name: name.trim(),
          phone: phone.trim(),
          permissions,
        });
        toast.success("Yangi yordamchi admin qo'shildi! 🎉");
      }
      onSuccess();
      onClose();
    } catch (err) {
      console.error(err);
      toast.error("Saqlashda xatolik yuz berdi");
    } finally {
      setLoading(false);
    }
  };

  const permissionItems: { key: keyof SubAdminPermissions; label: string; desc: string }[] = [
    { key: 'addStore', label: "Do'kon qo'shish / tahrirlash", desc: "Do'konlarni yaratish va o'chirish huquqi" },
    { key: 'addProduct', label: "Mahsulot qo'shish / tahrirlash", desc: "Katalogga mahsulotlar kiritish va o'chirish" },
    { key: 'manageOrders', label: "Buyurtmalarni boshqarish", desc: "Buyurtmalar holatini o'zgartirish" },
    { key: 'manageUsers', label: "Kuryerlarni boshqarish", desc: "Kuryerlarni qo'shish va o'chirish" },
    { key: 'manageReceipts', label: "Cheklarni tasdiqlash", desc: "To'lov cheklarini tekshirish va tasdiqlash" },
    { key: 'manageChats', label: "Chatlarni boshqarish (Support)", desc: "Mijozlar bilan support chatda yozishish" },
    { key: 'viewRatings', label: "Sifat nazoratini ko'rish", desc: "Foydalanuvchilar qoldirgan baholarni ko'rish" },
    { key: 'manageSettings', label: "Sozlamalarga kirish", desc: "Tizim va boshqa yordamchi adminlarni boshqarish" },
    { key: 'manageBanners', label: "Reklama va Aksiyalarni boshqarish", desc: "Bosh sahifa panaramalari va reklamalarni tahrirlash" },
    { key: 'manageServiceSystem', label: "Servis tizimi va Xarita chegarasi", desc: "Xizmat ko'rsatish xaritasi va maydon chegarasini chizish/boshqarish" },
    { key: 'manageKirimChiqim', label: "Kirim/Chiqim hisob-kitobi", desc: "Kunlik do'konlardan pul olish va hisob-kitobni tasdiqlash" },
  ];

  return (
    <div className="modal-overlay" style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.85)', zIndex: 2100, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16 }}>
      <div className="modal" style={{ width: '100%', maxWidth: 580, background: '#0b1120', border: '1px solid #0ea5e9', borderRadius: 16, padding: 24, color: '#f8fafc', boxShadow: '0 25px 50px rgba(0,0,0,0.9)', maxHeight: '90vh', overflowY: 'auto' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16, borderBottom: '1px solid #1e293b', paddingBottom: 12 }}>
          <h3 style={{ fontWeight: 800, fontSize: 18, color: '#38bdf8', display: 'flex', alignItems: 'center', gap: 8, margin: 0 }}>
            <UserPlus size={20} /> {subAdminToEdit ? "Yordamchi adminni tahrirlash" : "Yangi Yordamchi Admin Qo'shish"}
          </h3>
          <button onClick={onClose} style={{ background: 'none', border: 'none', color: '#94a3b8', cursor: 'pointer', padding: 4 }}><X size={20}/></button>
        </div>

        <form onSubmit={handleSubmit}>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14 }}>
            {/* 1. Login */}
            <div className="form-group">
              <label className="form-label" style={{ fontWeight: 600, color: '#f1f5f9' }}>1. Login *</label>
              <input
                type="text"
                className="form-input"
                placeholder="Masalan: admin2"
                value={username}
                onChange={e => setUsername(e.target.value)}
                required
                style={{ background: '#1e293b', color: '#38bdf8', fontWeight: 700, borderColor: '#334155' }}
              />
            </div>

            {/* 2. Parol */}
            <div className="form-group">
              <label className="form-label" style={{ fontWeight: 600, color: '#f1f5f9' }}>2. Parol *</label>
              <div style={{ position: 'relative' }}>
                <input
                  type={showPass ? 'text' : 'password'}
                  className="form-input"
                  placeholder="Parol kiriting"
                  value={password}
                  onChange={e => setPassword(e.target.value)}
                  required
                  style={{ background: '#1e293b', color: '#fff', paddingRight: 36, borderColor: '#334155' }}
                />
                <button
                  type="button"
                  onClick={() => setShowPass(!showPass)}
                  style={{ position: 'absolute', right: 8, top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', color: '#94a3b8', cursor: 'pointer' }}
                >
                  {showPass ? <EyeOff size={16}/> : <Eye size={16}/>}
                </button>
              </div>
            </div>

            {/* 3. Ism */}
            <div className="form-group">
              <label className="form-label" style={{ fontWeight: 600, color: '#f1f5f9' }}>3. Ism *</label>
              <input
                type="text"
                className="form-input"
                placeholder="Masalan: Jasur Aliyev"
                value={name}
                onChange={e => setName(e.target.value)}
                required
                style={{ background: '#1e293b', color: '#fff', borderColor: '#334155' }}
              />
            </div>

            {/* 4. Tel */}
            <div className="form-group">
              <label className="form-label" style={{ fontWeight: 600, color: '#f1f5f9' }}>4. Tel raqami</label>
              <input
                type="text"
                className="form-input"
                placeholder="+998 90 123 45 67"
                value={phone}
                onChange={e => setPhone(e.target.value)}
                style={{ background: '#1e293b', color: '#fff', borderColor: '#334155' }}
              />
            </div>
          </div>

          {/* 5. Ruxsatlar */}
          <div style={{ marginTop: 20, borderTop: '1px solid #1e293b', paddingTop: 16 }}>
            <label className="form-label" style={{ fontWeight: 700, color: '#38bdf8', fontSize: 14, display: 'flex', alignItems: 'center', gap: 6, marginBottom: 12 }}>
              <ShieldCheck size={18} /> 5. Ruxsatlar (Permissions)
            </label>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {permissionItems.map(item => {
                const active = permissions[item.key];
                return (
                  <div
                    key={item.key}
                    onClick={() => togglePermission(item.key)}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      padding: '10px 14px',
                      background: active ? 'rgba(14, 165, 233, 0.12)' : '#1e293b',
                      border: `1px solid ${active ? '#0ea5e9' : '#334155'}`,
                      borderRadius: 10,
                      cursor: 'pointer',
                      transition: 'all 0.2s'
                    }}
                  >
                    <div>
                      <div style={{ fontWeight: 700, fontSize: 13, color: active ? '#f8fafc' : '#cbd5e1' }}>
                        {item.label}
                      </div>
                      <div style={{ fontSize: 11, color: '#94a3b8', marginTop: 2 }}>
                        {item.desc}
                      </div>
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 700, fontSize: 12, color: active ? '#22c55e' : '#64748b' }}>
                      <span>{active ? 'ON' : 'OFF'}</span>
                      {active ? <ToggleRight size={26} color="#22c55e" /> : <ToggleLeft size={26} color="#64748b" />}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end', borderTop: '1px solid #1e293b', paddingTop: 16, marginTop: 20 }}>
            <button type="button" className="btn btn-ghost" onClick={onClose} disabled={loading}>
              Bekor qilish
            </button>
            <button type="submit" className={`btn btn-primary ${loading ? 'btn-loading' : ''}`} disabled={loading} style={{ background: '#0ea5e9', borderColor: '#0ea5e9' }}>
              {loading ? <span className="spinner"/> : <Save size={16}/>}
              {loading ? 'Saqlanmoqda...' : 'Saqlash'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

/* ProductDetailModal for displaying product info, editing, and deleting */
const ProductDetailModal: React.FC<{
  isOpen: boolean;
  product: Product | null;
  productIndex: number;
  stores: StoreType[];
  categories: Category[];
  onClose: () => void;
  onRefresh: () => void;
}> = ({ isOpen, product, productIndex, stores, categories, onClose, onRefresh }) => {
  const [isEditing, setIsEditing] = useState(false);
  const [showConfirmDelete, setShowConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [saving, setSaving] = useState(false);

  // Edit form state
  const [storeId, setStoreId] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [price, setPrice] = useState('');
  const [isAvailable, setIsAvailable] = useState<boolean>(true);
  const [comment, setComment] = useState('');
  const [imageFileName, setImageFileName] = useState('');
  const [newImage, setNewImage] = useState<File | null>(null);
  const [newImagePreview, setNewImagePreview] = useState('');
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (product) {
      setStoreId(product.storeId || '');
      setCategoryId(product.categoryId || '');
      setCode(product.productCode || '');
      setName(product.name || '');
      setIsAvailable(product.isAvailable !== false);
      if (product.price) {
        const pNum = typeof product.price === 'number' ? product.price : parseInt(product.price.toString().replace(/\D/g, ''), 10) || 0;
        setPrice(pNum ? pNum.toLocaleString('ru-RU').replace(/,/g, ' ') : '');
      } else {
        setPrice('');
      }
      setComment(product.comment || product.description || '');
      setImageFileName(product.imageFileName || '');
      setIsEditing(false);
      setShowConfirmDelete(false);
      setNewImage(null);
      setNewImagePreview('');
    }
  }, [product, isOpen]);

  if (!isOpen || !product) return null;

  const store = stores.find(s => s.id === (isEditing ? storeId : product.storeId));

  const handleDelete = async () => {
    if (!product.id) return;
    setDeleting(true);
    try {
      await deleteProduct(product.id);
      toast.success("Mahsulot muvaffaqiyatli o'chirildi! ✅");
      onRefresh();
      onClose();
    } catch (err) {
      console.error(err);
      toast.error("Mahsulotni o'chirishda xatolik yuz berdi");
    } finally {
      setDeleting(false);
    }
  };

  const formatPriceInput = (val: string) => {
    const digits = val.replace(/\D/g, '');
    if (!digits) return '';
    const num = parseInt(digits, 10);
    return num.toLocaleString('ru-RU').replace(/,/g, ' ');
  };

  const handleImageChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > 5 * 1024 * 1024) {
      toast.error('⚠️ Rasm hajmi 5MB dan oshmasligi kerak!');
      if (fileInputRef.current) fileInputRef.current.value = '';
      return;
    }

    if (!imageFileName) {
      setImageFileName(file.name);
    }

    setNewImage(file);
    const reader = new FileReader();
    reader.onload = (ev) => {
      setNewImagePreview(ev.target?.result as string);
    };
    reader.readAsDataURL(file);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!product.id) return;
    if (!code || code.length !== 5) {
      toast.error("ID raqami 5 xonali raqam bo'lishi kerak!");
      return;
    }
    if (!name.trim()) {
      toast.error("Mahsulot nomini kiriting!");
      return;
    }

    const numericPrice = parseInt(price.replace(/\D/g, ''), 10) || 0;
    if (numericPrice <= 0) {
      toast.error("Narxi musbat son bo'lishi kerak!");
      return;
    }

    setSaving(true);
    try {
      let imageUrl = product.imageUrl || '';
      if (newImage) {
        imageUrl = await uploadProductImage(newImage);
      }

      const selectedCat = categories.find(c => c.id === categoryId);

      await updateProduct(product.id, {
        storeId: storeId || undefined,
        categoryId: categoryId || undefined,
        categoryName: selectedCat ? selectedCat.name : undefined,
        productCode: code,
        name: name.trim(),
        price: numericPrice,
        isAvailable,
        comment: comment.trim() || undefined,
        description: comment.trim() || product.description,
        imageFileName: imageFileName.trim() || undefined,
        imageUrl,
      });

      toast.success("Mahsulot ma'lumotlari yangilandi! ✅");
      onRefresh();
      setIsEditing(false);
      onClose();
    } catch (err) {
      console.error(err);
      toast.error("Mahsulotni saqlashda xato yuz berdi");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="modal-overlay" style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.85)', zIndex: 2000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16 }}>
      <div className="modal" style={{ width: '100%', maxWidth: 580, background: '#0b1120', border: '1px solid #0ea5e9', borderRadius: 16, padding: 24, color: '#f8fafc', boxShadow: '0 25px 50px rgba(0,0,0,0.9)', maxHeight: '90vh', overflowY: 'auto' }}>
        
        {/* Header */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16, borderBottom: '1px solid #1e293b', paddingBottom: 12 }}>
          <h3 style={{ fontWeight: 800, fontSize: 18, color: '#38bdf8', display: 'flex', alignItems: 'center', gap: 8, margin: 0 }}>
            <Package size={20} /> {isEditing ? "Mahsulotni tahrirlash (EDIT)" : "Mahsulot haqida ma'lumot"}
          </h3>
          <button onClick={onClose} style={{ background: 'none', border: 'none', color: '#94a3b8', cursor: 'pointer', padding: 4 }}><X size={20}/></button>
        </div>

        {/* Delete Confirmation State */}
        {showConfirmDelete ? (
          <div style={{ background: 'rgba(239, 68, 68, 0.1)', border: '1px solid #ef4444', borderRadius: 12, padding: 20, textAlign: 'center', margin: '12px 0' }}>
            <Trash2 size={36} style={{ color: '#ef4444', margin: '0 auto 12px' }} />
            <h4 style={{ color: '#f8fafc', fontWeight: 700, fontSize: 16, marginBottom: 8 }}>
              Mahsulotni o'chirishni tasdiqlaysizmi?
            </h4>
            <p style={{ color: '#cbd5e1', fontSize: 14, marginBottom: 20 }}>
              Haqiqatan ham <strong>"{product.name}"</strong> (ID: {product.productCode || '—'}) mahsulotini o'chirmoqchimisiz?
            </p>
            <div style={{ display: 'flex', gap: 12, justifyContent: 'center' }}>
              <button
                type="button"
                className="btn btn-ghost"
                onClick={() => setShowConfirmDelete(false)}
                disabled={deleting}
              >
                Yo'q, Bekor qilish
              </button>
              <button
                type="button"
                className="btn btn-danger"
                onClick={handleDelete}
                disabled={deleting}
                style={{ background: '#ef4444', borderColor: '#ef4444' }}
              >
                {deleting ? <span className="spinner"/> : <Trash2 size={16}/>}
                {deleting ? 'O\'chirilmoqda...' : 'Ha, O\'chirish'}
              </button>
            </div>
          </div>
        ) : isEditing ? (
          /* EDIT FORM */
          <form onSubmit={handleSave}>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
              {/* Do'kon */}
              <div className="form-group">
                <label className="form-label" style={{ fontWeight: 600 }}>1. Do'kon tanlang *</label>
                <select
                  className="form-select"
                  value={storeId}
                  onChange={e => {
                    setStoreId(e.target.value);
                    setCategoryId('');
                  }}
                  required
                >
                  <option value="">Do'konni tanlang</option>
                  {stores.map(s => (
                    <option key={s.id} value={s.id}>🏪 {s.name}</option>
                  ))}
                </select>
              </div>

              {/* Kategoriya */}
              <div className="form-group">
                <label className="form-label" style={{ fontWeight: 600 }}>2. Kategoriya tanlang</label>
                <select
                  className="form-select"
                  value={categoryId}
                  onChange={e => setCategoryId(e.target.value)}
                >
                  <option value="">Kategoriya tanlanmagan</option>
                  {categories
                    .filter(c => !storeId || c.storeId === storeId)
                    .map(c => (
                      <option key={c.id} value={c.id}>📁 {c.name}</option>
                    ))}
                </select>
              </div>

              {/* ID */}
              <div className="form-group">
                <label className="form-label" style={{ fontWeight: 600 }}>3. ID raqami (5 xonali) *</label>
                <input
                  type="text"
                  className="form-input"
                  maxLength={5}
                  value={code}
                  onChange={e => setCode(e.target.value.replace(/\D/g, '').slice(0, 5))}
                  placeholder="-----"
                  style={{ fontFamily: 'monospace', letterSpacing: '2px', fontWeight: 700 }}
                  required
                />
              </div>

              {/* Nomi */}
              <div className="form-group">
                <label className="form-label" style={{ fontWeight: 600 }}>4. Nomi (max 128) *</label>
                <input
                  type="text"
                  className="form-input"
                  maxLength={128}
                  value={name}
                  onChange={e => setName(e.target.value)}
                  required
                />
              </div>

              {/* Narxi */}
              <div className="form-group" style={{ gridColumn: 'span 2' }}>
                <label className="form-label" style={{ fontWeight: 600 }}>5. Narxi (...so'm) *</label>
                <div style={{ position: 'relative' }}>
                  <input
                    type="text"
                    className="form-input"
                    value={price}
                    onChange={e => setPrice(formatPriceInput(e.target.value))}
                    placeholder="_"
                    style={{ paddingRight: 65, fontWeight: 700 }}
                    required
                  />
                  <span style={{ position: 'absolute', right: 12, top: '50%', transform: 'translateY(-50%)', color: '#0ea5e9', fontWeight: 700 }}>
                    so'm
                  </span>
                </div>
              </div>

              {/* Izoh */}
              <div className="form-group" style={{ gridColumn: 'span 2' }}>
                <label className="form-label" style={{ fontWeight: 600 }}>6. Izoh</label>
                <textarea
                  className="form-textarea"
                  rows={2}
                  value={comment}
                  onChange={e => setComment(e.target.value)}
                />
              </div>

              {/* Rasm fayl nomi */}
              <div className="form-group" style={{ gridColumn: 'span 2' }}>
                <label className="form-label" style={{ fontWeight: 600 }}>7. Rasm fayl nomi</label>
                <input
                  type="text"
                  className="form-input"
                  value={imageFileName}
                  onChange={e => setImageFileName(e.target.value)}
                />
              </div>

              {/* Rasm upload */}
              <div className="form-group" style={{ gridColumn: 'span 2' }}>
                <label className="form-label" style={{ fontWeight: 600 }}>8. Yangi rasm yuklash (1:1)</label>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleImageChange}
                  className="form-input"
                />
                {(newImagePreview || product.imageUrl) && (
                  <div style={{ marginTop: 10, textAlign: 'center' }}>
                    <img
                      src={newImagePreview || product.imageUrl}
                      alt="Preview"
                      style={{ width: 90, height: 90, objectFit: 'cover', borderRadius: 8, border: '1px solid #0ea5e9' }}
                    />
                  </div>
                )}
              </div>

              {/* Mavjudligi */}
              <div className="form-group" style={{ gridColumn: 'span 2' }}>
                <label className="form-label" style={{ fontWeight: 600 }}>9. Mavjudligi (Sotuvda holati) *</label>
                <select
                  className="form-select"
                  value={isAvailable ? 'true' : 'false'}
                  onChange={e => setIsAvailable(e.target.value === 'true')}
                  style={{
                    fontWeight: 700,
                    color: isAvailable ? '#4ade80' : '#f87171',
                    background: isAvailable ? 'rgba(34, 197, 94, 0.12)' : 'rgba(239, 68, 68, 0.12)',
                    borderColor: isAvailable ? 'rgba(34, 197, 94, 0.4)' : 'rgba(239, 68, 68, 0.4)'
                  }}
                >
                  <option value="true" style={{ background: '#0f172a', color: '#4ade80' }}>1 - Mavjud ✅ (Savatga qo'shish mumkin)</option>
                  <option value="false" style={{ background: '#0f172a', color: '#f87171' }}>0 - Tugagan 🔴 (Tugagan / Sotuvda yo'q)</option>
                </select>
              </div>
            </div>

            <div style={{ display: 'flex', gap: 12, justifyContent: 'flex-end', marginTop: 20, borderTop: '1px solid #1e293b', paddingTop: 14 }}>
              <button type="button" className="btn btn-ghost" onClick={() => setIsEditing(false)} disabled={saving}>
                Bekor qilish
              </button>
              <button type="submit" className={`btn btn-primary ${saving ? 'btn-loading' : ''}`} disabled={saving} style={{ background: '#0ea5e9', borderColor: '#0ea5e9' }}>
                {saving ? <span className="spinner"/> : <Save size={16}/>}
                {saving ? 'Saqlanmoqda...' : 'O\'zgarishlarni Saqlash'}
              </button>
            </div>
          </form>
        ) : (
          /* VIEWING DETAILS MODE */
          <div>
            {/* Image & Basic Details */}
            <div style={{ display: 'flex', gap: 20, marginBottom: 20, alignItems: 'flex-start' }}>
              <div style={{ width: 110, height: 110, flexShrink: 0, borderRadius: 12, overflow: 'hidden', border: '1px solid #334155', background: '#1e293b', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                {product.imageUrl ? (
                  <img src={product.imageUrl} alt={product.name} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                ) : (
                  <ImageIcon size={40} style={{ color: '#64748b' }} />
                )}
              </div>

              <div style={{ flex: 1 }}>
                <div style={{ fontSize: 12, color: '#38bdf8', fontWeight: 700, fontFamily: 'monospace', marginBottom: 4 }}>
                  #{productIndex} • ID: {product.productCode || '—'}
                </div>
                <h2 style={{ fontSize: 20, fontWeight: 800, color: '#f8fafc', margin: '0 0 8px 0' }}>
                  {product.name}
                </h2>
                <div style={{ fontSize: 18, fontWeight: 800, color: '#0ea5e9' }}>
                  {product.price ? `${Number(product.price).toLocaleString('ru-RU')} so'm` : '—'}
                </div>
              </div>
            </div>

            {/* Grid of details */}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, background: '#1e293b', padding: 16, borderRadius: 12, marginBottom: 20 }}>
              <div>
                <div style={{ fontSize: 11, color: '#94a3b8', textTransform: 'uppercase', fontWeight: 600 }}>Tartib raqami (#)</div>
                <div style={{ fontSize: 14, fontWeight: 700, color: '#f1f5f9', marginTop: 2 }}>#{productIndex}</div>
              </div>
              <div>
                <div style={{ fontSize: 11, color: '#94a3b8', textTransform: 'uppercase', fontWeight: 600 }}>ID Raqami</div>
                <div style={{ fontSize: 14, fontWeight: 700, color: '#38bdf8', fontFamily: 'monospace', marginTop: 2 }}>{product.productCode || '—'}</div>
              </div>
              <div>
                <div style={{ fontSize: 11, color: '#94a3b8', textTransform: 'uppercase', fontWeight: 600 }}>Do'kon</div>
                <div style={{ fontSize: 14, fontWeight: 600, color: '#f1f5f9', marginTop: 2 }}>🏪 {store?.name || '—'}</div>
              </div>
              <div>
                <div style={{ fontSize: 11, color: '#94a3b8', textTransform: 'uppercase', fontWeight: 600 }}>Kategoriya</div>
                <div style={{ fontSize: 14, fontWeight: 600, color: '#a855f7', marginTop: 2 }}>
                  📁 {product.categoryName || '—'} <span style={{ fontSize: 12, color: '#38bdf8', fontFamily: 'monospace', fontWeight: 700, marginLeft: 4 }}>(ID: #{product.productCode || '—'})</span>
                </div>
              </div>
              <div>
                <div style={{ fontSize: 11, color: '#94a3b8', textTransform: 'uppercase', fontWeight: 600 }}>Rasm fayl nomi</div>
                <div style={{ fontSize: 13, fontWeight: 600, color: '#cbd5e1', fontFamily: 'monospace', marginTop: 2 }}>{product.imageFileName || '—'}</div>
              </div>
              <div>
                <div style={{ fontSize: 11, color: '#94a3b8', textTransform: 'uppercase', fontWeight: 600 }}>Narxi</div>
                <div style={{ fontSize: 14, fontWeight: 700, color: '#0ea5e9', marginTop: 2 }}>{product.price ? `${Number(product.price).toLocaleString('ru-RU')} so'm` : '—'}</div>
              </div>
              <div style={{ gridColumn: 'span 2' }}>
                <div style={{ fontSize: 11, color: '#94a3b8', textTransform: 'uppercase', fontWeight: 600 }}>Mavjudligi (Sotuvda holati)</div>
                <div style={{ marginTop: 4 }}>
                  {product.isAvailable !== false ? (
                    <span style={{ fontSize: 12, fontWeight: 800, color: '#4ade80', background: 'rgba(34,197,94,0.15)', border: '1px solid rgba(34,197,94,0.4)', padding: '4px 12px', borderRadius: 12, display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                      1 - Mavjud ✅ (Savatga qo'shish mumkin)
                    </span>
                  ) : (
                    <span style={{ fontSize: 12, fontWeight: 800, color: '#f87171', background: 'rgba(239,68,68,0.15)', border: '1px solid rgba(239,68,68,0.4)', padding: '4px 12px', borderRadius: 12, display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                      0 - Tugagan 🔴 (Savatga qo'shib bo'lmaydi)
                    </span>
                  )}
                </div>
              </div>
              <div style={{ gridColumn: 'span 2' }}>
                <div style={{ fontSize: 11, color: '#94a3b8', textTransform: 'uppercase', fontWeight: 600 }}>Izoh</div>
                <div style={{ fontSize: 13, color: '#cbd5e1', marginTop: 4, whiteSpace: 'pre-wrap' }}>{product.comment || product.description || '—'}</div>
              </div>

              {/* Pending Edit Signal & Approval for Admin */}
              {product.pendingEdit && (
                <div style={{
                  gridColumn: 'span 2',
                  background: 'rgba(239, 68, 68, 0.15)',
                  border: '2px solid #ef4444',
                  borderRadius: 12,
                  padding: 14,
                  marginTop: 6,
                  boxShadow: '0 0 14px rgba(239, 68, 68, 0.35)'
                }}>
                  <div style={{ fontSize: 13, fontWeight: 800, color: '#fca5a5', marginBottom: 6, display: 'flex', alignItems: 'center', gap: 6 }}>
                    🔴 Do'kon egasidan narx o'zgartirish so'rovi:
                  </div>
                  <div style={{ fontSize: 13, color: '#f1f5f9', marginBottom: 12 }}>
                    Amaldagi narx: <span style={{ textDecoration: 'line-through', color: '#94a3b8' }}>{product.price?.toLocaleString()} so'm</span> &rarr; So'ralgan yangi narx: <strong style={{ color: '#4ade80', fontSize: 15 }}>{product.pendingEdit.price !== undefined ? `${product.pendingEdit.price.toLocaleString()} so'm` : '—'}</strong>
                  </div>
                  <div style={{ display: 'flex', gap: 10 }}>
                    <button
                      type="button"
                      onClick={async () => {
                        if (!product.id) return;
                        await updateProduct(product.id, {
                          price: product.pendingEdit?.price ?? product.price,
                          pendingEdit: null
                        });
                        toast.success(`"${product.name}" yangi narxi tasdiqlandi! ✅`);
                        onRefresh();
                        onClose();
                      }}
                      style={{ background: '#22c55e', color: '#fff', border: 'none', borderRadius: 8, padding: '8px 18px', fontSize: 13, fontWeight: 800, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 6 }}
                    >
                      <Check size={16} /> OK (Tasdiqlash)
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        if (!product.id) return;
                        await updateProduct(product.id, { pendingEdit: null });
                        toast.success("Narx so'rovi rad etildi");
                        onRefresh();
                        onClose();
                      }}
                      style={{ background: '#64748b', color: '#fff', border: 'none', borderRadius: 8, padding: '8px 14px', fontSize: 13, fontWeight: 700, cursor: 'pointer' }}
                    >
                      Rad etish
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Action Buttons: EDIT & DEL */}
            <div style={{ display: 'flex', gap: 12, justifyContent: 'flex-end', borderTop: '1px solid #1e293b', paddingTop: 16 }}>
              <button
                type="button"
                className="btn btn-ghost"
                onClick={onClose}
              >
                Yopish
              </button>
              <button
                type="button"
                className="btn btn-outline"
                style={{ color: '#0ea5e9', borderColor: '#0ea5e9' }}
                onClick={() => setIsEditing(true)}
              >
                <Edit3 size={16}/> EDIT (Tahrirlash)
              </button>
              <button
                type="button"
                className="btn btn-danger"
                style={{ background: '#ef4444', borderColor: '#ef4444' }}
                onClick={() => setShowConfirmDelete(true)}
              >
                <Trash2 size={16}/> DEL (O'chirish)
              </button>
            </div>
          </div>
        )}

      </div>
    </div>
  );
};

/* DeleteConfirmPasswordModal for confirming store deletion with Admin Password */
const DeleteConfirmPasswordModal: React.FC<{
  isOpen: boolean;
  storeName: string;
  onClose: () => void;
  onConfirm: (password: string) => Promise<void>;
}> = ({ isOpen, storeName, onClose, onConfirm }) => {
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!password.trim()) {
      toast.error('Admin parolini kiriting!');
      return;
    }
    setLoading(true);
    try {
      await onConfirm(password);
      setPassword('');
    } catch {
      // error handled in caller
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="modal-overlay" style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.85)', zIndex: 2100, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16 }}>
      <div className="modal" style={{ width: '100%', maxWidth: 420, background: '#151d2a', border: '1px solid #ef4444', borderRadius: 16, padding: 24, color: '#f8fafc', boxShadow: '0 25px 50px rgba(0,0,0,0.9)' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
          <h3 style={{ fontWeight: 800, fontSize: 18, color: '#f87171', display: 'flex', alignItems: 'center', gap: 8, margin: 0 }}>
            <Shield size={22} color="#f87171" /> Admin Parolini Kiriting
          </h3>
          <button onClick={onClose} style={{ background: 'none', border: 'none', color: '#94a3b8', cursor: 'pointer', padding: 4 }}><X size={20}/></button>
        </div>
        <p style={{ fontSize: 14, color: '#e2e8f0', marginBottom: 16 }}>
          <strong style={{ color: '#f87171' }}>"{storeName}"</strong> do'konini butunlay yo'q qilish uchun Admin parolini kiriting:
        </p>
        <form onSubmit={handleSubmit}>
          <div className="form-group" style={{ marginBottom: 20 }}>
            <label className="form-label" style={{ fontWeight: 600, color: '#f1f5f9' }}>Admin Paroli *</label>
            <input
              type="password"
              className="form-input"
              placeholder="Admin parolini kiriting..."
              value={password}
              onChange={e => setPassword(e.target.value)}
              autoFocus
              required
            />
          </div>
          <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end' }}>
            <button type="button" className="btn btn-ghost" onClick={onClose} disabled={loading}>
              Bekor qilish
            </button>
            <button type="submit" className={`btn btn-danger ${loading ? 'btn-loading' : ''}`} disabled={loading} style={{ background: '#ef4444', borderColor: '#ef4444' }}>
              {loading ? <span className="spinner"/> : <Trash2 size={16}/>}
              {loading ? 'Tekshirilmoqda...' : 'Do\'konni O\'chirish'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

/* CourierDetailModal for displaying courier info, edit mode, and deleting */
const CourierDetailModal: React.FC<{
  isOpen: boolean;
  courier: CourierUser | null;
  courierIndex: number;
  onClose: () => void;
  onRefresh: () => void;
}> = ({ isOpen, courier, courierIndex, onClose, onRefresh }) => {
  const [isEditing, setIsEditing] = useState(false);
  const [showConfirmDelete, setShowConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [saving, setSaving] = useState(false);

  // Edit form state
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [transportType, setTransportType] = useState<TransportType>('Moto');
  const [birthDate, setBirthDate] = useState('');
  const [phone, setPhone] = useState('');
  const [regNumber, setRegNumber] = useState('');
  const [comment, setComment] = useState('');
  const [isPro, setIsPro] = useState(false);
  const [avatarFile, setAvatarFile] = useState<File | null>(null);
  const [avatarPreview, setAvatarPreview] = useState('');

  useEffect(() => {
    if (courier) {
      setUsername(courier.username || '');
      setPassword(courier.password || '');
      setName(courier.name || '');
      setTransportType(courier.transportType || 'Moto');
      setBirthDate(courier.birthDate || '');
      setPhone(courier.phone || '+998 ');
      setRegNumber(courier.regNumber || '');
      setComment(courier.comment || '');
      setIsPro(Boolean(courier.isPro));
      setAvatarFile(null);
      setAvatarPreview(courier.avatarUrl || '');
      setIsEditing(false);
      setShowConfirmDelete(false);
    }
  }, [courier, isOpen]);

  if (!isOpen || !courier) return null;

  const handleDelete = async () => {
    if (!courier.id) return;
    setDeleting(true);
    try {
      await deleteCourierUser(courier.id);
      toast.success("Kuryer muvaffaqiyatli o'chirildi! ✅");
      onRefresh();
      onClose();
    } catch (err) {
      console.error(err);
      toast.error("Kuryerni o'chirishda xatolik yuz berdi");
    } finally {
      setDeleting(false);
    }
  };

  const handleAvatarChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > 5 * 1024 * 1024) {
      toast.error('⚠️ Avatar rasm hajmi 5MB dan oshmasligi kerak!');
      return;
    }

    setAvatarFile(file);
    const reader = new FileReader();
    reader.onload = (ev) => {
      setAvatarPreview(ev.target?.result as string);
    };
    reader.readAsDataURL(file);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!courier.id) return;

    const uName = username.trim().toLowerCase();
    const pass = password.trim();
    const cName = name.trim();
    const regNum = regNumber.replace(/\D/g, '').slice(0, 8);

    if (uName.length < 5 || uName.length > 16) {
      toast.error("Login 5 tadan 16 tagacha belgili bo'lishi kerak!");
      return;
    }
    if (pass.length < 8 || pass.length > 16) {
      toast.error("Parol 8 tadan 16 tagacha belgili bo'lishi kerak!");
      return;
    }
    if (!cName) {
      toast.error("Ismni kiriting!");
      return;
    }
    if (cName.length > 32) {
      toast.error("Ism maksimal 32 ta belgidan oshmasligi kerak!");
      return;
    }

    setSaving(true);
    try {
      const isTaken = await checkCourierUsernameExists(uName, courier.id);
      if (isTaken) {
        toast.error("Bunday login band!");
        setSaving(false);
        return;
      }

      let finalAvatarUrl = courier.avatarUrl || '';
      if (avatarFile) {
        try {
          finalAvatarUrl = await uploadProductImage(avatarFile);
        } catch {
          finalAvatarUrl = avatarPreview;
        }
      }

      await updateCourierUser(courier.id, {
        username: uName,
        password: pass,
        name: cName,
        transportType: transportType || 'Moto',
        birthDate: birthDate || undefined,
        phone: phone.trim() || undefined,
        regNumber: regNum || undefined,
        avatarUrl: finalAvatarUrl || undefined,
        comment: comment.trim() || undefined,
        isPro,
      });

      toast.success("Kuryer ma'lumotlari yangilandi! ✅");
      setIsEditing(false);
      onRefresh();
    } catch (err) {
      console.error(err);
      toast.error("Yangilashda xatolik yuz berdi");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="modal-overlay" style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.85)', zIndex: 2000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16 }}>
      <div className="modal" style={{ width: '100%', maxWidth: 540, maxHeight: '90vh', overflowY: 'auto', background: '#0b1120', border: '1px solid #38bdf8', borderRadius: 20, padding: 24, color: '#f8fafc', boxShadow: '0 25px 50px rgba(0,0,0,0.9)' }}>
        
        {/* Header */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20, borderBottom: '1px solid #1e293b', paddingBottom: 14 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <span style={{ background: '#0ea5e9', color: '#fff', padding: '4px 10px', borderRadius: 8, fontSize: 13, fontWeight: 800 }}>
              #{courierIndex}
            </span>
            <h3 style={{ fontWeight: 800, fontSize: 18, color: '#38bdf8', margin: 0 }}>
              {isEditing ? "Kuryer Ma'lumotlarini Tahrirlash" : "Kuryer Tafsilotlari"}
            </h3>
          </div>
          <button onClick={onClose} style={{ background: 'none', border: 'none', color: '#94a3b8', cursor: 'pointer', padding: 4 }}><X size={22}/></button>
        </div>

        {!isEditing ? (
          /* ================= VIEW MODE ================= */
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 16, background: '#1e293b', padding: 16, borderRadius: 16, marginBottom: 20, border: '1px solid #334155' }}>
              {courier.avatarUrl ? (
                <img
                  src={courier.avatarUrl}
                  alt={courier.name || courier.username}
                  onError={(e) => {
                    const img = e.currentTarget as HTMLImageElement;
                    img.style.display = 'none';
                    if (img.nextElementSibling) {
                      (img.nextElementSibling as HTMLElement).style.display = 'flex';
                    }
                  }}
                  style={{ width: 72, height: 72, borderRadius: '50%', objectFit: 'cover', border: '2px solid #38bdf8' }}
                />
              ) : null}
              <div style={{ width: 72, height: 72, borderRadius: '50%', background: 'rgba(14, 165, 233, 0.2)', border: '2px solid #0ea5e9', display: courier.avatarUrl ? 'none' : 'flex', alignItems: 'center', justifyContent: 'center', color: '#38bdf8', fontWeight: 800, fontSize: 26 }}>
                {(courier.name || courier.username)[0].toUpperCase()}
              </div>
              <div>
                <h2 style={{ fontSize: 20, fontWeight: 800, color: '#f8fafc', margin: 0, display: 'flex', alignItems: 'center', gap: 6 }}>
                  {courier.isPro && <Star size={18} fill="#f59e0b" color="#f59e0b" style={{ flexShrink: 0 }} />}
                  <span>{courier.name || '—'}</span>
                </h2>
                <div style={{ fontSize: 14, color: '#38bdf8', fontWeight: 700, marginTop: 2 }}>@{courier.username}</div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 6 }}>
                  {courier.isPro && (
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, background: 'rgba(245, 158, 11, 0.16)', color: '#fbbf24', padding: '2px 8px', borderRadius: 6, fontSize: 12, fontWeight: 800, border: '1px solid rgba(245, 158, 11, 0.4)' }}>
                      <Star size={12} fill="#f59e0b" color="#f59e0b" />
                      <span>Prokuryer</span>
                    </span>
                  )}
                  {courier.regNumber && (
                    <span style={{ display: 'inline-block', background: '#0f172a', color: '#f59e0b', padding: '2px 8px', borderRadius: 6, fontSize: 12, fontWeight: 700, border: '1px solid #334155' }}>
                      Registr №: #{courier.regNumber}
                    </span>
                  )}
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, background: 'rgba(56, 189, 248, 0.15)', color: '#38bdf8', padding: '2px 8px', borderRadius: 6, fontSize: 12, fontWeight: 700, border: '1px solid rgba(56, 189, 248, 0.3)' }}>
                    <span>{getTransportEmoji(courier.transportType)}</span>
                    <span>{getTransportLabel(courier.transportType)}</span>
                  </span>
                </div>
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, marginBottom: 20 }}>
              <div style={{ background: '#1e293b', padding: 12, borderRadius: 12 }}>
                <div style={{ fontSize: 12, color: '#94a3b8' }}>Login:</div>
                <div style={{ fontSize: 14, fontWeight: 700, color: '#f8fafc', fontFamily: 'monospace' }}>{courier.username}</div>
              </div>
              <div style={{ background: '#1e293b', padding: 12, borderRadius: 12 }}>
                <div style={{ fontSize: 12, color: '#94a3b8' }}>Parol:</div>
                <div style={{ fontSize: 14, fontWeight: 700, color: '#f8fafc', fontFamily: 'monospace' }}>{courier.password}</div>
              </div>
              <div style={{ background: '#1e293b', padding: 12, borderRadius: 12 }}>
                <div style={{ fontSize: 12, color: '#94a3b8' }}>Transport turi:</div>
                <div style={{ fontSize: 14, fontWeight: 700, color: '#38bdf8', display: 'flex', alignItems: 'center', gap: 6, marginTop: 2 }}>
                  <span>{getTransportEmoji(courier.transportType)}</span>
                  <span>{getTransportLabel(courier.transportType)}</span>
                </div>
              </div>
              <div style={{ background: '#1e293b', padding: 12, borderRadius: 12 }}>
                <div style={{ fontSize: 12, color: '#94a3b8' }}>Tug'ilgan sanasi:</div>
                <div style={{ fontSize: 14, fontWeight: 700, color: '#f8fafc' }}>{courier.birthDate || '—'}</div>
              </div>
              <div style={{ background: '#1e293b', padding: 12, borderRadius: 12 }}>
                <div style={{ fontSize: 12, color: '#94a3b8' }}>Telefon:</div>
                <div style={{ fontSize: 14, fontWeight: 700, color: '#f8fafc' }}>{courier.phone || '—'}</div>
              </div>
              <div style={{ background: '#1e293b', padding: 12, borderRadius: 12 }}>
                <div style={{ fontSize: 12, color: '#94a3b8' }}>Registratsiya raqami:</div>
                <div style={{ fontSize: 14, fontWeight: 700, color: '#f59e0b', fontFamily: 'monospace' }}>#{courier.regNumber || '—'}</div>
              </div>
              <div style={{ background: '#1e293b', padding: 12, borderRadius: 12, gridColumn: '1 / -1' }}>
                <div style={{ fontSize: 12, color: '#94a3b8' }}>Izoh:</div>
                <div style={{ fontSize: 14, color: '#e2e8f0', marginTop: 2 }}>{courier.comment || '—'}</div>
              </div>
            </div>

            {/* Confirm Delete Section */}
            {showConfirmDelete ? (
              <div style={{ background: 'rgba(239, 68, 68, 0.15)', border: '1px solid #ef4444', borderRadius: 12, padding: 16, marginBottom: 20 }}>
                <p style={{ color: '#f87171', fontWeight: 700, margin: '0 0 12px 0', fontSize: 14 }}>
                  ⚠️ Haqiqatan ham kuryerni o'chirmoqchimisiz? Ushbu amalni ortga qaytarib bo'lmaydi!
                </p>
                <div style={{ display: 'flex', gap: 10 }}>
                  <button onClick={handleDelete} disabled={deleting} className="btn btn-danger btn-sm" style={{ flex: 1, background: '#ef4444', borderColor: '#ef4444' }}>
                    {deleting ? 'O\'chirilmoqda...' : 'Ha, o\'chirish'}
                  </button>
                  <button onClick={() => setShowConfirmDelete(false)} disabled={deleting} className="btn btn-ghost btn-sm" style={{ flex: 1 }}>
                    Bekor qilish
                  </button>
                </div>
              </div>
            ) : null}

            {/* Action Buttons */}
            <div style={{ display: 'flex', gap: 12, marginTop: 20, borderTop: '1px solid #1e293b', paddingTop: 16 }}>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => setIsEditing(true)}
                style={{ flex: 1, background: '#0ea5e9', borderColor: '#0ea5e9', padding: '12px 20px', fontSize: 15, fontWeight: 700, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8 }}
              >
                <Edit3 size={18}/> [EDIT] Tahrirlash
              </button>
              <button
                type="button"
                className="btn btn-danger"
                onClick={() => setShowConfirmDelete(true)}
                style={{ flex: 1, background: '#ef4444', borderColor: '#ef4444', padding: '12px 20px', fontSize: 15, fontWeight: 700, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8 }}
              >
                <Trash2 size={18}/> [DEL] O'chirish
              </button>
            </div>
          </div>
        ) : (
          /* ================= EDIT MODE ================= */
          <form onSubmit={handleSave}>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14, marginBottom: 16 }}>
              <div className="form-group">
                <label className="form-label" style={{ fontWeight: 600 }}>1. Login * (5-16)</label>
                <input
                  type="text"
                  className="form-input"
                  minLength={5}
                  maxLength={16}
                  value={username}
                  onChange={e => setUsername(e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, ''))}
                  required
                  style={{ background: '#1e293b', color: '#38bdf8', fontWeight: 700 }}
                />
              </div>

              <div className="form-group">
                <label className="form-label" style={{ fontWeight: 600 }}>2. Parol * (8-16)</label>
                <input
                  type="text"
                  className="form-input"
                  minLength={8}
                  maxLength={16}
                  value={password}
                  onChange={e => setPassword(e.target.value)}
                  required
                  style={{ background: '#1e293b', color: '#fff' }}
                />
              </div>

              <div className="form-group">
                <label className="form-label" style={{ fontWeight: 600 }}>3. Ismi * (max 32)</label>
                <input
                  type="text"
                  className="form-input"
                  maxLength={32}
                  value={name}
                  onChange={e => setName(e.target.value.slice(0, 32))}
                  required
                  style={{ background: '#1e293b', color: '#fff' }}
                />
              </div>

              <div className="form-group">
                <label className="form-label" style={{ fontWeight: 600, color: '#38bdf8' }}>Transport turi *</label>
                <select
                  className="form-select"
                  value={transportType}
                  onChange={e => setTransportType(e.target.value as TransportType)}
                  style={{ background: '#1e293b', color: '#fff', padding: '10px 12px', borderRadius: 8, width: '100%', border: '1px solid #334155', fontWeight: 600 }}
                >
                  {TRANSPORT_OPTIONS.map(t => (
                    <option key={t.id} value={t.id}>
                      {t.emoji} {t.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="form-group">
                <label className="form-label" style={{ fontWeight: 600 }}>4. Tug'ilgan sanasi</label>
                <input
                  type="date"
                  className="form-input"
                  value={birthDate}
                  onChange={e => setBirthDate(e.target.value)}
                  style={{ background: '#1e293b', color: '#fff' }}
                />
              </div>

              <div className="form-group">
                <label className="form-label" style={{ fontWeight: 600 }}>5. Tel raqami</label>
                <input
                  type="text"
                  className="form-input"
                  value={phone}
                  onChange={e => setPhone(formatUzPhone(e.target.value))}
                  style={{ background: '#1e293b', color: '#fff' }}
                />
              </div>

              <div className="form-group" style={{ gridColumn: '1 / -1' }}>
                <label className="form-label" style={{ fontWeight: 600 }}>6. Registratsiya raqami *</label>
                <input
                  type="text"
                  className="form-input"
                  maxLength={8}
                  value={regNumber}
                  onChange={e => setRegNumber(e.target.value.replace(/\D/g, '').slice(0, 8))}
                  required
                  style={{ background: '#1e293b', color: '#f59e0b', fontWeight: 700 }}
                />
              </div>

              <div className="form-group" style={{ gridColumn: '1 / -1' }}>
                <label className="form-label" style={{ fontWeight: 600, color: '#fbbf24' }}>Kuryer profili turi *</label>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                  <button
                    type="button"
                    onClick={() => setIsPro(false)}
                    style={{
                      padding: '10px 12px',
                      borderRadius: 10,
                      border: !isPro ? '2px solid #0ea5e9' : '1px solid #334155',
                      background: !isPro ? 'rgba(14, 165, 233, 0.15)' : '#1e293b',
                      color: !isPro ? '#38bdf8' : '#cbd5e1',
                      fontWeight: 700,
                      fontSize: 13,
                      cursor: 'pointer',
                      textAlign: 'left',
                    }}
                  >
                    <div>🚴 Oddiy Kuryer</div>
                    <div style={{ fontSize: 11, fontWeight: 500, color: '#94a3b8', marginTop: 2 }}>Standart imkoniyatlar</div>
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsPro(true)}
                    style={{
                      padding: '10px 12px',
                      borderRadius: 10,
                      border: isPro ? '2px solid #f59e0b' : '1px solid #334155',
                      background: isPro ? 'rgba(245, 158, 11, 0.15)' : '#1e293b',
                      color: isPro ? '#fbbf24' : '#cbd5e1',
                      fontWeight: 700,
                      fontSize: 13,
                      cursor: 'pointer',
                      textAlign: 'left',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                      <Star size={14} fill="#f59e0b" color="#f59e0b" />
                      <span>Prokuryer</span>
                    </div>
                    <div style={{ fontSize: 11, fontWeight: 500, color: '#94a3b8', marginTop: 2 }}>Bir nechta buyurtma va barcha transportlar</div>
                  </button>
                </div>
              </div>

              <div className="form-group" style={{ gridColumn: '1 / -1', background: '#0f172a', padding: 12, borderRadius: 12, border: '1px solid #334155' }}>
                <label className="form-label" style={{ fontWeight: 600 }}>7. Avatar rasm</label>
                <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginTop: 6 }}>
                  {avatarPreview ? (
                    <img src={avatarPreview} alt="Preview" style={{ width: 50, height: 50, borderRadius: '50%', objectFit: 'cover', border: '2px solid #38bdf8' }} />
                  ) : (
                    <div style={{ width: 50, height: 50, borderRadius: '50%', background: '#1e293b', border: '2px dashed #334155', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                      <ImageIcon size={22}/>
                    </div>
                  )}
                  <input type="file" accept="image/*" onChange={handleAvatarChange} className="form-input" style={{ flex: 1, background: '#1e293b' }} />
                </div>
              </div>

              <div className="form-group" style={{ gridColumn: '1 / -1' }}>
                <label className="form-label" style={{ fontWeight: 600 }}>8. Izoh</label>
                <textarea
                  rows={2}
                  maxLength={200}
                  className="form-textarea"
                  value={comment}
                  onChange={e => setComment(e.target.value.slice(0, 200))}
                  style={{ background: '#1e293b', color: '#fff' }}
                />
              </div>
            </div>

            <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end', borderTop: '1px solid #1e293b', paddingTop: 16 }}>
              <button type="button" className="btn btn-ghost" onClick={() => setIsEditing(false)} disabled={saving}>
                Bekor qilish
              </button>
              <button type="submit" className={`btn btn-primary ${saving ? 'btn-loading' : ''}`} disabled={saving} style={{ background: '#0ea5e9', borderColor: '#0ea5e9' }}>
                {saving ? <span className="spinner"/> : <Save size={16}/>}
                {saving ? 'Saqlanmoqda...' : 'O\'zgarishlarni Saqlash'}
              </button>
            </div>
          </form>
        )}

      </div>
    </div>
  );
};

/* StoreDetailModal for showing store details, edit mode, and delete request */
const StoreDetailModal: React.FC<{
  isOpen: boolean;
  store: StoreType | null;
  currentStandardFee?: number;
  currentStandardCommission?: number;
  currentStandardMin?: number | null;
  currentStandardMax?: number | null;
  onClose: () => void;
  onUpdate: (updatedStore: StoreType) => Promise<void>;
  onDeleteRequest: (store: StoreType) => void;
  onOpenMapPicker: () => void;
  selectedMapLocation: { lat: number; lng: number } | null;
  pendingPriceCount?: number;
  onViewPendingPrices?: () => void;
}> = ({ isOpen, store, currentStandardFee = 15000, currentStandardCommission = 10, currentStandardMin = null, currentStandardMax = null, onClose, onUpdate, onDeleteRequest, onOpenMapPicker, selectedMapLocation, pendingPriceCount = 0, onViewPendingPrices }) => {
  const [isEditing, setIsEditing] = useState(false);
  const [activeImageIndex, setActiveImageIndex] = useState(0);

  // Edit form states
  const [login, setLogin] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [owner, setOwner] = useState('');
  const [phone, setPhone] = useState('+998 ');
  const [comment, setComment] = useState('');
  const [address, setAddress] = useState('');
  const [kodi, setKodi] = useState('');
  const [listName, setListName] = useState('');
  const [idStart, setIdStart] = useState('00000');
  const [idStop, setIdStop] = useState('00000');
  const [type, setType] = useState<'restaurant' | 'cafe' | 'shop'>('restaurant');
  const [hours, setHours] = useState('');
  const [isForceClosed, setIsForceClosed] = useState<boolean>(false);
  const [sortOrder, setSortOrder] = useState<number>(1);
  const [allowCash, setAllowCash] = useState<boolean>(true);
  const [allowCard, setAllowCard] = useState<boolean>(true);
  const [cardNumber, setCardNumber] = useState<string>('');
  const [cardHolderName, setCardHolderName] = useState<string>('');
  const [deliveryFeeStr, setDeliveryFeeStr] = useState<string>('15000');
  const [useStandardDelivery, setUseStandardDelivery] = useState<boolean>(true);
  const [storePercentStr, setStorePercentStr] = useState<string>('10');
  const [useStandardPercent, setUseStandardPercent] = useState<boolean>(true);
  const [minOrderAmountStr, setMinOrderAmountStr] = useState<string>('-');
  const [useStandardMinOrder, setUseStandardMinOrder] = useState<boolean>(true);
  const [maxOrderAmountStr, setMaxOrderAmountStr] = useState<string>('-');
  const [useStandardMaxOrder, setUseStandardMaxOrder] = useState<boolean>(true);
  const [transportTypes, setTransportTypes] = useState<string[]>(['Velo', 'Skuter', 'Moto', 'Avto']);
  const [location, setLocation] = useState<{ lat: number; lng: number } | null>(null);

  // Images in edit mode
  const [existingImages, setExistingImages] = useState<string[]>([]);
  const [newImageFiles, setNewImageFiles] = useState<File[]>([]);
  const [newImagePreviews, setNewImagePreviews] = useState<string[]>([]);

  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (store) {
      setLogin(store.login || '');
      setPassword(store.password || '');
      setName(store.name || '');
      setOwner(store.owner || '');
      setPhone(store.phone || '+998 ');
      setComment(store.comment || '');
      setAddress(store.address || '');
      setKodi(store.kodi || '');
      setListName(store.listName || '');
      setIdStart(store.idStart || '00000');
      setIdStop(store.idStop || '00000');
      setType(store.type || 'restaurant');
      setHours(store.hours ? formatHoursString(store.hours) : '');
      setIsForceClosed(store.isForceClosed === true);
      setTransportTypes(store.transportTypes && store.transportTypes.length > 0 ? store.transportTypes : ['Velo', 'Skuter', 'Moto', 'Avto']);
      setSortOrder(store.sortOrder !== undefined ? store.sortOrder : 1);
      setAllowCash(store.allowCash !== false);
      setAllowCard(store.allowCard !== false);
      setCardNumber(store.cardNumber ? store.cardNumber.replace(/\D/g, '').replace(/(\d{4})(?=\d)/g, '$1 ') : '');
      setCardHolderName(store.cardHolderName || '');
      
      const isStd = store.useStandardDelivery !== false;
      setUseStandardDelivery(isStd);
      setDeliveryFeeStr(isStd ? String(currentStandardFee) : String(store.deliveryFee !== undefined ? store.deliveryFee : currentStandardFee));

      const isStdPct = store.useStandardPercent !== false;
      setUseStandardPercent(isStdPct);
      setStorePercentStr(isStdPct ? String(currentStandardCommission) : String(store.storeCommissionPercent !== undefined ? store.storeCommissionPercent : currentStandardCommission));

      const isStdMin = isStoreUsingStandardMin(store);
      setUseStandardMinOrder(isStdMin);
      setMinOrderAmountStr(
        isStdMin
          ? (currentStandardMin !== null && currentStandardMin > 0 ? String(currentStandardMin) : '-')
          : (store.minOrderAmount !== undefined && store.minOrderAmount !== null && store.minOrderAmount > 0 ? String(store.minOrderAmount) : '-')
      );

      const isStdMax = isStoreUsingStandardMax(store);
      setUseStandardMaxOrder(isStdMax);
      setMaxOrderAmountStr(
        isStdMax
          ? (currentStandardMax !== null && currentStandardMax > 0 ? String(currentStandardMax) : '-')
          : (store.maxOrderAmount !== undefined && store.maxOrderAmount !== null && store.maxOrderAmount > 0 ? String(store.maxOrderAmount) : '-')
      );

      setLocation(store.location || null);
      setExistingImages(store.images || []);
      setNewImageFiles([]);
      setNewImagePreviews([]);
      setIsEditing(false);
      setActiveImageIndex(0);
    }
  }, [store, isOpen, currentStandardFee, currentStandardCommission, currentStandardMin, currentStandardMax]);

  useEffect(() => {
    if (selectedMapLocation) {
      setLocation(selectedMapLocation);
    }
  }, [selectedMapLocation]);

  if (!isOpen || !store) return null;

  const handlePhoneInput = (e: React.ChangeEvent<HTMLInputElement>) => {
    setPhone(formatUzPhone(e.target.value));
  };

  const handleNewImagesChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!e.target.files) return;
    const files = Array.from(e.target.files) as File[];
    const valid: File[] = [];
    const prevs: string[] = [];

    files.forEach(f => {
      if (f.size > 5 * 1024 * 1024) {
        toast.error(`"${f.name}" fayli 5MB dan katta!`);
      } else {
        valid.push(f);
        prevs.push(URL.createObjectURL(f));
      }
    });

    setNewImageFiles(p => [...p, ...valid]);
    setNewImagePreviews(p => [...p, ...prevs]);
  };

  const removeExistingImage = (idx: number) => {
    setExistingImages(p => p.filter((_, i) => i !== idx));
  };

  const removeNewImage = (idx: number) => {
    setNewImageFiles(p => p.filter((_, i) => i !== idx));
    setNewImagePreviews(p => p.filter((_, i) => i !== idx));
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanLogin = login.trim().toLowerCase();
    const cleanPass = password.trim();

    if (!cleanLogin) { toast.error('1. Do\'kon logoni kiritilishi shart!'); return; }
    if (!cleanPass) { toast.error('2. Do\'kon paroli kiritilishi shart!'); return; }
    if (!name.trim()) { toast.error('3. Do\'kon nomini kiriting'); return; }
    if (!location) { toast.error('Lokatsiyani tanlang'); return; }

    setSaving(true);
    try {
      if (cleanLogin !== (store.login || '').toLowerCase()) {
        const isTaken = await checkStoreLoginExists(cleanLogin, store.id);
        if (isTaken) {
          toast.error(`1. "${cleanLogin}" logoni band! Boshqa login kiriting.`);
          setSaving(false);
          return;
        }
      }

      const uploadedUrls: string[] = [];
      if (newImageFiles.length > 0) {
        toast.loading('Yangi rasmlar yuklanmoqda...', { id: 'editUpload' });
        for (const file of newImageFiles) {
          try {
            const url = await uploadProductImage(file);
            uploadedUrls.push(url);
          } catch (err) {
            console.error('Rasm yuklashda xato:', err);
          }
        }
        toast.dismiss('editUpload');
      }

      const finalImages = [...existingImages, ...uploadedUrls];
      const startFormatted = idStart ? idStart.padStart(5, '0') : '00000';
      const stopFormatted = idStop ? idStop.padStart(5, '0') : '00000';
      const parsedFee = deliveryFeeStr === '' ? 0 : Math.max(0, parseInt(deliveryFeeStr, 10));
      const parsedPercent = storePercentStr === '' ? 10 : Math.max(0, Math.min(100, parseFloat(storePercentStr)));

      // Parse Min / Max sum (agar "-" yoki bo'sh bo'lsa null bo'ladi, aks holda raqam)
      const cleanMin = minOrderAmountStr.trim();
      const parsedMinRaw = cleanMin === '' || cleanMin === '-' ? null : Math.max(0, parseInt(cleanMin.replace(/\D/g, ''), 10) || 0);
      const parsedMin = parsedMinRaw !== null && parsedMinRaw > 0 ? parsedMinRaw : null;

      const cleanMax = maxOrderAmountStr.trim();
      const parsedMaxRaw = cleanMax === '' || cleanMax === '-' ? null : Math.max(0, parseInt(cleanMax.replace(/\D/g, ''), 10) || 0);
      const parsedMax = parsedMaxRaw !== null && parsedMaxRaw > 0 ? parsedMaxRaw : null;

      const effectiveMinForValidation = useStandardMinOrder
        ? (currentStandardMin !== null && currentStandardMin > 0 ? currentStandardMin : null)
        : parsedMin;
      const effectiveMaxForValidation = useStandardMaxOrder
        ? (currentStandardMax !== null && currentStandardMax > 0 ? currentStandardMax : null)
        : parsedMax;

      if (
        effectiveMinForValidation !== null &&
        effectiveMaxForValidation !== null &&
        effectiveMaxForValidation > 0 &&
        effectiveMinForValidation > effectiveMaxForValidation
      ) {
        toast.error("Min summa Max summadan katta bo'lishi mumkin emas!");
        setSaving(false);
        return;
      }

      const updatedData: StoreType = {
        ...store,
        login: cleanLogin,
        password: cleanPass,
        name: name.trim().slice(0, 64),
        owner: owner.trim().slice(0, 32),
        phone: phone.trim(),
        comment: comment.trim().slice(0, 128),
        address: address.trim().slice(0, 64),
        joyi: address.trim().slice(0, 64),
        kodi: kodi.trim().slice(0, 2),
        listName: listName.trim().slice(0, 16),
        idStart: startFormatted,
        idStop: stopFormatted,
        transportTypes: transportTypes.length > 0 ? transportTypes : ['Velo', 'Skuter', 'Moto', 'Avto'],
        location,
        type,
        hours: formatHoursString(hours),
        isForceClosed: isForceClosed === true,
        sortOrder: Number(sortOrder) || 1,
        allowCash,
        allowCard,
        cardNumber: cardNumber.replace(/\s+/g, '').trim(),
        cardHolderName: cardHolderName.trim().toUpperCase(),
        useStandardDelivery,
        deliveryFee: useStandardDelivery ? undefined : parsedFee,
        useStandardPercent,
        storeCommissionPercent: useStandardPercent ? undefined : parsedPercent,
        useStandardMinOrder,
        minOrderAmount: useStandardMinOrder ? undefined : parsedMin,
        useStandardMaxOrder,
        maxOrderAmount: useStandardMaxOrder ? undefined : parsedMax,
        images: finalImages
      };

      await onUpdate(updatedData);
      toast.success('Do\'kon ma\'lumotlari yangilandi! ✅');
      setIsEditing(false);
    } catch (err) {
      console.error(err);
      toast.error('Yangilashda xato yuz berdi');
    } finally {
      setSaving(false);
    }
  };

  const allImages = store.images || [];

  return (
    <div className="modal-overlay" style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.85)', zIndex: 1000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16 }}>
      <div className="modal" style={{ width: '100%', maxWidth: 760, maxHeight: '90vh', overflowY: 'auto', background: '#0b1120', border: '1px solid #0ea5e9', borderRadius: 20, padding: 24, color: '#f8fafc', boxShadow: '0 25px 50px rgba(0,0,0,0.9)' }}>
        
        {/* Modal Header */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16, borderBottom: '1px solid #1e293b', paddingBottom: 12 }}>
          <h2 style={{ fontWeight: 800, fontSize: 20, color: '#38bdf8', display: 'flex', alignItems: 'center', gap: 10, margin: 0, flexWrap: 'wrap' }}>
            <Store size={24}/> {isEditing ? "Do'kon Ma'lumotlarini Tahrirlash" : store.name}
            {store.isForceClosed && (
              <span style={{
                fontSize: 11,
                fontWeight: 800,
                background: 'rgba(239, 68, 68, 0.2)',
                color: '#f87171',
                border: '1px solid #ef4444',
                padding: '2px 8px',
                borderRadius: 6,
                display: 'inline-flex',
                alignItems: 'center',
                gap: 4
              }}>
                🚫 Majburlab yopilgan
              </span>
            )}
          </h2>
          <button onClick={onClose} style={{ background: 'none', border: 'none', color: '#94a3b8', cursor: 'pointer', padding: 4 }}>
            <X size={22}/>
          </button>
        </div>

        {!isEditing ? (
          /* ================= VIEW MODE ================= */
          <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
            {pendingPriceCount > 0 && (
              <div style={{
                background: 'rgba(239, 68, 68, 0.15)',
                border: '2px solid #ef4444',
                borderRadius: 14,
                padding: '14px 18px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 12,
                boxShadow: '0 0 16px rgba(239, 68, 68, 0.35)'
              }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                  <span style={{ fontSize: 24 }}>🔴</span>
                  <div>
                    <div style={{ fontSize: 14, fontWeight: 800, color: '#fca5a5' }}>
                      Ushbu do'konda {pendingPriceCount} ta mahsulot narxini tasdiqlash so'rovi mavjud!
                    </div>
                    <div style={{ fontSize: 12, color: '#e2e8f0', marginTop: 2 }}>
                      Do'kon yangi narx kiritgan. Tasdiqlash uchun mahsulotlar bo'limiga o'ting.
                    </div>
                  </div>
                </div>
                {onViewPendingPrices && (
                  <button
                    type="button"
                    onClick={onViewPendingPrices}
                    style={{
                      background: '#ef4444',
                      color: '#ffffff',
                      border: 'none',
                      borderRadius: 8,
                      padding: '8px 16px',
                      fontSize: 13,
                      fontWeight: 800,
                      cursor: 'pointer',
                      whiteSpace: 'nowrap',
                      boxShadow: '0 0 10px rgba(239, 68, 68, 0.6)'
                    }}
                  >
                    Ko'rish & Tasdiqlash &rarr;
                  </button>
                )}
              </div>
            )}
            
            {/* ================= 1-QISM: ASOSIY MA'LUMOTLAR & AKKAUNT (KAM O'ZGARTIRILADIGAN) ================= */}
            <div style={{
              background: '#0f172a',
              border: '1px solid #334155',
              borderRadius: 14,
              padding: 16
            }}>
              {/* Blok Sarlavhasi */}
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14, paddingBottom: 10, borderBottom: '1px solid #1e293b', flexWrap: 'wrap', gap: 8 }}>
                <div>
                  <div style={{ fontSize: 14, fontWeight: 800, color: '#38bdf8', display: 'flex', alignItems: 'center', gap: 8 }}>
                    <span>🔒 1-Qism: Asosiy Ma'lumotlar & Akkaunt</span>
                    <span style={{ fontSize: 11, fontWeight: 700, background: 'rgba(56, 189, 248, 0.15)', color: '#38bdf8', padding: '2px 8px', borderRadius: 6 }}>
                      Kam o'zgartiriladigan
                    </span>
                  </div>
                  <div style={{ fontSize: 12, color: '#94a3b8', marginTop: 2 }}>
                    Do'konning identifikatsion ma'lumotlari, login-parol va manzili
                  </div>
                </div>
              </div>

              {/* Rasmlar Galereyasi */}
              {allImages.length > 0 && (
                <div style={{ marginBottom: 14, background: '#020617', border: '1px solid #1e293b', borderRadius: 12, padding: 12 }}>
                  <div style={{ fontSize: 12, fontWeight: 700, color: '#94a3b8', marginBottom: 8, display: 'flex', alignItems: 'center', gap: 6 }}>
                    <ImageIcon size={14} color="#38bdf8" /> Do'kon Rasmlari ({allImages.length} ta)
                  </div>
                  <div style={{ width: '100%', height: 200, borderRadius: 10, overflow: 'hidden', background: '#0b1120', border: '1px solid #334155', marginBottom: 8 }}>
                    <img
                      src={allImages[activeImageIndex] || allImages[0]}
                      alt={store.name}
                      style={{ width: '100%', height: '100%', objectFit: 'contain' }}
                    />
                  </div>
                  {allImages.length > 1 && (
                    <div style={{ display: 'flex', gap: 6, overflowX: 'auto', paddingBottom: 2 }}>
                      {allImages.map((img, idx) => (
                        <div
                          key={idx}
                          onClick={() => setActiveImageIndex(idx)}
                          style={{
                            width: 52, height: 52, borderRadius: 6, overflow: 'hidden', cursor: 'pointer', flexShrink: 0,
                            border: idx === activeImageIndex ? '2px solid #38bdf8' : '1px solid #334155',
                            opacity: idx === activeImageIndex ? 1 : 0.6
                          }}
                        >
                          <img src={img} alt={`thumb-${idx}`} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* Parametrlar Grid */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 10 }}>
                {/* 1. Login */}
                <div style={{ background: '#0b1120', padding: '10px 12px', borderRadius: 8, border: '1px solid #0ea5e9' }}>
                  <div style={{ fontSize: 11, color: '#38bdf8', fontWeight: 600 }}>1. Do'kon Logini (Unikal)</div>
                  <div style={{ fontSize: 14, fontWeight: 700, color: '#38bdf8', fontFamily: 'monospace', marginTop: 2 }}>{store.login || '—'}</div>
                </div>

                {/* 2. Parol */}
                <div style={{ background: '#0b1120', padding: '10px 12px', borderRadius: 8, border: '1px solid #0ea5e9' }}>
                  <div style={{ fontSize: 11, color: '#38bdf8', fontWeight: 600 }}>2. Do'kon Paroli</div>
                  <div style={{ fontSize: 14, fontWeight: 700, color: '#38bdf8', fontFamily: 'monospace', marginTop: 2 }}>{store.password || '—'}</div>
                </div>

                {/* 3. Do'kon nomi */}
                <div style={{ background: '#0b1120', padding: '10px 12px', borderRadius: 8, border: '1px solid #1e293b' }}>
                  <div style={{ fontSize: 11, color: '#94a3b8', fontWeight: 600 }}>3. Do'kon nomi</div>
                  <div style={{ fontSize: 14, fontWeight: 700, color: '#f8fafc', marginTop: 2 }}>{store.name}</div>
                </div>

                {/* 4. Egasi */}
                <div style={{ background: '#0b1120', padding: '10px 12px', borderRadius: 8, border: '1px solid #1e293b' }}>
                  <div style={{ fontSize: 11, color: '#94a3b8', fontWeight: 600 }}>4. Do'kon egasi</div>
                  <div style={{ fontSize: 13, fontWeight: 600, color: '#e2e8f0', marginTop: 2 }}>{store.owner || '—'}</div>
                </div>

                {/* 5. Telefon */}
                <div style={{ background: '#0b1120', padding: '10px 12px', borderRadius: 8, border: '1px solid #1e293b' }}>
                  <div style={{ fontSize: 11, color: '#94a3b8', fontWeight: 600 }}>5. Telefon</div>
                  <div style={{ fontSize: 13, fontWeight: 700, color: '#38bdf8', fontFamily: 'monospace', marginTop: 2 }}>{store.phone || '—'}</div>
                </div>

                {/* 6. Kodi */}
                <div style={{ background: '#0b1120', padding: '10px 12px', borderRadius: 8, border: '1px solid #1e293b' }}>
                  <div style={{ fontSize: 11, color: '#94a3b8', fontWeight: 600 }}>6. Kodi</div>
                  <div style={{ fontSize: 14, fontWeight: 800, color: '#f59e0b', fontFamily: 'monospace', marginTop: 2 }}>{store.kodi || '—'}</div>
                </div>

                {/* 7. ID Diapazon */}
                <div style={{ background: '#0b1120', padding: '10px 12px', borderRadius: 8, border: '1px solid #1e293b' }}>
                  <div style={{ fontSize: 11, color: '#94a3b8', fontWeight: 600 }}>7. ID Diapazon</div>
                  <div style={{ fontSize: 13, fontWeight: 700, color: '#10b981', fontFamily: 'monospace', marginTop: 2 }}>
                    {(store.idStart || store.idStop) ? `${store.idStart || '00000'} - ${store.idStop || '00000'}` : '—'}
                  </div>
                </div>

                {/* 8. List nomi */}
                <div style={{ background: '#0b1120', padding: '10px 12px', borderRadius: 8, border: '1px solid #1e293b' }}>
                  <div style={{ fontSize: 11, color: '#94a3b8', fontWeight: 600 }}>8. List nomi</div>
                  <div style={{ fontSize: 13, fontWeight: 700, color: '#a855f7', marginTop: 2 }}>{store.listName || '—'}</div>
                </div>

                {/* Joyi / Manzil */}
                <div style={{ background: '#0b1120', padding: '10px 12px', borderRadius: 8, border: '1px solid #1e293b', gridColumn: '1 / -1' }}>
                  <div style={{ fontSize: 11, color: '#94a3b8', fontWeight: 600 }}>9. Joyi / Manzil</div>
                  <div style={{ fontSize: 13, color: '#cbd5e1', marginTop: 2 }}>{store.address || '—'}</div>
                </div>

                {/* Lokatsiya */}
                <div style={{ background: '#0b1120', padding: '10px 12px', borderRadius: 8, border: '1px solid #1e293b', gridColumn: '1 / -1' }}>
                  <div style={{ fontSize: 11, color: '#94a3b8', fontWeight: 600 }}>10. Lokatsiya (GPS Koordinatasi)</div>
                  <div style={{ fontSize: 13, color: '#38bdf8', fontFamily: 'monospace', marginTop: 2 }}>
                    {store.location ? `📍 Lat: ${store.location.lat.toFixed(6)}, Lng: ${store.location.lng.toFixed(6)}` : '—'}
                  </div>
                </div>

                {/* Transport turlari */}
                <div style={{ background: '#0b1120', padding: '10px 12px', borderRadius: 8, border: '1px solid #0ea5e9', gridColumn: '1 / -1' }}>
                  <div style={{ fontSize: 11, color: '#38bdf8', fontWeight: 600, marginBottom: 6 }}>🚚 Ruxsat berilgan transport turlari:</div>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                    {(store.transportTypes && store.transportTypes.length > 0 ? store.transportTypes : ['Velo', 'Skuter', 'Moto', 'Avto']).map((t) => (
                      <span key={t} style={{ background: '#1e293b', border: '1px solid #38bdf8', color: '#f8fafc', padding: '3px 8px', borderRadius: 6, fontSize: 12, fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                        <span>{getTransportEmoji(t)}</span>
                        <span>{getTransportLabel(t)}</span>
                      </span>
                    ))}
                  </div>
                </div>

                {/* Izoh */}
                {store.comment && (
                  <div style={{ background: '#0b1120', padding: '10px 12px', borderRadius: 8, border: '1px solid #1e293b', gridColumn: '1 / -1' }}>
                    <div style={{ fontSize: 11, color: '#94a3b8', fontWeight: 600 }}>11. Izoh</div>
                    <div style={{ fontSize: 13, color: '#cbd5e1', marginTop: 2, whiteSpace: 'pre-wrap' }}>{store.comment}</div>
                  </div>
                )}
              </div>
            </div>

            {/* ================= 2-QISM: ISH TARTIBI, TO'LOVLAR & FOIZLAR (TEZ-TEZ TAHRIRLANADIGAN) ================= */}
            <div style={{
              background: '#0f172a',
              border: '1px solid #f59e0b',
              borderRadius: 14,
              padding: 16
            }}>
              {/* Blok Sarlavhasi */}
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14, paddingBottom: 10, borderBottom: '1px solid #1e293b', flexWrap: 'wrap', gap: 8 }}>
                <div>
                  <div style={{ fontSize: 14, fontWeight: 800, color: '#fbbf24', display: 'flex', alignItems: 'center', gap: 8 }}>
                    <span>⚡ 2-Qism: Ish Tartibi, To'lovlar & Foizlar</span>
                    <span style={{ fontSize: 11, fontWeight: 700, background: 'rgba(245, 158, 11, 0.15)', color: '#fbbf24', padding: '2px 8px', borderRadius: 6 }}>
                      Tez-tez tahrirlanadigan
                    </span>
                  </div>
                  <div style={{ fontSize: 12, color: '#94a3b8', marginTop: 2 }}>
                    Ish vaqti, to'lov usullari, karta rekvizitlari, do'kon foizi va yetkazish tarifi
                  </div>
                </div>
              </div>

              {/* Dinamik Parametrlar Grid */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 12 }}>
                
                {/* 1. Tartib raqami */}
                <div style={{ background: '#0b1120', padding: 12, borderRadius: 10, border: '1px solid #1e293b' }}>
                  <div style={{ fontSize: 11, color: '#94a3b8', fontWeight: 600 }}>
                    🔢 1. Tartib Raqami (Sort)
                  </div>
                  <div style={{ fontSize: 14, fontWeight: 800, color: '#f8fafc', marginTop: 3 }}>
                    № {store.sortOrder !== undefined ? store.sortOrder : 1}
                  </div>
                </div>

                {/* 2. Naqd to'lov */}
                <div style={{ background: '#0b1120', padding: 12, borderRadius: 10, border: store.allowCash !== false ? '1px solid rgba(34,197,94,0.4)' : '1px solid rgba(239,68,68,0.4)' }}>
                  <div style={{ fontSize: 11, color: '#94a3b8', fontWeight: 600 }}>2. Naqd pul to'lovi</div>
                  <div style={{ fontSize: 13, fontWeight: 700, color: store.allowCash !== false ? '#4ade80' : '#f87171', marginTop: 3 }}>
                    {store.allowCash !== false ? '🟢 ON (Qabul qilinadi)' : '🔴 OFF (O\'chirilgan)'}
                  </div>
                </div>

                {/* 3. Karta to'lov */}
                <div style={{ background: '#0b1120', padding: 12, borderRadius: 10, border: store.allowCard !== false ? '1px solid rgba(34,197,94,0.4)' : '1px solid rgba(239,68,68,0.4)' }}>
                  <div style={{ fontSize: 11, color: '#94a3b8', fontWeight: 600 }}>3. Karta to'lovi</div>
                  <div style={{ fontSize: 13, fontWeight: 700, color: store.allowCard !== false ? '#4ade80' : '#f87171', marginTop: 3 }}>
                    {store.allowCard !== false ? '🟢 ON (Qabul qilinadi)' : '🔴 OFF (O\'chirilgan)'}
                  </div>
                </div>

                {/* 4. Karta raqami */}
                <div style={{ background: '#0b1120', padding: 12, borderRadius: 10, border: '1px solid #1e293b', gridColumn: 'span 1' }}>
                  <div style={{ fontSize: 11, color: '#38bdf8', fontWeight: 600, display: 'flex', alignItems: 'center', gap: 6 }}>
                    <CreditCard size={14} /> 4. Karta raqami
                  </div>
                  <div style={{ fontSize: 13, fontWeight: 700, color: '#38bdf8', fontFamily: 'monospace', marginTop: 4, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6, flexWrap: 'wrap' }}>
                    <span>{store.cardNumber ? store.cardNumber.replace(/(\d{4})(?=\d)/g, '$1 ') : '—'}</span>
                    {store.cardNumber && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          navigator.clipboard.writeText(store.cardNumber!.replace(/\s+/g, ''));
                          toast.success("Karta raqami nusxalandi 📋");
                        }}
                        style={{
                          background: 'rgba(56, 189, 248, 0.15)',
                          border: '1px solid rgba(56, 189, 248, 0.3)',
                          color: '#38bdf8',
                          borderRadius: 6,
                          padding: '2px 8px',
                          fontSize: 11,
                          fontWeight: 700,
                          cursor: 'pointer',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 4
                        }}
                      >
                        <Copy size={11} /> Nusxa
                      </button>
                    )}
                  </div>
                </div>

                {/* 5. Karta egasi */}
                <div style={{ background: '#0b1120', padding: 12, borderRadius: 10, border: '1px solid #1e293b' }}>
                  <div style={{ fontSize: 11, color: '#94a3b8', fontWeight: 600 }}>5. Karta egasi (ISMI)</div>
                  <div style={{ fontSize: 13, fontWeight: 700, color: '#f8fafc', marginTop: 4 }}>
                    {store.cardHolderName || '—'}
                  </div>
                </div>

                {/* 6. Yetkazib berish narxi (Kichikroq kompakt ko'rinish) */}
                <div style={{ background: '#0b1120', padding: 10, borderRadius: 10, border: '1px solid #0ea5e9' }}>
                  <div style={{ fontSize: 11, color: '#38bdf8', fontWeight: 600, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
                    <span style={{ display: 'flex', alignItems: 'center', gap: 4 }}><Truck size={13} /> 6. Yetkazish narxi</span>
                    <span style={{
                      fontSize: 10,
                      fontWeight: 700,
                      padding: '1px 6px',
                      borderRadius: 4,
                      background: store.useStandardDelivery !== false ? 'rgba(34, 197, 94, 0.15)' : 'rgba(56, 189, 248, 0.15)',
                      color: store.useStandardDelivery !== false ? '#4ade80' : '#38bdf8'
                    }}>
                      {store.useStandardDelivery !== false ? '⚡ Standart' : '🏢 Alohida'}
                    </span>
                  </div>
                  <div style={{ fontSize: 14, fontWeight: 800, color: store.useStandardDelivery !== false ? '#22c55e' : '#38bdf8', marginTop: 4 }}>
                    {store.useStandardDelivery !== false
                      ? `${currentStandardFee.toLocaleString('ru-RU')} so'm`
                      : `${(store.deliveryFee !== undefined ? store.deliveryFee : currentStandardFee).toLocaleString('ru-RU')} so'm`}
                  </div>
                </div>

                {/* 7. Do'kon Komissiya Foizi (Kichikroq kompakt ko'rinish) */}
                <div style={{ background: '#0b1120', padding: 10, borderRadius: 10, border: '1px solid #a855f7' }}>
                  <div style={{ fontSize: 11, color: '#c084fc', fontWeight: 600, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
                    <span style={{ display: 'flex', alignItems: 'center', gap: 4 }}><Percent size={13} /> 7. Komissiya foizi</span>
                    <span style={{
                      fontSize: 10,
                      fontWeight: 700,
                      padding: '1px 6px',
                      borderRadius: 4,
                      background: store.useStandardPercent !== false ? 'rgba(34, 197, 94, 0.15)' : 'rgba(168, 85, 247, 0.15)',
                      color: store.useStandardPercent !== false ? '#4ade80' : '#c084fc'
                    }}>
                      {store.useStandardPercent !== false ? '⚡ Standart' : '🏢 Alohida'}
                    </span>
                  </div>
                  <div style={{ fontSize: 14, fontWeight: 800, color: store.useStandardPercent !== false ? '#22c55e' : '#c084fc', marginTop: 4 }}>
                    {store.useStandardPercent !== false
                      ? `${currentStandardCommission}%`
                      : `${(store.storeCommissionPercent !== undefined ? store.storeCommissionPercent : currentStandardCommission)}%`}
                  </div>
                </div>

                {/* 8. Min summa (Sotib olish eng kam chegarasi) */}
                {(() => {
                  const isStdMinView = isStoreUsingStandardMin(store);
                  const effectiveMinView = getEffectiveMinOrderAmount(store, currentStandardMin);
                  return (
                    <div style={{ background: '#0b1120', padding: 10, borderRadius: 10, border: '1px solid #10b981' }}>
                      <div style={{ fontSize: 11, color: '#34d399', fontWeight: 600, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 4 }}>
                        <span>📉 8. Min summa</span>
                        <span style={{
                          fontSize: 10,
                          fontWeight: 700,
                          padding: '1px 6px',
                          borderRadius: 4,
                          background: isStdMinView ? 'rgba(34, 197, 94, 0.15)' : 'rgba(16, 185, 129, 0.15)',
                          color: isStdMinView ? '#4ade80' : '#34d399'
                        }}>
                          {isStdMinView ? '⚡ Standart' : '🏢 Alohida'}
                        </span>
                      </div>
                      <div style={{ fontSize: 14, fontWeight: 800, color: effectiveMinView ? '#34d399' : '#94a3b8', marginTop: 4 }}>
                        {effectiveMinView
                          ? `${effectiveMinView.toLocaleString('ru-RU')} so'm`
                          : '— (Cheklov yo\'q)'}
                      </div>
                      <div style={{ fontSize: 10, color: '#64748b', marginTop: 2 }}>
                        Eng kam xarid chegarasi
                      </div>
                    </div>
                  );
                })()}

                {/* 9. Max summa (Sotib olish eng yuqori chegarasi) */}
                {(() => {
                  const isStdMaxView = isStoreUsingStandardMax(store);
                  const effectiveMaxView = getEffectiveMaxOrderAmount(store, currentStandardMax);
                  return (
                    <div style={{ background: '#0b1120', padding: 10, borderRadius: 10, border: '1px solid #f97316' }}>
                      <div style={{ fontSize: 11, color: '#fb923c', fontWeight: 600, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 4 }}>
                        <span>📈 9. Max summa</span>
                        <span style={{
                          fontSize: 10,
                          fontWeight: 700,
                          padding: '1px 6px',
                          borderRadius: 4,
                          background: isStdMaxView ? 'rgba(34, 197, 94, 0.15)' : 'rgba(249, 115, 22, 0.15)',
                          color: isStdMaxView ? '#4ade80' : '#fb923c'
                        }}>
                          {isStdMaxView ? '⚡ Standart' : '🏢 Alohida'}
                        </span>
                      </div>
                      <div style={{ fontSize: 14, fontWeight: 800, color: effectiveMaxView ? '#fb923c' : '#94a3b8', marginTop: 4 }}>
                        {effectiveMaxView
                          ? `${effectiveMaxView.toLocaleString('ru-RU')} so'm`
                          : '— (Cheklov yo\'q)'}
                      </div>
                      <div style={{ fontSize: 10, color: '#64748b', marginTop: 2 }}>
                        Eng yuqori xarid chegarasi
                      </div>
                    </div>
                  );
                })()}

                {/* 10. Do'konni Majburlab Yopish */}
                <div style={{
                  background: store.isForceClosed ? 'rgba(239, 68, 68, 0.08)' : '#0b1120',
                  padding: 14,
                  borderRadius: 10,
                  border: store.isForceClosed ? '1.5px solid #ef4444' : '1px solid #334155',
                  gridColumn: '1 / -1'
                }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8, flexWrap: 'wrap', gap: 6 }}>
                    <div style={{ fontSize: 13, color: store.isForceClosed ? '#f87171' : '#f8fafc', fontWeight: 700, display: 'flex', alignItems: 'center', gap: 8 }}>
                      <span>🚫 10. Do'konni Majburlab Yopish</span>
                      <span style={{
                        fontSize: 10,
                        fontWeight: 800,
                        padding: '2px 8px',
                        borderRadius: 6,
                        background: store.isForceClosed ? 'rgba(239, 68, 68, 0.25)' : 'rgba(34, 197, 94, 0.2)',
                        color: store.isForceClosed ? '#fca5a5' : '#4ade80',
                        border: store.isForceClosed ? '1px solid #ef4444' : '1px solid #22c55e'
                      }}>
                        {store.isForceClosed ? '🚫 MAJBURLAB YOPILGAN' : '🟢 OCHIQ VA FAOL'}
                      </span>
                    </div>
                    <div style={{ fontSize: 11, color: '#94a3b8' }}>
                      {store.isForceClosed ? "Mijozlarga (login/nologin) ko'rinmaydi. Tizimdan o'chirilmagan." : "Mijozlarga ko'rinadi va faol."}
                    </div>
                  </div>

                  <div style={{ display: 'flex', gap: 10, alignItems: 'center', marginTop: 6 }}>
                    <button
                      type="button"
                      onClick={async () => {
                        if (store.isForceClosed) return;
                        try {
                          await onUpdate({ ...store, isForceClosed: true });
                          toast.success(`"${store.name}" majburlab yopildi! Mijozlarga ko'rinmaydi 🚫`);
                        } catch (e) {
                          toast.error("Xatolik yuz berdi");
                        }
                      }}
                      style={{
                        flex: 1,
                        padding: '10px 16px',
                        borderRadius: 8,
                        border: store.isForceClosed ? '2px solid #ef4444' : '1px solid #475569',
                        background: store.isForceClosed ? '#ef4444' : 'rgba(239, 68, 68, 0.12)',
                        color: store.isForceClosed ? '#ffffff' : '#fca5a5',
                        fontWeight: 800,
                        fontSize: 13,
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: 6,
                        boxShadow: store.isForceClosed ? '0 0 12px rgba(239, 68, 68, 0.5)' : 'none',
                        transition: 'all 0.15s ease'
                      }}
                    >
                      <span>🚫 Majburlab yopish</span>
                      {store.isForceClosed && <span>✓</span>}
                    </button>

                    <button
                      type="button"
                      onClick={async () => {
                        if (!store.isForceClosed) return;
                        try {
                          await onUpdate({ ...store, isForceClosed: false });
                          toast.success(`"${store.name}" ochildi va faollashtirildi! ✅`);
                        } catch (e) {
                          toast.error("Xatolik yuz berdi");
                        }
                      }}
                      style={{
                        flex: 1,
                        padding: '10px 16px',
                        borderRadius: 8,
                        border: !store.isForceClosed ? '2px solid #22c55e' : '1px solid #475569',
                        background: !store.isForceClosed ? '#22c55e' : 'rgba(34, 197, 94, 0.12)',
                        color: !store.isForceClosed ? '#ffffff' : '#86efac',
                        fontWeight: 800,
                        fontSize: 13,
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: 6,
                        boxShadow: !store.isForceClosed ? '0 0 12px rgba(34, 197, 94, 0.5)' : 'none',
                        transition: 'all 0.15s ease'
                      }}
                    >
                      <span>🟢 Ochish</span>
                      {!store.isForceClosed && <span>✓</span>}
                    </button>
                  </div>
                </div>

                {/* 11. Ish vaqti (Eng oxirgi parametr) */}
                <div style={{ background: '#0b1120', padding: 12, borderRadius: 10, border: '1px solid #0ea5e9', gridColumn: '1 / -1' }}>
                  <div style={{ fontSize: 11, color: '#38bdf8', fontWeight: 600, display: 'flex', alignItems: 'center', gap: 6 }}>
                    ⏰ 11. Ish vaqti
                  </div>
                  <div style={{ fontSize: 14, fontWeight: 800, color: '#38bdf8', marginTop: 3 }}>
                    {formatHoursString(store.hours)}
                  </div>
                </div>

              </div>
            </div>

            {/* 3. ENG PASTKI QISMIDA 2 TA BUTTON: 1-BUTTON [EDIT], 2-BUTTON [DEL] */}
            <div style={{ display: 'flex', gap: 12, borderTop: '1px solid #1e293b', paddingTop: 16, marginTop: 4 }}>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => setIsEditing(true)}
                style={{ flex: 1, padding: '12px 20px', fontSize: 15, fontWeight: 700, background: '#0ea5e9', borderColor: '#0ea5e9', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8 }}
              >
                <Edit3 size={18}/> [EDIT] Tahrirlash
              </button>

              <button
                type="button"
                className="btn btn-danger"
                onClick={() => onDeleteRequest(store)}
                style={{ flex: 1, padding: '12px 20px', fontSize: 15, fontWeight: 700, background: '#ef4444', borderColor: '#ef4444', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8 }}
              >
                <Trash2 size={18}/> [DEL] O'chirish
              </button>
            </div>
          </div>
        ) : (
          /* ================= EDIT MODE ================= */
          <form onSubmit={handleSave} style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
            
            {/* ================= 1-QISM: ASOSIY MA'LUMOTLAR & AKKAUNT (KAM O'ZGARTIRILADIGAN) ================= */}
            <div style={{
              background: '#0f172a',
              border: '1px solid #334155',
              borderRadius: 14,
              padding: 16
            }}>
              <div style={{ marginBottom: 14, paddingBottom: 10, borderBottom: '1px solid #1e293b' }}>
                <div style={{ fontSize: 14, fontWeight: 800, color: '#38bdf8', display: 'flex', alignItems: 'center', gap: 8 }}>
                  <span>🔒 1-Qism: Asosiy Ma'lumotlar & Akkaunt</span>
                  <span style={{ fontSize: 11, fontWeight: 700, background: 'rgba(56, 189, 248, 0.15)', color: '#38bdf8', padding: '2px 8px', borderRadius: 6 }}>
                    Kam o'zgartiriladigan
                  </span>
                </div>
                <div style={{ fontSize: 12, color: '#94a3b8', marginTop: 2 }}>
                  Do'kon identifikatori, tizimga kirish logini va joylashuvi
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 14 }}>
                {/* 1. login */}
                <div className="form-group" style={{ margin: 0 }}>
                  <label className="form-label" style={{ fontWeight: 600, color: '#38bdf8' }}>1. Do'kon Logini (Unikal) *</label>
                  <input
                    type="text"
                    maxLength={32}
                    className="form-input"
                    value={login}
                    onChange={e => setLogin(e.target.value.toLowerCase().replace(/\s+/g, ''))}
                    required
                  />
                </div>

                {/* 2. password */}
                <div className="form-group" style={{ margin: 0 }}>
                  <label className="form-label" style={{ fontWeight: 600, color: '#38bdf8' }}>2. Do'kon Paroli *</label>
                  <input
                    type="text"
                    maxLength={32}
                    className="form-input"
                    value={password}
                    onChange={e => setPassword(e.target.value)}
                    required
                  />
                </div>

                {/* 3. nomi */}
                <div className="form-group" style={{ margin: 0 }}>
                  <label className="form-label" style={{ fontWeight: 600 }}>3. Do'kon nomi *</label>
                  <input
                    type="text"
                    maxLength={64}
                    className="form-input"
                    value={name}
                    onChange={e => setName(e.target.value.slice(0, 64))}
                    required
                  />
                </div>

                {/* 4. egasi */}
                <div className="form-group" style={{ margin: 0 }}>
                  <label className="form-label" style={{ fontWeight: 600 }}>4. Do'kon egasi</label>
                  <input
                    type="text"
                    maxLength={32}
                    className="form-input"
                    value={owner}
                    onChange={e => setOwner(e.target.value.slice(0, 32))}
                  />
                </div>

                {/* 5. phone */}
                <div className="form-group" style={{ margin: 0 }}>
                  <label className="form-label" style={{ fontWeight: 600 }}>5. Telefon (+998)</label>
                  <input
                    type="text"
                    className="form-input"
                    value={phone}
                    onChange={handlePhoneInput}
                  />
                </div>

                {/* 6. kodi */}
                <div className="form-group" style={{ margin: 0 }}>
                  <label className="form-label" style={{ fontWeight: 600 }}>6. Kodi (max 2 simvol)</label>
                  <input
                    type="text"
                    maxLength={2}
                    className="form-input"
                    value={kodi}
                    onChange={e => setKodi(e.target.value.slice(0, 2))}
                  />
                </div>

                {/* 7. ID start */}
                <div className="form-group" style={{ margin: 0 }}>
                  <label className="form-label" style={{ fontWeight: 600 }}>7. ID Start (5 xonali)</label>
                  <input
                    type="text"
                    maxLength={5}
                    className="form-input"
                    value={idStart}
                    onChange={e => setIdStart(e.target.value.replace(/\D/g, '').slice(0, 5))}
                    onBlur={() => setIdStart(prev => prev ? prev.padStart(5, '0') : '00000')}
                  />
                </div>

                {/* 8. ID stop */}
                <div className="form-group" style={{ margin: 0 }}>
                  <label className="form-label" style={{ fontWeight: 600 }}>8. ID Stop (5 xonali)</label>
                  <input
                    type="text"
                    maxLength={5}
                    className="form-input"
                    value={idStop}
                    onChange={e => setIdStop(e.target.value.replace(/\D/g, '').slice(0, 5))}
                    onBlur={() => setIdStop(prev => prev ? prev.padStart(5, '0') : '00000')}
                  />
                </div>

                {/* 9. list nomi */}
                <div className="form-group" style={{ margin: 0 }}>
                  <label className="form-label" style={{ fontWeight: 600 }}>9. List nomi (max 16 simvol)</label>
                  <input
                    type="text"
                    maxLength={16}
                    className="form-input"
                    value={listName}
                    onChange={e => setListName(e.target.value.slice(0, 16))}
                  />
                </div>

                {/* 10. joyi / Manzil */}
                <div className="form-group" style={{ margin: 0, gridColumn: '1 / -1' }}>
                  <label className="form-label" style={{ fontWeight: 600 }}>10. Joyi / Manzil</label>
                  <input
                    type="text"
                    maxLength={64}
                    className="form-input"
                    value={address}
                    onChange={e => setAddress(e.target.value.slice(0, 64))}
                  />
                </div>

                {/* 11. Lokatsiya */}
                <div className="form-group" style={{ margin: 0, gridColumn: '1 / -1', background: '#0b1120', padding: 12, borderRadius: 10, border: '1px solid #1e293b' }}>
                  <label className="form-label" style={{ fontWeight: 600, color: '#f8fafc', marginBottom: 6 }}>11. Lokatsiya (Xaritadan tanlash)</label>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
                    <button
                      type="button"
                      className="btn btn-primary"
                      onClick={onOpenMapPicker}
                      style={{ background: '#0ea5e9', borderColor: '#0ea5e9' }}
                    >
                      <MapPin size={16}/> 🗺️ Xaritadan tanlash
                    </button>
                    {location ? (
                      <div style={{ color: '#4ade80', fontSize: 13, fontFamily: 'monospace', fontWeight: 600 }}>
                        ✅ Lat: {location.lat.toFixed(5)}, Lng: {location.lng.toFixed(5)}
                      </div>
                    ) : (
                      <div style={{ color: '#f87171', fontSize: 13 }}>⚠️ Lokatsiya tanlanmagan</div>
                    )}
                  </div>
                </div>

                {/* 12. Transport turlari */}
                <div className="form-group" style={{ margin: 0, gridColumn: '1 / -1', background: '#0b1120', padding: 14, borderRadius: 10, border: '1px solid #38bdf8' }}>
                  <label className="form-label" style={{ fontWeight: 700, color: '#38bdf8', marginBottom: 4, display: 'block' }}>
                    🚚 Ruxsat berilgan transport turlari (bir nechta tanlash mumkin) *
                  </label>
                  <p style={{ fontSize: 12, color: '#94a3b8', margin: '0 0 10px 0' }}>
                    Ushbu do'kondan buyurtma tushganda faqat belgilangan transportli kuryerlarga xabar boradi.
                  </p>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                    {TRANSPORT_OPTIONS.map(opt => {
                      const isSelected = transportTypes.includes(opt.id);
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => {
                            if (isSelected) {
                              if (transportTypes.length <= 1) {
                                toast.error("Kamida 1 ta transport turi tanlanishi kerak!");
                                return;
                              }
                              setTransportTypes(transportTypes.filter(x => x !== opt.id));
                            } else {
                              setTransportTypes([...transportTypes, opt.id]);
                            }
                          }}
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 6,
                            padding: '7px 14px',
                            borderRadius: 8,
                            fontSize: 13,
                            fontWeight: 700,
                            cursor: 'pointer',
                            border: isSelected ? '1px solid #38bdf8' : '1px solid #334155',
                            background: isSelected ? 'rgba(14, 165, 233, 0.25)' : '#1e293b',
                            color: isSelected ? '#38bdf8' : '#94a3b8',
                            transition: 'all 0.15s ease'
                          }}
                        >
                          <span>{opt.emoji}</span>
                          <span>{opt.label}</span>
                          {isSelected && <span style={{ color: '#38bdf8', fontWeight: 900 }}>✓</span>}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* 13. Rasmlar */}
                <div className="form-group" style={{ margin: 0, gridColumn: '1 / -1', background: '#0b1120', padding: 12, borderRadius: 10, border: '1px solid #1e293b' }}>
                  <label className="form-label" style={{ fontWeight: 600, color: '#f8fafc', marginBottom: 6 }}>13. Rasmlar (Mavjud + Yangi)</label>
                  
                  {existingImages.length > 0 && (
                    <div style={{ marginBottom: 10 }}>
                      <div style={{ fontSize: 12, color: '#94a3b8', marginBottom: 6 }}>Mavjud rasmlar:</div>
                      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                        {existingImages.map((src, idx) => (
                          <div key={idx} style={{ position: 'relative', width: 64, height: 64, borderRadius: 8, overflow: 'hidden', border: '1px solid #334155' }}>
                            <img src={src} alt="existing" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                            <button
                              type="button"
                              onClick={() => removeExistingImage(idx)}
                              style={{ position: 'absolute', top: 2, right: 2, background: 'rgba(239,68,68,0.9)', color: '#fff', border: 'none', borderRadius: '50%', width: 18, height: 18, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
                            >
                              <X size={12}/>
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  <input
                    type="file"
                    multiple
                    accept="image/*"
                    onChange={handleNewImagesChange}
                    className="form-input"
                    style={{ paddingTop: 8 }}
                  />

                  {newImagePreviews.length > 0 && (
                    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 10 }}>
                      {newImagePreviews.map((src, idx) => (
                        <div key={idx} style={{ position: 'relative', width: 64, height: 64, borderRadius: 8, overflow: 'hidden', border: '1px solid #0ea5e9' }}>
                          <img src={src} alt="new-preview" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                          <button
                            type="button"
                            onClick={() => removeNewImage(idx)}
                            style={{ position: 'absolute', top: 2, right: 2, background: 'rgba(239,68,68,0.9)', color: '#fff', border: 'none', borderRadius: '50%', width: 18, height: 18, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
                          >
                            <X size={12}/>
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* 13. izoh */}
                <div className="form-group" style={{ margin: 0, gridColumn: '1 / -1' }}>
                  <label className="form-label" style={{ fontWeight: 600 }}>13. Izoh</label>
                  <textarea
                    maxLength={128}
                    className="form-textarea"
                    value={comment}
                    onChange={e => setComment(e.target.value.slice(0, 128))}
                    style={{ minHeight: 60 }}
                  />
                </div>
              </div>
            </div>

            {/* ================= 2-QISM: ISH TARTIBI, TO'LOVLAR & FOIZLAR (TEZ-TEZ TAHRIRLANADIGAN) ================= */}
            <div style={{
              background: '#0f172a',
              border: '1px solid #f59e0b',
              borderRadius: 14,
              padding: 16
            }}>
              <div style={{ marginBottom: 14, paddingBottom: 10, borderBottom: '1px solid #1e293b' }}>
                <div style={{ fontSize: 14, fontWeight: 800, color: '#fbbf24', display: 'flex', alignItems: 'center', gap: 8 }}>
                  <span>⚡ 2-Qism: Ish Tartibi, To'lovlar & Foizlar</span>
                  <span style={{ fontSize: 11, fontWeight: 700, background: 'rgba(245, 158, 11, 0.15)', color: '#fbbf24', padding: '2px 8px', borderRadius: 6 }}>
                    Tez-tez tahrirlanadigan
                  </span>
                </div>
                <div style={{ fontSize: 12, color: '#94a3b8', marginTop: 2 }}>
                  Ish vaqti, tartib raqami, to'lov usullari, karta ma'lumotlari, do'kon foizi va yetkazish tarifi
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 14 }}>
                
                {/* Tartib raqami */}
                <div className="form-group" style={{ margin: 0 }}>
                  <label className="form-label" style={{ fontWeight: 600, color: '#f8fafc' }}>🔢 1. Tartib Raqami (1, 2, 3...)</label>
                  <input
                    type="number"
                    min={1}
                    max={999}
                    className="form-input"
                    value={sortOrder}
                    onChange={e => setSortOrder(parseInt(e.target.value, 10) || 1)}
                  />
                </div>

                {/* Naqd va Karta yonma-yon */}
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, gridColumn: '1 / -1' }}>
                  <div className="form-group" style={{ margin: 0 }}>
                    <label className="form-label" style={{ fontWeight: 600, fontSize: 13, marginBottom: 4 }}>2. Naqd pul</label>
                    <button
                      type="button"
                      onClick={() => setAllowCash(!allowCash)}
                      style={{
                        width: '100%',
                        height: 38,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: 8,
                        borderRadius: 8,
                        background: '#0b1120',
                        border: `1px solid ${allowCash ? '#22c55e' : '#334155'}`,
                        cursor: 'pointer',
                        transition: 'all 0.15s ease',
                        userSelect: 'none',
                        padding: '0 10px'
                      }}
                    >
                      <span style={{
                        fontSize: 14,
                        fontWeight: 800,
                        color: allowCash ? '#22c55e' : '#94a3b8',
                        letterSpacing: '0.5px'
                      }}>
                        {allowCash ? 'ON (Yoqilgan)' : 'OFF (O\'chirilgan)'}
                      </span>
                      {allowCash ? (
                        <ToggleRight size={24} color="#22c55e" strokeWidth={2.2} />
                      ) : (
                        <ToggleLeft size={24} color="#64748b" strokeWidth={2.2} />
                      )}
                    </button>
                  </div>

                  <div className="form-group" style={{ margin: 0 }}>
                    <label className="form-label" style={{ fontWeight: 600, fontSize: 13, marginBottom: 4 }}>3. Karta to'lovi</label>
                    <button
                      type="button"
                      onClick={() => setAllowCard(!allowCard)}
                      style={{
                        width: '100%',
                        height: 38,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: 8,
                        borderRadius: 8,
                        background: '#0b1120',
                        border: `1px solid ${allowCard ? '#22c55e' : '#334155'}`,
                        cursor: 'pointer',
                        transition: 'all 0.15s ease',
                        userSelect: 'none',
                        padding: '0 10px'
                      }}
                    >
                      <span style={{
                        fontSize: 14,
                        fontWeight: 800,
                        color: allowCard ? '#22c55e' : '#94a3b8',
                        letterSpacing: '0.5px'
                      }}>
                        {allowCard ? 'ON (Yoqilgan)' : 'OFF (O\'chirilgan)'}
                      </span>
                      {allowCard ? (
                        <ToggleRight size={24} color="#22c55e" strokeWidth={2.2} />
                      ) : (
                        <ToggleLeft size={24} color="#64748b" strokeWidth={2.2} />
                      )}
                    </button>
                  </div>
                </div>

                {/* Karta raqami */}
                <div className="form-group" style={{ margin: 0 }}>
                  <label className="form-label" style={{ fontWeight: 600, color: '#38bdf8' }}>💳 4. Karta raqami (16 xonali)</label>
                  <input
                    type="text"
                    maxLength={19}
                    className="form-input"
                    placeholder="8600 1234 5678 9012"
                    value={cardNumber}
                    onChange={e => {
                      const raw = e.target.value.replace(/\D/g, '').slice(0, 16);
                      const formatted = raw.replace(/(\d{4})(?=\d)/g, '$1 ');
                      setCardNumber(formatted);
                    }}
                    style={{ fontFamily: 'monospace', letterSpacing: '1px', fontWeight: 700 }}
                  />
                </div>

                {/* Karta egasi */}
                <div className="form-group" style={{ margin: 0 }}>
                  <label className="form-label" style={{ fontWeight: 600, color: '#38bdf8' }}>👤 5. Karta egasi ISMI (F.I.SH)</label>
                  <input
                    type="text"
                    maxLength={48}
                    className="form-input"
                    placeholder="ALISHER VALIEV"
                    value={cardHolderName}
                    onChange={e => setCardHolderName(e.target.value.toUpperCase().slice(0, 48))}
                    style={{ textTransform: 'uppercase', fontWeight: 600 }}
                  />
                </div>

                {/* 6. Yetkazib Berish Narxi (Kompakt) */}
                <div className="form-group" style={{ background: '#0b1120', padding: 12, borderRadius: 10, border: useStandardDelivery ? '1px solid rgba(34, 197, 94, 0.4)' : '1px solid rgba(14, 165, 233, 0.4)', margin: 0 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6, flexWrap: 'wrap', gap: 6 }}>
                    <label className="form-label" style={{ fontWeight: 600, color: '#f8fafc', margin: 0, fontSize: 13, display: 'flex', alignItems: 'center', gap: 6 }}>
                      <Truck size={14} color="#38bdf8" /> 6. Yetkazib berish narxi (so'm)
                    </label>
                    <span style={{
                      fontSize: 10,
                      fontWeight: 700,
                      padding: '1px 6px',
                      borderRadius: 4,
                      background: useStandardDelivery ? 'rgba(34, 197, 94, 0.15)' : 'rgba(56, 189, 248, 0.15)',
                      color: useStandardDelivery ? '#4ade80' : '#38bdf8'
                    }}>
                      {useStandardDelivery ? '⚡ Standart' : '🏢 Alohida'}
                    </span>
                  </div>

                  <div style={{ display: 'flex', gap: 8, alignItems: 'stretch' }}>
                    <div style={{ flex: 1, position: 'relative' }}>
                      <input
                        type="text"
                        inputMode="numeric"
                        className="form-input"
                        placeholder={`Masalan: ${currentStandardFee}`}
                        value={deliveryFeeStr}
                        onChange={e => {
                          const val = e.target.value.replace(/\D/g, '');
                          setDeliveryFeeStr(val);
                          setUseStandardDelivery(false);
                        }}
                        style={{
                          background: '#1e293b',
                          borderColor: useStandardDelivery ? '#22c55e' : '#38bdf8',
                          color: '#f8fafc',
                          fontWeight: 700,
                          fontSize: 14,
                          height: 38
                        }}
                      />
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        setUseStandardDelivery(true);
                        setDeliveryFeeStr(String(currentStandardFee));
                        toast.success(`Standart tarif (${currentStandardFee.toLocaleString('ru-RU')} so'm) o'rnatildi`);
                      }}
                      className="btn"
                      style={{
                        height: 38,
                        padding: '0 12px',
                        background: useStandardDelivery ? '#22c55e' : '#1e293b',
                        color: useStandardDelivery ? '#ffffff' : '#38bdf8',
                        border: useStandardDelivery ? '1px solid #22c55e' : '1px solid #0ea5e9',
                        fontWeight: 800,
                        fontSize: 12,
                        display: 'flex',
                        alignItems: 'center',
                        gap: 4,
                        cursor: 'pointer',
                        borderRadius: 8,
                        whiteSpace: 'nowrap'
                      }}
                      title="Standart tarifga tenglashtirish"
                    >
                      ⚡ STD ({currentStandardFee.toLocaleString('ru-RU')})
                    </button>
                  </div>
                </div>

                {/* 7. Do'kon Komissiya Foizi (Kompakt) */}
                <div className="form-group" style={{ background: '#0b1120', padding: 12, borderRadius: 10, border: useStandardPercent ? '1px solid rgba(34, 197, 94, 0.4)' : '1px solid rgba(168, 85, 247, 0.4)', margin: 0 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6, flexWrap: 'wrap', gap: 6 }}>
                    <label className="form-label" style={{ fontWeight: 600, color: '#f8fafc', margin: 0, fontSize: 13, display: 'flex', alignItems: 'center', gap: 6 }}>
                      <Percent size={14} color="#c084fc" /> 7. Do'kon Komissiyasi (%)
                    </label>
                    <span style={{
                      fontSize: 10,
                      fontWeight: 700,
                      padding: '1px 6px',
                      borderRadius: 4,
                      background: useStandardPercent ? 'rgba(34, 197, 94, 0.15)' : 'rgba(168, 85, 247, 0.15)',
                      color: useStandardPercent ? '#4ade80' : '#c084fc'
                    }}>
                      {useStandardPercent ? `⚡ Standart (${currentStandardCommission}%)` : '🏢 Alohida'}
                    </span>
                  </div>

                  <div style={{ display: 'flex', gap: 8, alignItems: 'stretch' }}>
                    <div style={{ flex: 1, position: 'relative' }}>
                      <input
                        type="number"
                        min={0}
                        max={100}
                        step={0.5}
                        className="form-input"
                        placeholder={`Masalan: ${currentStandardCommission}`}
                        value={storePercentStr}
                        onChange={e => {
                          setStorePercentStr(e.target.value);
                          setUseStandardPercent(false);
                        }}
                        style={{
                          background: '#1e293b',
                          borderColor: useStandardPercent ? '#22c55e' : '#a855f7',
                          color: '#f8fafc',
                          fontWeight: 700,
                          fontSize: 14,
                          height: 38
                        }}
                      />
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        setUseStandardPercent(true);
                        setStorePercentStr(String(currentStandardCommission));
                        toast.success(`Standart do'kon foizi (${currentStandardCommission}%) o'rnatildi`);
                      }}
                      className="btn"
                      style={{
                        height: 38,
                        padding: '0 12px',
                        background: useStandardPercent ? '#22c55e' : '#1e293b',
                        color: useStandardPercent ? '#ffffff' : '#c084fc',
                        border: useStandardPercent ? '1px solid #22c55e' : '1px solid #a855f7',
                        fontWeight: 800,
                        fontSize: 12,
                        display: 'flex',
                        alignItems: 'center',
                        gap: 4,
                        cursor: 'pointer',
                        borderRadius: 8,
                        whiteSpace: 'nowrap'
                      }}
                      title="Standart foizga tenglashtirish"
                    >
                      ⚡ STD ({currentStandardCommission}%)
                    </button>
                  </div>
                </div>

                {/* 8. Min summa (Eng kam sotib olish narx chegarasi) */}
                <div className="form-group" style={{ background: '#0b1120', padding: 12, borderRadius: 10, border: useStandardMinOrder ? '1px solid rgba(34, 197, 94, 0.4)' : '1px solid rgba(16, 185, 129, 0.4)', margin: 0 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6, flexWrap: 'wrap', gap: 6 }}>
                    <label className="form-label" style={{ fontWeight: 600, color: '#34d399', margin: 0, fontSize: 13, display: 'flex', alignItems: 'center', gap: 6 }}>
                      <span>📉 8. Min summa (so'm)</span>
                    </label>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                      <span style={{
                        fontSize: 10,
                        fontWeight: 700,
                        padding: '1px 6px',
                        borderRadius: 4,
                        background: useStandardMinOrder ? 'rgba(34, 197, 94, 0.15)' : 'rgba(16, 185, 129, 0.15)',
                        color: useStandardMinOrder ? '#4ade80' : '#34d399'
                      }}>
                        {useStandardMinOrder ? '⚡ Standart' : '🏢 Alohida'}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setUseStandardMinOrder(false);
                          setMinOrderAmountStr('-');
                        }}
                        style={{
                          background: !useStandardMinOrder && minOrderAmountStr === '-' ? 'rgba(16, 185, 129, 0.2)' : 'rgba(255,255,255,0.05)',
                          border: '1px solid rgba(16, 185, 129, 0.3)',
                          color: !useStandardMinOrder && minOrderAmountStr === '-' ? '#34d399' : '#94a3b8',
                          padding: '1px 8px',
                          borderRadius: 4,
                          fontSize: 11,
                          fontWeight: 700,
                          cursor: 'pointer'
                        }}
                        title="Alohida cheklovsiz qilish"
                      >
                        Cheklovsiz (-)
                      </button>
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: 8, alignItems: 'stretch' }}>
                    <div style={{ flex: 1 }}>
                      <input
                        type="text"
                        className="form-input"
                        placeholder={currentStandardMin ? `Standart: ${currentStandardMin}` : 'Masalan: 50000 yoki -'}
                        value={minOrderAmountStr}
                        onChange={e => {
                          const val = e.target.value.trim();
                          setUseStandardMinOrder(false);
                          if (val === '-' || val === '') {
                            setMinOrderAmountStr(val);
                          } else {
                            const raw = val.replace(/\D/g, '');
                            setMinOrderAmountStr(raw);
                          }
                        }}
                        style={{
                          background: '#1e293b',
                          borderColor: useStandardMinOrder ? '#22c55e' : '#10b981',
                          color: useStandardMinOrder ? '#4ade80' : '#34d399',
                          fontWeight: 700,
                          fontSize: 14,
                          height: 38
                        }}
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setUseStandardMinOrder(true);
                        setMinOrderAmountStr(currentStandardMin && currentStandardMin > 0 ? String(currentStandardMin) : '-');
                        toast.success(`Standart min summa (${currentStandardMin && currentStandardMin > 0 ? `${currentStandardMin.toLocaleString('ru-RU')} so'm` : 'Cheklovsiz'}) o'rnatildi`);
                      }}
                      className="btn"
                      style={{
                        height: 38,
                        padding: '0 10px',
                        background: useStandardMinOrder ? '#22c55e' : '#1e293b',
                        color: useStandardMinOrder ? '#ffffff' : '#4ade80',
                        border: useStandardMinOrder ? '1px solid #22c55e' : '1px solid #10b981',
                        fontWeight: 800,
                        fontSize: 12,
                        display: 'flex',
                        alignItems: 'center',
                        gap: 4,
                        cursor: 'pointer',
                        borderRadius: 8,
                        whiteSpace: 'nowrap'
                      }}
                      title="Standart min summaga tenglashtirish"
                    >
                      ⚡ STD ({currentStandardMin && currentStandardMin > 0 ? currentStandardMin.toLocaleString('ru-RU') : '-'})
                    </button>
                  </div>
                  <div style={{ fontSize: 11, color: '#94a3b8', marginTop: 4 }}>
                    Mijoz buyurtma bera oladigan <strong>eng kam</strong> mahsulot summasi. <code>⚡ STD</code> bo'lsa umumiy standartga ulanadi.
                  </div>
                </div>

                {/* 9. Max summa (Eng yuqori sotib olish narx chegarasi) */}
                <div className="form-group" style={{ background: '#0b1120', padding: 12, borderRadius: 10, border: useStandardMaxOrder ? '1px solid rgba(34, 197, 94, 0.4)' : '1px solid rgba(249, 115, 22, 0.4)', margin: 0 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6, flexWrap: 'wrap', gap: 6 }}>
                    <label className="form-label" style={{ fontWeight: 600, color: '#fb923c', margin: 0, fontSize: 13, display: 'flex', alignItems: 'center', gap: 6 }}>
                      <span>📈 9. Max summa (so'm)</span>
                    </label>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                      <span style={{
                        fontSize: 10,
                        fontWeight: 700,
                        padding: '1px 6px',
                        borderRadius: 4,
                        background: useStandardMaxOrder ? 'rgba(34, 197, 94, 0.15)' : 'rgba(249, 115, 22, 0.15)',
                        color: useStandardMaxOrder ? '#4ade80' : '#fb923c'
                      }}>
                        {useStandardMaxOrder ? '⚡ Standart' : '🏢 Alohida'}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setUseStandardMaxOrder(false);
                          setMaxOrderAmountStr('-');
                        }}
                        style={{
                          background: !useStandardMaxOrder && maxOrderAmountStr === '-' ? 'rgba(249, 115, 22, 0.2)' : 'rgba(255,255,255,0.05)',
                          border: '1px solid rgba(249, 115, 22, 0.3)',
                          color: !useStandardMaxOrder && maxOrderAmountStr === '-' ? '#fb923c' : '#94a3b8',
                          padding: '1px 8px',
                          borderRadius: 4,
                          fontSize: 11,
                          fontWeight: 700,
                          cursor: 'pointer'
                        }}
                        title="Alohida cheklovsiz qilish"
                      >
                        Cheklovsiz (-)
                      </button>
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: 8, alignItems: 'stretch' }}>
                    <div style={{ flex: 1 }}>
                      <input
                        type="text"
                        className="form-input"
                        placeholder={currentStandardMax ? `Standart: ${currentStandardMax}` : 'Masalan: 5000000 yoki -'}
                        value={maxOrderAmountStr}
                        onChange={e => {
                          const val = e.target.value.trim();
                          setUseStandardMaxOrder(false);
                          if (val === '-' || val === '') {
                            setMaxOrderAmountStr(val);
                          } else {
                            const raw = val.replace(/\D/g, '');
                            setMaxOrderAmountStr(raw);
                          }
                        }}
                        style={{
                          background: '#1e293b',
                          borderColor: useStandardMaxOrder ? '#22c55e' : '#f97316',
                          color: useStandardMaxOrder ? '#4ade80' : '#fb923c',
                          fontWeight: 700,
                          fontSize: 14,
                          height: 38
                        }}
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setUseStandardMaxOrder(true);
                        setMaxOrderAmountStr(currentStandardMax && currentStandardMax > 0 ? String(currentStandardMax) : '-');
                        toast.success(`Standart max summa (${currentStandardMax && currentStandardMax > 0 ? `${currentStandardMax.toLocaleString('ru-RU')} so'm` : 'Cheklovsiz'}) o'rnatildi`);
                      }}
                      className="btn"
                      style={{
                        height: 38,
                        padding: '0 10px',
                        background: useStandardMaxOrder ? '#22c55e' : '#1e293b',
                        color: useStandardMaxOrder ? '#ffffff' : '#fb923c',
                        border: useStandardMaxOrder ? '1px solid #22c55e' : '1px solid #f97316',
                        fontWeight: 800,
                        fontSize: 12,
                        display: 'flex',
                        alignItems: 'center',
                        gap: 4,
                        cursor: 'pointer',
                        borderRadius: 8,
                        whiteSpace: 'nowrap'
                      }}
                      title="Standart max summaga tenglashtirish"
                    >
                      ⚡ STD ({currentStandardMax && currentStandardMax > 0 ? currentStandardMax.toLocaleString('ru-RU') : '-'})
                    </button>
                  </div>
                  <div style={{ fontSize: 11, color: '#94a3b8', marginTop: 4 }}>
                    Mijoz buyurtma bera oladigan <strong>eng yuqori</strong> mahsulot summasi. <code>⚡ STD</code> bo'lsa umumiy standartga ulanadi.
                  </div>
                </div>

                {/* 10. Do'konni Majburlab Yopish */}
                <div className="form-group" style={{
                  background: isForceClosed ? 'rgba(239, 68, 68, 0.08)' : '#0b1120',
                  padding: 12,
                  borderRadius: 10,
                  border: isForceClosed ? '1.5px solid #ef4444' : '1px solid #334155',
                  gridColumn: '1 / -1',
                  margin: 0
                }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6, flexWrap: 'wrap', gap: 6 }}>
                    <label className="form-label" style={{ fontWeight: 700, color: isForceClosed ? '#f87171' : '#f8fafc', margin: 0, fontSize: 13, display: 'flex', alignItems: 'center', gap: 6 }}>
                      <span>🚫 10. Do'konni Majburlab Yopish</span>
                    </label>
                    <span style={{
                      fontSize: 10,
                      fontWeight: 800,
                      padding: '2px 8px',
                      borderRadius: 6,
                      background: isForceClosed ? 'rgba(239, 68, 68, 0.25)' : 'rgba(34, 197, 94, 0.2)',
                      color: isForceClosed ? '#fca5a5' : '#4ade80',
                      border: isForceClosed ? '1px solid #ef4444' : '1px solid #22c55e'
                    }}>
                      {isForceClosed ? '🚫 MAJBURLAB YOPILGAN' : '🟢 OCHIQ VA FAOL'}
                    </span>
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, marginTop: 8 }}>
                    <button
                      type="button"
                      onClick={() => setIsForceClosed(true)}
                      style={{
                        height: 40,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: 8,
                        borderRadius: 8,
                        background: isForceClosed ? '#ef4444' : 'rgba(239, 68, 68, 0.1)',
                        border: isForceClosed ? '2px solid #ef4444' : '1px solid #475569',
                        color: isForceClosed ? '#ffffff' : '#fca5a5',
                        fontWeight: 800,
                        fontSize: 13,
                        cursor: 'pointer',
                        boxShadow: isForceClosed ? '0 0 12px rgba(239, 68, 68, 0.5)' : 'none',
                        transition: 'all 0.15s ease'
                      }}
                    >
                      <span>🚫 Majburlab yopish</span>
                      {isForceClosed && <span>✓</span>}
                    </button>

                    <button
                      type="button"
                      onClick={() => setIsForceClosed(false)}
                      style={{
                        height: 40,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: 8,
                        borderRadius: 8,
                        background: !isForceClosed ? '#22c55e' : 'rgba(34, 197, 94, 0.1)',
                        border: !isForceClosed ? '2px solid #22c55e' : '1px solid #475569',
                        color: !isForceClosed ? '#ffffff' : '#86efac',
                        fontWeight: 800,
                        fontSize: 13,
                        cursor: 'pointer',
                        boxShadow: !isForceClosed ? '0 0 12px rgba(34, 197, 94, 0.5)' : 'none',
                        transition: 'all 0.15s ease'
                      }}
                    >
                      <span>🟢 Ochish</span>
                      {!isForceClosed && <span>✓</span>}
                    </button>
                  </div>
                  <div style={{ fontSize: 11, color: '#94a3b8', marginTop: 6 }}>
                    Agar do'kon majburlab yopilsa tizimdan o'chib ketmaydi, faqat mijozlarga (login/nologin) ko'rinmay qoladi.
                  </div>
                </div>

                {/* 11. Ish vaqti (Eng oxirgi parametr) */}
                <div className="form-group" style={{ margin: 0, gridColumn: '1 / -1' }}>
                  <label className="form-label" style={{ fontWeight: 600, color: '#38bdf8' }}>⏰ 11. Ish vaqti (masalan: 08:00 - 23:00 / 24/7)</label>
                  <input
                    type="text"
                    className="form-input"
                    placeholder="08:00 - 23:00"
                    value={hours}
                    onChange={e => setHours(e.target.value)}
                    onBlur={() => { if (hours.trim()) setHours(formatHoursString(hours)); }}
                  />
                  <div style={{ fontSize: 11, color: '#94a3b8', marginTop: 4 }}>
                    Do'konning kunlik ish grafigi (Mijozlarga ochiq/yopiqligini ko'rsatadi).
                  </div>
                </div>

              </div>
            </div>

            <div style={{ display: 'flex', gap: 12, justifyContent: 'flex-end', borderTop: '1px solid #1e293b', paddingTop: 16 }}>
              <button type="button" className="btn btn-ghost" onClick={() => setIsEditing(false)} disabled={saving}>
                Bekor qilish
              </button>
              <button type="submit" className={`btn btn-primary ${saving ? 'btn-loading' : ''}`} disabled={saving} style={{ background: '#0ea5e9', borderColor: '#0ea5e9' }}>
                {saving ? <span className="spinner"/> : <Save size={16}/>}
                {saving ? 'Saqlanmoqda...' : 'O\'zgarishlarni Saqlash'}
              </button>
            </div>
          </form>
        )}

      </div>
    </div>
  );
};

/* MapPickerModal for interactive store location selection */
const MapPickerModal: React.FC<{
  isOpen: boolean;
  onClose: () => void;
  initialLocation: { lat: number; lng: number } | null;
  onSelectLocation: (loc: { lat: number; lng: number }, address?: string) => void;
}> = ({ isOpen, onClose, initialLocation, onSelectLocation }) => {
  const mapRef = useRef<any>(null);
  const markerRef = useRef<any>(null);
  const mapContainerRef = useRef<HTMLDivElement>(null);
  const [selectedPos, setSelectedPos] = useState<{ lat: number; lng: number }>(
    initialLocation || { lat: 41.2995, lng: 69.2401 }
  );
  const [locating, setLocating] = useState(false);

  useEffect(() => {
    if (!isOpen || !mapContainerRef.current) return;

    const L = (window as any).L;
    if (!L) return;

    const timer = setTimeout(() => {
      if (!mapRef.current && mapContainerRef.current) {
        const map = L.map(mapContainerRef.current).setView([selectedPos.lat, selectedPos.lng], 13);
        L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
          attribution: '© OpenStreetMap contributors'
        }).addTo(map);

        const marker = L.marker([selectedPos.lat, selectedPos.lng], { draggable: true }).addTo(map);
        markerRef.current = marker;

        marker.on('dragend', () => {
          const latLng = marker.getLatLng();
          setSelectedPos({ lat: latLng.lat, lng: latLng.lng });
        });

        map.on('click', (e: any) => {
          const { lat, lng } = e.latlng;
          marker.setLatLng([lat, lng]);
          setSelectedPos({ lat, lng });
        });

        mapRef.current = map;
      } else if (mapRef.current) {
        mapRef.current.invalidateSize();
      }
    }, 150);

    return () => {
      clearTimeout(timer);
      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  const handleCurrentGPS = () => {
    if (!navigator.geolocation) {
      toast.error('Geolocation qo\'llab-quvvatlanmaydi');
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = pos.coords.latitude;
        const lng = pos.coords.longitude;
        setSelectedPos({ lat, lng });
        if (mapRef.current && markerRef.current) {
          mapRef.current.setView([lat, lng], 15);
          markerRef.current.setLatLng([lat, lng]);
        }
        setLocating(false);
        toast.success('Hozirgi joyingiz aniqlandi!');
      },
      () => {
        setLocating(false);
        toast.error('GPS joylashuvni aniqlashda xato');
      }
    );
  };

  const handleConfirm = async () => {
    let addr = '';
    try {
      const res = await fetch(`https://geocode-maps.yandex.ru/1.x/?apikey=ada6b1c6-e5b3-4316-a8f4-61ff91cdb1e2&geocode=${selectedPos.lng},${selectedPos.lat}&format=json&lang=uz_UZ`);
      const data = await res.json();
      addr = data?.response?.GeoObjectCollection?.featureMember?.[0]?.GeoObject?.metaDataProperty?.GeocoderMetaData?.text || '';
    } catch {
      addr = `${selectedPos.lat.toFixed(5)}, ${selectedPos.lng.toFixed(5)}`;
    }
    onSelectLocation(selectedPos, addr);
    onClose();
  };

  if (!isOpen) return null;

  return (
    <div className="modal-overlay" style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.85)', zIndex: 2000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16 }}>
      <div className="modal" style={{ width: '100%', maxWidth: 720, background: '#151d2a', border: '1px solid #334155', borderRadius: 16, padding: 24, color: '#f8fafc', boxShadow: '0 25px 50px rgba(0,0,0,0.8)' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
          <h3 style={{ fontWeight: 800, fontSize: 18, display: 'flex', alignItems: 'center', gap: 8, margin: 0 }}>
            <MapPin size={22} color="#38bdf8" /> Xaritadan do'kon nuqtasini tanlang
          </h3>
          <button onClick={onClose} style={{ background: 'none', border: 'none', color: '#94a3b8', cursor: 'pointer', padding: 4 }}><X size={22}/></button>
        </div>
        <p style={{ fontSize: 13, color: '#94a3b8', marginBottom: 16, marginTop: 0 }}>
          Xaritaning istalgan joyiga bosing yoki qizil nuqtani surib kerakli do'kon joyini tanlang.
        </p>

        <div ref={mapContainerRef} style={{ height: 380, borderRadius: 12, overflow: 'hidden', marginBottom: 16, border: '1px solid #334155', background: '#0b0f19' }} />

        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
          <button type="button" className="btn btn-outline" onClick={handleCurrentGPS} disabled={locating} style={{ fontSize: 13, display: 'flex', alignItems: 'center', gap: 6 }}>
            <MapPin size={16}/> {locating ? 'GPS aniqlanmoqda...' : 'Hozirgi joyim (GPS)'}
          </button>
          <div style={{ fontSize: 13, fontFamily: 'monospace', color: '#38bdf8', background: 'rgba(56,189,248,0.1)', padding: '6px 12px', borderRadius: 8 }}>
            📍 Lat: {selectedPos.lat.toFixed(6)}, Lng: {selectedPos.lng.toFixed(6)}
          </div>
          <div style={{ display: 'flex', gap: 10 }}>
            <button type="button" className="btn btn-ghost" onClick={onClose}>Bekor qilish</button>
            <button type="button" className="btn btn-primary" onClick={handleConfirm} style={{ background: '#0ea5e9', borderColor: '#0ea5e9' }}>
              Nuqtani tanlash
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

const typeLabels: Record<string, string> = {
  ovqat: '🍽️ Ovqat',
  ichimlik: '🥤 Ichimlik',
  desert: '🍰 Desert',
};
const typeBadgeClass: Record<string, string> = {
  ovqat: 'ovqat', ichimlik: 'ichimlik', desert: 'desert',
};
const statusLabels: Record<string, { label: string; color: string; bg: string }> = {
  awaiting_payment: { label: '💳 Tasdiqlanish kutilmoqda', color: '#c084fc', bg: 'rgba(192,132,252,0.15)' },
  pending:          { label: '🔍 Kuryer qidirilmoqda',     color: '#38bdf8', bg: 'rgba(56,189,248,0.15)' },
  accepted:         { label: '🍳 Tayyorlanmoqda',          color: '#f59e0b', bg: 'rgba(245,158,11,0.15)' },
  picked_up:        { label: '🚴 Yetkazilmoqda',           color: '#a855f7', bg: 'rgba(168,85,247,0.15)' },
  delivered:        { label: '🎉 Yetkazildi',              color: '#22c55e', bg: 'rgba(34,197,94,0.15)' },
  cancelled:        { label: '❌ Bekor qilindi',           color: '#ef4444', bg: 'rgba(239,68,68,0.15)' },
  purged:           { label: '🗑️ Butunlay o\'chirilgan',   color: '#94a3b8', bg: 'rgba(148,163,184,0.15)' },
};

const AdminPage: React.FC = () => {
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState<AdminTab>('dashboard');
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);

  /* ---- Stores ---- */
  const [stores, setStores] = useState<StoreType[]>([]);
  const [selectedProductStoreFilter, setSelectedProductStoreFilter] = useState<string>(''); // Barchasi or specific storeId

  /* ---- Products ---- */
  const [products, setProducts] = useState<Product[]>([]);
  const [productsLoading, setProductsLoading] = useState(false);
  const [productSearch, setProductSearch] = useState('');
  const [productSortField, setProductSortField] = useState<'code' | 'category' | 'name' | 'imageFileName' | 'price' | 'store'>('store');
  const [productSortOrder, setProductSortOrder] = useState<'asc' | 'desc'>('asc');
  const [productDisplayLimit, setProductDisplayLimit] = useState<number>(100);
  const [showAddProduct, setShowAddProduct] = useState(false);
  const [isExcelImportOpen, setIsExcelImportOpen] = useState(false);
  const [selectedProductForDetail, setSelectedProductForDetail] = useState<{ product: Product; index: number } | null>(null);

  /* ---- Clear Store Products ---- */
  const [showClearStoreModal, setShowClearStoreModal] = useState<boolean>(false);
  const [clearTargetStoreId, setClearTargetStoreId] = useState<string>('');
  const [isClearingStoreProducts, setIsClearingStoreProducts] = useState<boolean>(false);

  /* ---- Export Products ---- */
  const [showExportModal, setShowExportModal] = useState<boolean>(false);
  const [exportTargetStoreId, setExportTargetStoreId] = useState<string>('all');
  const [exportMode, setExportMode] = useState<ProductExportMode>('zip_bundle');
  const [exportProgressText, setExportProgressText] = useState<string>('');
  const [isExporting, setIsExporting] = useState<boolean>(false);

  /* ---- Pending Price Edits ---- */
  const [pendingPriceProducts, setPendingPriceProducts] = useState<Product[]>([]);
  const [showOnlyPendingPrice, setShowOnlyPendingPrice] = useState<boolean>(false);

  useEffect(() => {
    const unsub = subscribePendingPriceProducts((prods) => {
      setPendingPriceProducts(prods);
    });
    return () => unsub();
  }, []);

  const storesWithPendingPrice = useMemo(() => {
    const sIds = new Set<string>();
    pendingPriceProducts.forEach(p => {
      if (p.storeId) {
        const matchStore = stores.find(s => s.id === p.storeId || (s.kodi && String(s.kodi) === String(p.storeId)));
        if (matchStore?.id) sIds.add(matchStore.id);
        else sIds.add(p.storeId);
      }
    });
    return Array.from(sIds);
  }, [pendingPriceProducts, stores]);

  const handleSort = (field: 'code' | 'category' | 'name' | 'imageFileName' | 'price' | 'store') => {
    if (productSortField === field) {
      setProductSortOrder(prev => prev === 'asc' ? 'desc' : 'asc');
    } else {
      setProductSortField(field);
      setProductSortOrder('asc');
    }
  };

  const filteredAndSortedProducts = useMemo(() => {
    if (!selectedProductStoreFilter && !showOnlyPendingPrice) {
      return [];
    }
    let list = showOnlyPendingPrice && !selectedProductStoreFilter ? [...pendingPriceProducts] : [...products];

    // Store filter
    if (selectedProductStoreFilter && selectedProductStoreFilter !== 'all') {
      const targetStore = stores.find(s => s.id === selectedProductStoreFilter);
      list = list.filter(p => {
        if (!p.storeId) return false;
        return p.storeId === selectedProductStoreFilter || (targetStore?.kodi && String(p.storeId) === String(targetStore.kodi));
      });
    }

    if (showOnlyPendingPrice) {
      list = list.filter(p => p.pendingEdit && p.pendingEdit.price !== undefined);
    }

    if (productSearch.trim()) {
      const q = productSearch.trim().toLowerCase();
      list = list.filter(p => {
        const code = (p.productCode || '').toLowerCase();
        const name = (p.name || '').toLowerCase();
        const category = (p.categoryName || '').toLowerCase();
        const imgName = (p.imageFileName || '').toLowerCase();
        const comment = (p.comment || p.description || '').toLowerCase();
        const priceStr = String(p.price || '').toLowerCase();
        return code.includes(q) || name.includes(q) || category.includes(q) || imgName.includes(q) || comment.includes(q) || priceStr.includes(q);
      });
    }

    list.sort((a, b) => {
      let result = 0;
      if (productSortField === 'code') {
        const codeA = (a.productCode || '').padStart(5, '0');
        const codeB = (b.productCode || '').padStart(5, '0');
        result = codeA.localeCompare(codeB, undefined, { numeric: true });
      } else if (productSortField === 'category') {
        const catA = (a.categoryName || '').toLowerCase();
        const catB = (b.categoryName || '').toLowerCase();
        result = catA.localeCompare(catB);
      } else if (productSortField === 'name') {
        const nameA = (a.name || '').toLowerCase();
        const nameB = (b.name || '').toLowerCase();
        result = nameA.localeCompare(nameB);
      } else if (productSortField === 'imageFileName') {
        const imgA = (a.imageFileName || '').toLowerCase();
        const imgB = (b.imageFileName || '').toLowerCase();
        result = imgA.localeCompare(imgB);
      } else if (productSortField === 'price') {
        const priceA = typeof a.price === 'number' ? a.price : (parseInt(String(a.price).replace(/\D/g, ''), 10) || 0);
        const priceB = typeof b.price === 'number' ? b.price : (parseInt(String(b.price).replace(/\D/g, ''), 10) || 0);
        result = priceA - priceB;
      } else if (productSortField === 'store') {
        const storeA = (stores.find(s => s.id === a.storeId || (s.kodi && String(s.kodi) === String(a.storeId)))?.name || a.storeId || '').toLowerCase();
        const storeB = (stores.find(s => s.id === b.storeId || (s.kodi && String(s.kodi) === String(b.storeId)))?.name || b.storeId || '').toLowerCase();
        result = storeA.localeCompare(storeB);
        if (result === 0) {
          const numA = parseInt(String(a.productCode || '').replace(/\D/g, ''), 10);
          const numB = parseInt(String(b.productCode || '').replace(/\D/g, ''), 10);
          if (!isNaN(numA) && !isNaN(numB)) {
            result = numA - numB;
          } else {
            result = (a.productCode || '').localeCompare(b.productCode || '');
          }
        }
      }

      return productSortOrder === 'asc' ? result : -result;
    });

    return list;
  }, [products, selectedProductStoreFilter, stores, productSearch, productSortField, productSortOrder]);

  const displayedProducts = useMemo(() => {
    return filteredAndSortedProducts.slice(0, productDisplayLimit);
  }, [filteredAndSortedProducts, productDisplayLimit]);

  useEffect(() => {
    setProductDisplayLimit(100);
  }, [selectedProductStoreFilter, productSearch, showOnlyPendingPrice]);

  const [productStoreId, setProductStoreId] = useState(''); // 1. Do'kon
  const [productCategoryId, setProductCategoryId] = useState(''); // 2. Kategoriya
  const [productCode, setProductCode] = useState(''); // 3. ID raqami (5 xonali)
  const [productName, setProductName] = useState(''); // 4. Nomi (max 128)
  const [productPrice, setProductPrice] = useState(''); // 5. Narxi (... so'm)
  const [productComment, setProductComment] = useState(''); // 6. Izoh
  const [productImageFileName, setProductImageFileName] = useState(''); // 7. Rasm fayl nomi
  const [productIsAvailable, setProductIsAvailable] = useState<boolean>(true); // 9. Mavjudligi
  const [productType, setProductType] = useState<'ovqat'|'ichimlik'|'desert'>('ovqat');
  const [productImage, setProductImage] = useState<File|null>(null); // 8. Rasm yuklang
  const [productImagePreview, setProductImagePreview] = useState('');
  const [addingProduct, setAddingProduct] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  /* ---- Categories ---- */
  const [categories, setCategories] = useState<Category[]>([]);
  const [showAddCategoryModal, setShowAddCategoryModal] = useState(false);

  /* ---- Courier users ---- */
  const [courierUsers, setCourierUsers] = useState<CourierUser[]>([]);
  const [usersLoading, setUsersLoading] = useState(false);
  const [showAddUser, setShowAddUser] = useState(false);
  const [courierUsername, setCourierUsername] = useState('');     // 1. Login (5-16 char)
  const [courierPassword, setCourierPassword] = useState('');     // 2. Parol (8-16 char)
  const [courierName, setCourierName] = useState('');             // 3. Ismi (max 32 char)
  const [courierTransportType, setCourierTransportType] = useState<TransportType>('Moto'); // Transport turi
  const [courierBirthDate, setCourierBirthDate] = useState('');   // 4. Tug'ilgan sanasi (YYYY-MM-DD)
  const [courierPhone, setCourierPhone] = useState('+998 ');       // 5. Tel
  const [courierRegNumber, setCourierRegNumber] = useState('');    // 6. Regist raqami (max 8)
  const [courierAvatarFile, setCourierAvatarFile] = useState<File|null>(null); // 7. Avatar (1:1 rasm, max 5mb)
  const [courierAvatarPreview, setCourierAvatarPreview] = useState('');
  const [courierComment, setCourierComment] = useState('');       // 8. Izoh (majburiy emas)
  const [courierIsPro, setCourierIsPro] = useState<boolean>(false); // Kuryer turi: Oddiy kuryer yoki Prokuryer
  const [addingUser, setAddingUser] = useState(false);
  const [selectedCourierModal, setSelectedCourierModal] = useState<CourierUser | null>(null);

  /* ---- Stores ---- */
  const [showAddStore, setShowAddStore] = useState(false);
  const [storeLogin, setStoreLogin] = useState(''); // 1. Login (unikal)
  const [storePassword, setStorePassword] = useState(''); // 2. Parol
  const [storeName, setStoreName] = useState(''); // 3. nomi (max 64)
  const [storeOwner, setStoreOwner] = useState(''); // 4. egasi (max 32)
  const [storePhone, setStorePhone] = useState('+998 '); // 5. tel
  const [storeComment, setStoreComment] = useState(''); // 6. izoh (max 128)
  const [storeAddress, setStoreAddress] = useState(''); // 7. joyi (max 64)
  const [storeKodi, setStoreKodi] = useState(''); // 8. kodi (max 2)
  const [storeListName, setStoreListName] = useState(''); // 9. list nomi (max 16)
  const [storeIdStart, setStoreIdStart] = useState(''); // 10. ID start (5 xonali)
  const [storeIdStop, setStoreIdStop] = useState(''); // 11. ID stop (5 xonali)
  const [storeAllowCash, setStoreAllowCash] = useState<boolean>(true); // 12. Naqd (on/off)
  const [storeAllowCard, setStoreAllowCard] = useState<boolean>(true); // 13. Karta (on/off)
  const [storeCardNumber, setStoreCardNumber] = useState(''); // Karta raqami (16 xonali)
  const [storeCardHolderName, setStoreCardHolderName] = useState(''); // Karta egasi (ISMI)
  const [storeLocation, setStoreLocation] = useState<{lat:number;lng:number}|null>(null); // 14. Lokatsiya
  const [showMapModal, setShowMapModal] = useState(false);
  const [storeImages, setStoreImages] = useState<File[]>([]); // 15. rasmlar (max 5mb)
  const [storeImagePreviews, setStoreImagePreviews] = useState<string[]>([]);
  const [storeType, setStoreType] = useState<'restaurant'|'cafe'|'shop'>('restaurant');
  const [storeHours, setStoreHours] = useState('');
  const [storeIsForceClosed, setStoreIsForceClosed] = useState<boolean>(false);
  const [storeSortOrder, setStoreSortOrder] = useState<number>(1); // Tartib raqami (1, 2, 3...)
  const [storeTransportTypes, setStoreTransportTypes] = useState<string[]>(['Velo', 'Skuter', 'Moto', 'Avto']); // Transport turlari
  const [storeDeliveryFee, setStoreDeliveryFee] = useState('');
  const [storeUseStandardDelivery, setStoreUseStandardDelivery] = useState<boolean>(true);
  const [storeCommissionPercent, setStoreCommissionPercent] = useState('');
  const [storeUseStandardPercent, setStoreUseStandardPercent] = useState<boolean>(true);
  const [storeMinOrderAmount, setStoreMinOrderAmount] = useState('-');
  const [storeUseStandardMinOrder, setStoreUseStandardMinOrder] = useState<boolean>(true);
  const [storeMaxOrderAmount, setStoreMaxOrderAmount] = useState('-');
  const [storeUseStandardMaxOrder, setStoreUseStandardMaxOrder] = useState<boolean>(true);
  const [storeLocating, setStoreLocating] = useState(false);
  const [addingStore, setAddingStore] = useState(false);



  /* ---- Store Modals ---- */
  const [selectedStoreModal, setSelectedStoreModal] = useState<StoreType | null>(null);
  const [showStoreModal, setShowStoreModal] = useState(false);
  const [showDeletePasswordModal, setShowDeletePasswordModal] = useState(false);
  const [storeToDelete, setStoreToDelete] = useState<StoreType | null>(null);
  const [mapPickerTarget, setMapPickerTarget] = useState<'add' | 'edit'>('add');
  const [editStoreLocation, setEditStoreLocation] = useState<{lat:number;lng:number}|null>(null);

  /* ---- Orders ---- */
  const [orders, setOrders] = useState<Order[]>([]);
  const [ordersLoading, setOrdersLoading] = useState(false);
  const [orderTimeRange, setOrderTimeRange] = useState<OrderTimeRange>('7days');
  const [orderFilter, setOrderFilter] = useState<'all' | 'awaiting_payment' | 'courier_searching' | 'preparing' | 'delivering' | 'delivered' | 'cancelled' | 'purged'>('all');
  const [receiptFilter, setReceiptFilter] = useState<'all' | 'new' | 'approved' | 'rejected'>('all');
  const [selectedOrderModal, setSelectedOrderModal] = useState<Order | null>(null);
  const [selectedFullReceiptOrder, setSelectedFullReceiptOrder] = useState<Order | null>(null);
  const [selectedRatingOrder, setSelectedRatingOrder] = useState<Order | null>(null);

  /* ---- Order Action Password Modal State ---- */
  const [showOrderPasswordModal, setShowOrderPasswordModal] = useState(false);
  const [targetOrderForAction, setTargetOrderForAction] = useState<Order | null>(null);
  const [orderActionType, setOrderActionType] = useState<'cancel' | 'purge' | null>(null);
  const [orderActionPasswordInput, setOrderActionPasswordInput] = useState('');
  const [showOrderActionPass, setShowOrderActionPass] = useState(false);
  const [orderActionLoading, setOrderActionLoading] = useState(false);

  /* ---- Customers (Mijozlar) ---- */
  const [customers, setCustomers] = useState<UserProfile[]>([]);
  const [customersLoading, setCustomersLoading] = useState(false);
  const [syncingCustomers, setSyncingCustomers] = useState(false);
  const [customerSearch, setCustomerSearch] = useState('');
  const [customerFilter, setCustomerFilter] = useState<'all' | 'active' | 'blocked' | 'forgot_password'>('all');
  const [customerSortField, setCustomerSortField] = useState<'firstName' | 'lastName' | 'phone' | 'date' | null>(null);
  const [customerSortOrder, setCustomerSortOrder] = useState<'asc' | 'desc'>('asc');
  const [selectedCustomer, setSelectedCustomer] = useState<UserProfile | null>(null);
  const [showCustomerDeleteConfirm, setShowCustomerDeleteConfirm] = useState(false);

  /* ---- Banners (Reklama va Aksiyalar) ---- */
  const [banners, setBanners] = useState<BannerItem[]>([]);
  const [bannerFilter, setBannerFilter] = useState<'all' | 'reklama' | 'aksiya'>('all');
  const [showAddBannerModal, setShowAddBannerModal] = useState(false);
  const [bannerToEdit, setBannerToEdit] = useState<BannerItem | null>(null);

  // Banner Form State
  const [bannerType, setBannerType] = useState<'reklama' | 'aksiya'>('reklama');
  const [bannerTag, setBannerTag] = useState('Reklama 1');
  const [bannerTitle, setBannerTitle] = useState('');
  const [bannerCaption, setBannerCaption] = useState('');
  const [bannerDiscount, setBannerDiscount] = useState('');
  const [bannerUrl, setBannerUrl] = useState('');
  const [bannerSortOrder, setBannerSortOrder] = useState<number>(1);
  const [bannerShowViewsCounter, setBannerShowViewsCounter] = useState<boolean>(true);
  const [bannerImage1, setBannerImage1] = useState('');
  const [bannerImage2, setBannerImage2] = useState('');
  const [bannerImage1File, setBannerImage1File] = useState<File | null>(null);
  const [bannerImage2File, setBannerImage2File] = useState<File | null>(null);
  const [savingBanner, setSavingBanner] = useState(false);
  const [showConfirmDeleteBanner, setShowConfirmDeleteBanner] = useState(false);
  const [deletingBanner, setDeletingBanner] = useState(false);
  const [quickDeleteBannerId, setQuickDeleteBannerId] = useState<string | null>(null);

  useEffect(() => {
    const unsubscribe = subscribeToBanners((data) => {
      setBanners(data);
    });
    return () => unsubscribe();
  }, []);

  const handleOpenAddBanner = () => {
    setBannerToEdit(null);
    setBannerType('reklama');
    const reklamaCount = banners.filter(b => b.type === 'reklama').length;
    setBannerTag(`Reklama ${reklamaCount + 1}`);
    setBannerTitle('');
    setBannerCaption('');
    setBannerDiscount('');
    setBannerUrl('');
    setBannerSortOrder(reklamaCount + 1);
    setBannerShowViewsCounter(true);
    setBannerImage1('');
    setBannerImage2('');
    setBannerImage1File(null);
    setBannerImage2File(null);
    setShowConfirmDeleteBanner(false);
    setShowAddBannerModal(true);
  };

  const handleOpenEditBanner = (b: BannerItem) => {
    setBannerToEdit(b);
    setBannerType(b.type);
    setBannerTag(b.tag || '');
    setBannerTitle(b.title || '');
    setBannerCaption(b.caption || '');
    setBannerDiscount(b.discount || '');
    setBannerUrl(b.url || '');
    setBannerSortOrder(b.sortOrder || 1);
    setBannerShowViewsCounter(b.showViewsCounter !== false);
    setBannerImage1(b.image || '');
    setBannerImage2(b.detailImage || '');
    setBannerImage1File(null);
    setBannerImage2File(null);
    setShowConfirmDeleteBanner(false);
    setShowAddBannerModal(true);
  };

  const handleSaveBanner = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bannerTitle.trim()) {
      toast.error("Iltimos, sarlavhani kiriting");
      return;
    }
    setSavingBanner(true);
    try {
      let img1Url = bannerImage1;
      let img2Url = bannerImage2;

      if (bannerImage1File) {
        img1Url = await uploadBannerImage(bannerImage1File);
      }
      if (bannerImage2File) {
        img2Url = await uploadBannerImage(bannerImage2File);
      }

      if (!img1Url) {
        toast.error("Iltimos, kamida 1-rasmni (Panarama) yuklang");
        setSavingBanner(false);
        return;
      }

      const payload: Omit<BannerItem, 'id' | 'createdAt'> = {
        type: bannerType,
        tag: bannerTag.trim() || (bannerType === 'reklama' ? 'Reklama' : 'Aksiya'),
        title: bannerTitle.trim(),
        caption: bannerCaption.trim(),
        image: img1Url,
        detailImage: img2Url || img1Url,
        sortOrder: Number(bannerSortOrder) || 1,
        showViewsCounter: bannerShowViewsCounter,
      };

      if (bannerDiscount && bannerDiscount.trim()) {
        payload.discount = bannerDiscount.trim();
      }
      if (bannerUrl && bannerUrl.trim()) {
        payload.url = bannerUrl.trim();
      }

      if (bannerToEdit && bannerToEdit.id) {
        await saveBannerWithReorder(payload, bannerToEdit.id);
        toast.success("O'zgartirildi!");
      } else {
        await saveBannerWithReorder(payload);
        toast.success("Yangi reklama/aksiya saqlandi!");
      }

      setShowAddBannerModal(false);
    } catch (err) {
      console.error("Error saving banner:", err);
      toast.error("Saqlashda xato yuz berdi");
    } finally {
      setSavingBanner(false);
    }
  };

  const handleDeleteBanner = async (id?: string) => {
    if (!id) return;
    setDeletingBanner(true);
    try {
      await deleteBannerWithReorder(id);
      toast.success("Reklama/Aksiya muvaffaqiyatli o'chirildi! 🗑️");
      setShowConfirmDeleteBanner(false);
      setShowAddBannerModal(false);
      setQuickDeleteBannerId(null);
    } catch (err) {
      console.error("Error deleting banner:", err);
      toast.error("O'chirishda xatolik yuz berdi");
    } finally {
      setDeletingBanner(false);
    }
  };
  const [isEditingCustomer, setIsEditingCustomer] = useState(false);
  const [editFirstName, setEditFirstName] = useState('');
  const [editLastName, setEditLastName] = useState('');
  const [editPhone, setEditPhone] = useState('');
  const [editPassword, setEditPassword] = useState('');
  const [savingCustomer, setSavingCustomer] = useState(false);
  const [deleteAdminPassword, setDeleteAdminPassword] = useState('');

  // Real-time check if editPhone is already registered for another customer
  const editPhoneDuplicate = useMemo(() => {
    if (!selectedCustomer || !editPhone) return false;
    const cleanP = editPhone.replace(/\D/g, '');
    if (cleanP.length < 9) return false;
    return customers.some(c => {
      if (c.uid === selectedCustomer.uid) return false;
      const cClean = (c.cleanPhone || c.phone || '').replace(/\D/g, '');
      if (!cClean) return false;
      return (
        cClean === cleanP ||
        (cleanP.length >= 9 && cClean.length >= 9 && cleanP.slice(-9) === cClean.slice(-9))
      );
    });
  }, [customers, selectedCustomer, editPhone]);

  const handleCustomerSort = (field: 'firstName' | 'lastName' | 'phone' | 'date') => {
    if (customerSortField === field) {
      if (customerSortOrder === 'asc') {
        setCustomerSortOrder('desc');
      } else {
        setCustomerSortField(null);
        setCustomerSortOrder('asc');
      }
    } else {
      setCustomerSortField(field);
      setCustomerSortOrder('asc');
    }
  };

  /* ---- Chats ---- */
  const [chats, setChats] = useState<Chat[]>([]);
  const [selectedChatId, setSelectedChatId] = useState<string | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [replyText, setReplyText] = useState('');
  const [totalUnread, setTotalUnread] = useState(0);
  const prevUnreadRef = useRef(0);

  const [adminChatFile, setAdminChatFile] = useState<File | null>(null);
  const [adminChatPreview, setAdminChatPreview] = useState<string | null>(null);
  const [adminChatUploading, setAdminChatUploading] = useState(false);
  const adminFileInputRef = useRef<HTMLInputElement>(null);

  const handleAdminChatFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      const file = e.target.files[0];
      setAdminChatFile(file);
      setAdminChatPreview(URL.createObjectURL(file));
    }
  };

  const removeAdminChatFile = () => {
    setAdminChatFile(null);
    setAdminChatPreview(null);
    if (adminFileInputRef.current) adminFileInputRef.current.value = '';
  };

  const handleClearChatHistory = async () => {
    if (!selectedChatId) return;
    try {
      await clearChatMessages(selectedChatId);
      toast.success("Chat tarixi tozalandi 🧹");
    } catch {
      toast.error("Chat tarixini tozalashda xatolik yuz berdi");
    }
  };

  const handleSendAdminMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if ((!replyText.trim() && !adminChatFile) || !selectedChatId || adminChatUploading) return;
    const chat = chats.find(c => c.id === selectedChatId);
    if (!chat) return;

    try {
      setAdminChatUploading(true);
      let uploadedImgUrl = '';
      if (adminChatFile) {
        uploadedImgUrl = await uploadChatImage(adminChatFile);
      }
      await sendMessage(chat.id!, chat.userId, chat.userName, replyText.trim(), 'admin', uploadedImgUrl || undefined);
      setReplyText('');
      removeAdminChatFile();
    } catch {
      toast.error("Xabar yuborishda xatolik");
    } finally {
      setAdminChatUploading(false);
    }
  };

  /* ---- Sub-Admin Session & Permissions ---- */
  const [subAdminSession] = useState<SubAdmin | null>(() => {
    try {
      const stored = localStorage.getItem('subAdminSession');
      return stored ? JSON.parse(stored) : null;
    } catch {
      return null;
    }
  });

  const isSuperAdmin = !subAdminSession;
  const permissions: SubAdminPermissions = useMemo(() => {
    if (!subAdminSession) {
      return {
        addStore: true,
        addProduct: true,
        manageOrders: true,
        manageUsers: true,
        manageReceipts: true,
        manageChats: true,
        viewRatings: true,
        manageSettings: true,
      };
    }
    return subAdminSession.permissions || {
      addStore: false,
      addProduct: false,
      manageOrders: false,
      manageUsers: false,
      manageReceipts: false,
      manageChats: false,
      viewRatings: false,
      manageSettings: false,
    };
  }, [subAdminSession]);

  const [subAdmins, setSubAdmins] = useState<SubAdmin[]>([]);
  const [showSubAdminModal, setShowSubAdminModal] = useState(false);
  const [subAdminToEdit, setSubAdminToEdit] = useState<SubAdmin | null>(null);

  const loadSubAdminsData = async () => {
    try {
      const data = await getSubAdmins();
      setSubAdmins(data);
    } catch (err) {
      console.error('Error loading sub-admins:', err);
    }
  };

  const handleDeleteSubAdmin = async (id: string) => {
    try {
      await deleteSubAdmin(id);
      toast.success("Yordamchi admin o'chirildi! 🗑️");
      loadSubAdminsData();
    } catch (err) {
      console.error(err);
      toast.error("O'chirishda xatolik yuz berdi");
    }
  };

  /* ---- Admin Settings ---- */
  const [adminSettings, setAdminSettings] = useState<AdminSettings | null>(null);
  const [settingUsername, setSettingUsername] = useState('min1');
  const [settingPassword, setSettingPassword] = useState('min1');
  const [settingPhone, setSettingPhone] = useState('+998 90 108 35 50');
  const [settingName, setSettingName] = useState('Bosh Administrator');
  const [settingDeletePin, setSettingDeletePin] = useState('min1');
  const [settingDeliveryFee, setSettingDeliveryFee] = useState<string>('15000');
  const [settingDefaultCommission, setSettingDefaultCommission] = useState<string>('10');
  const [settingCourierCommission, setSettingCourierCommission] = useState<string>('0');
  const [settingAllowCash, setSettingAllowCash] = useState<boolean>(true);
  const [settingAllowCard, setSettingAllowCard] = useState<boolean>(true);
  const [settingCashLimit, setSettingCashLimit] = useState<string>('-');
  const [quickCashLimit, setQuickCashLimit] = useState<string>('-');
  const [settingMinOrderAmount, setSettingMinOrderAmount] = useState<string>('-');
  const [settingMaxOrderAmount, setSettingMaxOrderAmount] = useState<string>('-');
  const [settingServiceFee, setSettingServiceFee] = useState<string>('-');
  const [savingCashLimit, setSavingCashLimit] = useState<boolean>(false);
  const [showSettingPassword, setShowSettingPassword] = useState(false);
  const [savingSettings, setSavingSettings] = useState(false);

  const prevAdminOrderIdsRef = useRef<Set<string> | null>(null);

  const loadAdminSettingsData = async () => {
    try {
      const data = await getAdminSettings();
      setAdminSettings(data);
      if (data) {
        setSettingUsername(data.username || 'admin');
        setSettingPassword(data.password || 'admin');
        setSettingPhone(data.phone || '+998 90 123 45 67');
        setSettingName(data.name || 'Bosh Administrator');
        setSettingDeletePin(data.deletePin || 'admin');
        setSettingDeliveryFee(data.deliveryFee !== undefined ? String(data.deliveryFee) : '15000');
        setSettingDefaultCommission(data.defaultStoreCommission !== undefined ? String(data.defaultStoreCommission) : '10');
        setSettingCourierCommission(data.defaultCourierCommission !== undefined ? String(data.defaultCourierCommission) : '0');
        setSettingAllowCash(data.allowCash !== undefined ? Boolean(data.allowCash) : true);
        setSettingAllowCard(data.allowCard !== undefined ? Boolean(data.allowCard) : true);
        setSettingCashLimit(data.cashOrderLimit !== undefined && data.cashOrderLimit !== null ? String(data.cashOrderLimit) : '-');
        setQuickCashLimit(data.cashOrderLimit !== undefined && data.cashOrderLimit !== null ? String(data.cashOrderLimit) : '-');
        setSettingMinOrderAmount(
          data.standardMinOrderAmount !== undefined && data.standardMinOrderAmount !== null && Number(data.standardMinOrderAmount) > 0
            ? String(data.standardMinOrderAmount)
            : '-'
        );
        setSettingMaxOrderAmount(
          data.standardMaxOrderAmount !== undefined && data.standardMaxOrderAmount !== null && Number(data.standardMaxOrderAmount) > 0
            ? String(data.standardMaxOrderAmount)
            : '-'
        );
        setSettingServiceFee(
          data.serviceFee !== undefined && data.serviceFee !== null && Number(data.serviceFee) > 0
            ? String(data.serviceFee)
            : '-'
        );
      }
    } catch (err) {
      console.error('Admin settings loading error:', err);
    }
  };

  const handleSaveQuickCashLimit = async (newLimitVal?: string) => {
    const rawVal = (newLimitVal !== undefined ? newLimitVal : quickCashLimit).trim();
    const parsed = (rawVal === '-' || rawVal === '' || rawVal === 'Cheksiz')
      ? '-'
      : (isNaN(Number(rawVal.replace(/\s+/g, ''))) ? '-' : Number(rawVal.replace(/\s+/g, '')));

    setSavingCashLimit(true);
    try {
      await updateAdminSettings({ cashOrderLimit: parsed });
      setSettingCashLimit(String(parsed));
      setQuickCashLimit(String(parsed));
      toast.success(`Mijozlar naqd pul limiti yangilandi: ${parsed === '-' ? 'Cheksiz (-)' : `${Number(parsed).toLocaleString('ru-RU')} so'm`} ✅`);
      await loadAdminSettingsData();
    } catch (err) {
      console.error('Naqd pul limitini saqlashda xato:', err);
      toast.error('Limitni saqlashda xatolik yuz berdi');
    } finally {
      setSavingCashLimit(false);
    }
  };

  const handleSaveAdminSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!settingUsername.trim()) {
      toast.error('Admin loginini kiriting!');
      return;
    }
    if (!settingPassword.trim()) {
      toast.error('Admin parolini kiriting!');
      return;
    }

    setSavingSettings(true);
    try {
      const parsedDeliveryFee = settingDeliveryFee === '' ? 0 : Math.max(0, parseInt(settingDeliveryFee, 10));
      const parsedCommission = settingDefaultCommission === '' ? 10 : Math.max(0, Math.min(100, parseFloat(settingDefaultCommission)));
      const parsedCourierCommission = settingCourierCommission === '' ? 0 : Math.max(0, Math.min(100, parseFloat(settingCourierCommission)));
      const parsedCashLimit = (settingCashLimit.trim() === '-' || settingCashLimit.trim() === '' || settingCashLimit.trim() === 'Cheksiz')
        ? '-'
        : (isNaN(Number(settingCashLimit.replace(/\s+/g, ''))) ? '-' : Number(settingCashLimit.replace(/\s+/g, '')));
      const cleanStdMin = settingMinOrderAmount.trim();
      const parsedStdMinRaw = cleanStdMin === '' || cleanStdMin === '-' ? null : Math.max(0, parseInt(cleanStdMin.replace(/\D/g, ''), 10) || 0);
      const parsedStdMin = parsedStdMinRaw !== null && parsedStdMinRaw > 0 ? parsedStdMinRaw : null;
      const cleanStdMax = settingMaxOrderAmount.trim();
      const parsedStdMaxRaw = cleanStdMax === '' || cleanStdMax === '-' ? null : Math.max(0, parseInt(cleanStdMax.replace(/\D/g, ''), 10) || 0);
      const parsedStdMax = parsedStdMaxRaw !== null && parsedStdMaxRaw > 0 ? parsedStdMaxRaw : null;
      const cleanServiceFee = settingServiceFee.trim();
      const parsedServiceFeeRaw = cleanServiceFee === '' || cleanServiceFee === '-' ? null : Math.max(0, parseInt(cleanServiceFee.replace(/\D/g, ''), 10) || 0);
      const parsedServiceFee = parsedServiceFeeRaw !== null && parsedServiceFeeRaw > 0 ? parsedServiceFeeRaw : null;

      await updateAdminSettings({
        username: settingUsername.trim(),
        password: settingPassword.trim(),
        phone: settingPhone.trim(),
        name: settingName.trim(),
        deletePin: settingDeletePin.trim() || settingPassword.trim(),
        deliveryFee: parsedDeliveryFee,
        defaultStoreCommission: parsedCommission,
        defaultCourierCommission: parsedCourierCommission,
        allowCash: settingAllowCash,
        allowCard: settingAllowCard,
        cashOrderLimit: parsedCashLimit,
        standardMinOrderAmount: parsedStdMin,
        standardMaxOrderAmount: parsedStdMax,
        serviceFee: parsedServiceFee,
      });
      toast.success('Admin sozlamalari muvaffaqiyatli saqlandi! ✅');
      await loadAdminSettingsData();
    } catch (err) {
      console.error(err);
      toast.error('Sozlamalarni saqlashda xatolik yuz berdi');
    } finally {
      setSavingSettings(false);
    }
  };

  useEffect(() => {
    if ('Notification' in window && Notification.permission === 'default') {
      Notification.requestPermission();
    }
  }, []);

  useEffect(() => {
    loadCourierUsers();
    loadCategories();
    loadCustomers();
    loadAdminSettingsData();
    loadSubAdminsData();
    
    // Realtime subscribe to stores
    const unsubStores = subscribeStores((data) => {
      setStores(data);
    });

    const unsubChats = subscribeToChats((data) => {
      setChats(data);
      const currentUnread = data.reduce((sum, c) => sum + (c.unreadCountAdmin || 0), 0);
      if (currentUnread > prevUnreadRef.current) {
        if ('Notification' in window && Notification.permission === 'granted') {
          new Notification('Yangi xabar (Support)', { body: 'Mijozdan yangi xabar keldi!' });
        }
      }
      prevUnreadRef.current = currentUnread;
      setTotalUnread(currentUnread);
    });
    return () => {
      unsubStores();
      unsubChats();
    };
  }, []);

  // Realtime subscribe to orders according to selected time range (with audio notification on new incoming orders)
  useEffect(() => {
    setOrdersLoading(true);
    let unsub: () => void;

    const handleOrderData = (data: Order[]) => {
      const activeOrders = data.filter(o => o.status !== 'purged');

      // Check if new orders arrived (Naqd: pending, Karta: awaiting_payment or pending)
      if (prevAdminOrderIdsRef.current !== null) {
        const existingIds = prevAdminOrderIdsRef.current;
        const brandNewOrders = activeOrders.filter(o => o.id && !existingIds.has(o.id));
        
        const newIncoming = brandNewOrders.find(o => o.status === 'pending' || o.status === 'awaiting_payment');
        if (newIncoming) {
          const pMethod = newIncoming.paymentMethod === 'card' ? 'Karta' : 'Naqd';
          const ordId = formatOrderId(newIncoming);
          const priceStr = (Number(newIncoming.totalPrice) || 0).toLocaleString('ru-RU');

          sendOrderSystemNotification({
            title: `🔔 Yangi buyurtma (${pMethod} #${ordId})`,
            body: `Mijoz: ${newIncoming.userName || 'Mijoz'} | Summa: ${priceStr} so'm`,
            orderId: newIncoming.id,
            url: '/admin',
            soundDuration: 5
          });

          toast.success(`🔔 Yangi buyurtma keldi! (${pMethod} - #${ordId})`, {
            duration: 6500,
            icon: '📦'
          });
        }
      }

      prevAdminOrderIdsRef.current = new Set(activeOrders.map(o => o.id).filter(Boolean) as string[]);
      setOrders(data);
      setOrdersLoading(false);
    };

    if (orderTimeRange === 'today') {
      unsub = subscribeRecentOrders(1, handleOrderData);
    } else if (orderTimeRange === '7days') {
      unsub = subscribeRecentOrders(7, handleOrderData);
    } else if (orderTimeRange === '30days') {
      unsub = subscribeRecentOrders(30, handleOrderData);
    } else {
      unsub = subscribeAllOrders(handleOrderData);
    }
    return () => {
      if (unsub) unsub();
    };
  }, [orderTimeRange]);

  useEffect(() => {
    if (selectedChatId) {
      markChatRead(selectedChatId, 'admin');
      const unsub = subscribeToMessages(selectedChatId, (msgs) => setMessages(msgs));
      return () => unsub();
    }
  }, [selectedChatId]);

  /* ===== LOADERS ===== */
  const loadCustomers = async () => {
    setCustomersLoading(true);
    try {
      const data = await getUserProfiles();
      setCustomers(data);
    } catch (err) {
      console.error('Mijozlarni yuklashda xato:', err);
    } finally {
      setCustomersLoading(false);
    }
  };

  const handleSyncAndCleanupCustomers = async () => {
    setSyncingCustomers(true);
    try {
      const report = await syncAndCleanupUserProfiles();
      let msg = `Tizim to'liq tekshirildi va sinxronlandi! (Jami mijozlar: ${report.totalUsers})`;
      if (report.fixedCount > 0) {
        msg += ` | ${report.fixedCount} ta profil to'g'rilandi`;
      }
      if (report.syncedToFirestoreCount > 0) {
        msg += ` | ${report.syncedToFirestoreCount} ta yangi kiritildi`;
      }
      if (report.deletedGhostsCount > 0) {
        msg += ` | ${report.deletedGhostsCount} ta nofaol o'chirildi`;
      }
      toast.success(msg, { duration: 5000 });
      await loadCustomers();
    } catch (err) {
      console.error(err);
      toast.error("Mijozlar bazasini tozalashda xatolik yuz berdi");
    } finally {
      setSyncingCustomers(false);
    }
  };

  const handleOpenCustomerDetail = (cust: UserProfile) => {
    setSelectedCustomer(cust);
    setEditFirstName(cust.firstName || '');
    setEditLastName(cust.lastName || '');
    setEditPhone(cust.phone || '');
    setEditPassword(cust.password || '');
    setIsEditingCustomer(false);
    setShowCustomerDeleteConfirm(false);
    setDeleteAdminPassword('');
  };

  const handleDeleteCustomer = async () => {
    if (!selectedCustomer) return;
    
    // Check active Admin / Sub-Admin password
    const validPasswords = [
      settingPassword?.trim(),
      adminSettings?.password?.trim(),
      adminSettings?.deletePin?.trim(),
      settingDeletePin?.trim(),
      subAdminSession?.password?.trim()
    ].filter(Boolean) as string[];

    const entered = deleteAdminPassword.trim();
    if (!validPasswords.includes(entered)) {
      toast.error("Admin paroli noto'g'ri kiritildi! O'chirish bekor qilindi. ❌");
      return;
    }

    setSavingCustomer(true);
    try {
      await deleteUserProfile(
        selectedCustomer.uid,
        selectedCustomer.cleanPhone,
        selectedCustomer.email,
        selectedCustomer.password
      );
      toast.success(`"${selectedCustomer.firstName} ${selectedCustomer.lastName}" tizimdan butunlay o'chirildi va telefon raqami ozod qilindi! ✅`);
      setShowCustomerDeleteConfirm(false);
      setSelectedCustomer(null);
      setDeleteAdminPassword('');
      setCustomerSearch(prev => (prev.trim() === entered ? '' : prev));
      await loadCustomers();
    } catch (err) {
      console.error(err);
      toast.error("Mijozni o'chirishda xatolik yuz berdi");
    } finally {
      setSavingCustomer(false);
    }
  };

  const handleToggleBlockCustomer = async () => {
    if (!selectedCustomer) return;
    const currentBlocked = !!selectedCustomer.isBlocked;
    const nextBlockState = !currentBlocked;
    setSavingCustomer(true);
    try {
      await toggleBlockUserProfile(selectedCustomer.uid, currentBlocked);
      const updated = { ...selectedCustomer, isBlocked: nextBlockState };
      setSelectedCustomer(updated);
      toast.success(nextBlockState ? "Mijoz muvaffaqiyatli bloklandi! ⛔" : "Mijoz blokdan chiqarildi! ✅");
      await loadCustomers();
    } catch (err) {
      console.error(err);
      toast.error("Statusni o'zgartirishda xatolik");
    } finally {
      setSavingCustomer(false);
    }
  };

  const handleSaveCustomerEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCustomer) return;

    const fName = editFirstName.trim();
    const lName = editLastName.trim();
    const pVal = editPhone.trim();

    if (!fName) { toast.error("Ism kiritilishi shart"); return; }
    if (!lName) { toast.error("Familiya kiritilishi shart"); return; }
    if (/[0-9!@#$%^&*()_+\-=[\]{};':"\\|,.<>/?]/.test(fName) || /[0-9!@#$%^&*()_+\-=[\]{};':"\\|,.<>/?]/.test(lName)) {
      toast.error("Ism va familiyada faqat harflar bo'lishi kerak!");
      return;
    }

    const cleanP = pVal.replace(/\D/g, '');
    if (cleanP.length < 9) {
      toast.error("Telefon raqami to'liq kiritilishi kerak! (+998 XX XXX-XX-XX)");
      return;
    }

    // Telefon raqami tizimda boshqa mijozda bor-yo'qligini tekshirish
    const isTakenInLocalList = customers.some(c => {
      if (c.uid === selectedCustomer.uid) return false;
      const cClean = (c.cleanPhone || c.phone || '').replace(/\D/g, '');
      if (!cClean) return false;
      return (
        cClean === cleanP ||
        (cleanP.length >= 9 && cClean.length >= 9 && cleanP.slice(-9) === cClean.slice(-9))
      );
    });

    if (isTakenInLocalList) {
      toast.error("Ushbu tel raqam tizimda mavjud, boshqa raqam kiriting");
      return;
    }

    const isTakenInDb = await isPhoneRegistered(cleanP, selectedCustomer.uid);
    if (isTakenInDb) {
      toast.error("Ushbu tel raqam tizimda mavjud, boshqa raqam kiriting");
      return;
    }

    if (editPassword && (editPassword.length < 6 || editPassword.length > 16)) {
      toast.error("Parol kamida 6 ta belgidan iborat bo'lishi kerak!");
      return;
    }

    setSavingCustomer(true);
    try {
      const std12 = cleanP.length === 9 ? `998${cleanP}` : cleanP;
      const normalizedEmail =
        selectedCustomer.cleanPhone === std12 && selectedCustomer.email?.endsWith('@ou.uz')
          ? selectedCustomer.email
          : `${std12}@ou.uz`;
      const updateData: Partial<UserProfile> = {
        firstName: fName,
        lastName: lName,
        phone: pVal,
        cleanPhone: std12,
        email: normalizedEmail,
      };
      if (editPassword.trim()) {
        updateData.password = editPassword.trim();
      }
      await updateUserProfile(selectedCustomer.uid, updateData);
      const updated = { ...selectedCustomer, ...updateData };
      setSelectedCustomer(updated);
      setIsEditingCustomer(false);
      toast.success("Mijoz ma'lumotlari yangilandi! ✅");
      await loadCustomers();
    } catch (err) {
      console.error(err);
      toast.error("Saqlashda xatolik yuz berdi");
    } finally {
      setSavingCustomer(false);
    }
  };

  const handleResolvePasswordReset = async () => {
    if (!selectedCustomer) return;
    setSavingCustomer(true);
    try {
      await resolvePasswordReset(selectedCustomer.uid);
      setSelectedCustomer({ ...selectedCustomer, forgotPasswordRequested: false });
      toast.success("Parol tiklash signali hal qilindi! ✅");
      await loadCustomers();
    } catch (err) {
      console.error(err);
      toast.error("Xatolik yuz berdi");
    } finally {
      setSavingCustomer(false);
    }
  };

  const handleConfirmAndClearOldCustomerData = async () => {
    if (!selectedCustomer) return;
    setSavingCustomer(true);
    try {
      const updateData: Partial<UserProfile> = {
        oldFirstName: '',
        oldLastName: '',
        oldPhone: '',
        oldPassword: '',
        hasPendingEdits: false
      };
      await updateUserProfile(selectedCustomer.uid, updateData);
      const updated: UserProfile = {
        ...selectedCustomer,
        oldFirstName: undefined,
        oldLastName: undefined,
        oldPhone: undefined,
        oldPassword: undefined,
        hasPendingEdits: false
      };
      setSelectedCustomer(updated);
      toast.success("Mijoz kiritgan o'zgarishlar tasdiqlandi va profil oddiy holatga o'tkazildi! ✅");
      await loadCustomers();
    } catch (err) {
      console.error(err);
      toast.error("O'chirishda xatolik yuz berdi");
    } finally {
      setSavingCustomer(false);
    }
  };
  const loadProducts = async (storeId?: string) => {
    const targetStoreId = storeId !== undefined ? storeId : selectedProductStoreFilter;
    if (!targetStoreId) {
      setProducts([]);
      setProductsLoading(false);
      return;
    }
    setProductsLoading(true);
    try {
      if (targetStoreId === 'all') {
        const allProds = await getProducts();
        setProducts(allProds);
      } else {
        const targetStore = stores.find(s => s.id === targetStoreId);
        const prods = await getProductsByStore(targetStoreId, undefined, targetStore?.kodi);
        setProducts(prods);
      }
    }
    catch { toast.error('Mahsulotlarni yuklashda xato'); }
    finally { setProductsLoading(false); }
  };

  const handleConfirmClearStoreProducts = async () => {
    if (!clearTargetStoreId) {
      toast.error("Iltimos, do'konni tanlang!");
      return;
    }
    const targetStore = stores.find(s => s.id === clearTargetStoreId);
    if (!targetStore) {
      toast.error("Do'kon topilmadi!");
      return;
    }

    setIsClearingStoreProducts(true);
    try {
      const deletedCount = await deleteAllProductsByStore(targetStore.id!, targetStore.kodi);
      toast.success(`"${targetStore.name}" do'konidagi barcha (${deletedCount} ta) mahsulot o'chirildi! Do'kon yangi ochilgandek tozalandi. 🧹`);
      setShowClearStoreModal(false);
      await loadProducts(selectedProductStoreFilter);
    } catch (err) {
      console.error("Error clearing store products:", err);
      toast.error("Mahsulotlarni tozalashda xatolik yuz berdi");
    } finally {
      setIsClearingStoreProducts(false);
    }
  };

  const handleExportProductsToExcel = async () => {
    setIsExporting(true);
    setExportProgressText('Mahsulotlar yuklanmoqda...');
    try {
      let prodsToExport: Product[] = [];

      if (exportTargetStoreId === 'all') {
        prodsToExport = await getProducts();
      } else {
        prodsToExport = await getProductsByStore(exportTargetStoreId);
      }

      if (prodsToExport.length === 0) {
        toast.error("Tanlangan do'konda eksport qilish uchun mahsulotlar topilmadi!");
        return;
      }

      const result = await exportProductsPackage({
        products: prodsToExport,
        stores,
        targetStoreId: exportTargetStoreId,
        mode: exportMode,
        onProgress: (text) => setExportProgressText(text),
      });

      if (exportMode === 'excel_only') {
        toast.success(`${result.totalProducts} ta mahsulot Excel (.xlsx) fayliga eksport qilindi! 📊`);
      } else if (exportMode === 'zip_bundle') {
        const failedNote = result.failedImages > 0 ? ` (${result.failedImages} ta rasm yuklab bo'lmadi)` : '';
        toast.success(
          `${result.totalProducts} ta mahsulot va ${result.exportedImages} ta rasm bitta ZIP paketga eksport qilindi! 📦${failedNote}`,
          { duration: 5000 }
        );
      } else {
        const failedNote = result.failedImages > 0 ? ` (${result.failedImages} ta rasm yuklab bo'lmadi)` : '';
        toast.success(
          `${result.totalProducts} ta mahsulot (Excel) va ${result.exportedImages} ta rasm (ZIP) yuklab olindi! 📦${failedNote}`,
          { duration: 5000 }
        );
      }

      setShowExportModal(false);
    } catch (err) {
      console.error('Error exporting products:', err);
      toast.error('Eksport faylini yaratishda xatolik yuz berdi!');
    } finally {
      setIsExporting(false);
      setExportProgressText('');
    }
  };

  useEffect(() => {
    if (activeTab === 'products') {
      loadProducts(selectedProductStoreFilter);
    }
  }, [activeTab, selectedProductStoreFilter]);
  const loadCourierUsers = async () => {
    setUsersLoading(true);
    try { setCourierUsers(await getCourierUsers()); }
    catch { toast.error('Kuryerlarni yuklashda xato'); }
    finally { setUsersLoading(false); }
  };
  const loadStores = async () => {
    try { setStores(await getStores()); }
    catch { console.error('stores load error'); }
  };
  const loadCategories = async () => {
    try { setCategories(await getCategories()); }
    catch { console.error('categories load error'); }
  };
  const loadOrders = async () => {
    setOrdersLoading(true);
    try {
      if (orderTimeRange === 'today') {
        setOrders(await getRecentOrders(1));
      } else if (orderTimeRange === '7days') {
        setOrders(await getRecentOrders(7));
      } else if (orderTimeRange === '30days') {
        setOrders(await getRecentOrders(30));
      } else {
        setOrders(await getOrders());
      }
    }
    catch { console.error('orders load error'); }
    finally { setOrdersLoading(false); }
  };

  /* ===== LOGOUT ===== */
  const handleLogout = async () => {
    localStorage.removeItem('subAdminSession');
    await logoutUser();
    toast.success('Admin chiqdi');
    navigate('/');
  };

  const formatPriceInput = (val: string) => {
    const digits = val.replace(/\D/g, '');
    if (!digits) return '';
    const num = parseInt(digits, 10);
    return num.toLocaleString('ru-RU').replace(/,/g, ' ');
  };

  const getRawPrice = (val: string) => {
    const digits = val.replace(/\D/g, '');
    return digits ? parseInt(digits, 10) : 0;
  };

  const handleStoreSelect = (sId: string) => {
    setProductStoreId(sId);
    setProductCategoryId('');
  };

  /* ===== PRODUCT HANDLERS ===== */
  const handleImageChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > 5 * 1024 * 1024) {
      toast.error('⚠️ Rasm hajmi 5MB dan oshmasligi kerak!');
      if (fileInputRef.current) fileInputRef.current.value = '';
      return;
    }

    if (!productImageFileName) {
      setProductImageFileName(file.name);
    }

    setProductImage(file);
    const reader = new FileReader();
    reader.onload = (ev) => {
      const dataUrl = ev.target?.result as string;
      setProductImagePreview(dataUrl);

      const img = new Image();
      img.src = dataUrl;
      img.onload = () => {
        const ratio = img.width / img.height;
        if (Math.abs(ratio - 1) > 0.08) {
          toast('⚠️ Rasm 1:1 (kvadrat) formatda emas! Kvadrat rasm tavsiya etiladi.', { icon: '📐', duration: 4000 });
        }
      };
    };
    reader.readAsDataURL(file);
  };

  const resetProductForm = () => {
    setProductStoreId('');
    setProductCategoryId('');
    setProductCode('');
    setProductName('');
    setProductPrice('');
    setProductComment('');
    setProductImageFileName('');
    setProductIsAvailable(true);
    setProductType('ovqat');
    setProductImage(null);
    setProductImagePreview('');
    setShowAddProduct(false);
  };

  const handleAddProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (stores.length > 0 && !productStoreId) { toast.error("1. Do'konni tanlang!"); return; }
    if (!productCode || productCode.length !== 5) { toast.error("3. ID raqami 5 xonali raqam bo'lishi kerak! (Masalan: 00001)"); return; }
    if (!productName.trim()) { toast.error("4. Mahsulot nomini kiriting"); return; }
    if (productName.trim().length > 128) { toast.error("Mahsulot nomi 128 belgidan oshmasligi kerak!"); return; }
    
    const numericPrice = getRawPrice(productPrice);
    if (!numericPrice || numericPrice <= 0) { toast.error("5. Narx musbat son bo'lishi kerak!"); return; }

    setAddingProduct(true);
    let imageUrl = '';
    try {
      if (productImage) {
        toast.loading('Rasm yuklanmoqda...', { id: 'upload' });
        try {
          imageUrl = await uploadProductImage(productImage);
          toast.dismiss('upload');
          toast.success('Rasm yuklandi ✅');
        } catch (imgErr: unknown) {
          toast.dismiss('upload');
          const code = (imgErr as {code?:string})?.code || '';
          const msg  = (imgErr as Error)?.message || '';
          if (code === 'storage/unauthorized' || msg.includes('TIMEOUT')) {
            toast.error('⚠️ Rasm yuklanmadi (Storage rules). Rasmsiz saqlanadi.', { duration: 5000 });
          } else {
            toast.error(`⚠️ Rasm yuklanmadi: ${code||msg}. Rasmsiz saqlanadi.`, { duration: 5000 });
          }
          imageUrl = '';
        }
      }
      const selectedCat = categories.find(c => c.id === productCategoryId);
      await addProduct({
        productCode: productCode,
        name: productName.trim(),
        description: productComment.trim() || 'Nothing',
        price: numericPrice,
        isAvailable: productIsAvailable,
        type: productType,
        imageUrl,
        imageFileName: productImageFileName.trim() || undefined,
        storeId: productStoreId || undefined,
        categoryId: productCategoryId || undefined,
        categoryName: selectedCat ? selectedCat.name : undefined,
        comment: productComment.trim() || undefined,
      });
      toast.success('Mahsulot muvaffaqiyatli qo\'shildi! ✅');
      resetProductForm();
      await loadProducts();
    } catch (err) {
      console.error(err);
      toast.error('Mahsulot qo\'shishda xato');
    } finally {
      setAddingProduct(false);
    }
  };

  const handleDeleteProduct = async (id: string, name: string) => {
    if (!confirm(`"${name}" mahsulotini o'chirasizmi?`)) return;
    try { await deleteProduct(id); toast.success('O\'chirildi'); await loadProducts(); }
    catch { toast.error('Xato'); }
  };

  /* ===== COURIER HANDLERS ===== */
  const resetCourierForm = () => {
    setCourierUsername('');
    setCourierPassword('');
    setCourierName('');
    setCourierTransportType('Moto');
    setCourierBirthDate('');
    setCourierPhone('+998 ');
    setCourierRegNumber('');
    setCourierAvatarFile(null);
    setCourierAvatarPreview('');
    setCourierComment('');
    setCourierIsPro(false);
  };

  const handleCourierAvatarChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > 5 * 1024 * 1024) {
      toast.error('⚠️ Avatar rasm hajmi 5MB dan oshmasligi kerak!');
      return;
    }

    setCourierAvatarFile(file);
    const reader = new FileReader();
    reader.onload = (ev) => {
      setCourierAvatarPreview(ev.target?.result as string);
    };
    reader.readAsDataURL(file);
  };

  const handleAddCourierUser = async (e: React.FormEvent) => {
    e.preventDefault();
    const username = courierUsername.trim().toLowerCase();
    const password = courierPassword.trim();
    const name = courierName.trim();
    const regNum = courierRegNumber.replace(/\D/g, '').slice(0, 8);

    if (username.length < 5 || username.length > 16) {
      toast.error("1. Login 5 tadan 16 tagacha simvol bo'lishi kerak!");
      return;
    }
    if (password.length < 8 || password.length > 16) {
      toast.error("2. Parol 8 tadan 16 tagacha simvol bo'lishi kerak!");
      return;
    }
    if (!name) {
      toast.error("3. Ismni kiriting!");
      return;
    }
    if (name.length > 32) {
      toast.error("3. Ism maksimal 32 ta belgidan oshmasligi kerak!");
      return;
    }
    if (!regNum) {
      toast.error("5. Registratsiya raqamini kiriting!");
      return;
    }
    if (regNum.length > 8) {
      toast.error("5. Registratsiya raqami maksimal 8 ta raqam bo'lishi kerak!");
      return;
    }

    setAddingUser(true);
    try {
      const isTaken = await checkCourierUsernameExists(username);
      if (isTaken) {
        toast.error("Bunday login band!");
        setAddingUser(false);
        return;
      }

      let avatarUrl = '';
      if (courierAvatarFile) {
        try {
          avatarUrl = await uploadProductImage(courierAvatarFile);
        } catch (imgErr) {
          console.error("Avatar upload error:", imgErr);
          avatarUrl = courierAvatarPreview || '';
        }
      }

      await addCourierUser({
        username,
        password,
        name,
        transportType: courierTransportType || 'Moto',
        birthDate: courierBirthDate || undefined,
        phone: courierPhone.trim() || undefined,
        regNumber: regNum,
        avatarUrl: avatarUrl || undefined,
        comment: courierComment.trim() || undefined,
        isPro: courierIsPro,
        role: 'courier'
      });

      toast.success(courierIsPro ? "Yangi Prokuryer muvaffaqiyatli qo'shildi! ⭐" : "Yangi kuryer muvaffaqiyatli qo'shildi! ✅");
      resetCourierForm();
      setShowAddUser(false);
      await loadCourierUsers();
    } catch (err) {
      console.error(err);
      toast.error("Kuryer qo'shishda xatolik yuz berdi");
    } finally {
      setAddingUser(false);
    }
  };

  const handleDeleteCourierUser = async (id: string, username: string) => {
    if (!confirm(`"${username}" ni o'chirasizmi?`)) return;
    try { await deleteCourierUser(id); toast.success('O\'chirildi'); await loadCourierUsers(); }
    catch { toast.error('Xato'); }
  };

  /* ===== STORE HANDLERS ===== */
  const handlePhoneChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setStorePhone(formatUzPhone(e.target.value));
  };

  const handleGetStoreLocation = () => {
    if (!navigator.geolocation) { toast.error('Geolocation qo\'llab-quvvatlanmaydi'); return; }
    setStoreLocating(true);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const lat = pos.coords.latitude, lng = pos.coords.longitude;
        setStoreLocation({ lat, lng });
        try {
          const res = await fetch(`https://geocode-maps.yandex.ru/1.x/?apikey=ada6b1c6-e5b3-4316-a8f4-61ff91cdb1e2&geocode=${lng},${lat}&format=json&lang=uz_UZ`);
          const data = await res.json();
          const addr = data?.response?.GeoObjectCollection?.featureMember?.[0]?.GeoObject?.metaDataProperty?.GeocoderMetaData?.text;
          setStoreAddress((addr || `${lat.toFixed(5)}, ${lng.toFixed(5)}`).slice(0, 64));
        } catch { setStoreAddress(`${lat.toFixed(5)}, ${lng.toFixed(5)}`); }
        setStoreLocating(false);
        toast.success('Lokatsiya aniqlandi! ✅');
      },
      () => { setStoreLocating(false); toast.error('Lokatsiya aniqlashda xato'); }
    );
  };

  const handleStoreImagesChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!e.target.files) return;
    const files = Array.from(e.target.files) as File[];
    const validFiles: File[] = [];
    const newPreviews: string[] = [];

    files.forEach(file => {
      if (file.size > 5 * 1024 * 1024) {
        toast.error(`"${file.name}" fayl hajmi 5MB dan katta! (Max 5MB)`);
      } else {
        validFiles.push(file);
        newPreviews.push(URL.createObjectURL(file));
      }
    });

    setStoreImages(prev => [...prev, ...validFiles]);
    setStoreImagePreviews(prev => [...prev, ...newPreviews]);
  };

  const handleRemoveStoreImage = (index: number) => {
    setStoreImages(prev => prev.filter((_, i) => i !== index));
    setStoreImagePreviews(prev => prev.filter((_, i) => i !== index));
  };

  const resetStoreForm = () => {
    setStoreLogin('');
    setStorePassword('');
    setStoreName('');
    setStoreOwner('');
    setStorePhone('+998 ');
    setStoreComment('');
    setStoreAddress('');
    setStoreKodi('');
    setStoreListName('');
    
    setStoreIdStart('');
    setStoreIdStop('');
    setStoreAllowCash(true);
    setStoreAllowCard(true);
    setStoreCardNumber('');
    setStoreCardHolderName('');
    setStoreDeliveryFee('');
    setStoreUseStandardDelivery(true);
    setStoreCommissionPercent('');
    setStoreUseStandardPercent(true);
    setStoreMinOrderAmount('-');
    setStoreUseStandardMinOrder(true);
    setStoreMaxOrderAmount('-');
    setStoreUseStandardMaxOrder(true);
    setStoreSortOrder(1);
    setStoreTransportTypes(['Velo', 'Skuter', 'Moto', 'Avto']);
    setStoreLocation(null);
    setStoreHours('');
    setStoreIsForceClosed(false);
    setStoreImages([]);
    setStoreImagePreviews([]);
    setShowAddStore(false);
  };

  const handleAddStore = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanLogin = storeLogin.trim().toLowerCase();
    const cleanPass = storePassword.trim();

    if (!cleanLogin) { toast.error('1. Do\'kon uchun unikal login kiriting!'); return; }
    if (cleanLogin.length < 3) { toast.error('1. Do\'kon logoni kamida 3 ta simvol bo\'lishi kerak!'); return; }
    if (!cleanPass) { toast.error('2. Do\'kon uchun parol kiriting!'); return; }
    if (cleanPass.length < 4) { toast.error('2. Do\'kon paroli kamida 4 ta simvol bo\'lishi kerak!'); return; }
    if (!storeIdStart || storeIdStart.length < 5) {
      toast.error('10. ID Start 5 xonali raqam bo\'lishi shart! (kamida 5 ta raqam)');
      return;
    }
    if (!storeIdStop || storeIdStop.length < 5) {
      toast.error('11. ID Stop 5 xonali raqam bo\'lishi shart! (kamida 5 ta raqam)');
      return;
    }

    setAddingStore(true);
    try {
      const isTaken = await checkStoreLoginExists(cleanLogin);
      if (isTaken) {
        toast.error(`1. "${cleanLogin}" logoni allaqachon mavjud! Iltimos, boshqa login tanlang.`);
        setAddingStore(false);
        return;
      }

      if (!storeName.trim()) { toast.error('3. Do\'kon nomini kiriting'); setAddingStore(false); return; }
      if (!storeLocation) { toast.error('14. Xaritadan lokatsiyani tanlang!'); setAddingStore(false); return; }

      const uploadedImages: string[] = [];
      if (storeImages.length > 0) {
        toast.loading('Rasmlar yuklanmoqda...', { id: 'storeUpload' });
        for (const file of storeImages) {
          try {
            const url = await uploadProductImage(file);
            uploadedImages.push(url);
          } catch (err) {
            console.error('Rasm yuklashda xato', err);
          }
        }
        toast.dismiss('storeUpload');
      }

      const startFormatted = storeIdStart ? storeIdStart.padStart(5, '0') : '00000';
      const stopFormatted = storeIdStop ? storeIdStop.padStart(5, '0') : '00000';
      const parsedDeliveryFee = storeDeliveryFee === '' ? undefined : Math.max(0, parseInt(storeDeliveryFee, 10));
      const parsedCommission = storeCommissionPercent === '' ? undefined : Math.max(0, Math.min(100, parseFloat(storeCommissionPercent)));

      const cleanAddMin = storeMinOrderAmount.trim();
      const parsedAddMinRaw = cleanAddMin === '' || cleanAddMin === '-' ? null : Math.max(0, parseInt(cleanAddMin.replace(/\D/g, ''), 10) || 0);
      const parsedAddMin = parsedAddMinRaw !== null && parsedAddMinRaw > 0 ? parsedAddMinRaw : null;

      const cleanAddMax = storeMaxOrderAmount.trim();
      const parsedAddMaxRaw = cleanAddMax === '' || cleanAddMax === '-' ? null : Math.max(0, parseInt(cleanAddMax.replace(/\D/g, ''), 10) || 0);
      const parsedAddMax = parsedAddMaxRaw !== null && parsedAddMaxRaw > 0 ? parsedAddMaxRaw : null;

      const stdMinVal = settingMinOrderAmount.trim() === '-' || settingMinOrderAmount.trim() === ''
        ? null
        : (parseInt(settingMinOrderAmount.replace(/\D/g, ''), 10) || null);
      const stdMaxVal = settingMaxOrderAmount.trim() === '-' || settingMaxOrderAmount.trim() === ''
        ? null
        : (parseInt(settingMaxOrderAmount.replace(/\D/g, ''), 10) || null);
      const effAddMin = storeUseStandardMinOrder ? stdMinVal : parsedAddMin;
      const effAddMax = storeUseStandardMaxOrder ? stdMaxVal : parsedAddMax;
      if (effAddMin !== null && effAddMax !== null && effAddMax > 0 && effAddMin > effAddMax) {
        toast.error("Min summa Max summadan katta bo'lishi mumkin emas!");
        setAddingStore(false);
        return;
      }

      await addStore({
        login: cleanLogin,
        password: cleanPass,
        name: storeName.trim().slice(0, 64),
        owner: storeOwner.trim().slice(0, 32),
        phone: storePhone.trim(),
        comment: storeComment.trim().slice(0, 128),
        address: storeAddress.trim().slice(0, 64),
        joyi: storeAddress.trim().slice(0, 64),
        kodi: storeKodi.trim().slice(0, 2),
        listName: storeListName.trim().slice(0, 16),
        idStart: startFormatted,
        idStop: stopFormatted,
        sortOrder: Math.max(1, Number(storeSortOrder) || 1),
        transportTypes: storeTransportTypes.length > 0 ? storeTransportTypes : ['Velo', 'Skuter', 'Moto', 'Avto'],
        allowCash: storeAllowCash,
        allowCard: storeAllowCard,
        cardNumber: storeCardNumber.replace(/\s+/g, '').trim(),
        cardHolderName: storeCardHolderName.trim().toUpperCase(),
        useStandardDelivery: storeUseStandardDelivery,
        deliveryFee: storeUseStandardDelivery ? undefined : parsedDeliveryFee,
        useStandardPercent: storeUseStandardPercent,
        storeCommissionPercent: storeUseStandardPercent ? undefined : parsedCommission,
        useStandardMinOrder: storeUseStandardMinOrder,
        minOrderAmount: storeUseStandardMinOrder ? undefined : parsedAddMin,
        useStandardMaxOrder: storeUseStandardMaxOrder,
        maxOrderAmount: storeUseStandardMaxOrder ? undefined : parsedAddMax,
        location: storeLocation,
        type: storeType,
        hours: formatHoursString(storeHours),
        isForceClosed: storeIsForceClosed,
        images: uploadedImages
      });

      toast.success('Yangi do\'kon muvaffaqiyatli qo\'shildi! ✅');
      resetStoreForm();
      await loadStores();
    } catch (err) {
      console.error(err);
      toast.error('Do\'kon qo\'shishda xato yuz berdi');
    } finally {
      setAddingStore(false);
    }
  };

  const handleDeleteStore = async (id: string, name: string) => {
    setStoreToDelete({ id, name } as StoreType);
    setShowDeletePasswordModal(true);
  };

  const handleUpdateStore = async (updatedStore: StoreType) => {
    if (!updatedStore.id) return;
    await updateStore(updatedStore.id, updatedStore);
    setSelectedStoreModal(updatedStore);
    await loadStores();
  };

  const handleRequestDeleteStore = (store: StoreType) => {
    setStoreToDelete(store);
    setShowDeletePasswordModal(true);
  };

  const handleConfirmDeleteWithPassword = async (password: string) => {
    const validPasswords = [
      (adminSettings?.password || '').trim(),
      (settingPassword || '').trim(),
      (adminSettings?.deletePin || '').trim(),
      (settingDeletePin || '').trim(),
      (subAdminSession?.password || '').trim()
    ].filter(Boolean);

    if (!validPasswords.includes(password.trim())) {
      toast.error('❌ Admin paroli noto\'g\'ri kiritildi!');
      throw new Error('Invalid admin password');
    }

    if (!storeToDelete || !storeToDelete.id) return;

    try {
      await deleteStore(storeToDelete.id);
      toast.success(`"${storeToDelete.name}" do'koni va unga biriktirilgan barcha mahsulotlar hamda kategoriyalar o'chirildi! ✅`);
      setShowDeletePasswordModal(false);
      setShowStoreModal(false);
      setSelectedStoreModal(null);
      setStoreToDelete(null);
      await loadStores();
      await loadProducts();
      await loadCategories();
    } catch (err) {
      console.error(err);
      toast.error('O\'chirishda xato yuz berdi');
      throw err;
    }
  };

  /* ===== ORDER HANDLERS ===== */
  const handleCancelOrder = async (orderId: string) => {
    if (!confirm('Buyurtmani bekor qilasizmi?')) return;
    try { await updateOrderStatus(orderId, 'cancelled'); toast.success('Bekor qilindi'); await loadOrders(); }
    catch { toast.error('Xato'); }
  };

  const handleConfirmOrderActionWithPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!targetOrderForAction || !targetOrderForAction.id || !orderActionType) return;

    const validPasswords = [
      (adminSettings?.password || '').trim(),
      (settingPassword || '').trim(),
      (adminSettings?.deletePin || '').trim(),
      (settingDeletePin || '').trim(),
      (subAdminSession?.password || '').trim()
    ].filter(Boolean);

    if (!validPasswords.includes(orderActionPasswordInput.trim())) {
      toast.error("❌ Admin paroli noto'g'ri kiritildi!");
      return;
    }

    setOrderActionLoading(true);
    try {
      if (orderActionType === 'cancel') {
        await updateOrderStatus(targetOrderForAction.id, 'cancelled');
        toast.success("Buyurtma bekor qilindi! Kuryer, Do'kon va Mijozda Bekor qilingan deb belgilandi. ❌");
      } else if (orderActionType === 'purge') {
        await updateOrderStatus(targetOrderForAction.id, 'purged');
        toast.success("Buyurtma butunlay o'chirildi! Kuryer, Do'kon va Mijozda g'oyib bo'ldi. Adminda 'butunlay o'chirilgan' statusida saqlanadi. 🗑️");
      }

      setShowOrderPasswordModal(false);
      setTargetOrderForAction(null);
      setOrderActionType(null);
      setOrderActionPasswordInput('');

      if (selectedOrderModal && selectedOrderModal.id === targetOrderForAction.id) {
        setSelectedOrderModal(prev => prev ? { ...prev, status: orderActionType === 'cancel' ? 'cancelled' : 'purged' } : null);
      }
      await loadOrders();
    } catch (err) {
      console.error(err);
      toast.error("Xatolik yuz berdi");
    } finally {
      setOrderActionLoading(false);
    }
  };

  /* ===== NAV ===== */
  const navItems = [
    { id: 'dashboard' as AdminTab,  icon: <LayoutDashboard size={16}/>, label: 'Bosh sahifa', show: true },
    { id: 'monitoring' as AdminTab, icon: <TrendingUp size={16}/>,      label: 'Monitoring', show: true },
    { id: 'customers' as AdminTab,  icon: <UserCheck size={16}/>,       label: 'Mijozlar', badge: customers.filter(c => c.forgotPasswordRequested).length, show: true },
    { id: 'banners'   as AdminTab,  icon: <Megaphone size={16}/>,       label: 'Reklama va Aksiyalar', show: isSuperAdmin || permissions.manageBanners !== false },
    { id: 'products'  as AdminTab,  icon: <Package size={16}/>,         label: 'Mahsulotlar', badge: pendingPriceProducts.length > 0 ? pendingPriceProducts.length : undefined, badgeColor: '#ef4444', show: permissions.addProduct },
    { id: 'users'     as AdminTab,  icon: <Users size={16}/>,            label: 'Kuryerlar', show: permissions.manageUsers },
    { id: 'stores'    as AdminTab,  icon: <Store size={16}/>,            label: 'Do\'konlar', badge: storesWithPendingPrice.length > 0 ? storesWithPendingPrice.length : undefined, badgeColor: '#ef4444', show: permissions.addStore },
    { id: 'delivery'  as AdminTab,  icon: <Wallet size={16}/>,           label: 'Moliya', show: isSuperAdmin || permissions.manageFinance !== false || permissions.addStore },
    { id: 'kirim_chiqim' as AdminTab, icon: <ArrowLeftRight size={16}/>, label: 'Kirim/Chiqim', show: isSuperAdmin || (permissions.manageKirimChiqim !== false && (permissions.manageFinance !== false || permissions.addStore)) },
    { id: 'service_system' as AdminTab, icon: <MapIcon size={16}/>,      label: 'Servis tizimi', show: isSuperAdmin || permissions.manageServiceSystem !== false },
    { id: 'orders'    as AdminTab,  icon: <ShoppingBag size={16}/>,      label: 'Buyurtmalar', badge: orders.filter(o => o.status === 'pending').length, show: permissions.manageOrders },
    { id: 'receipts'  as AdminTab,  icon: <FileText size={16}/>,         label: 'Cheklar', badge: orders.filter(o => o.receiptStatus === 'unread').length, show: permissions.manageReceipts },
    { id: 'ratings'   as AdminTab,  icon: <Shield size={16}/>,           label: 'Sifat nazorati', show: permissions.viewRatings },
    { id: 'chats'     as AdminTab,  icon: <MessageSquare size={16}/>,    label: 'Chatlar (Support)', badge: chats.filter(c => c.unreadCountAdmin > 0).length, show: permissions.manageChats },
    { id: 'settings'  as AdminTab,  icon: <Settings size={16}/>,         label: 'Sozlamalar', show: isSuperAdmin || permissions.manageSettings },
  ].filter(i => i.show);

  /* ========== RENDER ========== */
  return (
    <div className={`admin-layout ${sidebarCollapsed ? 'sidebar-collapsed' : ''}`}>
      {/* Floating Reopen Button when collapsed */}
      {sidebarCollapsed && (
        <button
          className="admin-sidebar-reopen-floating"
          onClick={() => setSidebarCollapsed(false)}
          title="Menuni ochish"
        >
          <PanelLeftOpen size={20} />
          <span>Menu</span>
        </button>
      )}

      {/* Sidebar */}
      <aside className={`admin-sidebar ${sidebarCollapsed ? 'collapsed' : ''}`}>
        <div className="admin-sidebar-logo">
          <div className="navbar-logo-icon" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', width: '38px', height: '38px', borderRadius: '10px', flexShrink: 0, padding: '2px', background: 'rgba(2, 132, 199, 0.08)' }}>
            <UzunshopLogo size={34} />
          </div>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div className="navbar-logo-text" style={{ fontSize: 15, fontWeight: 900 }}>OsonUzun</div>
            <div style={{ fontSize: 11, color: 'var(--primary)', fontWeight: 600, marginTop: -2 }}>Admin Panel</div>
          </div>
          <button
            className="admin-sidebar-toggle-btn"
            onClick={() => setSidebarCollapsed(true)}
            title="Menuni yopish"
          >
            <PanelLeftClose size={20} />
          </button>
        </div>

        <nav className="admin-sidebar-nav">
          {navItems.map(item => (
            <button
              key={item.id}
              id={`admin-nav-${item.id}`}
              className={`admin-nav-item ${activeTab === item.id ? 'active' : ''}`}
              onClick={() => setActiveTab(item.id)}
            >
              {item.icon}{item.label}
              {item.badge ? (
                <span style={{
                  marginLeft: 'auto',
                  background: (item as any).badgeColor || 'var(--primary)',
                  color: 'white',
                  borderRadius: 10,
                  minWidth: 18,
                  height: 18,
                  padding: '0 5px',
                  fontSize: 11,
                  fontWeight: 800,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  boxShadow: (item as any).badgeColor ? '0 0 8px rgba(239, 68, 68, 0.7)' : undefined
                }}>
                  {item.badge}
                </span>
              ) : null}
            </button>
          ))}
        </nav>

        <div style={{
          padding: '8px 10px', background: subAdminSession ? 'rgba(14, 165, 233, 0.12)' : 'rgba(252,76,2,0.08)',
          borderRadius: 'var(--radius-md)', border: `1px solid ${subAdminSession ? '#0ea5e9' : 'rgba(252,76,2,0.2)'}`, marginTop: 8, marginBottom: 6,
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <Shield size={13} style={{ color: subAdminSession ? '#38bdf8' : 'var(--primary)' }} />
            <span style={{ fontSize: 12, color: subAdminSession ? '#38bdf8' : 'var(--primary)', fontWeight: 700 }}>
              {subAdminSession ? 'Yordamchi Admin' : 'Bosh Administrator'}
            </span>
          </div>
          <div style={{ fontSize: 11, color: subAdminSession ? '#38bdf8' : 'var(--text-muted)', marginTop: 2, fontWeight: 600 }}>
            {subAdminSession ? `@${subAdminSession.username} (${subAdminSession.name})` : (adminSettings?.username || 'admin')}
          </div>
        </div>

        <button id="admin-logout-btn" className="admin-nav-item" onClick={handleLogout} style={{ color: '#ef4444', padding: '8px 10px' }}>
          <LogOut size={16} /> Chiqish
        </button>
      </aside>

      {/* Main */}
      <main className="admin-main">

        {/* Global Pending Price Edit Alert Banner */}
        {pendingPriceProducts.length > 0 && (
          <div style={{
            background: 'linear-gradient(90deg, rgba(239, 68, 68, 0.18) 0%, rgba(185, 28, 28, 0.25) 100%)',
            border: '2px solid #ef4444',
            borderRadius: 12,
            padding: '12px 18px',
            marginBottom: 20,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 12,
            flexWrap: 'wrap',
            boxShadow: '0 4px 16px rgba(239, 68, 68, 0.25)'
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              <span style={{ fontSize: 24 }}>🔴</span>
              <div>
                <div style={{ fontWeight: 800, color: '#fca5a5', fontSize: 14, display: 'flex', alignItems: 'center', gap: 6 }}>
                  DIQQAT: Do'konlar tomonidan {pendingPriceProducts.length} ta mahsulot narxini o'zgartirish so'rovi yuborilgan!
                </div>
                <div style={{ fontSize: 12, color: '#e2e8f0', marginTop: 2 }}>
                  Admin tasdiqlashi talab etiladi. Yangi narxni ko'rib chiqib, tasdiqlang yoki rad eting.
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                setSelectedProductStoreFilter('all');
                setShowOnlyPendingPrice(true);
                setActiveTab('products');
              }}
              style={{
                background: '#ef4444',
                color: '#ffffff',
                border: 'none',
                borderRadius: 8,
                padding: '8px 16px',
                fontSize: 13,
                fontWeight: 800,
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: 6,
                boxShadow: '0 2px 8px rgba(239, 68, 68, 0.5)'
              }}
            >
              So'rovlarni ko'rish ({pendingPriceProducts.length}) &rarr;
            </button>
          </div>
        )}

        {/* ===== DASHBOARD ===== */}
        {activeTab === 'dashboard' && (
          <div>
            <div className="admin-header">
              <h1 className="admin-header-title">Bosh Sahifa</h1>
              <p className="admin-header-subtitle">Admin panelga xush kelibsiz</p>
            </div>
            <div className="admin-stats-row">
              {[
                { icon: <Package size={24}/>, value: products.length,     label: 'Mahsulotlar' },
                { icon: <Users size={24}/>,   value: courierUsers.length, label: 'Kuryerlar' },
                { icon: <Store size={24}/>,   value: stores.length,       label: 'Do\'konlar' },
                { icon: <ShoppingBag size={24}/>, value: orders.filter(o=>o.status==='pending').length, label: 'Yangi buyurtma' },
              ].map((s, i) => (
                <div key={i} className="admin-stat-card">
                  <div className="admin-stat-icon">{s.icon}</div>
                  <div>
                    <div className="admin-stat-value">{s.value}</div>
                    <div className="admin-stat-label">{s.label}</div>
                  </div>
                </div>
              ))}
            </div>

            <div className="admin-card">
              <h3 className="admin-card-title"><LayoutDashboard size={18}/> Tezkor amallar</h3>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12 }}>
                <button className="btn btn-outline" onClick={() => { setActiveTab('stores'); setShowAddStore(true); }}>
                  <Store size={16}/> Do'kon qo'shish
                </button>
                <button className="btn btn-outline" onClick={() => setShowAddCategoryModal(true)} style={{ color: '#0ea5e9', borderColor: '#0ea5e9' }}>
                  <FolderPlus size={16}/> Kategoriya qo'shish
                </button>
                <button className="btn btn-outline" onClick={() => { setActiveTab('products'); setShowAddProduct(true); }}>
                  <Plus size={16}/> Mahsulot qo'shish
                </button>
                <button className="btn btn-outline" onClick={() => { setActiveTab('users'); setShowAddUser(true); }}>
                  <Users size={16}/> Kuryer qo'shish
                </button>
              </div>
            </div>

            {/* Recent orders */}
            {orders.length > 0 && (
              <div className="admin-card">
                <h3 className="admin-card-title"><ShoppingBag size={18}/> So'nggi buyurtmalar</h3>
                <table className="admin-table">
                  <thead><tr><th>Mijoz</th><th>Telefon</th><th>Status</th><th>Narx</th></tr></thead>
                  <tbody>
                    {orders.slice(0,5).map(o => {
                      const st = statusLabels[o.status] || statusLabels.pending;
                      return (
                        <tr key={o.id}>
                          <td style={{ fontWeight: 600 }}>{o.userName}</td>
                          <td style={{ color: 'var(--text-muted)' }}>{o.userPhone}</td>
                          <td>
                            <span style={{ background: st.bg, color: st.color, padding: '3px 10px', borderRadius: 'var(--radius-full)', fontSize: 12, fontWeight: 700 }}>
                              {st.label}
                            </span>
                          </td>
                          <td style={{ color: 'var(--primary)', fontWeight: 700 }}>
                            {o.totalPrice > 0 ? `${o.totalPrice.toLocaleString()} so'm` : '—'}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* ===== MONITORING & ANALYTICS ===== */}
        {activeTab === 'monitoring' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 0 }}>
            <MonitoringSection
              orders={orders}
              products={products}
              stores={stores}
              couriers={courierUsers}
            />
            <FinanceReportsSection
              orders={orders}
              stores={stores}
              couriers={courierUsers}
              defaultCommission={parseFloat(settingDefaultCommission || '10')}
              defaultDeliveryFee={parseInt(settingDeliveryFee || '15000', 10)}
              defaultCourierCommission={parseFloat(settingCourierCommission || '0')}
              timeRange={orderTimeRange}
              onTimeRangeChange={(r) => setOrderTimeRange(r)}
              onRefresh={loadOrders}
            />
          </div>
        )}

        {/* ===== CUSTOMERS (MIJOZLAR) ===== */}
        {activeTab === 'customers' && (
          <div>
            <div className="admin-header">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
                <div>
                  <h1 className="admin-header-title" style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    <UserCheck size={28} color="var(--primary)"/> Mijozlar
                  </h1>
                  <p className="admin-header-subtitle">Tizimda ro'yxatdan o'tgan barcha mijozlar ma'lumotlari va profil boshqaruvi</p>
                </div>
                <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
                  <button
                    onClick={handleSyncAndCleanupCustomers}
                    className="btn btn-primary"
                    disabled={syncingCustomers}
                    style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 700 }}
                    title="Barcha mijozlar bazasini tekshirish, sinxronlash va nofaol qoldiqlarni tozalash"
                  >
                    <RefreshCw size={16} className={syncingCustomers ? 'animate-spin' : ''} />
                    {syncingCustomers ? 'Tozalanmoqda...' : 'Tizimni tozalash va sinxronlash'}
                  </button>
                  <button onClick={loadCustomers} className="btn btn-outline" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <RefreshCw size={16} className={customersLoading ? 'animate-spin' : ''} /> Yangilash
                  </button>
                </div>
              </div>
            </div>

            {/* Quick stats summary (Filterable Indicators) */}
            <div className="admin-stats-row" style={{ marginBottom: 20 }}>
              <div
                className="admin-stat-card"
                onClick={() => setCustomerFilter('all')}
                style={{
                  cursor: 'pointer',
                  transition: 'all 0.2s ease',
                  border: customerFilter === 'all' ? '2px solid #38bdf8' : '1px solid rgba(255, 255, 255, 0.08)',
                  background: customerFilter === 'all' ? 'rgba(56, 189, 248, 0.12)' : undefined,
                  boxShadow: customerFilter === 'all' ? '0 0 16px rgba(56, 189, 248, 0.25)' : undefined,
                  position: 'relative',
                  overflow: 'hidden'
                }}
                title="Barcha mijozlarni ko'rsatish"
              >
                <div className="admin-stat-icon" style={{ background: 'rgba(56, 189, 248, 0.15)', color: '#38bdf8' }}><Users size={22}/></div>
                <div>
                  <div className="admin-stat-value">{customers.length}</div>
                  <div className="admin-stat-label" style={{ fontWeight: customerFilter === 'all' ? 700 : 500, color: customerFilter === 'all' ? '#38bdf8' : '#94a3b8' }}>
                    Jami mijozlar {customerFilter === 'all' && '✓'}
                  </div>
                </div>
              </div>

              <div
                className="admin-stat-card"
                onClick={() => setCustomerFilter('active')}
                style={{
                  cursor: 'pointer',
                  transition: 'all 0.2s ease',
                  border: customerFilter === 'active' ? '2px solid #22c55e' : '1px solid rgba(255, 255, 255, 0.08)',
                  background: customerFilter === 'active' ? 'rgba(34, 197, 94, 0.12)' : undefined,
                  boxShadow: customerFilter === 'active' ? '0 0 16px rgba(34, 197, 94, 0.25)' : undefined
                }}
                title="Faqat faol mijozlarni ko'rsatish"
              >
                <div className="admin-stat-icon" style={{ background: 'rgba(34, 197, 94, 0.15)', color: '#22c55e' }}><CheckCircle2 size={22}/></div>
                <div>
                  <div className="admin-stat-value">{customers.filter(c => !c.isBlocked).length}</div>
                  <div className="admin-stat-label" style={{ fontWeight: customerFilter === 'active' ? 700 : 500, color: customerFilter === 'active' ? '#4ade80' : '#94a3b8' }}>
                    Faol mijozlar {customerFilter === 'active' && '✓'}
                  </div>
                </div>
              </div>

              <div
                className="admin-stat-card"
                onClick={() => setCustomerFilter('blocked')}
                style={{
                  cursor: 'pointer',
                  transition: 'all 0.2s ease',
                  border: customerFilter === 'blocked' ? '2px solid #ef4444' : '1px solid rgba(255, 255, 255, 0.08)',
                  background: customerFilter === 'blocked' ? 'rgba(239, 68, 68, 0.12)' : undefined,
                  boxShadow: customerFilter === 'blocked' ? '0 0 16px rgba(239, 68, 68, 0.25)' : undefined
                }}
                title="Faqat bloklangan mijozlarni ko'rsatish"
              >
                <div className="admin-stat-icon" style={{ background: 'rgba(239, 68, 68, 0.15)', color: '#ef4444' }}><Lock size={22}/></div>
                <div>
                  <div className="admin-stat-value">{customers.filter(c => c.isBlocked).length}</div>
                  <div className="admin-stat-label" style={{ fontWeight: customerFilter === 'blocked' ? 700 : 500, color: customerFilter === 'blocked' ? '#f87171' : '#94a3b8' }}>
                    Bloklangan {customerFilter === 'blocked' && '✓'}
                  </div>
                </div>
              </div>

              <div
                className="admin-stat-card"
                onClick={() => setCustomerFilter('forgot_password')}
                style={{
                  cursor: 'pointer',
                  transition: 'all 0.2s ease',
                  border: customerFilter === 'forgot_password' ? '2px solid #f59e0b' : '1px solid rgba(255, 255, 255, 0.08)',
                  background: customerFilter === 'forgot_password' ? 'rgba(245, 158, 11, 0.18)' : undefined,
                  boxShadow: customerFilter === 'forgot_password' ? '0 0 16px rgba(245, 158, 11, 0.3)' : undefined
                }}
                title="Parol tiklash so'rovlarini yuborgan mijozlar"
              >
                <div className="admin-stat-icon" style={{ background: 'rgba(245, 158, 11, 0.15)', color: '#f59e0b' }}><ShieldAlert size={22}/></div>
                <div>
                  <div className="admin-stat-value">{customers.filter(c => c.forgotPasswordRequested).length}</div>
                  <div className="admin-stat-label" style={{ fontWeight: customerFilter === 'forgot_password' ? 700 : 500, color: customerFilter === 'forgot_password' ? '#fbbf24' : '#94a3b8' }}>
                    Parol so'raganlar {customerFilter === 'forgot_password' && '✓'}
                  </div>
                </div>
              </div>
            </div>

            {/* Search filter & Sorting control */}
            <div className="admin-card" style={{ marginBottom: 20, padding: 16 }}>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'center', justifyContent: 'space-between' }}>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'center', flex: 1, minWidth: 280 }}>
                  <div style={{ position: 'relative', width: '100%', maxWidth: 400 }}>
                    <Search size={18} style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', color: '#94a3b8' }} />
                    <input
                      id="customer-search-filter"
                      name="customer-search-filter"
                      type="search"
                      autoComplete="off"
                      autoCorrect="off"
                      autoCapitalize="off"
                      spellCheck={false}
                      data-lpignore="true"
                      data-1p-ignore="true"
                      data-bwignore="true"
                      data-form-type="other"
                      className="form-input"
                      style={{ paddingLeft: 40, width: '100%' }}
                      placeholder="Ismi, familiyasi yoki telefon raqami bo'yicha qidirish..."
                      value={customerSearch}
                      onChange={e => setCustomerSearch(e.target.value)}
                    />
                  </div>

                  {/* Active filter badge if filter selected */}
                  {customerFilter !== 'all' && (
                    <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '6px 12px', borderRadius: 20, background: 'rgba(56, 189, 248, 0.15)', border: '1px solid rgba(56, 189, 248, 0.3)', color: '#38bdf8', fontSize: 13, fontWeight: 600 }}>
                      <span>Filtr: {
                        customerFilter === 'active' ? 'Faol mijozlar' :
                        customerFilter === 'blocked' ? 'Bloklangan mijozlar' :
                        'Parol so\'raganlar'
                      }</span>
                      <button
                        onClick={() => setCustomerFilter('all')}
                        style={{ background: 'none', border: 'none', color: '#38bdf8', cursor: 'pointer', padding: 0, display: 'flex', alignItems: 'center' }}
                        title="Filtrni tozalash"
                      >
                        <X size={14} />
                      </button>
                    </div>
                  )}
                </div>

                {/* Quick select sort dropdown */}
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <span style={{ fontSize: 13, color: '#94a3b8', whiteSpace: 'nowrap' }}>Saralash:</span>
                  <select
                    className="form-input"
                    style={{ width: 'auto', background: '#1e293b', color: '#f8fafc', border: '1px solid #334155', padding: '8px 12px', fontSize: 13 }}
                    value={customerSortField ? `${customerSortField}-${customerSortOrder}` : 'default'}
                    onChange={(e) => {
                      const val = e.target.value;
                      if (val === 'default') {
                        setCustomerSortField(null);
                      } else {
                        const [field, order] = val.split('-');
                        setCustomerSortField(field as 'firstName' | 'lastName' | 'phone' | 'date');
                        setCustomerSortOrder(order as 'asc' | 'desc');
                      }
                    }}
                  >
                    <option value="default">Standart</option>
                    <option value="firstName-asc">Ism (A - Z)</option>
                    <option value="firstName-desc">Ism (Z - A)</option>
                    <option value="lastName-asc">Familiya (A - Z)</option>
                    <option value="lastName-desc">Familiya (Z - A)</option>
                    <option value="phone-asc">Telefon (Kichik (0-9))</option>
                    <option value="phone-desc">Telefon (Katta (9-0))</option>
                    <option value="date-desc">Ro'yxatdan o'tgan (Yangi birinchi)</option>
                    <option value="date-asc">Ro'yxatdan o'tgan (Eski birinchi)</option>
                  </select>
                </div>
              </div>
            </div>

            {/* Customers table */}
            <div className="admin-card">
              {customersLoading ? (
                <div style={{ padding: 40, textAlign: 'center', color: '#94a3b8' }}>
                  <RefreshCw size={24} className="animate-spin" style={{ margin: '0 auto 12px' }} />
                  Mijozlar ma'lumotlari yuklanmoqda...
                </div>
              ) : customers.length === 0 ? (
                <div style={{ padding: 40, textAlign: 'center', color: '#94a3b8' }}>
                  <UserCheck size={40} style={{ margin: '0 auto 12px', opacity: 0.5 }} />
                  Hozircha ro'yxatdan o'tgan mijozlar mavjud emas.
                </div>
              ) : (
                <div style={{ overflowX: 'auto' }}>
                  <table className="admin-table">
                    <thead>
                      <tr>
                        {/* Ism Sort Header */}
                        <th
                          onClick={() => handleCustomerSort('firstName')}
                          style={{ cursor: 'pointer', userSelect: 'none', color: customerSortField === 'firstName' ? '#38bdf8' : 'inherit' }}
                          title="Ism bo'yicha saralash (A-Z / Z-A)"
                        >
                          <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                            <span>Ism</span>
                            {customerSortField === 'firstName' ? (
                              customerSortOrder === 'asc' ? <ArrowUp size={14} style={{ color: '#38bdf8' }} /> : <ArrowDown size={14} style={{ color: '#38bdf8' }} />
                            ) : (
                              <ArrowUpDown size={13} style={{ opacity: 0.35 }} />
                            )}
                          </div>
                        </th>

                        {/* Familiya Sort Header */}
                        <th
                          onClick={() => handleCustomerSort('lastName')}
                          style={{ cursor: 'pointer', userSelect: 'none', color: customerSortField === 'lastName' ? '#38bdf8' : 'inherit' }}
                          title="Familiya bo'yicha saralash (A-Z / Z-A)"
                        >
                          <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                            <span>Familiya</span>
                            {customerSortField === 'lastName' ? (
                              customerSortOrder === 'asc' ? <ArrowUp size={14} style={{ color: '#38bdf8' }} /> : <ArrowDown size={14} style={{ color: '#38bdf8' }} />
                            ) : (
                              <ArrowUpDown size={13} style={{ opacity: 0.35 }} />
                            )}
                          </div>
                        </th>

                        {/* Phone Sort Header */}
                        <th
                          onClick={() => handleCustomerSort('phone')}
                          style={{ cursor: 'pointer', userSelect: 'none', color: customerSortField === 'phone' ? '#38bdf8' : 'inherit' }}
                          title="Telefon raqami bo'yicha saralash"
                        >
                          <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                            <span>Telefon raqami</span>
                            {customerSortField === 'phone' ? (
                              customerSortOrder === 'asc' ? <ArrowUp size={14} style={{ color: '#38bdf8' }} /> : <ArrowDown size={14} style={{ color: '#38bdf8' }} />
                            ) : (
                              <ArrowUpDown size={13} style={{ opacity: 0.35 }} />
                            )}
                          </div>
                        </th>

                        <th>Parol</th>
                        <th>Status</th>

                        {/* Registration Date Sort Header */}
                        <th
                          onClick={() => handleCustomerSort('date')}
                          style={{ cursor: 'pointer', userSelect: 'none', color: customerSortField === 'date' ? '#38bdf8' : 'inherit' }}
                          title="Ro'yxatdan o'tgan sana bo'yicha saralash (Yangi / Eski)"
                        >
                          <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                            <span>Ro'yxatdan o'tgan</span>
                            {customerSortField === 'date' ? (
                              customerSortOrder === 'asc' ? <ArrowUp size={14} style={{ color: '#38bdf8' }} /> : <ArrowDown size={14} style={{ color: '#38bdf8' }} />
                            ) : (
                              <ArrowUpDown size={13} style={{ opacity: 0.35 }} />
                            )}
                          </div>
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {customers
                        .filter(c => {
                          // 1. Indicator card filter
                          if (customerFilter === 'active' && c.isBlocked) return false;
                          if (customerFilter === 'blocked' && !c.isBlocked) return false;
                          if (customerFilter === 'forgot_password' && !c.forgotPasswordRequested) return false;

                          // 2. Text search filter
                          if (!customerSearch.trim()) return true;
                          const q = customerSearch.toLowerCase();
                          const fullName = `${c.firstName || ''} ${c.lastName || ''}`.toLowerCase();
                          const p = (c.phone || '').toLowerCase();
                          const cp = (c.cleanPhone || '').toLowerCase();
                          return fullName.includes(q) || p.includes(q) || cp.includes(q);
                        })
                        .sort((a, b) => {
                          if (!customerSortField) return 0;
                          let res = 0;
                          if (customerSortField === 'firstName') {
                            const nameA = (a.firstName || '').trim().toLowerCase();
                            const nameB = (b.firstName || '').trim().toLowerCase();
                            res = nameA.localeCompare(nameB);
                          } else if (customerSortField === 'lastName') {
                            const nameA = (a.lastName || '').trim().toLowerCase();
                            const nameB = (b.lastName || '').trim().toLowerCase();
                            res = nameA.localeCompare(nameB);
                          } else if (customerSortField === 'phone') {
                            const phoneA = (a.cleanPhone || a.phone || '').toLowerCase();
                            const phoneB = (b.cleanPhone || b.phone || '').toLowerCase();
                            res = phoneA.localeCompare(phoneB);
                          } else if (customerSortField === 'date') {
                            const dateA = a.createdAt ? new Date(a.createdAt).getTime() : 0;
                            const dateB = b.createdAt ? new Date(b.createdAt).getTime() : 0;
                            res = dateA - dateB;
                          }
                          return customerSortOrder === 'asc' ? res : -res;
                        })
                        .map((c) => (
                          <tr key={c.uid} onClick={() => handleOpenCustomerDetail(c)} style={{ cursor: 'pointer' }}>
                            <td>
                              <div style={{ fontWeight: 700, color: '#f8fafc', fontSize: 14 }}>
                                {c.firstName || '—'}
                              </div>
                            </td>
                            <td>
                              <div style={{ fontWeight: 600, color: '#cbd5e1', fontSize: 14 }}>
                                {c.lastName || '—'}
                              </div>
                            </td>
                            <td>
                              <span style={{ fontFamily: 'monospace', fontWeight: 600, color: '#38bdf8', fontSize: 13, whiteSpace: 'nowrap' }}>
                                {c.phone}
                              </span>
                            </td>
                            <td>
                              {c.password ? (
                                <span style={{ fontSize: 13, color: '#f59e0b', fontWeight: 700, fontFamily: 'monospace', background: 'rgba(245, 158, 11, 0.15)', border: '1px solid rgba(245, 158, 11, 0.3)', padding: '4px 10px', borderRadius: 8, display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                                  <Key size={13} color="#f59e0b" />
                                  {c.password}
                                </span>
                              ) : (
                                <span onClick={() => handleOpenCustomerDetail(c)} style={{ fontSize: 12, color: '#f87171', fontWeight: 700, background: 'rgba(239, 68, 68, 0.1)', border: '1px solid rgba(239, 68, 68, 0.3)', padding: '4px 8px', borderRadius: 6, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                                  ⚠️ Parol saqlanmagan (O'rnatish)
                                </span>
                              )}
                            </td>
                            <td>
                              <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                                {c.isBlocked ? (
                                  <span style={{ background: 'rgba(239, 68, 68, 0.15)', color: '#f87171', padding: '4px 10px', borderRadius: 20, fontSize: 12, fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: 4, width: 'fit-content' }}>
                                    <Lock size={12}/> Bloklangan
                                  </span>
                                ) : (
                                  <span style={{ background: 'rgba(34, 197, 94, 0.15)', color: '#4ade80', padding: '4px 10px', borderRadius: 20, fontSize: 12, fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: 4, width: 'fit-content' }}>
                                    <CheckCircle2 size={12}/> Faol
                                  </span>
                                )}
                                {c.forgotPasswordRequested && (
                                  <span style={{ background: 'rgba(245, 158, 11, 0.2)', color: '#fbbf24', padding: '2px 8px', borderRadius: 12, fontSize: 11, fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: 4, width: 'fit-content' }}>
                                    <ShieldAlert size={12}/> Parol so'ralgan!
                                  </span>
                                )}
                                {(c.hasPendingEdits || c.oldFirstName || c.oldLastName || c.oldPhone || c.oldPassword) && (
                                  <span style={{ background: 'rgba(56, 189, 248, 0.2)', color: '#38bdf8', padding: '2px 8px', borderRadius: 12, fontSize: 11, fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: 4, width: 'fit-content' }}>
                                    ⭐ Yangilangan (Eski ma'lumot*)
                                  </span>
                                )}
                              </div>
                            </td>
                            <td style={{ fontSize: 12, color: '#94a3b8' }}>
                              {c.createdAt ? new Date(c.createdAt).toLocaleDateString('uz-UZ') : '—'}
                            </td>
                          </tr>
                        ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {/* Customer Detail / Action Modal */}
            {selectedCustomer && (
              <div className="modal-overlay" style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.85)', zIndex: 2000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16 }}>
                <div className="modal" style={{ width: '100%', maxWidth: 580, background: '#151d2a', border: '1px solid #334155', borderRadius: 20, padding: 28, color: '#f8fafc', boxShadow: '0 25px 50px rgba(0,0,0,0.8)' }}>
                  
                  {/* Modal Header */}
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20, borderBottom: '1px solid #1e293b', paddingBottom: 16 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                      <div style={{ width: 44, height: 44, borderRadius: '50%', background: 'rgba(252,76,2,0.15)', color: 'var(--primary)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 800, fontSize: 18 }}>
                        {selectedCustomer.firstName?.[0]?.toUpperCase() || 'M'}
                      </div>
                      <div>
                        <h3 style={{ fontWeight: 800, fontSize: 18, margin: 0 }}>
                          {selectedCustomer.firstName} {selectedCustomer.lastName}
                        </h3>
                        <span style={{ fontSize: 12, color: '#94a3b8' }}>Mijoz profili ma'lumotlari</span>
                      </div>
                    </div>
                    <button onClick={() => setSelectedCustomer(null)} style={{ background: 'none', border: 'none', color: '#94a3b8', cursor: 'pointer', padding: 4 }}><X size={22}/></button>
                  </div>

                  {/* Password Reset Alert Banner if applicable */}
                  {selectedCustomer.forgotPasswordRequested && (
                    <div style={{ background: 'rgba(245, 158, 11, 0.15)', border: '1px solid rgba(245, 158, 11, 0.4)', borderRadius: 12, padding: 14, marginBottom: 20, display: 'flex', alignItems: 'flex-start', gap: 12 }}>
                      <ShieldAlert size={22} color="#f59e0b" style={{ flexShrink: 0, marginTop: 2 }} />
                      <div style={{ flex: 1 }}>
                        <div style={{ fontWeight: 700, color: '#fbbf24', fontSize: 14, marginBottom: 4 }}>Parolni unutgan haqida signal kelgan!</div>
                        <div style={{ fontSize: 12, color: '#cbd5e1', lineHeight: 1.5, marginBottom: 8 }}>
                          Mijoz login sahifasida "Parol esimdan chiqdi" tugmasini bosgan. Iltimos mijoz bilan bog'lanib parolini yangilang.
                        </div>
                        <button
                          onClick={handleResolvePasswordReset}
                          disabled={savingCustomer}
                          className="btn btn-sm"
                          style={{ background: '#f59e0b', color: '#000', fontWeight: 700, fontSize: 12, border: 'none', cursor: 'pointer' }}
                        >
                          Signalni yopish (Muammo hal qilindi)
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Blocked Alert Banner if applicable */}
                  {selectedCustomer.isBlocked && (
                    <div style={{ background: 'rgba(239, 68, 68, 0.15)', border: '1px solid rgba(239, 68, 68, 0.4)', borderRadius: 12, padding: 14, marginBottom: 20, display: 'flex', alignItems: 'center', gap: 12 }}>
                      <Lock size={20} color="#ef4444" />
                      <div style={{ fontSize: 13, color: '#f87171', fontWeight: 600 }}>
                        Ushbu profil vaqtincha bloklangan. Mijoz tizimga kirganda taqiq haqida xabar ko'rinadi va mahsulot sotib ololmaydi.
                      </div>
                    </div>
                  )}

                  {/* Temporary Old Data Box (* marked) */}
                  {(selectedCustomer.hasPendingEdits || selectedCustomer.oldFirstName || selectedCustomer.oldLastName || selectedCustomer.oldPhone || selectedCustomer.oldPassword) && (
                    <div style={{ background: 'rgba(56, 189, 248, 0.12)', border: '1px solid rgba(56, 189, 248, 0.4)', borderRadius: 14, padding: 16, marginBottom: 20 }}>
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, marginBottom: 12, flexWrap: 'wrap' }}>
                        <div style={{ fontWeight: 800, color: '#38bdf8', fontSize: 14, display: 'flex', alignItems: 'center', gap: 6 }}>
                          ⭐ Mijoz o'zgartirgan ma'lumotlar (Eski ➔ Yangi holat):
                        </div>
                        <button
                          type="button"
                          onClick={handleConfirmAndClearOldCustomerData}
                          disabled={savingCustomer}
                          className="btn btn-sm"
                          style={{ background: '#22c55e', color: '#000000', fontWeight: 900, fontSize: 13, border: 'none', cursor: 'pointer', padding: '6px 16px', borderRadius: 10, boxShadow: '0 4px 12px rgba(34, 197, 94, 0.3)' }}
                          title="OK tugmasi bosilganda o'zgarishlar tasdiqlanib, profil oddiy holatga o'tadi"
                        >
                          OK (Tasdiqlash va oddiy holatga o'tkazish)
                        </button>
                      </div>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 10, background: 'rgba(15, 23, 42, 0.8)', padding: 14, borderRadius: 12, border: '1px solid #334155' }}>
                        {selectedCustomer.oldFirstName && (
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 13 }}>
                            <span style={{ color: '#94a3b8', fontWeight: 600 }}>Ism:</span>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                              <span style={{ color: '#ef4444', textDecoration: 'line-through' }}>{selectedCustomer.oldFirstName}</span>
                              <span style={{ color: '#94a3b8' }}>➔</span>
                              <strong style={{ color: '#22c55e' }}>{selectedCustomer.firstName}</strong>
                            </div>
                          </div>
                        )}
                        {selectedCustomer.oldLastName && (
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 13 }}>
                            <span style={{ color: '#94a3b8', fontWeight: 600 }}>Familiya:</span>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                              <span style={{ color: '#ef4444', textDecoration: 'line-through' }}>{selectedCustomer.oldLastName}</span>
                              <span style={{ color: '#94a3b8' }}>➔</span>
                              <strong style={{ color: '#22c55e' }}>{selectedCustomer.lastName}</strong>
                            </div>
                          </div>
                        )}
                        {selectedCustomer.oldPhone && (
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 13 }}>
                            <span style={{ color: '#94a3b8', fontWeight: 600 }}>Telefon:</span>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontFamily: 'monospace' }}>
                              <span style={{ color: '#ef4444', textDecoration: 'line-through' }}>{selectedCustomer.oldPhone}</span>
                              <span style={{ color: '#94a3b8' }}>➔</span>
                              <strong style={{ color: '#38bdf8' }}>{selectedCustomer.phone}</strong>
                            </div>
                          </div>
                        )}
                        {selectedCustomer.oldPassword && (
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 13 }}>
                            <span style={{ color: '#94a3b8', fontWeight: 600 }}>Parol:</span>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontFamily: 'monospace' }}>
                              <span style={{ color: '#ef4444', textDecoration: 'line-through' }}>{selectedCustomer.oldPassword}</span>
                              <span style={{ color: '#94a3b8' }}>➔</span>
                              <strong style={{ color: '#f59e0b' }}>{selectedCustomer.password}</strong>
                            </div>
                          </div>
                        )}
                        {selectedCustomer.updatedAt && (
                          <div style={{ borderTop: '1px solid #1e293b', paddingTop: 8, marginTop: 4, display: 'flex', justifyContent: 'space-between', fontSize: 12 }}>
                            <span style={{ color: '#94a3b8' }}>O'zgartirilgan vaqt:</span>
                            <strong style={{ color: '#38bdf8' }}>
                              {new Date(selectedCustomer.updatedAt).toLocaleString('uz-UZ')}
                            </strong>
                          </div>
                        )}
                      </div>
                    </div>
                  )}

                  {/* Content - View or Edit */}
                  {!isEditingCustomer ? (
                    <div>
                      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16, background: '#0f172a', padding: 18, borderRadius: 14, border: '1px solid #1e293b', marginBottom: 24 }}>
                        <div>
                          <div style={{ fontSize: 12, color: '#94a3b8', marginBottom: 2 }}>Ism:</div>
                          <div style={{ fontWeight: 700, color: '#f8fafc', fontSize: 15 }}>{selectedCustomer.firstName}</div>
                        </div>
                        <div>
                          <div style={{ fontSize: 12, color: '#94a3b8', marginBottom: 2 }}>Familiya:</div>
                          <div style={{ fontWeight: 700, color: '#f8fafc', fontSize: 15 }}>{selectedCustomer.lastName}</div>
                        </div>
                        <div>
                          <div style={{ fontSize: 12, color: '#94a3b8', marginBottom: 2 }}>Telefon raqami:</div>
                          <div style={{ fontWeight: 700, color: '#38bdf8', fontSize: 15, fontFamily: 'monospace' }}>{selectedCustomer.phone}</div>
                        </div>
                        <div>
                          <div style={{ fontSize: 12, color: '#94a3b8', marginBottom: 2 }}>Saqlangan Parol:</div>
                          <div style={{ fontWeight: 700, color: '#f59e0b', fontSize: 15, fontFamily: 'monospace' }}>{selectedCustomer.password || '—'}</div>
                        </div>
                        <div>
                          <div style={{ fontSize: 12, color: '#94a3b8', marginBottom: 2 }}>Status:</div>
                          <div>
                            {selectedCustomer.isBlocked ? (
                              <span style={{ color: '#ef4444', fontWeight: 700, fontSize: 13 }}>⛔ Bloklangan</span>
                            ) : (
                              <span style={{ color: '#22c55e', fontWeight: 700, fontSize: 13 }}>✅ Faol</span>
                            )}
                          </div>
                        </div>
                        <div>
                          <div style={{ fontSize: 12, color: '#94a3b8', marginBottom: 2 }}>Ro'yxatdan o'tgan sana:</div>
                          <div style={{ fontSize: 13, color: '#cbd5e1' }}>
                            {selectedCustomer.createdAt ? new Date(selectedCustomer.createdAt).toLocaleString('uz-UZ') : '—'}
                          </div>
                        </div>
                        {selectedCustomer.updatedAt && (
                          <div style={{ gridColumn: '1 / -1' }}>
                            <div style={{ fontSize: 12, color: '#94a3b8', marginBottom: 2 }}>Oxirgi yangilangan sana va vaqt:</div>
                            <div style={{ fontSize: 13, color: '#38bdf8', fontWeight: 700 }}>
                              {new Date(selectedCustomer.updatedAt).toLocaleString('uz-UZ')}
                            </div>
                          </div>
                        )}
                      </div>

                      {/* Delete confirmation sub-view */}
                      {showCustomerDeleteConfirm ? (
                        <div style={{ background: 'rgba(239, 68, 68, 0.1)', border: '2px solid #ef4444', borderRadius: 14, padding: 18, marginBottom: 20 }}>
                          <h4 style={{ color: '#ef4444', fontWeight: 800, margin: '0 0 8px 0', fontSize: 15 }}>
                            ⚠️ Ushbu mijozni o'chirishni tasdiqlaysizmi?
                          </h4>
                          <p style={{ fontSize: 13, color: '#cbd5e1', lineHeight: 1.5, marginBottom: 12 }}>
                            Agarda "Ha" tugmasi bosilsa va Admin haqiqiy paroli tasdiqlansa, ushbu profil va uning ma'lumotlari tizimdan butunlay o'chib ketadi hamda uning <b>{selectedCustomer.phone}</b> raqami ozod bo'lib, qayta ro'yxatdan o'tishi mumkin bo'ladi!
                          </p>

                          <div style={{ marginBottom: 16 }}>
                            <label style={{ display: 'block', fontSize: 12, color: '#f8fafc', fontWeight: 600, marginBottom: 6 }}>
                              Tasdiqlash uchun Admin parolingizni kiriting:
                            </label>
                            <input
                              id={`admin-delete-confirm-${selectedCustomer.uid}`}
                              name={`admin-delete-confirm-${selectedCustomer.uid}`}
                              type="password"
                              autoComplete="new-password"
                              data-lpignore="true"
                              data-1p-ignore="true"
                              data-bwignore="true"
                              data-form-type="other"
                              className="form-input"
                              placeholder="Admin paroli..."
                              value={deleteAdminPassword}
                              onChange={e => setDeleteAdminPassword(e.target.value)}
                              style={{ width: '100%', borderColor: '#ef4444', background: '#0f172a', color: '#fff' }}
                            />
                          </div>

                          <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end' }}>
                            <button
                              type="button"
                              className="btn btn-ghost btn-sm"
                              onClick={() => {
                                setShowCustomerDeleteConfirm(false);
                                setDeleteAdminPassword('');
                              }}
                              disabled={savingCustomer}
                            >
                              Yo'q, bekor qilish
                            </button>
                            <button
                              type="button"
                              className="btn btn-sm"
                              onClick={handleDeleteCustomer}
                              disabled={savingCustomer || !deleteAdminPassword.trim()}
                              style={{ background: '#ef4444', color: '#fff', fontWeight: 800 }}
                            >
                              {savingCustomer ? 'O\'chirilmoqda...' : 'Ha, haqiqiy parol bilan o\'chirish'}
                            </button>
                          </div>
                        </div>
                      ) : (
                        /* Standard Action Buttons: O'chirish, Tahrirlash, Bloklash */
                        <div style={{ display: 'flex', gap: 10, justifyContent: 'space-between', flexWrap: 'wrap' }}>
                          <button
                            type="button"
                            className="btn btn-outline"
                            onClick={() => setShowCustomerDeleteConfirm(true)}
                            style={{ borderColor: '#ef4444', color: '#ef4444', display: 'flex', alignItems: 'center', gap: 6 }}
                          >
                            <Trash2 size={16}/> O'chirish
                          </button>
                          <div style={{ display: 'flex', gap: 10 }}>
                            <button
                              type="button"
                              className="btn btn-outline"
                              onClick={() => setIsEditingCustomer(true)}
                              style={{ borderColor: '#38bdf8', color: '#38bdf8', display: 'flex', alignItems: 'center', gap: 6 }}
                            >
                              <Edit3 size={16}/> Tahrirlash
                            </button>
                            <button
                              type="button"
                              className="btn"
                              onClick={handleToggleBlockCustomer}
                              disabled={savingCustomer}
                              style={{
                                background: selectedCustomer.isBlocked ? '#22c55e' : '#f59e0b',
                                color: '#000', fontWeight: 700, display: 'flex', alignItems: 'center', gap: 6, border: 'none'
                              }}
                            >
                              <Lock size={16}/> {selectedCustomer.isBlocked ? 'Blokdan chiqarish' : 'Bloklash'}
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  ) : (
                    /* Edit Form */
                    <form onSubmit={handleSaveCustomerEdit}>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 14, marginBottom: 20 }}>
                        <div className="form-group">
                          <label className="form-label" style={{ fontWeight: 600 }}>Ismi (faqat harflar):</label>
                          <input
                            type="text"
                            className="form-input"
                            value={editFirstName}
                            onChange={e => setEditFirstName(e.target.value.replace(/[^a-zA-Zʻʼ’\u0400-\u04FF\s-]/g, ''))}
                            required
                          />
                        </div>
                        <div className="form-group">
                          <label className="form-label" style={{ fontWeight: 600 }}>Familiyasi (faqat harflar):</label>
                          <input
                            type="text"
                            className="form-input"
                            value={editLastName}
                            onChange={e => setEditLastName(e.target.value.replace(/[^a-zA-Zʻʼ’\u0400-\u04FF\s-]/g, ''))}
                            required
                          />
                        </div>
                        <div className="form-group">
                          <label className="form-label" style={{ fontWeight: 600 }}>Telefon raqami:</label>
                          <input
                            type="text"
                            className="form-input"
                            value={editPhone}
                            onChange={e => setEditPhone(formatUzPhone(e.target.value))}
                            required
                            style={editPhoneDuplicate ? { borderColor: '#ef4444', background: 'rgba(239, 68, 68, 0.1)', color: '#fca5a5' } : {}}
                          />
                          {editPhoneDuplicate && (
                            <div style={{ color: '#ef4444', fontSize: 12, fontWeight: 700, marginTop: 6, display: 'flex', alignItems: 'center', gap: 6 }}>
                              <AlertCircle size={14} color="#ef4444" /> Ushbu tel raqam tizimda mavjud, boshqa raqam kiriting
                            </div>
                          )}
                        </div>
                        <div className="form-group">
                          <label className="form-label" style={{ fontWeight: 600 }}>Parol (kamida 6 ta belgi):</label>
                          <input
                            type="text"
                            className="form-input"
                            value={editPassword}
                            onChange={e => setEditPassword(e.target.value)}
                            maxLength={16}
                            placeholder="Yangi parol..."
                          />
                        </div>
                      </div>

                      <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end' }}>
                        <button type="button" className="btn btn-ghost" onClick={() => setIsEditingCustomer(false)} disabled={savingCustomer}>
                          Bekor qilish
                        </button>
                        <button type="submit" className="btn btn-primary" disabled={savingCustomer} style={{ background: '#0ea5e9', borderColor: '#0ea5e9' }}>
                          <Save size={16}/> {savingCustomer ? 'Saqlanmoqda...' : 'O\'zgarishlarni Saqlash'}
                        </button>
                      </div>
                    </form>
                  )}

                </div>
              </div>
            )}
          </div>
        )}

        {/* ===== REKLAMA VA AKSIYALAR ===== */}
        {activeTab === 'banners' && (
          <div>
            <div className="admin-header">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
                <div>
                  <h1 className="admin-header-title" style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    <Megaphone color="#38bdf8" size={28} /> Reklama va Aksiyalar
                  </h1>
                  <p className="admin-header-subtitle">
                    Bosh sahifadagi panarama bannerlar, rasmlar va batafsil ma'lumotlarni boshqarish
                  </p>
                </div>
                <button className="btn btn-primary" onClick={handleOpenAddBanner} style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 700 }}>
                  <Plus size={18} /> Yangi Reklama / Aksiya
                </button>
              </div>
            </div>

            {/* Filter Buttons */}
            <div style={{ display: 'flex', gap: 10, marginBottom: 20 }}>
              <button
                className={`btn ${bannerFilter === 'all' ? 'btn-primary' : 'btn-outline'}`}
                onClick={() => setBannerFilter('all')}
                style={{ borderRadius: 10, padding: '8px 16px', fontWeight: 700 }}
              >
                Barchasi ({banners.length})
              </button>
              <button
                className={`btn ${bannerFilter === 'reklama' ? 'btn-primary' : 'btn-outline'}`}
                onClick={() => setBannerFilter('reklama')}
                style={{ borderRadius: 10, padding: '8px 16px', fontWeight: 700, color: bannerFilter === 'reklama' ? '#fff' : '#38bdf8', borderColor: '#38bdf8' }}
              >
                <Megaphone size={16} /> Reklamalar ({banners.filter(b => b.type === 'reklama').length})
              </button>
              <button
                className={`btn ${bannerFilter === 'aksiya' ? 'btn-primary' : 'btn-outline'}`}
                onClick={() => setBannerFilter('aksiya')}
                style={{ borderRadius: 10, padding: '8px 16px', fontWeight: 700, color: bannerFilter === 'aksiya' ? '#fff' : '#ec4899', borderColor: '#ec4899' }}
              >
                <Tag size={16} /> Aksiyalar ({banners.filter(b => b.type === 'aksiya').length})
              </button>
            </div>

            {/* Banners Grid */}
            {banners.filter(b => bannerFilter === 'all' || b.type === bannerFilter).length === 0 ? (
              <div style={{ textAlign: 'center', padding: '60px 20px', background: 'var(--bg-surface)', borderRadius: 16, border: '1px solid var(--border-subtle)' }}>
                <Megaphone size={48} color="var(--text-muted)" style={{ marginBottom: 12 }} />
                <h3 style={{ margin: 0, fontSize: 18, fontWeight: 700, color: 'var(--text-primary)' }}>Xech qanday reklama yoki aksiya topilmadi</h3>
                <p style={{ margin: '6px 0 16px 0', color: 'var(--text-muted)' }}>Yangi reklama yoki aksiya qo'shish uchun yuqoridagi tugmani bosing</p>
                <button className="btn btn-primary" onClick={handleOpenAddBanner}>
                  <Plus size={16} /> Qo'shish
                </button>
              </div>
            ) : (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(320px, 1fr))', gap: 20 }}>
                {banners
                  .filter(b => bannerFilter === 'all' || b.type === bannerFilter)
                  .map((item) => (
                    <div
                      key={item.id}
                      style={{
                        background: '#0f172a',
                        border: '1px solid rgba(255, 255, 255, 0.12)',
                        borderRadius: 16,
                        overflow: 'hidden',
                        display: 'flex',
                        flexDirection: 'column',
                        justifyContent: 'space-between',
                        boxShadow: '0 8px 24px rgba(0, 0, 0, 0.4)',
                        transition: 'transform 0.2s ease, border-color 0.2s ease'
                      }}
                    >
                      <div>
                        {/* Header Badge */}
                        <div style={{ padding: '12px 16px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', background: 'rgba(255,255,255,0.03)', borderBottom: '1px solid rgba(255,255,255,0.06)' }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                            <span
                              style={{
                                padding: '4px 10px',
                                borderRadius: 8,
                                fontSize: 12,
                                fontWeight: 800,
                                background: item.type === 'reklama' ? 'rgba(56, 189, 248, 0.15)' : 'rgba(236, 72, 153, 0.15)',
                                color: item.type === 'reklama' ? '#38bdf8' : '#ec4899',
                                border: item.type === 'reklama' ? '1px solid rgba(56, 189, 248, 0.3)' : '1px solid rgba(236, 72, 153, 0.3)'
                              }}
                            >
                              {item.tag || (item.type === 'reklama' ? 'Reklama' : 'Aksiya')}
                            </span>
                            {item.discount && (
                              <span style={{ padding: '4px 8px', borderRadius: 8, fontSize: 12, fontWeight: 800, background: '#fc4c02', color: '#fff' }}>
                                {item.discount}
                              </span>
                            )}
                          </div>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                            {/* Ko'rilganlar soni indicator */}
                            <span
                              style={{
                                fontSize: 12,
                                color: '#38bdf8',
                                fontWeight: 700,
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: 4,
                                background: 'rgba(56, 189, 248, 0.12)',
                                padding: '3px 8px',
                                borderRadius: 6,
                                border: '1px solid rgba(56, 189, 248, 0.25)'
                              }}
                              title="Ko'rilganlar soni"
                            >
                              <Eye size={13} /> {(item.viewsCount || 0).toLocaleString()}
                            </span>

                            {/* Tartib raqami */}
                            <span style={{ fontSize: 12, color: '#94a3b8', fontWeight: 600 }}>
                              #{item.sortOrder || 1}
                            </span>
                          </div>
                        </div>

                        {/* Images Preview Grid (2 Images: Panorama & Detail) */}
                        <div style={{ padding: 12, display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                          {/* Rasm 1: Panarama */}
                          <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                            <span style={{ fontSize: 10, fontWeight: 700, color: '#38bdf8', textTransform: 'uppercase' }}>
                              Rasm 1 (Panarama)
                            </span>
                            <div style={{ width: '100%', aspectRatio: '16/9', borderRadius: 10, overflow: 'hidden', background: '#020617', border: '1px solid #1e293b', position: 'relative' }}>
                              <img
                                src={item.image}
                                alt={item.title}
                                onError={(e) => {
                                  const img = e.currentTarget as HTMLImageElement;
                                  img.style.display = 'none';
                                  if (img.nextElementSibling) (img.nextElementSibling as HTMLElement).style.display = 'flex';
                                }}
                                style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                              />
                              <div style={{ display: 'none', width: '100%', height: '100%', alignItems: 'center', justifyContent: 'center', padding: 8, textAlign: 'center', fontSize: 11, fontWeight: 700, color: '#f87171', background: 'rgba(239, 68, 68, 0.1)' }}>
                                ⚠️ Rasm havolasi ishlamayapti (qayta yuklang)
                              </div>
                            </div>
                          </div>

                          {/* Rasm 2: Detail */}
                          <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                            <span style={{ fontSize: 10, fontWeight: 700, color: '#ec4899', textTransform: 'uppercase' }}>
                              Rasm 2 (Batafsil)
                            </span>
                            <div style={{ width: '100%', aspectRatio: '16/9', borderRadius: 10, overflow: 'hidden', background: '#020617', border: '1px solid #1e293b', position: 'relative' }}>
                              <img
                                src={item.detailImage || item.image}
                                alt={item.title}
                                onError={(e) => {
                                  const img = e.currentTarget as HTMLImageElement;
                                  img.style.display = 'none';
                                  if (img.nextElementSibling) (img.nextElementSibling as HTMLElement).style.display = 'flex';
                                }}
                                style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                              />
                              <div style={{ display: 'none', width: '100%', height: '100%', alignItems: 'center', justifyContent: 'center', padding: 8, textAlign: 'center', fontSize: 11, fontWeight: 700, color: '#f87171', background: 'rgba(239, 68, 68, 0.1)' }}>
                                ⚠️ Rasm havolasi ishlamayapti (qayta yuklang)
                              </div>
                            </div>
                          </div>
                        </div>

                        {/* Details */}
                        <div style={{ padding: '0 16px 16px 16px' }}>
                          <h4 style={{ margin: '4px 0 6px 0', fontSize: 15, fontWeight: 800, color: '#f8fafc' }}>
                            {item.title}
                          </h4>
                          <p style={{ margin: 0, fontSize: 13, color: '#94a3b8', lineHeight: 1.4, display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>
                            {item.caption || "Izoh kiritilmagan"}
                          </p>
                          {item.url && (
                            <div style={{ marginTop: 8, fontSize: 12, color: '#38bdf8', wordBreak: 'break-all', display: 'flex', alignItems: 'center', gap: 4 }}>
                              <ExternalLink size={12} /> {item.url}
                            </div>
                          )}
                        </div>
                      </div>

                      {/* Card Actions */}
                      <div style={{ padding: 12, borderTop: '1px solid rgba(255,255,255,0.06)', display: 'flex', gap: 8, background: 'rgba(0,0,0,0.2)', alignItems: 'center' }}>
                        {quickDeleteBannerId === item.id ? (
                          <div style={{ display: 'flex', alignItems: 'center', gap: 6, width: '100%', justifyContent: 'space-between', background: 'rgba(239, 68, 68, 0.15)', border: '1px solid rgba(239, 68, 68, 0.4)', borderRadius: 8, padding: '4px 8px' }}>
                            <span style={{ fontSize: 12, color: '#fca5a5', fontWeight: 700 }}>O'chirilsinmi?</span>
                            <div style={{ display: 'flex', gap: 4 }}>
                              <button
                                type="button"
                                disabled={deletingBanner}
                                onClick={() => handleDeleteBanner(item.id)}
                                style={{ background: '#ef4444', color: '#fff', border: 'none', borderRadius: 6, padding: '4px 10px', fontSize: 12, fontWeight: 700, cursor: 'pointer' }}
                              >
                                {deletingBanner ? '...' : 'Ha'}
                              </button>
                              <button
                                type="button"
                                onClick={() => setQuickDeleteBannerId(null)}
                                style={{ background: '#334155', color: '#fff', border: 'none', borderRadius: 6, padding: '4px 10px', fontSize: 12, fontWeight: 700, cursor: 'pointer' }}
                              >
                                Yo'q
                              </button>
                            </div>
                          </div>
                        ) : (
                          <>
                            <button
                              className="btn btn-outline"
                              onClick={() => handleOpenEditBanner(item)}
                              style={{ flex: 1, padding: '8px', fontSize: 13, fontWeight: 700, color: '#38bdf8', borderColor: 'rgba(56, 189, 248, 0.4)', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6 }}
                            >
                              <Edit3 size={15} /> Tahrirlash
                            </button>
                            <button
                              type="button"
                              onClick={() => setQuickDeleteBannerId(item.id || null)}
                              style={{ padding: '8px 14px', fontSize: 13, fontWeight: 700, color: '#ef4444', background: 'rgba(239, 68, 68, 0.12)', border: '1px solid rgba(239, 68, 68, 0.3)', borderRadius: 10, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6, cursor: 'pointer' }}
                              title="O'chirish"
                            >
                              <Trash2 size={15} />
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  ))}
              </div>
            )}

            {/* Modal for Adding / Editing Banner */}
            {showAddBannerModal && (
              <div className="modal-overlay" style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.85)', zIndex: 2100, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16 }}>
                <div className="modal" style={{ width: '100%', maxWidth: 620, background: '#0b1120', border: '1px solid #0ea5e9', borderRadius: 20, padding: 24, color: '#f8fafc', boxShadow: '0 25px 50px rgba(0,0,0,0.9)', maxHeight: '90vh', overflowY: 'auto' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20, borderBottom: '1px solid #1e293b', paddingBottom: 14 }}>
                    <h3 style={{ fontWeight: 800, fontSize: 18, color: '#38bdf8', display: 'flex', alignItems: 'center', gap: 8, margin: 0 }}>
                      <Megaphone size={20} /> {bannerToEdit ? "Reklama / Aksiyani tahrirlash" : "Yangi Reklama / Aksiya qo'shish"}
                    </h3>
                    <button onClick={() => setShowAddBannerModal(false)} style={{ background: 'none', border: 'none', color: '#94a3b8', cursor: 'pointer' }}>
                      <X size={22} />
                    </button>
                  </div>

                  <form onSubmit={handleSaveBanner} style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                      <div>
                        <label style={{ display: 'block', fontSize: 13, fontWeight: 700, color: '#94a3b8', marginBottom: 6 }}>
                          Turi <span style={{ color: '#ef4444' }}>*</span>
                        </label>
                        <select
                          value={bannerType}
                          onChange={(e) => {
                            const newType = e.target.value as 'reklama' | 'aksiya';
                            setBannerType(newType);
                            if (!bannerToEdit) {
                              const typeCount = banners.filter(b => b.type === newType).length;
                              setBannerSortOrder(typeCount + 1);
                              setBannerTag(`${newType === 'reklama' ? 'Reklama' : 'Aksiya'} ${typeCount + 1}`);
                            }
                          }}
                          className="input-field"
                          style={{ width: '100%', padding: '10px 12px', background: '#1e293b', border: '1px solid #334155', color: '#fff', borderRadius: 10, fontWeight: 700 }}
                        >
                          <option value="reklama">📢 Reklama</option>
                          <option value="aksiya">🏷️ Aksiya</option>
                        </select>
                      </div>

                      <div>
                        <label style={{ display: 'block', fontSize: 13, fontWeight: 700, color: '#94a3b8', marginBottom: 6 }}>
                          Tag / Nomi (masalan: Reklama 1)
                        </label>
                        <input
                          type="text"
                          value={bannerTag}
                          onChange={(e) => setBannerTag(e.target.value)}
                          placeholder="masalan: Reklama 1"
                          className="input-field"
                          style={{ width: '100%', padding: '10px 12px', background: '#1e293b', border: '1px solid #334155', color: '#fff', borderRadius: 10 }}
                        />
                      </div>
                    </div>

                    <div>
                      <label style={{ display: 'block', fontSize: 13, fontWeight: 700, color: '#94a3b8', marginBottom: 6 }}>
                        Sarlavha (Title) <span style={{ color: '#ef4444' }}>*</span>
                      </label>
                      <input
                        type="text"
                        required
                        value={bannerTitle}
                        onChange={(e) => setBannerTitle(e.target.value)}
                        placeholder="masalan: OsonUzun bilan tezkor yetkazish"
                        className="input-field"
                        style={{ width: '100%', padding: '10px 12px', background: '#1e293b', border: '1px solid #334155', color: '#fff', borderRadius: 10 }}
                      />
                    </div>

                    <div>
                      <label style={{ display: 'block', fontSize: 13, fontWeight: 700, color: '#94a3b8', marginBottom: 6 }}>
                        Batafsil matn / Izoh (Caption)
                      </label>
                      <textarea
                        rows={3}
                        value={bannerCaption}
                        onChange={(e) => setBannerCaption(e.target.value)}
                        placeholder="masalan: Shaharning istalgan nuqtasiga 30 daqiqada sifatli yetkazamiz..."
                        className="input-field"
                        style={{ width: '100%', padding: '10px 12px', background: '#1e293b', border: '1px solid #334155', color: '#fff', borderRadius: 10, resize: 'vertical' }}
                      />
                    </div>

                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 12 }}>
                      <div>
                        <label style={{ display: 'block', fontSize: 13, fontWeight: 700, color: '#94a3b8', marginBottom: 6 }}>
                          Chegirma belgisi
                        </label>
                        <input
                          type="text"
                          value={bannerDiscount}
                          onChange={(e) => setBannerDiscount(e.target.value)}
                          placeholder="masalan: -50%, 1+1"
                          className="input-field"
                          style={{ width: '100%', padding: '10px 12px', background: '#1e293b', border: '1px solid #334155', color: '#fff', borderRadius: 10 }}
                        />
                      </div>

                      <div>
                        <label style={{ display: 'block', fontSize: 13, fontWeight: 700, color: '#94a3b8', marginBottom: 6 }}>
                          Veb-sayt URL havolasi
                        </label>
                        <input
                          type="text"
                          value={bannerUrl}
                          onChange={(e) => setBannerUrl(e.target.value)}
                          placeholder="https://example.com"
                          className="input-field"
                          style={{ width: '100%', padding: '10px 12px', background: '#1e293b', border: '1px solid #334155', color: '#fff', borderRadius: 10 }}
                        />
                      </div>

                      <div>
                        <label style={{ display: 'block', fontSize: 13, fontWeight: 700, color: '#94a3b8', marginBottom: 6 }}>
                          Tartib raqami
                        </label>
                        <input
                          type="number"
                          value={bannerSortOrder}
                          onChange={(e) => setBannerSortOrder(Number(e.target.value))}
                          className="input-field"
                          style={{ width: '100%', padding: '10px 12px', background: '#1e293b', border: '1px solid #334155', color: '#fff', borderRadius: 10 }}
                        />
                      </div>
                    </div>

                    {/* Rasm 1: Panarama Rasm */}
                    <div style={{ background: '#020617', padding: 14, borderRadius: 12, border: '1px solid #1e293b' }}>
                      <label style={{ display: 'block', fontSize: 13, fontWeight: 800, color: '#38bdf8', marginBottom: 8 }}>
                        🖼️ Rasm 1: Panaramada ko'rinadigan rasm <span style={{ color: '#ef4444' }}>*</span>
                      </label>

                      <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
                        <input
                          type="file"
                          accept="image/*"
                          onChange={(e) => {
                            const file = e.target.files?.[0];
                            if (file) {
                              setBannerImage1File(file);
                              setBannerImage1(URL.createObjectURL(file));
                            }
                          }}
                          style={{ flex: 1, fontSize: 12, color: '#cbd5e1' }}
                        />
                        <span style={{ color: '#64748b', fontSize: 12 }}>yoki URL:</span>
                        <input
                          type="text"
                          placeholder="https://..."
                          value={bannerImage1}
                          onChange={(e) => {
                            setBannerImage1(e.target.value);
                            setBannerImage1File(null);
                          }}
                          style={{ flex: 1, padding: '6px 10px', background: '#1e293b', border: '1px solid #334155', color: '#fff', borderRadius: 8, fontSize: 12 }}
                        />
                      </div>

                      {bannerImage1 && (
                        <div style={{ marginTop: 10, width: '100%', height: 120, borderRadius: 8, overflow: 'hidden', border: '1px solid #334155' }}>
                          <img src={bannerImage1} alt="Preview 1" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                        </div>
                      )}
                    </div>

                    {/* Rasm 2: Full Detail Rasm */}
                    <div style={{ background: '#020617', padding: 14, borderRadius: 12, border: '1px solid #1e293b' }}>
                      <label style={{ display: 'block', fontSize: 13, fontWeight: 800, color: '#ec4899', marginBottom: 4 }}>
                        🔍 Rasm 2: Rasmga bosilganda full ochiladigan rasm
                      </label>
                      <p style={{ margin: '0 0 8px 0', fontSize: 11, color: '#94a3b8' }}>
                        (Agar Rasm 2 tanlanmasa, Rasm 1 ko'rsatiladi)
                      </p>

                      <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
                        <input
                          type="file"
                          accept="image/*"
                          onChange={(e) => {
                            const file = e.target.files?.[0];
                            if (file) {
                              setBannerImage2File(file);
                              setBannerImage2(URL.createObjectURL(file));
                            }
                          }}
                          style={{ flex: 1, fontSize: 12, color: '#cbd5e1' }}
                        />
                        <span style={{ color: '#64748b', fontSize: 12 }}>yoki URL:</span>
                        <input
                          type="text"
                          placeholder="https://..."
                          value={bannerImage2}
                          onChange={(e) => {
                            setBannerImage2(e.target.value);
                            setBannerImage2File(null);
                          }}
                          style={{ flex: 1, padding: '6px 10px', background: '#1e293b', border: '1px solid #334155', color: '#fff', borderRadius: 8, fontSize: 12 }}
                        />
                      </div>

                      {bannerImage2 && (
                        <div style={{ marginTop: 10, width: '100%', height: 120, borderRadius: 8, overflow: 'hidden', border: '1px solid #334155' }}>
                          <img src={bannerImage2} alt="Preview 2" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                        </div>
                      )}
                    </div>

                    {/* Ko'rishlar soni indikatori (On/Off) toggle switch */}
                    <div style={{ background: '#020617', padding: '14px 16px', borderRadius: 12, border: '1px solid #1e293b', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 }}>
                      <div>
                        <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13, fontWeight: 800, color: '#f8fafc', margin: 0 }}>
                          <Eye size={16} style={{ color: '#38bdf8' }} /> Ko'rishlar soni indikatori
                        </label>
                        <p style={{ margin: '2px 0 0 0', fontSize: 11, color: '#94a3b8' }}>
                          Mijozlarga va login qilmagan foydalanuvchilarga ko'rishlar sonini ko'rsatish
                        </p>
                      </div>

                      <button
                        type="button"
                        onClick={() => setBannerShowViewsCounter(!bannerShowViewsCounter)}
                        style={{
                          padding: '8px 18px',
                          borderRadius: 20,
                          fontSize: 12,
                          fontWeight: 800,
                          cursor: 'pointer',
                          border: 'none',
                          background: bannerShowViewsCounter ? '#10b981' : '#334155',
                          color: '#ffffff',
                          transition: 'all 0.2s ease',
                          boxShadow: bannerShowViewsCounter ? '0 0 12px rgba(16, 185, 129, 0.4)' : 'none',
                          display: 'flex',
                          alignItems: 'center',
                          gap: 6
                        }}
                      >
                        {bannerShowViewsCounter ? (
                          <>
                            <ToggleRight size={18} /> Yoniq (ON)
                          </>
                        ) : (
                          <>
                            <ToggleLeft size={18} /> O'chirilgan (OFF)
                          </>
                        )}
                      </button>
                    </div>

                    {/* Modal Footer Actions */}
                    {showConfirmDeleteBanner ? (
                      <div style={{ background: 'rgba(239, 68, 68, 0.15)', border: '1px solid rgba(239, 68, 68, 0.5)', borderRadius: 12, padding: 14, marginTop: 10 }}>
                        <p style={{ color: '#fca5a5', fontWeight: 700, margin: '0 0 10px 0', fontSize: 13, display: 'flex', alignItems: 'center', gap: 8 }}>
                          <Trash2 size={18} color="#ef4444" /> Ushbu reklama / aksiyani butunlay o'chirishni tasdiqlaysizmi?
                        </p>
                        <div style={{ display: 'flex', gap: 10 }}>
                          <button
                            type="button"
                            disabled={deletingBanner}
                            onClick={() => handleDeleteBanner(bannerToEdit?.id)}
                            style={{
                              background: '#ef4444',
                              color: '#fff',
                              border: 'none',
                              padding: '10px 16px',
                              borderRadius: 8,
                              fontWeight: 700,
                              fontSize: 13,
                              cursor: 'pointer',
                              flex: 1
                            }}
                          >
                            {deletingBanner ? "O'chirilmoqda..." : "Ha, o'chirilsin"}
                          </button>
                          <button
                            type="button"
                            disabled={deletingBanner}
                            onClick={() => setShowConfirmDeleteBanner(false)}
                            style={{
                              background: '#334155',
                              color: '#fff',
                              border: 'none',
                              padding: '10px 16px',
                              borderRadius: 8,
                              fontWeight: 700,
                              fontSize: 13,
                              cursor: 'pointer',
                              flex: 1
                            }}
                          >
                            Bekor qilish
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12, marginTop: 10, paddingTop: 14, borderTop: '1px solid #1e293b' }}>
                        {bannerToEdit && bannerToEdit.id ? (
                          <button
                            type="button"
                            onClick={() => setShowConfirmDeleteBanner(true)}
                            style={{
                              background: 'rgba(239, 68, 68, 0.18)',
                              border: '1px solid rgba(239, 68, 68, 0.5)',
                              color: '#ef4444',
                              padding: '8px 16px',
                              borderRadius: 10,
                              fontWeight: 700,
                              fontSize: 13,
                              cursor: 'pointer',
                              display: 'flex',
                              alignItems: 'center',
                              gap: 6,
                              transition: 'all 0.2s ease'
                            }}
                          >
                            <Trash2 size={16} /> O'chirish
                          </button>
                        ) : <div />}

                        <div style={{ display: 'flex', gap: 10, marginLeft: 'auto' }}>
                          <button type="button" className="btn btn-outline" onClick={() => setShowAddBannerModal(false)}>
                            Bekor qilish
                          </button>
                          <button type="submit" className="btn btn-primary" disabled={savingBanner} style={{ minWidth: 120 }}>
                            {savingBanner ? 'Saqlanmoqda...' : 'Saqlash'}
                          </button>
                        </div>
                      </div>
                    )}
                  </form>
                </div>
              </div>
            )}
          </div>
        )}

        {/* ===== PRODUCTS ===== */}
        {activeTab === 'products' && (
          <div>
            <div className="admin-header">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
                <div>
                  <h1 className="admin-header-title">Mahsulotlar</h1>
                  <p className="admin-header-subtitle">Barcha mahsulotlarni boshqarish</p>
                </div>
                <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                  <button
                    className="btn btn-outline"
                    onClick={() => setIsExcelImportOpen(true)}
                    style={{ color: '#38bdf8', borderColor: '#0ea5e9', background: 'rgba(14, 165, 233, 0.1)', display: 'flex', alignItems: 'center', gap: 6, fontWeight: 700 }}
                  >
                    <FileSpreadsheet size={16}/> Excel / ZIP Import
                  </button>
                  <button
                    id="export-products-btn"
                    className="btn btn-outline"
                    type="button"
                    onClick={() => {
                      if (selectedProductStoreFilter && selectedProductStoreFilter !== 'all') {
                        setExportTargetStoreId(selectedProductStoreFilter);
                      } else {
                        setExportTargetStoreId('all');
                      }
                      setShowExportModal(true);
                    }}
                    style={{
                      color: '#10b981',
                      borderColor: '#10b981',
                      background: 'rgba(16, 185, 129, 0.12)',
                      display: 'flex',
                      alignItems: 'center',
                      gap: 6,
                      fontWeight: 700,
                      cursor: 'pointer'
                    }}
                    title="Mahsulotlarni Excel va rasmlar (ZIP) bilan yuklab olish"
                  >
                    <FileDown size={16}/> Excel / ZIP Eksport
                  </button>
                  <button id="add-product-btn" className="btn btn-primary" onClick={() => setShowAddProduct(v => !v)}>
                    <Plus size={16}/> {showAddProduct ? 'Bekor qilish' : 'Mahsulot qo\'shish'}
                  </button>
                  <button
                    id="clear-store-products-btn"
                    className="btn btn-outline"
                    type="button"
                    onClick={() => {
                      if (selectedProductStoreFilter && selectedProductStoreFilter !== 'all') {
                        setClearTargetStoreId(selectedProductStoreFilter);
                      } else if (stores.length > 0) {
                        setClearTargetStoreId(stores[0].id || '');
                      }
                      setShowClearStoreModal(true);
                    }}
                    style={{
                      color: '#f87171',
                      borderColor: '#ef4444',
                      background: 'rgba(239, 68, 68, 0.12)',
                      display: 'flex',
                      alignItems: 'center',
                      gap: 6,
                      fontWeight: 700,
                      cursor: 'pointer'
                    }}
                    title="Do'kondagi barcha mahsulotlarni tozalash"
                  >
                    <Trash2 size={16}/> Tozalash
                  </button>
                </div>
              </div>
            </div>

            {/* Add form */}
            {showAddProduct && (
              <div className="admin-card" style={{ marginBottom: 24, border: '1px solid rgba(252,76,2,0.3)' }}>
                <h3 className="admin-card-title"><Plus size={18}/> Yangi mahsulot qo'shish</h3>
                
                {stores.length === 0 ? (
                  <div style={{ padding: '20px', backgroundColor: 'rgba(239, 68, 68, 0.1)', borderRadius: '8px', borderLeft: '4px solid #ef4444' }}>
                    <div style={{ fontWeight: 600, color: '#ef4444', marginBottom: 8 }}>⚠️ Mahsulot qo'shish uchun avval Do'kon qo'shing!</div>
                    <div style={{ color: 'var(--text-muted)', fontSize: 13 }}>Do'konni qo'shib boshlagin, shundan keyin mahsulot qo'shishingiz mumkin.</div>
                  </div>
                ) : (
                  <div style={{ padding: '16px', backgroundColor: 'rgba(14, 165, 233, 0.08)', borderRadius: '8px', marginBottom: '20px', border: '1px solid rgba(14, 165, 233, 0.3)' }}>
                    <div style={{ fontSize: 12, color: 'var(--text-muted)', marginBottom: 6 }}>Tanlangan Do'kon:</div>
                    <div style={{ fontSize: 15, fontWeight: 600, color: 'var(--primary)' }}>
                      {productStoreId ? (
                        <>
                          🏪 {stores.find(s => s.id === productStoreId)?.name}
                        </>
                      ) : (
                        <span style={{ color: 'var(--text-muted)' }}>Umumiy (Hech qaysi do'kon uchun emas)</span>
                      )}
                    </div>
                  </div>
                )}
                
                <form onSubmit={handleAddProduct} id="add-product-form" style={{ opacity: stores.length === 0 ? 0.5 : 1, pointerEvents: stores.length === 0 ? 'none' : 'auto' }}>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 24 }}>
                    {/* Left Column */}
                    <div>
                      {/* 1. Do'kon tanlang (select) */}
                      <div className="form-group" style={{ marginBottom: 16 }}>
                        <label className="form-label" style={{ fontWeight: 600 }}>1. Do'kon tanlang (select) *</label>
                        <select className="form-select" value={productStoreId} onChange={e => handleStoreSelect(e.target.value)} required>
                          <option value="">Do'konni tanlang</option>
                          {stores.map(s => (
                            <option key={s.id} value={s.id}>🏪 {s.name}</option>
                          ))}
                        </select>
                      </div>

                      {/* 2. Kategoriya tanlang (select) */}
                      <div className="form-group" style={{ marginBottom: 16 }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
                          <label className="form-label" style={{ margin: 0, fontWeight: 600 }}>2. Kategoriya tanlang (select)</label>
                          <button
                            type="button"
                            className="btn btn-link"
                            style={{ fontSize: 12, padding: 0, color: '#0ea5e9', textDecoration: 'none', background: 'none', border: 'none', cursor: 'pointer' }}
                            onClick={() => setShowAddCategoryModal(true)}
                          >
                            + Yangi Kategoriya
                          </button>
                        </div>
                        <select className="form-select" value={productCategoryId} onChange={e => setProductCategoryId(e.target.value)}>
                          <option value="">Kategoriya tanlanmagan</option>
                          {categories
                            .filter(c => !productStoreId || c.storeId === productStoreId)
                            .map(c => {
                              const store = stores.find(s => s.id === c.storeId);
                              return (
                                <option key={c.id} value={c.id}>
                                  📁 {c.name} {store ? `- [${store.name}]` : ''}
                                </option>
                              );
                            })}
                        </select>
                      </div>

                      {/* 3. ID raqami (faqat 5 xonali raqam) */}
                      <div className="form-group" style={{ marginBottom: 16 }}>
                        <label className="form-label" style={{ fontWeight: 600 }}>3. ID raqami (faqat 5 xonali raqam) *</label>
                        <input
                          type="text"
                          className="form-input"
                          placeholder="-----"
                          maxLength={5}
                          value={productCode}
                          onChange={e => setProductCode(e.target.value.replace(/\D/g, '').slice(0, 5))}
                          style={{ fontFamily: 'monospace', letterSpacing: '2px', fontWeight: 700 }}
                          required
                        />
                        <div style={{ fontSize: 11, color: '#94a3b8', marginTop: 4 }}>Masalan: 00101, 12345 (aniq 5 ta raqam)</div>
                      </div>

                      {/* 4. Nomi (max 128char) */}
                      <div className="form-group" style={{ marginBottom: 16 }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                          <label className="form-label" style={{ fontWeight: 600 }}>4. Nomi (max 128 simvol) *</label>
                          <span style={{ fontSize: 11, color: productName.length > 120 ? '#ef4444' : '#94a3b8' }}>
                            {productName.length}/128
                          </span>
                        </div>
                        <input
                          id="product-name-input"
                          type="text"
                          className="form-input"
                          placeholder="Masalan: Lavash, Manti, Cola..."
                          maxLength={128}
                          value={productName}
                          onChange={e => setProductName(e.target.value)}
                          required
                        />
                      </div>

                      {/* 5. Narxi (maska bilan ...[so'm] faqat musbat sonlar) */}
                      <div className="form-group" style={{ marginBottom: 16 }}>
                        <label className="form-label" style={{ fontWeight: 600 }}>5. Narxi (maska: ...so'm, musbat) *</label>
                        <div style={{ position: 'relative' }}>
                          <input
                            id="product-price-input"
                            type="text"
                            className="form-input"
                            placeholder="_"
                            style={{ paddingRight: 65, fontWeight: 700, fontSize: 15 }}
                            value={productPrice}
                            onChange={e => setProductPrice(formatPriceInput(e.target.value))}
                            required
                          />
                          <span style={{ position: 'absolute', right: 12, top: '50%', transform: 'translateY(-50%)', color: '#0ea5e9', fontWeight: 700, fontSize: 13, pointerEvents: 'none' }}>
                            so'm
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Right Column */}
                    <div>
                      {/* 6. Izoh (majburiy emas) */}
                      <div className="form-group" style={{ marginBottom: 16 }}>
                        <label className="form-label" style={{ fontWeight: 600 }}>6. Izoh (majburiy emas)</label>
                        <textarea
                          id="product-desc-input"
                          className="form-textarea"
                          rows={2}
                          placeholder="Mahsulot haqida izoh yoki tarkibi..."
                          value={productComment}
                          onChange={e => setProductComment(e.target.value)}
                        />
                      </div>

                      {/* 7. Rasm fayl nomi (majburiy emas) */}
                      <div className="form-group" style={{ marginBottom: 16 }}>
                        <label className="form-label" style={{ fontWeight: 600 }}>7. Rasm fayl nomi (majburiy emas)</label>
                        <input
                          type="text"
                          className="form-input"
                          placeholder="Masalan: lavash_pishloqli.jpg"
                          value={productImageFileName}
                          onChange={e => setProductImageFileName(e.target.value)}
                        />
                      </div>

                      {/* 8. Rasm yuklang (1:1 format max 5mb) */}
                      <div className="form-group" style={{ marginBottom: 16 }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                          <label className="form-label" style={{ fontWeight: 600 }}>8. Rasm yuklang (1:1 format, max 5MB)</label>
                          <span style={{ fontSize: 11, color: '#38bdf8' }}>📐 Kvadrat (1:1) • Max 5MB</span>
                        </div>
                        <div
                          id="product-image-upload"
                          className={`file-upload ${productImage ? 'has-file' : ''}`}
                          style={{ borderStyle: 'dashed', padding: 16, cursor: 'pointer' }}
                          onClick={() => fileInputRef.current?.click()}
                        >
                          <input ref={fileInputRef} type="file" accept="image/*" onChange={handleImageChange} style={{ display: 'none' }} />
                          {productImagePreview ? (
                            <div className="image-preview" style={{ textAlign: 'center' }}>
                              <img src={productImagePreview} alt="Preview" style={{ width: 100, height: 100, objectFit: 'cover', borderRadius: 8, border: '1px solid #38bdf8' }} />
                            </div>
                          ) : (
                            <div style={{ textAlign: 'center', padding: '12px 0' }}>
                              <Upload size={28} style={{ color: '#0ea5e9', opacity: 0.8, marginBottom: 6 }} />
                              <div style={{ fontSize: 13, color: '#f1f5f9' }}>
                                <span>Rasm tanlang</span> yoki bu yerga bosing
                              </div>
                              <div style={{ fontSize: 11, color: '#94a3b8', marginTop: 4 }}>1:1 kvadrat format • Max 5MB</div>
                            </div>
                          )}
                        </div>
                        {productImage && (
                          <button
                            type="button"
                            className="btn btn-ghost btn-sm"
                            style={{ marginTop: 8, color: '#ef4444', fontSize: 12 }}
                            onClick={e => { e.stopPropagation(); setProductImage(null); setProductImagePreview(''); }}
                          >
                            <X size={14}/> Rasmni olib tashlash
                          </button>
                        )}
                      </div>

                      {/* 9. Mavjudligi (Sotuvda holati) */}
                      <div className="form-group" style={{ marginBottom: 16 }}>
                        <label className="form-label" style={{ fontWeight: 600 }}>9. Mavjudligi (Sotuvda holati) *</label>
                        <select
                          className="form-select"
                          value={productIsAvailable ? 'true' : 'false'}
                          onChange={e => setProductIsAvailable(e.target.value === 'true')}
                          style={{
                            fontWeight: 700,
                            color: productIsAvailable ? '#4ade80' : '#f87171',
                            background: productIsAvailable ? 'rgba(34, 197, 94, 0.12)' : 'rgba(239, 68, 68, 0.12)',
                            borderColor: productIsAvailable ? 'rgba(34, 197, 94, 0.4)' : 'rgba(239, 68, 68, 0.4)'
                          }}
                        >
                          <option value="true" style={{ background: '#0f172a', color: '#4ade80' }}>1 - Mavjud ✅ (Savatga qo'shish mumkin)</option>
                          <option value="false" style={{ background: '#0f172a', color: '#f87171' }}>0 - Tugagan 🔴 (Tugagan / Sotuvda yo'q)</option>
                        </select>
                      </div>
                    </div>
                  </div>

                  <div style={{ display: 'flex', gap: 12, marginTop: 16, borderTop: '1px solid #1e293b', paddingTop: 16 }}>
                    <button id="save-product-btn" type="submit" className={`btn btn-primary ${addingProduct ? 'btn-loading' : ''}`} disabled={addingProduct} style={{ background: '#0ea5e9', borderColor: '#0ea5e9', padding: '10px 24px' }}>
                      {addingProduct ? <span className="spinner"/> : <Save size={16}/>}
                      {addingProduct ? 'Saqlanmoqda...' : 'Mahsulotni Saqlash'}
                    </button>
                    <button type="button" className="btn btn-ghost" onClick={resetProductForm}>Bekor qilish</button>
                  </div>
                </form>
              </div>
            )}

            {/* Table */}
            <div className="admin-card">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12, marginBottom: 16 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                  <h3 className="admin-card-title" style={{ margin: 0, display: 'flex', alignItems: 'center', gap: 8 }}>
                    <Package size={18} color="#0ea5e9"/>
                    {!selectedProductStoreFilter
                      ? "Mahsulotlar"
                      : selectedProductStoreFilter === 'all'
                        ? "Barcha mahsulotlar"
                        : `${stores.find(s => s.id === selectedProductStoreFilter)?.name || "Do'kon"} mahsulotlari`
                    }
                  </h3>

                  {/* Do'konni tanlash selektori */}
                  <select
                    id="product-store-filter-select"
                    className="form-select"
                    value={selectedProductStoreFilter}
                    onChange={e => setSelectedProductStoreFilter(e.target.value)}
                    title="Do'kon bo'yicha saralash"
                    style={{
                      height: 36,
                      padding: '4px 28px 4px 10px',
                      fontSize: 13,
                      fontWeight: 700,
                      background: selectedProductStoreFilter ? 'rgba(14, 165, 233, 0.15)' : '#0f172a',
                      borderColor: selectedProductStoreFilter ? '#0ea5e9' : '#475569',
                      color: selectedProductStoreFilter ? '#38bdf8' : '#94a3b8',
                      borderRadius: 8,
                      cursor: 'pointer',
                      minWidth: 190,
                    }}
                  >
                    <option value="" style={{ background: '#0f172a', color: '#94a3b8' }}>
                      -- Do'konni tanlang --
                    </option>
                    <option value="all" style={{ background: '#0f172a', color: '#38bdf8', fontWeight: 'bold' }}>
                      🏪 Barchasi (Barcha do'konlar)
                    </option>
                    {stores.map(s => (
                      <option key={s.id} value={s.id} style={{ background: '#0f172a', color: '#f1f5f9' }}>
                        🏪 {s.name} {s.kodi ? `[${s.kodi}]` : ''}
                      </option>
                    ))}
                  </select>

                  {selectedProductStoreFilter && (
                    <span style={{ fontSize: 12, fontWeight: 700, color: '#94a3b8', background: 'rgba(51, 65, 85, 0.4)', padding: '2px 8px', borderRadius: 6, border: '1px solid #334155' }}>
                      {displayedProducts.length < filteredAndSortedProducts.length ? `${displayedProducts.length} / ${filteredAndSortedProducts.length}` : filteredAndSortedProducts.length}{products.length !== filteredAndSortedProducts.length ? ` (jami: ${products.length})` : ''} ta
                    </span>
                  )}

                  {selectedProductStoreFilter && selectedProductStoreFilter !== 'all' && (
                    <button
                      type="button"
                      onClick={() => {
                        setClearTargetStoreId(selectedProductStoreFilter);
                        setShowClearStoreModal(true);
                      }}
                      style={{
                        background: 'rgba(239, 68, 68, 0.12)',
                        border: '1px solid #ef4444',
                        color: '#f87171',
                        borderRadius: 8,
                        padding: '4px 10px',
                        fontSize: 12,
                        fontWeight: 700,
                        cursor: 'pointer',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 4
                      }}
                      title="Ushbu do'kondagi barcha mahsulotlarni tozalash"
                    >
                      <Trash2 size={13} /> Do'konni tozalash
                    </button>
                  )}

                  {/* Narx so'rovlari filtri tugmasi */}
                  <button
                    type="button"
                    onClick={() => {
                      setShowOnlyPendingPrice(v => !v);
                      if (!selectedProductStoreFilter) {
                        setSelectedProductStoreFilter('all');
                      }
                    }}
                    style={{
                      background: showOnlyPendingPrice ? '#ef4444' : pendingPriceProducts.length > 0 ? 'rgba(239, 68, 68, 0.15)' : 'rgba(255,255,255,0.05)',
                      color: showOnlyPendingPrice ? '#ffffff' : pendingPriceProducts.length > 0 ? '#fca5a5' : '#94a3b8',
                      border: `1px solid ${pendingPriceProducts.length > 0 ? '#ef4444' : '#334155'}`,
                      borderRadius: 8,
                      padding: '5px 12px',
                      fontSize: 12,
                      fontWeight: 800,
                      cursor: 'pointer',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 6,
                      boxShadow: pendingPriceProducts.length > 0 ? '0 0 10px rgba(239, 68, 68, 0.4)' : undefined
                    }}
                    title="Faqat narx o'zgartirish so'ralgan mahsulotlarni ko'rsatish"
                  >
                    <span>🔴</span>
                    <span>Narx so'rovlari</span>
                    {pendingPriceProducts.length > 0 && (
                      <span style={{
                        background: showOnlyPendingPrice ? '#ffffff' : '#ef4444',
                        color: showOnlyPendingPrice ? '#ef4444' : '#ffffff',
                        padding: '1px 6px',
                        borderRadius: 10,
                        fontSize: 11,
                        fontWeight: 900
                      }}>
                        {pendingPriceProducts.length}
                      </span>
                    )}
                  </button>
                </div>

                {/* Qidiruv joyi */}
                <div style={{ position: 'relative', minWidth: 240, maxWidth: 320, flex: 1 }}>
                  <Search size={16} style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', color: '#94a3b8' }} />
                  <input
                    type="text"
                    className="form-input"
                    placeholder="Qidiruv (Nom, ID, Kategoriya...)"
                    value={productSearch}
                    onChange={e => setProductSearch(e.target.value)}
                    disabled={!selectedProductStoreFilter && !showOnlyPendingPrice}
                    style={{ paddingLeft: 36, paddingRight: productSearch ? 32 : 12, height: 38, fontSize: 13, background: '#0f172a', borderColor: '#334155', opacity: (!selectedProductStoreFilter && !showOnlyPendingPrice) ? 0.6 : 1 }}
                  />
                  {productSearch && (
                    <button
                      type="button"
                      onClick={() => setProductSearch('')}
                      style={{ position: 'absolute', right: 8, top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', color: '#94a3b8', cursor: 'pointer', padding: 2 }}
                    >
                      <X size={14} />
                    </button>
                  )}
                </div>
              </div>

              {!selectedProductStoreFilter && !showOnlyPendingPrice ? (
                <div className="empty-state" style={{ padding: '48px 24px', textAlign: 'center' }}>
                  <div style={{ width: 64, height: 64, borderRadius: 16, background: 'rgba(14, 165, 233, 0.1)', border: '1px solid rgba(14, 165, 233, 0.25)', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 16px', color: '#38bdf8' }}>
                    <Store size={32} />
                  </div>
                  <div style={{ fontSize: 18, fontWeight: 700, color: '#f8fafc', marginBottom: 8 }}>
                    Iltimos, do'konni tanlang
                  </div>
                  <p style={{ color: '#94a3b8', fontSize: 14, maxWidth: 520, margin: '0 auto 20px', lineHeight: 1.6 }}>
                    Mahsulotlar ro'yxatini ko'rish va boshqarish uchun yuqoridagi menyudan kerakli do'konni tanlang yoki quyidagi tezkor tugmalardan foydalaning:
                  </p>

                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, justifyContent: 'center', maxWidth: 720, margin: '0 auto' }}>
                    {pendingPriceProducts.length > 0 && (
                      <button
                        type="button"
                        className="btn btn-sm"
                        onClick={() => {
                          setSelectedProductStoreFilter('all');
                          setShowOnlyPendingPrice(true);
                        }}
                        style={{ background: '#ef4444', color: '#ffffff', border: 'none', display: 'flex', alignItems: 'center', gap: 6, fontWeight: 800, padding: '8px 16px', borderRadius: 8, boxShadow: '0 2px 10px rgba(239,68,68,0.5)' }}
                      >
                        🔴 {pendingPriceProducts.length} ta narx so'rovini tasdiqlash
                      </button>
                    )}
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      onClick={() => setSelectedProductStoreFilter('all')}
                      style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 700, padding: '8px 16px', borderRadius: 8 }}
                    >
                      <Package size={15} />
                      🏪 Barcha do'konlar mahsulotlari
                    </button>
                    {stores.map(s => (
                      <button
                        key={s.id}
                        type="button"
                        className="btn btn-outline btn-sm"
                        onClick={() => setSelectedProductStoreFilter(s.id!)}
                        style={{ background: '#0b1322', borderColor: '#334155', color: '#f1f5f9', display: 'flex', alignItems: 'center', gap: 6, padding: '8px 14px', borderRadius: 8 }}
                      >
                        <Store size={14} color="#38bdf8" />
                        {s.name} {s.kodi ? `[${s.kodi}]` : ''}
                      </button>
                    ))}
                  </div>
                </div>
              ) : productsLoading ? (
                <div className="loading-overlay" style={{ minHeight: 200 }}><div className="loading-spinner"/></div>
              ) : filteredAndSortedProducts.length === 0 ? (
                <div className="empty-state" style={{ padding: '40px 20px' }}>
                  <div className="empty-state-icon">📦</div>
                  <div className="empty-state-title">
                    {productSearch
                      ? "Qidiruv bo'yicha mahsulot topilmadi"
                      : selectedProductStoreFilter === 'all'
                        ? "Mahsulotlar mavjud emas"
                        : `"${stores.find(s => s.id === selectedProductStoreFilter)?.name || "Tanlangan do'kon"}" do'konida mahsulotlar yo'q`}
                  </div>
                  {(productSearch || selectedProductStoreFilter) && (
                    <div style={{ display: 'flex', gap: 8, justifyContent: 'center', marginTop: 10, flexWrap: 'wrap' }}>
                      {productSearch && (
                        <button className="btn btn-ghost btn-sm" onClick={() => setProductSearch('')}>
                          Qidiruvni tozalash
                        </button>
                      )}
                      <button className="btn btn-outline btn-sm" onClick={() => setSelectedProductStoreFilter('')} style={{ color: '#94a3b8', borderColor: '#334155' }}>
                        Do'kon tanlovini bekor qilish
                      </button>
                    </div>
                  )}
                </div>
              ) : (
                <table className="admin-table">
                  <thead>
                    <tr>
                      <th style={{ width: 40 }}>#</th>

                      {/* Do'kon (# va Kategoriya orasida) */}
                      <th
                        onClick={() => handleSort('store')}
                        style={{ cursor: 'pointer', userSelect: 'none', color: productSortField === 'store' ? '#38bdf8' : 'inherit', whiteSpace: 'nowrap' }}
                        title="Do'kon bo'yicha saralash (A-Z / Z-A)"
                      >
                        <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                          <span>Do'kon</span>
                          {productSortField === 'store' ? (
                            productSortOrder === 'asc' ? <ArrowUp size={14} style={{ color: '#38bdf8' }} /> : <ArrowDown size={14} style={{ color: '#38bdf8' }} />
                          ) : (
                            <ArrowUpDown size={13} style={{ opacity: 0.35 }} />
                          )}
                        </div>
                      </th>
                      
                      {/* Kategoriya (A-Z, Z-A) */}
                      <th
                        onClick={() => handleSort('category')}
                        style={{ cursor: 'pointer', userSelect: 'none', color: productSortField === 'category' ? '#38bdf8' : 'inherit' }}
                        title="Kategoriya bo'yicha saralash (A-Z / Z-A)"
                      >
                        <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                          <span>Kategoriya</span>
                          {productSortField === 'category' ? (
                            productSortOrder === 'asc' ? <ArrowUp size={14} style={{ color: '#38bdf8' }} /> : <ArrowDown size={14} style={{ color: '#38bdf8' }} />
                          ) : (
                            <ArrowUpDown size={13} style={{ opacity: 0.35 }} />
                          )}
                        </div>
                      </th>

                      {/* ID (O'sish / Kamayish) */}
                      <th
                        onClick={() => handleSort('code')}
                        style={{ cursor: 'pointer', userSelect: 'none', color: productSortField === 'code' ? '#38bdf8' : 'inherit' }}
                        title="ID bo'yicha saralash (O'sish / Kamayish)"
                      >
                        <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                          <span>ID</span>
                          {productSortField === 'code' ? (
                            productSortOrder === 'asc' ? <ArrowUp size={14} style={{ color: '#38bdf8' }} /> : <ArrowDown size={14} style={{ color: '#38bdf8' }} />
                          ) : (
                            <ArrowUpDown size={13} style={{ opacity: 0.35 }} />
                          )}
                        </div>
                      </th>

                      {/* Nomi (A-Z, Z-A) */}
                      <th
                        onClick={() => handleSort('name')}
                        style={{ cursor: 'pointer', userSelect: 'none', color: productSortField === 'name' ? '#38bdf8' : 'inherit' }}
                        title="Nomi bo'yicha saralash (A-Z / Z-A)"
                      >
                        <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                          <span>Nomi</span>
                          {productSortField === 'name' ? (
                            productSortOrder === 'asc' ? <ArrowUp size={14} style={{ color: '#38bdf8' }} /> : <ArrowDown size={14} style={{ color: '#38bdf8' }} />
                          ) : (
                            <ArrowUpDown size={13} style={{ opacity: 0.35 }} />
                          )}
                        </div>
                      </th>

                      <th>Rasmi</th>

                      {/* Narxi (O'sish / Kamayish) */}
                      <th
                        onClick={() => handleSort('price')}
                        style={{ cursor: 'pointer', userSelect: 'none', color: productSortField === 'price' ? '#38bdf8' : 'inherit' }}
                        title="Narxi bo'yicha saralash (O'sish / Kamayish)"
                      >
                        <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                          <span>Narxi</span>
                          {productSortField === 'price' ? (
                            productSortOrder === 'asc' ? <ArrowUp size={14} style={{ color: '#38bdf8' }} /> : <ArrowDown size={14} style={{ color: '#38bdf8' }} />
                          ) : (
                            <ArrowUpDown size={13} style={{ opacity: 0.35 }} />
                          )}
                        </div>
                      </th>

                      <th style={{ whiteSpace: 'nowrap' }}>Mavjudlik</th>
                      <th>Izoh</th>
                    </tr>
                  </thead>
                  <tbody>
                    {displayedProducts.map((p, idx) => {
                      const isAvail = p.isAvailable !== false;
                      const hasPendingPrice = p.pendingEdit && p.pendingEdit.price !== undefined;
                      const storeObj = stores.find(s => s.id === p.storeId || (s.kodi && String(s.kodi) === String(p.storeId)));
                      return (
                        <tr
                          key={p.id}
                          id={`product-row-${p.id}`}
                          onClick={() => setSelectedProductForDetail({ product: p, index: idx + 1 })}
                          style={{
                            cursor: 'pointer',
                            background: hasPendingPrice ? 'rgba(239, 68, 68, 0.08)' : undefined,
                            borderLeft: hasPendingPrice ? '4px solid #ef4444' : undefined
                          }}
                        >
                          <td style={{ fontWeight: 600, color: '#94a3b8', fontSize: 13 }}>
                            {idx + 1}
                          </td>
                          {/* Do'kon ustuni (# va Kategoriya orasida) */}
                          <td style={{ fontSize: 12, color: '#38bdf8', fontWeight: 600, whiteSpace: 'nowrap' }}>
                            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                              <Store size={14} color="#0ea5e9" />
                              {storeObj?.name || p.storeId || '—'}
                            </span>
                          </td>
                          <td style={{ fontSize: 12, color: '#a855f7', fontWeight: 600 }}>
                            {p.categoryName ? `📁 ${p.categoryName}` : '—'}
                          </td>
                          <td style={{ fontFamily: 'monospace', fontWeight: 700, color: '#38bdf8', fontSize: 13 }}>
                            {p.productCode || '—'}
                          </td>
                          <td style={{ fontWeight: 700, color: '#f8fafc' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                              <span>{p.name}</span>
                            </div>
                            {p.pendingEdit && (
                              <div
                                onClick={(e) => e.stopPropagation()}
                                style={{
                                  marginTop: 8,
                                  background: 'rgba(239, 68, 68, 0.15)',
                                  border: '1px solid #ef4444',
                                  borderRadius: 8,
                                  padding: '6px 12px',
                                  fontSize: 12,
                                  color: '#fca5a5',
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: 10,
                                  flexWrap: 'wrap',
                                  boxShadow: '0 0 10px rgba(239, 68, 68, 0.35)'
                                }}
                              >
                                <span>
                                  🔴 Narx so'rovi: <span style={{ textDecoration: 'line-through', color: '#94a3b8' }}>{p.price?.toLocaleString()} so'm</span> &rarr; <strong style={{ color: '#4ade80', fontSize: 13 }}>{p.pendingEdit.price !== undefined ? `${p.pendingEdit.price.toLocaleString()} so'm` : ''}</strong>
                                </span>
                                <button
                                  type="button"
                                  onClick={async () => {
                                    await updateProduct(p.id!, {
                                      price: p.pendingEdit?.price ?? p.price,
                                      pendingEdit: null
                                    });
                                    toast.success(`"${p.name}" yangi narxi tasdiqlandi! (${p.pendingEdit?.price?.toLocaleString()} so'm) ✅`);
                                    await loadProducts(selectedProductStoreFilter);
                                  }}
                                  style={{ background: '#22c55e', color: '#fff', border: 'none', borderRadius: 6, padding: '4px 10px', fontSize: 11, fontWeight: 800, cursor: 'pointer' }}
                                >
                                  OK (Tasdiqlash)
                                </button>
                                <button
                                  type="button"
                                  onClick={async () => {
                                    await updateProduct(p.id!, { pendingEdit: null });
                                    toast.success("Narx so'rovi rad etildi");
                                    await loadProducts(selectedProductStoreFilter);
                                  }}
                                  style={{ background: '#64748b', color: '#fff', border: 'none', borderRadius: 6, padding: '4px 8px', fontSize: 11, fontWeight: 700, cursor: 'pointer' }}
                                >
                                  Rad etish
                                </button>
                              </div>
                            )}
                          </td>
                          <td>
                            {p.imageUrl ? (
                              <img src={p.imageUrl} alt={p.name} className="admin-table-image" style={{ objectFit: 'cover', width: 44, height: 44, borderRadius: 6 }}/>
                            ) : (
                              <div className="admin-table-image" style={{ width: 44, height: 44, borderRadius: 6 }}><ImageIcon size={20}/></div>
                            )}
                          </td>
                          <td style={{ color: '#0ea5e9', fontWeight: 700, whiteSpace: 'nowrap' }}>
                            <div>{p.price ? `${Number(p.price).toLocaleString('ru-RU')} so'm` : '—'}</div>
                            {p.pendingEdit?.price !== undefined && (
                              <div style={{ fontSize: 11, color: '#f87171', fontWeight: 800, marginTop: 2 }}>
                                🔴 {Number(p.pendingEdit.price).toLocaleString('ru-RU')} so'm
                              </div>
                            )}
                          </td>
                          <td onClick={(e) => e.stopPropagation()}>
                            <button
                              type="button"
                              onClick={async () => {
                                const nextVal = !isAvail;
                                await updateProduct(p.id!, { isAvailable: nextVal });
                                toast.success(nextVal ? `"${p.name}" savatga qo'shish yoqildi! ✅` : `"${p.name}" tugagan deb belgilandi! 🔴`);
                                await loadProducts();
                              }}
                              style={{
                                padding: '4px 10px',
                                borderRadius: 12,
                                border: isAvail ? '1px solid rgba(34, 197, 94, 0.4)' : '1px solid rgba(239, 68, 68, 0.4)',
                                cursor: 'pointer',
                                fontSize: 11,
                                fontWeight: 800,
                                background: isAvail ? 'rgba(34, 197, 94, 0.15)' : 'rgba(239, 68, 68, 0.15)',
                                color: isAvail ? '#4ade80' : '#f87171',
                                whiteSpace: 'nowrap'
                              }}
                              title="Bosing: Sotuvda / Tugagan aylantirish"
                            >
                              {isAvail ? '1 - Mavjud ✅' : '0 - Tugagan 🔴'}
                            </button>
                          </td>
                          <td style={{ color: 'var(--text-muted)', fontSize: 12, maxWidth: 180 }}>
                            {(p.comment || p.description || '—').slice(0, 50)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              )}

              {/* Ketma-ket 100 talik ochish (Davomi) toolbar */}
              {!productsLoading && filteredAndSortedProducts.length > 0 && (
                <div
                  id="products-pagination-toolbar"
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    flexWrap: 'wrap',
                    gap: 12,
                    marginTop: 18,
                    padding: '14px 18px',
                    background: 'rgba(15, 23, 42, 0.75)',
                    borderRadius: 12,
                    border: '1px solid #1e293b'
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 13, color: '#94a3b8', flexWrap: 'wrap' }}>
                    <span style={{ fontWeight: 800, color: '#38bdf8', background: 'rgba(14, 165, 233, 0.15)', padding: '4px 12px', borderRadius: 8, border: '1px solid rgba(14, 165, 233, 0.3)' }}>
                      Ko'rsatilmoqda: 1 – {displayedProducts.length} ta
                    </span>
                    <span>
                      Jami mahsulotlar: <strong style={{ color: '#f1f5f9', fontWeight: 800 }}>{filteredAndSortedProducts.length}</strong> ta
                      {products.length !== filteredAndSortedProducts.length ? ` (umumiy: ${products.length} ta)` : ''}
                    </span>
                  </div>

                  <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
                    {productDisplayLimit < filteredAndSortedProducts.length ? (
                      <>
                        <button
                          type="button"
                          id="load-more-products-btn"
                          className="btn btn-primary btn-sm"
                          onClick={() => setProductDisplayLimit(prev => Math.min(prev + 100, filteredAndSortedProducts.length))}
                          style={{
                            background: '#0ea5e9',
                            borderColor: '#0ea5e9',
                            fontWeight: 800,
                            fontSize: 13,
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 8,
                            padding: '8px 20px',
                            borderRadius: 8,
                            boxShadow: '0 4px 14px rgba(14, 165, 233, 0.4)',
                            cursor: 'pointer'
                          }}
                        >
                          <span>📥</span>
                          <span>Davomi (Keyingi 100 tasini ochish)</span>
                          <span style={{ fontSize: 11, background: 'rgba(255,255,255,0.25)', padding: '1px 7px', borderRadius: 10, fontWeight: 900 }}>
                            +{Math.min(100, filteredAndSortedProducts.length - productDisplayLimit)}
                          </span>
                        </button>

                        <button
                          type="button"
                          className="btn btn-outline btn-sm"
                          onClick={() => setProductDisplayLimit(filteredAndSortedProducts.length)}
                          style={{
                            color: '#38bdf8',
                            borderColor: '#0284c7',
                            fontWeight: 700,
                            fontSize: 12,
                            padding: '8px 14px',
                            borderRadius: 8,
                            cursor: 'pointer'
                          }}
                          title="Barcha mahsulotlarni bir vaqtda ko'rsatish"
                        >
                          ⚡ Barchasini ochish ({filteredAndSortedProducts.length} ta)
                        </button>
                      </>
                    ) : filteredAndSortedProducts.length > 100 ? (
                      <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                        <span style={{ color: '#4ade80', fontSize: 13, fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                          <span>✅</span> Barcha {filteredAndSortedProducts.length} ta mahsulot to'liq ochildi
                        </span>
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          onClick={() => {
                            setProductDisplayLimit(100);
                            window.scrollTo({ top: 400, behavior: 'smooth' });
                          }}
                          style={{ color: '#94a3b8', fontSize: 12, border: '1px solid #334155', borderRadius: 6, padding: '4px 10px' }}
                        >
                          Dastlabki 100 taga qaytarish
                        </button>
                      </div>
                    ) : null}
                  </div>
                </div>
              )}
            </div>

            {/* Excel Import Modal */}
            <ExcelImportModal
              isOpen={isExcelImportOpen}
              stores={stores}
              categories={categories}
              onClose={() => setIsExcelImportOpen(false)}
              onSuccess={() => {
                loadProducts();
                loadCategories();
              }}
            />

            {/* Do'kon mahsulotlarini tozalash modal (Ha / Yo'q tasdiqlash) */}
            {showClearStoreModal && (
              <div
                className="modal-overlay"
                style={{
                  position: 'fixed',
                  inset: 0,
                  background: 'rgba(0, 0, 0, 0.75)',
                  backdropFilter: 'blur(4px)',
                  zIndex: 9999,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  padding: 16
                }}
              >
                <div
                  className="modal"
                  style={{
                    width: '100%',
                    maxWidth: 480,
                    background: '#0f172a',
                    border: '2px solid #ef4444',
                    borderRadius: 16,
                    padding: 24,
                    boxShadow: '0 20px 50px rgba(239, 68, 68, 0.35)',
                    color: '#f8fafc'
                  }}
                >
                  {/* Modal Header */}
                  <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 16 }}>
                    <div
                      style={{
                        width: 44,
                        height: 44,
                        borderRadius: 12,
                        background: 'rgba(239, 68, 68, 0.2)',
                        border: '1px solid rgba(239, 68, 68, 0.5)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        color: '#ef4444',
                        flexShrink: 0
                      }}
                    >
                      <Trash2 size={24} />
                    </div>
                    <div>
                      <h3 style={{ fontSize: 18, fontWeight: 800, margin: 0, color: '#f8fafc' }}>
                        Do'kon mahsulotlarini tozalash
                      </h3>
                      <p style={{ margin: '2px 0 0', fontSize: 13, color: '#94a3b8' }}>
                        Aynan shu do'kondagi barcha mahsulotlarni o'chirish
                      </p>
                    </div>
                  </div>

                  {/* Do'kon tanlash */}
                  <div style={{ background: '#1e293b', borderRadius: 12, padding: 14, marginBottom: 16, border: '1px solid #334155' }}>
                    <label style={{ display: 'block', fontSize: 12, fontWeight: 700, color: '#94a3b8', marginBottom: 6 }}>
                      Tozalanadigan do'kon:
                    </label>
                    <select
                      className="form-select"
                      value={clearTargetStoreId}
                      onChange={e => setClearTargetStoreId(e.target.value)}
                      disabled={isClearingStoreProducts}
                      style={{
                        width: '100%',
                        background: '#0f172a',
                        borderColor: '#ef4444',
                        color: '#f8fafc',
                        fontWeight: 700,
                        fontSize: 14,
                        height: 40,
                        borderRadius: 8
                      }}
                    >
                      {stores.map(s => {
                        const pCount = products.filter(p => p.storeId === s.id || (s.kodi && String(p.storeId) === String(s.kodi))).length;
                        return (
                          <option key={s.id} value={s.id}>
                            🏪 {s.name} {s.kodi ? `[${s.kodi}]` : ''} ({pCount} ta mahsulot)
                          </option>
                        );
                      })}
                    </select>

                    {(() => {
                      const targetStore = stores.find(s => s.id === clearTargetStoreId);
                      const storeProdsCount = products.filter(p => p.storeId === clearTargetStoreId || (targetStore?.kodi && String(p.storeId) === String(targetStore.kodi))).length;
                      return (
                        <div style={{ marginTop: 10, display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: 13 }}>
                          <span style={{ color: '#94a3b8' }}>Do'kondagi mahsulotlar soni:</span>
                          <span style={{ fontWeight: 800, color: storeProdsCount > 0 ? '#fca5a5' : '#4ade80' }}>
                            {storeProdsCount} ta mahsulot
                          </span>
                        </div>
                      );
                    })()}
                  </div>

                  {/* Warning Box */}
                  <div
                    style={{
                      background: 'rgba(239, 68, 68, 0.12)',
                      border: '1px solid rgba(239, 68, 68, 0.35)',
                      borderRadius: 10,
                      padding: '12px 14px',
                      marginBottom: 18,
                      fontSize: 13,
                      lineHeight: 1.5,
                      color: '#fca5a5'
                    }}
                  >
                    ⚠️ <strong>Diqqat:</strong> Agar <strong>Ha</strong> bosilsa, aynan shu do'kondagi <strong>barcha mahsulotlar butunlay o'chirib tashlanadi</strong> va do'kon yangi ochilgandek mahsulotlarsiz ko'rinadi.
                  </div>

                  <div style={{ fontSize: 14, fontWeight: 700, color: '#f8fafc', textAlign: 'center', marginBottom: 18 }}>
                    Rostdan ham barcha mahsulotlarni o'chirishni tasdiqlaysizmi?
                  </div>

                  {/* Ha / Yo'q tugmalari */}
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                    <button
                      type="button"
                      className="btn"
                      onClick={() => setShowClearStoreModal(false)}
                      disabled={isClearingStoreProducts}
                      style={{
                        background: '#334155',
                        color: '#f8fafc',
                        fontWeight: 700,
                        padding: '12px 20px',
                        borderRadius: 10,
                        fontSize: 14,
                        border: 'none',
                        cursor: 'pointer'
                      }}
                    >
                      Yo'q
                    </button>

                    <button
                      id="confirm-clear-store-btn"
                      type="button"
                      className="btn btn-danger"
                      onClick={handleConfirmClearStoreProducts}
                      disabled={isClearingStoreProducts || !clearTargetStoreId}
                      style={{
                        background: '#ef4444',
                        borderColor: '#ef4444',
                        color: '#ffffff',
                        fontWeight: 800,
                        padding: '12px 20px',
                        borderRadius: 10,
                        fontSize: 14,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: 8,
                        boxShadow: '0 4px 14px rgba(239, 68, 68, 0.5)',
                        cursor: isClearingStoreProducts ? 'not-allowed' : 'pointer'
                      }}
                    >
                      {isClearingStoreProducts ? (
                        <>
                          <Loader2 size={16} className="animate-spin" /> Tozalanmoqda...
                        </>
                      ) : (
                        <>
                          <Trash2 size={16} /> Ha
                        </>
                      )}
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* Mahsulotlarni Excelga eksport qilish modal */}
            {showExportModal && (
              <div
                className="modal-overlay"
                style={{
                  position: 'fixed',
                  inset: 0,
                  background: 'rgba(0, 0, 0, 0.75)',
                  backdropFilter: 'blur(4px)',
                  zIndex: 9999,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  padding: 16
                }}
              >
                <div
                  className="modal"
                  style={{
                    width: '100%',
                    maxWidth: 480,
                    background: '#0f172a',
                    border: '2px solid #10b981',
                    borderRadius: 16,
                    padding: 24,
                    boxShadow: '0 20px 50px rgba(16, 185, 129, 0.25)',
                    color: '#f8fafc'
                  }}
                >
                  {/* Header */}
                  <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 18 }}>
                    <div
                      style={{
                        width: 44,
                        height: 44,
                        borderRadius: 12,
                        background: 'rgba(16, 185, 129, 0.18)',
                        border: '1px solid rgba(16, 185, 129, 0.45)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        color: '#34d399',
                        flexShrink: 0
                      }}
                    >
                      <FileSpreadsheet size={24} />
                    </div>
                    <div>
                      <h3 style={{ fontSize: 18, fontWeight: 800, margin: 0, color: '#f8fafc' }}>
                        Mahsulotlarni Eksport qilish (Excel + Rasmlar)
                      </h3>
                      <p style={{ margin: '2px 0 0', fontSize: 13, color: '#94a3b8' }}>
                        Excel jadvali va mahsulot rasmlarini qayta yuklashga tayyor holda yuklab oling
                      </p>
                    </div>
                  </div>

                  {/* Store Selection */}
                  <div style={{ background: '#1e293b', borderRadius: 12, padding: 16, marginBottom: 14, border: '1px solid #334155' }}>
                    <label style={{ display: 'block', fontSize: 13, fontWeight: 700, color: '#e2e8f0', marginBottom: 8 }}>
                      Qaysi do'kon mahsulotlarini yuklab olmoqchisiz?
                    </label>
                    <select
                      className="form-select"
                      value={exportTargetStoreId}
                      onChange={e => setExportTargetStoreId(e.target.value)}
                      disabled={isExporting}
                      style={{
                        width: '100%',
                        background: '#0f172a',
                        borderColor: '#10b981',
                        color: '#f8fafc',
                        fontWeight: 700,
                        fontSize: 14,
                        height: 42,
                        borderRadius: 8
                      }}
                    >
                      <option value="all">
                        🏪 Barcha do'konlar (barcha mahsulotlar jamlanmasi)
                      </option>
                      {stores.map(s => {
                        const pCount = products.filter(p => p.storeId === s.id || (s.kodi && String(p.storeId) === String(s.kodi))).length;
                        return (
                          <option key={s.id} value={s.id}>
                            🏪 {s.name} {s.kodi ? `[${s.kodi}]` : ''} {pCount > 0 ? `(${pCount} ta)` : ''}
                          </option>
                        );
                      })}
                    </select>

                    {(() => {
                      const targetStore = stores.find(s => s.id === exportTargetStoreId);
                      const filteredProds = exportTargetStoreId === 'all'
                        ? products
                        : products.filter(p => p.storeId === exportTargetStoreId || (targetStore?.kodi && String(p.storeId) === String(targetStore.kodi)));
                      const storeProdsCount = filteredProds.length;
                      const withImagesCount = filteredProds.filter(p => Boolean(p.imageUrl && p.imageUrl.trim())).length;
                      return (
                        <div style={{ marginTop: 12, padding: '10px 12px', background: 'rgba(15, 23, 42, 0.7)', borderRadius: 8, display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: 13, gap: 8, flexWrap: 'wrap' }}>
                          <span style={{ color: '#94a3b8' }}>Kutilayotgan ma'lumotlar:</span>
                          <span style={{ fontWeight: 800, color: '#34d399' }}>
                            {storeProdsCount > 0
                              ? `${storeProdsCount} ta mahsulot · ${withImagesCount} ta rasm`
                              : "Mahsulotlar bazadan yuklanadi"}
                          </span>
                        </div>
                      );
                    })()}
                  </div>

                  {/* Export Format Selection */}
                  <div style={{ background: '#1e293b', borderRadius: 12, padding: 14, marginBottom: 14, border: '1px solid #334155' }}>
                    <label style={{ display: 'block', fontSize: 13, fontWeight: 700, color: '#e2e8f0', marginBottom: 10 }}>
                      Yuklab olish formati:
                    </label>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                      <button
                        type="button"
                        disabled={isExporting}
                        onClick={() => setExportMode('zip_bundle')}
                        style={{
                          textAlign: 'left',
                          padding: '10px 12px',
                          borderRadius: 10,
                          background: exportMode === 'zip_bundle' ? 'rgba(16, 185, 129, 0.16)' : '#0f172a',
                          border: `1.5px solid ${exportMode === 'zip_bundle' ? '#10b981' : '#334155'}`,
                          color: '#f8fafc',
                          cursor: isExporting ? 'not-allowed' : 'pointer',
                          display: 'flex',
                          alignItems: 'flex-start',
                          gap: 10
                        }}
                      >
                        <FolderArchive size={18} color={exportMode === 'zip_bundle' ? '#34d399' : '#94a3b8'} style={{ marginTop: 2, flexShrink: 0 }} />
                        <div>
                          <div style={{ fontSize: 13, fontWeight: 800, color: exportMode === 'zip_bundle' ? '#34d399' : '#e2e8f0' }}>
                            Excel + Rasmlar (Bitta ZIP arxiv) — Tavsiya etiladi
                          </div>
                          <div style={{ fontSize: 11, color: '#94a3b8', marginTop: 2, lineHeight: 1.4 }}>
                            Ichida <strong style={{ color: '#cbd5e1' }}>.xlsx jadval</strong> va <strong style={{ color: '#cbd5e1' }}>rasmlar/</strong> papkasi bo'ladi. Qayta yuklashda 1 ta ZIP faylni tanlash kifoya.
                          </div>
                        </div>
                      </button>

                      <button
                        type="button"
                        disabled={isExporting}
                        onClick={() => setExportMode('separate')}
                        style={{
                          textAlign: 'left',
                          padding: '10px 12px',
                          borderRadius: 10,
                          background: exportMode === 'separate' ? 'rgba(168, 85, 247, 0.16)' : '#0f172a',
                          border: `1.5px solid ${exportMode === 'separate' ? '#a855f7' : '#334155'}`,
                          color: '#f8fafc',
                          cursor: isExporting ? 'not-allowed' : 'pointer',
                          display: 'flex',
                          alignItems: 'flex-start',
                          gap: 10
                        }}
                      >
                        <ImageIcon size={18} color={exportMode === 'separate' ? '#c084fc' : '#94a3b8'} style={{ marginTop: 2, flexShrink: 0 }} />
                        <div>
                          <div style={{ fontSize: 13, fontWeight: 800, color: exportMode === 'separate' ? '#c084fc' : '#e2e8f0' }}>
                            Alohida: Excel (.xlsx) + Rasmlar (.zip)
                          </div>
                          <div style={{ fontSize: 11, color: '#94a3b8', marginTop: 2, lineHeight: 1.4 }}>
                            2 ta alohida fayl yuklab olinadi: jadval (.xlsx) va rasmlar arxivi (.zip).
                          </div>
                        </div>
                      </button>

                      <button
                        type="button"
                        disabled={isExporting}
                        onClick={() => setExportMode('excel_only')}
                        style={{
                          textAlign: 'left',
                          padding: '10px 12px',
                          borderRadius: 10,
                          background: exportMode === 'excel_only' ? 'rgba(14, 165, 233, 0.16)' : '#0f172a',
                          border: `1.5px solid ${exportMode === 'excel_only' ? '#0ea5e9' : '#334155'}`,
                          color: '#f8fafc',
                          cursor: isExporting ? 'not-allowed' : 'pointer',
                          display: 'flex',
                          alignItems: 'flex-start',
                          gap: 10
                        }}
                      >
                        <FileSpreadsheet size={18} color={exportMode === 'excel_only' ? '#38bdf8' : '#94a3b8'} style={{ marginTop: 2, flexShrink: 0 }} />
                        <div>
                          <div style={{ fontSize: 13, fontWeight: 800, color: exportMode === 'excel_only' ? '#38bdf8' : '#e2e8f0' }}>
                            Faqat Excel (.xlsx)
                          </div>
                          <div style={{ fontSize: 11, color: '#94a3b8', marginTop: 2, lineHeight: 1.4 }}>
                            Faqat matnli mahsulotlar jadvali (rasmlar yuklanmaydi).
                          </div>
                        </div>
                      </button>
                    </div>
                  </div>

                  {/* Info / Progress */}
                  <div
                    style={{
                      background: isExporting ? 'rgba(16, 185, 129, 0.12)' : 'rgba(14, 165, 233, 0.08)',
                      border: `1px solid ${isExporting ? 'rgba(16, 185, 129, 0.35)' : 'rgba(14, 165, 233, 0.25)'}`,
                      borderRadius: 10,
                      padding: '10px 14px',
                      marginBottom: 18,
                      fontSize: 12,
                      color: isExporting ? '#34d399' : '#94a3b8',
                      lineHeight: 1.5
                    }}
                  >
                    {isExporting ? (
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 700 }}>
                        <Loader2 size={15} className="animate-spin" />
                        <span>{exportProgressText || 'Eksport tayyorlanmoqda...'}</span>
                      </div>
                    ) : (
                      <>
                        💡 <strong>Qayta yuklash uchun tayyor:</strong> Har bir mahsulot rasmi Excel jadvalidagi <em>"Rasm fayl nomi"</em> ustuni bilan 100% mos nomda saqlanadi. Keyin <strong>Excel / ZIP Import</strong> orqali osongina qayta yuklashingiz mumkin.
                      </>
                    )}
                  </div>

                  {/* Buttons */}
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                    <button
                      type="button"
                      className="btn"
                      onClick={() => setShowExportModal(false)}
                      disabled={isExporting}
                      style={{
                        background: '#334155',
                        color: '#f8fafc',
                        fontWeight: 700,
                        padding: '12px 20px',
                        borderRadius: 10,
                        fontSize: 14,
                        border: 'none',
                        cursor: isExporting ? 'not-allowed' : 'pointer'
                      }}
                    >
                      Bekor qilish
                    </button>

                    <button
                      id="download-excel-btn"
                      type="button"
                      className="btn btn-primary"
                      onClick={handleExportProductsToExcel}
                      disabled={isExporting}
                      style={{
                        background: '#10b981',
                        borderColor: '#10b981',
                        color: '#ffffff',
                        fontWeight: 800,
                        padding: '12px 20px',
                        borderRadius: 10,
                        fontSize: 14,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: 8,
                        boxShadow: '0 4px 14px rgba(16, 185, 129, 0.45)',
                        cursor: isExporting ? 'not-allowed' : 'pointer'
                      }}
                    >
                      {isExporting ? (
                        <>
                          <Loader2 size={16} className="animate-spin" /> Tayyorlanmoqda...
                        </>
                      ) : (
                        <>
                          <FileDown size={16} />{' '}
                          {exportMode === 'zip_bundle'
                            ? 'ZIP Paketni Yuklab Olish'
                            : exportMode === 'separate'
                              ? 'Excel + ZIP Yuklab Olish'
                              : 'Excel Yuklab Olish'}
                        </>
                      )}
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* ===== COURIER USERS ===== */}
        {activeTab === 'users' && (
          <div>
            <div className="admin-header">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div>
                  <h1 className="admin-header-title">Kuryerlar Boshqaruvi</h1>
                  <p className="admin-header-subtitle">Yangi kuryer qo'shish va ularning ma'lumotlarini ko'rish</p>
                </div>
                <button id="add-user-btn" className="btn btn-primary" onClick={() => setShowAddUser(v => !v)} style={{ background: '#0ea5e9', borderColor: '#0ea5e9' }}>
                  <Plus size={16}/> {showAddUser ? 'Bekor qilish' : 'Kuryer qo\'shish'}
                </button>
              </div>
            </div>

            {showAddUser && (
              <div className="admin-card" style={{ marginBottom: 24, border: '1px solid #0ea5e9', background: '#0b1120' }}>
                <h3 className="admin-card-title" style={{ color: '#38bdf8', borderBottom: '1px solid #1e293b', paddingBottom: 12, marginBottom: 16 }}>
                  <Plus size={18}/> Yangi Kuryer Yaratish
                </h3>
                <form onSubmit={handleAddCourierUser} id="add-courier-form">
                  {/* Kuryer turi so'rovi (Oddiy Kuryer vs Prokuryer) */}
                  <div className="form-group" style={{ marginBottom: 18, background: '#0f172a', padding: 14, borderRadius: 12, border: '1px solid #334155' }}>
                    <label className="form-label" style={{ fontWeight: 700, color: '#fbbf24', marginBottom: 10, display: 'block' }}>
                      Kuryer turi tanlang * (Oddiy Kuryer yoki Prokuryer)
                    </label>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 12 }}>
                      <button
                        type="button"
                        id="courier-type-standard-btn"
                        onClick={() => setCourierIsPro(false)}
                        style={{
                          padding: '12px 14px',
                          borderRadius: 10,
                          border: !courierIsPro ? '2px solid #0ea5e9' : '1px solid #334155',
                          background: !courierIsPro ? 'rgba(14, 165, 233, 0.14)' : '#1e293b',
                          color: !courierIsPro ? '#38bdf8' : '#cbd5e1',
                          textAlign: 'left',
                          cursor: 'pointer',
                          transition: 'all 0.15s ease'
                        }}
                      >
                        <div style={{ fontWeight: 800, fontSize: 14, display: 'flex', alignItems: 'center', gap: 6 }}>
                          <span>🚴 Oddiy Kuryer</span>
                        </div>
                        <div style={{ fontSize: 12, color: '#94a3b8', marginTop: 4 }}>
                          Standart kuryer profili (bir vaqtda 1 ta faol buyurtma)
                        </div>
                      </button>

                      <button
                        type="button"
                        id="courier-type-pro-btn"
                        onClick={() => setCourierIsPro(true)}
                        style={{
                          padding: '12px 14px',
                          borderRadius: 10,
                          border: courierIsPro ? '2px solid #f59e0b' : '1px solid #334155',
                          background: courierIsPro ? 'rgba(245, 158, 11, 0.14)' : '#1e293b',
                          color: courierIsPro ? '#fbbf24' : '#cbd5e1',
                          textAlign: 'left',
                          cursor: 'pointer',
                          transition: 'all 0.15s ease'
                        }}
                      >
                        <div style={{ fontWeight: 800, fontSize: 14, display: 'flex', alignItems: 'center', gap: 6 }}>
                          <Star size={16} fill="#f59e0b" color="#f59e0b" style={{ flexShrink: 0 }} />
                          <span>Prokuryer</span>
                        </div>
                        <div style={{ fontSize: 12, color: '#94a3b8', marginTop: 4 }}>
                          Bir vaqtda bir nechta buyurtma qabul qilish va barcha transport turlari buyurtmalarini yetkazish
                        </div>
                      </button>
                    </div>
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 16 }}>
                    {/* 1. Login (5-16 char) */}
                    <div className="form-group">
                      <label className="form-label" style={{ fontWeight: 600, color: '#f8fafc' }}>
                        1. Login * (5 - 16 belgili)
                      </label>
                      <input
                        id="courier-username-input"
                        type="text"
                        className="form-input"
                        placeholder="masalan: kuryer01"
                        minLength={5}
                        maxLength={16}
                        value={courierUsername}
                        onChange={e => setCourierUsername(e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, ''))}
                        required
                        style={{ background: '#1e293b', color: '#38bdf8', fontWeight: 700 }}
                      />
                    </div>

                    {/* 2. Parol (8-16 char) */}
                    <div className="form-group">
                      <label className="form-label" style={{ fontWeight: 600, color: '#f8fafc' }}>
                        2. Parol * (8 - 16 belgili)
                      </label>
                      <input
                        id="courier-password-input"
                        type="text"
                        className="form-input"
                        placeholder="masalan: pass1234"
                        minLength={8}
                        maxLength={16}
                        value={courierPassword}
                        onChange={e => setCourierPassword(e.target.value)}
                        required
                        style={{ background: '#1e293b', color: '#fff' }}
                      />
                    </div>

                    {/* 3. Ismi (max 32 char) */}
                    <div className="form-group">
                      <label className="form-label" style={{ fontWeight: 600, color: '#f8fafc' }}>
                        3. Ismi * (max 32 belgi)
                      </label>
                      <input
                        type="text"
                        className="form-input"
                        placeholder="masalan: Jasur Rahimov"
                        maxLength={32}
                        value={courierName}
                        onChange={e => setCourierName(e.target.value.slice(0, 32))}
                        required
                        style={{ background: '#1e293b', color: '#fff' }}
                      />
                    </div>

                    {/* Transport turi */}
                    <div className="form-group">
                      <label className="form-label" style={{ fontWeight: 600, color: '#38bdf8' }}>
                        Transport turi *
                      </label>
                      <select
                        className="form-select"
                        value={courierTransportType}
                        onChange={e => setCourierTransportType(e.target.value as TransportType)}
                        style={{ background: '#1e293b', color: '#38bdf8', fontWeight: 700 }}
                      >
                        {TRANSPORT_TYPES.map(t => (
                          <option key={t} value={t}>{getTransportIcon(t)} {t}</option>
                        ))}
                      </select>
                    </div>

                    {/* 4. Tug'ilgan sanasi */}
                    <div className="form-group">
                      <label className="form-label" style={{ fontWeight: 600, color: '#f8fafc' }}>
                        4. Tug'ilgan sanasi
                      </label>
                      <input
                        type="date"
                        className="form-input"
                        value={courierBirthDate}
                        onChange={e => setCourierBirthDate(e.target.value)}
                        style={{ background: '#1e293b', color: '#fff' }}
                      />
                    </div>

                    {/* 5. Tel */}
                    <div className="form-group">
                      <label className="form-label" style={{ fontWeight: 600, color: '#f8fafc' }}>
                        5. Tel raqami
                      </label>
                      <input
                        type="text"
                        className="form-input"
                        placeholder="+998 (90) 123-45-67"
                        value={courierPhone}
                        onChange={e => setCourierPhone(formatUzPhone(e.target.value))}
                        style={{ background: '#1e293b', color: '#fff' }}
                      />
                    </div>

                    {/* 6. Regist raqami (max 8 number) */}
                    <div className="form-group">
                      <label className="form-label" style={{ fontWeight: 600, color: '#f8fafc' }}>
                        6. Registratsiya raqami * (max 8 raqam)
                      </label>
                      <input
                        type="text"
                        className="form-input"
                        placeholder="masalan: 87654321"
                        maxLength={8}
                        value={courierRegNumber}
                        onChange={e => setCourierRegNumber(e.target.value.replace(/\D/g, '').slice(0, 8))}
                        required
                        style={{ background: '#1e293b', color: '#f59e0b', fontWeight: 700 }}
                      />
                    </div>

                    {/* 7. Avatar (1:1 rasm, max 5mb) */}
                    <div className="form-group" style={{ gridColumn: '1 / -1', background: '#0f172a', padding: 14, borderRadius: 12, border: '1px solid #334155' }}>
                      <label className="form-label" style={{ fontWeight: 600, color: '#f8fafc', marginBottom: 8, display: 'block' }}>
                        7. Avatar (1:1 kvadrat rasm, max 5MB)
                      </label>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 16, flexWrap: 'wrap' }}>
                        {courierAvatarPreview ? (
                          <div style={{ position: 'relative', width: 64, height: 64, borderRadius: '50%', overflow: 'hidden', border: '2px solid #0ea5e9' }}>
                            <img src={courierAvatarPreview} alt="Avatar Preview" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                            <button
                              type="button"
                              onClick={() => { setCourierAvatarFile(null); setCourierAvatarPreview(''); }}
                              style={{ position: 'absolute', inset: 0, background: 'rgba(0,0,0,0.6)', color: '#fff', border: 'none', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
                              title="O'chirish"
                            >
                              <X size={18}/>
                            </button>
                          </div>
                        ) : (
                          <div style={{ width: 64, height: 64, borderRadius: '50%', background: '#1e293b', border: '2px dashed #334155', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#94a3b8' }}>
                            <ImageIcon size={26}/>
                          </div>
                        )}
                        <input
                          type="file"
                          accept="image/*"
                          onChange={handleCourierAvatarChange}
                          className="form-input"
                          style={{ flex: 1, paddingTop: 8, background: '#1e293b' }}
                        />
                      </div>
                    </div>

                    {/* 8. Izoh (majburiy emas) */}
                    <div className="form-group" style={{ gridColumn: '1 / -1' }}>
                      <label className="form-label" style={{ fontWeight: 600, color: '#f8fafc' }}>
                        8. Izoh (Ixtiyoriy / Majburiy emas)
                      </label>
                      <textarea
                        rows={2}
                        maxLength={200}
                        className="form-textarea"
                        placeholder="Kuryer haqida qo'shimcha izoh yoki qaydlar..."
                        value={courierComment}
                        onChange={e => setCourierComment(e.target.value.slice(0, 200))}
                        style={{ background: '#1e293b', color: '#fff' }}
                      />
                    </div>
                  </div>

                  <div style={{ display: 'flex', gap: 12, marginTop: 20, borderTop: '1px solid #1e293b', paddingTop: 16 }}>
                    <button id="save-courier-btn" type="submit" className={`btn btn-primary ${addingUser?'btn-loading':''}`} disabled={addingUser} style={{ background: '#0ea5e9', borderColor: '#0ea5e9' }}>
                      {addingUser ? <span className="spinner"/> : <Save size={16}/>}
                      {addingUser ? 'Saqlanmoqda...' : 'Kuryerni Saqlash'}
                    </button>
                    <button type="button" className="btn btn-ghost"
                      onClick={() => { setShowAddUser(false); resetCourierForm(); }}>
                      Bekor qilish
                    </button>
                  </div>
                </form>
              </div>
            )}

            <div className="admin-card">
              <h3 className="admin-card-title"><Users size={18}/> Kuryerlar ro'yxati ({courierUsers.length})</h3>
              {usersLoading ? (
                <div className="loading-overlay" style={{ minHeight: 200 }}><div className="loading-spinner"/></div>
              ) : courierUsers.length === 0 ? (
                <div className="empty-state" style={{ padding: '40px 20px' }}>
                  <div className="empty-state-icon">👥</div>
                  <div className="empty-state-title">Kuryerlar yo'q</div>
                  <p style={{ color: '#94a3b8', fontSize: 13 }}>"Kuryer qo'shish" tugmasini bosib yangi kuryer ro'yxatdan o'tkazing</p>
                </div>
              ) : (
                <table className="admin-table">
                  <thead>
                    <tr>
                      <th>#</th>
                      <th>Avatar</th>
                      <th>Ismi / Tug'ilgan sanasi</th>
                      <th>Transport</th>
                      <th>Login / Parol</th>
                      <th>Tel</th>
                      <th>Registr Raqami</th>
                      <th>Izoh</th>
                    </tr>
                  </thead>
                  <tbody>
                    {courierUsers.map((u, i) => (
                      <tr key={u.id} id={`courier-row-${u.id}`} onClick={() => setSelectedCourierModal(u)} style={{ cursor: 'pointer' }}>
                        <td style={{ color: 'var(--text-muted)', width: 40 }}>{i+1}</td>
                        <td>
                          {u.avatarUrl ? (
                            <img
                              src={u.avatarUrl}
                              alt={u.name || u.username}
                              onError={(e) => {
                                const img = e.currentTarget as HTMLImageElement;
                                img.style.display = 'none';
                                if (img.nextElementSibling) {
                                  (img.nextElementSibling as HTMLElement).style.display = 'flex';
                                }
                              }}
                              style={{ width: 42, height: 42, borderRadius: '50%', objectFit: 'cover', border: '1px solid #38bdf8' }}
                            />
                          ) : null}
                          <div style={{ width: 42, height: 42, borderRadius: '50%', background: 'rgba(14, 165, 233, 0.15)', border: '1px solid #0ea5e9', display: u.avatarUrl ? 'none' : 'flex', alignItems: 'center', justifyContent: 'center', color: '#38bdf8', fontWeight: 800, fontSize: 16 }}>
                            {(u.name || u.username)[0].toUpperCase()}
                          </div>
                        </td>
                        <td>
                          <div style={{ fontWeight: 700, color: '#f8fafc', fontSize: 14, display: 'flex', alignItems: 'center', gap: 5 }}>
                            {u.isPro && <Star size={14} fill="#f59e0b" color="#f59e0b" style={{ flexShrink: 0 }} />}
                            <span>{u.name || '—'}</span>
                          </div>
                          <div style={{ fontSize: 12, color: '#94a3b8', fontWeight: 500 }}>
                            {u.birthDate ? `📅 ${u.birthDate}` : '—'}
                          </div>
                        </td>
                        <td>
                          <span style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 6,
                            padding: '4px 10px',
                            borderRadius: 8,
                            fontSize: 12,
                            fontWeight: 700,
                            background: 'rgba(14, 165, 233, 0.12)',
                            color: '#38bdf8',
                            border: '1px solid rgba(14, 165, 233, 0.3)'
                          }}>
                            {getTransportIcon(u.transportType || 'Moto')} {u.transportType || 'Moto'}
                          </span>
                        </td>
                        <td>
                          <div style={{ fontSize: 13, color: '#38bdf8', fontWeight: 700 }}>@{u.username}</div>
                          <code style={{ fontSize: 11, color: '#94a3b8', fontFamily: 'monospace' }}>
                            {u.password}
                          </code>
                        </td>
                        <td style={{ fontSize: 13, color: '#cbd5e1', fontWeight: 600 }}>
                          {u.phone || '—'}
                        </td>
                        <td>
                          <span style={{ background: '#1e293b', color: '#f59e0b', padding: '4px 8px', borderRadius: 6, fontFamily: 'monospace', fontWeight: 700, fontSize: 13, border: '1px solid #334155' }}>
                            #{u.regNumber || '—'}
                          </span>
                        </td>
                        <td style={{ color: '#94a3b8', fontSize: 12, maxWidth: 180, whiteSpace: 'normal' }}>
                          {u.comment || '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        )}

        {/* ===== STORES ===== */}
        {activeTab === 'stores' && (
          <div>
            <div className="admin-header">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div>
                  <h1 className="admin-header-title">Do'konlar</h1>
                  <p className="admin-header-subtitle">Mahsulot olinadigan joylar va do'konlarni boshqarish</p>
                </div>
                <button id="add-store-btn" className="btn btn-primary" onClick={() => setShowAddStore(v => !v)} style={{ background: '#0ea5e9', borderColor: '#0ea5e9' }}>
                  <Plus size={16}/> {showAddStore ? 'Bekor qilish' : 'Yangi do\'kon qo\'shish'}
                </button>
              </div>
            </div>

            {showAddStore && (
              <div className="admin-card" style={{ marginBottom: 24, border: '1px solid #0ea5e9', background: '#0b1120' }}>
                <h3 className="admin-card-title" style={{ display: 'flex', alignItems: 'center', gap: 8, color: '#38bdf8' }}>
                  <Store size={20}/> Yangi do'kon ma'lumotlarini kiriting
                </h3>
                <form onSubmit={handleAddStore} id="add-store-form">
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 18, marginBottom: 18 }}>
                    
                    {/* 1. Login (unikal login) */}
                    <div className="form-group">
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
                        <label className="form-label" style={{ margin: 0, fontWeight: 600 }}>1. Do'kon Logini (Unikal) *</label>
                        <span style={{ fontSize: 11, color: storeLogin.length > 20 ? '#f87171' : '#94a3b8' }}>{storeLogin.length}/32</span>
                      </div>
                      <input
                        id="store-login-input"
                        type="text"
                        maxLength={32}
                        className="form-input"
                        placeholder="Masalan: rayhon_shop"
                        value={storeLogin}
                        onChange={e => setStoreLogin(e.target.value.toLowerCase().replace(/\s+/g, ''))}
                        required
                      />
                    </div>

                    {/* 2. Parol */}
                    <div className="form-group">
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
                        <label className="form-label" style={{ margin: 0, fontWeight: 600 }}>2. Do'kon Paroli *</label>
                        <span style={{ fontSize: 11, color: '#94a3b8' }}>{storePassword.length}/32</span>
                      </div>
                      <input
                        type="text"
                        maxLength={32}
                        className="form-input"
                        placeholder="Parol kiriting"
                        value={storePassword}
                        onChange={e => setStorePassword(e.target.value)}
                        required
                      />
                    </div>

                    {/* 3. nomi (max 64) */}
                    <div className="form-group">
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
                        <label className="form-label" style={{ margin: 0, fontWeight: 600 }}>3. Do'kon nomi *</label>
                        <span style={{ fontSize: 11, color: storeName.length > 50 ? '#f87171' : '#94a3b8' }}>{storeName.length}/64</span>
                      </div>
                      <input
                        id="store-name-input"
                        type="text"
                        maxLength={64}
                        className="form-input"
                        placeholder="Masalan: Rayhon Milliy Taomlar"
                        value={storeName}
                        onChange={e => setStoreName(e.target.value.slice(0, 64))}
                        required
                      />
                    </div>

                    {/* 4. egasi (max 32) */}
                    <div className="form-group">
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
                        <label className="form-label" style={{ margin: 0, fontWeight: 600 }}>4. Do'kon egasi</label>
                        <span style={{ fontSize: 11, color: storeOwner.length > 25 ? '#f87171' : '#94a3b8' }}>{storeOwner.length}/32</span>
                      </div>
                      <input
                        type="text"
                        maxLength={32}
                        className="form-input"
                        placeholder="Egasi Ism/Familiyasi"
                        value={storeOwner}
                        onChange={e => setStoreOwner(e.target.value.slice(0, 32))}
                      />
                    </div>

                    {/* 5. tel (maska [+998]xxx-xx-xx faqat raqam) */}
                    <div className="form-group">
                      <label className="form-label" style={{ fontWeight: 600 }}>5. Telefon ( maska: [+998] )</label>
                      <input
                        type="text"
                        className="form-input"
                        placeholder="+998 (90) 123-45-67"
                        value={storePhone}
                        onChange={handlePhoneChange}
                      />
                    </div>

                    {/* Tartib raqami (Sort Order) */}
                    <div className="form-group">
                      <label className="form-label" style={{ fontWeight: 600, color: '#f8fafc' }}>🔢 Tartib raqami (1, 2, 3...)</label>
                      <input
                        type="number"
                        min={1}
                        max={999}
                        className="form-input"
                        placeholder="1"
                        value={storeSortOrder}
                        onChange={e => setStoreSortOrder(Math.max(1, parseInt(e.target.value, 10) || 1))}
                        style={{ background: '#1e293b', color: '#38bdf8', fontWeight: 700 }}
                      />
                    </div>

                    {/* 6. izoh (max 128) */}
                    <div className="form-group" style={{ gridColumn: '1 / -1' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
                        <label className="form-label" style={{ margin: 0, fontWeight: 600 }}>6. Izoh</label>
                        <span style={{ fontSize: 11, color: storeComment.length > 100 ? '#f87171' : '#94a3b8' }}>{storeComment.length}/128</span>
                      </div>
                      <textarea
                        maxLength={128}
                        className="form-textarea"
                        placeholder="Do'kon haqida izoh yoki batafsil ma'lumot..."
                        value={storeComment}
                        onChange={e => setStoreComment(e.target.value.slice(0, 128))}
                        style={{ minHeight: 60 }}
                      />
                    </div>

                    {/* 7. joyi (max 64) */}
                    <div className="form-group">
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
                        <label className="form-label" style={{ margin: 0, fontWeight: 600 }}>7. Joyi / Manzil</label>
                        <span style={{ fontSize: 11, color: storeAddress.length > 50 ? '#f87171' : '#94a3b8' }}>{storeAddress.length}/64</span>
                      </div>
                      <input
                        type="text"
                        maxLength={64}
                        className="form-input"
                        placeholder="Chilanzar, 12-uy"
                        value={storeAddress}
                        onChange={e => setStoreAddress(e.target.value.slice(0, 64))}
                      />
                    </div>

                    {/* 8. kodi (max 2) */}
                    <div className="form-group">
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
                        <label className="form-label" style={{ margin: 0, fontWeight: 600 }}>8. Kodi (max 2 simvol)</label>
                        <span style={{ fontSize: 11, color: '#94a3b8' }}>{storeKodi.length}/2</span>
                      </div>
                      <input
                        type="text"
                        maxLength={2}
                        className="form-input"
                        placeholder="01"
                        value={storeKodi}
                        onChange={e => setStoreKodi(e.target.value.slice(0, 2))}
                      />
                    </div>

                    {/* 9. list nomi (max 16) */}
                    <div className="form-group">
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
                        <label className="form-label" style={{ margin: 0, fontWeight: 600 }}>9. List nomi (max 16 simvol)</label>
                        <span style={{ fontSize: 11, color: '#94a3b8' }}>{storeListName.length}/16</span>
                      </div>
                      <input
                        type="text"
                        maxLength={16}
                        className="form-input"
                        placeholder="Asosiy ro'yxat"
                        value={storeListName}
                        onChange={e => setStoreListName(e.target.value.slice(0, 16))}
                      />
                    </div>

                    {/* 10. ID start (5 xonali son, SSSSS, 00000) */}
                    <div className="form-group">
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
                        <label className="form-label" style={{ margin: 0, fontWeight: 600, color: '#f8fafc' }}>10. ID Start (5 xonali son: SSSSS) *</label>
                        <span style={{ fontSize: 11, fontWeight: 600, color: storeIdStart.length === 5 ? '#22c55e' : (storeIdStart.length > 0 ? '#f87171' : '#94a3b8') }}>
                          {storeIdStart.length}/5
                        </span>
                      </div>
                      <input
                        type="text"
                        maxLength={5}
                        className="form-input"
                        placeholder="00001"
                        value={storeIdStart}
                        onChange={e => setStoreIdStart(e.target.value.replace(/\D/g, '').slice(0, 5))}
                        style={{ background: '#1e293b', color: '#38bdf8', fontWeight: 700, fontFamily: 'monospace', letterSpacing: '1px', fontSize: 14 }}
                      />
                      {storeIdStart.length > 0 && storeIdStart.length < 5 && (
                        <span style={{ fontSize: 11, color: '#f87171', marginTop: 4, display: 'block', fontWeight: 600 }}>
                          ⚠️ 5 xonali raqam kiritilishi shart! (kamida 5 ta raqam bo'lishi kerak)
                        </span>
                      )}
                    </div>

                    {/* 11. ID stop (5 xonali son, SSSSS, 00000) */}
                    <div className="form-group">
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
                        <label className="form-label" style={{ margin: 0, fontWeight: 600, color: '#f8fafc' }}>11. ID Stop (5 xonali son: SSSSS) *</label>
                        <span style={{ fontSize: 11, fontWeight: 600, color: storeIdStop.length === 5 ? '#22c55e' : (storeIdStop.length > 0 ? '#f87171' : '#94a3b8') }}>
                          {storeIdStop.length}/5
                        </span>
                      </div>
                      <input
                        type="text"
                        maxLength={5}
                        className="form-input"
                        placeholder="00099"
                        value={storeIdStop}
                        onChange={e => setStoreIdStop(e.target.value.replace(/\D/g, '').slice(0, 5))}
                        style={{ background: '#1e293b', color: '#f59e0b', fontWeight: 700, fontFamily: 'monospace', letterSpacing: '1px', fontSize: 14 }}
                      />
                      {storeIdStop.length > 0 && storeIdStop.length < 5 && (
                        <span style={{ fontSize: 11, color: '#f87171', marginTop: 4, display: 'block', fontWeight: 600 }}>
                          ⚠️ 5 xonali raqam kiritilishi shart! (kamida 5 ta raqam bo'lishi kerak)
                        </span>
                      )}
                    </div>

                    {/* Naqd va Karta yonma-yon */}
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                      <div className="form-group" style={{ margin: 0 }}>
                        <label className="form-label" style={{ fontWeight: 600, fontSize: 13, marginBottom: 4 }}>Naqd</label>
                        <button
                          type="button"
                          onClick={() => setStoreAllowCash(!storeAllowCash)}
                          style={{
                            width: '100%',
                            height: 36,
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            gap: 8,
                            borderRadius: 8,
                            background: '#0f172a',
                            border: `1px solid ${storeAllowCash ? '#0ea5e9' : '#334155'}`,
                            cursor: 'pointer',
                            transition: 'all 0.15s ease',
                            userSelect: 'none',
                            padding: '0 10px'
                          }}
                        >
                          <span style={{
                            fontSize: 14,
                            fontWeight: 800,
                            color: storeAllowCash ? '#22c55e' : '#94a3b8',
                            letterSpacing: '0.5px'
                          }}>
                            {storeAllowCash ? 'ON' : 'OFF'}
                          </span>
                          {storeAllowCash ? (
                            <ToggleRight size={24} color="#22c55e" strokeWidth={2.2} />
                          ) : (
                            <ToggleLeft size={24} color="#64748b" strokeWidth={2.2} />
                          )}
                        </button>
                      </div>

                      <div className="form-group" style={{ margin: 0 }}>
                        <label className="form-label" style={{ fontWeight: 600, fontSize: 13, marginBottom: 4 }}>Karta</label>
                        <button
                          type="button"
                          onClick={() => setStoreAllowCard(!storeAllowCard)}
                          style={{
                            width: '100%',
                            height: 36,
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            gap: 8,
                            borderRadius: 8,
                            background: '#0f172a',
                            border: `1px solid ${storeAllowCard ? '#0ea5e9' : '#334155'}`,
                            cursor: 'pointer',
                            transition: 'all 0.15s ease',
                            userSelect: 'none',
                            padding: '0 10px'
                          }}
                        >
                          <span style={{
                            fontSize: 14,
                            fontWeight: 800,
                            color: storeAllowCard ? '#22c55e' : '#94a3b8',
                            letterSpacing: '0.5px'
                          }}>
                            {storeAllowCard ? 'ON' : 'OFF'}
                          </span>
                          {storeAllowCard ? (
                            <ToggleRight size={24} color="#22c55e" strokeWidth={2.2} />
                          ) : (
                            <ToggleLeft size={24} color="#64748b" strokeWidth={2.2} />
                          )}
                        </button>
                      </div>
                    </div>

                    {/* Karta raqami */}
                    <div className="form-group">
                      <label className="form-label" style={{ fontWeight: 600, color: '#38bdf8' }}>💳 Karta raqami (16 xonali)</label>
                      <input
                        type="text"
                        maxLength={19}
                        className="form-input"
                        placeholder="8600 1234 5678 9012"
                        value={storeCardNumber}
                        onChange={e => {
                          const raw = e.target.value.replace(/\D/g, '').slice(0, 16);
                          const formatted = raw.replace(/(\d{4})(?=\d)/g, '$1 ');
                          setStoreCardNumber(formatted);
                        }}
                        style={{ fontFamily: 'monospace', letterSpacing: '1px', fontWeight: 700 }}
                      />
                    </div>

                    {/* Karta egasi */}
                    <div className="form-group">
                      <label className="form-label" style={{ fontWeight: 600, color: '#38bdf8' }}>👤 Karta egasi ISMI (F.I.SH)</label>
                      <input
                        type="text"
                        maxLength={48}
                        className="form-input"
                        placeholder="ALISHER VALIEV"
                        value={storeCardHolderName}
                        onChange={e => setStoreCardHolderName(e.target.value.toUpperCase().slice(0, 48))}
                        style={{ textTransform: 'uppercase', fontWeight: 600 }}
                      />
                    </div>

                    {/* Yetkazib berish narxi & Standart Toggle */}
                    <div className="form-group" style={{ background: '#0f172a', border: '1px solid #334155', padding: 14, borderRadius: 12 }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                        <label className="form-label" style={{ margin: 0, fontWeight: 700, fontSize: 13, color: '#38bdf8', display: 'flex', alignItems: 'center', gap: 6 }}>
                          <Truck size={16}/> Yetkazib berish narxi
                        </label>
                        <button
                          type="button"
                          onClick={() => setStoreUseStandardDelivery(!storeUseStandardDelivery)}
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: 6,
                            padding: '3px 8px',
                            borderRadius: 6,
                            border: 'none',
                            cursor: 'pointer',
                            fontSize: 11,
                            fontWeight: 700,
                            background: storeUseStandardDelivery ? 'rgba(34,197,94,0.2)' : 'rgba(56,189,248,0.2)',
                            color: storeUseStandardDelivery ? '#4ade80' : '#38bdf8'
                          }}
                          title="Standart narxdan foydalanish yoki alohida kiritish"
                        >
                          {storeUseStandardDelivery ? '⚡ Standart (ON)' : '🏢 Alohida narx'}
                        </button>
                      </div>
                      <input
                        type="text"
                        inputMode="numeric"
                        className="form-input"
                        placeholder={storeUseStandardDelivery ? `${settingDeliveryFee || '15000'} so'm (Standart)` : "Masalan: 18000"}
                        value={storeUseStandardDelivery ? `${(parseInt(settingDeliveryFee || '15000', 10)).toLocaleString('ru-RU')} so'm (Standart)` : storeDeliveryFee}
                        disabled={storeUseStandardDelivery}
                        onChange={e => setStoreDeliveryFee(e.target.value.replace(/\D/g, ''))}
                        style={{
                          background: storeUseStandardDelivery ? 'rgba(15,23,42,0.6)' : '#1e293b',
                          color: storeUseStandardDelivery ? '#94a3b8' : '#38bdf8',
                          fontWeight: 700
                        }}
                      />
                    </div>

                    {/* Do'kon Foizi & Standart Toggle */}
                    <div className="form-group" style={{ background: '#0f172a', border: '1px solid #334155', padding: 14, borderRadius: 12 }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                        <label className="form-label" style={{ margin: 0, fontWeight: 700, fontSize: 13, color: '#f59e0b', display: 'flex', alignItems: 'center', gap: 6 }}>
                          <Percent size={16}/> Do'kon foizi (%)
                        </label>
                        <button
                          type="button"
                          onClick={() => setStoreUseStandardPercent(!storeUseStandardPercent)}
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: 6,
                            padding: '3px 8px',
                            borderRadius: 6,
                            border: 'none',
                            cursor: 'pointer',
                            fontSize: 11,
                            fontWeight: 700,
                            background: storeUseStandardPercent ? 'rgba(34,197,94,0.2)' : 'rgba(245,158,11,0.2)',
                            color: storeUseStandardPercent ? '#4ade80' : '#fbbf24'
                          }}
                          title="Standart foizdan foydalanish yoki alohida kiritish"
                        >
                          {storeUseStandardPercent ? '⚡ Standart (ON)' : '🏢 Alohida foiz'}
                        </button>
                      </div>
                      <input
                        type="number"
                        min="0"
                        max="100"
                        step="0.1"
                        className="form-input"
                        placeholder={storeUseStandardPercent ? `${settingDefaultCommission || '10'} % (Standart)` : "Masalan: 12"}
                        value={storeUseStandardPercent ? `${settingDefaultCommission || '10'} % (Standart)` : storeCommissionPercent}
                        disabled={storeUseStandardPercent}
                        onChange={e => setStoreCommissionPercent(e.target.value)}
                        style={{
                          background: storeUseStandardPercent ? 'rgba(15,23,42,0.6)' : '#1e293b',
                          color: storeUseStandardPercent ? '#94a3b8' : '#fbbf24',
                          fontWeight: 700
                        }}
                      />
                    </div>

                    {/* Min summa & Standart Toggle */}
                    <div className="form-group" style={{ background: '#0f172a', border: '1px solid #334155', padding: 14, borderRadius: 12 }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8, gap: 6, flexWrap: 'wrap' }}>
                        <label className="form-label" style={{ margin: 0, fontWeight: 700, fontSize: 13, color: '#34d399', display: 'flex', alignItems: 'center', gap: 6 }}>
                          <span>📉 Min summa (so'm)</span>
                        </label>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                          {!storeUseStandardMinOrder && (
                            <button
                              type="button"
                              onClick={() => setStoreMinOrderAmount('-')}
                              style={{
                                background: storeMinOrderAmount === '-' ? 'rgba(16, 185, 129, 0.2)' : 'rgba(255,255,255,0.05)',
                                border: '1px solid rgba(16, 185, 129, 0.3)',
                                color: storeMinOrderAmount === '-' ? '#34d399' : '#94a3b8',
                                padding: '2px 7px',
                                borderRadius: 5,
                                fontSize: 10,
                                fontWeight: 700,
                                cursor: 'pointer'
                              }}
                            >
                              Cheklovsiz (-)
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => setStoreUseStandardMinOrder(!storeUseStandardMinOrder)}
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              gap: 4,
                              padding: '3px 8px',
                              borderRadius: 6,
                              border: 'none',
                              cursor: 'pointer',
                              fontSize: 11,
                              fontWeight: 700,
                              background: storeUseStandardMinOrder ? 'rgba(34,197,94,0.2)' : 'rgba(16,185,129,0.2)',
                              color: storeUseStandardMinOrder ? '#4ade80' : '#34d399'
                            }}
                            title="Standart min summadan foydalanish yoki alohida kiritish"
                          >
                            {storeUseStandardMinOrder ? '⚡ Standart (ON)' : '🏢 Alohida min'}
                          </button>
                        </div>
                      </div>
                      <input
                        type="text"
                        inputMode="numeric"
                        className="form-input"
                        placeholder={storeUseStandardMinOrder ? `${settingMinOrderAmount === '-' ? 'Cheklovsiz (-)' : `${Number(settingMinOrderAmount).toLocaleString('ru-RU')} so'm`} (Standart)` : "Masalan: 30000 yoki -"}
                        value={
                          storeUseStandardMinOrder
                            ? `${settingMinOrderAmount === '-' || !settingMinOrderAmount ? 'Cheklovsiz (-)' : `${Number(settingMinOrderAmount).toLocaleString('ru-RU')} so'm`} (Standart)`
                            : storeMinOrderAmount
                        }
                        disabled={storeUseStandardMinOrder}
                        onChange={e => {
                          const val = e.target.value.trim();
                          if (val === '-' || val === '') {
                            setStoreMinOrderAmount(val);
                          } else {
                            setStoreMinOrderAmount(val.replace(/\D/g, ''));
                          }
                        }}
                        style={{
                          background: storeUseStandardMinOrder ? 'rgba(15,23,42,0.6)' : '#1e293b',
                          color: storeUseStandardMinOrder ? '#94a3b8' : '#34d399',
                          fontWeight: 700
                        }}
                      />
                    </div>

                    {/* Max summa & Standart Toggle */}
                    <div className="form-group" style={{ background: '#0f172a', border: '1px solid #334155', padding: 14, borderRadius: 12 }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8, gap: 6, flexWrap: 'wrap' }}>
                        <label className="form-label" style={{ margin: 0, fontWeight: 700, fontSize: 13, color: '#fb923c', display: 'flex', alignItems: 'center', gap: 6 }}>
                          <span>📈 Max summa (so'm)</span>
                        </label>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                          {!storeUseStandardMaxOrder && (
                            <button
                              type="button"
                              onClick={() => setStoreMaxOrderAmount('-')}
                              style={{
                                background: storeMaxOrderAmount === '-' ? 'rgba(249, 115, 22, 0.2)' : 'rgba(255,255,255,0.05)',
                                border: '1px solid rgba(249, 115, 22, 0.3)',
                                color: storeMaxOrderAmount === '-' ? '#fb923c' : '#94a3b8',
                                padding: '2px 7px',
                                borderRadius: 5,
                                fontSize: 10,
                                fontWeight: 700,
                                cursor: 'pointer'
                              }}
                            >
                              Cheklovsiz (-)
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => setStoreUseStandardMaxOrder(!storeUseStandardMaxOrder)}
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              gap: 4,
                              padding: '3px 8px',
                              borderRadius: 6,
                              border: 'none',
                              cursor: 'pointer',
                              fontSize: 11,
                              fontWeight: 700,
                              background: storeUseStandardMaxOrder ? 'rgba(34,197,94,0.2)' : 'rgba(249,115,22,0.2)',
                              color: storeUseStandardMaxOrder ? '#4ade80' : '#fb923c'
                            }}
                            title="Standart max summadan foydalanish yoki alohida kiritish"
                          >
                            {storeUseStandardMaxOrder ? '⚡ Standart (ON)' : '🏢 Alohida max'}
                          </button>
                        </div>
                      </div>
                      <input
                        type="text"
                        inputMode="numeric"
                        className="form-input"
                        placeholder={storeUseStandardMaxOrder ? `${settingMaxOrderAmount === '-' ? 'Cheklovsiz (-)' : `${Number(settingMaxOrderAmount).toLocaleString('ru-RU')} so'm`} (Standart)` : "Masalan: 5000000 yoki -"}
                        value={
                          storeUseStandardMaxOrder
                            ? `${settingMaxOrderAmount === '-' || !settingMaxOrderAmount ? 'Cheklovsiz (-)' : `${Number(settingMaxOrderAmount).toLocaleString('ru-RU')} so'm`} (Standart)`
                            : storeMaxOrderAmount
                        }
                        disabled={storeUseStandardMaxOrder}
                        onChange={e => {
                          const val = e.target.value.trim();
                          if (val === '-' || val === '') {
                            setStoreMaxOrderAmount(val);
                          } else {
                            setStoreMaxOrderAmount(val.replace(/\D/g, ''));
                          }
                        }}
                        style={{
                          background: storeUseStandardMaxOrder ? 'rgba(15,23,42,0.6)' : '#1e293b',
                          color: storeUseStandardMaxOrder ? '#94a3b8' : '#fb923c',
                          fontWeight: 700
                        }}
                      />
                    </div>

                    {/* 14. Lokatsiya (map ochiladi, select qilib nuqta tanlanadi) */}
                    <div className="form-group" style={{ gridColumn: '1 / -1', background: '#0f172a', border: '1px solid #334155', padding: 16, borderRadius: 12 }}>
                      <label className="form-label" style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 700, fontSize: 14, color: '#f8fafc' }}>
                        <MapPin size={18} color="#38bdf8"/> 14. Lokatsiya (Xaritadan nuqta tanlanadi) *
                      </label>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap', marginTop: 8 }}>
                        <button
                          type="button"
                          className="btn btn-primary"
                          style={{ background: '#0ea5e9', borderColor: '#0ea5e9', display: 'flex', alignItems: 'center', gap: 8 }}
                          onClick={() => setShowMapModal(true)}
                        >
                          <MapPin size={18}/> 🗺️ Xaritani ochib nuqta tanlash
                        </button>
                        
                        <button
                          type="button"
                          className="btn btn-outline"
                          onClick={handleGetStoreLocation}
                          disabled={storeLocating}
                          style={{ display: 'flex', alignItems: 'center', gap: 6 }}
                        >
                          {storeLocating ? 'GPS izlanmoqda...' : '📍 Hozirgi joyim (GPS)'}
                        </button>

                        {storeLocation ? (
                          <div style={{ background: 'rgba(34,197,94,0.15)', border: '1px solid rgba(34,197,94,0.3)', color: '#4ade80', padding: '6px 12px', borderRadius: 8, fontSize: 13, fontFamily: 'monospace', fontWeight: 600 }}>
                            ✅ Lat: {storeLocation.lat.toFixed(5)}, Lng: {storeLocation.lng.toFixed(5)}
                          </div>
                        ) : (
                          <div style={{ color: '#f87171', fontSize: 13, fontWeight: 500 }}>
                            ⚠️ Nuqta hali tanlanmagan
                          </div>
                        )}
                      </div>
                    </div>

                    {/* 15. rasmlar (rasmlar yuklanadi, max 5mb) */}
                    <div className="form-group" style={{ gridColumn: '1 / -1', background: '#0f172a', border: '1px solid #334155', padding: 16, borderRadius: 12 }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                        <label className="form-label" style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 700, fontSize: 14, margin: 0, color: '#f8fafc' }}>
                          <ImageIcon size={18} color="#38bdf8"/> 15. Rasmlar (Maksimal 5MB)
                        </label>
                        <span style={{ fontSize: 12, color: '#38bdf8', background: 'rgba(56,189,248,0.1)', padding: '2px 8px', borderRadius: 6 }}>
                          Max 5MB / fayl
                        </span>
                      </div>

                      <input
                        type="file"
                        multiple
                        accept="image/*"
                        onChange={handleStoreImagesChange}
                        className="form-input"
                        style={{ paddingTop: 8, cursor: 'pointer' }}
                      />

                      {/* Previews */}
                      {storeImagePreviews.length > 0 && (
                        <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', marginTop: 12 }}>
                          {storeImagePreviews.map((src, idx) => (
                            <div key={idx} style={{ position: 'relative', width: 80, height: 80, borderRadius: 8, overflow: 'hidden', border: '1px solid #334155' }}>
                              <img src={src} alt={`preview-${idx}`} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                              <button
                                type="button"
                                onClick={() => handleRemoveStoreImage(idx)}
                                style={{
                                  position: 'absolute', top: 4, right: 4, background: 'rgba(239,68,68,0.9)',
                                  color: '#fff', border: 'none', borderRadius: '50%', width: 20, height: 20,
                                  display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', fontSize: 12
                                }}
                                title="O'chirish"
                              >
                                <X size={12}/>
                              </button>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    {/* 16. Transport turlari (bir nechta tanlanishi mumkin) */}
                    <div className="form-group" style={{ gridColumn: '1 / -1', background: '#0f172a', border: '1px solid #334155', padding: 16, borderRadius: 12 }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                        <label className="form-label" style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 700, fontSize: 14, margin: 0, color: '#38bdf8' }}>
                          <Truck size={18} color="#38bdf8"/> 16. Mos Transport Turlari (Ko'p tanlovli) *
                        </label>
                        <span style={{ fontSize: 12, color: '#94a3b8' }}>
                          Ushbu do'kondan qaysi transportdagi kuryerlar yetkazib berishi mumkin
                        </span>
                      </div>
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 10 }}>
                        {TRANSPORT_TYPES.map((t) => {
                          const isSelected = storeTransportTypes.includes(t);
                          return (
                            <button
                              key={t}
                              type="button"
                              onClick={() => {
                                if (isSelected) {
                                  if (storeTransportTypes.length > 1) {
                                    setStoreTransportTypes(storeTransportTypes.filter(x => x !== t));
                                  } else {
                                    toast.error("Kamida 1 ta transport turi tanlanishi kerak!");
                                  }
                                } else {
                                  setStoreTransportTypes([...storeTransportTypes, t]);
                                }
                              }}
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: 6,
                                padding: '8px 14px',
                                borderRadius: 10,
                                fontSize: 13,
                                fontWeight: 700,
                                cursor: 'pointer',
                                transition: 'all 0.15s ease',
                                background: isSelected ? 'rgba(14, 165, 233, 0.2)' : 'rgba(30, 41, 59, 0.7)',
                                color: isSelected ? '#38bdf8' : '#94a3b8',
                                border: isSelected ? '1.5px solid #0ea5e9' : '1px solid #334155',
                                boxShadow: isSelected ? '0 0 10px rgba(14, 165, 233, 0.25)' : 'none'
                              }}
                            >
                              <span>{getTransportIcon(t)}</span>
                              <span>{t}</span>
                              {isSelected && <span style={{ fontSize: 11, color: '#38bdf8' }}>✓</span>}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* 17. Do'konni Majburlab Yopish */}
                    <div className="form-group" style={{
                      gridColumn: '1 / -1',
                      background: storeIsForceClosed ? 'rgba(239, 68, 68, 0.08)' : '#0f172a',
                      border: storeIsForceClosed ? '1.5px solid #ef4444' : '1px solid #334155',
                      padding: 16,
                      borderRadius: 12
                    }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8, flexWrap: 'wrap', gap: 6 }}>
                        <label className="form-label" style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 700, fontSize: 14, margin: 0, color: storeIsForceClosed ? '#f87171' : '#f8fafc' }}>
                          <span>🚫 17. Do'konni Majburlab Yopish</span>
                        </label>
                        <span style={{
                          fontSize: 11,
                          fontWeight: 800,
                          padding: '2px 8px',
                          borderRadius: 6,
                          background: storeIsForceClosed ? 'rgba(239, 68, 68, 0.25)' : 'rgba(34, 197, 94, 0.2)',
                          color: storeIsForceClosed ? '#fca5a5' : '#4ade80',
                          border: storeIsForceClosed ? '1px solid #ef4444' : '1px solid #22c55e'
                        }}>
                          {storeIsForceClosed ? '🚫 MAJBURLAB YOPILGAN' : '🟢 OCHIQ VA FAOL'}
                        </span>
                      </div>

                      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, marginTop: 8 }}>
                        <button
                          type="button"
                          onClick={() => setStoreIsForceClosed(true)}
                          style={{
                            height: 40,
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            gap: 8,
                            borderRadius: 8,
                            background: storeIsForceClosed ? '#ef4444' : 'rgba(239, 68, 68, 0.1)',
                            border: storeIsForceClosed ? '2px solid #ef4444' : '1px solid #475569',
                            color: storeIsForceClosed ? '#ffffff' : '#fca5a5',
                            fontWeight: 800,
                            fontSize: 13,
                            cursor: 'pointer',
                            boxShadow: storeIsForceClosed ? '0 0 12px rgba(239, 68, 68, 0.5)' : 'none',
                            transition: 'all 0.15s ease'
                          }}
                        >
                          <span>🚫 Majburlab yopish</span>
                          {storeIsForceClosed && <span>✓</span>}
                        </button>

                        <button
                          type="button"
                          onClick={() => setStoreIsForceClosed(false)}
                          style={{
                            height: 40,
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            gap: 8,
                            borderRadius: 8,
                            background: !storeIsForceClosed ? '#22c55e' : 'rgba(34, 197, 94, 0.1)',
                            border: !storeIsForceClosed ? '2px solid #22c55e' : '1px solid #475569',
                            color: !storeIsForceClosed ? '#ffffff' : '#86efac',
                            fontWeight: 800,
                            fontSize: 13,
                            cursor: 'pointer',
                            boxShadow: !storeIsForceClosed ? '0 0 12px rgba(34, 197, 94, 0.5)' : 'none',
                            transition: 'all 0.15s ease'
                          }}
                        >
                          <span>🟢 Ochish</span>
                          {!storeIsForceClosed && <span>✓</span>}
                        </button>
                      </div>
                      <div style={{ fontSize: 11, color: '#94a3b8', marginTop: 6 }}>
                        Agar do'kon majburlab yopilsa tizimdan o'chib ketmaydi, faqat mijozlarga nologin/login sahifalarida ko'rinmay qoladi.
                      </div>
                    </div>

                    {/* 18. Ish vaqti (Eng oxirgi parametr) */}
                    <div className="form-group" style={{ gridColumn: '1 / -1', background: '#0f172a', border: '1px solid #334155', padding: 16, borderRadius: 12 }}>
                      <label className="form-label" style={{ fontWeight: 700, fontSize: 14, color: '#38bdf8', marginBottom: 6, display: 'block' }}>
                        ⏰ 18. Ish vaqti (masalan: 08:00 - 23:00 / 24/7)
                      </label>
                      <input
                        type="text"
                        className="form-input"
                        placeholder="08:00 - 23:00"
                        value={storeHours}
                        onChange={e => setStoreHours(e.target.value)}
                        onBlur={() => { if (storeHours.trim()) setStoreHours(formatHoursString(storeHours)); }}
                        style={{ background: '#1e293b', color: '#fff' }}
                      />
                      <div style={{ fontSize: 11, color: '#94a3b8', marginTop: 4 }}>
                        Do'konning kunlik ish grafigi (Mijozlarga ochiq/yopiqligini ko'rsatadi).
                      </div>
                    </div>
                  </div>

                  <div style={{ display: 'flex', gap: 12, marginTop: 12 }}>
                    <button type="submit" className={`btn btn-primary ${addingStore ? 'btn-loading' : ''}`} disabled={addingStore} style={{ background: '#0ea5e9', borderColor: '#0ea5e9' }}>
                      {addingStore ? <span className="spinner"/> : <Save size={16}/>}
                      {addingStore ? 'Saqlanmoqda...' : 'Do\'konni Saqlash'}
                    </button>
                    <button type="button" className="btn btn-ghost" onClick={resetStoreForm}>
                      Bekor qilish
                    </button>
                  </div>
                </form>
              </div>
            )}

            <div className="admin-card">
              <h3 className="admin-card-title"><Store size={18}/> Do'konlar ro'yxati ({stores.length})</h3>
              {stores.length === 0 ? (
                <div className="empty-state" style={{ padding: '40px 20px' }}>
                  <div className="empty-state-icon">🏪</div>
                  <div className="empty-state-title">Do'konlar yo'q</div>
                  <div className="empty-state-text">Mahsulot olinadigan joy qo'shing</div>
                </div>
              ) : (
                <div style={{ overflowX: 'auto' }}>
                  <table className="admin-table">
                    <thead>
                      <tr>
                        <th>#</th>
                        <th>Tartib</th>
                        <th>Nomi</th>
                        <th>Transport</th>
                        <th>Egasi</th>
                        <th>Tel</th>
                        <th>Kodi</th>
                        <th>ID Diapazon</th>
                        <th>List Nomi</th>
                      </tr>
                    </thead>
                    <tbody>
                      {stores.map((s, i) => {
                        const storePendingCount = pendingPriceProducts.filter(p => p.storeId === s.id || (s.kodi && String(p.storeId) === String(s.kodi))).length;
                        return (
                        <tr
                          key={s.id || i}
                          id={`store-row-${s.id || i}`}
                          onClick={() => {
                            setSelectedStoreModal(s);
                            setShowStoreModal(true);
                          }}
                          style={{
                            cursor: 'pointer',
                            background: storePendingCount > 0 ? 'rgba(239, 68, 68, 0.08)' : s.isForceClosed ? 'rgba(239, 68, 68, 0.04)' : undefined,
                            borderLeft: storePendingCount > 0 ? '4px solid #ef4444' : s.isForceClosed ? '4px solid #f87171' : undefined,
                            opacity: s.isForceClosed ? 0.9 : 1
                          }}
                          title="Do'kon ma'lumotlarini ko'rish uchun bosing"
                        >
                          <td style={{ color: 'var(--text-muted)', fontSize: 13 }}>{i + 1}</td>
                          <td>
                            <span style={{
                              display: 'inline-block',
                              padding: '2px 8px',
                              borderRadius: 6,
                              background: 'rgba(56, 189, 248, 0.15)',
                              color: '#38bdf8',
                              fontWeight: 800,
                              fontSize: 12,
                              border: '1px solid rgba(56, 189, 248, 0.3)'
                            }}>
                              #{s.sortOrder !== undefined ? s.sortOrder : i + 1}
                            </span>
                          </td>
                          <td style={{ fontWeight: 700, color: '#f8fafc' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                              <span>🏪 {s.name}</span>
                              {s.isForceClosed && (
                                <span
                                  style={{
                                    background: 'rgba(239, 68, 68, 0.2)',
                                    color: '#f87171',
                                    border: '1px solid #ef4444',
                                    borderRadius: 6,
                                    padding: '2px 7px',
                                    fontSize: 11,
                                    fontWeight: 800,
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: 4
                                  }}
                                  title="Do'kon majburlab yopilgan (Mijozlarga ko'rinmaydi)"
                                >
                                  🚫 Yopilgan
                                </span>
                              )}
                              {storePendingCount > 0 && (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setSelectedProductStoreFilter(s.id!);
                                    setShowOnlyPendingPrice(true);
                                    setActiveTab('products');
                                  }}
                                  style={{
                                    background: '#ef4444',
                                    color: '#ffffff',
                                    border: 'none',
                                    borderRadius: 6,
                                    padding: '2px 8px',
                                    fontSize: 11,
                                    fontWeight: 900,
                                    cursor: 'pointer',
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: 4,
                                    boxShadow: '0 0 10px rgba(239, 68, 68, 0.7)'
                                  }}
                                  title="Ushbu do'konning narx so'rovlarini ko'rish"
                                >
                                  <span>🔴</span>
                                  <span>{storePendingCount} ta narx so'rovi</span>
                                </button>
                              )}
                            </div>
                          </td>
                          <td>
                            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, maxWidth: 180 }}>
                              {(s.transportTypes && s.transportTypes.length > 0 ? s.transportTypes : ['Velo', 'Skuter', 'Moto', 'Avto']).map((t, idx) => (
                                <span
                                  key={idx}
                                  style={{
                                    fontSize: 11,
                                    fontWeight: 700,
                                    padding: '2px 6px',
                                    borderRadius: 6,
                                    background: 'rgba(14, 165, 233, 0.12)',
                                    color: '#38bdf8',
                                    border: '1px solid rgba(14, 165, 233, 0.25)',
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: 3
                                  }}
                                >
                                  {getTransportIcon(t as TransportType)} {t}
                                </span>
                              ))}
                            </div>
                          </td>
                          <td style={{ fontSize: 13, color: '#e2e8f0' }}>
                            {s.owner || '—'}
                          </td>
                          <td style={{ fontSize: 13, color: '#38bdf8', fontFamily: 'monospace' }}>
                            {s.phone || '—'}
                          </td>
                          <td style={{ fontSize: 13, color: '#f59e0b', fontWeight: 700, fontFamily: 'monospace' }}>
                            {s.kodi || '—'}
                          </td>
                          <td style={{ fontSize: 12, fontFamily: 'monospace', color: '#10b981' }}>
                            {(s.idStart || s.idStop) ? `${s.idStart || '00000'} - ${s.idStop || '00000'}` : '—'}
                          </td>
                          <td style={{ fontSize: 13, color: '#a855f7', fontWeight: 600 }}>
                            {s.listName || '—'}
                          </td>
                        </tr>
                      );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}

        {/* ===== MOLIYA VA STANDART TARIFLAR ===== */}
        {activeTab === 'delivery' && (
          <div>
            <div className="admin-header">
              <div>
                <h1 className="admin-header-title" style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <Wallet size={28} color="#0ea5e9" /> Moliya
                </h1>
                <p className="admin-header-subtitle">
                  Tizim standart tariflari, min-max chegaralar hamda do'konlar yetkazish narxlari va komissiya foizlari boshqaruvi
                </p>
              </div>
            </div>

            {/* ===== MIJOZLARGA RUXSAT ETILGAN NAQD PUL LIMITI BLOKI ===== */}
            <div className="admin-card" style={{ background: '#0f172a', border: '1px solid #334155', borderRadius: 16, padding: '20px', marginBottom: 20 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 14, marginBottom: 16 }}>
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    <div style={{ background: 'rgba(34, 197, 94, 0.15)', color: '#22c55e', padding: '8px 10px', borderRadius: 10, display: 'flex', alignItems: 'center' }}>
                      <Coins size={22} />
                    </div>
                    <div>
                      <h3 style={{ fontSize: 17, fontWeight: 800, color: '#f8fafc', margin: 0 }}>
                        Mijozlarga ruxsat etilgan naqd pul limiti
                      </h3>
                      <p style={{ margin: '3px 0 0', fontSize: 13, color: '#94a3b8' }}>
                        Mijozlar faqat belgilangan limit va undan kam miqdorda naqd pul shaklida buyurtma bera oladi.
                      </p>
                    </div>
                  </div>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    onClick={() => {
                      playOrderNotificationSound(3.5);
                      toast.success("🔊 Ovozli bildirishnoma signali muvaffaqiyatli chalindi!");
                    }}
                    style={{
                      background: 'rgba(56, 189, 248, 0.12)',
                      border: '1px solid rgba(56, 189, 248, 0.35)',
                      color: '#38bdf8',
                      borderRadius: 10,
                      padding: '8px 14px',
                      fontSize: 13,
                      fontWeight: 700,
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      gap: 6
                    }}
                    title="Yangi buyurtma kelganda chalinadigan ovozli bildirishnomani test qilish"
                  >
                    🔊 Ovozni test qilish
                  </button>

                  <div style={{
                    padding: '6px 14px',
                    borderRadius: 10,
                    fontWeight: 800,
                    fontSize: 14,
                    background: (settingCashLimit === '-' || settingCashLimit === '' || settingCashLimit === 'Cheksiz')
                      ? 'rgba(34, 197, 94, 0.15)'
                      : 'rgba(234, 179, 8, 0.15)',
                    color: (settingCashLimit === '-' || settingCashLimit === '' || settingCashLimit === 'Cheksiz')
                      ? '#22c55e'
                      : '#eab308',
                    border: (settingCashLimit === '-' || settingCashLimit === '' || settingCashLimit === 'Cheksiz')
                      ? '1px solid rgba(34, 197, 94, 0.3)'
                      : '1px solid rgba(234, 179, 8, 0.3)'
                  }}>
                    {(settingCashLimit === '-' || settingCashLimit === '' || settingCashLimit === 'Cheksiz')
                      ? '🟢 Cheksiz (-)'
                      : `⚡ ${Number(settingCashLimit).toLocaleString('ru-RU')} so'm`}
                  </div>
                </div>
              </div>

              {/* Limit input and preset quick buttons */}
              <div style={{ background: '#1e293b', padding: '16px', borderRadius: 12, display: 'flex', flexDirection: 'column', gap: 12 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                  <div style={{ flex: 1, minWidth: 220, position: 'relative' }}>
                    <input
                      type="text"
                      className="form-input"
                      placeholder="Masalan: 500000 yoki - (cheksiz)"
                      value={quickCashLimit}
                      onChange={e => setQuickCashLimit(e.target.value)}
                      style={{
                        height: 44,
                        background: '#0f172a',
                        borderColor: '#334155',
                        color: '#f8fafc',
                        fontWeight: 800,
                        fontSize: 15
                      }}
                    />
                  </div>

                  <button
                    type="button"
                    onClick={() => handleSaveQuickCashLimit()}
                    disabled={savingCashLimit}
                    className="btn btn-primary"
                    style={{
                      height: 44,
                      padding: '0 20px',
                      background: '#0ea5e9',
                      borderColor: '#0ea5e9',
                      fontWeight: 800,
                      fontSize: 14,
                      display: 'flex',
                      alignItems: 'center',
                      gap: 6
                    }}
                  >
                    {savingCashLimit ? <span className="spinner" /> : <Save size={16} />}
                    {savingCashLimit ? 'Saqlanmoqda...' : 'Limitni Saqlash'}
                  </button>
                </div>

                {/* Quick Presets */}
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                  <span style={{ fontSize: 12, color: '#94a3b8', fontWeight: 600 }}>Tezkor tanlov:</span>
                  {[
                    { label: '300 000', val: '300000' },
                    { label: '500 000', val: '500000' },
                    { label: '1 000 000', val: '1000000' },
                    { label: '2 000 000', val: '2000000' },
                    { label: 'Cheksiz (-)', val: '-' }
                  ].map((p, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => {
                        setQuickCashLimit(p.val);
                        handleSaveQuickCashLimit(p.val);
                      }}
                      style={{
                        background: quickCashLimit === p.val ? 'rgba(14, 165, 233, 0.25)' : 'rgba(255, 255, 255, 0.06)',
                        border: quickCashLimit === p.val ? '1px solid #0ea5e9' : '1px solid #334155',
                        color: quickCashLimit === p.val ? '#38bdf8' : '#e2e8f0',
                        padding: '5px 12px',
                        borderRadius: 8,
                        fontSize: 12,
                        fontWeight: 700,
                        cursor: 'pointer',
                        transition: 'all 0.15s ease'
                      }}
                    >
                      {p.label}
                    </button>
                  ))}
                </div>

                <div style={{ fontSize: 12, color: '#94a3b8', lineHeight: 1.5, borderTop: '1px solid rgba(255,255,255,0.08)', paddingTop: 10 }}>
                  💡 <strong>Izoh:</strong> Agar admin limitni masalan <code>500 000</code> so'm qilib qo'ysa, mijozlar faqat 500 000 so'm va undan kam summada naqd to'lov qila oladi. Agar buyurtma summasi 500 000 so'mdan oshsa, mijozda Naqd pul tugmasi oq-qora rangga o'tib bloklanadi va <em>"Naqd shaklda buyurtma berish limiti hozirgi vaqtda 500 000 so'm"</em> deb ogohlantirish ko'rsatiladi. Agar limitga <code>-</code> belgisi qo'yilsa, istalgan summaga naqd pulda ruxsat beriladi.
                </div>
              </div>
            </div>

            {/* 2. STANDART YETKAZISH, DO'KON FOIZI VA KURYER FOIZI BLOKLARI */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: 20, marginBottom: 24 }}>
              {/* Standart Yetkazib Berish Narxi */}
              <div className="admin-card" style={{ background: '#0f172a', border: '1px solid #1e293b' }}>
                <h3 className="admin-card-title" style={{ color: '#38bdf8', marginBottom: 16, display: 'flex', alignItems: 'center', gap: 8 }}>
                  <Truck size={20} /> Standart Yetkazib Berish Narxi
                </h3>

                <form onSubmit={async (e) => {
                  e.preventDefault();
                  setSavingSettings(true);
                  try {
                    const parsedFee = settingDeliveryFee === '' ? 0 : Math.max(0, parseInt(settingDeliveryFee, 10));
                    const parsedCommission = settingDefaultCommission === '' ? 10 : Math.max(0, Math.min(100, parseFloat(settingDefaultCommission)));
                    const parsedCourierCommission = settingCourierCommission === '' ? 0 : Math.max(0, Math.min(100, parseFloat(settingCourierCommission)));
                    await updateAdminSettings({
                      username: settingUsername.trim() || 'admin',
                      password: settingPassword.trim() || 'admin',
                      phone: settingPhone.trim(),
                      name: settingName.trim(),
                      deletePin: settingDeletePin.trim() || settingPassword.trim(),
                      deliveryFee: parsedFee,
                      defaultStoreCommission: parsedCommission,
                      defaultCourierCommission: parsedCourierCommission,
                      allowCash: settingAllowCash,
                      allowCard: settingAllowCard,
                    });
                    toast.success('Standart yetkazib berish narxi muvaffaqiyatli saqlandi! ✅');
                    await loadAdminSettingsData();
                  } catch (err) {
                    console.error(err);
                    toast.error('Yetkazib berish narxini saqlashda xatolik yuz berdi');
                  } finally {
                    setSavingSettings(false);
                  }
                }}>
                  <div className="form-group" style={{ marginBottom: 16 }}>
                    <label className="form-label" style={{ color: '#e2e8f0', fontWeight: 600, display: 'flex', justifyContent: 'space-between' }}>
                      <span>🚴 Standart yetkazish narxi (so'm) *</span>
                      <span style={{ color: '#38bdf8', fontWeight: 700, fontFamily: 'monospace' }}>
                        {(parseInt(settingDeliveryFee || '0', 10)).toLocaleString('ru-RU')} so'm
                      </span>
                    </label>
                    <input
                      type="text"
                      inputMode="numeric"
                      className="form-input"
                      placeholder="15000"
                      value={settingDeliveryFee}
                      onChange={e => {
                        const clean = e.target.value.replace(/\D/g, '');
                        setSettingDeliveryFee(clean);
                      }}
                      style={{ background: '#1e293b', borderColor: '#334155', color: '#f8fafc', fontWeight: 700, fontSize: 16 }}
                      required
                    />
                    <div style={{ fontSize: 12, color: '#94a3b8', marginTop: 6 }}>
                      Ushbu standart narx barcha standart rejimdagi (STD) do'konlar uchun amal qiladi va parallel o'zgaradi.
                    </div>
                  </div>

                  <button
                    type="submit"
                    className={`btn btn-primary ${savingSettings ? 'btn-loading' : ''}`}
                    disabled={savingSettings}
                    style={{ padding: '10px 20px', background: '#0ea5e9', borderColor: '#0ea5e9', fontWeight: 700 }}
                  >
                    {savingSettings ? <span className="spinner" /> : <Save size={16} />}
                    {savingSettings ? 'Saqlanmoqda...' : 'Standart Narxni Saqlash'}
                  </button>
                </form>
              </div>

              {/* Standart Do'kon Foizi */}
              <div className="admin-card" style={{ background: '#0f172a', border: '1px solid #1e293b' }}>
                <h3 className="admin-card-title" style={{ color: '#f59e0b', marginBottom: 16, display: 'flex', alignItems: 'center', gap: 8 }}>
                  <Percent size={20} /> Standart Do'kon Foizi (%)
                </h3>

                <form onSubmit={async (e) => {
                  e.preventDefault();
                  setSavingSettings(true);
                  try {
                    const parsedFee = settingDeliveryFee === '' ? 0 : Math.max(0, parseInt(settingDeliveryFee, 10));
                    const parsedCommission = settingDefaultCommission === '' ? 10 : Math.max(0, Math.min(100, parseFloat(settingDefaultCommission)));
                    const parsedCourierCommission = settingCourierCommission === '' ? 0 : Math.max(0, Math.min(100, parseFloat(settingCourierCommission)));
                    await updateAdminSettings({
                      username: settingUsername.trim() || 'admin',
                      password: settingPassword.trim() || 'admin',
                      phone: settingPhone.trim(),
                      name: settingName.trim(),
                      deletePin: settingDeletePin.trim() || settingPassword.trim(),
                      deliveryFee: parsedFee,
                      defaultStoreCommission: parsedCommission,
                      defaultCourierCommission: parsedCourierCommission,
                      allowCash: settingAllowCash,
                      allowCard: settingAllowCard,
                    });
                    toast.success('Standart do\'kon foizi muvaffaqiyatli saqlandi! ✅');
                    await loadAdminSettingsData();
                  } catch (err) {
                    console.error(err);
                    toast.error('Do\'kon foizini saqlashda xatolik yuz berdi');
                  } finally {
                    setSavingSettings(false);
                  }
                }}>
                  <div className="form-group" style={{ marginBottom: 16 }}>
                    <label className="form-label" style={{ color: '#e2e8f0', fontWeight: 600, display: 'flex', justifyContent: 'space-between' }}>
                      <span>🏷️ Standart do'kon komissiyasi (%) *</span>
                      <span style={{ color: '#fbbf24', fontWeight: 700, fontFamily: 'monospace' }}>
                        {settingDefaultCommission || '10'} %
                      </span>
                    </label>
                    <input
                      type="number"
                      min="0"
                      max="100"
                      step="0.1"
                      className="form-input"
                      placeholder="10"
                      value={settingDefaultCommission}
                      onChange={e => setSettingDefaultCommission(e.target.value)}
                      style={{ background: '#1e293b', borderColor: '#334155', color: '#f8fafc', fontWeight: 700, fontSize: 16 }}
                      required
                    />
                    <div style={{ fontSize: 12, color: '#94a3b8', marginTop: 6 }}>
                      Ushbu standart foiz barcha standart stavkadagi (STD) do'konlardan olinadigan komissiyani belgilaydi.
                    </div>
                  </div>

                  <button
                    type="submit"
                    className={`btn btn-primary ${savingSettings ? 'btn-loading' : ''}`}
                    disabled={savingSettings}
                    style={{ padding: '10px 20px', background: '#f59e0b', borderColor: '#f59e0b', fontWeight: 700, color: '#000' }}
                  >
                    {savingSettings ? <span className="spinner" /> : <Save size={16} />}
                    {savingSettings ? 'Saqlanmoqda...' : 'Standart Foizni Saqlash'}
                  </button>
                </form>
              </div>

              {/* Kuryerdan Foiz */}
              <div className="admin-card" style={{ background: '#0f172a', border: '1px solid #1e293b' }}>
                <h3 className="admin-card-title" style={{ color: '#a855f7', marginBottom: 16, display: 'flex', alignItems: 'center', gap: 8 }}>
                  <Percent size={20} /> Kuryerdan Foiz (%)
                </h3>

                <form onSubmit={async (e) => {
                  e.preventDefault();
                  setSavingSettings(true);
                  try {
                    const parsedFee = settingDeliveryFee === '' ? 0 : Math.max(0, parseInt(settingDeliveryFee, 10));
                    const parsedCommission = settingDefaultCommission === '' ? 10 : Math.max(0, Math.min(100, parseFloat(settingDefaultCommission)));
                    const parsedCourierCommission = settingCourierCommission === '' ? 0 : Math.max(0, Math.min(100, parseFloat(settingCourierCommission)));
                    await updateAdminSettings({
                      username: settingUsername.trim() || 'admin',
                      password: settingPassword.trim() || 'admin',
                      phone: settingPhone.trim(),
                      name: settingName.trim(),
                      deletePin: settingDeletePin.trim() || settingPassword.trim(),
                      deliveryFee: parsedFee,
                      defaultStoreCommission: parsedCommission,
                      defaultCourierCommission: parsedCourierCommission,
                      allowCash: settingAllowCash,
                      allowCard: settingAllowCard,
                    });
                    toast.success('Kuryer komissiya foizi muvaffaqiyatli saqlandi! ✅');
                    await loadAdminSettingsData();
                  } catch (err) {
                    console.error(err);
                    toast.error('Kuryer foizini saqlashda xatolik yuz berdi');
                  } finally {
                    setSavingSettings(false);
                  }
                }}>
                  <div className="form-group" style={{ marginBottom: 16 }}>
                    <label className="form-label" style={{ color: '#e2e8f0', fontWeight: 600, display: 'flex', justifyContent: 'space-between' }}>
                      <span>🚴 Kuryer komissiyasi (%) *</span>
                      <span style={{ color: '#c084fc', fontWeight: 700, fontFamily: 'monospace' }}>
                        {settingCourierCommission || '0'} %
                      </span>
                    </label>
                    <input
                      type="number"
                      min="0"
                      max="100"
                      step="0.1"
                      className="form-input"
                      placeholder="0"
                      value={settingCourierCommission}
                      onChange={e => setSettingCourierCommission(e.target.value)}
                      style={{ background: '#1e293b', borderColor: '#334155', color: '#f8fafc', fontWeight: 700, fontSize: 16 }}
                      required
                    />
                    <div style={{ fontSize: 12, color: '#94a3b8', marginTop: 6 }}>
                      Kuryer yetkazish haqqidan olinadigan komissiya (hozircha 0%, lekin keyinchalik o'zgartirish mumkin).
                    </div>
                  </div>

                  <button
                    type="submit"
                    className={`btn btn-primary ${savingSettings ? 'btn-loading' : ''}`}
                    disabled={savingSettings}
                    style={{ padding: '10px 20px', background: '#a855f7', borderColor: '#a855f7', fontWeight: 700, color: '#fff' }}
                  >
                    {savingSettings ? <span className="spinner" /> : <Save size={16} />}
                    {savingSettings ? 'Saqlanmoqda...' : 'Kuryer Foizini Saqlash'}
                  </button>
                </form>
              </div>

              {/* Standart Min Summa */}
              <div className="admin-card" style={{ background: '#0f172a', border: '1px solid #1e293b' }}>
                <h3 className="admin-card-title" style={{ color: '#34d399', marginBottom: 16, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                  <span>📉 Standart Min Summa (so'm)</span>
                  <button
                    type="button"
                    onClick={() => setSettingMinOrderAmount('-')}
                    style={{
                      background: settingMinOrderAmount === '-' ? 'rgba(16, 185, 129, 0.2)' : 'rgba(255,255,255,0.05)',
                      border: '1px solid rgba(16, 185, 129, 0.35)',
                      color: settingMinOrderAmount === '-' ? '#34d399' : '#94a3b8',
                      padding: '2px 8px',
                      borderRadius: 6,
                      fontSize: 11,
                      fontWeight: 700,
                      cursor: 'pointer'
                    }}
                    title="Cheklovni olib tashlash"
                  >
                    Cheklovsiz (-)
                  </button>
                </h3>

                <form onSubmit={async (e) => {
                  e.preventDefault();
                  const cleanMin = settingMinOrderAmount.trim();
                  const parsedMinRaw = cleanMin === '' || cleanMin === '-' ? null : Math.max(0, parseInt(cleanMin.replace(/\D/g, ''), 10) || 0);
                  const parsedMin = parsedMinRaw !== null && parsedMinRaw > 0 ? parsedMinRaw : null;

                  const cleanMax = settingMaxOrderAmount.trim();
                  const parsedMaxRaw = cleanMax === '' || cleanMax === '-' ? null : Math.max(0, parseInt(cleanMax.replace(/\D/g, ''), 10) || 0);
                  const parsedMax = parsedMaxRaw !== null && parsedMaxRaw > 0 ? parsedMaxRaw : null;

                  if (parsedMin !== null && parsedMax !== null && parsedMin > parsedMax) {
                    toast.error("Standart Min summa Standart Max summadan katta bo'lishi mumkin emas!");
                    return;
                  }

                  setSavingSettings(true);
                  try {
                    await updateAdminSettings({ standardMinOrderAmount: parsedMin });
                    setSettingMinOrderAmount(parsedMin ? String(parsedMin) : '-');
                    toast.success(`Standart min summa saqlandi: ${parsedMin ? `${parsedMin.toLocaleString('ru-RU')} so'm` : 'Cheklovsiz (-)'} ✅`);
                    await loadAdminSettingsData();
                  } catch (err) {
                    console.error(err);
                    toast.error('Standart min summani saqlashda xatolik yuz berdi');
                  } finally {
                    setSavingSettings(false);
                  }
                }}>
                  <div className="form-group" style={{ marginBottom: 16 }}>
                    <label className="form-label" style={{ color: '#e2e8f0', fontWeight: 600, display: 'flex', justifyContent: 'space-between' }}>
                      <span>📉 Standart eng kam summa</span>
                      <span style={{ color: '#34d399', fontWeight: 700, fontFamily: 'monospace' }}>
                        {settingMinOrderAmount && settingMinOrderAmount !== '-' && Number(settingMinOrderAmount) > 0
                          ? `${Number(settingMinOrderAmount).toLocaleString('ru-RU')} so'm`
                          : 'Cheklovsiz (-)'}
                      </span>
                    </label>
                    <input
                      type="text"
                      inputMode="numeric"
                      className="form-input"
                      placeholder="Masalan: 30000 yoki -"
                      value={settingMinOrderAmount}
                      onChange={e => {
                        const val = e.target.value.trim();
                        if (val === '-' || val === '') {
                          setSettingMinOrderAmount(val);
                        } else {
                          setSettingMinOrderAmount(val.replace(/\D/g, ''));
                        }
                      }}
                      style={{ background: '#1e293b', borderColor: '#334155', color: '#34d399', fontWeight: 700, fontSize: 16 }}
                    />
                    <div style={{ fontSize: 12, color: '#94a3b8', marginTop: 6 }}>
                      Standart (STD) rejimdagi do'konlar uchun eng kam xarid summasi. Individual min summali do'konlar o'z qiymatida qoladi.
                    </div>
                  </div>

                  <button
                    type="submit"
                    className={`btn btn-primary ${savingSettings ? 'btn-loading' : ''}`}
                    disabled={savingSettings}
                    style={{ padding: '10px 20px', background: '#10b981', borderColor: '#10b981', fontWeight: 700, color: '#fff' }}
                  >
                    {savingSettings ? <span className="spinner" /> : <Save size={16} />}
                    {savingSettings ? 'Saqlanmoqda...' : 'Standart Min Saqlash'}
                  </button>
                </form>
              </div>

              {/* Standart Max Summa */}
              <div className="admin-card" style={{ background: '#0f172a', border: '1px solid #1e293b' }}>
                <h3 className="admin-card-title" style={{ color: '#fb923c', marginBottom: 16, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                  <span>📈 Standart Max Summa (so'm)</span>
                  <button
                    type="button"
                    onClick={() => setSettingMaxOrderAmount('-')}
                    style={{
                      background: settingMaxOrderAmount === '-' ? 'rgba(249, 115, 22, 0.2)' : 'rgba(255,255,255,0.05)',
                      border: '1px solid rgba(249, 115, 22, 0.35)',
                      color: settingMaxOrderAmount === '-' ? '#fb923c' : '#94a3b8',
                      padding: '2px 8px',
                      borderRadius: 6,
                      fontSize: 11,
                      fontWeight: 700,
                      cursor: 'pointer'
                    }}
                    title="Cheklovni olib tashlash"
                  >
                    Cheklovsiz (-)
                  </button>
                </h3>

                <form onSubmit={async (e) => {
                  e.preventDefault();
                  const cleanMin = settingMinOrderAmount.trim();
                  const parsedMinRaw = cleanMin === '' || cleanMin === '-' ? null : Math.max(0, parseInt(cleanMin.replace(/\D/g, ''), 10) || 0);
                  const parsedMin = parsedMinRaw !== null && parsedMinRaw > 0 ? parsedMinRaw : null;

                  const cleanMax = settingMaxOrderAmount.trim();
                  const parsedMaxRaw = cleanMax === '' || cleanMax === '-' ? null : Math.max(0, parseInt(cleanMax.replace(/\D/g, ''), 10) || 0);
                  const parsedMax = parsedMaxRaw !== null && parsedMaxRaw > 0 ? parsedMaxRaw : null;

                  if (parsedMin !== null && parsedMax !== null && parsedMin > parsedMax) {
                    toast.error("Standart Max summa Standart Min summadan kichik bo'lishi mumkin emas!");
                    return;
                  }

                  setSavingSettings(true);
                  try {
                    await updateAdminSettings({ standardMaxOrderAmount: parsedMax });
                    setSettingMaxOrderAmount(parsedMax ? String(parsedMax) : '-');
                    toast.success(`Standart max summa saqlandi: ${parsedMax ? `${parsedMax.toLocaleString('ru-RU')} so'm` : 'Cheklovsiz (-)'} ✅`);
                    await loadAdminSettingsData();
                  } catch (err) {
                    console.error(err);
                    toast.error('Standart max summani saqlashda xatolik yuz berdi');
                  } finally {
                    setSavingSettings(false);
                  }
                }}>
                  <div className="form-group" style={{ marginBottom: 16 }}>
                    <label className="form-label" style={{ color: '#e2e8f0', fontWeight: 600, display: 'flex', justifyContent: 'space-between' }}>
                      <span>📈 Standart eng yuqori summa</span>
                      <span style={{ color: '#fb923c', fontWeight: 700, fontFamily: 'monospace' }}>
                        {settingMaxOrderAmount && settingMaxOrderAmount !== '-' && Number(settingMaxOrderAmount) > 0
                          ? `${Number(settingMaxOrderAmount).toLocaleString('ru-RU')} so'm`
                          : 'Cheklovsiz (-)'}
                      </span>
                    </label>
                    <input
                      type="text"
                      inputMode="numeric"
                      className="form-input"
                      placeholder="Masalan: 3000000 yoki -"
                      value={settingMaxOrderAmount}
                      onChange={e => {
                        const val = e.target.value.trim();
                        if (val === '-' || val === '') {
                          setSettingMaxOrderAmount(val);
                        } else {
                          setSettingMaxOrderAmount(val.replace(/\D/g, ''));
                        }
                      }}
                      style={{ background: '#1e293b', borderColor: '#334155', color: '#fb923c', fontWeight: 700, fontSize: 16 }}
                    />
                    <div style={{ fontSize: 12, color: '#94a3b8', marginTop: 6 }}>
                      Standart (STD) rejimdagi do'konlar uchun eng yuqori xarid summasi. Individual max summali do'konlar o'z qiymatida qoladi.
                    </div>
                  </div>

                  <button
                    type="submit"
                    className={`btn btn-primary ${savingSettings ? 'btn-loading' : ''}`}
                    disabled={savingSettings}
                    style={{ padding: '10px 20px', background: '#f97316', borderColor: '#f97316', fontWeight: 700, color: '#fff' }}
                  >
                    {savingSettings ? <span className="spinner" /> : <Save size={16} />}
                    {savingSettings ? 'Saqlanmoqda...' : 'Standart Max Saqlash'}
                  </button>
                </form>
              </div>

              {/* Servis summasi */}
              <div className="admin-card" style={{ background: '#0f172a', border: '1px solid #1e293b' }}>
                <h3 className="admin-card-title" style={{ color: '#c084fc', marginBottom: 16, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                  <span>🛡️ Servis summasi (so'm)</span>
                  <button
                    type="button"
                    onClick={() => setSettingServiceFee('-')}
                    style={{
                      background: settingServiceFee === '-' ? 'rgba(168, 85, 247, 0.2)' : 'rgba(255,255,255,0.05)',
                      border: '1px solid rgba(168, 85, 247, 0.35)',
                      color: settingServiceFee === '-' ? '#c084fc' : '#94a3b8',
                      padding: '2px 8px',
                      borderRadius: 6,
                      fontSize: 11,
                      fontWeight: 700,
                      cursor: 'pointer'
                    }}
                    title="Servis summasini o'chirish (-)"
                  >
                    Olinmaydi (-)
                  </button>
                </h3>

                <form onSubmit={async (e) => {
                  e.preventDefault();
                  const cleanVal = settingServiceFee.trim();
                  const parsedRaw = cleanVal === '' || cleanVal === '-' ? null : Math.max(0, parseInt(cleanVal.replace(/\D/g, ''), 10) || 0);
                  const parsedServiceFee = parsedRaw !== null && parsedRaw > 0 ? parsedRaw : null;

                  setSavingSettings(true);
                  try {
                    await updateAdminSettings({ serviceFee: parsedServiceFee });
                    setSettingServiceFee(parsedServiceFee ? String(parsedServiceFee) : '-');
                    toast.success(`Servis summasi saqlandi: ${parsedServiceFee ? `${parsedServiceFee.toLocaleString('ru-RU')} so'm` : 'Olinmaydi (-)'} ✅`);
                    await loadAdminSettingsData();
                  } catch (err) {
                    console.error(err);
                    toast.error('Servis summasini saqlashda xatolik yuz berdi');
                  } finally {
                    setSavingSettings(false);
                  }
                }}>
                  <div className="form-group" style={{ marginBottom: 16 }}>
                    <label className="form-label" style={{ color: '#e2e8f0', fontWeight: 600, display: 'flex', justifyContent: 'space-between' }}>
                      <span>🛡️ Buyurtma servis summasi</span>
                      <span style={{ color: '#c084fc', fontWeight: 700, fontFamily: 'monospace' }}>
                        {settingServiceFee && settingServiceFee !== '-' && Number(settingServiceFee) > 0
                          ? `${Number(settingServiceFee).toLocaleString('ru-RU')} so'm`
                          : 'Olinmaydi (-)'}
                      </span>
                    </label>
                    <input
                      type="text"
                      inputMode="numeric"
                      className="form-input"
                      placeholder="Masalan: 1000 yoki -"
                      value={settingServiceFee}
                      onChange={e => {
                        const val = e.target.value.trim();
                        if (val === '-' || val === '') {
                          setSettingServiceFee(val);
                        } else {
                          setSettingServiceFee(val.replace(/\D/g, ''));
                        }
                      }}
                      style={{ background: '#1e293b', borderColor: '#334155', color: '#c084fc', fontWeight: 700, fontSize: 16 }}
                    />
                    <div style={{ fontSize: 12, color: '#94a3b8', marginTop: 6 }}>
                      Har bir buyurtma vaqtida jami summaga qo'shiladigan servis summasi. Agar "-" belgilansa hech qanday qo'shimcha summa olinmaydi.
                    </div>
                  </div>

                  <button
                    type="submit"
                    className={`btn btn-primary ${savingSettings ? 'btn-loading' : ''}`}
                    disabled={savingSettings}
                    style={{ padding: '10px 20px', background: '#9333ea', borderColor: '#9333ea', fontWeight: 700, color: '#fff' }}
                  >
                    {savingSettings ? <span className="spinner" /> : <Save size={16} />}
                    {savingSettings ? 'Saqlanmoqda...' : 'Servis Summasini Saqlash'}
                  </button>
                </form>
              </div>
            </div>

            {/* 3. BIR JADVALDA HAMMASINI QAYTA KO'RSATISH (Do'kon nomi, Do'kon login, Yetkazib berish narxi + STD, Do'kon Foizi + STD, Min/Max + STD, Amallar) */}
            <div className="admin-card" style={{ background: '#0f172a', border: '1px solid #1e293b' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16, flexWrap: 'wrap', gap: 10 }}>
                <h3 className="admin-card-title" style={{ color: '#f8fafc', margin: 0, display: 'flex', alignItems: 'center', gap: 8 }}>
                  <Store size={20} color="#0ea5e9" /> Do'konlar Tarif va Foizlari Jadvali ({stores.length})
                </h3>
                <div style={{ display: 'flex', gap: 12, fontSize: 12, color: '#94a3b8', flexWrap: 'wrap' }}>
                  <div>Standart Yetkazish: <strong style={{ color: '#38bdf8' }}>{(parseInt(settingDeliveryFee || '15000', 10)).toLocaleString('ru-RU')} so'm</strong></div>
                  <div>Standart Foiz: <strong style={{ color: '#fbbf24' }}>{settingDefaultCommission || '10'} %</strong></div>
                  <div>Standart Min: <strong style={{ color: '#34d399' }}>{settingMinOrderAmount !== '-' && Number(settingMinOrderAmount) > 0 ? `${Number(settingMinOrderAmount).toLocaleString('ru-RU')} so'm` : 'Cheklovsiz (-)'}</strong></div>
                  <div>Standart Max: <strong style={{ color: '#fb923c' }}>{settingMaxOrderAmount !== '-' && Number(settingMaxOrderAmount) > 0 ? `${Number(settingMaxOrderAmount).toLocaleString('ru-RU')} so'm` : 'Cheklovsiz (-)'}</strong></div>
                </div>
              </div>

              {stores.length === 0 ? (
                <div style={{ padding: 20, textAlign: 'center', color: '#94a3b8' }}>Do'konlar mavjud emas</div>
              ) : (
                <div style={{ overflowX: 'auto' }}>
                  <table className="admin-table">
                    <thead>
                      <tr>
                        <th>№</th>
                        <th>Do'kon Nomi</th>
                        <th>Yetkazib Berish Narxi</th>
                        <th>Do'kon Foizi</th>
                        <th>Min Summa</th>
                        <th>Max Summa</th>
                        <th style={{ textAlign: 'center' }}>Amallar</th>
                      </tr>
                    </thead>
                    <tbody>
                      {stores.map((s, idx) => {
                        const isStdDelivery = s.useStandardDelivery !== false;
                        const currentDeliveryFee = isStdDelivery
                          ? parseInt(settingDeliveryFee || '15000', 10)
                          : (s.deliveryFee !== undefined ? s.deliveryFee : parseInt(settingDeliveryFee || '15000', 10));

                        const isStdPercent = s.useStandardPercent !== false;
                        const currentPercent = isStdPercent
                          ? parseFloat(settingDefaultCommission || '10')
                          : (s.storeCommissionPercent !== undefined ? s.storeCommissionPercent : parseFloat(settingDefaultCommission || '10'));

                        const currentStdMinVal = settingMinOrderAmount !== '-' && Number(settingMinOrderAmount) > 0
                          ? Number(settingMinOrderAmount)
                          : null;
                        const currentStdMaxVal = settingMaxOrderAmount !== '-' && Number(settingMaxOrderAmount) > 0
                          ? Number(settingMaxOrderAmount)
                          : null;
                        const isStdMin = isStoreUsingStandardMin(s);
                        const currentMinVal = getEffectiveMinOrderAmount(s, currentStdMinVal);
                        const isStdMax = isStoreUsingStandardMax(s);
                        const currentMaxVal = getEffectiveMaxOrderAmount(s, currentStdMaxVal);

                        return (
                          <tr key={s.id || idx}>
                            <td style={{ color: '#94a3b8', width: 40 }}>{idx + 1}</td>
                            
                            {/* Do'kon nomi */}
                            <td>
                              <div style={{ fontWeight: 700, color: '#f8fafc', display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                                <span>🏪 {s.name}</span>
                                {s.isForceClosed && (
                                  <span
                                    style={{
                                      background: 'rgba(239, 68, 68, 0.2)',
                                      color: '#f87171',
                                      border: '1px solid #ef4444',
                                      borderRadius: 6,
                                      padding: '1px 6px',
                                      fontSize: 10,
                                      fontWeight: 800
                                    }}
                                    title="Do'kon majburlab yopilgan"
                                  >
                                    🚫 Yopilgan
                                  </span>
                                )}
                              </div>
                              {s.owner && <div style={{ fontSize: 11, color: '#94a3b8' }}>{s.owner}</div>}
                            </td>

                            {/* Yetkazib berish narxi */}
                            <td>
                              <span style={{ fontWeight: 800, color: isStdDelivery ? '#4ade80' : '#f8fafc', fontSize: 14 }}>
                                {currentDeliveryFee.toLocaleString('ru-RU')} so'm
                              </span>
                            </td>

                            {/* Do'kon Foizi */}
                            <td>
                              <span style={{ fontWeight: 800, color: isStdPercent ? '#4ade80' : '#f8fafc', fontSize: 14 }}>
                                {currentPercent}%
                              </span>
                            </td>

                            {/* Min Summa */}
                            <td>
                              <span style={{ fontWeight: 800, color: isStdMin ? '#4ade80' : '#f8fafc', fontSize: 13 }}>
                                {currentMinVal ? `${currentMinVal.toLocaleString('ru-RU')} so'm` : 'Cheksiz'}
                              </span>
                            </td>

                            {/* Max Summa */}
                            <td>
                              <span style={{ fontWeight: 800, color: isStdMax ? '#4ade80' : '#f8fafc', fontSize: 13 }}>
                                {currentMaxVal ? `${currentMaxVal.toLocaleString('ru-RU')} so'm` : 'Cheksiz'}
                              </span>
                            </td>

                            {/* Amallar (edit qilish mumkin) */}
                            <td style={{ textAlign: 'center' }}>
                              <button
                                type="button"
                                onClick={() => {
                                  setSelectedStoreModal(s);
                                  setShowStoreModal(true);
                                }}
                                className="btn btn-primary"
                                title="Tahrirlash"
                                aria-label="Tahrirlash"
                                style={{
                                  padding: '7px 9px',
                                  fontSize: 12,
                                  fontWeight: 700,
                                  background: '#0ea5e9',
                                  borderColor: '#0ea5e9',
                                  borderRadius: 7,
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  justifyContent: 'center',
                                  cursor: 'pointer'
                                }}
                              >
                                <Edit3 size={15} />
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}

        {/* ===== KIRIM / CHIQIM ===== */}
        {activeTab === 'kirim_chiqim' && (
          <KirimChiqimSection
            stores={stores}
            couriers={courierUsers}
            defaultCommission={parseFloat(settingDefaultCommission || '10')}
            defaultDeliveryFee={parseInt(settingDeliveryFee || '15000', 10)}
            defaultCourierCommission={parseFloat(settingCourierCommission || '0')}
            adminName={subAdminSession ? `${subAdminSession.name} (@${subAdminSession.username})` : (adminSettings?.name || adminSettings?.username || 'Admin')}
          />
        )}

        {/* ===== SERVICE SYSTEM & MAP BOUNDARY (SERVIS TIZIMI VA XARITASI) ===== */}
        {activeTab === 'service_system' && (
          <div>
            <ServiceSystemMap />
          </div>
        )}

        {/* ===== ORDERS ===== */}
        {activeTab === 'orders' && (
          <div>
            <div className="admin-header">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
                <div>
                  <h1 className="admin-header-title">Buyurtmalar</h1>
                  <p className="admin-header-subtitle">
                    {orderTimeRange === 'today' && "Bugungi buyurtmalar (Tezkor va tejamkor rejim)"}
                    {orderTimeRange === '7days' && "Oxirgi 7 kunlik buyurtmalar (Standart rejim)"}
                    {orderTimeRange === '30days' && "Oxirgi 30 kunlik buyurtmalar (Kengaytirilgan)"}
                    {orderTimeRange === 'all' && "Barcha arxiv va tarixiy buyurtmalar"}
                  </p>
                </div>
                <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
                  {/* 4 Time Filter Buttons (Firebase Read Optimization) */}
                  <div style={{ display: 'inline-flex', background: '#0b1322', padding: 3, borderRadius: 10, border: '1px solid #1e293b', gap: 4, flexWrap: 'wrap' }}>
                    <button
                      type="button"
                      className="btn btn-sm"
                      onClick={() => setOrderTimeRange('today')}
                      style={{
                        background: orderTimeRange === 'today' ? '#0ea5e9' : 'transparent',
                        color: orderTimeRange === 'today' ? '#ffffff' : '#94a3b8',
                        border: 'none',
                        borderRadius: 7,
                        fontWeight: 700,
                        fontSize: 12,
                        padding: '6px 12px',
                        display: 'flex',
                        alignItems: 'center',
                        gap: 6,
                        boxShadow: orderTimeRange === 'today' ? '0 2px 8px rgba(14,165,233,0.35)' : 'none',
                        transition: 'all 0.15s ease-in-out'
                      }}
                      title="Bugungi kun buyurtmalari (00:00 - 23:59)"
                    >
                      <Clock size={13} />
                      Bugun
                    </button>

                    <button
                      type="button"
                      className="btn btn-sm"
                      onClick={() => setOrderTimeRange('7days')}
                      style={{
                        background: orderTimeRange === '7days' ? '#0ea5e9' : 'transparent',
                        color: orderTimeRange === '7days' ? '#ffffff' : '#94a3b8',
                        border: 'none',
                        borderRadius: 7,
                        fontWeight: 700,
                        fontSize: 12,
                        padding: '6px 12px',
                        display: 'flex',
                        alignItems: 'center',
                        gap: 6,
                        boxShadow: orderTimeRange === '7days' ? '0 2px 8px rgba(14,165,233,0.35)' : 'none',
                        transition: 'all 0.15s ease-in-out'
                      }}
                      title="Oxirgi 7 kunlik buyurtmalar"
                    >
                      <Calendar size={13} />
                      Oxirgi 7 kunlik
                    </button>

                    <button
                      type="button"
                      className="btn btn-sm"
                      onClick={() => setOrderTimeRange('30days')}
                      style={{
                        background: orderTimeRange === '30days' ? '#0ea5e9' : 'transparent',
                        color: orderTimeRange === '30days' ? '#ffffff' : '#94a3b8',
                        border: 'none',
                        borderRadius: 7,
                        fontWeight: 700,
                        fontSize: 12,
                        padding: '6px 12px',
                        display: 'flex',
                        alignItems: 'center',
                        gap: 6,
                        boxShadow: orderTimeRange === '30days' ? '0 2px 8px rgba(14,165,233,0.35)' : 'none',
                        transition: 'all 0.15s ease-in-out'
                      }}
                      title="Oxirgi 30 kunlik buyurtmalar"
                    >
                      <CalendarDays size={13} />
                      Oxirgi 30 kunlik
                    </button>

                    <button
                      type="button"
                      className="btn btn-sm"
                      onClick={() => setOrderTimeRange('all')}
                      style={{
                        background: orderTimeRange === 'all' ? '#0ea5e9' : 'transparent',
                        color: orderTimeRange === 'all' ? '#ffffff' : '#94a3b8',
                        border: 'none',
                        borderRadius: 7,
                        fontWeight: 700,
                        fontSize: 12,
                        padding: '6px 12px',
                        display: 'flex',
                        alignItems: 'center',
                        gap: 6,
                        boxShadow: orderTimeRange === 'all' ? '0 2px 8px rgba(14,165,233,0.35)' : 'none',
                        transition: 'all 0.15s ease-in-out'
                      }}
                      title="Barcha arxiv va tarixiy buyurtmalar"
                    >
                      <Archive size={13} />
                      Barchasi
                    </button>
                  </div>

                  <button className="btn btn-outline btn-sm" onClick={loadOrders} style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <RefreshCw size={14} className={ordersLoading ? 'animate-spin' : ''} /> Yangilash
                  </button>
                </div>
              </div>
            </div>

            {/* Filter tab buttons */}
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 16 }}>
              {/* Barchasi */}
              <button
                className={`btn btn-sm ${orderFilter === 'all' ? 'btn-primary' : 'btn-outline'}`}
                onClick={() => setOrderFilter('all')}
                style={{ borderRadius: 10, fontWeight: 700 }}
              >
                Barchasi ({orders.length})
              </button>

              {/* 1. Tasdiqlanish kutilmoqda (agar karta bo'lsa) */}
              <button
                className={`btn btn-sm ${orderFilter === 'awaiting_payment' ? 'btn-primary' : 'btn-outline'}`}
                onClick={() => setOrderFilter('awaiting_payment')}
                title="Tasdiqlanish kutilmoqda (karta to'lovlar)"
                style={{
                  borderRadius: 10,
                  fontWeight: 700,
                  borderColor: orderFilter === 'awaiting_payment' ? '#c084fc' : '#334155',
                  background: orderFilter === 'awaiting_payment' ? '#9333ea' : 'transparent',
                  color: orderFilter === 'awaiting_payment' ? '#fff' : '#c084fc'
                }}
              >
                💳 1. Tasdiqlanish kutilmoqda ({orders.filter(o => o.status === 'awaiting_payment').length})
              </button>

              {/* 2. Kuryer qidirilmoqda (tasdiqlangandan kuryer olguncha) */}
              <button
                className={`btn btn-sm ${orderFilter === 'courier_searching' ? 'btn-primary' : 'btn-outline'}`}
                onClick={() => setOrderFilter('courier_searching')}
                title="Kuryer qidirilmoqda (kuryer olguncha)"
                style={{
                  borderRadius: 10,
                  fontWeight: 700,
                  borderColor: orderFilter === 'courier_searching' ? '#38bdf8' : '#334155',
                  background: orderFilter === 'courier_searching' ? '#0284c7' : 'transparent',
                  color: orderFilter === 'courier_searching' ? '#fff' : '#38bdf8'
                }}
              >
                🔍 2. Kuryer qidirilmoqda ({orders.filter(o => o.status === 'pending').length})
              </button>

              {/* 3. Tayyorlanmoqda (Kuryer olgandan zakazni do'kondan olguncha) */}
              <button
                className={`btn btn-sm ${orderFilter === 'preparing' ? 'btn-primary' : 'btn-outline'}`}
                onClick={() => setOrderFilter('preparing')}
                title="Tayyorlanmoqda (Kuryer olgandan zakazni do'kondan olguncha)"
                style={{
                  borderRadius: 10,
                  fontWeight: 700,
                  borderColor: orderFilter === 'preparing' ? '#f59e0b' : '#334155',
                  background: orderFilter === 'preparing' ? '#d97706' : 'transparent',
                  color: orderFilter === 'preparing' ? '#fff' : '#fbbf24'
                }}
              >
                🍳 3. Tayyorlanmoqda ({orders.filter(o => o.status === 'accepted').length})
              </button>

              {/* 4. Yetkazilmoqda (Do'kondan olgandan mijozga berguncha) */}
              <button
                className={`btn btn-sm ${orderFilter === 'delivering' ? 'btn-primary' : 'btn-outline'}`}
                onClick={() => setOrderFilter('delivering')}
                title="Yetkazilmoqda (Do'kondan olgandan mijozga berguncha)"
                style={{
                  borderRadius: 10,
                  fontWeight: 700,
                  borderColor: orderFilter === 'delivering' ? '#a855f7' : '#334155',
                  background: orderFilter === 'delivering' ? '#7e22ce' : 'transparent',
                  color: orderFilter === 'delivering' ? '#fff' : '#c084fc'
                }}
              >
                🚴 4. Yetkazilmoqda ({orders.filter(o => o.status === 'picked_up').length})
              </button>

              {/* 5. Yetkazildi (Mijozga berilgan, buyurtma yopilgan) */}
              <button
                className={`btn btn-sm ${orderFilter === 'delivered' ? 'btn-primary' : 'btn-outline'}`}
                onClick={() => setOrderFilter('delivered')}
                title="Yetkazildi (Mijozga berilgan, buyurtma yopilgan)"
                style={{
                  borderRadius: 10,
                  fontWeight: 700,
                  borderColor: orderFilter === 'delivered' ? '#22c55e' : '#334155',
                  background: orderFilter === 'delivered' ? '#16a34a' : 'transparent',
                  color: orderFilter === 'delivered' ? '#fff' : '#4ade80'
                }}
              >
                🎉 5. Yetkazildi ({orders.filter(o => o.status === 'delivered').length})
              </button>

              {/* Bekor qilindi */}
              <button
                className={`btn btn-sm ${orderFilter === 'cancelled' ? 'btn-primary' : 'btn-outline'}`}
                onClick={() => setOrderFilter('cancelled')}
                title="Bekor qilingan buyurtmalar"
                style={{
                  borderRadius: 10,
                  fontWeight: 700,
                  borderColor: orderFilter === 'cancelled' ? '#ef4444' : '#334155',
                  background: orderFilter === 'cancelled' ? '#dc2626' : 'transparent',
                  color: orderFilter === 'cancelled' ? '#fff' : '#f87171'
                }}
              >
                ❌ Bekor qilindi ({orders.filter(o => o.status === 'cancelled').length})
              </button>

              {/* Butunlay o'chirilgan */}
              <button
                className={`btn btn-sm ${orderFilter === 'purged' ? 'btn-primary' : 'btn-outline'}`}
                onClick={() => setOrderFilter('purged')}
                title="Butunlay o'chirilgan buyurtmalar (Faqat adminda ko'rinadi)"
                style={{
                  borderRadius: 10,
                  fontWeight: 700,
                  borderColor: orderFilter === 'purged' ? '#64748b' : '#334155',
                  background: orderFilter === 'purged' ? '#475569' : 'transparent',
                  color: orderFilter === 'purged' ? '#fff' : '#94a3b8'
                }}
              >
                🗑️ Butunlay o'chirilgan ({orders.filter(o => o.status === 'purged').length})
              </button>
            </div>

            <div className="admin-card">
              <h3 className="admin-card-title"><ShoppingBag size={18}/> Buyurtmalar ({orders.length})</h3>
              {ordersLoading ? (
                <div className="loading-overlay" style={{ minHeight: 200 }}><div className="loading-spinner"/></div>
              ) : orders.filter(o => {
                if (orderFilter === 'awaiting_payment') return o.status === 'awaiting_payment';
                if (orderFilter === 'courier_searching') return o.status === 'pending';
                if (orderFilter === 'preparing') return o.status === 'accepted';
                if (orderFilter === 'delivering') return o.status === 'picked_up';
                if (orderFilter === 'delivered') return o.status === 'delivered';
                if (orderFilter === 'cancelled') return o.status === 'cancelled';
                if (orderFilter === 'purged') return o.status === 'purged';
                return true;
              }).length === 0 ? (
                <div className="empty-state" style={{ padding: '40px 20px' }}>
                  <div className="empty-state-icon">📭</div>
                  <div className="empty-state-title">Buyurtmalar yo'q</div>
                </div>
              ) : (
                <div style={{ overflowX: 'auto' }}>
                  <table className="admin-table">
                    <thead>
                      <tr>
                        <th style={{ width: 100 }}>1. ID</th>
                        <th>2. Mijoz Ismi (Qabul qiluvchi)</th>
                        <th>3. Tel1 / Tel2 (Qabul qiluvchi)</th>
                        <th>4. To'lov Summasi</th>
                        <th>5. Naqd / Karta</th>
                        <th>6. Toifa (Status)</th>
                        <th>7. Kuryer</th>
                      </tr>
                    </thead>
                    <tbody>
                      {orders.filter(o => {
                        if (orderFilter === 'awaiting_payment') return o.status === 'awaiting_payment';
                        if (orderFilter === 'courier_searching') return o.status === 'pending';
                        if (orderFilter === 'preparing') return o.status === 'accepted';
                        if (orderFilter === 'delivering') return o.status === 'picked_up';
                        if (orderFilter === 'delivered') return o.status === 'delivered';
                        if (orderFilter === 'cancelled') return o.status === 'cancelled';
                        if (orderFilter === 'purged') return o.status === 'purged';
                        return true;
                      }).sort((a, b) => {
                        const getOrderTime = (order: Order): number => {
                          const raw: any = order.createdAt || order.pricingSnapshotDate || order.deliveredAt || order.acceptedAt;
                          if (!raw) return 0;
                          if (raw instanceof Date) return isNaN(raw.getTime()) ? 0 : raw.getTime();
                          if (typeof raw?.toDate === 'function') {
                            const d = raw.toDate();
                            return d instanceof Date && !isNaN(d.getTime()) ? d.getTime() : 0;
                          }
                          if (typeof raw === 'object' && ('seconds' in raw || '_seconds' in raw)) {
                            const sec = Number(raw.seconds ?? raw._seconds ?? 0);
                            return Number.isFinite(sec) ? sec * 1000 : 0;
                          }
                          const parsed = new Date(raw).getTime();
                          return Number.isFinite(parsed) ? parsed : 0;
                        };
                        return getOrderTime(b) - getOrderTime(a);
                      }).map(o => {
                        const st = statusLabels[o.status] || { label: o.status, color: '#38bdf8', bg: 'rgba(56,189,248,0.12)' };
                        const secondPhone = o.userPhone2 || (o.accountPhone && o.accountPhone !== o.userPhone ? o.accountPhone : null);
                        const orderStore = stores.find(s => String(s.id) === String(o.storeId) || (s.kodi && String(s.kodi) === String(o.storeId)));
                        const itemStoreId = o.items?.find(i => i.storeId)?.storeId;
                        const itemStore = itemStoreId ? stores.find(s => String(s.id) === String(itemStoreId)) : null;
                        const orderStoreName = orderStore?.name || o.storeName || itemStore?.name || o.items?.[0]?.storeName || "Do'kon";
                        return (
                          <tr
                            key={o.id}
                            id={`order-row-${o.id}`}
                            onClick={() => setSelectedOrderModal(o)}
                            style={{ cursor: 'pointer', transition: 'background-color 0.2s' }}
                            title="Batafsil ma'lumotni ko'rish uchun bosing"
                          >
                            {/* 1. ID va Do'kon nomi */}
                            <td>
                              <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: 4 }}>
                                <span style={{ fontSize: 12, fontWeight: 800, fontFamily: 'monospace', color: '#38bdf8', background: 'rgba(56,189,248,0.12)', border: '1px solid rgba(56,189,248,0.3)', padding: '4px 8px', borderRadius: 6, display: 'inline-block', whiteSpace: 'nowrap' }}>
                                  #{formatOrderId(o)}
                                </span>
                                <span style={{ fontSize: 11.5, fontWeight: 600, color: '#cbd5e1', whiteSpace: 'nowrap' }}>
                                  🏬 {orderStoreName}
                                </span>
                              </div>
                            </td>

                            {/* 2. Mijoz Ismi (Qabul qiluvchi ismi) */}
                            <td>
                              <div style={{ fontWeight: 700, color: '#f8fafc', fontSize: 14 }}>
                                {o.userName || '—'}
                              </div>
                            </td>

                            {/* 3. Tel1 / Tel2 */}
                            <td>
                              <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                                <span style={{ fontSize: 13, color: '#38bdf8', fontFamily: 'monospace', fontWeight: 600, whiteSpace: 'nowrap' }}>
                                  {o.userPhone || '—'}
                                </span>
                                {secondPhone && (
                                  <span style={{ fontSize: 11, color: '#94a3b8', fontFamily: 'monospace', whiteSpace: 'nowrap' }}>
                                    Tel2: {secondPhone}
                                  </span>
                                )}
                              </div>
                            </td>

                            {/* 4. To'lov Summasi */}
                            <td>
                              <span style={{ fontWeight: 800, color: '#10b981', fontSize: 14, fontFamily: 'monospace', whiteSpace: 'nowrap' }}>
                                {o.totalPrice > 0 ? `${Number(o.totalPrice).toLocaleString('ru-RU')} so'm` : '0 so\'m'}
                              </span>
                            </td>

                            {/* 5. Naqd / Karta */}
                            <td>
                              <span style={{
                                fontSize: 11,
                                fontWeight: 800,
                                color: o.paymentMethod === 'card' ? '#c084fc' : '#4ade80',
                                background: o.paymentMethod === 'card' ? 'rgba(192,132,252,0.15)' : 'rgba(74,222,128,0.15)',
                                border: `1px solid ${o.paymentMethod === 'card' ? 'rgba(192,132,252,0.35)' : 'rgba(74,222,128,0.35)'}`,
                                padding: '4px 10px',
                                borderRadius: 8,
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: 4,
                                whiteSpace: 'nowrap'
                              }}>
                                {o.paymentMethod === 'card' ? '💳 Karta' : '💵 Naqd'}
                              </span>
                            </td>

                            {/* 6. Toifa (Kuryer qidirilmoqda, ...) */}
                            <td>
                              <span style={{
                                background: st.bg,
                                color: st.color,
                                padding: '4px 12px',
                                borderRadius: 16,
                                fontSize: 12,
                                fontWeight: 700,
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: 6,
                                whiteSpace: 'nowrap'
                              }}>
                                {st.label}
                              </span>
                            </td>

                            {/* 7. Kuryer */}
                            <td>
                              {o.courierName || o.courierUsername ? (() => {
                                const matchedCourier = courierUsers.find(
                                  c => (o.courierId && c.id === o.courierId) ||
                                    (o.courierUsername && c.username === o.courierUsername) ||
                                    (o.courierName && (c.name === o.courierName || c.username === o.courierName))
                                );
                                return (
                                  <span style={{ fontSize: 13, fontWeight: 700, color: '#38bdf8', display: 'inline-flex', alignItems: 'center', gap: 4, whiteSpace: 'nowrap' }}>
                                    <span>🚴</span>
                                    {matchedCourier?.isPro && <Star size={13} fill="#f59e0b" color="#f59e0b" style={{ flexShrink: 0 }} />}
                                    <span>{o.courierName || o.courierUsername}</span>
                                  </span>
                                );
                              })() : (
                                <span style={{ color: '#f59e0b', fontWeight: 600 }}>qidirilmoqda</span>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {/* ORDER DETAIL MODAL */}
            {selectedOrderModal && (() => {
              const orderStore = stores.find(s => String(s.id) === String(selectedOrderModal.storeId) || (s.kodi && String(s.kodi) === String(selectedOrderModal.storeId)));
              const itemStoreId = selectedOrderModal.items?.find(i => i.storeId)?.storeId;
              const itemStore = itemStoreId ? stores.find(s => String(s.id) === String(itemStoreId)) : null;
              const storeName = orderStore?.name || selectedOrderModal.storeName || itemStore?.name || (stores.length > 0 ? stores[0].name : "Do'kon");
              
              const assignedCourier = selectedOrderModal.courierName || selectedOrderModal.courierUsername;
              const matchedModalCourier = assignedCourier ? courierUsers.find(
                c => (selectedOrderModal.courierId && c.id === selectedOrderModal.courierId) ||
                  (selectedOrderModal.courierUsername && c.username === selectedOrderModal.courierUsername) ||
                  (selectedOrderModal.courierName && (c.name === selectedOrderModal.courierName || c.username === selectedOrderModal.courierName))
              ) : undefined;
              const courierText = assignedCourier ? (selectedOrderModal.courierName || `@${selectedOrderModal.courierUsername}`) : "qidirilmoqda";

              const customer = customers.find(c => c.uid === selectedOrderModal.userId || (c.cleanPhone && selectedOrderModal.accountPhone && c.cleanPhone === selectedOrderModal.accountPhone.replace(/\D/g, '')) || (c.cleanPhone && selectedOrderModal.userPhone && c.cleanPhone === selectedOrderModal.userPhone.replace(/\D/g, '')));
              const profilePhone = customer?.phone || customer?.cleanPhone || selectedOrderModal.accountPhone || '—';
              const profileName = customer ? `${customer.firstName || ''} ${customer.lastName || ''}`.trim() : '—';
              const secondPhone = selectedOrderModal.userPhone2 || (selectedOrderModal.accountPhone && selectedOrderModal.accountPhone !== selectedOrderModal.userPhone ? selectedOrderModal.accountPhone : null) || '—';

              const lat = selectedOrderModal.userLocation?.lat;
              const lng = selectedOrderModal.userLocation?.lng;

              const itemsTotal = (selectedOrderModal.items || []).reduce((sum, item) => sum + (Number(item.price) * item.quantity), 0);
              const deliveryFee = selectedOrderModal.deliveryFee !== undefined
                ? Number(selectedOrderModal.deliveryFee)
                : Math.max(0, Number(selectedOrderModal.totalPrice || 0) - itemsTotal);

              const st = statusLabels[selectedOrderModal.status] || { label: selectedOrderModal.status, color: '#38bdf8', bg: 'rgba(56,189,248,0.12)' };

              return (
                <div className="modal-overlay" style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.85)', zIndex: 2000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16 }}>
                  <div className="modal" style={{ width: '100%', maxWidth: 720, maxHeight: '90vh', overflowY: 'auto', background: '#0f172a', border: '1px solid #334155', borderRadius: 20, padding: 24, color: '#f8fafc', boxShadow: '0 25px 50px rgba(0,0,0,0.85)' }}>
                    
                    {/* Modal Header */}
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 18, borderBottom: '1px solid #1e293b', paddingBottom: 14 }}>
                      <div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginBottom: 6 }}>
                          <h3 style={{ fontWeight: 800, fontSize: 20, margin: 0, color: '#f8fafc', display: 'flex', alignItems: 'center', gap: 8 }}>
                            <span>Buyurtma</span>
                            <span style={{ color: '#38bdf8', fontFamily: 'monospace', background: 'rgba(56, 189, 248, 0.12)', padding: '2px 8px', borderRadius: 6, border: '1px solid rgba(56, 189, 248, 0.3)', fontSize: 16 }}>
                              #{formatOrderId(selectedOrderModal)}
                            </span>
                          </h3>
                          <span style={{
                            background: st.bg,
                            color: st.color,
                            padding: '3px 10px',
                            borderRadius: 12,
                            fontSize: 12,
                            fontWeight: 700
                          }}>
                            {st.label}
                          </span>
                        </div>
                        <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', alignItems: 'center', fontSize: 13, color: '#94a3b8' }}>
                          <span>🏬 Do'kon: <strong style={{ color: '#38bdf8' }}>{storeName}</strong></span>
                          <span>•</span>
                          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                            <span>🚴 Kuryer:</span>
                            {matchedModalCourier?.isPro && <Star size={13} fill="#f59e0b" color="#f59e0b" style={{ flexShrink: 0 }} />}
                            <strong style={{ color: assignedCourier ? '#22c55e' : '#f59e0b' }}>{courierText}</strong>
                          </span>
                        </div>
                      </div>
                      <button onClick={() => setSelectedOrderModal(null)} style={{ background: 'none', border: 'none', color: '#94a3b8', cursor: 'pointer', padding: 4 }}>
                        <X size={22}/>
                      </button>
                    </div>

                    {/* Customer & Recipient Cards (Distinct Colors) */}
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: 12, marginBottom: 16 }}>
                      {/* 1. Profil Ma'lumotlari (Gold/Amber) */}
                      <div style={{ background: 'rgba(245, 158, 11, 0.08)', padding: 14, borderRadius: 12, border: '1px solid rgba(245, 158, 11, 0.25)' }}>
                        <div style={{ fontSize: 12, fontWeight: 800, color: '#fbbf24', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: 8, display: 'flex', alignItems: 'center', gap: 6 }}>
                          👤 Profil Egasi Ma'lumotlari
                        </div>
                        <div style={{ fontSize: 14, fontWeight: 700, color: '#fef3c7', marginBottom: 4 }}>
                          {profileName}
                        </div>
                        <div style={{ fontSize: 13, fontWeight: 700, color: '#f59e0b', fontFamily: 'monospace' }}>
                          📞 {profilePhone}
                        </div>
                      </div>

                      {/* 2. Qabul Qiluvchi Ma'lumotlari (Cyan/Sky Blue) */}
                      <div style={{ background: 'rgba(56, 189, 248, 0.08)', padding: 14, borderRadius: 12, border: '1px solid rgba(56, 189, 248, 0.25)' }}>
                        <div style={{ fontSize: 12, fontWeight: 800, color: '#38bdf8', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: 8, display: 'flex', alignItems: 'center', gap: 6 }}>
                          🙋 Qabul Qiluvchi Ma'lumotlari
                        </div>
                        <div style={{ fontSize: 14, fontWeight: 700, color: '#e0f2fe', marginBottom: 4 }}>
                          {selectedOrderModal.userName || '—'}
                        </div>
                        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', fontSize: 13, fontWeight: 700, fontFamily: 'monospace' }}>
                          <span style={{ color: '#00e5ff' }}>📞 {selectedOrderModal.userPhone || '—'}</span>
                          {secondPhone && secondPhone !== '—' && (
                            <span style={{ color: '#7dd3fc' }}>Tel2: {secondPhone}</span>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Address & Comment Section (Clean plain text) */}
                    <div style={{ background: '#1e293b', padding: 14, borderRadius: 12, border: '1px solid #334155', marginBottom: 16 }}>
                      {/* Manzil */}
                      <div style={{ fontSize: 14, color: '#f1f5f9', fontWeight: 600, marginBottom: 8, display: 'flex', alignItems: 'flex-start', gap: 6 }}>
                        <span>📍</span>
                        <span>
                          <strong style={{ color: '#94a3b8', fontWeight: 600 }}>Manzil: </strong>
                          {selectedOrderModal.userLocation?.address || selectedOrderModal.address || '—'}
                        </span>
                      </div>

                      {/* Mijoz Izohi (Plain text, no dark box) */}
                      <div style={{ fontSize: 13, color: '#e2e8f0', marginBottom: (lat && lng) ? 10 : 0 }}>
                        💬 <strong style={{ color: '#f59e0b' }}>Mijoz izohi: </strong>
                        <span style={{ color: selectedOrderModal.comment ? '#f8fafc' : '#94a3b8' }}>
                          {selectedOrderModal.comment ? selectedOrderModal.comment : "Izoh qoldirilmagan"}
                        </span>
                      </div>

                      {/* Yandex Map Link */}
                      {lat && lng && (
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', borderTop: '1px dashed #334155', paddingTop: 10, marginTop: 10 }}>
                          <span style={{ fontSize: 12, color: '#94a3b8', fontFamily: 'monospace' }}>
                            Koordinata: {lat}, {lng}
                          </span>
                          <a
                            href={`https://yandex.uz/maps/?text=${lat},${lng}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: 6,
                              background: '#fc3f1d',
                              color: '#ffffff',
                              fontSize: 12,
                              fontWeight: 800,
                              padding: '6px 12px',
                              borderRadius: 8,
                              textDecoration: 'none'
                            }}
                          >
                            🗺️ Xaritada ko'rish (Yandex Map)
                          </a>
                        </div>
                      )}
                    </div>

                    {/* Products Table & Payment Summary */}
                    <div style={{ background: '#1e293b', padding: 14, borderRadius: 12, border: '1px solid #334155', marginBottom: 16 }}>
                      <div style={{ fontSize: 13, fontWeight: 700, color: '#cbd5e1', marginBottom: 8, display: 'flex', alignItems: 'center', gap: 6 }}>
                        <ShoppingBag size={16} color="#38bdf8"/> Mahsulotlar ({selectedOrderModal.items?.length || 0}):
                      </div>
                      <table className="admin-table" style={{ background: '#0f172a', borderRadius: 8, overflow: 'hidden', marginBottom: 12 }}>
                        <thead>
                          <tr>
                            <th>Mahsulot</th>
                            <th>Birlik narx</th>
                            <th>Soni</th>
                            <th>Jami</th>
                          </tr>
                        </thead>
                        <tbody>
                          {(selectedOrderModal.items || []).map((item, idx) => (
                            <tr key={idx}>
                              <td style={{ fontWeight: 600, color: '#f8fafc' }}>{item.name}</td>
                              <td style={{ fontFamily: 'monospace', color: '#cbd5e1' }}>{Number(item.price).toLocaleString('ru-RU')} so'm</td>
                              <td style={{ fontFamily: 'monospace', fontWeight: 700, color: '#38bdf8' }}>x{item.quantity}</td>
                              <td style={{ fontFamily: 'monospace', fontWeight: 700, color: '#10b981' }}>{(Number(item.price) * item.quantity).toLocaleString('ru-RU')} so'm</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>

                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: 10, background: '#0f172a', padding: 12, borderRadius: 8, border: '1px solid #334155' }}>
                        <div>
                          <div style={{ fontSize: 11, color: '#94a3b8' }}>Yetkazib berish:</div>
                          <div style={{ fontWeight: 800, color: '#38bdf8', fontSize: 14, fontFamily: 'monospace' }}>
                            {deliveryFee > 0 ? `${Number(deliveryFee).toLocaleString('ru-RU')} so'm` : '0 so\'m (Bepul)'}
                          </div>
                        </div>

                        <div>
                          <div style={{ fontSize: 11, color: '#94a3b8' }}>Jami to'lov:</div>
                          <div style={{ fontWeight: 800, color: '#10b981', fontSize: 16, fontFamily: 'monospace' }}>
                            {selectedOrderModal.totalPrice > 0 ? `${Number(selectedOrderModal.totalPrice).toLocaleString('ru-RU')} so'm` : '0 so\'m'}
                          </div>
                        </div>

                        <div>
                          <div style={{ fontSize: 11, color: '#94a3b8' }}>To'lov turi:</div>
                          <div>
                            <span style={{
                              fontSize: 11,
                              fontWeight: 800,
                              color: selectedOrderModal.paymentMethod === 'card' ? '#c084fc' : '#4ade80',
                              background: selectedOrderModal.paymentMethod === 'card' ? 'rgba(192,132,252,0.15)' : 'rgba(74,222,128,0.15)',
                              border: `1px solid ${selectedOrderModal.paymentMethod === 'card' ? 'rgba(192,132,252,0.35)' : 'rgba(74,222,128,0.35)'}`,
                              padding: '3px 8px',
                              borderRadius: 6,
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: 4
                            }}>
                              {selectedOrderModal.paymentMethod === 'card' ? '💳 Karta' : '💵 Naqd'}
                            </span>
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Receipt Preview if card */}
                    {selectedOrderModal.paymentMethod === 'card' && selectedOrderModal.receiptUrl && (
                      <div style={{ background: '#0b1120', padding: 14, borderRadius: 12, border: '1px solid #334155', marginBottom: 20 }}>
                        <div style={{ fontSize: 13, fontWeight: 700, color: '#c084fc', marginBottom: 8, display: 'flex', alignItems: 'center', gap: 6 }}>
                          <FileText size={16}/> To'lov kvitansiyasi (Chek):
                        </div>
                        <a href={selectedOrderModal.receiptUrl} target="_blank" rel="noopener noreferrer">
                          <img src={selectedOrderModal.receiptUrl} alt="Chek" style={{ maxWidth: '100%', maxHeight: 220, borderRadius: 8, objectFit: 'contain', border: '1px solid #334155' }} />
                        </a>
                      </div>
                    )}

                    {/* Actions - Eng pastida 2 ta yangi tugma (Bekor qilish & Butunlay o'chirish) */}
                    <div style={{ display: 'flex', gap: 12, justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', borderTop: '1px solid #1e293b', paddingTop: 16 }}>
                      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                        {/* 1. Bekor qilish (Admin Paroli bilan) */}
                        <button
                          type="button"
                          className="btn"
                          onClick={() => {
                            setTargetOrderForAction(selectedOrderModal);
                            setOrderActionType('cancel');
                            setOrderActionPasswordInput('');
                            setShowOrderPasswordModal(true);
                          }}
                          style={{
                            background: 'rgba(239, 68, 68, 0.15)',
                            color: '#f87171',
                            border: '1px solid rgba(239, 68, 68, 0.4)',
                            padding: '8px 14px',
                            borderRadius: 10,
                            fontWeight: 700,
                            fontSize: 13,
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 6,
                            cursor: 'pointer'
                          }}
                        >
                          <X size={16}/> 1. Bekor qilish
                        </button>

                        {/* 2. Butunlay o'chirish (Admin Paroli bilan) */}
                        <button
                          type="button"
                          className="btn"
                          onClick={() => {
                            setTargetOrderForAction(selectedOrderModal);
                            setOrderActionType('purge');
                            setOrderActionPasswordInput('');
                            setShowOrderPasswordModal(true);
                          }}
                          style={{
                            background: 'rgba(148, 163, 184, 0.15)',
                            color: '#cbd5e1',
                            border: '1px solid rgba(148, 163, 184, 0.4)',
                            padding: '8px 14px',
                            borderRadius: 10,
                            fontWeight: 700,
                            fontSize: 13,
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 6,
                            cursor: 'pointer'
                          }}
                        >
                          <Trash2 size={16}/> 2. Butunlay o'chirish
                        </button>
                      </div>

                      <button
                        type="button"
                        className="btn btn-ghost"
                        onClick={() => setSelectedOrderModal(null)}
                      >
                        Yopish
                      </button>
                    </div>

                  </div>
                </div>
              );
            })()}
          </div>
        )}

        {/* ORDER ACTION PASSWORD CONFIRMATION MODAL */}
        {showOrderPasswordModal && targetOrderForAction && (
          <div className="modal-overlay" style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.85)', zIndex: 3000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16 }}>
            <div className="modal" style={{ width: '100%', maxWidth: 460, background: '#0f172a', border: `1px solid ${orderActionType === 'cancel' ? '#ef4444' : '#64748b'}`, borderRadius: 16, padding: 24, color: '#f8fafc', boxShadow: '0 25px 50px rgba(0,0,0,0.9)' }}>
              <div style={{ textAlign: 'center', marginBottom: 16 }}>
                <div style={{
                  width: 50,
                  height: 50,
                  borderRadius: '50%',
                  background: orderActionType === 'cancel' ? 'rgba(239, 68, 68, 0.15)' : 'rgba(148, 163, 184, 0.15)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  margin: '0 auto 12px',
                  color: orderActionType === 'cancel' ? '#ef4444' : '#cbd5e1'
                }}>
                  {orderActionType === 'cancel' ? <X size={28}/> : <Trash2 size={28}/>}
                </div>
                <h3 style={{ fontSize: 18, fontWeight: 800, margin: '0 0 6px 0', color: '#f8fafc' }}>
                  {orderActionType === 'cancel' ? 'Buyurtmani Bekor Qilish' : "Buyurtmani Butunlay O'chirish"}
                </h3>
                <p style={{ fontSize: 13, color: '#94a3b8', margin: 0, lineHeight: 1.5 }}>
                  {orderActionType === 'cancel'
                    ? `Buyurtma #${formatOrderId(targetOrderForAction)} bekor qilinadi hamda Kuryer, Do'kon va Mijozda "Bekor qilingan" statusiga o'tadi.`
                    : `Buyurtma #${formatOrderId(targetOrderForAction)} Kuryer, Do'kon va Mijozda g'oyib bo'ladi. Adminda esa "Butunlay o'chirilgan" statusida saqlanib qoladi.`}
                </p>
              </div>

              <form onSubmit={handleConfirmOrderActionWithPassword}>
                <div className="form-group" style={{ marginBottom: 20 }}>
                  <label className="form-label" style={{ color: '#e2e8f0', fontWeight: 600, fontSize: 13, marginBottom: 6, display: 'block' }}>
                    🔑 Tasdiqlash uchun Admin Parolini kiriting:
                  </label>
                  <div style={{ position: 'relative' }}>
                    <input
                      type={showOrderActionPass ? 'text' : 'password'}
                      className="form-input"
                      placeholder="Admin paroli..."
                      value={orderActionPasswordInput}
                      onChange={e => setOrderActionPasswordInput(e.target.value)}
                      required
                      autoFocus
                      style={{ background: '#1e293b', borderColor: '#334155', color: '#fff', fontSize: 15, paddingRight: 40 }}
                    />
                    <button
                      type="button"
                      onClick={() => setShowOrderActionPass(!showOrderActionPass)}
                      style={{ position: 'absolute', right: 10, top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', color: '#94a3b8', cursor: 'pointer' }}
                    >
                      {showOrderActionPass ? <EyeOff size={18}/> : <Eye size={18}/>}
                    </button>
                  </div>
                </div>

                <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end' }}>
                  <button
                    type="button"
                    className="btn btn-ghost"
                    onClick={() => {
                      setShowOrderPasswordModal(false);
                      setTargetOrderForAction(null);
                    }}
                    disabled={orderActionLoading}
                  >
                    Bekor qilish
                  </button>
                  <button
                    type="submit"
                    className="btn"
                    disabled={orderActionLoading || !orderActionPasswordInput.trim()}
                    style={{
                      background: orderActionType === 'cancel' ? '#dc2626' : '#475569',
                      borderColor: orderActionType === 'cancel' ? '#dc2626' : '#475569',
                      color: '#fff',
                      fontWeight: 700,
                      padding: '8px 18px'
                    }}
                  >
                    {orderActionLoading ? 'Tasdiqlanmoqda...' : 'Tasdiqlash'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* ===== RECEIPTS (CHEKLAR) ===== */}
        {activeTab === 'receipts' && (
          <div>
            <div className="admin-header">
              <h1 className="admin-header-title">Cheklar</h1>
              <p className="admin-header-subtitle">Mijozlar yuklagan to'lov kvitansiyalari</p>
            </div>

            {/* Filter tab buttons for Receipts */}
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 16 }}>
              <button
                className={`btn btn-sm ${receiptFilter === 'all' ? 'btn-primary' : 'btn-outline'}`}
                onClick={() => setReceiptFilter('all')}
                style={{ borderRadius: 10, fontWeight: 700 }}
              >
                Barchasi ({orders.filter(o => o.paymentMethod === 'card' && o.receiptUrl).length})
              </button>
              <button
                className={`btn btn-sm ${receiptFilter === 'new' ? 'btn-primary' : 'btn-outline'}`}
                onClick={() => setReceiptFilter('new')}
                style={{
                  borderRadius: 10,
                  fontWeight: 700,
                  borderColor: receiptFilter === 'new' ? '#38bdf8' : '#334155',
                  background: receiptFilter === 'new' ? '#0284c7' : 'transparent',
                  color: receiptFilter === 'new' ? '#fff' : '#38bdf8'
                }}
              >
                🟡 Yangi ({orders.filter(o => o.paymentMethod === 'card' && o.receiptUrl && (o.receiptStatus === 'unread' || o.status === 'awaiting_payment')).length})
              </button>
              <button
                className={`btn btn-sm ${receiptFilter === 'approved' ? 'btn-primary' : 'btn-outline'}`}
                onClick={() => setReceiptFilter('approved')}
                style={{
                  borderRadius: 10,
                  fontWeight: 700,
                  borderColor: receiptFilter === 'approved' ? '#22c55e' : '#334155',
                  background: receiptFilter === 'approved' ? '#16a34a' : 'transparent',
                  color: receiptFilter === 'approved' ? '#fff' : '#4ade80'
                }}
              >
                🟢 Tasdiqlangan ({orders.filter(o => o.paymentMethod === 'card' && o.receiptUrl && o.status !== 'awaiting_payment' && o.status !== 'cancelled').length})
              </button>
              <button
                className={`btn btn-sm ${receiptFilter === 'rejected' ? 'btn-primary' : 'btn-outline'}`}
                onClick={() => setReceiptFilter('rejected')}
                style={{
                  borderRadius: 10,
                  fontWeight: 700,
                  borderColor: receiptFilter === 'rejected' ? '#ef4444' : '#334155',
                  background: receiptFilter === 'rejected' ? '#dc2626' : 'transparent',
                  color: receiptFilter === 'rejected' ? '#fff' : '#f87171'
                }}
              >
                🔴 Rad etilgan ({orders.filter(o => o.paymentMethod === 'card' && o.receiptUrl && o.status === 'cancelled').length})
              </button>
            </div>
            
            <div className="admin-card">
              <h3 className="admin-card-title"><FileText size={18}/> Karta orqali to'lovlar</h3>
              {orders.filter(o => {
                if (o.paymentMethod !== 'card' || !o.receiptUrl) return false;
                if (receiptFilter === 'new') return o.receiptStatus === 'unread' || o.status === 'awaiting_payment';
                if (receiptFilter === 'approved') return o.status !== 'awaiting_payment' && o.status !== 'cancelled';
                if (receiptFilter === 'rejected') return o.status === 'cancelled';
                return true;
              }).length === 0 ? (
                <div className="empty-state" style={{ padding: '40px 20px' }}>
                  <div className="empty-state-icon">📄</div>
                  <div className="empty-state-title">Hozircha cheklar yo'q</div>
                </div>
              ) : (
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(170px, 1fr))', gap: 12 }}>
                  {orders.filter(o => {
                    if (o.paymentMethod !== 'card' || !o.receiptUrl) return false;
                    if (receiptFilter === 'new') return o.receiptStatus === 'unread' || o.status === 'awaiting_payment';
                    if (receiptFilter === 'approved') return o.status !== 'awaiting_payment' && o.status !== 'cancelled';
                    if (receiptFilter === 'rejected') return o.status === 'cancelled';
                    return true;
                  }).map(o => (
                    <div
                      key={o.id}
                      className="admin-card"
                      onClick={() => setSelectedFullReceiptOrder(o)}
                      style={{
                        marginBottom: 0,
                        padding: 10,
                        position: 'relative',
                        border: o.receiptStatus === 'unread' ? '2px solid var(--primary)' : '1px solid #334155',
                        borderRadius: 12,
                        cursor: 'pointer',
                        transition: 'transform 0.15s ease, border-color 0.15s ease',
                        background: '#0f172a'
                      }}
                      title="Chekni to'liq ko'rish uchun bosing"
                    >
                      {o.receiptStatus === 'unread' && (
                        <span style={{ position: 'absolute', top: 8, right: 8, background: '#fc4c02', color: 'white', fontSize: 10, padding: '1px 6px', borderRadius: 8, fontWeight: 800, zIndex: 2 }}>
                          YANGI
                        </span>
                      )}

                      {/* Buyurtma ID */}
                      <div style={{ marginBottom: 4 }}>
                        <span style={{ fontSize: 11, fontWeight: 800, fontFamily: 'monospace', color: '#38bdf8', background: 'rgba(56,189,248,0.12)', border: '1px solid rgba(56,189,248,0.3)', padding: '2px 6px', borderRadius: 6, display: 'inline-block' }}>
                          #{formatOrderId(o)}
                        </span>
                      </div>

                      {/* To'lov Summasi */}
                      <div style={{ fontSize: 13, fontWeight: 800, color: '#10b981', fontFamily: 'monospace', marginBottom: 8, whiteSpace: 'nowrap' }}>
                        💰 {o.totalPrice > 0 ? `${Number(o.totalPrice).toLocaleString('ru-RU')} so'm` : '0 so\'m'}
                      </div>

                      {/* Small Thumbnail Image */}
                      <div style={{ width: '100%', height: 75, borderRadius: 8, overflow: 'hidden', position: 'relative', border: '1px solid #334155', background: '#020617', marginBottom: 8 }}>
                        <img
                          src={o.receiptUrl}
                          alt="Chek"
                          style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                        />
                        <div style={{ position: 'absolute', inset: 0, background: 'rgba(0,0,0,0.25)', display: 'flex', alignItems: 'center', justifyContent: 'center', opacity: 0.9 }}>
                          <span style={{ background: 'rgba(15,23,42,0.85)', color: '#38bdf8', fontSize: 10, fontWeight: 700, padding: '2px 6px', borderRadius: 6, border: '1px solid rgba(56,189,248,0.4)' }}>
                            🔍 Full
                          </span>
                        </div>
                      </div>

                      {/* Quick Status / Actions */}
                      {o.status === 'awaiting_payment' ? (
                        <div style={{ display: 'flex', gap: 4 }} onClick={(e) => e.stopPropagation()}>
                          <button
                            className="btn btn-primary btn-sm"
                            style={{ flex: 1, padding: '3px 4px', fontSize: 11, fontWeight: 700 }}
                            onClick={async () => {
                              try {
                                await updateOrderStatus(o.id!, 'pending');
                                await updateOrderReceipt(o.id!, 'read');
                                toast.success("To'lov tasdiqlandi va kuryerlarga yuborildi!");
                                await loadOrders();
                              } catch { toast.error('Xato'); }
                            }}
                          >
                            ✅ Tasdiqlash
                          </button>
                          <button
                            className="btn btn-danger btn-sm"
                            style={{ flex: 1, padding: '3px 4px', fontSize: 11, fontWeight: 700 }}
                            onClick={async () => {
                              try {
                                await updateOrderStatus(o.id!, 'cancelled');
                                await updateOrderReceipt(o.id!, 'read');
                                toast.error("To'lov rad etildi!");
                                await loadOrders();
                              } catch { toast.error('Xato'); }
                            }}
                          >
                            ❌ Rad etish
                          </button>
                        </div>
                      ) : o.status === 'cancelled' ? (
                        <div style={{ textAlign: 'center', fontSize: 11, color: '#ef4444', fontWeight: 700, background: 'rgba(239,68,68,0.1)', padding: '3px 0', borderRadius: 6 }}>
                          ❌ Rad etilgan
                        </div>
                      ) : o.receiptStatus === 'unread' ? (
                        <button
                          className="btn btn-outline btn-sm"
                          style={{ width: '100%', padding: '3px 4px', fontSize: 11, fontWeight: 700 }}
                          onClick={async (e) => {
                            e.stopPropagation();
                            try {
                              await updateOrderReceipt(o.id!, 'read');
                              toast.success("O'qildi deb belgilandi");
                              await loadOrders();
                            } catch { toast.error('Xato'); }
                          }}
                        >
                          O'qildi qilish
                        </button>
                      ) : (
                        <div style={{ textAlign: 'center', fontSize: 11, color: '#22c55e', fontWeight: 700, background: 'rgba(34,197,94,0.1)', padding: '3px 0', borderRadius: 6 }}>
                          ✅ Tasdiqlangan
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* FULL RECEIPT PREVIEW MODAL */}
            {selectedFullReceiptOrder && (
              <div
                className="modal-overlay"
                style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.9)', zIndex: 3000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16 }}
                onClick={() => setSelectedFullReceiptOrder(null)}
              >
                <div
                  className="modal"
                  style={{ width: '100%', maxWidth: 640, maxHeight: '92vh', overflowY: 'auto', background: '#0f172a', border: '1px solid #334155', borderRadius: 20, padding: 24, color: '#f8fafc', boxShadow: '0 25px 50px rgba(0,0,0,0.9)' }}
                  onClick={(e) => e.stopPropagation()}
                >
                  {/* Modal Header */}
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16, borderBottom: '1px solid #1e293b', paddingBottom: 12 }}>
                    <div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                        <h3 style={{ fontWeight: 800, fontSize: 18, margin: 0, color: '#38bdf8' }}>
                          To'lov Kvitansiyasi (Chek)
                        </h3>
                        <span style={{ fontSize: 12, fontWeight: 800, fontFamily: 'monospace', color: '#38bdf8', background: 'rgba(56,189,248,0.15)', border: '1px solid rgba(56,189,248,0.3)', padding: '2px 10px', borderRadius: 6 }}>
                          ID: #{formatOrderId(selectedFullReceiptOrder)}
                        </span>
                      </div>
                      <p style={{ fontSize: 12, color: '#94a3b8', margin: '4px 0 0 0' }}>
                        To'lov summasi: <strong style={{ color: '#10b981' }}>{Number(selectedFullReceiptOrder.totalPrice).toLocaleString('ru-RU')} so'm</strong>
                      </p>
                    </div>
                    <button onClick={() => setSelectedFullReceiptOrder(null)} style={{ background: 'none', border: 'none', color: '#94a3b8', cursor: 'pointer', padding: 4 }}>
                      <X size={24}/>
                    </button>
                  </div>

                  {/* Customer Info in Modal */}
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, background: '#1e293b', padding: 12, borderRadius: 12, marginBottom: 16, border: '1px solid #334155', fontSize: 13 }}>
                    <div>
                      <span style={{ color: '#94a3b8', fontSize: 11, display: 'block' }}>Mijoz Ismi:</span>
                      <strong style={{ color: '#f8fafc' }}>👤 {selectedFullReceiptOrder.userName || '—'}</strong>
                    </div>
                    <div>
                      <span style={{ color: '#94a3b8', fontSize: 11, display: 'block' }}>Telefon:</span>
                      <strong style={{ color: '#38bdf8', fontFamily: 'monospace' }}>📞 {selectedFullReceiptOrder.userPhone || '—'}</strong>
                    </div>
                  </div>

                  {/* High Resolution Image */}
                  <div style={{ background: '#020617', padding: 12, borderRadius: 14, border: '1px solid #334155', textAlign: 'center', marginBottom: 20 }}>
                    <a href={selectedFullReceiptOrder.receiptUrl} target="_blank" rel="noopener noreferrer" title="Asl o'lchamda ochish">
                      <img
                        src={selectedFullReceiptOrder.receiptUrl}
                        alt="Chek Rasm"
                        style={{ maxWidth: '100%', maxHeight: '55vh', objectFit: 'contain', borderRadius: 8, display: 'block', margin: '0 auto' }}
                      />
                    </a>
                    <div style={{ marginTop: 8, fontSize: 12, color: '#94a3b8' }}>
                      💡 Rasmni ustiga bossangiz yangi oynada to'liq o'lchamda ochiladi
                    </div>
                  </div>

                  {/* Action Buttons */}
                  <div style={{ display: 'flex', gap: 12, justifyContent: 'space-between', alignItems: 'center' }}>
                    {selectedFullReceiptOrder.status === 'awaiting_payment' ? (
                      <div style={{ display: 'flex', gap: 10, width: '100%' }}>
                        <button
                          className="btn btn-primary"
                          style={{ flex: 1, padding: '10px 16px', fontWeight: 700 }}
                          onClick={async () => {
                            try {
                              await updateOrderStatus(selectedFullReceiptOrder.id!, 'pending');
                              await updateOrderReceipt(selectedFullReceiptOrder.id!, 'read');
                              toast.success("To'lov tasdiqlandi va kuryerlarga yuborildi!");
                              setSelectedFullReceiptOrder(null);
                              await loadOrders();
                            } catch { toast.error('Xato'); }
                          }}
                        >
                          ✅ To'lovni tasdiqlash
                        </button>
                        <button
                          className="btn btn-danger"
                          style={{ flex: 1, padding: '10px 16px', fontWeight: 700 }}
                          onClick={async () => {
                            try {
                              await updateOrderStatus(selectedFullReceiptOrder.id!, 'cancelled');
                              await updateOrderReceipt(selectedFullReceiptOrder.id!, 'read');
                              toast.error("To'lov rad etildi!");
                              setSelectedFullReceiptOrder(null);
                              await loadOrders();
                            } catch { toast.error('Xato'); }
                          }}
                        >
                          ❌ Rad etish
                        </button>
                      </div>
                    ) : (
                      <button
                        className="btn btn-ghost"
                        style={{ marginLeft: 'auto' }}
                        onClick={() => setSelectedFullReceiptOrder(null)}
                      >
                        Yopish
                      </button>
                    )}
                  </div>

                </div>
              </div>
            )}
          </div>
        )}

        {/* ===== CHATS (SUPPORT) ===== */}
        {activeTab === 'chats' && (
          <div>
            <div className="admin-header">
              <h1 className="admin-header-title">Chatlar</h1>
              <p className="admin-header-subtitle">Mijozlar bilan yozishmalar</p>
            </div>
            
            <div style={{ display: 'flex', gap: 20, height: 500 }}>
              <div className="admin-card" style={{ flex: 1, overflowY: 'auto', padding: 0 }}>
                {chats.length === 0 ? (
                  <div className="empty-state" style={{ padding: '40px 20px' }}>
                    <div className="empty-state-icon">💬</div>
                    <div className="empty-state-title">Chatlar yo'q</div>
                  </div>
                ) : (
                  chats
                    .slice()
                    .sort((a, b) => {
                      const getMs = (val: any) => {
                        if (!val) return 0;
                        if (typeof val.toDate === 'function') return val.toDate().getTime();
                        if (val instanceof Date) return val.getTime();
                        if (typeof val === 'number') return val;
                        if (typeof val === 'string') return new Date(val).getTime() || 0;
                        if (typeof val === 'object' && typeof val.seconds === 'number') return val.seconds * 1000;
                        return 0;
                      };
                      return getMs(b.updatedAt) - getMs(a.updatedAt);
                    })
                    .map(chat => {
                      const getChatTimeFormatted = (val: any) => {
                        if (!val) return '';
                        let d: Date | null = null;
                        if (typeof val.toDate === 'function') d = val.toDate();
                        else if (val instanceof Date) d = val;
                        else if (typeof val === 'number') d = new Date(val);
                        else if (typeof val === 'string') d = new Date(val);
                        else if (typeof val === 'object' && typeof val.seconds === 'number') d = new Date(val.seconds * 1000);
                        if (!d || isNaN(d.getTime())) return '';
                        const now = new Date();
                        const isToday = d.toDateString() === now.toDateString();
                        if (isToday) {
                          return d.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });
                        }
                        return `${d.toLocaleDateString('ru-RU', { day: '2-digit', month: '2-digit' })} ${d.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' })}`;
                      };
                      const timeStr = getChatTimeFormatted(chat.updatedAt);

                      return (
                        <div
                          key={chat.id}
                          onClick={() => setSelectedChatId(chat.id!)}
                          style={{
                            padding: '14px 16px',
                            borderBottom: '1px solid var(--border-subtle)',
                            cursor: 'pointer',
                            background: selectedChatId === chat.id ? 'var(--bg-elevated)' : 'transparent',
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            transition: 'background 0.15s ease'
                          }}
                        >
                          <div style={{ flex: 1, minWidth: 0, paddingRight: 10 }}>
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
                              <span style={{ fontWeight: 700, fontSize: 14, color: 'var(--text-primary)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                                {courierUsers.find(c => c.id === chat.userId)?.isPro && <Star size={13} fill="#f59e0b" color="#f59e0b" style={{ flexShrink: 0 }} />}
                                <span>{chat.userName}</span>
                              </span>
                              {timeStr && (
                                <span style={{ fontSize: 11, color: '#94a3b8', fontWeight: 600, flexShrink: 0, marginLeft: 8 }}>
                                  {timeStr}
                                </span>
                              )}
                            </div>
                            <div style={{ fontSize: 13, color: 'var(--text-secondary)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                              {(chat.lastMessage || 'Xabar yo\'q').slice(0, 40)}
                            </div>
                          </div>

                          {chat.unreadCountAdmin > 0 && (
                            <div style={{
                              background: 'var(--primary)',
                              color: 'white',
                              fontSize: 12,
                              minWidth: 22,
                              height: 22,
                              padding: '0 6px',
                              borderRadius: 'var(--radius-full)',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              fontWeight: 800,
                              flexShrink: 0
                            }}>
                              {chat.unreadCountAdmin}
                            </div>
                          )}
                        </div>
                      );
                    })
                )}
              </div>
              
              <div className="admin-card" style={{ flex: 2, display: 'flex', flexDirection: 'column', padding: 0 }}>
                {selectedChatId ? (
                  <>
                    <div style={{ padding: '12px 18px', borderBottom: '1px solid var(--border-subtle)', fontWeight: 700, display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: 'var(--bg-elevated)' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <MessageSquare size={18} color="var(--primary)" />
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                          <span>Chat:</span>
                          {courierUsers.find(c => c.id === chats.find(ch => ch.id === selectedChatId)?.userId)?.isPro && (
                            <Star size={14} fill="#f59e0b" color="#f59e0b" style={{ flexShrink: 0 }} />
                          )}
                          <span>{chats.find(c => c.id === selectedChatId)?.userName}</span>
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={handleClearChatHistory}
                        style={{
                          background: 'rgba(239, 68, 68, 0.1)',
                          color: '#ef4444',
                          border: '1px solid #fca5a5',
                          padding: '6px 12px',
                          borderRadius: 8,
                          fontSize: 12,
                          fontWeight: 700,
                          cursor: 'pointer',
                          display: 'flex',
                          alignItems: 'center',
                          gap: 6
                        }}
                        title="Faqat administrator uchun chat tarixini tozalash"
                      >
                        <Trash2 size={14} /> Chat tarixini tozalash
                      </button>
                    </div>
                    <div style={{ flex: 1, padding: 16, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 12 }}>
                      {messages.map(m => (
                        <div key={m.id} style={{ alignSelf: m.sender === 'admin' ? 'flex-end' : 'flex-start', background: m.sender === 'admin' ? 'var(--primary)' : 'var(--bg-elevated)', color: m.sender === 'admin' ? 'white' : 'var(--text-primary)', padding: '10px 14px', borderRadius: 16, maxWidth: '80%' }}>
                          {m.imageUrl && (
                            <a href={m.imageUrl} target="_blank" rel="noopener noreferrer" style={{ display: 'block', marginBottom: m.text ? 6 : 0 }}>
                              <img src={m.imageUrl} alt="Chat rasm" style={{ maxWidth: '100%', maxHeight: 240, borderRadius: 10, objectFit: 'cover' }} />
                            </a>
                          )}
                          {m.text && <div>{m.text}</div>}
                        </div>
                      ))}
                    </div>

                    {/* Admin chat image preview */}
                    {adminChatPreview && (
                      <div style={{ padding: '8px 16px', background: 'var(--bg-elevated)', borderTop: '1px solid var(--border-subtle)', display: 'flex', alignItems: 'center', gap: 10 }}>
                        <div style={{ position: 'relative' }}>
                          <img src={adminChatPreview} alt="Tanlangan rasm" style={{ width: 44, height: 44, borderRadius: 8, objectFit: 'cover' }} />
                          <button type="button" onClick={removeAdminChatFile} style={{ position: 'absolute', top: -6, right: -6, background: '#ef4444', color: 'white', borderRadius: '50%', border: 'none', width: 18, height: 18, display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}>
                            <X size={12} />
                          </button>
                        </div>
                        <div style={{ fontSize: 12, color: 'var(--text-secondary)', flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {adminChatFile?.name}
                        </div>
                      </div>
                    )}

                    <form onSubmit={handleSendAdminMessage} style={{ padding: 16, borderTop: '1px solid var(--border-subtle)', display: 'flex', gap: 8, alignItems: 'center' }}>
                      <input type="file" accept="image/*" ref={adminFileInputRef} style={{ display: 'none' }} onChange={handleAdminChatFileChange} />
                      <button
                        type="button"
                        onClick={() => adminFileInputRef.current?.click()}
                        style={{
                          background: 'var(--bg-elevated)',
                          border: '1px solid var(--border-subtle)',
                          borderRadius: 10,
                          width: 42,
                          height: 42,
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          cursor: 'pointer',
                          color: adminChatFile ? 'var(--primary)' : 'var(--text-secondary)',
                          flexShrink: 0
                        }}
                        title="Rasm yoki skrinshot yuborish"
                      >
                        <ImageIcon size={20} />
                      </button>
                      <input type="text" className="form-input" style={{ flex: 1, height: 42 }} placeholder="Javob yozing..." value={replyText} onChange={e => setReplyText(e.target.value)} />
                      <button
                        type="submit"
                        disabled={adminChatUploading || (!replyText.trim() && !adminChatFile)}
                        className="btn btn-primary"
                        style={{ height: 42, padding: '0 18px', display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0 }}
                      >
                        {adminChatUploading ? <Loader2 size={18} className="animate-spin" /> : <Send size={18} />}
                        <span>Yuborish</span>
                      </button>
                    </form>
                  </>
                ) : (
                  <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--text-muted)' }}>
                    Chatni tanlang
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* ===== RATINGS (SIFAT NAZORATI) ===== */}
        {activeTab === 'ratings' && (
          <div>
            <div className="admin-header">
              <div>
                <h1 className="admin-header-title">Sifat Nazorati va Mijoz Baholari</h1>
                <p className="admin-header-subtitle">Mijozlar tomonidan qoldirilgan baholar, izohlar va buyurtma ma'lumotlari</p>
              </div>
            </div>

            <div className="admin-card">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16, flexWrap: 'wrap', gap: 8 }}>
                <h3 className="admin-card-title" style={{ margin: 0 }}>
                  <Shield size={18}/> Barcha mijoz baholari va izohlari ({orders.filter(o => o.isRated).length})
                </h3>
                <span style={{ fontSize: 12, color: '#94a3b8' }}>
                  ℹ️ Batafsil ko'rish uchun qator ustiga bosing
                </span>
              </div>

              {orders.filter(o => o.isRated).length === 0 ? (
                <div className="empty-state" style={{ padding: '40px 20px' }}>
                  <div className="empty-state-icon">⭐</div>
                  <div className="empty-state-title">Hali baholar yo'q</div>
                  <div className="empty-state-subtitle" style={{ fontSize: 13, color: '#64748b', marginTop: 4 }}>
                    Foydalanuvchilar buyurtma qabul qilib olgach qoldirgan baholari bu yerda ko'rinadi
                  </div>
                </div>
              ) : (
                <div style={{ overflowX: 'auto' }}>
                  <table className="admin-table" style={{ width: '100%', minWidth: 720 }}>
                    <thead>
                      <tr>
                        <th style={{ width: '24%' }}>Profil ismi</th>
                        <th style={{ width: '20%' }}>Profil tel</th>
                        <th style={{ width: '16%' }}>Baho</th>
                        <th style={{ width: '25%' }}>Izoh</th>
                        <th style={{ width: '15%', textAlign: 'center' }}>Buyurtma ID</th>
                      </tr>
                    </thead>
                    <tbody>
                      {orders.filter(o => o.isRated).map(o => {
                        const customer = customers.find(c => c.uid === o.userId || (c.cleanPhone && o.accountPhone && c.cleanPhone === o.accountPhone.replace(/\D/g, '')) || (c.cleanPhone && o.userPhone && c.cleanPhone === o.userPhone.replace(/\D/g, '')));
                        const profileName = customer ? `${customer.firstName || ''} ${customer.lastName || ''}`.trim() : (o.userName || '—');
                        const profilePhone = customer?.phone || customer?.cleanPhone || o.accountPhone || o.userPhone || '—';

                        return (
                          <tr
                            key={o.id}
                            onClick={() => setSelectedRatingOrder(o)}
                            style={{ cursor: 'pointer', transition: 'all 0.15s ease' }}
                            title="Batafsil ma'lumotni ochish"
                          >
                            <td style={{ fontWeight: 600, color: '#f8fafc' }}>
                              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                                <div style={{ width: 28, height: 28, borderRadius: '50%', background: 'rgba(56, 189, 248, 0.12)', border: '1px solid rgba(56, 189, 248, 0.3)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#38bdf8', fontWeight: 700, fontSize: 11, flexShrink: 0 }}>
                                  {profileName && profileName !== '—' ? profileName.charAt(0).toUpperCase() : '?'}
                                </div>
                                <span style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: 180 }}>
                                  {profileName || '—'}
                                </span>
                              </div>
                            </td>
                            <td style={{ fontFamily: 'monospace', fontSize: 13, color: '#94a3b8' }}>
                              {profilePhone !== '—' ? formatUzPhone(profilePhone) : '—'}
                            </td>
                            <td>
                              <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                                <span style={{ color: '#f59e0b', fontSize: 14, letterSpacing: '1px' }}>
                                  {'★'.repeat(o.rating || 0)}{'☆'.repeat(5 - (o.rating || 0))}
                                </span>
                                <span style={{ fontSize: 12, fontWeight: 700, color: '#f59e0b', marginLeft: 2 }}>
                                  ({o.rating || 0})
                                </span>
                              </div>
                            </td>
                            <td style={{ color: '#cbd5e1', maxWidth: 260, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                              {o.ratingComment ? `"${o.ratingComment}"` : <span style={{ color: '#64748b', fontStyle: 'italic' }}>Izoh yo'q</span>}
                            </td>
                            <td style={{ textAlign: 'center' }}>
                              <span style={{ fontSize: 12, fontWeight: 800, fontFamily: 'monospace', color: '#38bdf8', background: 'rgba(56,189,248,0.12)', border: '1px solid rgba(56,189,248,0.3)', padding: '3px 10px', borderRadius: 8, display: 'inline-block' }}>
                                #{formatOrderId(o)}
                              </span>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}

        {/* ===== SETTINGS (ADMIN SOZLAMALARI) ===== */}
        {activeTab === 'settings' && (
          <div>
            <div className="admin-header">
              <div>
                <h1 className="admin-header-title" style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <Settings size={28} color="#0ea5e9" /> Admin Tizim Sozlamalari
                </h1>
                <p className="admin-header-subtitle">
                  Admin panelga kirish logi, paroli, telefon raqami va xavfsizlik ma'lumotlarini boshqarish
                </p>
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: 20 }}>
              {/* Form Card */}
              <div className="admin-card" style={{ background: '#0f172a', border: '1px solid #1e293b' }}>
                <h3 className="admin-card-title" style={{ color: '#38bdf8', marginBottom: 20 }}>
                  <Key size={20} /> Login va Parolni O'zgartirish
                </h3>

                <form onSubmit={handleSaveAdminSettings}>
                  {/* Admin Name */}
                  <div className="form-group" style={{ marginBottom: 16 }}>
                    <label className="form-label" style={{ color: '#e2e8f0', fontWeight: 600 }}>
                      <UserCheck size={15} style={{ display: 'inline', marginRight: 6, color: '#38bdf8' }} />
                      Admin Ismi / Unvoni
                    </label>
                    <input
                      type="text"
                      className="form-input"
                      placeholder="Masalan: Bosh Administrator"
                      value={settingName}
                      onChange={e => setSettingName(e.target.value)}
                      style={{ background: '#1e293b', borderColor: '#334155', color: '#f8fafc' }}
                    />
                  </div>

                  {/* Admin Username / Login */}
                  <div className="form-group" style={{ marginBottom: 16 }}>
                    <label className="form-label" style={{ color: '#e2e8f0', fontWeight: 600 }}>
                      <UserCheck size={15} style={{ display: 'inline', marginRight: 6, color: '#38bdf8' }} />
                      Admin Logini (Username) *
                    </label>
                    <input
                      type="text"
                      className="form-input"
                      placeholder="Masalan: admin"
                      value={settingUsername}
                      onChange={e => setSettingUsername(e.target.value)}
                      required
                      style={{ background: '#1e293b', borderColor: '#334155', color: '#f8fafc', fontWeight: 700 }}
                    />
                    <div style={{ fontSize: 11, color: '#94a3b8', marginTop: 4 }}>
                      Tizimga kirishda ishlatiladigan login nomi (standart: <code>admin</code>)
                    </div>
                  </div>

                  {/* Admin Password */}
                  <div className="form-group" style={{ marginBottom: 16 }}>
                    <label className="form-label" style={{ color: '#e2e8f0', fontWeight: 600 }}>
                      <Lock size={15} style={{ display: 'inline', marginRight: 6, color: '#38bdf8' }} />
                      Admin Paroli (Password) *
                    </label>
                    <div style={{ position: 'relative' }}>
                      <input
                        type={showSettingPassword ? 'text' : 'password'}
                        className="form-input"
                        placeholder="Yangi parol kiriting"
                        value={settingPassword}
                        onChange={e => setSettingPassword(e.target.value)}
                        required
                        style={{ background: '#1e293b', borderColor: '#334155', color: '#f8fafc', fontWeight: 700, paddingRight: 40 }}
                      />
                      <button
                        type="button"
                        onClick={() => setShowSettingPassword(!showSettingPassword)}
                        style={{ position: 'absolute', right: 12, top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', color: '#94a3b8', cursor: 'pointer' }}
                      >
                        {showSettingPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                      </button>
                    </div>
                    <div style={{ fontSize: 11, color: '#94a3b8', marginTop: 4 }}>
                      Admin panelga kirish paroli (standart: <code>admin</code>)
                    </div>
                  </div>

                  {/* Phone Number */}
                  <div className="form-group" style={{ marginBottom: 20 }}>
                    <label className="form-label" style={{ color: '#e2e8f0', fontWeight: 600 }}>
                      <Phone size={15} style={{ display: 'inline', marginRight: 6, color: '#38bdf8' }} />
                      Telefon Raqami
                    </label>
                    <input
                      type="text"
                      className="form-input"
                      placeholder="+998 90 123 45 67"
                      value={settingPhone}
                      onChange={e => setSettingPhone(e.target.value)}
                      style={{ background: '#1e293b', borderColor: '#334155', color: '#f8fafc' }}
                    />
                  </div>

                  {/* Cash Order Limit */}
                  <div className="form-group" style={{ marginBottom: 20 }}>
                    <label className="form-label" style={{ color: '#e2e8f0', fontWeight: 600 }}>
                      <Coins size={15} style={{ display: 'inline', marginRight: 6, color: '#38bdf8' }} />
                      Mijozlar Naqd Pul Limiti (so'm)
                    </label>
                    <input
                      type="text"
                      className="form-input"
                      placeholder="Masalan: 500000 yoki - (cheksiz)"
                      value={settingCashLimit}
                      onChange={e => setSettingCashLimit(e.target.value)}
                      style={{ background: '#1e293b', borderColor: '#334155', color: '#f8fafc', fontWeight: 700 }}
                    />
                    <div style={{ fontSize: 11, color: '#94a3b8', marginTop: 4 }}>
                      Cheksiz qilish uchun <code>-</code> belgisini kiriting. Masalan: <code>500000</code> kiritilsa, mijozlar 500 000 so'mdan ko'p naqd buyurtma bera olmaydi.
                    </div>
                  </div>

                  <button
                    type="submit"
                    className={`btn btn-primary ${savingSettings ? 'btn-loading' : ''}`}
                    disabled={savingSettings}
                    style={{ width: '100%', padding: '12px', background: '#0ea5e9', borderColor: '#0ea5e9', fontWeight: 700, fontSize: 15 }}
                  >
                    {savingSettings ? <span className="spinner" /> : <Save size={18} />}
                    {savingSettings ? 'Saqlanmoqda...' : 'Sozlamalarni Saqlash'}
                  </button>
                </form>
              </div>

              {/* Status / Info Card */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
                <div className="admin-card" style={{ background: '#0f172a', border: '1px solid #1e293b' }}>
                  <h3 className="admin-card-title" style={{ color: '#22c55e', marginBottom: 16, display: 'flex', alignItems: 'center', gap: 8 }}>
                    <CheckCircle2 size={20} /> Joriy Admin Ma'lumotlari
                  </h3>

                  <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '10px 14px', background: '#1e293b', borderRadius: 10 }}>
                      <span style={{ fontSize: 13, color: '#94a3b8' }}>Admin Ismi:</span>
                      <span style={{ fontWeight: 700, color: '#f8fafc' }}>{settingName || 'Bosh Administrator'}</span>
                    </div>

                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '10px 14px', background: '#1e293b', borderRadius: 10 }}>
                      <span style={{ fontSize: 13, color: '#94a3b8' }}>Admin Logini:</span>
                      <span style={{ fontWeight: 800, color: '#38bdf8', fontFamily: 'monospace', fontSize: 15 }}>{settingUsername}</span>
                    </div>

                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '10px 14px', background: '#1e293b', borderRadius: 10 }}>
                      <span style={{ fontSize: 13, color: '#94a3b8' }}>Admin Paroli:</span>
                      <span style={{ fontWeight: 800, color: '#a855f7', fontFamily: 'monospace', fontSize: 15 }}>
                        {showSettingPassword ? settingPassword : '•'.repeat(Math.max(6, settingPassword.length))}
                      </span>
                    </div>

                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '10px 14px', background: '#1e293b', borderRadius: 10 }}>
                      <span style={{ fontSize: 13, color: '#94a3b8' }}>Telefon Raqami:</span>
                      <span style={{ fontWeight: 700, color: '#f8fafc' }}>{settingPhone || '—'}</span>
                    </div>

                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '10px 14px', background: '#1e293b', borderRadius: 10 }}>
                      <span style={{ fontSize: 13, color: '#94a3b8' }}>Xavfsizlik Roli:</span>
                      <span style={{ fontWeight: 700, color: '#22c55e', background: 'rgba(34,197,94,0.15)', padding: '2px 10px', borderRadius: 6, fontSize: 12 }}>
                        🛡️ Super Admin
                      </span>
                    </div>
                  </div>
                </div>

                {/* Security Tips */}
                <div className="admin-card" style={{ background: '#0f172a', border: '1px solid #0ea5e930' }}>
                  <h4 style={{ color: '#0ea5e9', fontSize: 14, fontWeight: 700, marginTop: 0, marginBottom: 8 }}>
                    💡 Xavfsizlik bo'yicha maslahatlar
                  </h4>
                  <ul style={{ margin: 0, paddingLeft: 18, fontSize: 13, color: '#94a3b8', lineHeight: 1.6 }}>
                    <li>Login va parolni o'zgartirgandan so'ng yangi login orqali kirasiz.</li>
                    <li>Parolingizni kamida 6 xonali va murakkabroq belgilardan iborat qiling.</li>
                    <li>Do'kon va muhim amallarni o'chirishda adminning haqiqiy kirish paroli ishlatiladi.</li>
                  </ul>
                </div>
              </div>
            </div>

            {/* Sub-Admins Section */}
            <div className="admin-card" style={{ background: '#0f172a', border: '1px solid #1e293b', marginTop: 24 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12, marginBottom: 20, borderBottom: '1px solid #1e293b', paddingBottom: 14 }}>
                <div>
                  <h3 className="admin-card-title" style={{ color: '#38bdf8', margin: 0, display: 'flex', alignItems: 'center', gap: 8 }}>
                    <ShieldCheck size={22} color="#0ea5e9" /> Yordamchi Adminlar Boshqaruvi
                  </h3>
                  <p style={{ margin: '4px 0 0 0', fontSize: 13, color: '#94a3b8' }}>
                    Yangi yordamchi admin qo'shish, ruxsatlarni sozlash va mavjud adminlarni boshqarish
                  </p>
                </div>

                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => {
                    setSubAdminToEdit(null);
                    setShowSubAdminModal(true);
                  }}
                  style={{ background: '#0ea5e9', borderColor: '#0ea5e9', display: 'flex', alignItems: 'center', gap: 8, padding: '10px 18px', fontWeight: 700 }}
                >
                  <UserPlus size={18} /> Yordamchi Admin Qo'shish
                </button>
              </div>

              {subAdmins.length === 0 ? (
                <div className="empty-state" style={{ padding: '30px 20px', background: '#1e293b', borderRadius: 12 }}>
                  <div className="empty-state-icon">🛡️</div>
                  <div className="empty-state-title" style={{ color: '#f8fafc' }}>Hali yordamchi adminlar qo'shilmagan</div>
                  <div className="empty-state-text" style={{ color: '#94a3b8' }}>
                    "Yordamchi Admin Qo'shish" tugmasini bosib yangi profil yarating va ruxsatlar bering
                  </div>
                </div>
              ) : (
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: 16 }}>
                  {subAdmins.map(sub => (
                    <div key={sub.id} style={{ background: '#1e293b', border: '1px solid #334155', borderRadius: 12, padding: 16, display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
                      <div>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 10 }}>
                          <div>
                            <div style={{ fontWeight: 800, fontSize: 16, color: '#f8fafc' }}>👤 {sub.name}</div>
                            <div style={{ fontSize: 13, color: '#38bdf8', fontWeight: 700 }}>Login: @{sub.username}</div>
                            {sub.phone && <div style={{ fontSize: 12, color: '#94a3b8', marginTop: 2 }}>📞 {sub.phone}</div>}
                          </div>
                          <span style={{ background: 'rgba(14, 165, 233, 0.2)', color: '#38bdf8', padding: '3px 8px', borderRadius: 6, fontSize: 11, fontWeight: 700 }}>
                            Yordamchi Admin
                          </span>
                        </div>

                        {/* Permissions Tags */}
                        <div style={{ borderTop: '1px solid #334155', paddingTop: 10, marginTop: 10 }}>
                          <div style={{ fontSize: 11, fontWeight: 700, color: '#94a3b8', marginBottom: 6 }}>RUXSATLAR:</div>
                          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                            <span style={{ fontSize: 10, fontWeight: 700, padding: '2px 6px', borderRadius: 4, background: sub.permissions?.addStore ? 'rgba(34,197,94,0.15)' : 'rgba(239,68,68,0.15)', color: sub.permissions?.addStore ? '#22c55e' : '#ef4444' }}>
                              Do'kon: {sub.permissions?.addStore ? 'ON' : 'OFF'}
                            </span>
                            <span style={{ fontSize: 10, fontWeight: 700, padding: '2px 6px', borderRadius: 4, background: sub.permissions?.addProduct ? 'rgba(34,197,94,0.15)' : 'rgba(239,68,68,0.15)', color: sub.permissions?.addProduct ? '#22c55e' : '#ef4444' }}>
                              Mahsulot: {sub.permissions?.addProduct ? 'ON' : 'OFF'}
                            </span>
                            <span style={{ fontSize: 10, fontWeight: 700, padding: '2px 6px', borderRadius: 4, background: sub.permissions?.manageOrders ? 'rgba(34,197,94,0.15)' : 'rgba(239,68,68,0.15)', color: sub.permissions?.manageOrders ? '#22c55e' : '#ef4444' }}>
                              Buyurtma: {sub.permissions?.manageOrders ? 'ON' : 'OFF'}
                            </span>
                            <span style={{ fontSize: 10, fontWeight: 700, padding: '2px 6px', borderRadius: 4, background: sub.permissions?.manageUsers ? 'rgba(34,197,94,0.15)' : 'rgba(239,68,68,0.15)', color: sub.permissions?.manageUsers ? '#22c55e' : '#ef4444' }}>
                              Kuryerlar: {sub.permissions?.manageUsers ? 'ON' : 'OFF'}
                            </span>
                            <span style={{ fontSize: 10, fontWeight: 700, padding: '2px 6px', borderRadius: 4, background: sub.permissions?.manageReceipts ? 'rgba(34,197,94,0.15)' : 'rgba(239,68,68,0.15)', color: sub.permissions?.manageReceipts ? '#22c55e' : '#ef4444' }}>
                              Cheklar: {sub.permissions?.manageReceipts ? 'ON' : 'OFF'}
                            </span>
                          </div>
                        </div>
                      </div>

                      <div style={{ display: 'flex', gap: 8, marginTop: 14, borderTop: '1px solid #334155', paddingTop: 10 }}>
                        <button
                          type="button"
                          className="btn btn-outline btn-sm"
                          style={{ flex: 1, borderColor: '#0ea5e9', color: '#0ea5e9' }}
                          onClick={() => {
                            setSubAdminToEdit(sub);
                            setShowSubAdminModal(true);
                          }}
                        >
                          <Edit3 size={14}/> Tahrirlash
                        </button>
                        <button
                          type="button"
                          className="btn btn-danger btn-sm"
                          onClick={() => handleDeleteSubAdmin(sub.id!)}
                        >
                          <Trash2 size={14}/>
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Database Migration & Backup Card inside Settings */}
            <DatabaseMigrationCard
              onRefreshAllData={() => {
                loadProducts();
                loadStores();
                loadCategories();
                loadCourierUsers();
                loadOrders();
                loadCustomers();
              }}
            />

            {/* Tizimni Tozalash (System Purge & Test Data Cleanup) */}
            <SystemPurgeCard
              adminSettings={adminSettings}
              settingPassword={settingPassword}
              settingDeletePin={settingDeletePin}
              subAdminPassword={subAdminSession?.password}
              onRefreshAllData={() => {
                loadProducts();
                loadStores();
                loadCategories();
                loadCourierUsers();
                loadOrders();
                loadCustomers();
                loadSubAdminsData();
              }}
            />
          </div>
        )}

      {/* Map Picker Modal */}
      <MapPickerModal
        isOpen={showMapModal}
        onClose={() => setShowMapModal(false)}
        initialLocation={mapPickerTarget === 'edit' ? (editStoreLocation || storeLocation) : storeLocation}
        onSelectLocation={(loc, addr) => {
          if (mapPickerTarget === 'edit') {
            setEditStoreLocation(loc);
          } else {
            setStoreLocation(loc);
            if (addr) setStoreAddress(addr.slice(0, 64));
          }
        }}
      />

      {/* Store Detail & Edit Modal (Global for both stores tab and moliya/finance tab) */}
      <StoreDetailModal
        isOpen={showStoreModal}
        store={selectedStoreModal}
        currentStandardFee={parseInt(settingDeliveryFee || '15000', 10)}
        currentStandardCommission={parseFloat(settingDefaultCommission || '10')}
        currentStandardMin={settingMinOrderAmount !== '-' && Number(settingMinOrderAmount) > 0 ? Number(settingMinOrderAmount) : null}
        currentStandardMax={settingMaxOrderAmount !== '-' && Number(settingMaxOrderAmount) > 0 ? Number(settingMaxOrderAmount) : null}
        pendingPriceCount={selectedStoreModal ? pendingPriceProducts.filter(p => p.storeId === selectedStoreModal.id || (selectedStoreModal.kodi && String(p.storeId) === String(selectedStoreModal.kodi))).length : 0}
        onViewPendingPrices={() => {
          if (selectedStoreModal) {
            setSelectedProductStoreFilter(selectedStoreModal.id!);
            setShowOnlyPendingPrice(true);
            setActiveTab('products');
            setShowStoreModal(false);
          }
        }}
        onClose={() => {
          setShowStoreModal(false);
          setSelectedStoreModal(null);
        }}
        onUpdate={handleUpdateStore}
        onDeleteRequest={handleRequestDeleteStore}
        onOpenMapPicker={() => {
          setMapPickerTarget('edit');
          setShowMapModal(true);
        }}
        selectedMapLocation={mapPickerTarget === 'edit' ? editStoreLocation : null}
      />

      {/* Admin Delete Password Modal */}
      <DeleteConfirmPasswordModal
        isOpen={showDeletePasswordModal}
        storeName={storeToDelete?.name || ''}
        onClose={() => {
          setShowDeletePasswordModal(false);
          setStoreToDelete(null);
        }}
        onConfirm={handleConfirmDeleteWithPassword}
      />

      {/* SubAdmin Modal */}
      <SubAdminModal
        isOpen={showSubAdminModal}
        subAdminToEdit={subAdminToEdit}
        onClose={() => {
          setShowSubAdminModal(false);
          setSubAdminToEdit(null);
        }}
        onSuccess={loadSubAdminsData}
      />

      {/* Add Category Modal */}
      <AddCategoryModal
        isOpen={showAddCategoryModal}
        stores={stores}
        onClose={() => setShowAddCategoryModal(false)}
        onSuccess={loadCategories}
      />

      {/* Product Detail Modal */}
      <ProductDetailModal
        isOpen={Boolean(selectedProductForDetail)}
        product={selectedProductForDetail?.product || null}
        productIndex={selectedProductForDetail?.index || 0}
        stores={stores}
        categories={categories}
        onClose={() => setSelectedProductForDetail(null)}
        onRefresh={loadProducts}
      />

      {/* Courier Detail Modal */}
      <CourierDetailModal
        isOpen={Boolean(selectedCourierModal)}
        courier={selectedCourierModal}
        courierIndex={courierUsers.findIndex(c => c.id === selectedCourierModal?.id) + 1}
        onClose={() => setSelectedCourierModal(null)}
        onRefresh={loadCourierUsers}
      />

      {/* Rating Detail Modal (Sifat nazorati) */}
      <RatingDetailModal
        isOpen={Boolean(selectedRatingOrder)}
        order={selectedRatingOrder}
        stores={stores}
        courierUsers={courierUsers}
        customers={customers}
        onClose={() => setSelectedRatingOrder(null)}
      />

      </main>
    </div>
  );
};

export default AdminPage;
