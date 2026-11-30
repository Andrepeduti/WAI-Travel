import { useEffect, useState } from 'react';
import { FormSheet, FormField } from '@/components/settings/FormSheet';

interface SocialConnectSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  networkLabel: string;
  /** Usuário atual da rede (sem @); vazio quando não conectada. */
  value: string;
  onSave: (handle: string) => void;
}

const normalizeHandle = (raw: string) => raw.replace(/^@/, '').replace(/\s+/g, '');

export function SocialConnectSheet({ open, onOpenChange, networkLabel, value, onSave }: SocialConnectSheetProps) {
  const [handle, setHandle] = useState(value);

  useEffect(() => {
    if (open) setHandle(value);
  }, [open, value]);

  const handleSave = () => {
    onSave(handle);
    onOpenChange(false);
  };

  return (
    <FormSheet
      open={open}
      onOpenChange={onOpenChange}
      title={`Conecte seu ${networkLabel}`}      description="Compartilhe seu perfil e facilite que a comunidade conheça sobre você e seu conteúdo."
    >
      <div className="space-y-4">
        <FormField
          label={`Usuário no ${networkLabel}`}
          value={handle ? `@${handle}` : ''}
          onChange={(v) => setHandle(normalizeHandle(v))}
          placeholder="@usuario"
        />
        <button
          type="button"
          onClick={handleSave}
          disabled={handle.trim() === ''}
          className="btn-primary w-full disabled:!opacity-100 disabled:!bg-[#E4E4E4] disabled:!text-[#9A9A9A]"
          style={{ fontSize: 'var(--text-base)', fontWeight: 'var(--font-weight-semibold)' }}
        >
          Conectar
        </button>
        {value && (
          <button
            type="button"
            onClick={() => { onSave(''); onOpenChange(false); }}
            className="w-full text-center"
            style={{ fontSize: 'var(--text-sm)', fontWeight: 'var(--font-weight-semibold)', color: 'hsl(var(--destructive))' }}
          >
            Desconectar
          </button>
        )}
      </div>
    </FormSheet>
  );
}
