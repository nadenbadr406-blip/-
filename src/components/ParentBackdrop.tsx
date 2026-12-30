/**
 * Renders the user's deep-space starry planets wallpaper cleanly across
 * mobile and wide desktop screens for the Parent account and role view.
 */
export function ParentBackdrop() {
  const imgSrc = '/assets/aistudio/parents__466aeee5.jpeg';
  return (
    <div
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden bg-[#06070B]"
      aria-hidden="true"
    >
      <div className="grid h-full w-full grid-cols-1 sm:grid-cols-2 lg:grid-cols-3">
        <img
          src={imgSrc}
          alt=""
          className="h-full w-full object-cover object-center"
        />
        <img
          src={imgSrc}
          alt=""
          className="hidden h-full w-full -scale-x-100 object-cover object-[center_25%] sm:block"
        />
        <img
          src={imgSrc}
          alt=""
          className="hidden h-full w-full scale-y-[-1] object-cover object-[center_70%] lg:block"
        />
      </div>

      {/* Soft cosmic dimming layer for crisp legibility on dark glass cards */}
      <div className="absolute inset-0 bg-[#06070B]/35" />
    </div>
  );
}
