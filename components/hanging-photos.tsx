import type { CSSProperties } from "react";

const links = Array.from({ length: 15 }, (_, index) => index);
const railGlyphs = Array.from({ length: 25 }, (_, index) => index);

const edges = ["left", "right", "top", "bottom"] as const;

export type GalleryPhoto = {
  source: string;
  alt: string;
  width: number;
  height: number;
};

export function GalleryFrame({ photo, index, portrait }: { photo: GalleryPhoto; index: number; portrait: boolean }) {
  const { source, alt, width, height } = photo;
  return (
    <figure className="hanging-frame gallery-frame" data-index={index} data-portrait={portrait || undefined} style={{ "--frame-ratio": width / height } as CSSProperties}>
      <span className="hanging-anchor" aria-hidden="true">[o]</span>
      <div className="hanging-load">
        <div className="hanging-chains" aria-hidden="true">
          {links.map((index) => (
            <span className="hanging-link-pair" key={index} style={{ "--step": index / (links.length - 1) } as CSSProperties}>
              <span>{index % 2 === 0 ? "o" : ":"}</span><span>{index % 2 === 0 ? "o" : ":"}</span>
            </span>
          ))}
        </div>
        <div className="hanging-mount">
          {edges.map((edge) => (
            <div className={`hanging-edge hanging-edge-${edge}`} key={edge} aria-hidden="true">
              <span>{edge === "left" || edge === "right" ? "::::::::::::::::::::::::::::::::" : "................................"}</span>
            </div>
          ))}
          <div className="hanging-front">
            <div className="hanging-mat">
              <img src={source} alt={alt} width={width} height={height} fetchPriority={index === 0 ? "high" : "auto"} />
            </div>
            <div className="hanging-hardware" aria-hidden="true">
              <span className="hanging-clasp">8</span><span className="hanging-clasp">8</span>
            </div>
            {["top", "bottom"].map((edge) => (
              <div className={`hanging-rail hanging-rail-${edge}`} key={edge} aria-hidden="true">
                <span className="hanging-corner">+</span>
                {railGlyphs.map((index) => <span className="hanging-inlay" key={index}>=</span>)}
                <span className="hanging-corner">+</span>
              </div>
            ))}
            {["left", "right"].map((edge) => (
              <div className={`hanging-upright hanging-upright-${edge}`} key={edge} aria-hidden="true">
                {links.map((index) => <span key={index}>#</span>)}
              </div>
            ))}
          </div>
        </div>
      </div>
    </figure>
  );
}
