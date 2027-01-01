# LumaRoll Web

[Open the live viewer](https://prif0.github.io/LumaRoll-Web/)

Try the LumaRoll iPhone photo editor in your browser. The viewer opens with an Amalfi coast photograph and the Riviera look at 80%. Pick a different shot, adjust the grade, compare it with the original and save the result. No account or API key is needed.

![LumaRoll phone viewer with sample photos and editing controls](docs/viewer.png)

## Try it

Open **First edit guide** for a seven-step walkthrough. The **?** button explains the active tool and opens the full help list. On a phone, find both in the top-left menu. Click **Sample photos** on desktop to hide or show the examples. Your browser remembers this choice. Hover over a scrolling row for paging arrows, or swipe on touchscreens. Crop includes an **Edges & profiles** panel for precise adjustments.

1. On a computer, choose **Dark**, **Normal** or **Bright** to see how a look handles the same scene at different brightness levels. Try **Portrait** for skin tones, **Warm** for indoor color or **Detail** for fine texture. Each sample opens a new edit. Save your current work first.
2. Use **Open photo** or the **+** in the phone to load your own image. The browser processes it locally.
3. Pick a look and move **Intensity**. Try **Adjust → Quick fixes → Pick white balance** and tap a gray area. In **Effects**, try Scratches, Halation and Leak individually.
4. Compare with the original using the split icon. Use the arrows to undo or redo, then **Export** to choose PNG or JPEG and save a copy.

The desktop viewer scales a 393 × 852 layout to the available space. Turn off **Mobile view** to use the wide editor without losing your edit. On a phone the editor fills the screen directly.

## Run locally

Use Node.js 22 or newer. The app has no runtime packages.

```sh
npm run dev
```

Open [the local viewer](http://127.0.0.1:5173/). The server binds to loopback. For the wide editor, open [the desktop layout](http://127.0.0.1:5173/?desktop).

## Test

```sh
npm ci
npx playwright-core install chromium webkit
npm run check
npm run test:static
```

The checks cover rendering, input, undo, batch export, video, viewer sizing and mobile interactions. Static tests load the app at both the site root and a project subdirectory. On Linux, Playwright may need system packages installed with the `--with-deps` option.

## Publish

Run `npm run release` to regenerate **release/**. Upload its contents to a static host. The build contains the HTML entry point and public assets.

For GitHub Pages, choose **Settings → Pages → Source → GitHub Actions**. In **Actions**, run **Publish LumaRoll** from the default branch. It runs the unit tests and uploads only the static build. Check the deployment URL in a signed-out browser before sharing. [GitHub Pages guide](https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages)

## How it works

The editor uses JavaScript modules, Canvas and browser storage. The sample chooser loads local assets. Saved projects and preferences belong to the current browser and site. Clearing site data can remove them.

This is a web port of LumaRoll for iOS 1.15.0. It recreates the interface and editing tools without executing an IPA. Core Image bloom, color processing and system fonts can differ. Native Photos integration, Vision selections and model-based upscaling are unavailable. Video support depends on browser codecs.

The web code uses the [MIT license](LICENSE). See [image credits](CREDITS.md) for the sample photos and artwork.
