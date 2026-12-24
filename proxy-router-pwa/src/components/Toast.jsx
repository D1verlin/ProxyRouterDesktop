import { Check, AlertCircle, Info } from 'lucide-react';
import styles from './Toast.module.css';

export default function Toast({ toast }) {
  if (!toast?.msg) return null;
  const Icon = toast.type === 'error' ? AlertCircle : toast.type === 'info' ? Info : Check;
  return (
    <div className={`${styles.toast} ${styles[toast.type || 'success']}`} role="status" aria-live="polite">
      <Icon size={15} />
      <span>{toast.msg}</span>
    </div>
  );
}
