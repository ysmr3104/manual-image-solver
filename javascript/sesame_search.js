//============================================================================
// sesame_search.js - object name search through CDS Sesame (PJSR only)
//
// Shared by StarPinWCS.js and the PJSR integration test via #include.
// Uses PixInsight's own NetworkTransfer: no external program is started and
// no file is written. The URLs and the response check are in wcs_math.js.
//
// Copyright (c) 2026 StarPinWCS Project
//============================================================================

#define SESAME_TIMEOUT_SECONDS 10

// Downloads one URL. Returns the response text, or null on any failure:
// not https, certificate not verified (NetworkTransfer verifies the peer and
// the host by default), HTTP status other than 200 (redirects are not
// followed), more than SESAME_MAX_RESPONSE_BYTES, or longer than the timeout.
function sesameDownload(url) {
   if (!isSecureSesameUrl(url)) return null;

   var data = new ByteArray;
   var tooLarge = false;
   var timedOut = false;
   var startMs = Date.now();

   var T = new NetworkTransfer;
   T.setURL(url);
   T.setConnectionTimeout(SESAME_TIMEOUT_SECONDS);
   T.setSSL(true, true, true, true);   // use SSL, force it, verify peer, verify host
   T.onDownloadDataAvailable = function (chunk) {
      data.add(chunk);
      if (data.length > SESAME_MAX_RESPONSE_BYTES) {
         tooLarge = true;
         return false;
      }
      return true;
   };
   T.onTransferProgress = function (dlTotal, dlCurrent, ulTotal, ulCurrent) {
      if (Date.now() - startMs > SESAME_TIMEOUT_SECONDS * 1000) {
         timedOut = true;
         return false;
      }
      return true;
   };

   var ok = false;
   try {
      ok = T.download();
   } catch (e) {
      return null;
   }
   if (!ok || tooLarge || timedOut) return null;
   if (T.responseCode !== 200) return null;
   return data.utf8ToString();
}

// Returns { ra, dec } in degrees, or null (not found, offline, or an answer that fails the check)
function searchObjectCoordinates(objectName) {
   var urls = buildSesameUrls(objectName);
   if (urls === null) return null;
   for (var i = 0; i < urls.length; i++) {
      var result = parseSesameResponse(sesameDownload(urls[i]));
      if (result !== null) return result;
   }
   return null;
}
