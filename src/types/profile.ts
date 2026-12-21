/** Dados públicos de um perfil, exibidos pela tela de Perfil (dono ou visitante). */
export interface ProfileData {
  userId: string;
  name: string;
  /** Sem o "@" — use `formatHandle` para exibir. */
  username: string;
  location: string;
  avatar: string;
  bio: string;
  instagram: string;
  tiktok: string;
  youtube: string;
  website: string;
  followers: number;
  following: number;
  interests: string[];
  /** Perfil de criador: acesso liberado em `creator_access` (quem pode vender de fato). */
  isCreator: boolean;
  /** Selo WAI no perfil: dado/removido pelo portal admin (`profiles.has_badge`). */
  hasBadge: boolean;
}

export type ProfileVariant = 'owner' | 'visitor';

export const formatHandle = (username: string) => (username ? `@${username.replace(/^@/, '')}` : '');
