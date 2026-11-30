import { Fragment, type ReactNode } from 'react';
import { BackButton } from '@/components/ui/BackButton';

interface PrivacyPolicyScreenProps {
  onBack: () => void;
}

type Block = { p: string } | { ul: string[] } | { note: string };

interface Section {
  title: string;
  blocks: Block[];
}

const CONTACT_EMAIL = 'contato@wai.com.br';
const ANPD_LABEL = 'gov.br/anpd';
const ANPD_URL = 'https://www.gov.br/anpd';

// Texto conforme o frame "Política de privacidade" do Figma. A numeração é gerada pela ordem das seções
// (no Figma o número 11 aparece repetido). Trechos entre ** são destacados em negrito.
const SECTIONS: Section[] = [
  {
    title: 'Quem é o controlador',
    blocks: [
      { p: `O controlador dos dados pessoais coletados neste aplicativo é **WAI TRAVEL TECH LTDA**, inscrita no CNPJ sob n.º 00.000.000/0000-1, com sede em Uberlândia/MG. Canal oficial de contato: ${CONTACT_EMAIL}.` },
      { note: 'A entidade jurídica controladora (WAI LTDA) está em processo de constituição. Esta seção será atualizada quando o CNPJ estiver ativo. Até lá, a responsabilidade pelo tratamento dos dados pessoais é assumida pessoalmente pelo responsável acima, nos termos do art. 5º, VI, da LGPD.' },
    ],
  },
  {
    title: 'Quais dados coletamos?',
    blocks: [
      { p: 'Nesta fase pré-lançamento, o aplicativo pode coletar:' },
      {
        ul: [
          '**Conta** — nome, e-mail e informações necessárias ao cadastro e à autenticação.',
          '**Perfil e conteúdo** — foto, biografia, roteiros publicados e outras informações que você decidir disponibilizar.',
          '**Atividade no aplicativo** — pesquisas, roteiros visualizados ou comprados e informações inseridas nos recursos de planejamento, conforme as funcionalidades disponíveis.',
          '**Transações** — registros de compras, valores, status de pagamentos, comissões e repasses. Outros dados poderão ser necessários para viabilizar pagamentos e cumprir obrigações legais.',
          '**Dados técnicos** — informações sobre o dispositivo, registros de acesso, erros e desempenho, conforme as ferramentas efetivamente utilizadas.',
        ],
      },
    ],
  },
  {
    title: 'Por que coletamos esses dados?',
    blocks: [
      {
        ul: [
          'Criar e manter sua conta.',
          'Permitir a publicação, a compra e o acesso aos roteiros.',
          'Processar pagamentos, comissões e repasses.',
          'Organizar as informações inseridas no planejador de viagem.',
          'Prestar atendimento e resolver solicitações.',
          'Proteger contas, prevenir fraudes e garantir a segurança.',
          'Identificar erros e melhorar o funcionamento do aplicativo.',
          'Cumprir obrigações legais e exercer direitos.',
        ],
      },
    ],
  },
  {
    title: 'Base legal (LGPD)',
    blocks: [
      {
        ul: [
          '**Cadastro, compras e acesso aos roteiros** — execução de contrato ou procedimentos preliminares.',
          '**Dados fiscais e registros obrigatórios** — cumprimento de obrigação legal ou regulatória.',
          '**Prevenção a fraudes e segurança** — legítimo interesse ou outra base legal aplicável, conforme a operação.',
          '**Localização precisa, se utilizada** — consentimento, quando essa for a base legal aplicável.',
          '**Comunicações promocionais opcionais** — consentimento ou outra base legal válida, conforme a finalidade.',
        ],
      },
      { p: 'O WAI não utilizará uma única base legal para justificar indiscriminadamente todos os tratamentos. A base aplicável será definida conforme a finalidade e as circunstâncias de cada operação.' },
    ],
  },
  {
    title: 'Por quanto tempo guardamos os dados?',
    blocks: [
      {
        ul: [
          '**Conta e perfil** — enquanto sua conta estiver ativa. Após exclusão, dados de identificação são eliminados em até 30 dias.',
          '**Compras e repasses** — pelo período necessário à gestão das transações e ao cumprimento das obrigações legais aplicáveis.',
          '**Registros técnicos** — conforme a finalidade, os requisitos legais e a política de retenção das ferramentas utilizadas.',
          '**Conteúdos publicados** — enquanto estiverem disponíveis na plataforma ou forem necessários para resolver questões relacionadas à publicação.',
        ],
      },
    ],
  },
  {
    title: 'Compartilhamento com terceiros',
    blocks: [
      { p: 'Compartilhamos dados apenas quando necessário para operar o WAI.' },
      {
        ul: [
          '**Pagamentos** — fornecedores responsáveis pelo processamento de compras, reembolsos e repasses.',
          '**Infraestrutura e armazenamento** — serviços necessários para manter o aplicativo e seus dados.',
          '**Autenticação e segurança** — ferramentas utilizadas para proteger contas e prevenir fraudes.',
          '**Monitoramento técnico** — serviços de diagnóstico e desempenho, quando implementados.',
          '**Autoridades públicas** — quando houver obrigação legal ou determinação válida.',
        ],
      },
      { p: 'Não compartilhamos com anunciantes, brokers de dados ou terceiros para finalidades de marketing.' },
    ],
  },
  {
    title: 'Seus direitos (LGPD, art. 18)',
    blocks: [
      { p: 'Você pode, a qualquer momento:' },
      {
        ul: [
          'Confirmação de que tratamos seus dados;',
          'Acesso aos dados pessoais;',
          'Correção de informações incompletas, inexatas ou desatualizadas;',
          'Anonimização, bloqueio ou eliminação de dados desnecessários ou tratados irregularmente;',
          'Portabilidade, quando aplicável e regulamentada;',
          'Informações sobre compartilhamentos;',
          'Eliminação dos dados tratados com consentimento, ressalvadas as hipóteses legais de conservação;',
          'Revogação do consentimento, quando aplicável;',
          'Revisão de decisões exclusivamente automatizadas que afetem seus interesses, quando aplicável.',
        ],
      },
      { p: `Para exercer seus direitos, entre em contato pelo e-mail ${CONTACT_EMAIL}. Respondemos em até 15 dias.` },
    ],
  },
  {
    title: 'Cookies e tecnologias de rastreamento',
    blocks: [
      { p: 'O aplicativo poderá utilizar identificadores técnicos, SDKs ou tecnologias semelhantes para autenticação, segurança, diagnóstico e desempenho, conforme sua implementação.' },
      { p: 'O uso de ferramentas de análise, publicidade ou rastreamento opcional deverá ser avaliado conforme suas finalidades, as permissões necessárias e a legislação aplicável.' },
      { p: 'Não afirmamos que o WAI utiliza ou deixa de utilizar cookies, pixels ou ferramentas específicas sem confirmar a configuração técnica do aplicativo.' },
      { p: 'Caso sejam implementadas tecnologias que dependam de consentimento, você poderá gerenciar suas preferências pelos meios disponibilizados.' },
    ],
  },
  {
    title: 'Segurança dos dados',
    blocks: [
      { p: 'Adotamos medidas técnicas e organizacionais compatíveis com os riscos do tratamento para proteger os dados pessoais contra acessos não autorizados, perda, alteração ou divulgação indevida.' },
      { p: 'As medidas devem acompanhar a evolução do aplicativo e poderão incluir controles de acesso, proteção das comunicações, registros de segurança e procedimentos de resposta a incidentes.' },
    ],
  },
  {
    title: 'Inteligência artificial e transferências internacionais',
    blocks: [
      { p: 'Recursos de inteligência artificial poderão ser incluídos no WAI conforme sua evolução. Quando disponíveis, as informações utilizadas, as finalidades e os fornecedores envolvidos serão informados de acordo com o funcionamento real do recurso.' },
    ],
  },
  {
    title: 'Mudanças nesta política',
    blocks: [
      { p: 'Quando ampliarmos as funcionalidades da WAI (notificações, integrações, comunidade, inteligência artificial), esta política será atualizada. Mudanças significativas serão comunicadas por e-mail e dentro do app antes de entrarem em vigor.' },
    ],
  },
  {
    title: 'Encarregado e contato',
    blocks: [
      { p: 'O Encarregado pelo Tratamento de Dados Pessoais (DPO), nos termos do art. 41 da LGPD e da Resolução CD/ANPD nº 18, de 16 de julho de 2024, é designado por **WAI TRAVEL TECH LTDA**, e pode ser contatado no canal oficial indicado a seguir.' },
      { p: `Contato para qualquer pergunta sobre esta política, exercício de direitos e denúncia: ${CONTACT_EMAIL}.` },
      { p: `Você também pode registrar a denúncia na Autoridade Nacional de Proteção de Dados (ANPD) em ${ANPD_LABEL}.` },
    ],
  },
];

const linkStyle = { color: '#3587F2' } as const;

/** Aplica **negrito** e transforma o e-mail de contato e o site da ANPD em links. */
function renderInline(text: string): ReactNode {
  return text.split('**').map((chunk, i) => {
    const content = chunk.split(CONTACT_EMAIL).map((part, j, arr) => (
      <Fragment key={j}>
        {part.split(ANPD_LABEL).map((sub, k, subArr) => (
          <Fragment key={k}>
            {sub}
            {k < subArr.length - 1 && (
              <a href={ANPD_URL} target="_blank" rel="noopener noreferrer" className="underline" style={linkStyle}>{ANPD_LABEL}</a>
            )}
          </Fragment>
        ))}
        {j < arr.length - 1 && (
          <a href={`mailto:${CONTACT_EMAIL}`} className="underline" style={linkStyle}>{CONTACT_EMAIL}</a>
        )}
      </Fragment>
    ));
    return i % 2 === 1
      ? <strong key={i} style={{ fontWeight: 'var(--font-weight-bold)' }}>{content}</strong>
      : <Fragment key={i}>{content}</Fragment>;
  });
}

export function PrivacyPolicyScreen({ onBack }: PrivacyPolicyScreenProps) {
  return (
    <div className="min-h-[100dvh] bg-white pb-10">
      <div className="sticky top-0 z-20 bg-white">
        <div className="flex items-center gap-3 px-4 pb-2" style={{ paddingTop: 'calc(max(16px, env(safe-area-inset-top)) + 12px)' }}>
          <BackButton onClick={onBack} />
        </div>
      </div>

      <div className="px-4 pt-4 space-y-6">
        <div>
          <h1 className="text-foreground" style={{ fontSize: 'var(--text-2xl, 24px)', fontWeight: 'var(--font-weight-bold)' }}>
            Política de privacidade
          </h1>
          <p className="text-muted-foreground mt-1.5" style={{ fontSize: 'var(--text-xs)', fontWeight: 'var(--font-weight-medium)' }}>
            POLÍTICA LGPD
          </p>
        </div>

        <p className="text-muted-foreground" style={{ fontSize: 'var(--text-xs)', fontWeight: 'var(--font-weight-medium)' }}>
          Versão 1.1 - Pré lançamento - Vigente desde 18 de maio de 2026
        </p>
        <div className="h-px" style={{ background: 'hsl(var(--divider))' }} />

        <p className="text-muted-foreground" style={{ fontSize: 'var(--text-sm)', lineHeight: 1.5 }}>
          {renderInline(`Esta política descreve como a WAI coleta, usa, armazena e protege seus dados pessoais. Está escrita para ser lida de fato, sem jargão decorativo. Dúvidas: ${CONTACT_EMAIL}`)}
        </p>

        {SECTIONS.map((section, idx) => (
          <section key={section.title} className="space-y-3">
            <h2 className="text-foreground" style={{ fontSize: 'var(--text-base)', fontWeight: 'var(--font-weight-bold)' }}>
              {idx + 1}. {section.title}
            </h2>
            <div className="space-y-3 text-muted-foreground" style={{ fontSize: 'var(--text-sm)', lineHeight: 1.5 }}>
              {section.blocks.map((block, bi) => {
                if ('ul' in block) {
                  return (
                    <ul key={bi} className="list-disc pl-5 space-y-0.5">
                      {block.ul.map((item) => <li key={item}>{renderInline(item)}</li>)}
                    </ul>
                  );
                }
                if ('note' in block) {
                  return <p key={bi} className="italic" style={{ fontSize: 'var(--text-xs)' }}>{block.note}</p>;
                }
                return <p key={bi}>{renderInline(block.p)}</p>;
              })}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}
