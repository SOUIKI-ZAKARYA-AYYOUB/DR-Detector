"use client";

import Link from "next/link";
import { ArrowDown, ChevronDown, ChevronRight, Plus, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import {
  getPriorityTier,
  samples,
  severities,
  sortQueueByPriority,
  type PriorityTier,
  type QueuePatient,
  type RetinalPhoto,
  type ReviewStatus,
  type Severity,
} from "./clinic-data";
import { useClinic } from "./clinic-context";
import RetinalPreview, { HeatmapSwitch } from "./retinal-preview";
import { ToastBanner } from "./site-shell";

type ReviewAction = Exclude<ReviewStatus, "Awaiting review">;
type QueueFilter = "all" | "waiting" | "reviewed";

export function SeverityBadge({ severity }: { severity: Severity }) {
  return (
    <span className="badge" data-tone={severity === "Referable DR" ? "risk" : "neutral"}>
      {severity}
    </span>
  );
}

export function PriorityBadge({ tier }: { tier: PriorityTier }) {
  return (
    <span className="badge" data-tone={tier === "Urgent" ? "risk" : "neutral"}>
      {tier}
    </span>
  );
}

function StatusBadge({ status }: { status: ReviewStatus }) {
  return (
    <span className="badge" data-tone={status === "Confirmed / Urgent" ? "risk" : "neutral"}>
      {status}
    </span>
  );
}

export function SpecialistQueue() {
  const { data, uploadedReferrals, referralHeatmaps, reviewPatient, addClinic, setClinic } = useClinic();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [filter, setFilter] = useState<QueueFilter>("all");
  const [clinicFilter, setClinicFilter] = useState<string>("all");
  const [addingClinic, setAddingClinic] = useState(false);
  const [newClinicName, setNewClinicName] = useState("");
  const [clinicError, setClinicError] = useState("");

  const rankedAll = sortQueueByPriority(data.queue);
  const rankById = new Map(rankedAll.map((p, index) => [p.id, index + 1]));

  // Include all configured clinics plus any clinic referenced on existing patients
  const clinicOptions = Array.from(
    new Set([...data.clinics, ...rankedAll.map((p) => p.clinic)])
  );

  const clinicScoped =
    clinicFilter === "all"
      ? rankedAll
      : rankedAll.filter((patient) => patient.clinic === clinicFilter);

  const filtered = clinicScoped.filter((patient) => {
    if (filter === "waiting") return patient.reviewStatus === "Awaiting review";
    if (filter === "reviewed") return patient.reviewStatus !== "Awaiting review";
    return true;
  });

  const urgentCount = clinicScoped.filter(
    (p) => getPriorityTier(p.score, p.aiSeverity) === "Urgent"
  ).length;
  const waitingCount = clinicScoped.filter((p) => p.reviewStatus === "Awaiting review").length;

  const currentPatient = data.queue.find((p) => p.id === selectedId);

  function handleAddClinic(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const res = addClinic(newClinicName, true);
    if (!res.ok) {
      setClinicError(res.error ?? "Could not add clinic.");
      return;
    }
    if (res.clinic) {
      setClinicFilter(res.clinic);
      setClinic(res.clinic);
    }
    setNewClinicName("");
    setClinicError("");
    setAddingClinic(false);
  }

  return (
    <div className="queue-page">
      <div className="page-heading page-heading-row">
        <div>
          <h1>Specialist priority queue</h1>
          <p>
            Patients ordered by AI risk probability. Click a row to review the scan and record a
            decision.
          </p>
        </div>
        <Link className="button primary-button" href="/screen/">
          <Plus size={15} aria-hidden="true" />
          Screen patient
        </Link>
      </div>

      <section className="panel" aria-labelledby="queue-heading">
        <div className="panel-heading">
          <div>
            <h2 id="queue-heading">Risk-ranked triage list</h2>
            <p>
              {clinicFilter === "all"
                ? `${clinicScoped.length} patients`
                : `${clinicScoped.length} of ${rankedAll.length} patients in ${clinicFilter}`}{" "}
              · {urgentCount} urgent (≥80%) · {waitingCount} awaiting review
            </p>
          </div>

          <div className="queue-controls">
            <div className="clinic-filter-group">
              <select
                id="queue-clinic-filter"
                name="clinicFilter"
                className="clinic-filter"
                aria-label="Filter by clinic"
                value={clinicFilter}
                onChange={(event) => setClinicFilter(event.target.value)}
              >
                <option value="all">All clinics ({rankedAll.length})</option>
                {clinicOptions.map((option) => {
                  const count = rankedAll.filter((p) => p.clinic === option).length;
                  return (
                    <option key={option} value={option}>
                      {option} ({count})
                    </option>
                  );
                })}
              </select>
              <button
                type="button"
                className="button secondary-button compact-button"
                onClick={() => {
                  setAddingClinic((open) => !open);
                  setClinicError("");
                }}
              >
                {addingClinic ? "Cancel" : "+ Add clinic"}
              </button>
            </div>

            <div className="filter-pills" role="group" aria-label="Filter queue by status">
              {(
                [
                  ["all", `All (${clinicScoped.length})`],
                  ["waiting", `Awaiting (${waitingCount})`],
                  ["reviewed", `Reviewed (${clinicScoped.length - waitingCount})`],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  className="filter-pill"
                  aria-pressed={filter === key}
                  onClick={() => setFilter(key)}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {addingClinic && (
          <form className="queue-add-clinic" onSubmit={handleAddClinic}>
            <div className="add-clinic-row">
              <input
                id="new-clinic-queue"
                name="newClinic"
                type="text"
                aria-label="New clinic name"
                value={newClinicName}
                onChange={(event) => {
                  setNewClinicName(event.target.value);
                  if (clinicError) setClinicError("");
                }}
                placeholder="New clinic name (e.g. Oran — EPSP Clinic)"
                maxLength={64}
                autoFocus
              />
              <button type="submit" className="button primary-button compact-button">
                Add clinic
              </button>
            </div>
            {clinicError && (
              <p className="field-error" role="alert">
                {clinicError}
              </p>
            )}
          </form>
        )}

        <div className="table-scroll" tabIndex={0} role="region" aria-label="Priority queue table">
          <table className="queue-table">
            <thead>
              <tr>
                <th scope="col">Rank</th>
                <th scope="col">Patient ID</th>
                <th scope="col">Clinic &amp; source</th>
                <th scope="col" aria-sort="descending">
                  <span>
                    Risk score <ArrowDown size={13} aria-hidden="true" />
                  </span>
                </th>
                <th scope="col">Priority</th>
                <th scope="col">Severity</th>
                <th scope="col">Status</th>
                <th scope="col" aria-label="Open review"></th>
              </tr>
            </thead>
            <tbody>
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={8} className="empty-table-cell">
                    {clinicFilter !== "all" ? (
                      <>
                        No patients in <strong>{clinicFilter}</strong> match this filter.{" "}
                        <Link
                          className="inline-link"
                          href="/screen/"
                          onClick={() => setClinic(clinicFilter)}
                        >
                          Screen a patient for this clinic
                        </Link>{" "}
                        or{" "}
                        <button
                          type="button"
                          className="text-action"
                          onClick={() => {
                            setClinicFilter("all");
                            setFilter("all");
                          }}
                        >
                          show all clinics
                        </button>
                        .
                      </>
                    ) : (
                      "No patients match this filter."
                    )}
                  </td>
                </tr>
              ) : (
                filtered.map((patient) => {
                  const parts = patient.clinic.split(" — ");
                  const primaryClinic = parts[0];
                  const subClinic = parts.slice(1).join(" — ");
                  const metaLine = [subClinic, patient.sourceFormat].filter(Boolean).join(" · ");
                  const rank = rankById.get(patient.id) ?? 1;
                  const severity = patient.reviewSeverity ?? patient.aiSeverity;
                  const tier = getPriorityTier(patient.score, severity);
                  const isLatest = patient.id === data.latestReferral;

                  return (
                    <tr
                      key={patient.id}
                      onClick={() => setSelectedId(patient.id)}
                      data-new-referral={isLatest ? "true" : undefined}
                    >
                      <td>
                        <span className="rank-num">#{rank}</span>
                      </td>
                      <th scope="row">
                        <button
                          className="patient-link"
                          type="button"
                          onClick={(event) => {
                            event.stopPropagation();
                            setSelectedId(patient.id);
                          }}
                          aria-label={`Open patient ${patient.id}`}
                        >
                          {patient.id}
                        </button>
                        {isLatest && <span className="new-referral">Just added</span>}
                      </th>
                      <td>
                        <span className="wilaya">{primaryClinic}</span>
                        {metaLine && <span className="clinic-name">{metaLine}</span>}
                      </td>
                      <td>
                        {patient.score !== null ? (
                          <div className="table-score-cell">
                            <strong
                              className="table-score"
                              data-high={tier === "Urgent" ? "true" : undefined}
                            >
                              {patient.score}%
                            </strong>
                            <span className="mini-bar" aria-hidden="true">
                              <span
                                data-high={tier === "Urgent" ? "true" : undefined}
                                style={{ width: `${patient.score}%` }}
                              />
                            </span>
                          </div>
                        ) : (
                          <span className="clinic-name">Blocked</span>
                        )}
                      </td>
                      <td>
                        <PriorityBadge tier={tier} />
                      </td>
                      <td>
                        <SeverityBadge severity={severity} />
                      </td>
                      <td>
                        <StatusBadge status={patient.reviewStatus} />
                      </td>
                      <td className="queue-chevron">
                        <ChevronRight size={16} aria-hidden="true" />
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>

      {currentPatient && (
        <SpecialistDrawer
          key={currentPatient.id}
          patient={currentPatient}
          rank={rankById.get(currentPatient.id) ?? 1}
          upload={uploadedReferrals[currentPatient.id]}
          heatmapUrl={referralHeatmaps[currentPatient.id]}
          onClose={() => setSelectedId(null)}
          onReview={reviewPatient}
        />
      )}
    </div>
  );
}

export function SpecialistDrawer({
  patient,
  rank,
  upload,
  heatmapUrl,
  onClose,
  onReview,
}: {
  patient: QueuePatient;
  rank: number;
  upload?: RetinalPhoto;
  heatmapUrl?: string;
  onClose: () => void;
  onReview: (id: string, status: ReviewAction, severity: Severity) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [heatmap, setHeatmap] = useState(false);
  const [corrected, setCorrected] = useState<Severity | "">("");
  const photo = patient.photo === "upload" ? upload : samples[patient.photo].photo;
  const severity = patient.reviewSeverity ?? patient.aiSeverity;
  const tier = getPriorityTier(patient.score, severity);

  useEffect(() => {
    const modal = dialog.current;
    modal?.showModal();
    return () => {
      modal?.close();
    };
  }, []);

  return (
    <dialog
      ref={dialog}
      className="specialist-drawer"
      aria-labelledby="drawer-title"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="drawer-content">
        <header className="drawer-header">
          <div>
            <p>Specialist review · Rank #{rank}</p>
            <h2 id="drawer-title">{patient.id}</h2>
          </div>
          <button
            className="icon-button"
            type="button"
            aria-label="Close specialist review"
            onClick={onClose}
          >
            <X size={19} aria-hidden="true" />
          </button>
        </header>

        <div className="drawer-body">
          <dl className="drawer-details">
            <div>
              <dt>Clinic</dt>
              <dd>{patient.clinic}</dd>
            </div>
            <div>
              <dt>Risk score</dt>
              <dd className="drawer-score">
                {patient.score !== null ? `${patient.score}%` : "Manual"}
              </dd>
            </div>
            <div>
              <dt>Priority &amp; severity</dt>
              <dd className="drawer-badges">
                <PriorityBadge tier={tier} />
                <SeverityBadge severity={severity} />
              </dd>
            </div>
            <div>
              <dt>Status</dt>
              <dd>
                <StatusBadge status={patient.reviewStatus} />
              </dd>
            </div>
          </dl>

          <section className="drawer-scan" aria-labelledby="drawer-scan-title">
            <h3 id="drawer-scan-title">Retinal scan</h3>
            <RetinalPreview
              photo={photo}
              heatmap={heatmap}
              heatmapUrl={heatmapUrl}
              heatmapStrength={severity === "Referable DR" ? "high" : "moderate"}
            />
            {photo && <HeatmapSwitch checked={heatmap} onChange={setHeatmap} />}
          </section>

          <section className="review-actions" aria-labelledby="review-actions-title">
            <h3 id="review-actions-title">Human-in-the-loop decision</h3>
            <button
              className="button primary-button"
              type="button"
              onClick={() => onReview(patient.id, "Confirmed / Urgent", "Referable DR")}
            >
              Confirm High Risk &amp; Call Patient
            </button>

            <details className="correction">
              <summary>
                Reclassify / Correct AI Label <ChevronDown size={15} aria-hidden="true" />
              </summary>
              <form
                onSubmit={(event) => {
                  event.preventDefault();
                  if (corrected && corrected !== severity) {
                    onReview(patient.id, "Reclassified", corrected);
                  }
                }}
              >
                <div className="field">
                  <label htmlFor="corrected-severity">Corrected severity</label>
                  <select
                    id="corrected-severity"
                    value={corrected}
                    onChange={(event) => setCorrected(event.target.value as Severity | "")}
                  >
                    <option value="">Select severity</option>
                    {severities.map((option) => (
                      <option key={option} value={option}>
                        {option}
                      </option>
                    ))}
                  </select>
                </div>
                <button
                  className="button secondary-button"
                  type="submit"
                  disabled={!corrected || corrected === severity}
                >
                  Log correction
                </button>
              </form>
            </details>

            <button
              className="button secondary-button"
              type="button"
              onClick={() => onReview(patient.id, "Reviewed / Low Risk", "Low Risk")}
            >
              Mark Low Risk
            </button>
          </section>
        </div>
      </div>
      <ToastBanner />
    </dialog>
  );
}
