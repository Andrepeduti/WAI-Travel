import React, { useEffect } from 'react';
import { motion, LayoutGroup } from 'framer-motion';
import { House, Storefront, SuitcaseRolling, UserCircle } from '@phosphor-icons/react';

export type TabType = 'home' | 'create' | 'store' | 'trips' | 'ai' | 'profile';

interface BottomNavigationProps {
  activeTab: TabType;
  onTabChange: (tab: TabType) => void;
  /** Mostra o item "Minha loja" (usuários que querem publicar e vender roteiros). */
  showStore?: boolean;
  /** false = escondida (ainda não sabemos quais itens mostrar); entra em fade quando fica true. */
  ready?: boolean;
}

const navItems: {
  id: TabType;
  label: string;
  renderIcon: (isActive: boolean) => React.ReactNode;
}[] = [
  {
    id: 'home',
    label: 'Início',
    renderIcon: (isActive) => (
      <House size={22} weight={isActive ? 'fill' : 'regular'} className="flex-shrink-0" />
    ),
  },
  {
    id: 'store',
    label: 'Minha loja',
    renderIcon: (isActive) => (
      <Storefront size={22} weight={isActive ? 'fill' : 'regular'} className="flex-shrink-0" />
    ),
  },
  {
    id: 'trips',
    label: 'Viagens',
    renderIcon: (isActive) => (
      <SuitcaseRolling size={22} weight={isActive ? 'fill' : 'regular'} className="flex-shrink-0" />
    ),
  },
  {
    id: 'profile',
    label: 'Perfil',
    renderIcon: (isActive) => (
      <UserCircle size={22} weight={isActive ? 'fill' : 'regular'} className="flex-shrink-0" />
    ),
  },
];

export function BottomNavigation({ activeTab, onTabChange, showStore = false, ready = true }: BottomNavigationProps) {
  const visibleItems = showStore ? navItems : navItems.filter((item) => item.id !== 'store');

  useEffect(() => {
    // Set global CSS variable for toast offset (93px = 64px height + 29px bottom spacing)
    document.documentElement.style.setProperty('--toast-bottom-offset', '93px');
    return () => {
      document.documentElement.style.removeProperty('--toast-bottom-offset');
    };
  }, []);

  return (
    <motion.nav
      // A navbar é fixed: sem isto, a rolagem que muda na troca de aba é animada como se os botões tivessem subido.
      layoutScroll
      className="fixed bottom-[29px] left-1/2 -translate-x-1/2 z-40 w-[358px] max-w-[calc(100vw-32px)] pointer-events-none"
      initial={{ opacity: ready ? 1 : 0 }}
      animate={{ opacity: ready ? 1 : 0 }}
      transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
      aria-hidden={!ready}
    >
      <LayoutGroup id="bottom-navigation-group">
        <div
          className={`flex flex-row justify-between items-center ${ready ? 'pointer-events-auto' : ''} bg-[#FFFFFF] w-[358px] max-w-full h-[64px] px-[12px] py-[8px]`}
          style={{
            boxShadow: '0px 8px 24px rgba(29, 41, 57, 0.121569)',
            borderRadius: '32px',
          }}
        >
          {visibleItems.map((item) => {
            const isActive = activeTab === item.id;

            return (
              <motion.button
                key={item.id}
                layout
                onClick={() => onTabChange(item.id)}
                className={`relative flex items-center justify-center cursor-pointer select-none outline-none transition-colors h-[48px] ${
                  isActive
                    ? 'bg-[#9ecc3b] text-[#080B43] px-[16px] rounded-[24px] font-semibold'
                    : 'text-[#141530] w-[48px] rounded-full hover:bg-black/5 active:scale-95'
                }`}
                transition={{
                  type: 'spring',
                  stiffness: 450,
                  damping: 32,
                }}
              >
                <span className="flex items-center justify-center">
                  {item.renderIcon(isActive)}
                </span>

                {isActive && (
                  <motion.span
                    layout
                    initial={{ opacity: 0, width: 0, marginLeft: 0 }}
                    animate={{ opacity: 1, width: 'auto', marginLeft: 8 }}
                    exit={{ opacity: 0, width: 0, marginLeft: 0 }}
                    transition={{ duration: 0.18, ease: 'easeOut' }}
                    className="font-bold text-[14px] whitespace-nowrap overflow-hidden leading-none tracking-tight"
                    style={{ fontFamily: 'Urbanist, sans-serif' }}
                  >
                    {item.label}
                  </motion.span>
                )}
              </motion.button>
            );
          })}
        </div>
      </LayoutGroup>
    </motion.nav>
  );
}
