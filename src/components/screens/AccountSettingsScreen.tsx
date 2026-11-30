import { useState } from 'react';
import { BackButton } from '@/components/ui/BackButton';
import { SettingsGroup } from '@/components/settings/SettingsGroup';
import { ChangeEmailSheet } from '@/components/settings/ChangeEmailSheet';
import { ChangePasswordSheet } from '@/components/settings/ChangePasswordSheet';
import { DeleteAccountDialog } from '@/components/settings/DeleteAccountDialog';
import { useAuth } from '@/contexts/AuthContext';

interface AccountSettingsScreenProps {
  onBack: () => void;
  onPersonalInfo: () => void;
  onBlockedUsers: () => void;
}

export function AccountSettingsScreen({ onBack, onPersonalInfo, onBlockedUsers }: AccountSettingsScreenProps) {
  const { user: authUser } = useAuth();
  const email = authUser?.email ?? '';
  const [emailOpen, setEmailOpen] = useState(false);
  const [passwordOpen, setPasswordOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);

  return (
    <div className="min-h-[100dvh] bg-[#F3F3F3] pb-10">
      <div className="sticky top-0 z-20 bg-[#F3F3F3]">
        <div className="flex items-center gap-3 px-4 pb-2" style={{ paddingTop: 'calc(max(16px, env(safe-area-inset-top)) + 12px)' }}>
          <BackButton onClick={onBack} />
          <h1 className="text-foreground" style={{ fontSize: 'var(--text-xl)', fontWeight: 'var(--font-weight-bold)' }}>
            Minha conta
          </h1>
        </div>
      </div>

      <div className="px-5 pt-3 space-y-4">
        <SettingsGroup
          spacious
          items={[
            { key: 'personal-info', icon: 'badge', title: 'Informações pessoais', description: 'Edite seu nome, foto e informações do perfil', onClick: onPersonalInfo },
            { key: 'email', icon: 'mail', title: 'E-mail', description: email || 'Altere o e-mail da sua conta', onClick: () => setEmailOpen(true) },
            { key: 'password', icon: 'lock', title: 'Alterar senha', description: 'Defina uma nova senha de acesso', onClick: () => setPasswordOpen(true) },
          ]}
        />
        <SettingsGroup spacious items={[{ key: 'blocked', icon: 'cancel', title: 'Usuários bloqueados', onClick: onBlockedUsers }]} />
        <SettingsGroup spacious items={[{ key: 'delete', icon: 'delete', title: 'Excluir minha conta', description: 'Delete permanentemente sua conta', destructive: true, onClick: () => setDeleteOpen(true) }]} />
      </div>

      <ChangeEmailSheet open={emailOpen} onOpenChange={setEmailOpen} currentEmail={email} />
      <ChangePasswordSheet open={passwordOpen} onOpenChange={setPasswordOpen} email={email} />
      <DeleteAccountDialog open={deleteOpen} onOpenChange={setDeleteOpen} />
    </div>
  );
}
