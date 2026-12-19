// Who may act during document scanning, decided in one place.
//
//   Gramsaathi speaking            -> camera paused, microphone closed (it would hear the kiosk's own voice)
//   finished speaking              -> camera watches AND microphone listens, together
//   the person starts talking      -> camera pauses until what they said is understood
//   card held still -> photo taken -> microphone closed, both wait while the photo is read
//   card read / not recognised     -> Gramsaathi speaks the next request (back to the first line)
//   microphone heard nobody (15 s) -> it closes; the camera keeps watching
//
// After a card was not recognised, the next photo also waits for the picture to change (the card moved,
// held closer, or swapped), so the same unchanged picture is never read twice.

export type ScanSituation = {
  scanning: boolean;          // the apply screen is asking for a document
  cameraOn: boolean;
  autoCapture: boolean;
  busy: boolean;              // reading a photo, or turning speech into text
  voice: "playing" | "paused" | "stopped";   // Gramsaathi's voice
  ear: "off" | "waiting" | "hearing";         // microphone: closed / open / the person is talking
  needChange: boolean;        // last photo not recognised and the picture has not changed since
};

export const quietForVoice = (s: Pick<ScanSituation, "voice">) => s.voice !== "stopped";

/** May the camera take a photo by itself right now? */
export function cameraMayShoot(s: ScanSituation): boolean {
  return s.scanning && s.cameraOn && s.autoCapture && !s.busy && !quietForVoice(s) && s.ear !== "hearing";
}

/** May a photo be taken from this frame? (cameraMayShoot, plus the picture has changed after a failed one.) */
export function frameMayShoot(s: ScanSituation): boolean {
  return cameraMayShoot(s) && !s.needChange;
}

/** May the microphone be opened right now? */
export function micMayOpen(s: Pick<ScanSituation, "busy" | "voice">): boolean {
  return !s.busy && !quietForVoice(s);
}
