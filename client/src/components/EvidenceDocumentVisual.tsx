/**
 * Evidence Visual Documents & Photos (`client/src/components/EvidenceDocumentVisual.tsx`)
 *
 * Feature:
 *   Renders crisp, authentic visual evidence exhibits for `E1`–`E5` matching the
 *   "The evidence Moreau shows" design reference:
 *   - `E1`: Dot-matrix keycard printout table with tractor-feed margins and `21:41`
 *     row circled in red pen.
 *   - `E2`: Static CCTV still (`/evidence/e2.png`) + HTML overlays `● REC · CAM K-03`
 *     and `20.12.2026 21:38:12` + Hugo Martel witness card.
 *   - `E3`: Handwritten wine cellar sign-in sheet (`21:05`, `21:22`, empty gap with
 *     red bracket `nobody 21:30–22:10`, `22:14`).
 *   - `E4`: Static gala terrace photo (`/evidence/e4.png`) + glowing orange date stamp
 *     `20 12 26 21:45` + Amélie Roux witness card.
 *   - `E5`: Blue carbon-copy delivery slip (`BON DE LIVRAISON`, `1 caisse de vin`,
 *     `21:55`) with signature `L.` circled in red.
 *
 * Use cases:
 *   - Shared by both the top-centre dramatic reveal overlay (`EvidenceCardOverlay`) and the
 *     click-to-open thumbnail modal (`EvidenceThumbnailRow`).
 */

import type { EvidenceId } from '../../../shared/types.js';
import { WitnessCard } from './WitnessCard.js';

interface EvidenceDocumentVisualProps {
  evidenceId: EvidenceId;
  playerName: string;
}

/**
 * Renders the styled document exhibit or static photo + witness card for `E1`–`E5`.
 *
 * @param props - Active `EvidenceId` and dynamic player name.
 * @returns Visual evidence JSX.
 */
export function EvidenceDocumentVisual({
  evidenceId,
  playerName,
}: EvidenceDocumentVisualProps) {
  const displayPlayer = playerName.trim() || 'Claire';
  const upperPlayer = displayPlayer.toUpperCase();

  switch (evidenceId) {
    case 'E1':
      return (
        <div className="ev-doc ev-dotmatrix">
          <div className="ev-dm-sprocket left" aria-hidden="true" />
          <div className="ev-dm-body">
            <div className="ev-dm-header">
              <span>MUSÉE LUMIÈRE · ACCESS LOG</span>
              <span>20 DEC 2026</span>
            </div>
            <div className="ev-dm-rows">
              <div className="ev-dm-row">
                <span className="ev-dm-time">21:12</span>
                <span className="ev-dm-detail">
                  <strong>STAFF 0417</strong>
                  <small>KITCHEN</small>
                </span>
              </div>
              <div className="ev-dm-row striped">
                <span className="ev-dm-time">21:29</span>
                <span className="ev-dm-detail">
                  <strong>STAFF 0233</strong>
                  <small>TERRACE</small>
                </span>
              </div>
              <div className="ev-dm-row ev-dm-circled-row">
                <span className="ev-dm-time">21:41</span>
                <span className="ev-dm-detail">
                  <strong>STAFF 0391 · {upperPlayer}</strong>
                  <small>SERVICE CORRIDOR</small>
                </span>
                <svg
                  className="ev-dm-oval"
                  viewBox="0 0 420 56"
                  preserveAspectRatio="none"
                  aria-hidden="true"
                >
                  <path
                    d="M 4 28 C 4 8, 118 3, 214 4 C 328 5, 416 11, 416 28 C 416 45, 326 52, 212 52 C 102 52, 4 46, 4 28 Z"
                    fill="none"
                    stroke="#C8252B"
                    strokeWidth="2.8"
                    strokeLinecap="round"
                  />
                </svg>
              </div>
              <div className="ev-dm-row striped">
                <span className="ev-dm-time">21:58</span>
                <span className="ev-dm-detail">
                  <strong>SECURITY 02</strong>
                  <small>LOADING DOCK</small>
                </span>
              </div>
            </div>
          </div>
          <div className="ev-dm-sprocket right" aria-hidden="true" />
        </div>
      );

    case 'E2':
      return (
        <div className="ev-photo-bundle">
          <div className="ev-photo-frame cctv">
            <img
              src="/evidence/e2.png"
              alt="Kitchen security camera still showing two waiters pushing a catering cart"
            />
            <span className="ev-photo-overlay-tag top-left">
              <span className="ev-rec-dot" /> REC · CAM K-03
            </span>
            <span className="ev-photo-overlay-tag bottom-right">20.12.2026 21:38:12</span>
          </div>
          <WitnessCard
            witnessId="hugo"
            name="Hugo Martel"
            role="head chef"
            quote="Two waiters took a cart out at 21:38. I never saw their faces."
          />
        </div>
      );

    case 'E3':
      return (
        <div className="ev-doc ev-cellar-sheet">
          <div className="ev-cellar-margin" aria-hidden="true" />
          <div className="ev-cellar-inner">
            <div className="ev-cellar-header">
              <div className="ev-cellar-title">CAVE À VIN · REGISTRE</div>
              <div className="ev-cellar-cols">
                <span>HEURE</span>
                <span>NOM</span>
              </div>
            </div>

            <div className="ev-cellar-ledger">
              <div className="ev-cellar-line">
                <span className="ev-hw-time">21:05</span>
                <span className="ev-hw-name">M. Dubois</span>
              </div>
              <div className="ev-cellar-line">
                <span className="ev-hw-time">21:22</span>
                <span className="ev-hw-name">S. Laurent</span>
              </div>

              <div className="ev-cellar-blank-zone">
                <div className="ev-cellar-bracket-wrap" aria-hidden="true">
                  <svg viewBox="0 0 28 96" preserveAspectRatio="none">
                    <path
                      d="M 4 4 L 22 4 L 22 92 L 4 92"
                      fill="none"
                      stroke="#C8252B"
                      strokeWidth="3.2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                </div>
                <span className="ev-cellar-gap-note">
                  nobody
                  <br />
                  21:30–22:10
                </span>
              </div>

              <div className="ev-cellar-line bottom">
                <span className="ev-hw-time">22:14</span>
                <span className="ev-hw-name">M. Dubois</span>
              </div>
            </div>
          </div>
        </div>
      );

    case 'E4':
      return (
        <div className="ev-photo-bundle">
          <div className="ev-photo-frame">
            <img
              src="/evidence/e4.png"
              alt="Night gala terrace photograph showing four waiters under string lights without the suspect"
            />
            <span className="ev-date-stamp-orange">20 12 26 21:45</span>
          </div>
          <WitnessCard
            witnessId="amelie"
            name="Amélie Roux"
            role="event photographer"
            quote={`I shot the whole terrace team at 21:45. ${displayPlayer} wasn't there.`}
          />
        </div>
      );

    case 'E5':
      return (
        <div className="ev-doc ev-carbon-slip">
          <div className="ev-cs-brand">BON DE LIVRAISON</div>
          <div className="ev-cs-meta">
            <div>N° 004417</div>
            <div>DATE : 20.12.2026</div>
            <div>
              HEURE : <span className="ev-cs-hand">21:55</span>
            </div>
            <div>
              ARTICLE : <span className="ev-cs-hand">1 caisse de vin</span>
            </div>
            <div>LIEU : QUAI DE CHARGEMENT</div>
          </div>
          <div className="ev-cs-sig-area">
            <div className="ev-cs-sig-label">SIGNATURE :</div>
            <div className="ev-cs-sig-box">
              <span className="ev-cs-initials">
                L.
                <svg className="ev-cs-circle" viewBox="0 0 88 80" aria-hidden="true">
                  <path
                    d="M 44 7 C 68 7, 81 22, 80 41 C 79 60, 62 73, 42 72 C 20 71, 7 56, 8 38 C 9 19, 25 8, 44 7 Z"
                    fill="none"
                    stroke="#C8252B"
                    strokeWidth="3.2"
                    strokeLinecap="round"
                  />
                </svg>
              </span>
            </div>
          </div>
        </div>
      );
  }
}
