"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import {
  defaultClinics,
  defaultPatientId,
  getClinicData,
  getNextPatientId,
  getProjectedRank,
  getServerClinicData,
  samples,
  subscribeToClinicData,
  updateClinicData,
  type ClinicData,
  type QueuePatient,
  type RetinalPhoto,
  type ReviewStatus,
  type SampleId,
  type Severity,
} from "./clinic-data";
import { predictRetinalImage, type CnnPrediction } from "./cnn-inference";
import { loadRetinalUpload } from "./dicom-reader";

export type Capture = {
  sample: SampleId;
  upload?: {
    photo: RetinalPhoto;
    fileName: string;
    formatLabel: string;
  };
};

export type Scan = {
  capture: Capture;
  pending: boolean;
  error: string;
  prediction: CnnPrediction | null;
  id: number;
};

type ClinicContextValue = {
  data: ClinicData;
  patientId: string;
  setPatientId: (id: string) => void;
  clinic: string;
  setClinic: (clinic: string) => void;
  addClinic: (name: string, selectForScreening?: boolean) => { ok: boolean; clinic?: string; error?: string };
  scan: Scan;
  heatmap: boolean;
  setHeatmap: (checked: boolean) => void;
  uploadError: string;
  uploadedReferrals: Record<string, RetinalPhoto>;
  referralHeatmaps: Record<string, string>;
  toast: { message: string } | null;
  dismissToast: () => void;
  loadSample: (sample: SampleId) => void;
  uploadPhoto: (file: File) => Promise<void>;
  sendToPriorityQueue: () => void;
  startNextPatient: () => void;
  reviewPatient: (id: string, status: Exclude<ReviewStatus, "Awaiting review">, severity: Severity) => void;
};

const ClinicContext = createContext<ClinicContextValue | null>(null);

export function ClinicProvider({ children }: { children: ReactNode }) {
  const data = useSyncExternalStore(subscribeToClinicData, getClinicData, getServerClinicData);
  const [patientId, setPatientId] = useState(defaultPatientId);
  const [clinic, setClinic] = useState<string>(defaultClinics[0]);
  const [scan, setScan] = useState<Scan>({
    capture: { sample: "referable" },
    pending: true,
    error: "",
    prediction: null,
    id: 0,
  });
  const [heatmap, setHeatmap] = useState(false);
  const [uploadError, setUploadError] = useState("");
  const [uploadedReferrals, setUploadedReferrals] = useState<Record<string, RetinalPhoto>>({});
  const [referralHeatmaps, setReferralHeatmaps] = useState<Record<string, string>>({});
  const [toast, setToast] = useState<{ message: string } | null>(null);

  const toastTimer = useRef<number | undefined>(undefined);
  const scanSequence = useRef(0);
  const uploadSequence = useRef(0);
  const activeUploadUrl = useRef<string | undefined>(undefined);
  const uploadUrls = useRef(new Set<string>());
  const clinicRef = useRef(clinic);
  const patientIdRef = useRef(patientId);
  const uploadedReferralsRef = useRef(uploadedReferrals);

  useEffect(() => {
    clinicRef.current = clinic;
  }, [clinic]);

  useEffect(() => {
    patientIdRef.current = patientId;
  }, [patientId]);

  useEffect(() => {
    uploadedReferralsRef.current = uploadedReferrals;
  }, [uploadedReferrals]);

  useEffect(() => {
    const urls = uploadUrls.current;
    return () => {
      window.clearTimeout(toastTimer.current);
      scanSequence.current += 1;
      uploadSequence.current += 1;
      urls.forEach((url) => URL.revokeObjectURL(url));
      urls.clear();
    };
  }, []);

  const showToast = useCallback((message: string) => {
    window.clearTimeout(toastTimer.current);
    setToast({ message });
    toastTimer.current = window.setTimeout(() => setToast(null), 5000);
  }, []);

  const dismissToast = useCallback(() => {
    window.clearTimeout(toastTimer.current);
    setToast(null);
  }, []);

  const runLivePrediction = useCallback(
    async (
      capture: Capture,
      source: HTMLImageElement | string,
      options?: { blurred?: boolean; fileName?: string; newObjectUrl?: string }
    ) => {
      const previousUrl = activeUploadUrl.current;
      const nextUrl = options?.newObjectUrl;
      if (
        previousUrl &&
        previousUrl !== nextUrl &&
        !Object.values(uploadedReferralsRef.current).some((photo) => photo.src === previousUrl)
      ) {
        URL.revokeObjectURL(previousUrl);
        uploadUrls.current.delete(previousUrl);
      }
      activeUploadUrl.current = nextUrl;

      const revision = ++scanSequence.current;
      setHeatmap(false);
      setScan({ capture, pending: true, error: "", prediction: null, id: revision });

      try {
        const prediction = await predictRetinalImage(source, {
          blurred: options?.blurred,
          fileName: options?.fileName,
        });
        if (revision !== scanSequence.current) return;

        setScan({ capture, pending: false, error: "", prediction, id: revision });

        const trimmedId = patientIdRef.current.trim().toUpperCase();
        if (prediction.severity === "Low Risk" && prediction.score !== null && trimmedId) {
          updateClinicData((current) => ({
            ...current,
            routineScreenings: [
              ...current.routineScreenings.filter((record) => record.patientId !== trimmedId),
              { patientId: trimmedId, clinic: clinicRef.current, score: prediction.score! },
            ],
          }));
        }
      } catch (err) {
        if (revision !== scanSequence.current) return;
        setScan({
          capture,
          pending: false,
          error: err instanceof Error ? err.message : "CNN inference failed on this image.",
          prediction: null,
          id: revision,
        });
      }
    },
    []
  );

  // Run initial live MobileNetV2 prediction on the default test scan on client mount
  useEffect(() => {
    const revision = ++scanSequence.current;
    const capture: Capture = { sample: "referable" };
    void predictRetinalImage(samples.referable.photo.src, { blurred: false })
      .then((prediction) => {
        if (revision !== scanSequence.current) return;
        setScan({ capture, pending: false, error: "", prediction, id: revision });
      })
      .catch((err) => {
        if (revision !== scanSequence.current) return;
        setScan({
          capture,
          pending: false,
          error: err instanceof Error ? err.message : "CNN inference failed on this image.",
          prediction: null,
          id: revision,
        });
      });
  }, []);

  const loadSample = useCallback(
    (sample: SampleId) => {
      uploadSequence.current += 1;
      setUploadError("");
      const item = samples[sample];
      void runLivePrediction({ sample }, item.photo.src, {
        blurred: Boolean("blurred" in item.photo && item.photo.blurred),
      });
    },
    [runLivePrediction]
  );

  const uploadPhoto = useCallback(
    async (file: File) => {
      const sequence = ++uploadSequence.current;
      setUploadError("");
      try {
        const loaded = await loadRetinalUpload(file);
        if (sequence !== uploadSequence.current) {
          if (loaded.objectUrl) URL.revokeObjectURL(loaded.objectUrl);
          return;
        }
        if (loaded.objectUrl) uploadUrls.current.add(loaded.objectUrl);

        await runLivePrediction(
          {
            sample: "referable",
            upload: {
              photo: loaded.photo,
              fileName: loaded.fileName,
              formatLabel: loaded.formatLabel,
            },
          },
          loaded.imageElement,
          {
            fileName: loaded.fileName,
            newObjectUrl: loaded.objectUrl,
          }
        );
      } catch (error) {
        if (sequence === uploadSequence.current) {
          setUploadError(error instanceof Error ? error.message : "This file could not be opened.");
        }
      }
    },
    [runLivePrediction]
  );

  function addClinic(rawName: string, selectForScreening = false) {
    const cleaned = rawName.trim().replace(/\s+/g, " ");
    if (cleaned.length < 2) {
      return { ok: false, error: "Enter a clinic name (at least 2 characters)." };
    }
    const current = getClinicData();
    const existing = current.clinics.find((c) => c.toLowerCase() === cleaned.toLowerCase());
    if (existing) {
      if (selectForScreening) setClinic(existing);
      return { ok: false, error: `"${existing}" is already in the clinic list.` };
    }
    updateClinicData((prev) => ({
      ...prev,
      clinics: [...prev.clinics, cleaned],
    }));
    if (selectForScreening) setClinic(cleaned);
    showToast(`Added clinic: ${cleaned}`);
    return { ok: true, clinic: cleaned };
  }

  function sendToPriorityQueue() {
    const id = patientId.trim().toUpperCase();
    const prediction = scan.prediction;
    if (!id || scan.pending || !prediction) return;

    const current = getClinicData();
    if (current.queue.some((patient) => patient.id === id)) return;

    const uploadPhotoObj = scan.capture.upload?.photo;
    if (uploadPhotoObj) {
      setUploadedReferrals((prev) => ({ ...prev, [id]: uploadPhotoObj }));
    }
    if (prediction.heatmapUrl) {
      setReferralHeatmaps((prev) => ({ ...prev, [id]: prediction.heatmapUrl! }));
    }

    const projectedRank = getProjectedRank(current.queue, prediction.score);
    const patient: QueuePatient = {
      id,
      clinic,
      score: prediction.score,
      aiSeverity: prediction.severity,
      predictedGrade: prediction.predictedGrade,
      photo: uploadPhotoObj ? "upload" : scan.capture.sample,
      reviewStatus: "Awaiting review",
      sourceFormat: scan.capture.upload?.formatLabel ?? "Test Scan",
      addedAt: new Date().toISOString(),
    };

    updateClinicData((prev) => ({
      ...prev,
      latestReferral: id,
      queue: [patient, ...prev.queue],
    }));

    const scoreText = prediction.score !== null ? `${prediction.score}% risk` : "manual review";
    showToast(`${id} added to Priority Queue at Rank #${projectedRank} (${scoreText}).`);
  }

  function startNextPatient() {
    const current = getClinicData();
    const existingIds = [
      ...current.queue.map((p) => p.id),
      ...current.routineScreenings.map((r) => r.patientId),
    ];
    const nextId = getNextPatientId(patientId, existingIds);
    setPatientId(nextId);
    setUploadError("");
    loadSample("healthy");
  }

  function reviewPatient(
    id: string,
    status: Exclude<ReviewStatus, "Awaiting review">,
    severity: Severity
  ) {
    const original = getClinicData().queue.find((patient) => patient.id === id);
    if (!original) return;

    updateClinicData((current) => ({
      ...current,
      latestReferral: current.latestReferral === id ? null : current.latestReferral,
      queue: current.queue.map((patient) =>
        patient.id === id ? { ...patient, reviewStatus: status, reviewSeverity: severity } : patient
      ),
      corrections:
        status === "Reclassified"
          ? [
              ...current.corrections,
              {
                patientId: id,
                previous: original.reviewSeverity ?? original.aiSeverity,
                corrected: severity,
                loggedAt: new Date().toISOString(),
              },
            ]
          : current.corrections,
    }));

    if (status === "Reclassified") showToast("Correction logged for model retraining feedback loop.");
    if (status === "Confirmed / Urgent") showToast("Confirmed Urgent — specialist call action recorded.");
    if (status === "Reviewed / Low Risk") showToast("Patient marked Low Risk after specialist review.");
  }

  return (
    <ClinicContext.Provider
      value={{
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
        uploadedReferrals,
        referralHeatmaps,
        toast,
        dismissToast,
        loadSample,
        uploadPhoto,
        sendToPriorityQueue,
        startNextPatient,
        reviewPatient,
      }}
    >
      {children}
    </ClinicContext.Provider>
  );
}

export function useClinic() {
  const ctx = useContext(ClinicContext);
  if (!ctx) throw new Error("useClinic must be used within ClinicProvider");
  return ctx;
}
