# RetinaGuard

A multi-page Next.js prototype for **AI-Assisted Diabetic Retinopathy Screening** powered by a trained **MobileNetV2** CNN (`model/dr_full_model.keras`) exported to TensorFlow.js (`public/model/`) for 100% on-device browser inference.

## Pages & Workflow

1. **Home (`/`)** — Overview of **RetinaGuard** and the 3-step pipeline:
   - Upload retinal image (`JPG`, `PNG`, `WebP`, or `DICOM .dcm`)
   - See live MobileNetV2 DR risk probability, 5-class breakdown, and Grad-CAM heatmap
   - Add the patient to the score-ranked specialist priority queue
2. **Screen (`/screen/`)** — Upload any `JPG`, `PNG`, `WebP`, or `DICOM (.dcm)` scan (or run the built-in test images). Runs live MobileNetV2 inference in the browser, displays all 5 class probabilities (`No DR`, `Mild DR`, `Moderate DR`, `Severe DR`, `Proliferative DR`), computes a live `out_relu` Grad-CAM heatmap, and adds patients to the Priority Queue ranked by risk score.
3. **Priority Queue (`/queue/`)** — Score-ranked specialist triage list with **Filter by clinic** and **+ Add clinic** support, plus a slide-over human-in-the-loop review drawer.
4. **CNN Proof (`/proof/`)** — Live MobileNetV2 layer walkthrough, APTOS 2019 training data summary (`3,662` images), validation metrics (`95.63%` binary screening accuracy, `94.85%` sensitivity, `96.42%` specificity, `732`-image confusion matrix), real-world FDA precedent, and responsible-AI safeguards.

## Re-exporting the Keras model

If `model/dr_full_model.keras` is updated, re-export it to `public/model/` with:

```sh
python scripts/export_tfjs.py
```

## Run locally

```sh
npm ci
npm run dev
```

Open http://localhost:3000.

## Build an offline static copy

```sh
npm run build
python3 -m http.server 3000 --bind 127.0.0.1 --directory out
```
