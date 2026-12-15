import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { AlertCircle, CheckCircle2, Info, X } from "lucide-react";

export interface ToastProps {
  message: string | null | undefined;
  tone?: "success" | "error" | "info" | string;
  type?: "success" | "error" | "info" | string;
  onClose?: () => void;
}

export default function Toast({
  message,
  tone = "success",
  type,
  onClose,
}: ToastProps) {
  const [dismissedMessage, setDismissedMessage] = useState<string | null>(null);

  useEffect(() => {
    setDismissedMessage(null);
  }, [message, tone, type]);

  if (!message || dismissedMessage === message) return null;

  const rawTone = (type || tone || "success").toLowerCase();
  const selectedTone = (rawTone === "error" || rawTone === "info" ? rawTone : "success") as
    | "error"
    | "info"
    | "success";

  const toneConfig = {
    error: {
      container:
        "border-red-500/60 bg-stone-950/95 text-red-50 shadow-2xl backdrop-blur-md",
      icon: <AlertCircle className="w-4 h-4 text-red-400 shrink-0" />,
    },
    info: {
      container:
        "border-[var(--gold)]/60 bg-stone-950/95 text-amber-50 shadow-2xl backdrop-blur-md",
      icon: <Info className="w-4 h-4 text-[var(--gold)] shrink-0" />,
    },
    success: {
      container:
        "border-emerald-500/60 bg-stone-950/95 text-emerald-50 shadow-2xl backdrop-blur-md",
      icon: <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />,
    },
  }[selectedTone];

  const handleDismiss = () => {
    if (onClose) onClose();
    else setDismissedMessage(message);
  };

  const node = (
    <div
      className={`fixed top-20 z-[9999] rtl:left-6 rtl:right-auto ltr:right-6 max-w-md rounded-xl border px-4 py-3 shadow-2xl flex items-center gap-3 animate-in fade-in slide-in-from-top-2 duration-200 pointer-events-auto ${toneConfig.container}`}
      role="status"
      aria-live="polite"
    >
      {toneConfig.icon}
      <div className="flex-1 text-xs font-semibold leading-snug">{message}</div>
      <button
        type="button"
        onClick={handleDismiss}
        className="p-1 rounded-md text-white/70 hover:text-white hover:bg-white/10 transition cursor-pointer"
        title="Fermer"
        aria-label="Close notification"
      >
        <X className="w-3.5 h-3.5" />
      </button>
    </div>
  );

  if (typeof document !== "undefined" && document.body) {
    return createPortal(node, document.body);
  }
  return node;
}
