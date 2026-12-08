type ScreeningResult = "Low risk" | "High risk" | "Uncertain" | "Ungradable";
type CaseId = "clear" | "visible" | "ambiguous" | "blurred";

const normalPhoto = {
  src: "/retina/clear.webp",
  credit: "Mikael Häggström · CC0",
  source: "https://commons.wikimedia.org/wiki/File:Fundus_photograph_of_normal_left_eye.jpg",
};

export interface ScreeningCase {
  id: CaseId;
  name: string;
  photo: {
    src: string;
    alt: string;
    credit: string;
    source: string;
    treatment?: "Simulated lighting" | "Simulated blur";
  };
  result: ScreeningResult;
  score: number | null;
  interpretation: string;
  review: string;
  reviewDetail: string;
  heatmap?: true;
}

export const cases: ScreeningCase[] = [
  {
    id: "clear",
    name: "Clear capture",
    photo: {
      ...normalPhoto,
      alt: "Fundus photograph with sharp branching vessels and even lighting.",
    },
    result: "Low risk",
    score: 12,
    interpretation: "This example shows a clear image with no patterns flagged for specialist assessment.",
    review: "Routine clinical review",
    reviewDetail: "The primary care clinician reviews the screening result during routine care.",
  },
  {
    id: "visible",
    name: "Visible changes",
    photo: {
      src: "/retina/visible.webp",
      alt: "Fundus photograph showing visible changes associated with proliferative diabetic retinopathy.",
      credit: "National Eye Institute · Public domain",
      source: "https://commons.wikimedia.org/wiki/File:Fundus_Proliferative_retinopathy_EDA01.JPG",
    },
    result: "High risk",
    score: 86,
    interpretation: "The example flags visible changes for specialist assessment. The heatmap illustrates where a model might focus.",
    review: "Refer to an ophthalmologist",
    reviewDetail: "The ophthalmologist examines the patient and determines the clinical diagnosis and follow-up.",
    heatmap: true,
  },
  {
    id: "ambiguous",
    name: "Ambiguous patterns",
    photo: {
      ...normalPhoto,
      treatment: "Simulated lighting",
      alt: "Fundus photograph with a simulated shadow on the left and visible vessels on the right.",
    },
    result: "Uncertain",
    score: 52,
    interpretation: "The example leaves the risk unresolved. The screening workflow passes the case to a specialist for assessment.",
    review: "Refer to an ophthalmologist",
    reviewDetail: "The ophthalmologist examines the patient to resolve the uncertainty and decide what follow-up is needed.",
  },
  {
    id: "blurred",
    name: "Blurred capture",
    photo: {
      ...normalPhoto,
      treatment: "Simulated blur",
      alt: "Fundus photograph with simulated blur obscuring the fine detail of the vessels.",
    },
    result: "Ungradable",
    score: null,
    interpretation: "The image quality is too low to assign a screening risk category.",
    review: "Refer to an ophthalmologist",
    reviewDetail: "The ophthalmologist examines the patient when the captured image provides too little detail for screening.",
  },
];
