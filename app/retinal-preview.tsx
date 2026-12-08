import Image from "next/image";
import { ImageOff } from "lucide-react";
import type { RetinalPhoto } from "./clinic-data";

export default function RetinalPreview({
  photo,
  heatmap = false,
  heatmapUrl,
  heatmapStrength = "high",
}: {
  photo?: RetinalPhoto;
  heatmap?: boolean;
  heatmapUrl?: string;
  heatmapStrength?: "high" | "moderate";
}) {
  return (
    <figure className="retinal-preview">
      <div className="preview-top-row">
        <span className="preview-label">Fundus image</span>
        {photo?.isDicom && <span className="plain-tag">DICOM</span>}
      </div>

      {photo ? (
        <div className="retinal-photo" data-blurred={photo.blurred ? "true" : undefined}>
          <Image src={photo.src} width={768} height={768} alt={photo.alt} loading="eager" />
          {heatmap &&
            (heatmapUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={heatmapUrl}
                alt=""
                aria-hidden="true"
                className="heatmap-img"
              />
            ) : (
              <div
                className="heatmap-overlay"
                data-strength={heatmapStrength}
                aria-hidden="true"
              />
            ))}
        </div>
      ) : (
        <div className="preview-unavailable">
          <ImageOff size={22} aria-hidden="true" />
          <span>Upload preview available during the original session</span>
        </div>
      )}

      <figcaption className="preview-caption">
        {heatmap ? (
          <span>
            {heatmapUrl
              ? "Grad-CAM from MobileNetV2 (visual aid only)"
              : "Illustrative Grad-CAM overlay (visual aid only)"}
          </span>
        ) : null}
        {photo?.blurred ? <span>Simulated blur &amp; low exposure</span> : null}
        {photo?.dicomSummary ? <span>{photo.dicomSummary}</span> : null}
        {photo?.source && !photo.isDicom ? (
          <a href={photo.source} target="_blank" rel="noreferrer">
            {photo.credit}
          </a>
        ) : null}
      </figcaption>
    </figure>
  );
}

export function HeatmapSwitch({
  checked,
  onChange,
}: {
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <label className="heatmap-switch">
      <span>Show Grad-CAM heatmap</span>
      <input
        className="visually-hidden"
        type="checkbox"
        role="switch"
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
      />
      <span className="switch-track" aria-hidden="true" />
    </label>
  );
}
