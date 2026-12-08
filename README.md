# RetinaGuard

A Next.js workshop prototype with an EPSP nurse screening workspace and a CHU / EPH specialist queue. The one-second scan, risk scores, Grad-CAM overlay, and call action are simulated. The prototype runs entirely in the browser.

## Demo flow

1. In **Nurse Screening**, load **Healthy Eye**, **High-Risk DR**, or **Blurry Capture** to see the three preset outcomes. An uploaded photo can use any of the same preset outcomes.
2. Select **High-Risk DR**, enable the illustrative Grad-CAM overlay, and send the case to the specialist queue.
3. In **Specialist Queue**, the latest referral appears first for triage. The remaining rows are ordered by AI risk score. Open a row to confirm urgency, log a correction, or mark it low risk.

The current browser tab stores screening and review records in session storage. Uploaded images stay in page memory for preview and are released when the page closes or reloads.

## Run locally

```sh
npm ci
npm run dev
```

Open http://localhost:3000.

## Prepare a static workshop copy

```sh
npm run build
python3 -m http.server 3000 --bind 127.0.0.1 --directory out
```

The static export bundles the example photographs for offline use.

## Photo credits

- **Healthy Eye** uses Mikael Häggström’s photograph, resized for the web. **Blurry Capture** uses the same photograph with simulated defocus and reduced brightness. [Fundus photograph of normal left eye](https://commons.wikimedia.org/wiki/File:Fundus_photograph_of_normal_left_eye.jpg) · [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/)
- **High-Risk DR** uses National Eye Institute photograph EDA01, resized for the web. [Fundus proliferative retinopathy](https://commons.wikimedia.org/wiki/File:Fundus_Proliferative_retinopathy_EDA01.JPG) · [Public Domain Mark](https://creativecommons.org/publicdomain/mark/1.0/)

