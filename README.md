# RetinaGuard

A four-case workshop demo built with Next.js. The demo starts automatically and loops through image capture, simulated analysis, a preset risk estimate, and clinician review. Use **Pause demo** to stay on a stage or choose an example to jump to that case. The results and illustrative heatmap demonstrate the workflow described in section 4 of the workshop report.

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

- **Clear capture** uses Mikael Häggström’s photograph, resized for the web. **Ambiguous patterns** and **Blurred capture** use the same photograph with simulated uneven lighting and defocus applied in the browser. [Fundus photograph of normal left eye](https://commons.wikimedia.org/wiki/File:Fundus_photograph_of_normal_left_eye.jpg) · [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/)
- **Visible changes** uses National Eye Institute photograph EDA01, resized for the web. [Fundus proliferative retinopathy](https://commons.wikimedia.org/wiki/File:Fundus_Proliferative_retinopathy_EDA01.JPG) · [Public Domain Mark](https://creativecommons.org/publicdomain/mark/1.0/)

