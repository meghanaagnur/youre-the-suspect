/**
 * Evidence Visual Documents & Photos (`client/src/components/EvidenceDocumentVisual.tsx`)
 *
 * Feature:
 *   Renders crisp, authentic visual evidence exhibits for `E1`–`E5`:
 *   - `E1`: Dot-matrix keycard printout table with `21:41` row circled/highlighted in red pen.
 *   - `E2`: Static CCTV still (`/evidence/e2-kitchen.png`) + HTML overlay `CAM K-03 21:38`
 *     + Hugo Martel witness card.
 *   - `E3`: Handwritten wine cellar sign-in sheet showing an empty gap from `21:30` to `22:10`.
 *   - `E4`: Static gala terrace photo (`/evidence/e4-terrace.png`) + HTML overlay `21:45`
 *     + Amélie Roux witness card.
 *   - `E5`: Carbon-copy delivery slip (`1 wine crate, loading dock, 21:55`) with initials `L.` circled.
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
  const safeName = (playerName.trim() || 'CLAIRE').toUpperCase();

  switch (evidenceId) {
    case 'E1':
      return (
        <div className="ev-doc ev-dotmatrix">
          <div className="ev-dm-header">
            <span>MUSÉE LUMIÈRE · ACCESS CONTROL LOG</span>
            <span>TERM #04 · NIGHT GALA</span>
          </div>
          <table className="ev-dm-table">
            <thead>
              <tr>
                <th>TIME</th>
                <th>CARD</th>
                <th>DOOR</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td>21:34</td>
                <td>MAINT-02 · BERNARD</td>
                <td>SOUTH LOADING BAY</td>
              </tr>
              <tr>
                <td>21:38</td>
                <td>CATER-07 · HUGO</td>
                <td>KITCHEN PASS</td>
              </tr>
              <tr className="ev-dm-highlight">
                <td>21:41</td>
                <td>STAFF CARD – {safeName}</td>
                <td>SERVICE CORRIDOR</td>
              </tr>
              <tr>
                <td>21:49</td>
                <td>SEC-11 · LAURENT</td>
                <td>GRAND GALLERY NORTH</td>
              </tr>
              <tr>
                <td>21:56</td>
                <td>CATER-04 · LEO</td>
                <td>LOADING DOCK EXIT</td>
              </tr>
            </tbody>
          </table>
          <div className="ev-dm-footer">
            <span>* END OF EXTRACT *</span>
            <span className="ev-red-note">CHECKED — NO OVERRIDE</span>
          </div>
        </div>
      );

    case 'E2':
      return (
        <div className="ev-photo-bundle">
          <div className="ev-photo-frame cctv">
            <img
              src="/evidence/e2-kitchen.png"
              alt="Kitchen security camera still showing two waiters pushing a catering cart"
            />
            <span className="ev-photo-overlay-tag top-left">
              <span className="ev-rec-dot" /> CAM K-03
            </span>
            <span className="ev-photo-overlay-tag bottom-right">21:38</span>
          </div>
          <WitnessCard
            witnessId="hugo"
            name="Hugo Martel"
            role="Head Chef"
            quote="Two waiters took a cart out at 21:38. I never saw their faces."
          />
        </div>
      );

    case 'E3':
      return (
        <div className="ev-doc ev-cellar-sheet">
          <div className="ev-cellar-header">
            <span>CAVE À VIN · SIGN-IN SHEET</span>
            <span>GALA 2026</span>
          </div>
          <div className="ev-cellar-row">
            <span className="ev-hw-time">21:12</span>
            <span className="ev-hw-text">M. Duval — 2× Chablis (VIP table)</span>
          </div>
          <div className="ev-cellar-row">
            <span className="ev-hw-time">21:24</span>
            <span className="ev-hw-text">S. Morel — 1× Champagne Magnum</span>
          </div>
          <div className="ev-cellar-gap">
            <span className="ev-cellar-gap-stamp">
              NO ENTRIES · 21:30 – 22:10
            </span>
          </div>
          <div className="ev-cellar-row">
            <span className="ev-hw-time">22:14</span>
            <span className="ev-hw-text">M. Duval — 3× Bordeaux Reserve</span>
          </div>
        </div>
      );

    case 'E4':
      return (
        <div className="ev-photo-bundle">
          <div className="ev-photo-frame">
            <img
              src="/evidence/e4-terrace.png"
              alt="Night gala terrace photograph showing catering staff without the suspect"
            />
            <span className="ev-photo-overlay-tag bottom-right">21:45</span>
          </div>
          <WitnessCard
            witnessId="amelie"
            name="Amélie Roux"
            role="Event Photographer"
            quote={`I shot the whole terrace team at 21:45. ${playerName.trim() || 'Claire'} wasn't there.`}
          />
        </div>
      );

    case 'E5':
      return (
        <div className="ev-doc ev-carbon-slip">
          <div className="ev-cs-top">
            <div>
              <div className="ev-cs-brand">BON DE LIVRAISON</div>
              <div className="ev-cs-sub">CARBON COPY · MUSÉE LUMIÈRE</div>
            </div>
            <div className="ev-cs-num">N° 0842</div>
          </div>
          <div className="ev-cs-grid">
            <div className="ev-cs-field">
              <span className="ev-cs-label">ITEM</span>
              <span className="ev-cs-value">1 wine crate (fragile)</span>
            </div>
            <div className="ev-cs-field">
              <span className="ev-cs-label">GATE</span>
              <span className="ev-cs-value">Loading dock</span>
            </div>
            <div className="ev-cs-field">
              <span className="ev-cs-label">TIME</span>
              <span className="ev-cs-value">21:55</span>
            </div>
            <div className="ev-cs-field">
              <span className="ev-cs-label">SIGNED</span>
              <span className="ev-cs-initials">
                L.
                <svg className="ev-cs-circle" viewBox="0 0 60 44" aria-hidden="true">
                  <ellipse
                    cx="30"
                    cy="22"
                    rx="25"
                    ry="17"
                    fill="none"
                    stroke="#E5484D"
                    strokeWidth="3"
                  />
                </svg>
              </span>
            </div>
          </div>
        </div>
      );
  }
}
