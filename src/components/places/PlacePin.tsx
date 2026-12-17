interface PlacePinProps {
  image: string;
  /** Diâmetro do corpo da gota (px). A altura total fica ~1,2× esse valor. */
  size?: number;
}

/** Pin em gota com foto; a ponta aponta para baixo e fica na base do elemento (ancore por ela). */
export function PlacePin({ image, size = 22 }: PlacePinProps) {
  return (
    <span className="relative block" style={{ width: size, height: size * 1.21 }}>
      <span
        className="absolute left-0 top-0 block rotate-45 rounded-full rounded-br-none bg-[#141530] p-[2px] shadow"
        style={{ width: size, height: size }}
      >
        <span className="block h-full w-full -rotate-45 rounded-full bg-cover bg-center" style={{ backgroundImage: `url("${image}")` }} />
      </span>
    </span>
  );
}
