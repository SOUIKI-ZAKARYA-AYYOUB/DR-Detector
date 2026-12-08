"use client";

import { ArrowDown, ChevronDown, ChevronRight, ClipboardList, Phone, ShieldCheck, X } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { samples, severities, type QueuePatient, type RetinalPhoto, type ReviewStatus, type Severity } from "./clinic-data";
import RetinalPreview, { HeatmapSwitch } from "./retinal-preview";

type ReviewAction = Exclude<ReviewStatus, "Awaiting review">;

export function SeverityBadge({ severity }: { severity: Severity }) {
  return <span className="badge" data-tone={severity === "Referable DR" ? "risk" : severity === "Low Risk" ? "green" : "neutral"}>{severity}</span>;
}

function StatusBadge({ status }: { status: ReviewStatus }) {
  return <span className="badge" data-tone={status === "Confirmed / Urgent" ? "risk" : status === "Awaiting review" ? "neutral" : "green"}>{status}</span>;
}

export function SpecialistQueue({
  queue, latestReferral, onOpen,
}: {
  queue: QueuePatient[];
  latestReferral: string | null;
  onOpen: (id: string) => void;
}) {
  const patients = [...queue].sort((a, b) =>
    Number(b.id === latestReferral) - Number(a.id === latestReferral) || b.score - a.score
  );

  return (
    <>
      <div className="page-heading">
        <h1>Specialist queue</h1>
        <p>Review referrals from EPSP clinics and record your triage decision.</p>
      </div>
      <section className="panel queue-panel" aria-labelledby="queue-heading">
        <div className="panel-heading queue-heading">
          <div className="heading-with-icon">
            <span className="panel-icon"><ClipboardList size={19} aria-hidden="true" /></span>
            <div>
              <h2 id="queue-heading">Referral triage</h2>
              <p>{latestReferral ? "Newest referral pinned above the risk-ranked queue." : "Ordered by AI risk score."}</p>
            </div>
          </div>
          <span className="badge queue-total" data-tone="neutral">{patients.length} patients</span>
        </div>
        <div className="table-scroll" tabIndex={0} role="region" aria-label="Referral triage table">
          <table className="queue-table">
            <thead>
              <tr>
                <th scope="col">Patient ID</th>
                <th scope="col">Wilaya / Clinic</th>
                <th scope="col" aria-sort={latestReferral ? "other" : "descending"}>
                  <span>AI risk score <ArrowDown size={13} aria-hidden="true" /></span>
                </th>
                <th scope="col">Severity</th>
                <th scope="col">Review status</th>
                <th scope="col" aria-label="Open review"></th>
              </tr>
            </thead>
            <tbody>
              {patients.map((patient) => {
                const [wilaya, clinic] = patient.clinic.split(" — ");
                return (
                  <tr key={patient.id} onClick={() => onOpen(patient.id)} data-new-referral={patient.id === latestReferral}>
                    <th scope="row">
                      <button className="patient-link" type="button" onClick={(event) => {
                        event.stopPropagation();
                        onOpen(patient.id);
                      }} aria-label={`Open patient ${patient.id}`}>{patient.id}</button>
                      {patient.id === latestReferral && <span className="new-referral">New referral</span>}
                    </th>
                    <td><span className="wilaya">{wilaya}</span><span className="clinic-name">{clinic}</span></td>
                    <td><strong className="table-score">{patient.score}%</strong></td>
                    <td><SeverityBadge severity={patient.reviewSeverity ?? patient.aiSeverity} /></td>
                    <td><StatusBadge status={patient.reviewStatus} /></td>
                    <td className="queue-chevron"><ChevronRight size={17} aria-hidden="true" /></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}

export function SpecialistDrawer({
  patient, upload, onClose, onReview, feedback,
}: {
  patient: QueuePatient;
  upload?: RetinalPhoto;
  onClose: () => void;
  onReview: (id: string, status: ReviewAction, severity: Severity) => void;
  feedback: ReactNode;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [heatmap, setHeatmap] = useState(false);
  const [corrected, setCorrected] = useState<Severity | "">("");
  const photo = patient.photo === "upload" ? upload : samples[patient.photo].photo;
  const severity = patient.reviewSeverity ?? patient.aiSeverity;

  useEffect(() => {
    const modal = dialog.current;
    modal?.showModal();
    return () => { modal?.close(); };
  }, []);

  return (
    <dialog
      ref={dialog}
      className="specialist-drawer"
      aria-labelledby="drawer-title"
      onCancel={(event) => { event.preventDefault(); onClose(); }}
      onClick={(event) => { if (event.target === event.currentTarget) onClose(); }}
    >
      <div className="drawer-content">
        <header className="drawer-header">
          <div>
            <p>Specialist review</p>
            <h2 id="drawer-title">{patient.id}</h2>
          </div>
          <button className="icon-button" type="button" aria-label="Close specialist review" onClick={onClose}>
            <X size={21} aria-hidden="true" />
          </button>
        </header>
        <div className="drawer-body">
          <dl className="drawer-details">
            <div><dt>Wilaya / Clinic</dt><dd>{patient.clinic}</dd></div>
            <div><dt>AI risk score</dt><dd className="drawer-score">{patient.score}%</dd></div>
            <div><dt>Current severity</dt><dd><SeverityBadge severity={severity} /></dd></div>
            <div><dt>Review status</dt><dd><StatusBadge status={patient.reviewStatus} /></dd></div>
          </dl>
          <section className="drawer-scan" aria-labelledby="drawer-scan-title">
            <h3 id="drawer-scan-title">Retinal scan</h3>
            <RetinalPreview photo={photo} heatmap={heatmap} />
            {photo && <HeatmapSwitch checked={heatmap} onChange={setHeatmap} />}
          </section>
          <section className="review-actions" aria-labelledby="review-actions-title">
            <h3 id="review-actions-title">Human-in-the-loop review</h3>
            <button className="button primary-button" type="button" onClick={() => onReview(patient.id, "Confirmed / Urgent", "Referable DR")}>
              <Phone size={17} aria-hidden="true" /> Confirm High Risk &amp; Call Patient
            </button>
            <details className="correction">
              <summary>Reclassify / Correct Label <ChevronDown size={16} aria-hidden="true" /></summary>
              <form onSubmit={(event) => {
                event.preventDefault();
                if (corrected && corrected !== severity) onReview(patient.id, "Reclassified", corrected);
              }}>
                <div className="field">
                  <label htmlFor="corrected-severity">Corrected severity</label>
                  <select id="corrected-severity" value={corrected} onChange={(event) => setCorrected(event.target.value as Severity | "")}>
                    <option value="">Select severity</option>
                    {severities.map((option) => <option key={option} value={option}>{option}</option>)}
                  </select>
                </div>
                <button className="button secondary-button" type="submit" disabled={!corrected || corrected === severity}>Log correction</button>
              </form>
            </details>
            <button className="button secondary-button" type="button" onClick={() => onReview(patient.id, "Reviewed / Low Risk", "Low Risk")}>
              <ShieldCheck size={17} aria-hidden="true" /> Mark Low Risk
            </button>
          </section>
        </div>
      </div>
      {feedback}
    </dialog>
  );
}
