export type SampleId = "healthy" | "referable" | "blurry";
export type Severity = "Low Risk" | "Referable DR" | "Uncertain" | "Ungradable";
export type PriorityTier = "Urgent" | "Moderate" | "Routine" | "Manual Review";

export type RetinalPhoto = {
  src: string;
  alt: string;
  credit?: string;
  source?: string;
  blurred?: boolean;
  isDicom?: boolean;
  dicomSummary?: string;
};

export type Sample = {
  name: string;
  shortLabel: string;
  photo: RetinalPhoto;
};

const healthyPhoto: RetinalPhoto = {
  src: "/retina/clear.webp",
  alt: "Real fundus photograph with clear branching vessels",
  credit: "Mikael Häggström · CC0",
  source: "https://commons.wikimedia.org/wiki/File:Fundus_photograph_of_normal_left_eye.jpg",
};

const referablePhoto: RetinalPhoto = {
  src: "/retina/visible.webp",
  alt: "Real fundus photograph showing proliferative diabetic retinopathy",
  credit: "National Eye Institute · Public domain",
  source: "https://commons.wikimedia.org/wiki/File:Fundus_Proliferative_retinopathy_EDA01.JPG",
};

export const samples = {
  healthy: {
    name: "Healthy Eye",
    shortLabel: "Normal fundus",
    photo: healthyPhoto,
  },
  referable: {
    name: "Proliferative DR",
    shortLabel: "High-risk test",
    photo: referablePhoto,
  },
  blurry: {
    name: "Blurry Capture",
    shortLabel: "Quality gate test",
    photo: {
      ...healthyPhoto,
      alt: "Fundus photograph with simulated motion blur and low exposure",
      blurred: true,
    },
  },
} as const satisfies Record<SampleId, Sample>;

export const sampleIds = ["healthy", "referable", "blurry"] as const;
export const severities: Severity[] = ["Referable DR", "Uncertain", "Low Risk", "Ungradable"];

export const defaultClinics = [
  "Tlemcen — EPSP Clinic",
  "Sétif — EPSP Clinic",
  "Batna — EPSP Clinic",
  "Ouargla — EPSP Clinic",
] as const;

export const clinics = defaultClinics;
export const defaultPatientId = "DZ-13-0482";

export type ReviewStatus = "Awaiting review" | "Confirmed / Urgent" | "Reclassified" | "Reviewed / Low Risk";

export type QueuePatient = {
  id: string;
  clinic: string;
  score: number | null;
  aiSeverity: Severity;
  predictedGrade?: string;
  photo: SampleId | "upload";
  reviewStatus: ReviewStatus;
  reviewSeverity?: Severity;
  sourceFormat?: string;
  addedAt?: string;
};

export type Correction = {
  patientId: string;
  previous: Severity;
  corrected: Severity;
  loggedAt: string;
};

export type RoutineScreening = {
  patientId: string;
  clinic: string;
  score: number;
};

export type ClinicData = {
  clinics: string[];
  queue: QueuePatient[];
  latestReferral: string | null;
  corrections: Correction[];
  routineScreenings: RoutineScreening[];
};

export function getPriorityTier(score: number | null, severity: Severity): PriorityTier {
  if (score === null || severity === "Ungradable") return "Manual Review";
  if (score >= 80) return "Urgent";
  if (score >= 50) return "Moderate";
  return "Routine";
}

export function sortQueueByPriority(queue: QueuePatient[]): QueuePatient[] {
  return [...queue].sort((a, b) => {
    const scoreA = a.score ?? 49;
    const scoreB = b.score ?? 49;
    if (scoreB !== scoreA) return scoreB - scoreA;
    return a.id.localeCompare(b.id);
  });
}

export function getProjectedRank(queue: QueuePatient[], score: number | null, excludeId?: string): number {
  const effectiveScore = score ?? 49;
  const higherCount = queue.filter((patient) => {
    if (excludeId && patient.id === excludeId) return false;
    return (patient.score ?? 49) > effectiveScore;
  }).length;
  return higherCount + 1;
}

export function getNextPatientId(currentId: string, existingIds: string[]): string {
  const match = currentId.trim().toUpperCase().match(/^([A-Z0-9-]+?)(\d+)$/);
  const existing = new Set(existingIds.map((id) => id.toUpperCase()));
  if (!match) {
    let n = 483;
    while (existing.has(`DZ-13-0${n}`)) n += 1;
    return `DZ-13-0${n}`;
  }
  const [, prefix, digits] = match;
  let num = Number.parseInt(digits, 10) + 1;
  let candidate = `${prefix}${String(num).padStart(digits.length, "0")}`;
  while (existing.has(candidate)) {
    num += 1;
    candidate = `${prefix}${String(num).padStart(digits.length, "0")}`;
  }
  return candidate;
}

const initialQueue: QueuePatient[] = [
  {
    id: "DZ-13-0217",
    clinic: defaultClinics[0],
    score: 94,
    aiSeverity: "Referable DR",
    predictedGrade: "Proliferative DR",
    photo: "referable",
    reviewStatus: "Awaiting review",
    sourceFormat: "Fundus JPG",
  },
  {
    id: "DZ-19-0635",
    clinic: defaultClinics[1],
    score: 88,
    aiSeverity: "Referable DR",
    predictedGrade: "Severe DR",
    photo: "referable",
    reviewStatus: "Awaiting review",
    sourceFormat: "DICOM (.dcm)",
  },
  {
    id: "DZ-05-0318",
    clinic: defaultClinics[2],
    score: 76,
    aiSeverity: "Referable DR",
    predictedGrade: "Moderate DR",
    photo: "referable",
    reviewStatus: "Awaiting review",
    sourceFormat: "Fundus PNG",
  },
  {
    id: "DZ-30-0589",
    clinic: defaultClinics[3],
    score: 54,
    aiSeverity: "Uncertain",
    predictedGrade: "Mild DR",
    photo: "referable",
    reviewStatus: "Awaiting review",
    sourceFormat: "Fundus JPG",
  },
];

export const initialClinicData: ClinicData = {
  clinics: [...defaultClinics],
  queue: initialQueue,
  latestReferral: null,
  corrections: [],
  routineScreenings: [],
};

export function getServerClinicData() {
  return initialClinicData;
}

const storageKey = "retinaguard-clinic-demo-v3";
const subscribers = new Set<() => void>();
let clinicData: ClinicData | undefined;

export function getClinicData(): ClinicData {
  if (clinicData) return clinicData;

  try {
    const stored = JSON.parse(sessionStorage.getItem(storageKey) ?? "null") as Partial<ClinicData> | null;
    if (stored && Array.isArray(stored.queue) && Array.isArray(stored.corrections) && Array.isArray(stored.routineScreenings)) {
      const storedClinics =
        Array.isArray(stored.clinics) && stored.clinics.length > 0
          ? stored.clinics.filter((c): c is string => typeof c === "string" && c.trim().length > 0)
          : [...defaultClinics];
      clinicData = {
        clinics: storedClinics.length > 0 ? storedClinics : [...defaultClinics],
        queue: stored.queue,
        latestReferral: stored.latestReferral ?? null,
        corrections: stored.corrections,
        routineScreenings: stored.routineScreenings,
      };
    }
  } catch {
    // Runs from in-memory state when browser storage is unavailable.
  }

  return (clinicData ??= initialClinicData);
}

export function subscribeToClinicData(subscriber: () => void) {
  subscribers.add(subscriber);
  return () => {
    subscribers.delete(subscriber);
  };
}

export function updateClinicData(update: (data: ClinicData) => ClinicData) {
  clinicData = update(getClinicData());
  try {
    sessionStorage.setItem(storageKey, JSON.stringify(clinicData));
  } catch {
    // Updates remain available in memory.
  }
  subscribers.forEach((subscriber) => subscriber());
}
