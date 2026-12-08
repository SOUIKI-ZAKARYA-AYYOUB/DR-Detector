"use client";

import { CircleCheck, ClipboardList, ScanEye, Stethoscope, X } from "lucide-react";
import { useEffect, useRef, useState, useSyncExternalStore, type KeyboardEvent } from "react";
import {
  clinics, defaultPatientId, getClinicData, getServerClinicData, samples, subscribeToClinicData,
  updateClinicData, type QueuePatient, type RetinalPhoto, type ReviewStatus, type SampleId, type Severity,
} from "./clinic-data";
import NurseScreening, { type Capture, type Scan } from "./nurse-screening";
import { SpecialistDrawer, SpecialistQueue } from "./specialist-queue";

const tabs = [
  { id: "nurse", name: "Nurse Screening (EPSP Clinic)", icon: Stethoscope },
  { id: "specialist", name: "Specialist Queue (CHU / EPH)", icon: ClipboardList },
] as const;

type ClinicTab = (typeof tabs)[number]["id"];
const acceptedTypes = new Set(["image/jpeg", "image/png", "image/webp"]);
const photoSizeLimit = 10 * 1024 * 1024;

export default function ClinicConsole() {
  const data = useSyncExternalStore(subscribeToClinicData, getClinicData, getServerClinicData);
  const [tab, setTab] = useState<ClinicTab>("nurse");
  const [patientId, setPatientId] = useState(defaultPatientId);
  const [clinic, setClinic] = useState<string>(clinics[0]);
  const [scan, setScan] = useState<Scan>({ capture: { sample: "healthy" }, pending: false, id: 0 });
  const [heatmap, setHeatmap] = useState(false);
  const [uploadError, setUploadError] = useState("");
  const [uploadedReferrals, setUploadedReferrals] = useState<Record<string, RetinalPhoto>>({});
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [toast, setToast] = useState<{ message: string } | null>(null);
  const scanTimer = useRef<number | undefined>(undefined);
  const toastTimer = useRef<number | undefined>(undefined);
  const scanSequence = useRef(0);
  const uploadSequence = useRef(0);
  const activeUpload = useRef<string | undefined>(undefined);
  const uploadUrls = useRef(new Set<string>());
  const currentPatient = data.queue.find((patient) => patient.id === selectedId);
  const id = patientId.trim().toUpperCase();
  const referred = data.queue.some((patient) => patient.id === id);
  const waiting = data.queue.filter((patient) => patient.reviewStatus === "Awaiting review").length;

  useEffect(() => {
    const urls = uploadUrls.current;
    return () => {
      window.clearTimeout(scanTimer.current);
      window.clearTimeout(toastTimer.current);
      uploadSequence.current += 1;
      urls.forEach((url) => URL.revokeObjectURL(url));
      urls.clear();
    };
  }, []);

  function startScan(capture: Capture) {
    window.clearTimeout(scanTimer.current);
    const previousUrl = activeUpload.current;
    const newUrl = capture.upload?.photo.src;
    if (previousUrl && previousUrl !== newUrl && !Object.values(uploadedReferrals).some((photo) => photo.src === previousUrl)) {
      URL.revokeObjectURL(previousUrl);
      uploadUrls.current.delete(previousUrl);
    }
    activeUpload.current = newUrl;

    const revision = ++scanSequence.current;
    setHeatmap(false);
    setScan({ capture, id: revision, pending: true });
    scanTimer.current = window.setTimeout(() => {
      setScan({ capture, id: revision, pending: false });
      if (capture.sample === "healthy" && id) {
        updateClinicData((current) => ({
          ...current,
          routineScreenings: [
            ...current.routineScreenings.filter((record) => record.patientId !== id),
            { patientId: id, clinic, score: samples.healthy.score },
          ],
        }));
      }
    }, 1000);
  }

  function loadSample(sample: SampleId) {
    uploadSequence.current += 1;
    setUploadError("");
    startScan({ sample });
  }

  async function uploadPhoto(file: File) {
    const sequence = ++uploadSequence.current;
    setUploadError("");
    if (!acceptedTypes.has(file.type) && !(file.type === "" && /\.(jpe?g|png|webp)$/i.test(file.name))) {
      setUploadError("Choose a JPEG, PNG, or WebP photo.");
      return;
    }
    if (file.size > photoSizeLimit) {
      setUploadError("Choose a photo that is 10 MB or smaller.");
      return;
    }

    const url = URL.createObjectURL(file);
    const preview = new window.Image();
    preview.src = url;
    try {
      await preview.decode();
    } catch {
      URL.revokeObjectURL(url);
      if (sequence === uploadSequence.current) setUploadError("This photo could not be opened. Choose another file.");
      return;
    }
    if (sequence !== uploadSequence.current) {
      URL.revokeObjectURL(url);
      return;
    }
    uploadUrls.current.add(url);
    startScan({ sample: scan.capture.sample, upload: { photo: { src: url, alt: "Uploaded fundus photo" }, fileName: file.name } });
  }

  function showToast(message: string) {
    window.clearTimeout(toastTimer.current);
    setToast({ message });
    toastTimer.current = window.setTimeout(() => setToast(null), 4800);
  }

  function sendReferral() {
    if (!id || scan.pending || scan.capture.sample !== "referable" || getClinicData().queue.some((patient) => patient.id === id)) return;

    const photo = scan.capture.upload?.photo;
    if (photo) setUploadedReferrals((uploads) => ({ ...uploads, [id]: photo }));

    const patient: QueuePatient = {
      id, clinic, score: samples.referable.score, aiSeverity: samples.referable.severity,
      photo: photo ? "upload" : "referable", reviewStatus: "Awaiting review",
    };
    updateClinicData((current) => ({ ...current, latestReferral: id, queue: [patient, ...current.queue] }));
    showToast("Patient added to the specialist priority queue");
  }

  function reviewPatient(id: string, status: Exclude<ReviewStatus, "Awaiting review">, severity: Severity) {
    const original = getClinicData().queue.find((patient) => patient.id === id);
    if (!original) return;

    updateClinicData((current) => ({
      ...current,
      latestReferral: current.latestReferral === id ? null : current.latestReferral,
      queue: current.queue.map((patient) =>
        patient.id === id ? { ...patient, reviewStatus: status, reviewSeverity: severity } : patient
      ),
      corrections: status === "Reclassified"
        ? [...current.corrections, {
            patientId: id, previous: original.reviewSeverity ?? original.aiSeverity, corrected: severity, loggedAt: new Date().toISOString(),
          }]
        : current.corrections,
    }));

    if (status === "Reclassified") showToast("Correction logged for model retraining feedback loop");
    if (status === "Confirmed / Urgent") showToast("Confirmed / Urgent. Call action recorded in the demo.");
    if (status === "Reviewed / Low Risk") showToast("Patient marked Low Risk");
  }

  function handleTabKeys(event: KeyboardEvent<HTMLButtonElement>) {
    if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
    const alternate = tab === "nurse" ? "specialist" : "nurse";
    const next = event.key === "Home" ? "nurse" : event.key === "End" ? "specialist" : alternate;
    event.preventDefault();
    setTab(next);
    document.getElementById(`tab-${next}`)?.focus();
  }

  const feedback = toast && (
    <div className="toast" role="status">
      <CircleCheck aria-hidden="true" size={19} />
      <span>{toast.message}</span>
      <button className="icon-button" type="button" aria-label="Dismiss notification" onClick={() => setToast(null)}>
        <X size={17} aria-hidden="true" />
      </button>
    </div>
  );

  return (
    <div className="application" id="top">
      <a className="skip-link" href="#clinic-content">Skip to clinic workspace</a>
      <header className="site-header">
        <div className="shell header-inner">
          <a className="brand" href="#top">
            <span className="brand-mark"><ScanEye size={21} aria-hidden="true" /></span>
            RetinaGuard
          </a>
          <span className="offline-pill"><span aria-hidden="true" /> Offline Mode: Ready (Edge CNN)</span>
        </div>
        <div className="shell">
          <div className="tabs" role="tablist" aria-label="Clinic workflow">
            {tabs.map(({ id, name, icon: Icon }) => (
              <button key={id} id={`tab-${id}`} type="button" role="tab" aria-selected={tab === id}
                aria-controls={`panel-${id}`} tabIndex={tab === id ? 0 : -1} onClick={() => setTab(id)} onKeyDown={handleTabKeys}>
                <Icon size={18} aria-hidden="true" />
                <span>{name}</span>
                {id === "specialist" && <span className="tab-count" aria-label={`${waiting} awaiting review`}>{waiting}</span>}
              </button>
            ))}
          </div>
        </div>
      </header>

      <main className="shell clinic-content" id="clinic-content" tabIndex={-1}>
        <div id="panel-nurse" role="tabpanel" aria-labelledby="tab-nurse" hidden={tab !== "nurse"}>
          <NurseScreening patientId={patientId} clinic={clinic} scan={scan} uploadError={uploadError} heatmap={heatmap}
            referred={referred} onPatientChange={setPatientId} onClinicChange={setClinic} onHeatmapChange={setHeatmap}
            onSample={loadSample} onUpload={uploadPhoto}
            onUploadPreset={(sample) => startScan({ ...scan.capture, sample })} onRefer={sendReferral} />
        </div>
        <div id="panel-specialist" role="tabpanel" aria-labelledby="tab-specialist" hidden={tab !== "specialist"}>
          <SpecialistQueue queue={data.queue} latestReferral={data.latestReferral} onOpen={setSelectedId} />
        </div>
      </main>
      <footer className="site-footer"><p className="shell">Clinical Decision Support Prototype — Triage Only. Final diagnosis remains with a certified ophthalmologist.</p></footer>

      {currentPatient ? (
        <SpecialistDrawer key={currentPatient.id} patient={currentPatient} upload={uploadedReferrals[currentPatient.id]}
          onClose={() => setSelectedId(null)} onReview={reviewPatient} feedback={feedback} />
      ) : feedback}
    </div>
  );
}
