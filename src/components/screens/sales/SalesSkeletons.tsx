import { Skeleton } from '@/components/ui/skeleton';

/** Card branco com barras de texto, igual ao layout real das tabs de "Suas vendas". */
export function SalesCardSkeleton({ lines = 3, className = '' }: { lines?: number; className?: string }) {
  return (
    <div className={`bg-white rounded-[16px] p-4 flex flex-col gap-3 shadow-sm ${className}`} aria-hidden>
      <Skeleton className="h-4 w-1/2 rounded" />
      {Array.from({ length: lines }).map((_, i) => (
        <Skeleton key={i} className={`h-3 rounded ${i === lines - 1 ? 'w-2/3' : 'w-full'}`} />
      ))}
    </div>
  );
}

/** Grade de cards de KPI (2 colunas), mesma altura do `KpiCard`. */
export function KpiGridSkeleton({ count = 4 }: { count?: number }) {
  return (
    <div className="grid grid-cols-2 gap-3" aria-hidden>
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className="border border-[#E3E3E3] rounded-[16px] p-4 h-[129px] flex flex-col justify-between">
          <div className="flex flex-col gap-2">
            <Skeleton className="h-4 w-4 rounded" />
            <Skeleton className="h-3 w-2/3 rounded" />
          </div>
          <div className="flex flex-col gap-2">
            <Skeleton className="h-4 w-1/2 rounded" />
            <Skeleton className="h-3 w-3/4 rounded" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function BalanceTabSkeleton() {
  return (
    <div className="flex flex-col gap-4 px-4 pb-10" aria-busy aria-label="Carregando saldo">
      <SalesCardSkeleton lines={3} className="h-[170px]" />
      <SalesCardSkeleton lines={3} className="h-[170px]" />
      <SalesCardSkeleton lines={6} className="h-[320px]" />
    </div>
  );
}

export function OverviewTabSkeleton() {
  return (
    <div className="flex flex-col gap-4 px-4 pb-10" aria-busy aria-label="Carregando vendas">
      <KpiGridSkeleton count={4} />
      <SalesCardSkeleton lines={5} className="h-[260px]" />
      <SalesCardSkeleton lines={4} className="h-[220px]" />
    </div>
  );
}

export function PerformanceTabSkeleton() {
  return (
    <div className="flex flex-col gap-4 px-4 pb-10" aria-busy aria-label="Carregando desempenho">
      <KpiGridSkeleton count={6} />
      <SalesCardSkeleton lines={5} className="h-[260px]" />
    </div>
  );
}

export function AudienceTabSkeleton() {
  return (
    <div className="flex flex-col gap-4 px-4 pb-10" aria-busy aria-label="Carregando público">
      <SalesCardSkeleton lines={2} className="h-[100px]" />
      <SalesCardSkeleton lines={4} className="h-[190px]" />
      <SalesCardSkeleton lines={4} className="h-[190px]" />
      <SalesCardSkeleton lines={3} className="h-[130px]" />
    </div>
  );
}
