import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Check } from '@phosphor-icons/react/dist/csr/Check';
import { CreatorProfileFlow } from '@/components/auth/CreatorProfileFlow';
import { saveCreatorApplication, type CreatorApplicationInput } from '@/lib/creatorApplicationApi';
import { useAuth } from '@/contexts/AuthContext';
import { useBackHandler } from '@/lib/backStack';
import { CREATOR_ACCESS_QUERY_KEY } from '@/hooks/useUserGoals';
import { cn } from '@/lib/utils';

const Header = () => (
  <header
    className="px-4 pb-4"
    style={{ paddingTop: 'calc(max(24px, env(safe-area-inset-top) + 16px))' }}
  >
    <h1 className="text-[24px] font-bold text-[#141530]">Minha loja</h1>
  </header>
);

/** Quem pediu para ser criador mas clicou em "Fazer depois": convida a responder o formulário. */
function NeedsForm() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [formOpen, setFormOpen] = useState(false);
  useBackHandler(() => setFormOpen(false), formOpen);

  const handleSubmit = async (data: CreatorApplicationInput): Promise<boolean> => {
    if (!user) return false;
    if (await saveCreatorApplication(user.id, data)) {
      await queryClient.invalidateQueries({ queryKey: [CREATOR_ACCESS_QUERY_KEY] });
      setFormOpen(false);
      toast.success('Respostas enviadas! Você entrou na lista de espera.');
      return true;
    }
    toast.error('Não foi possível enviar suas respostas. Tente novamente.');
    return false;
  };

  return (
    <>
      <main className="px-4 pt-[42px] flex flex-col items-center gap-6">
        <img src="/MascoteListaEspera.svg" alt="" className="w-[99px] h-[135px]" />
        <div className="flex flex-col items-center gap-6">
          <div className="flex flex-col items-center gap-2 text-center">
            <h2 className="text-[18px] font-semibold text-[#141530]">Falta pouco para ser criador WAI</h2>
            <p className="text-[14px] font-medium text-[#7F7F7F] leading-[1.45] max-w-[270px]">
              Responda algumas perguntas sobre você e suas viagens para entrar na lista de espera de criadores.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setFormOpen(true)}
            className="min-h-[48px] px-6 py-3 rounded-[16px] border border-[#141530] text-[16px] font-bold text-[#141530] active:scale-95 transition-transform"
          >
            Responder perguntas
          </button>
        </div>
      </main>

      {formOpen && (
        <div className="fixed inset-0 z-[70] bg-white">
          <CreatorProfileFlow onExit={() => setFormOpen(false)} onSubmit={handleSubmit} />
        </div>
      )}
    </>
  );
}

const STEPS = [
  { title: 'Sobre você e suas viagens', text: 'Suas respostas foram enviadas para a WAI.', state: 'done' },
  { title: 'Lista de espera', text: 'Estamos avaliando seu perfil para o acesso de criador.', state: 'current' },
  { title: 'Loja WAI', text: 'Avisaremos quando seu acesso for liberado para publicar e vender seus roteiros na WAI.', state: 'todo' },
] as const;

function Waitlist() {
  return (
    <main className="px-4 pt-8 flex flex-col gap-8">
      <div className="flex flex-col gap-6">
        <img src="/MascoteListaEspera.svg" alt="" className="w-[99px] h-[135px]" />
        <div className="flex flex-col gap-2">
          <h2 className="text-[22px] font-semibold text-[#141530]">Você está na lista de espera!</h2>
          <p className="text-[16px] font-medium text-[#7F7F7F] leading-[1.3]">
            Estamos abrindo espaço aos poucos para novos criadores e bons roteiros.
          </p>
        </div>
      </div>

      <ol className="bg-[#F6F6F6] rounded-[24px] p-6 flex flex-col">
        {STEPS.map((s, i) => {
          const last = i === STEPS.length - 1;
          return (
            <li key={s.title} className="flex gap-4">
              <div className="flex flex-col items-center">
                <span
                  className={cn(
                    'w-6 h-6 rounded-full shrink-0 flex items-center justify-center',
                    s.state === 'done' && 'bg-[#9DCC36]',
                    s.state === 'current' && 'border-2 border-[#9DCC36]',
                    s.state === 'todo' && 'bg-[#F3F3F3] border-2 border-[#D3D3D3]',
                  )}
                >
                  {s.state === 'done' && <Check size={14} weight="bold" className="text-[#141530]" />}
                </span>
                {!last && <span className={cn('w-0.5 flex-1', s.state === 'done' ? 'bg-[#9DCC36]' : 'bg-[#D3D3D3]')} />}
              </div>
              <div className={cn('flex flex-col gap-1', !last && 'pb-7')}>
                <span className="text-[14px] font-semibold text-[#141530]">{s.title}</span>
                <span className="text-[14px] font-medium text-[#7F7F7F]">{s.text}</span>
              </div>
            </li>
          );
        })}
      </ol>
    </main>
  );
}

export function CreatorStoreGate({ status }: { status: 'needs-form' | 'waitlist' }) {
  return (
    <div className="min-h-[100dvh] pb-28 bg-white font-['Urbanist',sans-serif]">
      <Header />
      {status === 'needs-form' ? <NeedsForm /> : <Waitlist />}
    </div>
  );
}
