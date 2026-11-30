import { Fragment, type ReactNode } from 'react';
import { BackButton } from '@/components/ui/BackButton';

interface TermsOfUseScreenProps {
  onBack: () => void;
}

type Block = { p: string } | { ul: string[] };

interface Section {
  title: string;
  blocks: Block[];
}

const CONTACT_EMAIL = 'contato@wai.com.br';

// Texto conforme o frame "Termos de Uso" do Figma. A numeração é gerada pela ordem das seções
// (no Figma o número 6 aparece repetido). Trechos entre ** são destacados em negrito.
const SECTIONS: Section[] = [
  {
    title: 'Sobre o WAI',
    blocks: [
      { p: 'O WAI é um aplicativo de venda de roteiros de viagem que conecta criadores que vendem roteiros a pessoas que desejam comprá-los. Os roteiros são conteúdos digitais criados por seus respectivos autores. A plataforma facilita sua publicação, descoberta, compra e acesso. O aplicativo também oferece recursos complementares para organizar viagens.' },
      { p: 'O WAI não é uma agência de viagens e não vende passagens, hospedagens ou passeios de terceiros.' },
    ],
  },
  {
    title: 'Quem pode usar',
    blocks: [
      { p: `Você precisa ter pelo menos **18 anos completos** para usar o WAI. O serviço não se destina a menores de 18 anos. Pais, responsáveis ou qualquer pessoa que identifique cadastro de menor pode solicitar exclusão imediata em ${CONTACT_EMAIL}.` },
      { p: 'Você se compromete a fornecer informações verdadeiras no cadastro, manter seus dados atualizados e proteger suas credenciais de acesso. Você é responsável pelas atividades realizadas na sua conta e deve comunicar ao WAI qualquer suspeita de uso indevido.' },
    ],
  },
  {
    title: 'O que o WAI faz',
    blocks: [
      {
        ul: [
          'Permite que criadores publiquem roteiros de viagem.',
          'Permite que usuários descubram e comprem roteiros.',
          'Disponibiliza os roteiros adquiridos conforme as condições da oferta.',
          'Oferece recursos complementares de planejamento de viagens, conforme as funcionalidades disponíveis.',
        ],
      },
      { p: 'A publicação de roteiros é gratuita e ilimitada. O WAI recebe comissão sobre as vendas, conforme as condições informadas aos criadores.' },
    ],
  },
  {
    title: 'O que o WAI NÃO garante',
    blocks: [
      {
        ul: [
          'Que todas as informações dos roteiros estarão sempre atualizadas. Confira horários, preços, disponibilidade e condições dos locais antes de viajar.',
          'Que estabelecimentos, atrações, transportes ou outros serviços mencionados nos roteiros estarão disponíveis ou funcionarão conforme o planejado.',
          'Que a experiência de viagem será exatamente como descrita pelo criador.',
          'Disponibilidade ininterrupta do aplicativo. Podem ocorrer interrupções para manutenção, correções ou por motivos fora do nosso controle.',
        ],
      },
      { p: '**Importante:** o WAI não substitui a verificação das informações necessárias para sua viagem. Os criadores são responsáveis pelo conteúdo que publicam, sem prejuízo das responsabilidades legais do WAI.' },
    ],
  },
  {
    title: 'Compras, pagamentos e direito de arrependimento',
    blocks: [
      { p: 'Os preços dos roteiros são apresentados antes da confirmação da compra. A transação será processada pelos meios de pagamento disponibilizados no aplicativo.' },
      { p: 'O WAI poderá cobrar comissão sobre as vendas, conforme a taxa e as condições informadas previamente ao criador.' },
      { p: '**Direito de arrependimento (CDC, art. 49).** Nas contratações realizadas pela internet, o consumidor poderá exercer o direito de arrependimento nas hipóteses legais aplicáveis, observado o prazo de sete dias previsto no Código de Defesa do Consumidor. O acesso a um roteiro digital não significa, por si só, renúncia a esse direito.' },
      { p: `Para solicitar cancelamento ou reembolso, entre em contato pelo canal ${CONTACT_EMAIL}. Os pedidos serão tratados conforme a legislação aplicável e as condições da compra.` },
    ],
  },
  {
    title: 'Assinaturas e cancelamento',
    blocks: [
      { p: '**Direito de arrependimento (CDC, art. 49).** Ao contratar uma assinatura paga do WAI, você terá o prazo legal de 7 dias corridos, contados da contratação, para exercer o direito de arrependimento e solicitar o reembolso integral, conforme a legislação aplicável. Quando a contratação ocorrer pela App Store ou Google Play, a solicitação de reembolso deverá seguir o procedimento da respectiva plataforma.' },
    ],
  },
  {
    title: 'Condições para criadores e vendedores',
    blocks: [
      { p: 'Ao publicar e vender roteiros no WAI, você é responsável pela qualidade, precisão e legalidade do conteúdo, bem como por garantir que possui os direitos necessários sobre os materiais utilizados.' },
      { p: 'A publicação de roteiros é gratuita. Sobre cada venda, será aplicada uma comissão descontada do valor a repassar ao criador, conforme as condições de pagamento informadas pela plataforma.' },
      { p: 'Ao publicar, você autoriza o WAI a exibir e disponibilizar seus roteiros para divulgação e comercialização no aplicativo, sem transferência da titularidade do conteúdo.' },
      { p: 'É proibido publicar conteúdo ilegal, fraudulento ou que viole direitos de terceiros. O WAI poderá remover conteúdos ou suspender a funcionalidade de venda em caso de violação destes Termos ou da legislação aplicável.' },
    ],
  },
  {
    title: 'Conteúdo que você cria',
    blocks: [
      { p: 'Os roteiros e demais conteúdos que você publica continuam sendo de sua titularidade, conforme os direitos aplicáveis.' },
      { p: 'Ao publicar conteúdo no WAI, você concede à plataforma uma licença não exclusiva e gratuita para armazenar, exibir e disponibilizar esse conteúdo dentro do aplicativo, além de realizar a divulgação necessária à operação do serviço, nos limites destas condições.' },
      { p: 'Essa licença não transfere a propriedade do conteúdo ao WAI. Utilizações promocionais que ultrapassem as finalidades autorizadas dependerão da autorização necessária. Você é responsável por garantir que possui os direitos ou as autorizações necessários para publicar os materiais.' },
      { p: `O WAI poderá analisar denúncias e remover conteúdos que violem estes Termos ou a legislação. Denúncias de violação de direitos podem ser enviadas para ${CONTACT_EMAIL}` },
    ],
  },
  {
    title: 'Conduta esperada',
    blocks: [
      { p: 'Você concorda em não:' },
      {
        ul: [
          'Utilizar o WAI para fins ilegais ou fraudulentos.',
          'Publicar informações falsas, enganosas ou que violem direitos de terceiros.',
          'Copiar, revender ou distribuir roteiros de outros criadores sem autorização.',
          'Publicar imagens, textos ou outros materiais sem possuir os direitos necessários.',
          'Manipular vendas, avaliações ou reputações, quando esses recursos estiverem disponíveis.',
          'Tentar acessar contas, sistemas ou dados de outros usuários sem autorização.',
          'Utilizar automações para prejudicar o funcionamento da plataforma ou coletar dados indevidamente.',
        ],
      },
      { p: 'O descumprimento poderá levar à remoção do conteúdo, à suspensão de funcionalidades ou ao encerramento da conta.' },
    ],
  },
  {
    title: 'Propriedade intelectual do WAI',
    blocks: [
      { p: 'A marca WAI, seu logotipo, o design, o código, os textos próprios e os demais elementos da plataforma são protegidos pela legislação aplicável.' },
      { p: 'Você recebe uma licença pessoal, limitada, não exclusiva e intransferível para utilizar o aplicativo conforme sua finalidade.' },
      { p: 'Não é permitido copiar, modificar, redistribuir ou explorar comercialmente os elementos do WAI sem autorização, ressalvados os direitos garantidos por lei.' },
    ],
  },
  {
    title: 'Limitação de responsabilidade',
    blocks: [
      { p: 'O WAI busca manter a plataforma segura e funcional, mas não garante ausência absoluta de falhas, interrupções ou erros nas informações fornecidas por terceiros.' },
      { p: 'O WAI não se responsabiliza automaticamente por:' },
      {
        ul: [
          'Alterações em horários, preços ou condições de locais mencionados nos roteiros.',
          'Condutas de criadores ou terceiros que não sejam legalmente atribuíveis à plataforma.',
          'Problemas em serviços externos mencionados nos conteúdos.',
          'Decisões tomadas com base em informações que deveriam ter sido verificadas pelo usuário.',
        ],
      },
      { p: 'Essas disposições não excluem nem limitam responsabilidades que a legislação atribua ao WAI, inclusive as previstas no Código de Defesa do Consumidor.' },
    ],
  },
  {
    title: 'Encerramento da conta',
    blocks: [
      { p: `Você poderá solicitar a exclusão da sua conta pelo aplicativo ou pelo canal ${CONTACT_EMAIL}.` },
      { p: 'O WAI poderá suspender ou encerrar contas que violem estes Termos, pratiquem fraudes ou representem risco à plataforma e aos usuários. Sempre que adequado, informaremos o motivo e os meios disponíveis para contestação.' },
      { p: 'O encerramento da conta não elimina obrigações financeiras pendentes nem impede a conservação de dados exigida por lei. O tratamento dos dados após a exclusão seguirá nossa Política de Privacidade.' },
    ],
  },
  {
    title: 'Alterações nestes Termos',
    blocks: [
      { p: 'Estes Termos poderão ser atualizados quando houver mudanças no aplicativo, no modelo de negócio ou na legislação.' },
      { p: 'Alterações relevantes serão comunicadas pelos meios adequados. Quando necessário, solicitaremos nova aceitação antes da utilização do serviço afetado.' },
      { p: 'A versão vigente ficará disponível no aplicativo. As alterações respeitarão os direitos dos usuários e as obrigações legais aplicáveis.' },
    ],
  },
  {
    title: 'Lei aplicável e contato',
    blocks: [
      { p: 'Estes Termos são regidos pela legislação brasileira, incluindo o Marco Civil da Internet, a Lei Geral de Proteção de Dados, o Código Civil e o Código de Defesa do Consumidor.' },
    ],
  },
  {
    title: 'Contato',
    blocks: [
      { p: `Dúvidas, denúncias ou exercício de direitos: ${CONTACT_EMAIL}.` },
      { p: 'Para tratamento de dados pessoais, consulte também nossa **Política de Privacidade** em Configurações.' },
    ],
  },
];

/** Aplica **negrito** e transforma o e-mail de contato em link. */
function renderInline(text: string): ReactNode {
  return text.split('**').map((chunk, i) => {
    const parts = chunk.split(CONTACT_EMAIL);
    const content = parts.map((part, j) => (
      <Fragment key={j}>
        {part}
        {j < parts.length - 1 && (
          <a href={`mailto:${CONTACT_EMAIL}`} className="underline" style={{ color: '#3587F2' }}>{CONTACT_EMAIL}</a>
        )}
      </Fragment>
    ));
    return i % 2 === 1
      ? <strong key={i} style={{ fontWeight: 'var(--font-weight-bold)' }}>{content}</strong>
      : <Fragment key={i}>{content}</Fragment>;
  });
}

export function TermsOfUseScreen({ onBack }: TermsOfUseScreenProps) {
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
            Termos de Uso e Condições
          </h1>
          <p className="text-muted-foreground mt-1.5" style={{ fontSize: 'var(--text-xs)', fontWeight: 'var(--font-weight-medium)' }}>
            POLÍTICA LGPD
          </p>
        </div>

        <p className="text-muted-foreground" style={{ fontSize: 'var(--text-xs)', fontWeight: 'var(--font-weight-medium)' }}>
          Versão 1.0 — Pré-lançamento · Última atualização: 13 de outubro de 2026
        </p>
        <div className="h-px" style={{ background: 'hsl(var(--divider))' }} />

        <p className="text-muted-foreground" style={{ fontSize: 'var(--text-sm)', lineHeight: 1.5 }}>
          Estes Termos regem o uso do aplicativo WAI. Ao criar uma conta, fazer login ou continuar usando o app, você concorda com estes Termos e com nossa Política de Privacidade. Se não concorda, não utilize o aplicativo.
        </p>

        {SECTIONS.map((section, idx) => (
          <section key={section.title} className="space-y-3">
            <h2 className="text-foreground" style={{ fontSize: 'var(--text-base)', fontWeight: 'var(--font-weight-bold)' }}>
              {idx + 1}. {section.title}
            </h2>
            <div className="space-y-3 text-muted-foreground" style={{ fontSize: 'var(--text-sm)', lineHeight: 1.5 }}>
              {section.blocks.map((block, bi) =>
                'ul' in block ? (
                  <ul key={bi} className="list-disc pl-5 space-y-0.5">
                    {block.ul.map((item) => <li key={item}>{renderInline(item)}</li>)}
                  </ul>
                ) : (
                  <p key={bi}>{renderInline(block.p)}</p>
                ),
              )}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}
