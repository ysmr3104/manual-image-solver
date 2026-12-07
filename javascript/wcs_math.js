//============================================================================
// wcs_math.js - WCS Math Library
//
// Provides zenithal projections (TAN/ZEA/ARC/STG), CD matrix fitting,
// and centroid computation.
// Pure JavaScript compatible with both PJSR and Node.js.
//
// Copyright (c) 2024-2025 Split Image Solver Project
//============================================================================

// Math is available by default in both PJSR and Node.js environments.

//----------------------------------------------------------------------------
// Projection type metadata
//----------------------------------------------------------------------------
// Supported projections: TAN, ZEA, STG only.
// ARC (ZenithalEquidistant) is NOT supported by PixInsight PCL ProjectionFactory
// and causes "Invalid/unsupported projection identifier" on regenerateAstrometricSolution().
var PROJECTION_INFO = {
   "TAN": { ctype1: "RA---TAN", ctype2: "DEC--TAN", piName: "Gnomonic" },
   "ZEA": { ctype1: "RA---ZEA", ctype2: "DEC--ZEA", piName: "ZenithalEqualArea" },
   "STG": { ctype1: "RA---STG", ctype2: "DEC--STG", piName: "Stereographic" }
};

//----------------------------------------------------------------------------
// Zenithal projection: celestial coordinates -> standard coordinates
//   projType: "TAN", "ZEA", "ARC", or "STG"
//   crval: [ra0, dec0] in degrees
//   coord: [ra, dec] in degrees
//   Returns: [xi, eta] in degrees, or null if projection fails
//----------------------------------------------------------------------------
function zenithalProject(projType, crval, coord) {
   var ra0  = crval[0] * Math.PI / 180.0;
   var dec0 = crval[1] * Math.PI / 180.0;
   var ra   = coord[0] * Math.PI / 180.0;
   var dec  = coord[1] * Math.PI / 180.0;

   var cosDec  = Math.cos(dec);
   var sinDec  = Math.sin(dec);
   var cosDec0 = Math.cos(dec0);
   var sinDec0 = Math.sin(dec0);
   var dRA     = ra - ra0;
   var cosDRA  = Math.cos(dRA);

   // D = cos(theta) where theta is the angular distance from the projection center
   var D = sinDec0 * sinDec + cosDec0 * cosDec * cosDRA;

   // Compute zenith angle theta and azimuth phi
   var theta = Math.acos(Math.max(-1, Math.min(1, D)));
   var phi = Math.atan2(cosDec * Math.sin(dRA),
                        cosDec0 * sinDec - sinDec0 * cosDec * cosDRA);

   // Radial distance r depends on projection type
   var r;
   if (projType === "TAN") {
      if (D <= 0) return null; // Cannot project beyond 90 degrees
      r = Math.tan(theta);
   } else if (projType === "ZEA") {
      r = 2.0 * Math.sin(theta / 2.0);
   } else if (projType === "ARC") {
      r = theta;
   } else if (projType === "STG") {
      if (theta >= Math.PI) return null; // Cannot project at 180 degrees
      r = 2.0 * Math.tan(theta / 2.0);
   } else {
      return null; // Unknown projection
   }

   var xi  = (180.0 / Math.PI) * r * Math.sin(phi);
   var eta = (180.0 / Math.PI) * r * Math.cos(phi);

   return [xi, eta];
}

//----------------------------------------------------------------------------
// Zenithal inverse projection: standard coordinates -> celestial coordinates
//   projType: "TAN", "ZEA", "ARC", or "STG"
//   crval: [ra0, dec0] in degrees
//   standard: [xi, eta] in degrees
//   Returns: [ra, dec] in degrees
//----------------------------------------------------------------------------
function zenithalDeproject(projType, crval, standard) {
   var ra0  = crval[0] * Math.PI / 180.0;
   var dec0 = crval[1] * Math.PI / 180.0;
   var xi   = standard[0] * Math.PI / 180.0;
   var eta  = standard[1] * Math.PI / 180.0;

   var rho = Math.sqrt(xi * xi + eta * eta);

   if (rho === 0) {
      return [crval[0], crval[1]];
   }

   // Angular distance c depends on projection type
   var c;
   if (projType === "TAN") {
      c = Math.atan(rho);
   } else if (projType === "ZEA") {
      c = 2.0 * Math.asin(Math.min(rho / 2.0, 1.0));
   } else if (projType === "ARC") {
      c = rho;
   } else if (projType === "STG") {
      c = 2.0 * Math.atan(rho / 2.0);
   } else {
      return [crval[0], crval[1]]; // Unknown projection, return center
   }

   var cosC = Math.cos(c);
   var sinC = Math.sin(c);
   var cosDec0 = Math.cos(dec0);
   var sinDec0 = Math.sin(dec0);

   var dec = Math.asin(cosC * sinDec0 + eta * sinC * cosDec0 / rho);
   var ra  = ra0 + Math.atan2(xi * sinC, rho * cosDec0 * cosC - eta * sinDec0 * sinC);

   // Normalize RA to 0-360
   var raDeg = ra * 180.0 / Math.PI;
   while (raDeg < 0) raDeg += 360.0;
   while (raDeg >= 360.0) raDeg -= 360.0;

   return [raDeg, dec * 180.0 / Math.PI];
}

//----------------------------------------------------------------------------
// TAN (gnomonic) projection wrappers for backward compatibility
//----------------------------------------------------------------------------
function tanProject(crval, coord) {
   return zenithalProject("TAN", crval, coord);
}

function tanDeproject(crval, standard) {
   return zenithalDeproject("TAN", crval, standard);
}

//----------------------------------------------------------------------------
// Angular separation (Vincenty formula)
//   coord1, coord2: [ra, dec] in degrees
//   Returns: angular separation in degrees
//----------------------------------------------------------------------------
function angularSeparation(coord1, coord2) {
   var ra1  = coord1[0] * Math.PI / 180.0;
   var dec1 = coord1[1] * Math.PI / 180.0;
   var ra2  = coord2[0] * Math.PI / 180.0;
   var dec2 = coord2[1] * Math.PI / 180.0;

   var dRA = ra2 - ra1;
   var cosDec1 = Math.cos(dec1);
   var sinDec1 = Math.sin(dec1);
   var cosDec2 = Math.cos(dec2);
   var sinDec2 = Math.sin(dec2);

   var num1 = cosDec2 * Math.sin(dRA);
   var num2 = cosDec1 * sinDec2 - sinDec1 * cosDec2 * Math.cos(dRA);
   var den  = sinDec1 * sinDec2 + cosDec1 * cosDec2 * Math.cos(dRA);

   return Math.atan2(Math.sqrt(num1 * num1 + num2 * num2), den) * 180.0 / Math.PI;
}

//----------------------------------------------------------------------------
// Linear algebra utilities
//----------------------------------------------------------------------------

// Solve a linear system Ax = b using Gaussian elimination with partial pivoting
// A: n×n 2D array, b: length-n array
// Returns: solution vector, or null if singular
function solveLinearSystem(A, b) {
   var n = b.length;
   // Create augmented matrix [A|b]
   var aug = [];
   for (var i = 0; i < n; i++) {
      aug[i] = [];
      for (var j = 0; j < n; j++) {
         aug[i][j] = A[i][j];
      }
      aug[i][n] = b[i];
   }

   // Forward elimination with partial pivoting
   for (var col = 0; col < n; col++) {
      var maxVal = Math.abs(aug[col][col]);
      var maxRow = col;
      for (var row = col + 1; row < n; row++) {
         if (Math.abs(aug[row][col]) > maxVal) {
            maxVal = Math.abs(aug[row][col]);
            maxRow = row;
         }
      }
      if (maxVal < 1e-15) return null;

      if (maxRow !== col) {
         var tmp = aug[col];
         aug[col] = aug[maxRow];
         aug[maxRow] = tmp;
      }

      for (var row = col + 1; row < n; row++) {
         var factor = aug[row][col] / aug[col][col];
         for (var j = col; j <= n; j++) {
            aug[row][j] -= factor * aug[col][j];
         }
      }
   }

   // Back substitution
   var x = [];
   for (var i = n - 1; i >= 0; i--) {
      if (Math.abs(aug[i][i]) < 1e-15) return null;
      var sum = aug[i][n];
      for (var j = i + 1; j < n; j++) {
         sum -= aug[i][j] * x[j];
      }
      x[i] = sum / aug[i][i];
   }

   return x;
}

// Solve underdetermined system D*x = b (m < n) via minimum-norm solution
// x = D^T * (D * D^T)^{-1} * b
// D: m×n (m < n), b: length-m → returns length-n solution, or null if singular
function solveMinNorm(D, b) {
   var m = D.length;
   var n = D[0].length;

   // Try without regularization, then with Tikhonov regularization as fallback
   var y = null;
   for (var attempt = 0; attempt < 2; attempt++) {
      var G = [];
      for (var i = 0; i < m; i++) {
         G[i] = [];
         for (var j = 0; j < m; j++) {
            var s = 0;
            for (var k = 0; k < n; k++) s += D[i][k] * D[j][k];
            G[i][j] = s;
         }
      }
      if (attempt === 1) {
         var maxDiag = 0;
         for (var i = 0; i < m; i++) {
            if (G[i][i] > maxDiag) maxDiag = G[i][i];
         }
         var eps = maxDiag * 1e-10;
         for (var i = 0; i < m; i++) G[i][i] += eps;
      }
      y = solveLinearSystem(G, b);
      if (y !== null) break;
   }
   if (y === null) return null;

   // x = D^T * y
   var x = [];
   for (var j = 0; j < n; j++) {
      var s = 0;
      for (var i = 0; i < m; i++) s += D[i][j] * y[i];
      x[j] = s;
   }
   return x;
}

//----------------------------------------------------------------------------
// WCSFitter: Fit a TAN projection WCS from star pairs
//
//   starPairs: array of [{px, py, ra, dec, name}] (requires 3 or more)
//   imageWidth, imageHeight: image dimensions in pixels
//----------------------------------------------------------------------------
function WCSFitter(starPairs, imageWidth, imageHeight, projectionType) {
   this.stars = starPairs;
   this.width = imageWidth;
   this.height = imageHeight;
   this.projectionType = projectionType || "TAN";
   // CRPIX is the image center (FITS 1-based)
   this.crpix1 = imageWidth / 2.0 + 0.5;
   this.crpix2 = imageHeight / 2.0 + 0.5;
}

WCSFitter.prototype.solve = function () {
   var stars = this.stars;
   var nStars = stars.length;

   if (nStars < 3) {
      return {
         success: false,
         message: "At least 3 star pairs required (current: " + nStars + ")"
      };
   }

   // RA/DEC range check
   for (var i = 0; i < nStars; i++) {
      if (stars[i].ra < 0 || stars[i].ra >= 360) {
         return {
            success: false,
            message: "Star " + (i + 1) + " RA is out of range: " + stars[i].ra
         };
      }
      if (stars[i].dec < -90 || stars[i].dec > 90) {
         return {
            success: false,
            message: "Star " + (i + 1) + " DEC is out of range: " + stars[i].dec
         };
      }
   }

   var crpix1 = this.crpix1;
   var crpix2 = this.crpix2;

   // --- 1. CRVAL initial value = centroid of star celestial coordinates ---
   // Use 3D unit vector mean on the celestial sphere.
   // This correctly handles circumpolar fields where stars wrap around in RA.
   var sumVX = 0, sumVY = 0, sumVZ = 0;
   for (var i = 0; i < nStars; i++) {
      var raRad = stars[i].ra * Math.PI / 180.0;
      var decRad = stars[i].dec * Math.PI / 180.0;
      sumVX += Math.cos(decRad) * Math.cos(raRad);
      sumVY += Math.cos(decRad) * Math.sin(raRad);
      sumVZ += Math.sin(decRad);
   }
   var crval1 = Math.atan2(sumVY, sumVX) * 180.0 / Math.PI;
   if (crval1 < 0) crval1 += 360.0;
   var rXY = Math.sqrt(sumVX * sumVX + sumVY * sumVY);
   var crval2 = Math.atan2(sumVZ, rXY) * 180.0 / Math.PI;

   // --- 2-4. Iterate: project -> fit (with constant term) -> move CRVAL ---
   //
   // CRPIX stays at the image center. At each step the standard coordinates are
   // fitted as  xi = a + CD u + CD v  (an affine fit, with the constant term a),
   // and CRVAL is moved to the sky position of (a_xi, a_eta), i.e. to where the
   // fit puts the image center. At the solution the constant term is zero.
   //
   // Versions up to 3.1.2 fitted without the constant term and moved CRVAL by the
   // mean residual. That converges very slowly when the stars are not centered on
   // the image (e.g. all in the upper half, as in a nightscape): errors of several
   // degrees even with exact input data.

   // Pixel offsets u, v from CRPIX. FITS convention: y upwards, fits_y = height - py.
   var uArr = [];
   var vArr = [];
   var meanU = 0, meanV = 0;
   for (var i = 0; i < nStars; i++) {
      uArr.push((stars[i].px + 1.0) - crpix1);
      vArr.push((this.height - stars[i].py) - crpix2);
      meanU += uArr[i];
      meanV += vArr[i];
   }
   meanU /= nStars;
   meanV /= nStars;

   // Normal equations on centered pixel offsets (the constant term separates out)
   var sumUU = 0, sumUV = 0, sumVV = 0;
   for (var i = 0; i < nStars; i++) {
      var du = uArr[i] - meanU, dv = vArr[i] - meanV;
      sumUU += du * du;
      sumUV += du * dv;
      sumVV += dv * dv;
   }
   var det = sumUU * sumVV - sumUV * sumUV;
   // Relative test: collinear stars cannot determine the transformation
   if (!(det > 1e-10 * sumUU * sumVV)) {
      return {
         success: false,
         message: "Normal equation determinant is zero (stars may be collinear)"
      };
   }

   var projType = this.projectionType;
   var projectAll = function (center) {
      var out = [];
      for (var i = 0; i < nStars; i++) {
         var proj = zenithalProject(projType, center, [stars[i].ra, stars[i].dec]);
         if (proj === null) return null;
         out.push(proj);
      }
      return out;
   };
   // Sum of squared sky errors of the model that will be returned (no constant term)
   var modelError = function (center, matrix) {
      var total = 0;
      for (var i = 0; i < nStars; i++) {
         var c = zenithalDeproject(projType, center,
            [matrix[0][0] * uArr[i] + matrix[0][1] * vArr[i],
             matrix[1][0] * uArr[i] + matrix[1][1] * vArr[i]]);
         var sep = angularSeparation([stars[i].ra, stars[i].dec], c);
         total += sep * sep;
      }
      return total;
   };

   var maxIter = 50;
   var best = null;   // the iteration is not guaranteed to be monotonic on very wide fields

   for (var iter = 0; iter < maxIter; iter++) {
      var projected = projectAll([crval1, crval2]);
      if (projected === null) {
         return {
            success: false,
            message: projType + " projection failed (stars may be in the opposite hemisphere)"
         };
      }

      var meanXi = 0, meanEta = 0;
      for (var i = 0; i < nStars; i++) {
         meanXi += projected[i][0];
         meanEta += projected[i][1];
      }
      meanXi /= nStars;
      meanEta /= nStars;

      var sumUXi = 0, sumVXi = 0, sumUEta = 0, sumVEta = 0;
      for (var i = 0; i < nStars; i++) {
         var du = uArr[i] - meanU, dv = vArr[i] - meanV;
         sumUXi  += du * (projected[i][0] - meanXi);
         sumVXi  += dv * (projected[i][0] - meanXi);
         sumUEta += du * (projected[i][1] - meanEta);
         sumVEta += dv * (projected[i][1] - meanEta);
      }

      var m = [[(sumUXi * sumVV - sumVXi * sumUV) / det,      // CD1_1
                (sumUU * sumVXi - sumUV * sumUXi) / det],     // CD1_2
               [(sumUEta * sumVV - sumVEta * sumUV) / det,    // CD2_1
                (sumUU * sumVEta - sumUV * sumUEta) / det]];  // CD2_2

      // Constant term: where the fit puts CRPIX, in the current tangent plane
      var aXi = meanXi - (m[0][0] * meanU + m[0][1] * meanV);
      var aEta = meanEta - (m[1][0] * meanU + m[1][1] * meanV);

      // Move CRVAL there. Halve the step while a star would leave the projection.
      var step = 1.0;
      var next = null;
      for (var k = 0; k < 8; k++) {
         var candidate = zenithalDeproject(projType, [crval1, crval2], [aXi * step, aEta * step]);
         if (projectAll(candidate) !== null) {
            next = candidate;
            break;
         }
         step *= 0.5;
      }
      if (next === null) next = [crval1, crval2];

      var err = modelError(next, m);
      if (best === null || err < best.err) best = { err: err, crval1: next[0], crval2: next[1], cd: m };

      var shift = Math.sqrt(aXi * aXi + aEta * aEta) * 3600.0;   // degrees -> arcsec
      crval1 = next[0];
      crval2 = next[1];
      if (shift < 1e-4) break;
   }

   crval1 = best.crval1;
   crval2 = best.crval2;
   var cd = best.cd;

   // --- 5. Compute residuals ---
   var crval = [crval1, crval2];
   var residuals = [];
   var totalResidSq = 0;

   for (var i = 0; i < nStars; i++) {
      var u = (stars[i].px + 1.0) - crpix1;
      var v = (this.height - stars[i].py) - crpix2;

      var predXi  = cd[0][0] * u + cd[0][1] * v;
      var predEta = cd[1][0] * u + cd[1][1] * v;
      var predCoord = zenithalDeproject(this.projectionType, crval, [predXi, predEta]);
      var resid = angularSeparation([stars[i].ra, stars[i].dec], predCoord);
      var residArcsec = resid * 3600.0;
      residuals.push({
         name: stars[i].name || ("Star " + (i + 1)),
         residual_arcsec: residArcsec
      });
      totalResidSq += residArcsec * residArcsec;
   }

   var rmsArcsec = Math.sqrt(totalResidSq / nStars);

   // Pixel scale computation (from CD matrix singular values)
   var pixelScaleArcsec = Math.sqrt(Math.abs(cd[0][0] * cd[1][1] - cd[0][1] * cd[1][0])) * 3600.0;

   return {
      success: true,
      crval1: crval1,
      crval2: crval2,
      crpix1: crpix1,
      crpix2: crpix2,
      cd: cd,
      projectionType: this.projectionType,
      pixelScale_arcsec: pixelScaleArcsec,
      rms_arcsec: rmsArcsec,
      residuals: residuals,
      message: "WCS fit succeeded (RMS: " + rmsArcsec.toFixed(2) + " arcsec, "
         + "pixel scale: " + pixelScaleArcsec.toFixed(3) + " arcsec/px)"
   };
};

//----------------------------------------------------------------------------
// Sky to pixel conversion: RA/DEC -> pixel coordinates using WCS result
//   ra, dec: celestial coordinates in degrees
//   wcsResult: object with crval1, crval2, crpix1, crpix2, cd (2x2 matrix)
//   imageHeight: image height in pixels
//   Returns: {px, py} in 0-based PixInsight coordinates, or null if on opposite hemisphere
//----------------------------------------------------------------------------
function skyToPixel(ra, dec, wcsResult, imageHeight, projectionType) {
   var projType = projectionType || wcsResult.projectionType || "TAN";
   var proj = zenithalProject(projType, [wcsResult.crval1, wcsResult.crval2], [ra, dec]);
   if (!proj) return null;

   var xi = proj[0];
   var eta = proj[1];

   // CD inverse matrix
   var cd = wcsResult.cd;
   var det = cd[0][0] * cd[1][1] - cd[0][1] * cd[1][0];
   if (Math.abs(det) < 1e-30) return null;

   var u = (cd[1][1] * xi - cd[0][1] * eta) / det;
   var v = (-cd[1][0] * xi + cd[0][0] * eta) / det;

   // FITS -> PixInsight coordinate conversion
   var px = u + wcsResult.crpix1 - 1;
   var py = imageHeight - (v + wcsResult.crpix2);

   return { px: px, py: py };
}

//----------------------------------------------------------------------------
// Centroid computation (intensity-weighted center of gravity)
//
// Uses Image.sample(x, y, channel) in the PJSR environment.
// This function is PJSR-only.
//
//   image: PixInsight Image object
//   cx, cy: click position (0-based pixel coordinates)
//   radius: search radius in pixels (default 10)
//   Returns: {x, y} sub-pixel star center, or null on failure
//----------------------------------------------------------------------------
function computeCentroid(image, cx, cy, radius) {
   if (typeof radius === "undefined") radius = 10;

   var x0 = Math.max(0, Math.round(cx) - radius);
   var y0 = Math.max(0, Math.round(cy) - radius);
   var x1 = Math.min(image.width - 1, Math.round(cx) + radius);
   var y1 = Math.min(image.height - 1, Math.round(cy) + radius);

   // Use channel 0 (monochrome or R channel)
   var ch = 0;

   // Collect pixel values within the window for background estimation (median)
   var values = [];
   for (var y = y0; y <= y1; y++) {
      for (var x = x0; x <= x1; x++) {
         values.push(image.sample(x, y, ch));
      }
   }

   if (values.length === 0) return null;

   // Use median as background level
   values.sort(function (a, b) { return a - b; });
   var median = values[Math.floor(values.length / 2)];

   // Intensity-weighted centroid (background subtracted)
   var sumW = 0, sumWX = 0, sumWY = 0;
   for (var y = y0; y <= y1; y++) {
      for (var x = x0; x <= x1; x++) {
         var val = image.sample(x, y, ch) - median;
         if (val > 0) {
            sumW  += val;
            sumWX += val * x;
            sumWY += val * y;
         }
      }
   }

   if (sumW <= 0) return null;

   return {
      x: sumWX / sumW,
      y: sumWY / sumW
   };
}

//============================================================================
// CDS Sesame (object name -> coordinates)
//
// Pure functions only (no network access), so the same code runs in PJSR and
// in the Node.js unit tests. The transfer itself is in sesame_search.js
// (PJSR NetworkTransfer); it asks for each URL from buildSesameUrls() in turn
// and passes the response text to parseSesameResponse().
//============================================================================

// CDS first, then the CfA mirror of the same service. NetworkTransfer does not
// follow redirects, and CDS currently answers with a 302 to the mirror, so the
// mirror is asked directly. Every entry must be https (checked by the tests).
var SESAME_BASE_URLS = [
   "https://cds.unistra.fr/cgi-bin/nph-sesame/-oI/A?",
   "https://vizier.cfa.harvard.edu/viz-bin/nph-sesame/-oI/A?"
];
var SESAME_MAX_RESPONSE_BYTES = 65536;
var SESAME_MAX_NAME_LENGTH = 100;

// Returns the request URLs, or null if the name is empty, too long or has control characters
function buildSesameUrls(objectName) {
   if (typeof objectName !== "string") return null;
   var name = objectName.replace(/^\s+|\s+$/g, "");
   if (name.length === 0 || name.length > SESAME_MAX_NAME_LENGTH) return null;
   if (/[\u0000-\u001f\u007f]/.test(name)) return null;
   var encoded = encodeURIComponent(name);
   var urls = [];
   for (var i = 0; i < SESAME_BASE_URLS.length; i++) urls.push(SESAME_BASE_URLS[i] + encoded);
   return urls;
}

// Only https is ever requested. NetworkTransfer does not refuse http by itself
// (setSSL(forceSSL) did not), so this is checked before every transfer.
function isSecureSesameUrl(url) {
   // Built from a string: the PJSR preprocessor reads a "//" inside a regular
   // expression literal as the start of a comment and drops the rest of the line
   return typeof url === "string" && new RegExp("^https:[/][/][A-Za-z0-9.-]+[/]").test(url);
}

// Parses the "%J" line (ICRS degrees) of a Sesame -oI response.
// Returns { ra, dec } in degrees, or null if the response is not a valid Sesame
// answer (empty, too long, an HTML page, no %J line, malformed or out-of-range numbers).
function parseSesameResponse(text) {
   if (typeof text !== "string") return null;
   if (text.length === 0 || text.length > SESAME_MAX_RESPONSE_BYTES) return null;
   if (/^\s*</.test(text)) return null;
   var lines = text.split("\n");
   for (var i = 0; i < lines.length; i++) {
      var line = lines[i].replace(/^\s+|\s+$/g, "");
      if (line.indexOf("%J ") !== 0) continue;
      var m = /^%J\s+([0-9]+(?:\.[0-9]+)?)\s+([+-]?[0-9]+(?:\.[0-9]+)?)(?:\s|$)/.exec(line);
      if (!m) return null;
      var ra = parseFloat(m[1]);
      var dec = parseFloat(m[2]);
      if (!(ra >= 0 && ra < 360 && dec >= -90 && dec <= 90)) return null;
      return { ra: ra, dec: dec };
   }
   return null;
}

// Export for Node.js environment (ignored in PJSR)
if (typeof module !== "undefined") {
   module.exports = {
      tanProject: tanProject,
      tanDeproject: tanDeproject,
      zenithalProject: zenithalProject,
      zenithalDeproject: zenithalDeproject,
      PROJECTION_INFO: PROJECTION_INFO,
      angularSeparation: angularSeparation,
      solveLinearSystem: solveLinearSystem,
      solveMinNorm: solveMinNorm,
      WCSFitter: WCSFitter,
      computeCentroid: computeCentroid,
      skyToPixel: skyToPixel,
      buildSesameUrls: buildSesameUrls,
      isSecureSesameUrl: isSecureSesameUrl,
      parseSesameResponse: parseSesameResponse,
      SESAME_BASE_URLS: SESAME_BASE_URLS
   };
}
