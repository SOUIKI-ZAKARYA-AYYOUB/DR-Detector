"use client";

import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { useClinic } from "./clinic-context";

const pipelineSteps = [
  {
    number: "1",
    title: "Upload retinal image",
    meta: "JPG, PNG, or DICOM",
    description: "Upload a patient fundus photo or load one of the built-in demo scans.",
    href: "/screen/",
    cta: "Go to upload",
  },
  {
    number: "2",
    title: "See risk probability",
    meta: "MobileNetV2 CNN",
    description: "Check image quality, view the live DR risk score (%), and inspect the heatmap.",
    href: "/screen/",
    cta: "Run a scan",
  },
  {
    number: "3",
    title: "Add to priority queue",
    meta: "Ranked by score",
    description: "Place the patient in the queue ordered by score so urgent cases go first.",
    href: "/queue/",
    cta: "View queue",
  },
] as const;

export default function HomePage() {
  const { data } = useClinic();
  const waiting = data.queue.filter((p) => p.reviewStatus === "Awaiting review").length;

  return (
    <div className="home-page">
      <section className="home-hero" aria-labelledby="home-title">
        <p className="home-kicker">AI-Assisted Diabetic Retinopathy Screening · Workshop Prototype</p>
        <h1 id="home-title">RetinaGuard</h1>
        <p className="home-subtitle">
          A simple screening tool for primary-care clinics. Upload a retinal photo, view the risk
          probability, and place patients in a priority queue for specialist review.
        </p>

        <div className="home-actions">
          <Link className="button primary-button" href="/screen/">
            Start Screening
            <ArrowRight size={16} aria-hidden="true" />
          </Link>
          <Link className="button secondary-button" href="/proof/">
            CNN Detection Proof
          </Link>
        </div>
      </section>

      <section className="pipeline-section" aria-labelledby="pipeline-heading">
        <div className="section-label-row">
          <h2 id="pipeline-heading">How to use the website</h2>
          <Link className="inline-link" href="/queue/">
            {waiting} awaiting review <ArrowRight size={14} aria-hidden="true" />
          </Link>
        </div>

        <ol className="pipeline-grid">
          {pipelineSteps.map((item) => (
            <li key={item.number} className="pipeline-card">
              <div className="pipeline-card-top">
                <span className="pipeline-number" aria-hidden="true">
                  {item.number}
                </span>
                <span className="pipeline-format">{item.meta}</span>
              </div>
              <h3>{item.title}</h3>
              <p>{item.description}</p>
              <Link className="pipeline-link" href={item.href}>
                {item.cta} <ArrowRight size={13} aria-hidden="true" />
              </Link>
            </li>
          ))}
        </ol>
      </section>

      <section className="impact-strip" aria-label="Context">
        <div className="impact-item">
          <strong>Up to 95%</strong>
          <span>of diabetic retinopathy blindness is preventable with early detection</span>
        </div>
        <div className="impact-item">
          <strong>10–20%</strong>
          <span>screening access in rural and underserved primary clinics</span>
        </div>
        <div className="impact-item">
          <strong>Human-in-the-loop</strong>
          <span>supports triage only — specialists make the final clinical decision</span>
        </div>
      </section>
    </div>
  );
}
