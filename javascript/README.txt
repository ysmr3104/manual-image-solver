StarPinWCS 3.1.3
================

StarPinWCS is a PixInsight script (PJSR, V8 engine, PixInsight 1.9.4 or later).
You click stars in the image, type or look up their sky coordinates, and the
script computes a WCS solution and writes it to the image. It runs in
Script > ysmrastro > StarPinWCS.

This file lists everything the script does outside PixInsight's own
processing: the external programs it starts (none), the network connections
it makes, and the files it writes.

StarPinWCS was called "ManualImageSolver" up to version 2.0.1. It is a
different script from PixInsight's ImageSolver and from any ManualImageSolver
distributed by others.


External programs
-----------------

None. StarPinWCS does not start any external program, shell or interpreter,
and does not run any code outside the signed package. Versions 3.0.0 and
earlier started `curl` for the object-name search; from 3.1.0 the search uses
PixInsight's own network transfer object (NetworkTransfer) instead.


Network connections
-------------------

Only the object-name search ("Search" in the star dialog) connects to the
network. It asks CDS Sesame, a name resolver for astronomical objects, for
the coordinates of the name you typed.

  - Services, in this order (the second one only if the first gives no usable
    answer):
      1. https://cds.unistra.fr/cgi-bin/nph-sesame/   (CDS, Strasbourg)
      2. https://vizier.cfa.harvard.edu/viz-bin/nph-sesame/
         (the CfA mirror of the same service; at the time of writing the CDS
         server answers with a redirect to it, and redirects are not followed,
         so it is asked directly)
  - Protocol: HTTPS only. The address is checked to start with "https://"
    before every request, and a plain HTTP address is never requested.
    PixInsight's network object verifies the server certificate and the host
    name (setSSL with peer and host verification on); a connection whose
    certificate does not verify fails and gives no result. Redirects are not
    followed, and only an HTTP status 200 answer is used.
  - What is sent: the object name you typed (URL-encoded, at most 100
    characters, control characters rejected) and the usual HTTPS request
    data. No image data, no file names, no settings, no account or key of any
    kind is sent.
  - What comes back is checked before it is used: it must be at most
    64 KiB, must not be an HTML page, and must contain a "%J" line with a
    right ascension in [0, 360) and a declination in [-90, +90] degrees,
    both plain decimal numbers. Anything else is treated as "not found".
    The coordinates are only filled into the edit boxes; you still confirm
    them before they are used. The answer is kept in memory only.
  - Limits: a request is abandoned after 10 seconds, or when the answer
    exceeds 64 KiB.

The script does not download or install anything, and does not check for
updates itself (PixInsight's own update mechanism does that).


Files written
-------------

  - PixInsight settings (the Settings API, stored in PixInsight's own
    settings, not as a file you manage):
        StarPinWCS/sessionData
    The star pairs you picked, the stretch mode and the rotation angle, so
    that a session can be restored the next time. The key
    ManualImageSolver/sessionData, written by versions up to 2.0.1, is read
    as a fallback whenever the new key is empty; it is never modified or
    removed by this script.

  - A JSON file at the location you choose, only when you press "Export..."
    (a save dialog opens). "Import..." reads a JSON file you choose.

  - The image itself, only when you press "Apply to Image": FITS WCS
    keywords and PixInsight's astrometric solution properties are written
    to the active image. Pixel data are not changed.
    Before writing, every property of a previous astrometric solution of
    the image (the AstrometricSolution:* and PCL:AstrometricSolution:*
    properties, including the catalog, the distortion model and the
    control points) is removed and replaced, so that the solution you get
    is entirely the one computed here. AstrometricSolution:CreatorModule is
    set to "StarPinWCS <version>" to identify it.

The script writes nothing else, anywhere on the disk.


Removing StarPinWCS
-------------------

Delete the folder src/scripts/StarPinWCS inside the PixInsight installation
folder and restart PixInsight. The saved session in the settings is small
and harmless; it can stay.

Installing StarPinWCS 3.1.1 or later through the update system also removes,
if they exist, the folders src/scripts/ManualImageSolver (the old name of
this script, up to version 2.0.1) and src/scripts/SplitImageSolver (a
discontinued script by the same author). The package declares them in the
remove element of its entry in updates.xri; nothing else is removed. A
folder that does not exist is ignored, and the updater may list it as a
warning in its log. If you did not use the update system, delete these
folders by hand in the same way.
