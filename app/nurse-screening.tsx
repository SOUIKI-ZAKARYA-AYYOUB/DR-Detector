"use client";

import {
  ArrowRight, CalendarDays, CircleAlert, CircleCheck, Eye, Focus, ImagePlus,
  ScanEye, ScanLine, Stethoscope, UserRound,
} from "lucide-react";
import { useRef } from "react";
import { clinics, sampleIds, samples, type RetinalPhoto, type SampleId } from "./clinic-data";
import RetinalPreview, { HeatmapSwitch } from "./retinal-preview";
import { SeverityBadge } from "./specialist-queue";

export type Capture = {
  sample: SampleId;
  upload?: { photo: RetinalPhoto; fileName: string };
};

export type Scan = {
  capture: Capture;
  pending: boolean;
  id: number;
};

const sampleIcons = { healthy: Eye, referable: ScanEye, blurry: Focus };

export default function NurseScreening({
  patientId, clinic, scan, uploadError, heatmap, referred, onPatientChange, onClinicChange,
  onHeatmapChange, onSample, onUpload, onUploadPreset, onRefer,
}: {
  patientId: string;
  clinic: string;
  scan: Scan;
  uploadError: string;
  heatmap: boolean;
  referred: boolean;
  onPatientChange: (id: string) => void;
  onClinicChange: (clinic: string) => void;
  onHeatmapChange: (checked: boolean) => void;
  onSample: (id: SampleId) => void;
  onUpload: (file: File) => void;
  onUploadPreset: (id: SampleId) => void;
  onRefer: () => void;
}) {
  const fileInput = useRef<HTMLInputElement>(null);
  const { capture, pending } = scan;
  const sample = samples[capture.sample];
  const photo = capture.upload?.photo ?? sample.photo;
  const referable = capture.sample === "referable";

  return (
    <>
      <div className="page-heading">
        <h1>Nurse screening</h1>
        <p>Screen a retinal photo and route the result from your EPSP clinic.</p>
      </div>
      <div className="screening-grid">
        <section className="panel patient-panel" aria-labelledby="patient-heading">
          <div className="panel-heading">
            <div className="heading-with-icon">
              <span className="panel-icon"><UserRound size={19} aria-hidden="true" /></span>
              <h2 id="patient-heading">Patient &amp; retinal image</h2>
            </div>
          </div>
          <div className="panel-body">
            <div className="patient-strip">
              <div className="field">
                <label htmlFor="patient-id">Patient ID</label>
                <input id="patient-id" value={patientId} onChange={(event) => onPatientChange(event.target.value)}
                  autoComplete="off" maxLength={36} placeholder="DZ-13-0482" required />
              </div>
              <div className="field">
                <label htmlFor="clinic">Wilaya / Clinic</label>
                <select id="clinic" value={clinic} onChange={(event) => onClinicChange(event.target.value)}>
                  {clinics.map((option) => <option key={option} value={option}>{option}</option>)}
                </select>
              </div>
            </div>
            <div
              className="upload-box"
              onDragOver={(event) => event.preventDefault()}
              onDrop={(event) => {
                event.preventDefault();
                const file = event.dataTransfer.files[0];
                if (file) onUpload(file);
              }}
            >
              <RetinalPreview photo={photo} heatmap={heatmap && !pending} scanId={pending ? scan.id : undefined} />
              <div className="upload-toolbar">
                <div className="upload-description">
                  <ImagePlus size={18} aria-hidden="true" />
                  <div>
                    <strong>{capture.upload?.fileName ?? "Upload a fundus photo"}</strong>
                    <small>JPEG, PNG, or WebP · Up to 10 MB</small>
                  </div>
                </div>
                <input ref={fileInput} id="photo-upload" type="file" accept="image/jpeg,image/png,image/webp"
                  aria-label="Fundus photo" hidden onChange={(event) => {
                    const file = event.target.files?.[0];
                    event.target.value = "";
                    if (file) onUpload(file);
                  }} />
                <button className="button secondary-button upload-button" type="button" onClick={() => fileInput.current?.click()}>
                  {capture.upload ? "Replace photo" : "Upload photo"}
                </button>
              </div>
            </div>
            {uploadError && <p className="field-error" role="alert"><CircleAlert size={16} aria-hidden="true" /> {uploadError}</p>}
            {capture.upload && (
              <div className="field upload-preset">
                <label htmlFor="upload-preset">Preset outcome for uploaded photo</label>
                <select id="upload-preset" value={capture.sample} onChange={(event) => onUploadPreset(event.target.value as SampleId)}>
                  {sampleIds.map((id) => <option key={id} value={id}>{samples[id].name}</option>)}
                </select>
              </div>
            )}
            <div className="quick-samples" role="group" aria-labelledby="samples-heading">
              <h3 id="samples-heading">Quick demo samples</h3>
              <div className="sample-buttons">
                {sampleIds.map((id) => {
                  const Icon = sampleIcons[id];
                  return (
                    <button key={id} className="sample-button" type="button" aria-pressed={!capture.upload && capture.sample === id} onClick={() => onSample(id)}>
                      <Icon size={17} aria-hidden="true" />
                      <span><small>Load Sample:</small> <strong>{samples[id].name}</strong></span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </section>

        <section className="panel result-panel" aria-labelledby="result-heading" aria-busy={pending}>
          <div className="panel-heading">
            <div className="heading-with-icon">
              <span className="panel-icon"><ScanLine size={19} aria-hidden="true" /></span>
              <h2 id="result-heading">On-Device AI Result</h2>
            </div>
            <span className="badge simulation-badge" data-tone="neutral">Simulation</span>
          </div>
          <div className="panel-body result-body">
            <p className="visually-hidden" role="status">
              {pending ? "Running simulated scan." : sample.score === null ? "Ungradable image." : `${sample.score}% simulated score. ${sample.severity}.`}
            </p>
            {pending ? (
              <div className="scanning-result">
                <span className="busy-icon"><ScanLine size={24} aria-hidden="true" /></span>
                <h3>Analyzing retinal image</h3>
                <p>Running the on-device screening demo.</p>
                <div className="scan-progress" key={scan.id} aria-hidden="true"><span /></div>
              </div>
            ) : (
              <>
                <div className="quality-row">
                  <div>
                    <h3>Image quality</h3>
                    <p>{sample.quality === "PASS" ? "Suitable for screening" : "Too Dark / Motion Blur"}</p>
                  </div>
                  <span className="badge quality-badge" data-tone={sample.quality === "PASS" ? "green" : "neutral"}>
                    {sample.quality === "PASS" ? <CircleCheck size={14} aria-hidden="true" /> : <CircleAlert size={14} aria-hidden="true" />}
                    {sample.quality}
                  </span>
                </div>
                <div className="risk-panel">
                  <h3>Risk score</h3>
                  {sample.score !== null ? (
                    <>
                      <div className="score-row">
                        <strong className="risk-score" data-high-risk={referable}>{sample.score}<span>%</span></strong>
                        <SeverityBadge severity={sample.severity} />
                      </div>
                      <div className="score-track" data-high-risk={referable} aria-hidden="true">
                        <span style={{ width: `${sample.score}%` }} />
                      </div>
                    </>
                  ) : <p className="prediction-blocked">Prediction blocked by image quality.</p>}
                </div>
                {referable && <HeatmapSwitch checked={heatmap} onChange={onHeatmapChange} />}
                <div className="result-action">
                  {capture.sample === "healthy" && (
                    <div className="action-note" data-tone="green">
                      <CalendarDays size={19} aria-hidden="true" />
                      <div>
                        <h3>Stored Locally</h3>
                        <p>Routine 12-Month Check-up (No City Travel Needed)</p>
                      </div>
                    </div>
                  )}
                  {referable && (
                    <>
                      <div className="action-note" data-tone="risk">
                        <Stethoscope size={19} aria-hidden="true" />
                        <div><h3>Priority referral</h3><p>Send this case for specialist review.</p></div>
                      </div>
                      <button className="button primary-button referral-button" type="button" disabled={referred || !patientId.trim()} onClick={onRefer}>
                        {referred ? "Added to Specialist Priority Queue" : "Send to Specialist Priority Queue"}
                        {referred ? <CircleCheck size={17} aria-hidden="true" /> : <ArrowRight size={17} aria-hidden="true" />}
                      </button>
                    </>
                  )}
                  {capture.sample === "blurry" && (
                    <div className="action-note" data-tone="neutral">
                      <CircleAlert size={19} aria-hidden="true" />
                      <h3>Ungradable Image — Please Retake Photo Immediately</h3>
                    </div>
                  )}
                </div>
              </>
            )}
          </div>
        </section>
      </div>
    </>
  );
}
