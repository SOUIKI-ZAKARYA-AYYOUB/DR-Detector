"use client";

import Image from "next/image";
import {
  Camera, Check, CircleHelp, ClipboardList, Crosshair, Focus, ImageOff, Pause,
  Play, ScanLine, Stethoscope, Workflow,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { ScreeningCase } from "./cases";

const stages = [
  { name: "Image capture", icon: Camera },
  { name: "AI analysis", icon: Workflow },
  { name: "Screening output", icon: ClipboardList },
  { name: "Human review", icon: Stethoscope },
] as const;

const analysisPhases = [
  "Preparing the image",
  "Model analysis",
  "Preparing the example result",
] as const;

const timeline = [
  { stage: 0, duration: 2400 },
  ...analysisPhases.map((activity, index) => ({
    stage: 1 as const,
    duration: 1000,
    activity,
    analysisIndex: index,
  })),
  { stage: 2, duration: 5000 },
  { stage: 3, duration: 6000 },
] as const;

const caseIcons = {
  clear: Focus,
  visible: Crosshair,
  ambiguous: CircleHelp,
  blurred: ScanLine,
};

type PlaybackPosition = { caseIndex: number; frameIndex: number };

export default function Walkthrough({ examples }: { examples: ScreeningCase[] }) {
  const [playback, setPlayback] = useState<PlaybackPosition>({ caseIndex: 0, frameIndex: 0 });
  const [paused, setPaused] = useState(false);
  const [failedCase, setFailedCase] = useState<ScreeningCase["id"] | null>(null);
  const playbackTime = useRef<{
    position: PlaybackPosition;
    duration: number;
    remaining: number;
  } | null>(null);

  const example = examples[playback.caseIndex];
  const frame = timeline[playback.frameIndex];
  const imageFailed = failedCase === example.id;
  const stage = imageFailed ? 0 : frame.stage;
  const stageInfo = stages[stage];
  const StageIcon = stageInfo.icon;
  const analyzing = !imageFailed && frame.stage === 1;
  const showHeatmap = stage === 2 && example.heatmap;
  const duration = imageFailed ? 2500 : frame.duration;

  useEffect(() => {
    if (paused) return;

    if (playbackTime.current?.position !== playback || playbackTime.current.duration !== duration) {
      playbackTime.current = { position: playback, duration, remaining: duration };
    }

    const clock = playbackTime.current;
    const startedAt = performance.now();
    const timer = window.setTimeout(() => {
      setPlayback((position) => {
        if (position !== playback) return position;
        if (imageFailed || position.frameIndex === timeline.length - 1) {
          return { caseIndex: (position.caseIndex + 1) % examples.length, frameIndex: 0 };
        }
        return { ...position, frameIndex: position.frameIndex + 1 };
      });
    }, clock.remaining);

    return () => {
      window.clearTimeout(timer);
      clock.remaining = Math.max(0, clock.remaining - (performance.now() - startedAt));
    };
  }, [duration, examples.length, imageFailed, paused, playback]);

  function selectCase(caseIndex: number) {
    setFailedCase(null);
    setPlayback({ caseIndex, frameIndex: 0 });
  }

  return (
    <section className="walkthrough" id="walkthrough" aria-labelledby="demo-heading">
      <div className="workspace" id="case-workspace" data-paused={paused}>
        <div className="demo-header">
          <h2 id="demo-heading">Screening demo</h2>
          <button className="playback-button" type="button" onClick={() => setPaused(!paused)}>
            {paused ? <Play aria-hidden="true" size={16} /> : <Pause aria-hidden="true" size={16} />}
            {paused ? "Resume demo" : "Pause demo"}
          </button>
        </div>

        <p className="visually-hidden" role="status" aria-atomic="true">
          {example.name}. {stageInfo.name}. {analyzing && frame.activity}
        </p>

        <div className="work-area">
          <figure className="image-pane">
            <div className="image-toolbar">
              <span><ScanLine aria-hidden="true" size={16} /> Fundus photo</span>
              <span className="image-case">{example.name}</span>
            </div>
            <div className="scan-area">
              <div className="scan-frame">
                <div className="scan-photo" data-treatment={example.photo.treatment}>
                  {imageFailed ? (
                    <div className="photo-error">
                      <ImageOff aria-hidden="true" size={24} />
                      <p>Photo unavailable</p>
                    </div>
                  ) : (
                    <Image
                      key={example.id}
                      src={example.photo.src}
                      width={768}
                      height={768}
                      alt={example.photo.alt}
                      loading="eager"
                      onError={() => setFailedCase(example.id)}
                    />
                  )}
                  {analyzing && <div className="scan-sweep" aria-hidden="true" />}
                  {showHeatmap && <div className="heatmap" aria-hidden="true" />}
                </div>
              </div>
            </div>
            <figcaption className="image-details">
              {showHeatmap && (
                <p className="heatmap-caption">
                  <span aria-hidden="true" /> Illustrative heatmap
                </p>
              )}
              <div className="image-credit">
                <a href={example.photo.source} target="_blank" rel="noreferrer">
                  {example.photo.credit}
                </a>
                {example.photo.treatment && <span className="image-tag">{example.photo.treatment}</span>}
              </div>
            </figcaption>
          </figure>

          <div className="stage-pane">
            <div className="stage-main" key={`${example.id}-${stage}`}>
              <span className="stage-icon"><StageIcon aria-hidden="true" size={22} /></span>
              <h3>{stageInfo.name}</h3>

              {stage === 0 && (
                imageFailed ? <p>The demo will skip this case when playback continues.</p> : (
                  <>
                    <p>A primary care worker captures a photo of the retina during a routine diabetes check-up.</p>
                    <dl className="capture-facts">
                      <div><dt>Equipment</dt><dd>Fundus camera</dd></div>
                      <div><dt>Setting</dt><dd>Primary care clinic</dd></div>
                    </dl>
                  </>
                )
              )}

              {analyzing && (
                <>
                  <p>A screening model would check the image and look for retinal patterns associated with diabetic retinopathy.</p>
                  <ol className="analysis-progress" aria-label="Simulated analysis progress">
                    {analysisPhases.map((label, index) => (
                      <li
                        key={label}
                        aria-current={frame.analysisIndex === index ? "step" : undefined}
                        data-complete={frame.analysisIndex > index}
                      >
                        <span className="analysis-marker" aria-hidden="true">
                          {frame.analysisIndex > index && <Check size={12} />}
                        </span>
                        {label}
                      </li>
                    ))}
                  </ol>
                </>
              )}

              {stage >= 2 && (
                <div className="stage-note risk-result">
                  <div>
                    <p className="estimate-label">Simulated risk estimate</p>
                    <strong className="result-badge" data-result={example.result}>{example.result}</strong>
                  </div>
                  {example.score !== null && <span className="risk-score">{example.score}%</span>}
                </div>
              )}

              {stage === 2 && <p>{example.interpretation}</p>}

              {stage === 3 && (
                <div className="review-note">
                  <h4>{example.review}</h4>
                  <p>{example.reviewDetail}</p>
                </div>
              )}
            </div>
          </div>
        </div>

        <ol className="progress" aria-label="Screening workflow">
          {stages.map(({ name, icon: Icon }, index) => (
            <li
              className={index < stage ? "step complete" : "step"}
              aria-current={index === stage ? "step" : undefined}
              key={name}
            >
              <span className="step-marker" aria-hidden="true">
                {index < stage ? <Check size={16} /> : <Icon size={16} />}
              </span>
              <span>{name}</span>
            </li>
          ))}
        </ol>
      </div>

      <fieldset className="cases">
        <legend>Example cases</legend>
        <div className="case-options">
          {examples.map((item, index) => {
            const Icon = caseIcons[item.id];
            return (
              <label className="case-option" key={item.id}>
                <input
                  className="visually-hidden"
                  type="radio"
                  name="screening-case"
                  value={item.id}
                  checked={playback.caseIndex === index}
                  onChange={() => selectCase(index)}
                  aria-controls="case-workspace"
                />
                <span className="case-card">
                  <span className="case-icon"><Icon aria-hidden="true" size={18} /></span>
                  <span>{item.name}</span>
                  <span className="radio-mark" aria-hidden="true" />
                </span>
              </label>
            );
          })}
        </div>
      </fieldset>
    </section>
  );
}
