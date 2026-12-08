export type SampleId = "healthy" | "referable" | "blurry";
export type Severity = "Low Risk" | "Referable DR" | "Uncertain" | "Ungradable";

export type RetinalPhoto = {
  src: string;
  alt: string;
  credit?: string;
  source?: string;
  blurred?: boolean;
};

export type Sample = {
  name: string;
  photo: RetinalPhoto;
  quality: "PASS" | "FAIL";
  score: number | null;
  severity: Severity;
};

const healthyPhoto: RetinalPhoto = {
  src: "/retina/clear.webp",
  alt: "Real fundus photograph with clear branching vessels",
  credit: "Mikael Häggström · CC0",
  source: "https://commons.wikimedia.org/wiki/File:Fundus_photograph_of_normal_left_eye.jpg",
};

export const samples = {
  healthy: {
    name: "Healthy Eye",
    photo: healthyPhoto,
    quality: "PASS",
    score: 6,
    severity: "Low Risk",
  },
  referable: {
    name: "High-Risk DR",
    photo: {
      src: "/retina/visible.webp",
      alt: "Real fundus photograph showing changes associated with diabetic retinopathy",
      credit: "National Eye Institute · Public domain",
      source: "https://commons.wikimedia.org/wiki/File:Fundus_Proliferative_retinopathy_EDA01.JPG",
    },
    quality: "PASS",
    score: 92,
    severity: "Referable DR",
  },
  blurry: {
    name: "Blurry Capture",
    photo: {
      ...healthyPhoto,
      alt: "Fundus photograph with simulated motion blur and low exposure",
      blurred: true,
    },
    quality: "FAIL",
    score: null,
    severity: "Ungradable",
  },
} as const satisfies Record<SampleId, Sample>;

export const sampleIds = ["healthy", "referable", "blurry"] as const;
export const severities: Severity[] = ["Referable DR", "Uncertain", "Low Risk", "Ungradable"];

export const clinics = [
  "Tlemcen — EPSP Clinic",
  "Sétif — EPSP Clinic",
  "Batna — EPSP Clinic",
  "Ouargla — EPSP Clinic",
] as const;

export const defaultPatientId = "DZ-13-0482";

export type ReviewStatus = "Awaiting review" | "Confirmed / Urgent" | "Reclassified" | "Reviewed / Low Risk";

export type QueuePatient = {
  id: string;
  clinic: string;
  score: number;
  aiSeverity: Severity;
  photo: SampleId | "upload";
  reviewStatus: ReviewStatus;
  reviewSeverity?: Severity;
};

type Correction = {
  patientId: string;
  previous: Severity;
  corrected: Severity;
  loggedAt: string;
};

type RoutineScreening = {
  patientId: string;
  clinic: string;
  score: number;
};

export type ClinicData = {
  queue: QueuePatient[];
  latestReferral: string | null;
  corrections: Correction[];
  routineScreenings: RoutineScreening[];
};

const initialQueue: QueuePatient[] = [
  { id: "DZ-13-0217", clinic: clinics[0], score: 94, aiSeverity: "Referable DR", photo: "referable", reviewStatus: "Awaiting review" },
  { id: "DZ-19-0635", clinic: clinics[1], score: 88, aiSeverity: "Referable DR", photo: "referable", reviewStatus: "Awaiting review" },
  { id: "DZ-05-0318", clinic: clinics[2], score: 76, aiSeverity: "Referable DR", photo: "referable", reviewStatus: "Awaiting review" },
  { id: "DZ-30-0589", clinic: clinics[3], score: 54, aiSeverity: "Uncertain", photo: "healthy", reviewStatus: "Awaiting review" },
];

export const initialClinicData: ClinicData = {
  queue: initialQueue,
  latestReferral: null,
  corrections: [],
  routineScreenings: [{ patientId: defaultPatientId, clinic: clinics[0], score: samples.healthy.score }],
};

export function getServerClinicData() {
  return initialClinicData;
}

const storageKey = "retinaguard-clinic-demo-v1";
const subscribers = new Set<() => void>();
let clinicData: ClinicData | undefined;

export function getClinicData(): ClinicData {
  if (clinicData) return clinicData;

  try {
    const stored = JSON.parse(sessionStorage.getItem(storageKey) ?? "null") as ClinicData | null;
    if (stored && Array.isArray(stored.queue) && Array.isArray(stored.corrections) && Array.isArray(stored.routineScreenings)) {
      clinicData = stored;
    }
  } catch {
    // The mock can also run from memory when browser storage is unavailable.
  }

  return clinicData ??= initialClinicData;
}

export function subscribeToClinicData(subscriber: () => void) {
  subscribers.add(subscriber);
  return () => { subscribers.delete(subscriber); };
}

export function updateClinicData(update: (data: ClinicData) => ClinicData) {
  clinicData = update(getClinicData());
  try {
    sessionStorage.setItem(storageKey, JSON.stringify(clinicData));
  } catch {
    // Updates remain available in the current page.
  }
  subscribers.forEach((subscriber) => subscriber());
}
