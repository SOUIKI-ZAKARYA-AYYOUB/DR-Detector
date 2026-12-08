"use client";

import Link from "next/link";
import { ArrowRight, Plus, Upload } from "lucide-react";
import { useRef, useState } from "react";
import {
  getPriorityTier,
  getProjectedRank,
  sampleIds,
  samples,
  type SampleId,
} from "./clinic-data";
import { useClinic } from "./clinic-context";
import RetinalPreview, { HeatmapSwitch } from "./retinal-preview";
import { PriorityBadge, SeverityBadge } from "./specialist-queue";

export default function NurseScreening() {
  const {
    data,
    patientId,
    setPatientId,
    clinic,
    setClinic,
    addClinic,
    scan,
    heatmap,
    setHeatmap,
    uploadError,
    loadSample,
    uploadPhoto,
    sendToPriorityQueue,
    startNextPatient,
  } = useClinic();

  const fileInput = useRef<HTMLInputElement>(null);
  const [addingClinic, setAddingClinic] = useState(false);
  const [newClinicName, setNewClinicName] = useState("");
  const [clinicError, setClinicError] = useState("");

  const { capture, pending, prediction, error: inferenceError } = scan;
  const activePhoto = capture.upload?.photo ?? samples[capture.sample].photo;
  const trimmedId = patientId.trim().toUpperCase();
  const alreadyInQueue = data.queue.some((patient) => patient.id === trimmedId);

  const isHighRisk = prediction?.severity === "Referable DR";
  const isUncertain = prediction?.severity === "Uncertain";
  const isLowRisk = prediction?.severity === "Low Risk";
  const isUngradable = prediction?.severity === "Ungradable";
  const canShowHeatmap = Boolean(prediction && (isHighRisk || isUncertain) && prediction.heatmapUrl);
  const projectedRank = prediction
    ? getProjectedRank(data.queue, prediction.score, alreadyInQueue ? trimmedId : undefined)
    : 1;
  const priorityTier = prediction
    ? getPriorityTier(prediction.score, prediction.severity)
    : "Routine";

  function handleAddClinic(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const res = addClinic(newClinicName, true);
    if (!res.ok) {
      setClinicError(res.error ?? "Could not add clinic.");
      return;
    }
    setNewClinicName("");
    setClinicError("");
    setAddingClinic(false);
  }

  return (
    <div className="screen-page">
      <div className="page-heading page-heading-row">
        <div>
          <h1>Screen retinal image</h1>
          <p>
            Upload a JPG, PNG, or DICOM scan to run live MobileNetV2 prediction and place the
            patient in the priority queue.
          </p>
        </div>
        <button type="button" className="button secondary-button" onClick={startNextPatient}>
          <Plus size={15} aria-hidden="true" />
          New patient
        </button>
      </div>

      <div className="screening-grid">
        <section className="panel" aria-labelledby="patient-heading">
          <div className="panel-heading">
            <h2 id="patient-heading">1. Patient &amp; retinal image</h2>
          </div>

          <div className="panel-body">
            <div className="patient-strip">
              <div className="field">
                <label htmlFor="patient-id">Patient ID</label>
                <input
                  id="patient-id"
                  value={patientId}
                  onChange={(event) => setPatientId(event.target.value)}
                  autoComplete="off"
                  maxLength={36}
                  placeholder="DZ-13-0482"
                  required
                />
              </div>
              <div className="field">
                <div className="field-label-row">
                  <label htmlFor="clinic">Clinic</label>
                  <button
                    type="button"
                    className="text-action"
                    onClick={() => {
                      setAddingClinic((open) => !open);
                      setClinicError("");
                    }}
                  >
                    {addingClinic ? "Cancel" : "+ Add clinic"}
                  </button>
                </div>
                <select
                  id="clinic"
                  value={clinic}
                  onChange={(event) => setClinic(event.target.value)}
                >
                  {data.clinics.map((option) => (
                    <option key={option} value={option}>
                      {option}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {addingClinic && (
              <form className="add-clinic-form" onSubmit={handleAddClinic}>
                <div className="add-clinic-row">
                  <input
                    id="new-clinic-screen"
                    name="newClinic"
                    type="text"
                    aria-label="New clinic name"
                    value={newClinicName}
                    onChange={(event) => {
                      setNewClinicName(event.target.value);
                      if (clinicError) setClinicError("");
                    }}
                    placeholder="e.g. Oran — EPSP Clinic"
                    maxLength={64}
                    autoFocus
                  />
                  <button type="submit" className="button primary-button compact-button">
                    Add
                  </button>
                </div>
                {clinicError && (
                  <p className="field-error" role="alert">
                    {clinicError}
                  </p>
                )}
              </form>
            )}

            <div
              className="upload-box"
              onDragOver={(event) => event.preventDefault()}
              onDrop={(event) => {
                event.preventDefault();
                const file = event.dataTransfer.files[0];
                if (file) void uploadPhoto(file);
              }}
            >
              <RetinalPreview
                photo={activePhoto}
                heatmap={heatmap && !pending && canShowHeatmap}
                heatmapUrl={prediction?.heatmapUrl}
                heatmapStrength={isHighRisk ? "high" : "moderate"}
              />

              <div className="upload-toolbar">
                <div className="upload-description">
                  <Upload size={16} aria-hidden="true" />
                  <div>
                    <strong>{capture.upload?.fileName ?? "Upload a retinal image"}</strong>
                    <small>JPG, PNG, WebP, or DICOM (.dcm) · Runs locally in browser</small>
                  </div>
                </div>
                <input
                  ref={fileInput}
                  id="photo-upload"
                  type="file"
                  accept=".jpg,.jpeg,.png,.webp,.dcm,.dicom,image/jpeg,image/png,image/webp,application/dicom"
                  aria-label="Upload retinal image (JPG, PNG, or DICOM)"
                  hidden
                  onChange={(event) => {
                    const file = event.target.files?.[0];
                    event.target.value = "";
                    if (file) void uploadPhoto(file);
                  }}
                />
                <button
                  className="button secondary-button upload-button"
                  type="button"
                  onClick={() => fileInput.current?.click()}
                >
                  {capture.upload ? "Replace" : "Choose file"}
                </button>
              </div>
            </div>

            {uploadError && (
              <p className="field-error" role="alert">
                {uploadError}
              </p>
            )}

            <div className="quick-samples" role="group" aria-labelledby="samples-heading">
              <h3 id="samples-heading">Test images (predicted live by trained CNN)</h3>
              <div className="sample-buttons-three">
                {sampleIds.map((id: SampleId) => {
                  const active = !capture.upload && capture.sample === id;
                  return (
                    <button
                      key={id}
                      className="sample-button"
                      type="button"
                      aria-pressed={active}
                      onClick={() => loadSample(id)}
                    >
                      <strong>{samples[id].name}</strong>
                      <small>{samples[id].shortLabel}</small>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </section>

        <section className="panel" aria-labelledby="result-heading" aria-busy={pending}>
          <div className="panel-heading">
            <h2 id="result-heading">2. Risk probability &amp; queue</h2>
            <span className="plain-tag">
              MobileNetV2{prediction?.inferenceMs ? ` · ${prediction.inferenceMs} ms` : ""}
            </span>
          </div>

          <div className="panel-body result-body">
            <p className="visually-hidden" role="status">
              {pending
                ? "Running MobileNetV2 inference."
                : !prediction
                  ? "Prediction unavailable."
                  : prediction.score === null
                    ? "Ungradable image."
                    : `${prediction.score}% DR risk probability. ${prediction.predictedGrade}.`}
            </p>

            {pending ? (
              <div className="scanning-result">
                <h3>Running MobileNetV2 CNN…</h3>
                <p>Evaluating image quality and running on-device neural network inference.</p>
                <div className="scan-progress" key={scan.id} aria-hidden="true">
                  <span />
                </div>
              </div>
            ) : inferenceError || !prediction ? (
              <div className="scanning-result">
                <h3>Inference error</h3>
                <p>{inferenceError || "Could not analyze this image."}</p>
              </div>
            ) : (
              <>
                <div className="quality-row">
                  <div>
                    <h3>Image quality</h3>
                    <p>{prediction.qualityNote}</p>
                  </div>
                  <span
                    className="badge"
                    data-tone={prediction.quality === "PASS" ? "neutral" : "risk"}
                  >
                    {prediction.quality}
                  </span>
                </div>

                <div className="risk-panel">
                  <div className="risk-header-row">
                    <h3>DR risk probability</h3>
                    {prediction.score !== null && (
                      <span className="predicted-grade-label">
                        Predicted: <strong>{prediction.predictedGrade}</strong>
                      </span>
                    )}
                  </div>
                  {prediction.score !== null ? (
                    <>
                      <div className="score-row">
                        <strong className="risk-score" data-high={isHighRisk ? "true" : undefined}>
                          {prediction.score}
                          <span>%</span>
                        </strong>
                        <SeverityBadge severity={prediction.severity} />
                      </div>
                      <div
                        className="score-track"
                        data-high={isHighRisk ? "true" : undefined}
                        aria-hidden="true"
                      >
                        <span style={{ width: `${Math.max(2, prediction.score)}%` }} />
                      </div>
                      <p className="finding-note">{prediction.findings}</p>
                    </>
                  ) : (
                    <p className="prediction-blocked">{prediction.findings}</p>
                  )}
                </div>

                {prediction.classes.length > 0 && (
                  <div className="class-breakdown" aria-label="5-class MobileNetV2 probabilities">
                    {prediction.classes.map((cls) => (
                      <div key={cls.key} className="class-row">
                        <span className="class-name">{cls.label}</span>
                        <span className="class-bar" aria-hidden="true">
                          <span style={{ width: `${cls.probability}%` }} />
                        </span>
                        <strong className="class-pct">{cls.probability.toFixed(1)}%</strong>
                      </div>
                    ))}
                  </div>
                )}

                {canShowHeatmap && <HeatmapSwitch checked={heatmap} onChange={setHeatmap} />}

                <div className="queue-preview-box">
                  <div className="queue-preview-head">
                    <span>3. Priority queue placement</span>
                    <PriorityBadge tier={priorityTier} />
                  </div>
                  <p>
                    {alreadyInQueue ? (
                      <>
                        Patient <strong>{trimmedId}</strong> is in the queue at{" "}
                        <strong>Rank #{projectedRank}</strong>.
                      </>
                    ) : prediction.score !== null ? (
                      <>
                        With <strong>{prediction.score}%</strong> DR risk, this patient will enter
                        at <strong>Rank #{projectedRank}</strong>.
                      </>
                    ) : (
                      <>
                        Retake photo first, or refer to <strong>Rank #{projectedRank}</strong> for
                        manual review.
                      </>
                    )}
                  </p>
                </div>

                <div className="result-action">
                  <p className="action-summary">
                    {isHighRisk && "Recommended: add to the priority queue for specialist review."}
                    {isUncertain &&
                      "Safety rule: uncertain cases are never treated as negative — route to specialist review."}
                    {isLowRisk &&
                      "Routine 12-month follow-up stored locally. Clinicians may still override and refer."}
                    {isUngradable &&
                      "Please retake the photo, or refer for manual examination if recapture fails."}
                  </p>

                  {!alreadyInQueue ? (
                    <button
                      className={`button ${isHighRisk || isUncertain ? "primary-button" : "secondary-button"} referral-button`}
                      type="button"
                      disabled={!trimmedId}
                      onClick={sendToPriorityQueue}
                    >
                      {isHighRisk || isUncertain
                        ? `Add to Priority Queue (Rank #${projectedRank})`
                        : isLowRisk
                          ? "Add to Queue (Clinician Override)"
                          : "Refer for Manual Exam"}
                      <ArrowRight size={16} aria-hidden="true" />
                    </button>
                  ) : (
                    <div className="post-referral-actions">
                      <Link className="button primary-button" href="/queue/">
                        View Priority Queue
                        <ArrowRight size={16} aria-hidden="true" />
                      </Link>
                      <button
                        className="button secondary-button"
                        type="button"
                        onClick={startNextPatient}
                      >
                        Screen Next Patient
                      </button>
                    </div>
                  )}
                </div>
              </>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
