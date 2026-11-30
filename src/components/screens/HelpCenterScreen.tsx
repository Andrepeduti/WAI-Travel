import { useMemo, useState } from 'react';
import { Icon } from '@/components/ui/Icon';
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '@/components/ui/accordion';
import { BackButton } from '@/components/ui/BackButton';
import { ContactUsSheet } from '@/components/travel/ContactUsSheet';

interface HelpCenterScreenProps {
  onBack: () => void;
}

// Conteúdo conforme o frame "Central de ajuda" do Figma.
const faqSections = [
  {
    title: 'Sobre a WAI',
    items: [
      { q: 'Como o WAI funciona?', a: 'A WAI te ajuda a transformar ideias em viagens. Você pode descobrir roteiros feitos por outros viajantes, criar o seu do zero ou adaptar um roteiro para deixar a viagem com a sua cara.' },
      { q: 'Como a IA pode me ajudar a criar uma viagem?', a: 'A IA da WAI, o Walter, pode planejar um roteiro inteiro ou preencher os dias que ainda estão vazios, sempre levando em conta suas preferências. Ele também pode otimizar seu roteiro, reorganizando atividades para aproveitar melhor o tempo, e sugerir lugares e experiências com base no seu perfil.' },
      { q: 'Como os roteiros são recomendados para mim?', a: 'A WAI considera suas preferências, destinos de interesse, estilo de viagem e interações no app para sugerir roteiros que tenham mais a ver com você.' },
      { q: 'O que faz um criador ficar em alta?', a: 'Criadores com roteiros bem avaliados, relevantes e que geram interesse e interação na comunidade podem ganhar mais destaque na WAI.' },
    ],
  },
  {
    title: 'Compra e venda',
    items: [
      { q: 'O que acontece depois que compro um roteiro?', a: 'Seu roteiro fica disponível na sua conta para você acessar quando quiser. E o melhor: você ainda pode personalizá-lo para deixar a viagem com a sua cara.' },
      { q: 'Quem pode publicar roteiros?', a: 'Qualquer pessoa pode compartilhar suas experiências na WAI. Crie um roteiro, conte suas melhores dicas e publique para ajudar outros viajantes.' },
      { q: 'Preciso pagar para publicar um roteiro?', a: 'Não. Publicar um roteiro na WAI é gratuito. Uma taxa é descontada apenas quando o roteiro é vendido, e o valor é informado antes da publicação.' },
      { q: 'Como recebo pelas minhas vendas?', a: 'O valor das suas vendas fica disponível para resgate em um dia fixo de cada mês. O pagamento é realizado automaticamente na data definida pela WAI.' },
      { q: 'Posso editar meu roteiro depois de publicado?', a: 'Não. Depois que o roteiro é publicado, ele não pode ser editado. Por isso, revise todas as informações antes de publicar.' },
      { q: 'Posso personalizar um roteiro que comprei?', a: 'Sim! Você pode usar um roteiro que comprou como ponto de partida e adaptar os dias, lugares e atividades para deixar tudo do seu jeito.' },
      { q: 'Posso compartilhar meu roteiro?', a: 'Claro! Você pode compartilhar seu roteiro com quem quiser ou publicá-lo na WAI para que outros viajantes possam descobrir e aproveitar suas dicas.' },
      { q: 'Como funciona o prazo para responder às dúvidas?', a: 'Por enquanto, as dúvidas sobre os roteiros à venda são feitas por e-mail, usando os endereços cadastrados nas contas WAI do viajante e do criador. O tempo médio de resposta é calculado com base no histórico do criador. Criadores novos não possuem essa informação até acumularem respostas suficientes. O tempo e a frequência das respostas podem impactar a reputação e a visibilidade dos roteiros.' },
      { q: 'Posso pedir reembolso?', a: 'Por se tratar de um produto digital, não oferecemos reembolso após o roteiro ser acessado. Em casos específicos, você pode abrir um ticket pelo suporte, e nossa equipe avaliará a solicitação individualmente.' },
    ],
  },
  {
    title: 'Comunidade',
    items: [
      { q: 'Como funcionam as avaliações?', a: 'Depois de conhecer um roteiro, você pode contar como foi sua experiência. Suas avaliações ajudam outros viajantes a escolherem melhor e também ajudam os criadores a melhorarem seus roteiros.' },
      { q: 'Como denunciar um roteiro ou usuário?', a: 'Se encontrar um conteúdo ou comportamento que viole as diretrizes da WAI, você pode fazer uma denúncia diretamente pelo aplicativo. Nossa equipe analisará o caso.' },
      { q: 'O que acontece quando bloqueio alguém?', a: 'Ao bloquear uma pessoa, vocês deixam de interagir conforme as opções de privacidade disponíveis na WAI.' },
      { q: 'Como a WAI mantém a comunidade segura?', a: 'A WAI conta com recursos de denúncia, bloqueio e moderação para ajudar a manter a comunidade um espaço seguro e confiável para todo mundo.' },
    ],
  },
];

/** Minúsculas e sem acentos, para a busca ignorar diferenças de grafia. */
const normalize = (text: string) => text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

export function HelpCenterScreen({ onBack }: HelpCenterScreenProps) {
  const [query, setQuery] = useState('');
  const [contactOpen, setContactOpen] = useState(false);

  const visibleSections = useMemo(() => {
    const term = normalize(query.trim());
    if (!term) return faqSections;
    return faqSections
      .map((section) => ({
        ...section,
        items: section.items.filter((item) => normalize(`${item.q} ${item.a}`).includes(term)),
      }))
      .filter((section) => section.items.length > 0);
  }, [query]);

  return (
    <div className="min-h-[100dvh] bg-[#F2F2F2] pb-8">
      <div className="sticky top-0 z-20 bg-[#F2F2F2]">
        <div className="flex items-center gap-4 px-4 pb-6" style={{ paddingTop: 'calc(max(16px, env(safe-area-inset-top)) + 12px)' }}>
          <BackButton onClick={onBack} />
          <h1 className="text-[#171F2C]" style={{ fontSize: 20, fontWeight: 700 }}>
            Central de ajuda
          </h1>
        </div>
      </div>

      <div className="px-4 pt-6 space-y-6">
        <label className="flex items-center gap-2 px-4 h-[49px] rounded-[12px] bg-[#FEFEFE] border border-transparent focus-within:border-[#A855F7]">
          <Icon name="search" size={16} className="text-[#141530] flex-shrink-0" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Qual é a sua dúvida?"
            className="flex-1 min-w-0 !bg-transparent border-0 outline-none text-[#141530] placeholder:text-[#7F7F7F] !text-[14px]"
            style={{ fontWeight: 500 }}
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              aria-label="Limpar busca"
              className="flex-shrink-0 text-[#141530]"
            >
              <Icon name="close" size={16} />
            </button>
          )}
        </label>

        {visibleSections.length === 0 ? (
          <div className="flex flex-col items-center text-center pt-24">
            <div className="w-14 h-14 rounded-full bg-[#E5E5E5] flex items-center justify-center">
              <Icon name="search" size={20} className="text-[#141530]" />
            </div>
            <h2 className="text-[#141530] mt-6" style={{ fontSize: 16, fontWeight: 600 }}>
              Não encontramos essa resposta
            </h2>
            <p className="text-[#7F7F7F] mt-2 max-w-[260px]" style={{ fontSize: 14 }}>
              Tente buscar por outras palavras ou confira as dúvidas mais frequentes.
            </p>
            <button
              type="button"
              onClick={() => setContactOpen(true)}
              className="mt-6 h-[44px] px-6 rounded-[12px] border border-[#141530] text-[#141530]"
              style={{ fontSize: 14, fontWeight: 600 }}
            >
              Fale com a gente
            </button>
          </div>
        ) : (
          visibleSections.map((section) => (
            <section key={section.title} className="bg-white rounded-[16px] p-6 border border-[#F2F2F2]">
              <div className="flex items-center gap-2 mb-6">
                <h2 className="text-[#141530]" style={{ fontSize: 16, fontWeight: 600 }}>
                  {section.title}
                </h2>
              </div>
              <Accordion type="single" collapsible className="w-full">
                {section.items.map((item) => (
                  <AccordionItem key={item.q} value={`${section.title}-${item.q}`} className="border-b border-[#F2F2F2] pt-6 pb-4 first:pt-0 last:border-b-0 last:pb-0">
                    <AccordionTrigger
                      className="text-left gap-[59px] py-0 hover:no-underline text-[#141530] [&>svg]:text-[#646464]"
                      style={{ fontSize: 14, fontWeight: 500 }}
                    >
                      {item.q}
                    </AccordionTrigger>
                    <AccordionContent className="pt-3 pb-0">
                      <p className="text-[#7F7F7F]" style={{ fontSize: 14 }}>{item.a}</p>
                    </AccordionContent>
                  </AccordionItem>
                ))}
              </Accordion>
            </section>
          ))
        )}

        {visibleSections.length > 0 && (
        <button
          type="button"
          onClick={() => setContactOpen(true)}
          className="w-full bg-white rounded-[16px] p-4 flex items-center gap-4 text-left"
        >
          <div className="w-11 h-11 rounded-full bg-[#E5E5E5] flex items-center justify-center flex-shrink-0">
            <Icon name="help" size={20} className="text-[#141530]" />
          </div>
          <div className="flex-1 min-w-0">
            <span className="block text-[#141530]" style={{ fontSize: 14, fontWeight: 600 }}>
              Ainda precisa de ajuda?
            </span>
            <span className="block text-[#7F7F7F] mt-1" style={{ fontSize: 12 }}>
              Não encontrou a resposta que procurava? Fale com a gente.
            </span>
          </div>
          <Icon name="chevron_right" size={18} className="text-[#141530] flex-shrink-0" />
        </button>
        )}
      </div>

      <ContactUsSheet isOpen={contactOpen} onClose={() => setContactOpen(false)} />
    </div>
  );
}
