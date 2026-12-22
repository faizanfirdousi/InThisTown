import { useContext, useEffect, useRef } from 'react';
import { TownMap } from './drawTown.ts';
import { SessionContext } from './useSession.ts';

export function TownView({ onPick }: { onPick: (id: number) => void }) {
  const session = useContext(SessionContext)!, canvas = useRef<HTMLCanvasElement>(null), map = useRef<TownMap>(null);
  useEffect(() => {
    const el = canvas.current!, m = map.current = new TownMap(el), still = matchMedia('(prefers-reduced-motion: reduce)');
    let frame = 0, last = performance.now(), visible = true;
    const loop = (now: number) => {
      session.tick(now, (now - last) / 1000); last = now;
      if (visible) m.draw(session.mine, { clock: session.clock, speed: session.speed, playing: session.playing, picked: session.picked, still: still.matches });
      frame = requestAnimationFrame(loop);
    };
    const size = new ResizeObserver(() => m.resize()); size.observe(el);
    const seen = new IntersectionObserver(e => { visible = e.at(-1)!.isIntersecting; }); seen.observe(el);
    void document.fonts.ready.then(() => m.resize());
    frame = requestAnimationFrame(loop);
    return () => { cancelAnimationFrame(frame); size.disconnect(); seen.disconnect(); };
  }, [session]);
  return <div className="town">
    <canvas ref={canvas} role="img" aria-label="Map of the town with every resident. The Lives tab lists the same people by name." onClick={e => {
      const r = e.currentTarget.getBoundingClientRect(), id = map.current!.personAt(e.clientX - r.left, e.clientY - r.top); if (id >= 0) onPick(id);
    }} />
    <p className="key"><span><i className="k1" />Coping</span><span><i className="k2" />Strained</span><span><i className="k3" />Protesting, with a placard</span><span><i className="k4" />Police</span><span>Tap anyone to read their life</span></p>
  </div>;
}
