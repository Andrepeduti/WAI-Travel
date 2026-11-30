import { useState } from 'react';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { Sheet, SheetContent } from '@/components/ui/sheet';
import { Icon } from '@/components/ui/Icon';

interface DeleteAccountDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

/** Bottom sheet de confirmação de exclusão de conta (frame "Excluir conta" do Figma). */
export function DeleteAccountDialog({ open, onOpenChange }: DeleteAccountDialogProps) {
  const { signOut } = useAuth();
  const [deleting, setDeleting] = useState(false);

  const handleDelete = async () => {
    setDeleting(true);
    const { error } = await supabase.functions.invoke('delete-account');
    if (error) {
      setDeleting(false);
      toast.error('Não foi possível excluir a conta. Tente novamente.');
      return;
    }
    // A sessão já não existe no servidor; o signOut limpa o estado local.
    await signOut();
  };

  return (
    <Sheet open={open} onOpenChange={(next) => { if (!deleting) onOpenChange(next); }}>
      <SheetContent side="bottom" className="p-0 gap-0 w-full mx-auto border-0 bg-white" style={{ borderTopLeftRadius: 24, borderTopRightRadius: 24 }}>
        {/* Alça + fechar */}
        <div className="flex flex-col items-center" style={{ gap: 8, padding: '16px 24px 12px' }}>
          <div style={{ width: 44, height: 4, borderRadius: 4, background: '#DEDEDE' }} />
          <div className="flex w-full justify-end">
            <button type="button" onClick={() => onOpenChange(false)} disabled={deleting} aria-label="Fechar">
              <Icon name="close" size={16} className="text-foreground" />
            </button>
          </div>
        </div>

        <div className="flex flex-col" style={{ gap: 24, padding: '16px 16px 34px' }}>
          <div className="flex flex-col items-start" style={{ gap: 24 }}>
            <img src="/WAI-notebook.png" alt="" style={{ width: 100, height: 120, objectFit: 'contain' }} />
            <div className="flex flex-col" style={{ gap: 8 }}>
              <h2 style={{ fontSize: 22, lineHeight: 'normal', fontWeight: 600, color: '#171F2C' }}>
                Tem certeza que deseja excluir sua conta?
              </h2>
              <p style={{ fontSize: 14, lineHeight: '20px', fontWeight: 500, color: '#7F7F7F' }}>
                Ao excluir sua conta, seu perfil será removido permanentemente. Alguns conteúdos poderão permanecer para preservar a experiência da comunidade.
              </p>
            </div>
          </div>

          <div className="flex" style={{ gap: 16 }}>
            <button
              type="button"
              onClick={() => onOpenChange(false)}
              disabled={deleting}
              style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', flex: '1 0 0', minWidth: 1, height: 48, padding: '12px 16px 12px 24px', borderRadius: 16, fontSize: 16, fontWeight: 700, lineHeight: 'normal', color: '#141530', border: '1px solid #141530', background: 'transparent' }}
            >
              Cancelar
            </button>
            <button
              type="button"
              onClick={handleDelete}
              disabled={deleting}
              className="disabled:opacity-60"
              style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', flex: '1 0 0', minWidth: 1, height: 48, padding: '12px 16px 12px 24px', borderRadius: 16, fontSize: 16, fontWeight: 700, lineHeight: 'normal', color: '#141530', background: '#9DCC36', border: 'none' }}
            >
              {deleting ? 'Excluindo...' : 'Excluir conta'}
            </button>
          </div>
        </div>
      </SheetContent>
    </Sheet>
  );
}
