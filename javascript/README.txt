StarPinWCS 3.0.0
================

StarPinWCS is a PixInsight script (PJSR, V8 engine, PixInsight 1.9.4 or later).
You click stars in the image, type or look up their sky coordinates, and the
script computes a WCS solution and writes it to the image. It runs in
Script > ysmrastro > StarPinWCS.

This file lists everything the script does outside PixInsight's own
processing: the external program it starts, the network connections it
makes, and the files it writes.

StarPinWCS was called "ManualImageSolver" up to version 2.0.1. It is a
different script from PixInsight's ImageSolver and from any ManualImageSolver
distributed by others.


External programs
-----------------

curl, only when you press the object-name search button ("Search") in the
star dialog. Nothing else is started.

  - It is started directly with an argument list, without a shell (no
    /bin/sh, no command string).
  - The arguments are fixed, except for the URL (see below) and the output
    file: --silent --fail --proto =https --proto-redir =https --location
    --max-redirs 3 --max-filesize 65536 --max-time 10 --output <file> <URL>
  - The program is the "curl" found on the PATH of PixInsight (on macOS,
    /usr/bin/curl).
  - If curl is not available, the search simply returns no result. The
    rest of the script does not need it: you can always type the
    coordinates yourself.

No interpreter or runtime of a general-purpose language (Python, Node.js,
a shell script) is started, and no code outside the signed package is run.


Network connections
-------------------

Only the object-name search connects to the network.

  - Service:  CDS Sesame (name resolver), https://cds.unistra.fr/cgi-bin/nph-sesame/
  - Protocol: HTTPS only. HTTP and redirects to HTTP are refused
    (--proto =https --proto-redir =https). Certificates are verified by
    curl; verification is never disabled.
  - Redirects: the CDS server may forward the request to another Sesame
    mirror over HTTPS (at the time of writing, vizier.cfa.harvard.edu). At
    most 3 redirects are followed.
  - What is sent: the object name you typed (URL-encoded, at most 100
    characters, control characters rejected) and the usual HTTPS request
    data of curl. No image data, no file names, no settings, no account or
    key of any kind is sent.
  - What comes back is checked before it is used: it must be at most
    64 KiB, must not be an HTML page, and must contain a "%J" line with a
    right ascension in [0, 360) and a declination in [-90, +90] degrees,
    both plain decimal numbers. Anything else is treated as "not found".
    The coordinates are only filled into the edit boxes; you still confirm
    them before they are used.
  - The search has a timeout of 10 seconds (15 seconds for the process).

The script does not download or install anything, and does not check for
updates itself (PixInsight's own update mechanism does that).


Files written
-------------

  - A temporary file in the system temporary directory
    (File.systemTempDirectory; on macOS a folder under /var/folders/...):
        starpinwcs_sesame_<time>_<random>.txt
    It holds the Sesame response and is deleted right after it is read,
    including when the search fails. The name is unique for each search.

  - PixInsight settings (the Settings API, stored in PixInsight's own
    settings, not as a file you manage):
        StarPinWCS/sessionData
    The star pairs you picked, the stretch mode and the rotation angle, so
    that a session can be restored the next time. The key
    ManualImageSolver/sessionData, written by versions up to 2.0.1, is read
    once as a fallback when the new key is empty; it is never modified or
    removed by this script.

  - A JSON file at the location you choose, only when you press "Export..."
    (a save dialog opens). "Import..." reads a JSON file you choose.

  - The image itself, only when you press "Apply to Image": FITS WCS
    keywords and PixInsight's astrometric solution properties are written
    to the active image. Pixel data are not changed.

The script writes nothing else, anywhere on the disk.


Removing StarPinWCS
-------------------

Delete the folder src/scripts/StarPinWCS inside the PixInsight installation
folder and restart PixInsight. The saved session in the settings is small
and harmless; it can stay.

If you had ManualImageSolver installed (the old name), delete the folder
src/scripts/ManualImageSolver the same way. The update repository no longer
distributes it, and PixInsight does not remove it by itself.
