import { useState } from 'react';
import { BackButton } from '@/components/ui/BackButton';
import { SettingsGroup, type SettingsRowItem } from '@/components/settings/SettingsGroup';
import { ContactUsSheet } from '@/components/travel/ContactUsSheet';
import { ReportProblemSheet } from '@/components/travel/ReportProblemSheet';

interface HelpScreenProps {
  onBack: () => void;
  /** Abre o FAQ (Central de ajuda). */
  onOpenFAQ: () => void;
}

/** Hub "Ajuda" das configurações (frame 1582:22681 do Figma). */
export function HelpScreen({ onBack, onOpenFAQ }: HelpScreenProps) {
  const [contactOpen, setContactOpen] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);

  const items: SettingsRowItem[] = [
    { key: 'faq', icon: 'help', title: 'Central de ajuda', description: 'Encontre respostas para as dúvidas mais frequentes', onClick: onOpenFAQ },
    { key: 'contact', icon: 'chat_bubble', title: 'Fale conosco', description: 'Entre em contato com nossa equipe de suporte', onClick: () => setContactOpen(true) },
    { key: 'report', icon: 'bug_report', title: 'Reportar um problema', description: 'Encontrou um erro ou algo que não está funcionando?', onClick: () => setReportOpen(true) },
  ];

  return (
    <div className="min-h-[100dvh] bg-[#F3F3F3] pb-10">
      <div className="sticky top-0 z-20 bg-[#F3F3F3]">
        <div className="flex items-center gap-3 px-4 pb-2" style={{ paddingTop: 'calc(max(16px, env(safe-area-inset-top)) + 12px)' }}>
          <BackButton onClick={onBack} />
          <h1 className="text-foreground" style={{ fontSize: 'var(--text-xl)', fontWeight: 'var(--font-weight-bold)' }}>
            Ajuda
          </h1>
        </div>
      </div>

      <div className="px-4 pt-3">
        <SettingsGroup items={items} spacious />
      </div>

      <ContactUsSheet isOpen={contactOpen} onClose={() => setContactOpen(false)} />
      <ReportProblemSheet isOpen={reportOpen} onClose={() => setReportOpen(false)} />
    </div>
  );
}
