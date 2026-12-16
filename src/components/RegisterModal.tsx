import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Phone, Lock, User as UserIcon, X, Eye, EyeOff, UserPlus, AlertCircle } from 'lucide-react';
import { UzunshopLogo } from './UzunshopLogo';
import { registerUser } from '../firebase/auth';
import { isPhoneRegistered, saveUserProfile, ensureUserDocOnAuth, isInitialAdmin, isUserDeleted } from '../firebase/firestore';
import { formatUzPhone, buildCustomerEmail } from '../utils/validators';
import toast from 'react-hot-toast';

interface RegisterModalProps {
  onClose: () => void;
  onOpenLogin: () => void;
}

const RegisterModal: React.FC<RegisterModalProps> = ({ onClose, onOpenLogin }) => {
  const navigate = useNavigate();
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [phone, setPhone] = useState('+998 ');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [phoneAlreadyRegistered, setPhoneAlreadyRegistered] = useState(false);

  // Close modal on Escape key press
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  // Phone masking function: +998 (XX) XXX-XX-XX
  const handlePhoneChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setPhone(formatUzPhone(e.target.value));
  };

  // Check phone uniqueness
  useEffect(() => {
    const cleanDigits = phone.replace(/\D/g, '');
    if (cleanDigits.length === 12) {
      isPhoneRegistered(phone).then((registered) => {
        setPhoneAlreadyRegistered(registered);
      });
    } else {
      setPhoneAlreadyRegistered(false);
    }
  }, [phone]);

  // Ism: Only letters (no numbers or symbols allowed)
  const handleFirstNameChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value;
    // Allow Latin and Cyrillic letters, spaces, and apostrophes only
    const lettersOnly = value.replace(/[^a-zA-Zа-яА-ЯЎўҚқҒғҲҳ\sʻʼ']/g, '');
    setFirstName(lettersOnly);
  };

  // Familiya: Only letters (no numbers or symbols allowed)
  const handleLastNameChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value;
    const lettersOnly = value.replace(/[^a-zA-Zа-яА-ЯЎўҚқҒғҲҳ\sʻʼ']/g, '');
    setLastName(lettersOnly);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    // 1. Ism & Familiya check
    if (!firstName.trim()) {
      setError('Iltimos, ismingizni kiriting!');
      return;
    }
    if (!lastName.trim()) {
      setError('Iltimos, familiyangizni kiriting!');
      return;
    }

    // 2. Phone check
    const cleanPhoneDigits = phone.replace(/\D/g, '');
    if (cleanPhoneDigits.length < 12) {
      setError('Iltimos, telefon raqamingizni to\'liq kiriting! (+998 XX XXX-XX-XX)');
      return;
    }

    if (phoneAlreadyRegistered) {
      setError('Ushbu tel raqam tizimda mavjud, boshqa raqam kiriting');
      return;
    }

    // 3. Password check (kamida 6 belgi)
    if (password.length < 6 || password.length > 16) {
      setError('Parol kamida 6 ta belgidan iborat bo\'lishi kerak!');
      return;
    }

    // 4. Confirm password check
    if (password !== confirmPassword) {
      setError('Parollar mos kelmadi! Iltimos, qayta kiriting va eslab qoling.');
      return;
    }

    setLoading(true);

    try {
      // Fresh DB uniqueness verification right before creating Auth user
      const isTakenNow = await isPhoneRegistered(phone);
      if (isTakenNow) {
        setPhoneAlreadyRegistered(true);
        setError('Ushbu tel raqam tizimda mavjud, boshqa raqam kiriting');
        setLoading(false);
        return;
      }

      const fullName = `${firstName.trim()} ${lastName.trim()}`;
      let generatedEmail = buildCustomerEmail(cleanPhoneDigits);
      let user;

      try {
        user = await registerUser(generatedEmail, password, fullName);
      } catch (regErr: unknown) {
        const regCode = (regErr as { code?: string })?.code;
        if (regCode === 'auth/email-already-in-use') {
          // Phone is verified FREE in Firestore, so the Auth entry is an orphan from an older deletion.
          // Allocate a clean @ou.uz alias so the freed phone number can re-register seamlessly.
          const aliasSuffix = Date.now().toString(36).slice(-4);
          generatedEmail = buildCustomerEmail(cleanPhoneDigits, aliasSuffix);
          user = await registerUser(generatedEmail, password, fullName);
        } else {
          throw regErr;
        }
      }

      const isAdmin = isInitialAdmin(generatedEmail);

      // Save detailed profile doc in Firestore & LocalStorage
      await saveUserProfile({
        uid: user.uid,
        firstName: firstName.trim(),
        lastName: lastName.trim(),
        phone,
        cleanPhone: cleanPhoneDigits,
        email: generatedEmail,
        password: password,
        role: isAdmin ? 'admin' : 'user',
      });

      await ensureUserDocOnAuth(user, {
        firstName: firstName.trim(),
        lastName: lastName.trim(),
        phone,
        cleanPhone: cleanPhoneDigits,
        email: generatedEmail,
        role: isAdmin ? 'admin' : 'user',
      });

      // Save active customer profile in localStorage
      localStorage.setItem('userProfile', JSON.stringify({
        firstName: firstName.trim(),
        lastName: lastName.trim(),
        phone,
        email: generatedEmail,
        role: isAdmin ? 'admin' : 'user',
      }));

      toast.success('Ro\'yxatdan muvaffaqiyatli o\'tdingiz! 🎉');
      if (isAdmin) {
        navigate('/adminpage');
      } else {
        navigate('/userpage');
      }
      onClose();
    } catch (err: unknown) {
      const firebaseError = err as { code?: string };
      if (firebaseError.code === 'auth/email-already-in-use') {
        setError('Ushbu telefon raqami (hisob) allaqachon ro\'yxatdan o\'tgan');
      } else if (firebaseError.code === 'auth/weak-password') {
        setError('Parol juda ham zaif');
      } else {
        setError('Ro\'yxatdan o\'tish muvaffaqiyatsiz. Qayta urinib ko\'ring.');
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="modal-overlay" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal" style={{ maxWidth: 440, width: '95%', padding: '28px 24px', borderRadius: 20 }}>
        <button
          className="modal-close"
          onClick={onClose}
          id="register-modal-close"
          title="Yopish (ESC)"
          aria-label="Yopish"
        >
          <X size={20} strokeWidth={2.5} />
        </button>

        <div className="modal-logo" style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: 12 }}>
          <div className="navbar-logo-icon" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', width: '38px', height: '38px', borderRadius: '10px', padding: '2px', background: 'rgba(2, 132, 199, 0.08)' }}>
            <UzunshopLogo size={34} />
          </div>
          <span className="navbar-logo-text" style={{ fontSize: 18, fontWeight: 900 }}>OsonUzun</span>
        </div>
        <h2 className="modal-title" style={{ fontSize: 22, fontWeight: 800 }}>Ro'yxatdan o'ting</h2>
        <p className="modal-subtitle" style={{ fontSize: 13, color: '#64748b', marginBottom: 20 }}>
          Yangi hisob yarating va xaridlarni boshlang
        </p>

        <form onSubmit={handleSubmit} id="register-form" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          
          {/* 1. TEL (Phone mask + uniqueness check) */}
          <div className="form-group">
            <label className="form-label" style={{ fontWeight: 800, fontSize: 13, marginBottom: 4, display: 'block', color: '#0369a1' }}>
              1. Tel (Telefon raqam)
            </label>
            <div className="form-input-icon" style={{ position: 'relative' }}>
              <Phone size={16} className="input-icon" style={{ color: phoneAlreadyRegistered ? '#ef4444' : '#0284c7' }} />
              <input
                id="register-phone-input"
                type="text"
                className="form-input"
                placeholder="+998 (90) 123-45-67"
                value={phone}
                onChange={handlePhoneChange}
                required
                style={{
                  borderColor: phoneAlreadyRegistered ? '#ef4444' : undefined,
                  backgroundColor: phoneAlreadyRegistered ? '#fef2f2' : undefined
                }}
              />
            </div>

            {/* Red text announcement if phone number is already registered */}
            {phoneAlreadyRegistered && (
              <div
                id="phone-registered-error-announcement"
                style={{
                  color: '#dc2626',
                  backgroundColor: '#fee2e2',
                  border: '1px solid #fca5a5',
                  borderRadius: 8,
                  padding: '8px 12px',
                  fontSize: 12,
                  fontWeight: 700,
                  marginTop: 6,
                  display: 'flex',
                  alignItems: 'center',
                  gap: 6,
                  lineHeight: 1.4
                }}
              >
                <AlertCircle size={15} style={{ flexShrink: 0, color: '#dc2626' }} />
                <span>Ushbu tel raqam tizimda mavjud, boshqa raqam kiriting</span>
              </div>
            )}
          </div>

          {/* 4. ISM (Letters only) */}
          <div className="form-group">
            <label className="form-label" style={{ fontWeight: 800, fontSize: 13, marginBottom: 4, display: 'block', color: '#0369a1' }}>
              4. Ism (faqat harflar)
            </label>
            <div className="form-input-icon">
              <UserIcon size={16} className="input-icon" style={{ color: '#0284c7' }} />
              <input
                id="register-firstname-input"
                type="text"
                className="form-input"
                placeholder="Ismingizni kiriting"
                value={firstName}
                onChange={handleFirstNameChange}
                required
              />
            </div>
          </div>

          {/* 5. FAMILIYA (Letters only) */}
          <div className="form-group">
            <label className="form-label" style={{ fontWeight: 800, fontSize: 13, marginBottom: 4, display: 'block', color: '#0369a1' }}>
              5. Familiya (faqat harflar)
            </label>
            <div className="form-input-icon">
              <UserIcon size={16} className="input-icon" style={{ color: '#0284c7' }} />
              <input
                id="register-lastname-input"
                type="text"
                className="form-input"
                placeholder="Familiyangizni kiriting"
                value={lastName}
                onChange={handleLastNameChange}
                required
              />
            </div>
          </div>

          {/* 2. PAROL (Kamida 6 ta belgi) */}
          <div className="form-group">
            <label className="form-label" style={{ fontWeight: 800, fontSize: 13, marginBottom: 4, display: 'block', color: '#0369a1' }}>
              2. Parol (kamida 6 ta belgi)
            </label>
            <div className="form-input-icon" style={{ position: 'relative' }}>
              <Lock size={16} className="input-icon" style={{ color: '#0284c7' }} />
              <input
                id="register-password-input"
                type={showPassword ? 'text' : 'password'}
                className="form-input"
                placeholder="Kamida 6 ta belgi"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                maxLength={16}
                required
                style={{ paddingRight: 42 }}
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                style={{
                  position: 'absolute',
                  right: 14,
                  top: '50%',
                  transform: 'translateY(-50%)',
                  background: 'none',
                  border: 'none',
                  color: 'var(--text-muted)',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                }}
              >
                {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            </div>
          </div>

          {/* 3. PAROLNI QAYTA KIRITING VA ESLAB QOLING */}
          <div className="form-group">
            <label className="form-label" style={{ fontWeight: 700, fontSize: 13, marginBottom: 4, display: 'block' }}>
              3. Parolni qayta kiriting va eslab qoling
            </label>
            <div className="form-input-icon" style={{ position: 'relative' }}>
              <Lock size={16} className="input-icon" />
              <input
                id="register-confirm-password-input"
                type={showConfirmPassword ? 'text' : 'password'}
                className="form-input"
                placeholder="Parolni qayta kiriting"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                maxLength={16}
                required
                style={{ paddingRight: 42 }}
              />
              <button
                type="button"
                onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                style={{
                  position: 'absolute',
                  right: 14,
                  top: '50%',
                  transform: 'translateY(-50%)',
                  background: 'none',
                  border: 'none',
                  color: 'var(--text-muted)',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                }}
              >
                {showConfirmPassword ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            </div>
          </div>

          {error && (
            <div className="form-error" style={{ marginBottom: 4, padding: '10px 14px', borderRadius: 10, background: '#fee2e2', color: '#dc2626', fontSize: 13, fontWeight: 700 }}>
              ⚠️ {error}
            </div>
          )}

          <button
            id="register-submit-btn"
            type="submit"
            className={`btn btn-primary btn-lg ${loading ? 'btn-loading' : ''}`}
            style={{ width: '100%', borderRadius: 12, padding: 12, fontWeight: 800, fontSize: 15, marginTop: 4 }}
            disabled={loading || phoneAlreadyRegistered}
          >
            {loading ? <span className="spinner" /> : <UserPlus size={18} />}
            {loading ? 'Ro\'yxatdan o\'tilmoqda...' : 'Ro\'yxatdan o\'tish'}
          </button>
        </form>

        <div className="form-footer" style={{ marginTop: 18, fontSize: 13 }}>
          Hisobingiz bormi?{' '}
          <span className="form-link" onClick={onOpenLogin} id="go-to-login-link" style={{ fontWeight: 800, color: '#0284c7', cursor: 'pointer' }}>
            Kirish
          </span>
        </div>
      </div>
    </div>
  );
};

export default RegisterModal;

