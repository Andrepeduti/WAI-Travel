import { supabase } from '@/integrations/supabase/client';

const ALLOWED_EXTENSIONS = ['jpg', 'jpeg', 'png', 'webp', 'gif'];

/** Envia a foto de perfil para o bucket `avatars` e devolve a URL pública. */
export async function uploadAvatar(userId: string, file: File): Promise<string> {
  const ext = (file.name.split('.').pop() || 'jpg').toLowerCase();
  const safeExt = ALLOWED_EXTENSIONS.includes(ext) ? ext : 'jpg';
  const path = `${userId}/${Date.now()}.${safeExt}`;
  const { error } = await supabase.storage
    .from('avatars')
    .upload(path, file, { upsert: true, contentType: file.type || 'image/jpeg' });
  if (error) {
    console.error('[avatarUpload] upload error:', error);
    throw error;
  }
  return supabase.storage.from('avatars').getPublicUrl(path).data.publicUrl;
}
