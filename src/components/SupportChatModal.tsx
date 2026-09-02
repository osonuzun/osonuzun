import React, { useState, useRef, useEffect } from 'react';
import { MessageSquare, X, Send, Image as ImageIcon, Loader2 } from 'lucide-react';
import { Message } from '../types';
import { sendMessage } from '../firebase/firestore';
import { uploadChatImage } from '../firebase/storage';

interface SupportChatModalProps {
  isOpen: boolean;
  onClose: () => void;
  chatId: string;
  userId: string;
  userName: string;
  messages: Message[];
}

export const SupportChatModal: React.FC<SupportChatModalProps> = ({
  isOpen,
  onClose,
  chatId,
  userId,
  userName,
  messages
}) => {
  const [chatInput, setChatInput] = useState('');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (isOpen) {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [isOpen, messages]);

  if (!isOpen) return null;

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      const file = e.target.files[0];
      setSelectedFile(file);
      setPreviewUrl(URL.createObjectURL(file));
    }
  };

  const removeSelectedFile = () => {
    setSelectedFile(null);
    setPreviewUrl(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if ((!chatInput.trim() && !selectedFile) || uploading) return;

    try {
      setUploading(true);
      let uploadedImageUrl = '';

      if (selectedFile) {
        uploadedImageUrl = await uploadChatImage(selectedFile);
      }

      await sendMessage(
        chatId,
        userId,
        userName,
        chatInput.trim(),
        'user',
        uploadedImageUrl || undefined
      );

      setChatInput('');
      removeSelectedFile();
    } catch (err) {
      console.error('Xabar yuborishda xato:', err);
      alert('Xabar yuborishda xatolik yuz berdi. Qayta urinib ko\'ring.');
    } finally {
      setUploading(false);
    }
  };

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(0, 0, 0, 0.65)',
        backdropFilter: 'blur(6px)',
        WebkitBackdropFilter: 'blur(6px)',
        zIndex: 9999,
        display: 'flex',
        alignItems: 'flex-end',
        justifyContent: 'center',
        padding: 0
      }}
      onClick={onClose}
    >
      <div
        style={{
          width: '100%',
          maxWidth: 480,
          height: '82vh',
          maxHeight: '88vh',
          background: 'var(--bg-card)',
          borderRadius: '24px 24px 0 0',
          display: 'flex',
          flexDirection: 'column',
          boxShadow: '0 -10px 40px rgba(0,0,0,0.3)',
          overflow: 'hidden',
          animation: 'slideUp 0.25s ease-out'
        }}
        onClick={e => e.stopPropagation()}
      >
        {/* Header */}
        <div
          style={{
            padding: '14px 18px',
            background: 'linear-gradient(135deg, #0ea5e9 0%, #0284c7 100%)',
            color: 'white',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            boxShadow: '0 2px 8px rgba(0,0,0,0.1)'
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div style={{ background: 'rgba(255,255,255,0.2)', padding: 6, borderRadius: '50%' }}>
              <MessageSquare size={18} color="white" />
            </div>
            <div>
              <div style={{ fontWeight: 800, fontSize: 15 }}>Yordam markazi</div>
              <div style={{ fontSize: 11, opacity: 0.9 }}>Administratorlar bilan muloqot</div>
            </div>
          </div>
          <button
            style={{
              background: 'rgba(255,255,255,0.25)',
              border: 'none',
              color: 'white',
              borderRadius: '50%',
              width: 30,
              height: 30,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer',
              transition: 'background 0.2s'
            }}
            onClick={onClose}
          >
            <X size={18} />
          </button>
        </div>

        {/* Message area */}
        <div
          style={{
            flex: 1,
            padding: '16px',
            overflowY: 'auto',
            display: 'flex',
            flexDirection: 'column',
            gap: 12,
            background: 'var(--bg-base)'
          }}
        >
          {messages.length === 0 ? (
            <div style={{ textAlign: 'center', color: 'var(--text-muted)', marginTop: 60, padding: 20 }}>
              <div style={{ fontSize: 40, marginBottom: 10 }}>💬</div>
              <div style={{ fontWeight: 700, fontSize: 15, color: 'var(--text-primary)', marginBottom: 4 }}>
                Savollaringiz bormi?
              </div>
              <div style={{ fontSize: 13 }}>
                Bizga matn shaklida yoki skrinshot yuborishingiz mumkin!
              </div>
            </div>
          ) : (
            messages.map((m, idx) => {
              const isUser = m.sender === 'user';
              return (
                <div
                  key={m.id || idx}
                  style={{
                    alignSelf: isUser ? 'flex-end' : 'flex-start',
                    background: isUser ? 'var(--primary)' : 'var(--bg-card)',
                    color: isUser ? '#ffffff' : 'var(--text-primary)',
                    border: isUser ? 'none' : '1px solid var(--border-subtle)',
                    padding: '10px 14px',
                    borderRadius: isUser ? '18px 18px 4px 18px' : '18px 18px 18px 4px',
                    maxWidth: '82%',
                    fontSize: 14,
                    lineHeight: 1.4,
                    boxShadow: '0 2px 6px rgba(0,0,0,0.04)'
                  }}
                >
                  {m.imageUrl && (
                    <a
                      href={m.imageUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      style={{ display: 'block', marginBottom: m.text ? 8 : 0 }}
                    >
                      <img
                        src={m.imageUrl}
                        alt="Skrinshot"
                        style={{
                          maxWidth: '100%',
                          maxHeight: 220,
                          borderRadius: 12,
                          objectFit: 'cover',
                          display: 'block'
                        }}
                      />
                    </a>
                  )}
                  {m.text && <div>{m.text}</div>}
                </div>
              );
            })
          )}
          <div ref={messagesEndRef} />
        </div>

        {/* Selected file preview bar */}
        {previewUrl && (
          <div
            style={{
              padding: '8px 14px',
              background: 'var(--bg-card)',
              borderTop: '1px solid var(--border-subtle)',
              display: 'flex',
              alignItems: 'center',
              gap: 10
            }}
          >
            <div style={{ position: 'relative' }}>
              <img
                src={previewUrl}
                alt="Tanlangan rasm"
                style={{ width: 48, height: 48, borderRadius: 8, objectFit: 'cover' }}
              />
              <button
                type="button"
                onClick={removeSelectedFile}
                style={{
                  position: 'absolute',
                  top: -6,
                  right: -6,
                  background: '#ef4444',
                  color: 'white',
                  borderRadius: '50%',
                  border: 'none',
                  width: 18,
                  height: 18,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  cursor: 'pointer'
                }}
              >
                <X size={12} />
              </button>
            </div>
            <div style={{ fontSize: 12, color: 'var(--text-secondary)', flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              {selectedFile?.name}
            </div>
          </div>
        )}

        {/* Form Input Bar (ALWAYS PINNED AND VISIBLE) */}
        <form
          onSubmit={handleSend}
          style={{
            padding: '12px 14px',
            borderTop: '1px solid var(--border-subtle)',
            background: 'var(--bg-card)',
            display: 'flex',
            alignItems: 'center',
            gap: 8
          }}
        >
          <input
            type="file"
            accept="image/*"
            ref={fileInputRef}
            style={{ display: 'none' }}
            onChange={handleFileChange}
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            style={{
              background: 'var(--bg-elevated)',
              border: '1px solid var(--border-subtle)',
              borderRadius: 12,
              width: 42,
              height: 42,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer',
              color: selectedFile ? 'var(--primary)' : 'var(--text-secondary)',
              flexShrink: 0
            }}
            title="Skrinshot yoki rasm biriktirish"
          >
            <ImageIcon size={20} />
          </button>

          <input
            type="text"
            className="form-input"
            style={{
              flex: 1,
              height: 42,
              fontSize: 14,
              borderRadius: 12,
              padding: '0 12px'
            }}
            placeholder="Xabaringizni yozing..."
            value={chatInput}
            onChange={e => setChatInput(e.target.value)}
          />

          <button
            type="submit"
            disabled={uploading || (!chatInput.trim() && !selectedFile)}
            className="btn btn-primary"
            style={{
              height: 42,
              width: 44,
              padding: 0,
              borderRadius: 12,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0
            }}
          >
            {uploading ? (
              <Loader2 size={18} className="animate-spin" />
            ) : (
              <Send size={18} />
            )}
          </button>
        </form>
      </div>
    </div>
  );
};
