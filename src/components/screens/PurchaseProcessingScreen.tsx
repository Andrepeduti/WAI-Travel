/** Tela "Finalizando sua compra…" exibida entre a aprovação e o sucesso. */
export function PurchaseProcessingScreen() {
  return (
    <div className="fixed inset-0 z-50 flex flex-col items-center justify-center gap-5" style={{ background: '#0B0C26' }}>
      <div
        className="w-12 h-12 rounded-full animate-spin"
        style={{ border: '4px solid rgba(255,255,255,0.15)', borderTopColor: '#9DCC36' }}
      />
      <p className="text-white text-[15px] font-medium">Finalizando sua compra...</p>
    </div>
  );
}
