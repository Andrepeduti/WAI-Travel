import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { BackButton } from '@/components/ui/BackButton';
import { Icon } from '@/components/ui/Icon';
import { Skeleton } from '@/components/ui/skeleton';
import { UserAvatar } from '@/components/ui/UserAvatar';
import { FormField } from '@/components/settings/FormSheet';
import { useCurrentUser } from '@/hooks/use-current-user';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/integrations/supabase/client';
import { uploadAvatar } from '@/lib/avatarUpload';
import { INTEREST_OPTIONS, MAX_INTERESTS, getInterestIcon } from '@/lib/interestOptions';
import { cn } from '@/lib/utils';

interface EditProfileScreenProps {
  onBack: () => void;
}

const BIO_MAX = 150;
const NAME_MAX = 30;
const USERNAME_MAX = 20;

const stripDigits = (value: string) => value.replace(/[0-9]/g, '').slice(0, NAME_MAX);
const cleanHandle = (value: string) => (value ?? '').replace(/^@/, '').trim();

const buildForm = (user: ReturnType<typeof useCurrentUser>['user']) => ({
  name: (user.name ?? '').trim().replace(/\s+/g, ' '),
  username: cleanHandle(user.username).toLowerCase(),
  bio: user.bio ?? '',
  interests: user.interests ?? [],
  instagram: cleanHandle(user.instagram),
  tiktok: cleanHandle(user.tiktok),
  youtube: cleanHandle(user.youtube),
});

type Form = ReturnType<typeof buildForm>;
type TextField = 'name' | 'username' | 'bio' | 'instagram' | 'tiktok' | 'youtube';

const sameInterests = (a: string[], b: string[]) => a.length === b.length && a.every((item) => b.includes(item));

const SOCIAL_FIELDS: { key: 'instagram' | 'tiktok' | 'youtube'; label: string; placeholder: string }[] = [
  { key: 'instagram', label: 'Instagram', placeholder: 'Adicionar usuário' },
  { key: 'tiktok', label: 'TikTok', placeholder: 'Adicionar usuário' },
  { key: 'youtube', label: 'YouTube', placeholder: 'Adicionar canal' },
];

export function EditProfileScreen({ onBack }: EditProfileScreenProps) {
  const { user, update, refresh, loading } = useCurrentUser();
  const { user: authUser } = useAuth();

  const [form, setForm] = useState<Form>(() => buildForm(user));
  const [avatarPreview, setAvatarPreview] = useState<string | null>(null);
  const [avatarFile, setAvatarFile] = useState<File | null>(null);
  const [saving, setSaving] = useState(false);
  const [usernameError, setUsernameError] = useState<string | null>(null);

  // Sincroniza com o perfil quando ele termina de carregar.
  useEffect(() => { setForm(buildForm(user)); }, [user]);

  // Libera a URL temporária da foto escolhida.
  useEffect(() => () => { if (avatarPreview) URL.revokeObjectURL(avatarPreview); }, [avatarPreview]);

  const setText = (field: TextField, value: string) => setForm((prev) => ({ ...prev, [field]: value }));

  const toggleInterest = (label: string) =>
    setForm((prev) => {
      if (prev.interests.includes(label)) return { ...prev, interests: prev.interests.filter((i) => i !== label) };
      if (prev.interests.length >= MAX_INTERESTS) {
        toast.info(`Você pode escolher até ${MAX_INTERESTS} interesses.`);
        return prev;
      }
      return { ...prev, interests: [...prev.interests, label] };
    });

  const handleAvatarPick = (file: File | null) => {
    if (!file) return;
    setAvatarPreview(URL.createObjectURL(file));
    setAvatarFile(file);
  };

  const original = buildForm(user);
  const textKeys: TextField[] = ['name', 'username', 'bio', 'instagram', 'tiktok', 'youtube'];
  const hasChanges =
    avatarFile !== null ||
    !sameInterests(form.interests, original.interests) ||
    textKeys.some((k) => form[k].trim() !== original[k].trim());
  const bioTooLong = form.bio.length > BIO_MAX;
  const canSave = hasChanges && !saving && !bioTooLong && form.name.trim() !== '';

  // Interesses antigos (de versões anteriores) continuam visíveis para poderem ser removidos.
  const interestLabels = [
    ...INTEREST_OPTIONS.map((o) => o.label),
    ...form.interests.filter((label) => !INTEREST_OPTIONS.some((o) => o.label === label)),
  ];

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

      const patch: Record<string, string | string[]> = {
        name: form.name.trim().replace(/\s+/g, ' '),
        bio: form.bio.trim(),
        interests: form.interests,
        instagram: cleanHandle(form.instagram),
        tiktok: cleanHandle(form.tiktok),
        youtube: cleanHandle(form.youtube),
      };
      if (usernameChanged) patch.username = newUsername;
      if (avatarFile && authUser) patch.avatar = await uploadAvatar(authUser.id, avatarFile);

      await update(patch);
      await refresh();
      toast.success('Perfil atualizado');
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

  return (
    <div className="min-h-[100dvh] bg-[#F3F3F3] pb-32">
      <div className="sticky top-0 z-20 bg-[#F3F3F3]">
        <div className="flex items-center gap-3 px-4 pb-2" style={{ paddingTop: 'calc(max(16px, env(safe-area-inset-top)) + 12px)' }}>
          <BackButton onClick={onBack} />
          <h1 className="text-[18px] font-bold text-[#141530]">Editar perfil</h1>
        </div>
      </div>

      <div className="px-5 pt-3">
        {loading ? (
          <div className="space-y-3">
            <Skeleton className="mx-auto h-28 w-28 rounded-full" />
            {[0, 1, 2].map((i) => <Skeleton key={i} className="h-16 w-full rounded-2xl" />)}
          </div>
        ) : (
          <>
            <div className="flex flex-col items-center">
              <label className="relative cursor-pointer" aria-label="Alterar foto">
                <UserAvatar src={avatarPreview ?? user.avatar} alt="Foto de perfil" size={96} />
                <span className="absolute bottom-0 right-0 flex h-8 w-8 items-center justify-center rounded-full bg-primary">
                  <Icon name="photo_camera" size={16} className="text-[#080B43]" />
                </span>
                <input type="file" accept="image/*" className="hidden" onChange={(e) => handleAvatarPick(e.target.files?.[0] ?? null)} />
              </label>
              <span className="mt-2 text-[14px] font-medium text-[#141530]">Alterar foto</span>
            </div>

            <Section title="Informações pessoais">
              <FormField required label="Nome" value={form.name} onChange={(v) => setText('name', stripDigits(v))} />

              <div>
                <FormField
                  required
                  label="Usuário"
                  value={form.username ? `@${form.username}` : ''}
                  placeholder="@seunome"
                  onChange={(v) => {
                    setUsernameError(null);
                    setText('username', v.replace(/^@/, '').toLowerCase().slice(0, USERNAME_MAX));
                  }}
                />
                {usernameError && <p className="mt-1.5 text-[12px] text-destructive">{usernameError}</p>}
              </div>

              <div>
                <label className="block min-h-[120px] rounded-[12px] bg-[#F5F5F5] px-4 py-3">
                  <span className="block text-[12px] text-muted-foreground">Sobre mim</span>
                  <textarea
                    value={form.bio}
                    onChange={(e) => setText('bio', e.target.value.slice(0, BIO_MAX))}
                    placeholder="Conte um pouco sobre você e o seu jeito de viajar."
                    rows={4}
                    className="w-full resize-none border-0 bg-transparent p-0 text-[14px] text-foreground outline-none"
                  />
                </label>
                <span className={cn('mt-1 block text-[12px]', bioTooLong ? 'text-destructive' : 'text-muted-foreground')}>
                  {form.bio.length}/{BIO_MAX}
                </span>
              </div>
            </Section>

            <Section title="Interesses" subtitle={`Escolha até ${MAX_INTERESTS} para receber roteiros com a sua cara.`}>
              <div className="flex flex-wrap gap-2">
                {interestLabels.map((label) => {
                  const selected = form.interests.includes(label);
                  return (
                    <button
                      key={label}
                      type="button"
                      onClick={() => toggleInterest(label)}
                      aria-pressed={selected}
                      className={cn(
                        'inline-flex h-9 items-center gap-1.5 rounded-full border px-3 text-[13px] font-medium transition-colors',
                        selected ? 'border-[#141530] bg-[#141530] text-primary' : 'border-[#D9D9E0] bg-white text-[#141530]',
                      )}
                    >
                      <Icon name={selected ? 'check' : getInterestIcon(label)} size={14} />
                      {label}
                    </button>
                  );
                })}
              </div>
            </Section>

            <Section title="Redes sociais" subtitle="Aparecem como atalho no seu perfil.">
              {SOCIAL_FIELDS.map(({ key, label, placeholder }) => (
                <FormField
                  key={key}
                  label={label}
                  value={form[key] ? `@${form[key]}` : ''}
                  placeholder={placeholder}
                  onChange={(v) => setText(key, v.replace(/^@/, '').replace(/\s/g, ''))}
                />
              ))}
            </Section>
          </>
        )}
      </div>

      <div className="fixed bottom-0 left-1/2 z-30 w-full -translate-x-1/2 border-t border-border bg-[#F3F3F3] px-5 pb-[calc(env(safe-area-inset-bottom)+12px)] pt-3">
        <button
          type="button"
          onClick={handleSave}
          disabled={!canSave}
          className="h-12 w-full rounded-full bg-primary text-[15px] font-bold text-[#080B43] disabled:cursor-not-allowed disabled:bg-[#E4E4E4] disabled:text-[#9A9A9A]"
        >
          {saving ? 'Salvando...' : 'Salvar'}
        </button>
      </div>
    </div>
  );
}

function Section({ title, subtitle, children }: { title: string; subtitle?: string; children: React.ReactNode }) {
  return (
    <section className="mt-6 flex flex-col gap-3">
      <div>
        <h2 className="text-[16px] font-semibold text-[#141530]">{title}</h2>
        {subtitle && <p className="mt-0.5 text-[13px] text-muted-foreground">{subtitle}</p>}
      </div>
      {children}
    </section>
  );
}
