import { describe, expect, it } from 'vitest';
import { NOTIFICATION_TYPES, notificationCategory, describeNotification } from '@/lib/notificationCatalog';
import { NOTIFICATION_CATEGORIES } from '../../supabase/functions/_shared/notificationCategories';

describe('notification categories', () => {
  it('o servidor (send-push) conhece os mesmos tipos que a central', () => {
    expect(Object.keys(NOTIFICATION_CATEGORIES).sort()).toEqual([...NOTIFICATION_TYPES].sort());
  });

  it('cada tipo tem a mesma categoria no app e no servidor', () => {
    for (const type of NOTIFICATION_TYPES) {
      expect({ type, category: notificationCategory(type) }).toEqual({ type, category: NOTIFICATION_CATEGORIES[type] });
    }
  });
});

describe('describeNotification', () => {
  it('monta o texto com negrito a partir do metadata', () => {
    const view = describeNotification({
      type: 'follow',
      title: 'Novo seguidor',
      body: 'Andreia começou a seguir você.',
      actor_id: 'user-1',
      metadata: { actorName: 'Andreia', actorAvatar: 'a.jpg' },
    });
    expect(view.segments).toEqual([{ text: 'Andreia', bold: true }, { text: ' começou a seguir você.', bold: false }]);
    expect(view.target).toEqual({ kind: 'profile', userId: 'user-1', name: 'Andreia', avatar: 'a.jpg' });
  });

  it('tipo desconhecido cai no body', () => {
    const view = describeNotification({ type: 'xyz', title: 'T', body: 'Corpo', actor_id: null, metadata: null });
    expect(view.segments).toEqual([{ text: 'Corpo' }]);
    expect(view.target).toEqual({ kind: 'none' });
  });
});
