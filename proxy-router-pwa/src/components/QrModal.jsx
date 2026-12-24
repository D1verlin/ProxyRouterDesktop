import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { X, Copy, Check } from 'lucide-react';
import styles from './QrModal.module.css';

export default function QrModal({ title, value, onClose }) {
  const [dataUrl, setDataUrl] = useState('');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!value) return;
    QRCode.toDataURL(value, {
      width: 260,
      margin: 2,
      color: { dark: '#0D0D0C', light: '#FFFFFF' },
    })
      .then(setDataUrl)
      .catch(() => {});
  }, [value]);

  if (!value) return null;

  const handleCopy = () => {
    navigator.clipboard?.writeText(value);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div className={styles.overlay} onClick={onClose}>
      <div className={styles.sheet} onClick={e => e.stopPropagation()}>
        <div className={styles.header}>
          <span className={styles.title}>{title}</span>
          <button className="btn-icon" onClick={onClose} aria-label="Close">
            <X size={18} />
          </button>
        </div>

        <div className={styles.qrBox}>
          {dataUrl ? (
            <img src={dataUrl} alt="QR Code" className={styles.qrImg} />
          ) : (
            <div className={styles.loading}>Generating QR...</div>
          )}
        </div>

        <div className={`${styles.urlPreview} mono selectable`}>{value}</div>

        <button className="btn-primary" style={{ width: '100%' }} onClick={handleCopy}>
          {copied ? <Check size={16} /> : <Copy size={16} />}
          {copied ? 'Скопировано' : 'Копировать ссылку'}
        </button>
      </div>
    </div>
  );
}
