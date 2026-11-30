import * as SwitchPrimitives from '@radix-ui/react-switch';

interface SettingsToggleProps {
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  disabled?: boolean;
  ariaLabel: string;
}

/** Interruptor do Figma (36×20, bolinha branca de 14px, verde #86B61F quando ligado). */
export function SettingsToggle({ checked, onCheckedChange, disabled, ariaLabel }: SettingsToggleProps) {
  return (
    <SwitchPrimitives.Root
      checked={checked}
      onCheckedChange={onCheckedChange}
      disabled={disabled}
      aria-label={ariaLabel}
      className="inline-flex h-5 w-9 flex-shrink-0 items-center rounded-full p-[3px] transition-colors cursor-pointer disabled:cursor-not-allowed disabled:opacity-50 data-[state=checked]:bg-[#86B61F] data-[state=unchecked]:bg-input"
    >
      <SwitchPrimitives.Thumb className="pointer-events-none block h-3.5 w-3.5 rounded-full bg-white transition-transform data-[state=checked]:translate-x-4 data-[state=unchecked]:translate-x-0" />
    </SwitchPrimitives.Root>
  );
}
