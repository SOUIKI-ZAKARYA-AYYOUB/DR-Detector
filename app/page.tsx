import { Activity, ArrowUp, Eye, LockKeyhole, ScanEye } from "lucide-react";
import { cases } from "./cases";
import Walkthrough from "./walkthrough";

export default function Home() {
  return (
    <>
      <a className="skip-link" href="#walkthrough">Skip to screening demo</a>
      <header className="site-header" id="top">
        <div className="shell header-inner">
          <a className="brand" href="#top">
            <span className="brand-mark"><ScanEye aria-hidden="true" size={22} /></span>
            RetinaGuard
          </a>
          <nav className="site-nav" aria-label="Main">
            <a href="#walkthrough">Demo</a>
            <a href="#responsible-ai">Responsible AI</a>
          </nav>
        </div>
      </header>

      <main className="shell">
        <section className="intro" aria-labelledby="page-title">
          <div className="demo-label"><span aria-hidden="true" /> Workshop simulation</div>
          <div className="intro-row">
            <h1 id="page-title">Retinal screening<br /><span>in action.</span></h1>
            <p>Watch a simulated diabetic retinopathy screening using real fundus photographs, from image capture to clinician review.</p>
          </div>
        </section>

        <Walkthrough examples={cases} />

        <section className="ethics" id="responsible-ai" aria-labelledby="ethics-title">
          <h2 id="ethics-title">Responsible AI</h2>
          <div className="ethics-grid">
            <article>
              <Activity aria-hidden="true" size={21} />
              <h3>Safety and fairness</h3>
              <p>Validate performance across patient populations and camera types. Send uncertain and ungradable cases for specialist assessment.</p>
            </article>
            <article>
              <LockKeyhole aria-hidden="true" size={21} />
              <h3>Patient privacy</h3>
              <p>Clinical systems need encryption and controlled access to protect retinal images. This demo uses publicly released photographs.</p>
            </article>
            <article>
              <Eye aria-hidden="true" size={21} />
              <h3>Transparency and oversight</h3>
              <p>A heatmap can illustrate where a model focused. Clinicians interpret the screening results and remain responsible for clinical decisions.</p>
            </article>
          </div>
        </section>
      </main>

      <footer className="site-footer">
        <div className="shell footer-inner">
          <p>RetinaGuard <span aria-hidden="true">·</span> AI and Ethics Workshop</p>
          <a href="#top">Back to top <ArrowUp aria-hidden="true" size={15} /></a>
        </div>
      </footer>
    </>
  );
}
