"use client";

import { useState } from "react";
import {
  Award,
  CheckCircle2,
  Compass,
  Loader2,
  RotateCcw,
  Sparkles,
  Wand2,
  XCircle
} from "lucide-react";

interface DrillPin {
  num: number;
  x: number; // percentage 0-100
  y: number; // percentage 0-100
  prompt: string;
  options: string[];
  correct: string;
  cisceTip: string;
}

type SchematicType =
  | "india_map"
  | "india_soils"
  | "convex_lens"
  | "dc_motor"
  | "nephron"
  | "human_heart"
  | "haber_process"
  | "contact_process"
  | "custom_blueprint";

interface DiagramDrill {
  id: string;
  subjectSlug: string;
  subjectName: string;
  title: string;
  chapter: string;
  cisceRule: string;
  schematicType: SchematicType;
  pins: DrillPin[];
}

const BUILTIN_DRILLS: DiagramDrill[] = [
  {
    id: "geo-india-map-1",
    subjectSlug: "geography",
    subjectName: "Geography",
    title: "India Map — Rivers, Mountains & Passes",
    chapter: "Map of India",
    cisceRule:
      "Always use standard CISCE colors (Blue for rivers, Brown for mountains/plateaus, Red arrow for passes/winds) and draw neat arrowheads pointing to exact locations.",
    schematicType: "india_map",
    pins: [
      {
        num: 1,
        x: 34,
        y: 16,
        prompt: "High mountain pass connecting Ladakh with Xinjiang (northernmost Karakoram range)",
        options: ["Karakoram Pass", "Nathu La", "Khyber Pass", "Palghat Gap"],
        correct: "Karakoram Pass",
        cisceTip: "Mark with two small parallel curved lines across the Karakoram Range."
      },
      {
        num: 2,
        x: 56,
        y: 34,
        prompt: "Major perennial river flowing through the Northern Plains to the Bay of Bengal",
        options: ["River Ganga", "River Narmada", "River Tapi", "River Kaveri"],
        correct: "River Ganga",
        cisceTip: "Trace cleanly from Gangotri in Uttarakhand through UP, Bihar, and West Bengal."
      },
      {
        num: 3,
        x: 24,
        y: 44,
        prompt: "Oldest fold mountain range in India running SW to NE in Rajasthan",
        options: ["Aravalli Range", "Vindhya Range", "Satpura Range", "Nilgiri Hills"],
        correct: "Aravalli Range",
        cisceTip: "Keep the brown line strictly parallel to the SW Monsoon direction."
      },
      {
        num: 4,
        x: 30,
        y: 66,
        prompt: "Continuous escarpment along India's western coast receiving heavy orographic rain",
        options: ["Western Ghats", "Eastern Ghats", "Garo Hills", "Siwaliks"],
        correct: "Western Ghats",
        cisceTip: "Draw continuously from Tapi valley down to Kanyakumari without wide breaks."
      },
      {
        num: 5,
        x: 58,
        y: 52,
        prompt: "Mineral-rich plateau known as the 'Ruhr of India' (Jharkhand / Odisha belt)",
        options: ["Chota Nagpur Plateau", "Malwa Plateau", "Deccan Plateau", "Ladakh Plateau"],
        correct: "Chota Nagpur Plateau",
        cisceTip: "Shade neatly in Jharkhand-adjacent belt; never spill into the Gangetic plain."
      },
      {
        num: 6,
        x: 42,
        y: 84,
        prompt: "Narrow stretch of water separating Tamil Nadu (India) from Sri Lanka",
        options: ["Palk Strait", "Gulf of Kutch", "Gulf of Khambhat", "Andaman Sea"],
        correct: "Palk Strait",
        cisceTip: "Label neatly between India's southeast coast and northern Sri Lanka."
      }
    ]
  },
  {
    id: "geo-india-soils-2",
    subjectSlug: "geography",
    subjectName: "Geography",
    title: "India Map — Soils, Monsoon Winds & Minerals",
    chapter: "Soils, Climate & Minerals of India",
    cisceRule:
      "Shade soil belts cleanly without crossing river boundaries, and draw SW Monsoon arrows originating over the Arabian Sea pointing northeast.",
    schematicType: "india_soils",
    pins: [
      {
        num: 1,
        x: 36,
        y: 56,
        prompt: "Moisture-retentive lava soil ideal for cotton cultivation across Maharashtra & Gujarat",
        options: ["Black (Regur) Soil", "Alluvial Soil", "Laterite Soil", "Desert Soil"],
        correct: "Black (Regur) Soil",
        cisceTip: "Shade the Deccan Trap region (Maharashtra, western MP, Gujarat) in dark grey/black."
      },
      {
        num: 2,
        x: 20,
        y: 72,
        prompt: "Moisture-laden seasonal winds striking Kerala first in early June",
        options: [
          "SW Monsoon (Arabian Sea Branch)",
          "NE Monsoon Winds",
          "Western Disturbances",
          "Loo Winds"
        ],
        correct: "SW Monsoon (Arabian Sea Branch)",
        cisceTip: "Draw curved arrows moving from SW to NE hitting the Western Ghats."
      },
      {
        num: 3,
        x: 62,
        y: 48,
        prompt: "India's largest coalfield located in Jharkhand (Damodar Valley)",
        options: ["Jharia Coalfield", "Digboi Oilfield", "Mumbai High", "Singhbhum Iron Ore"],
        correct: "Jharia Coalfield",
        cisceTip: "Mark with a neat solid black square in Jharkhand."
      },
      {
        num: 4,
        x: 24,
        y: 62,
        prompt: "Offshore oilfield located about 160 km northwest of Mumbai in the Arabian Sea",
        options: ["Mumbai High", "Digboi", "Ankleshwar", "Neyveli"],
        correct: "Mumbai High",
        cisceTip: "Place clearly OFF the coast in the Arabian Sea, never on land!"
      },
      {
        num: 5,
        x: 78,
        y: 34,
        prompt: "Oldest oil refinery & petroleum field in India located in Upper Assam",
        options: ["Digboi", "Haldia", "Mathura", "Kochi"],
        correct: "Digboi",
        cisceTip: "Mark in extreme northeast Assam near the Brahmaputra valley."
      }
    ]
  },
  {
    id: "phy-convex-lens-1",
    subjectSlug: "physics",
    subjectName: "Physics",
    title: "Convex Lens Ray Diagram (Between F₁ and 2F₁)",
    chapter: "Refraction through a Lens",
    cisceRule:
      "CISCE deducts 1 full mark if arrows on incident & refracted rays are missing, or if Optical Centre O, F₁, 2F₁, F₂, and 2F₂ are not equidistant.",
    schematicType: "convex_lens",
    pins: [
      {
        num: 1,
        x: 18,
        y: 44,
        prompt: "Position of the upright object AB on the principal axis",
        options: ["Between F₁ and 2F₁", "Beyond 2F₁", "At F₁", "Between O and F₁"],
        correct: "Between F₁ and 2F₁",
        cisceTip: "Object between F₁ and 2F₁ produces a real, inverted, magnified image beyond 2F₂."
      },
      {
        num: 2,
        x: 50,
        y: 50,
        prompt: "Central point through which a light ray passes undeviated",
        options: ["Optical Centre (O)", "Principal Focus (F₂)", "Centre of Curvature", "Aperture"],
        correct: "Optical Centre (O)",
        cisceTip: "Always draw the second ray straight through O with a clear forward arrow."
      },
      {
        num: 3,
        x: 68,
        y: 50,
        prompt: "Point on the principal axis where a ray parallel to the axis converges after refraction",
        options: ["Second Principal Focus (F₂)", "First Principal Focus (F₁)", "2F₂", "Pole"],
        correct: "Second Principal Focus (F₂)",
        cisceTip: "A ray parallel to the principal axis MUST pass through F₂ after refraction."
      },
      {
        num: 4,
        x: 84,
        y: 66,
        prompt: "Nature & position of the formed image A'B'",
        options: [
          "Real, inverted & magnified beyond 2F₂",
          "Virtual, erect & magnified on same side",
          "Real, inverted & diminished at F₂",
          "Real, inverted & same size at 2F₂"
        ],
        correct: "Real, inverted & magnified beyond 2F₂",
        cisceTip: "Used in slide projectors; draw A'B' as a solid downward arrow."
      }
    ]
  },
  {
    id: "phy-dc-motor-2",
    subjectSlug: "physics",
    subjectName: "Physics",
    title: "Simple DC Electric Motor (Electromagnetism)",
    chapter: "Electromagnetism",
    cisceRule:
      "Always show current arrows on coil arms AB and CD, the gap between split-ring halves S₁ and S₂, and clearly state Fleming's Left-Hand Rule.",
    schematicType: "dc_motor",
    pins: [
      {
        num: 1,
        x: 18,
        y: 44,
        prompt: "Strong concave poles providing a uniform radial magnetic field",
        options: ["Horseshoe / Field Magnet (N–S)", "Armature Core", "Split Ring", "Carbon Brush"],
        correct: "Horseshoe / Field Magnet (N–S)",
        cisceTip: "Field lines run straight from North (N) pole to South (S) pole."
      },
      {
        num: 2,
        x: 50,
        y: 34,
        prompt: "Rectangular insulated copper coil wound on soft iron core that rotates",
        options: ["Armature Coil (ABCD)", "Split Ring Commutator", "Carbon Brush", "Rheostat"],
        correct: "Armature Coil (ABCD)",
        cisceTip: "Soft iron core increases magnetic flux and torque."
      },
      {
        num: 3,
        x: 50,
        y: 66,
        prompt: "Device that reverses the direction of current in the coil every half rotation",
        options: ["Split-Ring Commutator (S₁, S₂)", "Slip Rings", "Galvanometer", "Fuse"],
        correct: "Split-Ring Commutator (S₁, S₂)",
        cisceTip: "Essential for continuous unidirectional rotation in a DC motor!"
      },
      {
        num: 4,
        x: 68,
        y: 72,
        prompt: "Stationary conducting blocks that press gently against the rotating commutator",
        options: ["Carbon Brushes (B₁, B₂)", "Soft Iron Core", "Copper Winding", "Battery"],
        correct: "Carbon Brushes (B₁, B₂)",
        cisceTip: "Brushes stay stationary while split rings rotate with the coil."
      }
    ]
  },
  {
    id: "bio-nephron-1",
    subjectSlug: "biology",
    subjectName: "Biology",
    title: "Structure of a Nephron & Urine Formation",
    chapter: "Excretory System",
    cisceRule:
      "Always show the Afferent Arteriole wider than the Efferent Arteriole to explain hydrostatic pressure for Ultrafiltration.",
    schematicType: "nephron",
    pins: [
      {
        num: 1,
        x: 20,
        y: 30,
        prompt: "Cup-shaped structure enclosing the knot of blood capillaries",
        options: ["Bowman's Capsule", "Loop of Henle", "Collecting Duct", "Renal Pelvis"],
        correct: "Bowman's Capsule",
        cisceTip: "Together with the glomerulus, it forms the Malpighian capsule."
      },
      {
        num: 2,
        x: 26,
        y: 26,
        prompt: "Knot of capillaries where Ultrafiltration occurs under high hydrostatic pressure",
        options: ["Glomerulus", "Vasa Recta", "Renal Vein", "Ureter"],
        correct: "Glomerulus",
        cisceTip: "High pressure arises because efferent arteriole is narrower than afferent arteriole."
      },
      {
        num: 3,
        x: 46,
        y: 34,
        prompt: "Coiled tubule where most glucose and water undergo Selective Reabsorption",
        options: [
          "Proximal Convoluted Tubule (PCT)",
          "Distal Convoluted Tubule (DCT)",
          "Collecting Duct",
          "Urethra"
        ],
        correct: "Proximal Convoluted Tubule (PCT)",
        cisceTip: "Almost 100% of glucose is reabsorbed in the PCT."
      },
      {
        num: 4,
        x: 54,
        y: 74,
        prompt: "U-shaped hairpin bend extending into the renal medulla for water & Na⁺ conservation",
        options: ["Loop of Henle", "Bowman's Capsule", "Glomerulus", "Renal Cortex"],
        correct: "Loop of Henle",
        cisceTip: "Mainly absorbs water and sodium ions to concentrate urine."
      },
      {
        num: 5,
        x: 82,
        y: 52,
        prompt: "Final vertical tube receiving urine from multiple nephrons and emptying into renal pelvis",
        options: ["Collecting Duct", "Afferent Arteriole", "DCT", "PCT"],
        correct: "Collecting Duct",
        cisceTip: "ADH acts on the collecting duct & DCT to regulate water reabsorption."
      }
    ]
  },
  {
    id: "bio-human-heart-2",
    subjectSlug: "biology",
    subjectName: "Biology",
    title: "Internal Structure of Human Heart (Double Circulation)",
    chapter: "Circulatory System",
    cisceRule:
      "Remember viewer's left is the heart's RIGHT side! Always draw the Left Ventricle wall noticeably thicker than the Right Ventricle wall.",
    schematicType: "human_heart",
    pins: [
      {
        num: 1,
        x: 34,
        y: 34,
        prompt: "Upper right chamber receiving deoxygenated blood from Superior & Inferior Vena Cava",
        options: ["Right Atrium (Auricle)", "Left Atrium", "Right Ventricle", "Aorta"],
        correct: "Right Atrium (Auricle)",
        cisceTip: "Contains the Sino-Atrial Node (SAN) — the natural pacemaker."
      },
      {
        num: 2,
        x: 36,
        y: 52,
        prompt: "Three-flapped valve guarding the opening between Right Atrium and Right Ventricle",
        options: ["Tricuspid Valve", "Bicuspid (Mitral) Valve", "Semilunar Valve", "Septum"],
        correct: "Tricuspid Valve",
        cisceTip: "Prevents backflow of blood into the right atrium during ventricular systole."
      },
      {
        num: 3,
        x: 64,
        y: 52,
        prompt: "Two-flapped valve between Left Atrium and Left Ventricle",
        options: ["Bicuspid (Mitral) Valve", "Tricuspid Valve", "Pulmonary Valve", "Pericardium"],
        correct: "Bicuspid (Mitral) Valve",
        cisceTip: "Closure of Tricuspid & Bicuspid valves produces the 'LUBB' heart sound."
      },
      {
        num: 4,
        x: 66,
        y: 72,
        prompt: "Thickest-walled muscular chamber pumping oxygenated blood to the entire body",
        options: ["Left Ventricle", "Right Ventricle", "Left Atrium", "Right Atrium"],
        correct: "Left Ventricle",
        cisceTip: "Must pump blood at high pressure to distant organs via the Aorta."
      },
      {
        num: 5,
        x: 54,
        y: 18,
        prompt: "Largest artery arising from the Left Ventricle carrying oxygenated blood",
        options: ["Aorta", "Pulmonary Artery", "Vena Cava", "Pulmonary Vein"],
        correct: "Aorta",
        cisceTip: "Its opening is guarded by aortic semilunar valves (producing 'DUP' sound)."
      }
    ]
  },
  {
    id: "chem-haber-1",
    subjectSlug: "chemistry",
    subjectName: "Chemistry",
    title: "Haber's Process — Manufacture of Ammonia (NH₃)",
    chapter: "Study of Compounds — Ammonia",
    cisceRule:
      "Always state the exact ratio (N₂ : H₂ = 1 : 3), temperature (450–500°C), pressure (200–900 atm), finely divided Fe catalyst, and Mo promoter.",
    schematicType: "haber_process",
    pins: [
      {
        num: 1,
        x: 16,
        y: 44,
        prompt: "Exact volume ratio of dry Nitrogen and Hydrogen gas entering the compressor",
        options: ["1 : 3 (N₂ : H₂)", "3 : 1 (N₂ : H₂)", "1 : 1 (N₂ : H₂)", "2 : 3 (N₂ : H₂)"],
        correct: "1 : 3 (N₂ : H₂)",
        cisceTip: "Balanced equation: N₂ + 3H₂ ⇌ 2NH₃ + Δ (exothermic)."
      },
      {
        num: 2,
        x: 42,
        y: 44,
        prompt: "High pressure maintained inside the Compressor Pump",
        options: ["200 – 900 atm", "1 – 2 atm", "10 – 20 atm", "50 atm"],
        correct: "200 – 900 atm",
        cisceTip: "High pressure favours forward reaction since 4 volumes shrink to 2 volumes."
      },
      {
        num: 3,
        x: 66,
        y: 44,
        prompt: "Catalyst & Promoter packed inside the Catalytic Chamber at 450–500°C",
        options: [
          "Finely divided Iron (Fe) + Molybdenum (Mo)",
          "Vanadium pentoxide (V₂O₅)",
          "Platinum-Rhodium gauze",
          "Concentrated H₂SO₄"
        ],
        correct: "Finely divided Iron (Fe) + Molybdenum (Mo)",
        cisceTip: "Fe is the catalyst; Mo (or Al₂O₃) acts as promoter to increase efficiency."
      },
      {
        num: 4,
        x: 86,
        y: 62,
        prompt: "Method used in the Condenser to separate Ammonia from unreacted N₂ and H₂",
        options: [
          "Liquefaction (cooling under pressure)",
          "Passing through quicklime",
          "Fractional distillation at 100°C",
          "Electrolysis"
        ],
        correct: "Liquefaction (cooling under pressure)",
        cisceTip: "NH₃ liquefies easily; unreacted N₂ and H₂ are recirculated back to the chamber."
      }
    ]
  },
  {
    id: "chem-contact-2",
    subjectSlug: "chemistry",
    subjectName: "Chemistry",
    title: "Contact Process — Manufacture of Sulphuric Acid (H₂SO₄)",
    chapter: "Study of Compounds — Sulphuric Acid",
    cisceRule:
      "NEVER dissolve SO₃ directly in water (exothermic mist forms!). Always absorb SO₃ in conc. H₂SO₄ to form Oleum (H₂S₂O₇), then dilute.",
    schematicType: "contact_process",
    pins: [
      {
        num: 1,
        x: 16,
        y: 44,
        prompt: "Gas produced in the Pyrite Burner by roasting iron pyrites (FeS₂) or burning sulphur",
        options: ["Sulphur Dioxide (SO₂)", "Hydrogen Sulphide (H₂S)", "Ammonia (NH₃)", "Nitric Oxide (NO)"],
        correct: "Sulphur Dioxide (SO₂)",
        cisceTip: "Equation: S + O₂ → SO₂ (or 4FeS₂ + 11O₂ → 2Fe₂O₃ + 8SO₂)."
      },
      {
        num: 2,
        x: 44,
        y: 44,
        prompt: "Catalyst used in the Contact Tower at 450–500°C and 1–2 atm to oxidize SO₂ to SO₃",
        options: [
          "Vanadium Pentoxide (V₂O₅)",
          "Finely divided Iron (Fe)",
          "Nickel (Ni)",
          "Manganese Dioxide (MnO₂)"
        ],
        correct: "Vanadium Pentoxide (V₂O₅)",
        cisceTip: "V₂O₅ is preferred over Platinum because it is cheaper and less easily poisoned."
      },
      {
        num: 3,
        x: 70,
        y: 44,
        prompt: "Fuming compound formed when SO₃ is absorbed in 98% concentrated H₂SO₄",
        options: ["Oleum (H₂S₂O₇)", "Sulphurous Acid (H₂SO₃)", "Aqua Regia", "Gypsum"],
        correct: "Oleum (H₂S₂O₇)",
        cisceTip: "SO₃ + H₂SO₄ → H₂S₂O₇ (Pyrosulphuric acid / Oleum)."
      },
      {
        num: 4,
        x: 86,
        y: 62,
        prompt: "Final step in the Dilution Tank to obtain concentrated H₂SO₄ from Oleum",
        options: [
          "Controlled addition of calculated water (H₂O)",
          "Passing chlorine gas",
          "Heating to 900°C",
          "Neutralizing with NaOH"
        ],
        correct: "Controlled addition of calculated water (H₂O)",
        cisceTip: "H₂S₂O₇ + H₂O → 2H₂SO₄."
      }
    ]
  }
];

function DrillSchematic({
  drill,
  selected,
  submitted
}: {
  drill: DiagramDrill;
  selected: Record<number, string>;
  submitted: boolean;
}) {
  return (
    <div className="relative mx-auto aspect-[16/10] w-full max-w-2xl overflow-hidden rounded-3xl border border-slate-200 bg-gradient-to-br from-slate-50 via-white to-indigo-50/50 shadow-inner">
      <svg viewBox="0 0 100 62" className="h-full w-full" aria-label={drill.title}>
        {(drill.schematicType === "india_map" || drill.schematicType === "india_soils") && (
          <g fill="#eef2ff" stroke="#6366f1" strokeWidth="0.6">
            <path d="M32,6 L42,8 L45,16 L54,20 L65,24 L76,22 L80,28 L72,33 L64,36 L60,46 L50,53 L42,58 L37,55 L32,46 L25,40 L18,34 L22,26 L26,18 Z" />
            {drill.schematicType === "india_map" ? (
              <>
                <path d="M36,14 Q48,22 62,25" fill="none" stroke="#38bdf8" strokeWidth="0.8" />
                <path d="M27,30 L28,47" fill="none" stroke="#b45309" strokeWidth="0.9" strokeDasharray="1.5,1" />
              </>
            ) : (
              <>
                <ellipse cx="36" cy="36" rx="9" ry="7" fill="#cbd5e1" stroke="#475569" strokeWidth="0.5" opacity="0.6" />
                <path d="M14,50 Q20,44 26,38" fill="none" stroke="#0284c7" strokeWidth="1" strokeDasharray="1.5,1" />
              </>
            )}
          </g>
        )}

        {drill.schematicType === "convex_lens" && (
          <g>
            <line x1="6" y1="31" x2="94" y2="31" stroke="#64748b" strokeWidth="0.5" strokeDasharray="1.5,1" />
            <path d="M50,10 Q55,31 50,52 Q45,31 50,10 Z" fill="#dbeafe" stroke="#2563eb" strokeWidth="0.7" />
            <line x1="18" y1="31" x2="18" y2="20" stroke="#0f172a" strokeWidth="1.1" />
            <line x1="18" y1="20" x2="50" y2="20" stroke="#4f46e5" strokeWidth="0.7" />
            <line x1="50" y1="20" x2="84" y2="42" stroke="#4f46e5" strokeWidth="0.7" />
            <line x1="18" y1="20" x2="84" y2="42" stroke="#0ea5e9" strokeWidth="0.7" />
            <line x1="84" y1="31" x2="84" y2="42" stroke="#e11d48" strokeWidth="1.1" />
          </g>
        )}

        {drill.schematicType === "dc_motor" && (
          <g>
            <rect x="8" y="16" width="18" height="24" rx="2" fill="#fee2e2" stroke="#dc2626" strokeWidth="0.8" />
            <rect x="74" y="16" width="18" height="24" rx="2" fill="#dbeafe" stroke="#2563eb" strokeWidth="0.8" />
            <text x="17" y="30" textAnchor="middle" fontSize="6" fontWeight="bold" fill="#991b1b">N</text>
            <text x="83" y="30" textAnchor="middle" fontSize="6" fontWeight="bold" fill="#1e40af">S</text>
            <rect x="34" y="14" width="32" height="22" rx="2" fill="none" stroke="#d97706" strokeWidth="1.3" />
            <path d="M44,42 A6,6 0 0 1 49,38" fill="none" stroke="#4f46e5" strokeWidth="1.5" />
            <path d="M51,38 A6,6 0 0 1 56,42" fill="none" stroke="#4f46e5" strokeWidth="1.5" />
            <rect x="36" y="42" width="7" height="5" fill="#334155" />
            <rect x="57" y="42" width="7" height="5" fill="#334155" />
            <line x1="39" y1="47" x2="39" y2="54" stroke="#334155" strokeWidth="0.8" />
            <line x1="60" y1="47" x2="60" y2="54" stroke="#334155" strokeWidth="0.8" />
            <line x1="39" y1="54" x2="60" y2="54" stroke="#334155" strokeWidth="0.8" />
          </g>
        )}

        {drill.schematicType === "nephron" && (
          <g fill="none" strokeWidth="1.2">
            <path d="M16,12 C12,20 14,28 24,26" stroke="#2563eb" />
            <circle cx="25" cy="18" r="5" fill="#fecdd3" stroke="#e11d48" strokeWidth="0.8" />
            <path d="M24,26 C32,20 38,28 46,22 C52,18 52,48 54,48 C58,48 60,22 68,24 C74,26 78,24 82,24" stroke="#0d9488" />
            <line x1="82" y1="12" x2="82" y2="54" stroke="#0284c7" strokeWidth="1.8" />
          </g>
        )}

        {drill.schematicType === "human_heart" && (
          <g>
            <path
              d="M50,54 C30,44 24,28 32,18 C39,10 48,14 50,20 C52,14 61,10 68,18 C76,28 70,44 50,54 Z"
              fill="#ffe4e6"
              stroke="#e11d48"
              strokeWidth="1.1"
            />
            <line x1="50" y1="19" x2="50" y2="52" stroke="#be123c" strokeWidth="1.2" />
            <line x1="30" y1="32" x2="70" y2="32" stroke="#be123c" strokeWidth="0.8" strokeDasharray="1.5,1" />
            <path d="M52,18 C52,8 62,8 64,16" fill="none" stroke="#dc2626" strokeWidth="1.6" />
          </g>
        )}

        {(drill.schematicType === "haber_process" || drill.schematicType === "contact_process") && (
          <g>
            <rect x="8" y="20" width="18" height="16" rx="3" fill="#e0f2fe" stroke="#0284c7" strokeWidth="0.7" />
            <rect x="33" y="20" width="18" height="16" rx="3" fill="#ede9fe" stroke="#7c3aed" strokeWidth="0.7" />
            <rect x="57" y="18" width="18" height="20" rx="3" fill="#fef3c7" stroke="#d97706" strokeWidth="0.7" />
            <rect x="79" y="28" width="14" height="20" rx="3" fill="#dcfce7" stroke="#16a34a" strokeWidth="0.7" />
            <line x1="26" y1="28" x2="33" y2="28" stroke="#334155" strokeWidth="0.9" />
            <line x1="51" y1="28" x2="57" y2="28" stroke="#334155" strokeWidth="0.9" />
            <line x1="75" y1="28" x2="86" y2="28" stroke="#334155" strokeWidth="0.9" />
          </g>
        )}

        {drill.schematicType === "custom_blueprint" && (
          <g>
            <defs>
              <pattern id="grid" width="8" height="8" patternUnits="userSpaceOnUse">
                <path d="M 8 0 L 0 0 0 8" fill="none" stroke="#cbd5e1" strokeWidth="0.25" />
              </pattern>
            </defs>
            <rect width="100" height="62" fill="url(#grid)" />
            <rect x="10" y="10" width="80" height="42" rx="4" fill="#eef2ff" fillOpacity="0.45" stroke="#6366f1" strokeWidth="0.6" strokeDasharray="2,1.5" />
            <text x="50" y="57" textAnchor="middle" fontSize="3.2" fill="#475569" fontWeight="bold">
              AI PRACTICE SCHEMATIC — {drill.chapter.toUpperCase()}
            </text>
          </g>
        )}
      </svg>

      {/* Numbered Interactive Pin Markers */}
      {drill.pins.map((pin) => {
        const picked = selected[pin.num];
        const isCorrect = submitted && picked === pin.correct;
        const isWrong = submitted && picked !== pin.correct;
        return (
          <div
            key={pin.num}
            style={{ left: `${pin.x}%`, top: `${pin.y}%` }}
            className={`absolute -translate-x-1/2 -translate-y-1/2 flex h-7 w-7 items-center justify-center rounded-full text-xs font-extrabold shadow-md ring-2 ring-white transition ${
              isCorrect
                ? "bg-emerald-600 text-white"
                : isWrong
                  ? "bg-rose-600 text-white"
                  : picked
                    ? "bg-brand-600 text-white"
                    : "bg-slate-900 text-white"
            }`}
            title={`Pin ${pin.num}: ${pin.prompt}`}
          >
            {pin.num}
          </div>
        );
      })}
    </div>
  );
}

export function DiagramDrillsClient({ initialAttempts }: { initialAttempts: any[] }) {
  const [drills, setDrills] = useState<DiagramDrill[]>(BUILTIN_DRILLS);
  const [activeDrill, setActiveDrill] = useState<DiagramDrill>(BUILTIN_DRILLS[0]);
  const [selected, setSelected] = useState<Record<number, string>>({});
  const [submitted, setSubmitted] = useState(false);
  const [attempts, setAttempts] = useState<any[]>(initialAttempts);

  // Custom AI Drill Generator state
  const [customSubject, setCustomSubject] = useState("biology");
  const [customTopic, setCustomTopic] = useState("");
  const [generating, setGenerating] = useState(false);
  const [genError, setGenError] = useState<string | null>(null);

  function selectDrill(d: DiagramDrill) {
    setActiveDrill(d);
    setSelected({});
    setSubmitted(false);
  }

  async function handleGenerateCustom() {
    if (!customTopic.trim()) {
      setGenError("Enter any ICSE diagram or map topic first.");
      return;
    }
    setGenerating(true);
    setGenError(null);
    try {
      const res = await fetch("/api/extras/drills", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "generate",
          subject_slug: customSubject,
          topic: customTopic.trim()
        })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not generate custom drill");
      if (data.drill) {
        setDrills((prev) => [data.drill, ...prev]);
        selectDrill(data.drill);
        setCustomTopic("");
      }
    } catch (err) {
      setGenError(err instanceof Error ? err.message : "Failed to generate custom drill");
    } finally {
      setGenerating(false);
    }
  }

  async function handleSubmit() {
    setSubmitted(true);
    const score = activeDrill.pins.filter((p) => selected[p.num] === p.correct).length;
    try {
      const res = await fetch("/api/extras/drills", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          subject_slug: activeDrill.subjectSlug,
          drill_id: activeDrill.id,
          drill_title: activeDrill.title,
          score,
          total: activeDrill.pins.length
        })
      });
      const data = await res.json();
      if (res.ok && data.attempt) {
        setAttempts((prev) => [data.attempt, ...prev]);
      }
    } catch {
      // non-blocking
    }
  }

  const score = activeDrill.pins.filter((p) => selected[p.num] === p.correct).length;
  const allAnswered = activeDrill.pins.every((p) => Boolean(selected[p.num]));

  return (
    <div className="space-y-6">
      {/* Custom AI Diagram/Map Drill Generator */}
      <section className="glass-card rounded-3xl p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="flex items-center gap-1.5 text-sm font-extrabold text-slate-900">
              <Wand2 className="h-4 w-4 text-brand-600" /> AI Custom Diagram &amp; Map Drill
              Generator
            </h2>
            <p className="text-xs text-slate-600">
              Need a diagram not listed below (e.g. Human Eye, AC Generator, Ostwald Process,
              Electrolysis of Water)? Generate a 5-pin CISCE drill instantly.
            </p>
          </div>
          <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-[10px] font-bold text-indigo-700">
            AI practice drill
          </span>
        </div>

        <div className="grid gap-2.5 sm:grid-cols-4">
          <select
            value={customSubject}
            onChange={(e) => setCustomSubject(e.target.value)}
            className="glass-input text-xs font-semibold"
          >
            <option value="biology">Biology</option>
            <option value="physics">Physics</option>
            <option value="chemistry">Chemistry</option>
            <option value="geography">Geography</option>
          </select>
          <input
            type="text"
            value={customTopic}
            onChange={(e) => setCustomTopic(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") handleGenerateCustom();
            }}
            placeholder="e.g. Human Eye, AC Generator, Ostwald Process..."
            className="glass-input text-xs sm:col-span-2"
          />
          <button
            type="button"
            disabled={generating}
            onClick={handleGenerateCustom}
            className="btn-primary text-xs"
          >
            {generating ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin" /> Building...
              </>
            ) : (
              <>
                <Sparkles className="h-3.5 w-3.5" /> Generate Drill
              </>
            )}
          </button>
        </div>

        {genError && (
          <p className="rounded-xl bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700">
            {genError}
          </p>
        )}
      </section>

      {/* Drill Picker (8 Built-In + Any Generated Custom Drills) */}
      <section className="glass-card rounded-3xl p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-extrabold text-slate-900">
              Select a CISCE Diagram or India Map Drill ({drills.length})
            </h2>
            <p className="text-xs text-slate-600">
              Identify every numbered callout pin accurately and learn exact CISCE examiner drawing
              &amp; labeling rules.
            </p>
          </div>
        </div>

        <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
          {drills.map((d) => {
            const active = d.id === activeDrill.id;
            return (
              <button
                key={d.id}
                type="button"
                onClick={() => selectDrill(d)}
                className={`rounded-2xl p-3.5 text-left transition ${
                  active
                    ? "bg-brand-600 text-white shadow-glow"
                    : "bg-white/85 text-slate-800 ring-1 ring-slate-200 hover:bg-white"
                }`}
              >
                <span
                  className={`text-[10px] font-bold uppercase tracking-wider ${
                    active ? "text-indigo-100" : "text-brand-600"
                  }`}
                >
                  {d.subjectName} • {d.pins.length} Pins
                </span>
                <p className="mt-1 text-xs font-extrabold">{d.title}</p>
              </button>
            );
          })}
        </div>
      </section>

      {/* Active Drill Workspace */}
      <section className="glass-card rounded-3xl p-5 sm:p-6 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <span className="inline-flex items-center gap-1 rounded-lg bg-brand-50 px-2.5 py-0.5 text-[11px] font-bold text-brand-700">
              <Compass className="h-3 w-3" /> {activeDrill.subjectName} • {activeDrill.chapter}
            </span>
            <h3 className="mt-1 text-lg font-extrabold text-slate-900">{activeDrill.title}</h3>
          </div>
          {submitted && (
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-50 px-3 py-1.5 text-xs font-extrabold text-emerald-800 ring-1 ring-emerald-200">
                <Award className="h-4 w-4 text-emerald-600" />
                Score: {score} / {activeDrill.pins.length} (
                {Math.round((score / activeDrill.pins.length) * 100)}%)
              </span>
              <button
                type="button"
                onClick={() => {
                  setSelected({});
                  setSubmitted(false);
                }}
                className="btn-secondary py-1.5 text-xs"
              >
                <RotateCcw className="h-3.5 w-3.5" /> Retry
              </button>
            </div>
          )}
        </div>

        {/* Visual Pin Schematic */}
        <DrillSchematic drill={activeDrill} selected={selected} submitted={submitted} />

        {/* CISCE Examiner Rule */}
        <div className="rounded-2xl bg-amber-50/85 px-4 py-3 text-xs text-amber-950 ring-1 ring-amber-200/80">
          <strong>CISCE Examiner Labeling Rule:</strong> {activeDrill.cisceRule}
        </div>

        {/* Pin Questions */}
        <div className="grid gap-3 md:grid-cols-2">
          {activeDrill.pins.map((pin) => {
            const picked = selected[pin.num];
            const isCorrect = submitted && picked === pin.correct;
            return (
              <div
                key={pin.num}
                className="rounded-2xl bg-white/90 p-4 ring-1 ring-slate-200/80 space-y-2.5"
              >
                <div className="flex items-start gap-2">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-slate-900 text-[11px] font-extrabold text-white">
                    {pin.num}
                  </span>
                  <p className="text-xs font-bold text-slate-900">{pin.prompt}</p>
                </div>

                <div className="grid gap-1.5 sm:grid-cols-2">
                  {pin.options.map((opt) => {
                    const isPicked = picked === opt;
                    const showRight = submitted && opt === pin.correct;
                    const showWrong = submitted && isPicked && opt !== pin.correct;
                    return (
                      <button
                        key={opt}
                        type="button"
                        disabled={submitted}
                        onClick={() => setSelected((prev) => ({ ...prev, [pin.num]: opt }))}
                        className={`rounded-xl border px-2.5 py-2 text-left text-[11px] font-semibold transition ${
                          showRight
                            ? "border-emerald-400 bg-emerald-50 text-emerald-900"
                            : showWrong
                              ? "border-rose-400 bg-rose-50 text-rose-900"
                              : isPicked
                                ? "border-brand-500 bg-brand-50 text-brand-900 ring-1 ring-brand-400"
                                : "border-slate-200 bg-white text-slate-700 hover:border-brand-300"
                        }`}
                      >
                        {opt}
                      </button>
                    );
                  })}
                </div>

                {submitted && (
                  <div
                    className={`flex items-start gap-1.5 rounded-xl px-2.5 py-2 text-[11px] ${
                      isCorrect ? "bg-emerald-50 text-emerald-900" : "bg-rose-50 text-rose-900"
                    }`}
                  >
                    {isCorrect ? (
                      <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />
                    ) : (
                      <XCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rose-600" />
                    )}
                    <span>
                      <strong>{isCorrect ? "Correct!" : `Answer: ${pin.correct}.`}</strong>{" "}
                      {pin.cisceTip}
                    </span>
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {!submitted && (
          <button
            type="button"
            disabled={!allAnswered}
            onClick={handleSubmit}
            className="btn-primary text-xs disabled:opacity-50"
          >
            <Sparkles className="h-4 w-4" /> Check All {activeDrill.pins.length} Labels &amp; Save
            Score
          </button>
        )}
      </section>

      {/* Past Drill Attempts */}
      {attempts.length > 0 && (
        <section className="glass-card rounded-3xl p-5 space-y-2.5">
          <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-600">
            Recent Diagram &amp; Map Drill Scores ({attempts.length})
          </h3>
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {attempts.slice(0, 6).map((a) => (
              <div
                key={a.id}
                className="flex items-center justify-between rounded-2xl bg-white/85 px-3.5 py-2.5 text-xs ring-1 ring-slate-200/70"
              >
                <div className="min-w-0 pr-2">
                  <p className="truncate font-bold text-slate-900">{a.drill_title}</p>
                  <p className="text-[10px] text-slate-500">{a.subject_name}</p>
                </div>
                <span className="shrink-0 rounded-lg bg-emerald-50 px-2 py-0.5 font-extrabold text-emerald-700">
                  {a.score}/{a.total} ({Math.round(Number(a.percentage))}%)
                </span>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
