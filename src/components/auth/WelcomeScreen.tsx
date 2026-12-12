import type { ReactNode } from 'react';
import { AirplaneTilt } from '@phosphor-icons/react/dist/csr/AirplaneTilt';
import { UsersThree } from '@phosphor-icons/react/dist/csr/UsersThree';
import { PhotoCarousel } from './PhotoCarousel';

interface WelcomeScreenProps {
  onApple: () => void;
  onGoogle: () => void;
  onEmail: () => void;
}

/**
 * Boas-vindas: mosaico de fotos + login social (Apple/Google) ou "Continuar com e-mail".
 * Apple/Google: o app confere o e-mail do provedor — conta existente → Home; nova → Onboarding
 * (sem senha nem código, o e-mail já vem verificado). Quem decide o destino é o gate global.
 */
export function WelcomeScreen({ onApple, onGoogle, onEmail }: WelcomeScreenProps) {
  return (
    <div className="flex flex-col w-full h-full bg-white">
      <div className="relative flex-1 min-h-0">
        <PhotoCarousel className="absolute inset-0">
          <Tag className="left-6 top-[62%]" icon={<AirplaneTilt size={16} weight="fill" />}>
            Viagens do seu jeito
          </Tag>
          <Tag className="right-6 top-[30%]" icon={<UsersThree size={16} weight="fill" />}>
            Experiências reais
          </Tag>
        </PhotoCarousel>
        <div
          className="absolute inset-x-0 bottom-0 h-[143px] pointer-events-none"
          style={{
            backgroundImage:
              'linear-gradient(180deg, rgba(255,255,255,0) 0%, rgba(255,255,255,0.04) 15%, rgba(255,255,255,0.15) 30%, rgba(255,255,255,0.36) 45%, rgba(255,255,255,0.6) 58%, rgba(255,255,255,0.8) 68%, rgba(255,255,255,0.93) 76%, rgba(255,255,255,0.99) 82%, #fff 86%, #fff 100%)',
          }}
        />
      </div>

      <div className="shrink-0 flex flex-col items-center gap-8 px-4 pt-2 pb-[max(env(safe-area-inset-bottom),24px)]">
        <div className="flex flex-col items-center gap-4 text-center">
          <h1 className="text-[32px] leading-[1.15] font-bold text-[#141530] max-w-[313px]">
            Feito por viajantes para viajantes
          </h1>
          <p className="text-[16px] font-medium text-[#646464] max-w-[300px]">
            Encontre roteiros ou planeje sua próxima viagem do seu jeito
          </p>
        </div>

        <div className="flex flex-col gap-3 w-full">
          <button
            type="button"
            onClick={onApple}
            className="w-full min-h-[48px] px-6 py-3 rounded-[16px] bg-[#141530] text-white font-bold text-[16px] flex items-center justify-center gap-2 active:scale-[0.97] transition-transform"
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="#fff" aria-hidden>
              <path d="M12.152 6.896c-.948 0-2.415-1.078-3.96-1.04-2.04.027-3.91 1.183-4.961 3.014-2.117 3.675-.546 9.103 1.519 12.09 1.013 1.454 2.208 3.09 3.792 3.039 1.52-.065 2.09-.987 3.935-.987 1.831 0 2.35.987 3.96.948 1.637-.026 2.676-1.48 3.676-2.948 1.156-1.688 1.636-3.325 1.662-3.415-.039-.013-3.182-1.221-3.22-4.857-.026-3.04 2.48-4.494 2.597-4.559-1.429-2.09-3.623-2.324-4.39-2.376-2-.156-3.675 1.09-4.61 1.09zM15.53 3.83c.843-1.012 1.4-2.427 1.245-3.83-1.207.052-2.662.805-3.532 1.818-.68.727-1.338 2.208-1.143 3.61 1.35.105 2.623-.624 3.43-1.598z" />
            </svg>
            Continuar com Apple
          </button>
          <button
            type="button"
            onClick={onGoogle}
            className="w-full min-h-[48px] px-6 py-3 rounded-[16px] border border-[#141530] bg-white text-[#141530] font-bold text-[16px] flex items-center justify-center gap-2 active:scale-[0.97] transition-transform"
          >
            <svg width="20" height="20" viewBox="0 0 18 18" fill="none" aria-hidden>
              <path d="M17.64 9.205c0-.639-.057-1.252-.164-1.841H9v3.481h4.844a4.14 4.14 0 0 1-1.796 2.716v2.259h2.908c1.702-1.567 2.684-3.875 2.684-6.615z" fill="#4285F4" />
              <path d="M9 18c2.43 0 4.467-.806 5.956-2.18l-2.908-2.259c-.806.54-1.837.86-3.048.86-2.344 0-4.328-1.584-5.036-3.711H.957v2.332A8.997 8.997 0 0 0 9 18z" fill="#34A853" />
              <path d="M3.964 10.71A5.41 5.41 0 0 1 3.682 9c0-.593.102-1.17.282-1.71V4.958H.957A8.996 8.996 0 0 0 0 9c0 1.452.348 2.827.957 4.042l3.007-2.332z" fill="#FBBC05" />
              <path d="M9 3.58c1.321 0 2.508.454 3.44 1.345l2.582-2.58C13.463.891 11.426 0 9 0A8.997 8.997 0 0 0 .957 4.958L3.964 7.29C4.672 5.163 6.656 3.58 9 3.58z" fill="#EA4335" />
            </svg>
            Continuar com Google
          </button>

          <div className="flex items-center gap-3 px-6">
            <div className="flex-1 h-px bg-[#E7E7EE]" />
            <span className="text-[13px] font-medium text-[#646464]">ou</span>
            <div className="flex-1 h-px bg-[#E7E7EE]" />
          </div>

          <button
            type="button"
            onClick={onEmail}
            className="w-full min-h-[48px] px-6 py-3 rounded-[16px] bg-[#9DCC36] text-[#141530] font-bold text-[16px] active:scale-[0.97] transition-transform"
          >
            Continuar com e-mail
          </button>
        </div>

        <p className="text-center text-[12px] font-medium leading-[17.875px] text-[#646464]">
          Ao continuar, você concorda com a
          <br />
          <span className="text-[#3587F2] underline">Política de Privacidade</span> e os{' '}
          <span className="text-[#3587F2] underline">Termos de Uso.</span>
        </p>
      </div>
    </div>
  );
}

function Tag({ className, icon, children }: { className: string; icon: ReactNode; children: ReactNode }) {
  return (
    <div
      className={`absolute z-10 flex items-center gap-1 px-3 py-1 rounded-[8px] bg-white border border-[#141530] text-[12px] font-medium text-[#141530] whitespace-nowrap ${className}`}
    >
      {icon}
      {children}
    </div>
  );
}
