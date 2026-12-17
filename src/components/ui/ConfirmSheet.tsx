import { BottomSheet } from '@/components/ui/BottomSheet';

interface ConfirmSheetProps {
  open: boolean;
  title: string;
  description: string;
  confirmLabel: string;
  cancelLabel?: string;
  loading?: boolean;
  onConfirm: () => void;
  onClose: () => void;
}

/** Confirmação em bottom sheet (ex.: bloquear, deixar de seguir). */
export function ConfirmSheet({
  open,
  title,
  description,
  confirmLabel,
  cancelLabel = 'Cancelar',
  loading = false,
  onConfirm,
  onClose,
}: ConfirmSheetProps) {
  return (
    <BottomSheet open={open} onClose={onClose} title={title}>
      <p className="text-[14px] text-muted-foreground leading-relaxed mb-6">{description}</p>
      <div className="flex flex-col gap-3">
        <button
          type="button"
          onClick={onConfirm}
          disabled={loading}
          className="w-full h-12 rounded-full bg-[#141530] text-primary text-[15px] font-bold disabled:opacity-60"
        >
          {confirmLabel}
        </button>
        <button
          type="button"
          onClick={onClose}
          className="w-full h-12 rounded-full border border-[#141530] text-[#141530] text-[15px] font-semibold"
        >
          {cancelLabel}
        </button>
      </div>
    </BottomSheet>
  );
}
