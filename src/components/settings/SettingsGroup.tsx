import { Icon } from '@/components/ui/Icon';

export interface SettingsRowItem {
  key: string;
  /** Sem ícone, a linha ocupa só o texto (ex.: "Excluir minha conta"). */
  icon?: string;
  title: string;
  description?: string;
  destructive?: boolean;
  /** Mostra um alerta amarelo antes da seta (ex.: conta de recebimento pendente). */
  warning?: boolean;
  onClick: () => void;
}

interface SettingsGroupProps {
  items: SettingsRowItem[];
  /** Layout do Figma de "Minha conta": padding 24px, borda #F2F2F2 e raio 16px. */
  spacious?: boolean;
}

/** Card branco com linhas de configuração separadas por divisor (padrão das telas de configurações). */
export function SettingsGroup({ items, spacious }: SettingsGroupProps) {
  return (
    <div
      className={spacious ? 'bg-white' : 'card-base px-4'}
      style={spacious ? { padding: 24, borderRadius: 16, border: '1px solid #F2F2F2' } : undefined}
    >
      {items.map((item, idx) => {
        const color = item.destructive ? 'hsl(var(--destructive))' : undefined;
        return (
          <button
            key={item.key}
            type="button"
            onClick={item.onClick}
            className={`w-full flex items-center gap-3 text-left ${spacious ? 'py-3 first:pt-0 last:pb-0' : 'py-3.5'}`}
            style={{ borderBottom: idx < items.length - 1 ? '1px solid hsl(var(--divider))' : 'none' }}
          >
            {item.icon && <Icon name={item.icon} size={spacious ? 24 : 22} className={item.destructive ? 'flex-shrink-0' : 'text-foreground flex-shrink-0'} style={{ color }} />}
            <div className="flex-1 min-w-0">
              <span
                className={`block ${item.destructive ? '' : 'text-foreground'}`}
                style={{ fontSize: 'var(--text-base)', fontWeight: 'var(--font-weight-medium)', color }}
              >
                {item.title}
              </span>
              {item.description && (
                <span className="block text-muted-foreground" style={{ fontSize: spacious ? 14 : 'var(--text-xs)', fontWeight: 500 }}>
                  {item.description}
                </span>
              )}
            </div>
            {item.warning && <Icon name="error" size={20} className="flex-shrink-0" style={{ color: 'hsl(var(--warning))' }} />}
            <Icon
              name="chevron_right"
              size={18}
              className={item.destructive ? 'flex-shrink-0' : 'text-muted-foreground flex-shrink-0'}
              style={{ color }}
            />
          </button>
        );
      })}
    </div>
  );
}
