import Image from "next/image";
import { ImageOff, Layers2, ScanLine } from "lucide-react";
import type { RetinalPhoto } from "./clinic-data";

export default function RetinalPreview({
  photo, heatmap = false, scanId,
}: {
  photo?: RetinalPhoto;
  heatmap?: boolean;
  scanId?: number;
}) {
  return (
    <figure className="retinal-preview">
      <div className="preview-label"><ScanLine size={14} aria-hidden="true" /> Fundus image</div>
      {photo ? (
        <div className="viewfinder">
          <div className="retinal-photo" data-blurred={photo.blurred}>
            <Image src={photo.src} width={768} height={768} alt={photo.alt} loading="eager" />
            {heatmap && <div className="heatmap-overlay" aria-hidden="true" />}
            {scanId !== undefined && <div className="scan-sweep" key={scanId} aria-hidden="true" />}
          </div>
        </div>
      ) : (
        <div className="preview-unavailable">
          <ImageOff size={24} aria-hidden="true" />
          <span>Upload preview available during the original session</span>
        </div>
      )}
      <figcaption className="preview-caption">
        {heatmap ? <span className="preview-effect"><span /> Illustrative Grad-CAM</span> : null}
        {photo?.blurred ? <span>Simulated blur</span> : null}
        {photo?.source ? (
          <a href={photo.source} target="_blank" rel="noreferrer">{photo.credit}</a>
        ) : null}
      </figcaption>
    </figure>
  );
}

export function HeatmapSwitch({ checked, onChange }: { checked: boolean; onChange: (checked: boolean) => void }) {
  return (
    <label className="heatmap-switch">
      <Layers2 size={17} aria-hidden="true" />
      <span>Show Grad-CAM Heatmap</span>
      <input className="visually-hidden" type="checkbox" role="switch" checked={checked} onChange={(event) => onChange(event.target.checked)} />
      <span className="switch-track" aria-hidden="true" />
    </label>
  );
}
