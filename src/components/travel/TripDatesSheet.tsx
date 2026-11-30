import { useState } from 'react';
import { ptBR } from 'date-fns/locale';
import { format } from 'date-fns';
import { Icon } from '@/components/ui/Icon';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { Calendar } from '@/components/ui/calendar';

interface TripDatesSheetProps {
  open: boolean;
  /** Texto das datas originais (ou "Datas flexíveis"). */
  originalLabel: string;
  /** Permite manter datas originais (false quando o roteiro é flexível). */
  canKeepOriginal: boolean;
  onClose: () => void;
  onKeepOriginal: () => void;
  onConfirmNewStart: (start: Date) => void;
}

/**
 * Após a compra: "Como você quer usar as datas deste roteiro?" →
 * (se escolher outras) "Quando você quer fazer essa viagem?".
 */
export function TripDatesSheet({ open, originalLabel, canKeepOriginal, onClose, onKeepOriginal, onConfirmNewStart }: TripDatesSheetProps) {
  const [step, setStep] = useState<'choice' | 'pick'>(canKeepOriginal ? 'choice' : 'pick');
  const [start, setStart] = useState<Date | undefined>(undefined);
  const [calendarOpen, setCalendarOpen] = useState(false);

  const close = () => {
    setStep(canKeepOriginal ? 'choice' : 'pick');
    setStart(undefined);
    setCalendarOpen(false);
    onClose();
  };

  if (step === 'choice') {
    return (
      <BottomSheet open={open} onClose={close} title="Como você quer usar as datas deste roteiro?">
        <div className="space-y-3 pb-4">
          <button
            onClick={onKeepOriginal}
            className="w-full flex items-center gap-3 p-4 rounded-2xl text-left bg-[#F2F2F2] active:scale-[0.99] transition-transform"
          >
            <div className="flex-1 min-w-0">
              <p className="text-sm font-semibold text-foreground">Manter datas originais</p>
              <p className="text-xs text-muted-foreground mt-0.5">{originalLabel}</p>
            </div>
            <Icon name="chevron_right" size={18} className="text-muted-foreground" />
          </button>
          <button
            onClick={() => setStep('pick')}
            className="w-full flex items-center gap-3 p-4 rounded-2xl text-left bg-[#F2F2F2] active:scale-[0.99] transition-transform"
          >
            <div className="flex-1 min-w-0">
              <p className="text-sm font-semibold text-foreground">Escolher outras datas</p>
              <p className="text-xs text-muted-foreground mt-0.5">Escolha a data da sua viagem</p>
            </div>
            <Icon name="chevron_right" size={18} className="text-muted-foreground" />
          </button>
        </div>
      </BottomSheet>
    );
  }

  return (
    <BottomSheet
      open={open}
      onClose={close}
      title="Quando você quer fazer essa viagem?"
      footer={
        <button
          onClick={() => start && onConfirmNewStart(start)}
          disabled={!start}
          className="w-full h-12 rounded-[16px] font-bold text-sm disabled:cursor-not-allowed"
          style={start ? { background: '#9DCC36', color: '#141530' } : { background: '#E5E7EB', color: '#9CA3AF' }}
        >
          Confirmar
        </button>
      }
    >
      <label className="text-xs text-muted-foreground mb-1.5 block">Data de saída*</label>
      <button
        onClick={() => setCalendarOpen((v) => !v)}
        className="w-full h-12 px-4 rounded-xl border border-border flex items-center gap-2 text-left"
      >
        <Icon name="calendar_today" size={18} className="text-muted-foreground" />
        <span className={start ? 'text-sm text-foreground flex-1' : 'text-sm text-muted-foreground flex-1'}>
          {start ? format(start, "dd 'de' MMMM 'de' yyyy", { locale: ptBR }) : 'Selecione uma data'}
        </span>
        <Icon name="expand_more" size={18} className="text-muted-foreground" />
      </button>
      {calendarOpen && (
        <div className="mt-3">
          <Calendar
            mode="single"
            selected={start}
            onSelect={(d) => {
              setStart(d);
              if (d) setCalendarOpen(false);
            }}
            disabled={(date) => date < new Date(new Date().setHours(0, 0, 0, 0))}
            locale={ptBR}
            className="pointer-events-auto w-full p-0"
            classNames={{
              months: 'flex flex-col w-full',
              month: 'space-y-3 w-full',
              table: 'w-full border-collapse',
              head_row: 'grid grid-cols-7',
              head_cell: 'text-muted-foreground font-normal text-[0.75rem] lowercase text-center',
              row: 'grid grid-cols-7 w-full mt-1',
              cell: 'relative h-10 text-center text-sm p-0 flex items-center justify-center',
              day: 'h-10 w-10 p-0 font-normal inline-flex items-center justify-center rounded-full transition-colors hover:bg-muted',
            }}
          />
        </div>
      )}
    </BottomSheet>
  );
}
