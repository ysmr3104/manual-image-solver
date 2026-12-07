[日本語](README.ja.md)

# StarPinWCS v3.1.3

> **Renamed.** StarPinWCS was called "Manual Image Solver" (ManualImageSolver) up to version 2.0.1. The name was changed so that it cannot be confused with PixInsight's ImageSolver. The menu entry is now **Script > ysmrastro > StarPinWCS**. If you still have the old version installed, see [Removing the old ManualImageSolver](#removing-the-old-manualimagesolver). The GitHub repository was renamed from `manual-image-solver` to `star-pin-wcs` on 2026-12-07 (the old URL redirects).

A manual plate solving tool for PixInsight. Manually identify stars on an image to compute and apply a WCS (World Coordinate System) using zenithal projections (TAN / ZEA / STG), including fisheye lens support.

## Overview

When automatic plate solving with astrometry.net or PixInsight's ImageSolver fails, this tool lets you manually identify stars to obtain a WCS solution.

![Main dialog with registered stars](docs/images/05_stars_registered.jpg)

## Features

- **Built-in catalog browser**: Navigation Stars (50 brightest stars), Messier Objects (M1–M110), and all 88 constellation star lists — click the image, then select from the catalog to pair
- **Constellation names in Japanese**: Category dropdown shows Japanese constellation names alongside the official Latin names
- **Greek letter legend**: Quick reference for Bayer designation Greek letters displayed above the star table
- **Intuitive controls**: Click to select stars, drag to pan (no mode switching needed)
- **Stretch modes**: Switch between None / Linked / Unlinked with one click
- **19-level zoom**: Mouse wheel (centered on cursor), Fit / 1:1 buttons, +/- buttons
- **Display rotation**: Rotate the preview by 90°/180°/270° CW/CCW for portrait images (coordinates are handled correctly)
- **Sortable star table**: RA and DEC in separate columns, click headers to sort — makes it easy to spot misidentified stars
- **Circumpolar support**: 3D unit vector mean for CRVAL estimation correctly handles images including the celestial pole (the fit includes a constant term, so it converges even when the stars are all on one side of the image)
- **Fisheye / wide-field lens support**: Choose from TAN (gnomonic), ZEA (zenithal equal-area), or STG (stereographic) projections via the **Projection** ComboBox
- **Smoothness control**: Adjust SplineWorldTransformation smoothness (0–0.05, default 0.01) with a reset button
- **Improved AnnotateImage accuracy**: Control points use star-only method (same as the original ManualImageSolver by Andrés del Pozo), eliminating constellation line offsets
- **Session restore**: Star pair data is auto-saved and can be restored on next launch
- **Export / Import**: Save and load star pair data as JSON files
- **Sesame search**: Auto-resolve RA/DEC from object names via the CDS Sesame database
- **Centroid calculation**: Auto-snap to star centers using intensity-weighted centroid
- **Candidate star suggestion**: After solving, catalog stars are projected onto the image as orange markers — click near one to auto-highlight it in the catalog list for quick pairing

## Installation

### From Repository (Recommended)

1. In PixInsight, go to **Resources > Updates > Manage Repositories**
2. Click **Add** and enter the following URL:
   ```
   https://ysmrastro.github.io/pixinsight-scripts/
   ```
3. Click **OK**, then run **Resources > Updates > Check for Updates**
4. Restart PixInsight

### Manual Installation

1. Clone or download this repository
2. In PixInsight, open **Script > Feature Scripts...**
3. Click **Add** and select the `star-pin-wcs/javascript/` directory
4. Click **Done** — **Script > ysmrastro > StarPinWCS** will appear in the menu

No Python or external packages required, and no external program is started. Pressing **Search** looks up an object name through CDS Sesame using PixInsight's own network transfer object, over HTTPS only. The package includes `README.txt`, which lists every network connection and file the script uses.

### Removing the old ManualImageSolver

The update repository no longer distributes ManualImageSolver. Installing StarPinWCS 3.1.1 or later through the update system removes an installed copy (and a copy of SplitImageSolver) by itself. If you did not update that way, delete the `src/scripts/ManualImageSolver` folder inside the PixInsight installation folder (on macOS, usually `/Applications/PixInsight/src/scripts/ManualImageSolver`) and restart PixInsight. Your saved session is kept: StarPinWCS falls back to the old settings key while the new one is empty.

## Usage

### 1. Launch the Script

Open the target image in PixInsight and run **Script > ysmrastro > StarPinWCS**.

The dialog opens with a stretched preview of the image and the catalog browser panel on the right.

![Main dialog - initial state](docs/images/01_gui_initial.jpg)

If session data from a previous run exists, a dialog will ask whether to restore it.

<img src="docs/images/07_restore_dialog.jpg" alt="Session restore dialog" width="480">

### 2. Register Stars

**Click** on a star in the image. The centroid algorithm auto-snaps to the star center. The status bar will prompt you to select a star from the catalog panel.

**From the catalog**: Select a constellation or category from the **Category** dropdown, then **double-click** a star in the list to pair it.

<img src="docs/images/03_catalog_selection.jpg" alt="Catalog selection workflow" width="640">

The Category dropdown includes Japanese constellation names for easy identification.

<img src="docs/images/02_catalog_dropdown.jpg" alt="Category dropdown with Japanese names" width="420">

**Manual entry**: Click **Manual...** to open the coordinate input dialog. Enter an **object name** and click **Search** to auto-fill RA/DEC from the CDS Sesame database, or enter RA/DEC directly.

<img src="docs/images/04_star_dialog.jpg" alt="Star coordinate input dialog" width="640">

#### Coordinate Input Formats

| Field | Format Examples |
|---|---|
| RA (HMS) | `05 14 32.27` / `05:14:32.27` |
| RA (degrees) | `78.634` |
| DEC (DMS) | `+07 24 25.4` / `-08:12:05.9` |
| DEC (degrees) | `7.407` / `-8.202` |

### 3. Run Solve

Once 3 or more stars are registered, click the **Solve** button. WCS fitting is performed and residuals for each star are displayed (residual values are shown for 4 or more stars).

![Stars registered](docs/images/05_stars_registered.jpg)

### 4. Apply WCS

Click **Apply to Image** to write the WCS directly to the active image.

The Process Console displays fit details including per-star residuals, corner coordinates, FOV, and rotation angle.

![Process Console output](docs/images/06_process_console.jpg)

### 5. Verify Results

After WCS application, use PixInsight's **AnnotateImage** to overlay constellation lines and object annotations for verification.

### Tips

- **Star selection**: Click on the image (auto-snaps via centroid)
- **Catalog pairing**: After clicking a star, double-click a catalog entry to pair
- **Manual entry**: Click **Manual...** for objects not in the catalog (e.g., NGC objects via Sesame search)
- **Pan**: Left-button drag or middle-button drag
- **Zoom**: Mouse wheel (centered on cursor position)
- **Zoom buttons**: Fit (fit to window), 1:1 (actual size), + (zoom in), - (zoom out)
- **Rotation**: ↺ / ↻ buttons to rotate the display (useful for portrait images)
- **Stretch toggle**: STF: None / Linked / Unlinked buttons in toolbar (active mode shown with ▶ marker)
- **Edit stars**: Double-click a table row, or select and click **Edit...**
- **Remove stars**: Select and click **Remove**
- **Export / Import**: Save and load star pair data as JSON files
- **Greek letters**: Reference legend is displayed above the star table (α:Alp β:Bet γ:Gam ...)
- **Smoothness**: NumericControl (0–0.05) at the bottom-right adjusts SplineWT smoothness. The reset button on the far right restores the default (0.01)

## Projection Types

| Code | Name | PixInsight PCL | Recommended for |
|---|---|---|---|
| **TAN** | Gnomonic | ✅ | Normal / telephoto lenses (FOV < ~90°) |
| **ZEA** | Zenithal Equal-Area | ✅ | Equisolid or equidistant fisheye lenses |
| **STG** | Stereographic | ✅ | Stereographic fisheye lenses |
| ~~ARC~~ | ~~Zenithal Equidistant~~ | ❌ Not supported | — |

**Why ARC is not available**: PixInsight's PCL `ProjectionFactory` does not implement the `ZenithalEquidistant` identifier. Selecting ARC would cause `regenerateAstrometricSolution()` to throw a fatal error. The math is implemented in `wcs_math.js`, but the PixInsight native library (compiled C++) cannot be extended from PJSR. Use **ZEA** as the closest alternative for equidistant fisheye lenses.

### ZEA and AnnotateImage

When using ZEA on a full-sky circular fisheye image (captured on a square sensor), **apply a circular mask** to the image before running AnnotateImage:

```
Problem: The corners of the square frame lie outside the fisheye circle
         (black area with no sky data). PixInsight's internal ZEA projection
         throws an exception when asked to transform those corner pixels,
         causing AnnotateImage to abort with:
         "AstrometricMetadata::Verify(): Failed to perform ImageToCelestial()
          coordinate transformation, step 2."

Fix:     Apply a circular mask matching the fisheye circle boundary
         before running AnnotateImage.
```

For best annotation accuracy with fisheye images:
- Register stars spread evenly across the image, including near the horizon (image edges)
- Aim for 20–30 control points for full-sky coverage
- Identify the lens projection type (equisolid → ZEA, stereographic → STG) from the lens spec sheet

## Technical Details

See [docs/specs.md](docs/specs.md) for the full technical specification.

## Acknowledgments

The star-only control point method used in this project follows the approach of the original ManualImageSolver script by Andrés del Pozo (Copyright 2013–2020).

## Support

This script is free, and will stay free. If it saved you time, you can support its continued development:

[![Sponsor](https://img.shields.io/badge/Sponsor-ysmr3104-ea4aaa?logo=githubsponsors)](https://github.com/sponsors/ysmr3104)

Sponsorship is entirely optional. Bug reports and feature requests are just as valuable.

## License

This project is licensed under the [MIT License](LICENSE).
