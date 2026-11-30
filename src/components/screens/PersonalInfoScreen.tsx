import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { BackButton } from '@/components/ui/BackButton';
import { Icon } from '@/components/ui/Icon';
import { Skeleton } from '@/components/ui/skeleton';
import { UserAvatar } from '@/components/ui/UserAvatar';
import { FormField } from '@/components/settings/FormSheet';
import { SocialConnectSheet } from '@/components/settings/SocialConnectSheet';
import { useCurrentUser } from '@/hooks/use-current-user';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/integrations/supabase/client';
import { uploadAvatar } from '@/lib/avatarUpload';

interface PersonalInfoScreenProps {
  onBack: () => void;
}

type SocialKey = 'instagram' | 'tiktok' | 'youtube';

const SOCIALS: { key: SocialKey; label: string; icon: string }[] = [
  { key: 'instagram', label: 'Instagram', icon: '/icons/instagram.png' },
  { key: 'tiktok', label: 'TikTok', icon: '/icons/tik-tok.png' },
  { key: 'youtube', label: 'Youtube', icon: '/icons/youtube.png' },
];

const BIO_MAX = 500;
const NAME_MAX = 30;
const USERNAME_MAX = 20;

const stripDigits = (value: string) => value.replace(/[0-9]/g, '').slice(0, NAME_MAX);
const cleanHandle = (value: string) => (value ?? '').replace(/^@/, '').trim();

const buildForm = (user: ReturnType<typeof useCurrentUser>['user']) => ({
  name: (user.name ?? '').trim().replace(/\s+/g, ' '),
  username: cleanHandle(user.username).toLowerCase(),
  bio: user.bio ?? '',
  instagram: cleanHandle(user.instagram),
  tiktok: cleanHandle(user.tiktok),
  youtube: cleanHandle(user.youtube),
});

export function PersonalInfoScreen({ onBack }: PersonalInfoScreenProps) {
  const { user, update, refresh, loading } = useCurrentUser();
  const { user: authUser } = useAuth();

  const [form, setForm] = useState(() => buildForm(user));
  const [avatarPreview, setAvatarPreview] = useState<string | null>(null);
  const [avatarFile, setAvatarFile] = useState<File | null>(null);
  const [saving, setSaving] = useState(false);
  const [usernameError, setUsernameError] = useState<string | null>(null);
  const [editingSocial, setEditingSocial] = useState<SocialKey | null>(null);

  // Sincroniza com o perfil quando ele termina de carregar.
  useEffect(() => { setForm(buildForm(user)); }, [user]);

  // Libera a URL temporária da foto escolhida.
  useEffect(() => () => { if (avatarPreview) URL.revokeObjectURL(avatarPreview); }, [avatarPreview]);

  const setField = <K extends keyof typeof form>(field: K, value: (typeof form)[K]) =>
    setForm((prev) => ({ ...prev, [field]: value }));

  const handleAvatarPick = (file: File | null) => {
    if (!file) return;
    setAvatarPreview(URL.createObjectURL(file));
    setAvatarFile(file);
  };

  const original = buildForm(user);
  const hasChanges =
    avatarFile !== null ||
    (Object.keys(form) as (keyof typeof form)[]).some((k) => form[k].trim() !== original[k].trim());
  const canSave = hasChanges && !saving && form.name.trim() !== '';

  const handleSave = async () => {
    setUsernameError(null);
    const newUsername = form.username.trim().toLowerCase();
    const usernameChanged = newUsername !== original.username;

    if (usernameChanged) {
      if (!newUsername) { setUsernameError('Escolha um nome de usuário.'); return; }
      if (!/^[a-z0-9_.]+$/.test(newUsername)) { setUsernameError('Use apenas letras, números, ponto ou underline.'); return; }
    }

    setSaving(true);
    try {
      if (usernameChanged) {
        const { data: taken } = await supabase
          .from('profiles_public')
          .select('user_id')
          .ilike('username', newUsername)
          .neq('user_id', authUser?.id ?? '')
          .maybeSingle();
        if (taken) { setUsernameError('Esse nome de usuário já está em uso.'); return; }
      }

      const patch: Record<string, string> = {
        name: form.name.trim().replace(/\s+/g, ' '),
        bio: form.bio.trim(),
        instagram: form.instagram,
        tiktok: form.tiktok,
        youtube: form.youtube,
      };
      if (usernameChanged) patch.username = newUsername;
      if (avatarFile && authUser) patch.avatar = await uploadAvatar(authUser.id, avatarFile);

      await update(patch);
      await refresh();
      toast.success('Alterações salvas.');
      onBack();
    } catch (err: unknown) {
      const e = err as { code?: string; message?: string };
      if (e?.code === '23505' || (e?.message ?? '').includes('profiles_username_key')) {
        setUsernameError('Esse nome de usuário já está em uso.');
      } else {
        toast.error('Não foi possível salvar. Tente novamente.');
      }
    } finally {
      setSaving(false);
    }
  };

  const activeSocial = SOCIALS.find((s) => s.key === editingSocial);

  return (
    <div className="min-h-[100dvh] bg-[#F3F3F3] pb-32">
      <div className="sticky top-0 z-20 bg-[#F3F3F3]">
        <div className="flex items-center gap-3 px-4 pb-2" style={{ paddingTop: 'calc(max(16px, env(safe-area-inset-top)) + 12px)' }}>
          <BackButton onClick={onBack} />
          <h1 className="text-foreground" style={{ fontSize: 'var(--text-xl)', fontWeight: 'var(--font-weight-bold)' }}>
            Informações pessoais
          </h1>
        </div>
      </div>

      <div className="px-5 pt-3">
        <div className="card-base p-4">
          {loading ? (
            <div className="space-y-3">
              <Skeleton className="w-28 h-28 rounded-full mx-auto" />
              {[0, 1, 2].map((i) => <Skeleton key={i} className="h-14 w-full rounded-2xl" />)}
            </div>
          ) : (
            <>
              <div className="flex justify-center mb-5">
                <div className="relative">
                  <UserAvatar src={avatarPreview ?? user.avatar} alt="Foto de perfil" size={116} />
                  <label
                    className="absolute bottom-0 right-0 w-10 h-10 rounded-full flex items-center justify-center cursor-pointer"
                    style={{ background: 'hsl(var(--primary))' }}
                    aria-label="Alterar foto"
                  >
                    <Icon name="photo_camera" size={18} style={{ color: 'hsl(var(--primary-foreground))' }} />
                    <input type="file" accept="image/*" className="hidden" onChange={(e) => handleAvatarPick(e.target.files?.[0] ?? null)} />
                  </label>
                </div>
              </div>

              <div className="space-y-3">
                <FormField required label="Nome" value={form.name} onChange={(v) => setField('name', stripDigits(v))} />

                <div>
                  <FormField
                    label="Usuário"
                    value={form.username ? `@${form.username}` : ''}
                    placeholder="@seunome"
                    onChange={(v) => {
                      setUsernameError(null);
                      setField('username', v.replace(/^@/, '').toLowerCase().slice(0, USERNAME_MAX));
                    }}
                  />
                  {usernameError && (
                    <p className="text-destructive mt-1.5" style={{ fontSize: 'var(--text-xs)' }}>{usernameError}</p>
                  )}
                </div>

                <div>
                  <label className="block rounded-xl bg-[#F6F6F6] p-3">
                    <span className="block text-muted-foreground" style={{ fontSize: 'var(--text-xs)' }}>Sobre mim</span>
                    <textarea
                      value={form.bio}
                      onChange={(e) => { if (e.target.value.length <= BIO_MAX) setField('bio', e.target.value); }}
                      placeholder="Conte um pouco sobre você e seu estilo de viajar..."
                      rows={6}
                      className="w-full bg-transparent border-0 p-0 text-foreground outline-none resize-none"
                      style={{ fontSize: 'var(--text-base)', background: 'transparent' }}
                    />
                  </label>
                  <span className="block mt-1 text-muted-foreground" style={{ fontSize: 'var(--text-xs)' }}>
                    {form.bio.length}/{BIO_MAX}
                  </span>
                </div>
              </div>

              <h2 className="text-foreground mt-5 mb-1" style={{ fontSize: 'var(--text-base)', fontWeight: 'var(--font-weight-semibold)' }}>
                Redes sociais
              </h2>
              {SOCIALS.map((social, idx) => (
                <button
                  key={social.key}
                  type="button"
                  onClick={() => setEditingSocial(social.key)}
                  className="w-full flex items-center gap-3 py-3.5 text-left"
                  style={{ borderBottom: idx < SOCIALS.length - 1 ? '1px solid hsl(var(--divider))' : 'none' }}
                >
                  <img src={social.icon} alt="" className="w-6 h-6 object-contain flex-shrink-0" />
                  <span className="flex-1 min-w-0 text-foreground" style={{ fontSize: 'var(--text-base)', fontWeight: 'var(--font-weight-medium)' }}>
                    {social.label}
                  </span>
                  {form[social.key] ? (
                    <span className="max-w-[45%] truncate text-muted-foreground" style={{ fontSize: 'var(--text-sm)' }}>@{form[social.key]}</span>
                  ) : (
                    <span style={{ fontSize: 'var(--text-sm)', fontWeight: 'var(--font-weight-bold)', color: 'hsl(var(--primary))' }}>Adicionar</span>
                  )}
                  <Icon
                    name="chevron_right"
                    size={18}
                    className={`flex-shrink-0 ${form[social.key] ? 'text-muted-foreground' : ''}`}
                    style={form[social.key] ? undefined : { color: 'hsl(var(--primary))' }}
                  />
                </button>
              ))}
            </>
          )}
        </div>
      </div>

      <div className="fixed bottom-0 left-1/2 -translate-x-1/2 w-full bg-[#F3F3F3] border-t border-border px-5 pt-3 pb-[calc(env(safe-area-inset-bottom)+12px)] z-30">
        <button
          type="button"
          onClick={handleSave}
          disabled={!canSave}
          className="btn-primary w-full disabled:!opacity-100 disabled:!bg-[#E4E4E4] disabled:!text-[#9A9A9A] disabled:cursor-not-allowed"
          style={{ fontSize: 'var(--text-base)', fontWeight: 'var(--font-weight-semibold)' }}
        >
          {saving ? 'Salvando...' : 'Salvar'}
        </button>
      </div>

      <SocialConnectSheet
        open={editingSocial !== null}
        onOpenChange={(open) => { if (!open) setEditingSocial(null); }}
        networkLabel={activeSocial?.label ?? ''}
        value={editingSocial ? form[editingSocial] : ''}
        onSave={(handle) => { if (editingSocial) setField(editingSocial, handle.replace(/^@/, '').trim()); }}
      />
    </div>
  );
}
