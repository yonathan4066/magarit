import type {
  Arrow,
  DecalSide,
  DecalType,
  Journey,
  LightingMode,
  SignStyle,
} from "@/lib/agent/types";

/** Built-in illustrated backdrops (original line-art, never photos) + customer photo. */
export type SceneKind =
  | "storefront"
  | "fence"
  | "facade"
  | "parking-indoor"
  | "parking-outdoor"
  | "lobby"
  | "shopwindow"
  | "photo";

export type MaterialLook =
  | "aluminium"
  | "alucobond"
  | "acrylic"
  | "vinyl"
  | "glass"
  | "metal"
  | "pvc"
  | "wood";

export type ColorTemperature = 3000 | 4000 | 6500;

/** Everything a renderer needs to draw ONE sign, in real centimetres. */
export interface SignRender {
  style: SignStyle;
  text: string;
  subtext?: string;
  arrow: Arrow;
  /** envelope of the sign in cm (what the customer specified, or defaults) */
  widthCm: number;
  heightCm: number;
  /** true when one or both dimensions are defaults (not given by the customer) */
  assumedDims: boolean;
  /** face / letters colour */
  fg: string;
  /** panel / box / banner background colour (letters: unused → wall shows through) */
  bg: string;
  /** trims, returns, stripes */
  accent: string;
  /** letter return (side wall) colour for 3D letters */
  returnColor: string;
  material: MaterialLook;
  materialLabel: string;
  lighting: LightingMode;
  temperatureK: ColorTemperature;
  /** colour of emitted light at night (face colour / LED tint) */
  glow: string;
  /** physical depth of letters / box in cm (drawn as an oblique return) */
  depthCm: number;
  /** distance from wall (standoffs / halo gap) in cm */
  standoffCm: number;
  /** font size in cm and baseline offsets, fitted to the envelope */
  font: {
    sizeCm: number;
    weight: number;
    subSizeCm: number;
    letterHeightCm: number;
  };
  /** customer logo (same-origin url / blob / data url) */
  logoUrl?: string;
  /** the logo's own width / height, when the upload recorded it — sizes its box so it is never a thumbnail */
  logoAspect?: number;
  /**
   * The customer's own print-ready artwork. An image is drawn on the sign face as-is; any other file
   * (PDF, AI, EPS…) becomes a neutral placard naming the file. Never "שם העסק" when the design is theirs.
   */
  artwork?: { kind: "image"; url: string; name: string } | { kind: "file"; name?: string };
  /** true when the material is a style default (the customer did not choose one) */
  assumedMaterial?: boolean;
  /** banner-only finishing */
  grommets: boolean;
  reflective: boolean;
  /**
   * Window decal (style "window-decal"): widthCm × heightCm is ONE pane; the group is `panes` panes side by side,
   * `mullionCm` apart (see decalEnvelope). Only present for window decals.
   */
  decal?: SignDecal;
}

export interface SignDecal {
  type: DecalType;
  side: DecalSide;
  /** panes the customer ordered (project quantity) */
  panes: number;
  /** panes drawn side by side (capped so each stays legible) */
  drawnPanes: number;
  /** frosted film with no clear lettering */
  plain: boolean;
  /** the film type / side were not chosen yet (drawn as an example) */
  assumedType: boolean;
  assumedSide: boolean;
  mullionCm: number;
}

export interface SceneCamera {
  /** viewBox in cm (world coords: x centred on the façade, y = 0 at ground, negative = up) */
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface ScenePhoto {
  url: string;
  width: number;
  height: number;
}

export interface SceneSpec {
  kind: SceneKind;
  journey: Journey;
  sign: SignRender;
  /** sign centre in world cm (or photo px for kind=photo) */
  signX: number;
  signY: number;
  camera: SceneCamera;
  /** output aspect (w/h) */
  aspect: number;
  /** how many output px one cm occupies at the reference export width (1600px) */
  pxPerCm: number;
  /** honest scale reference drawn in the scene */
  reference: {
    kind: "door" | "person" | "car" | "none";
    label: string;
    heightCm: number;
  };
  /** human-scale figures placed in free space next to the sign (world cm x of the figure's centre) */
  figures: SceneFigure[];
  photo?: ScenePhoto;
  environment: "indoor" | "outdoor";
  /** short Hebrew notes shown next to the stage (assumptions / honesty) */
  notes: string[];
}

export interface SceneFigure {
  kind: "person" | "car";
  x: number;
  /** face left instead of right */
  flip?: boolean;
}

export interface SignPlacement {
  /** centre, as fractions of the photo width / height */
  cx: number;
  cy: number;
  /** sign width as a fraction of the photo width */
  w: number;
}

export interface DesignVariant {
  id: string;
  label: string;
  description: string;
  patch: {
    style: SignStyle;
    colors: { foreground: string; background: string; accent?: string };
    material: string;
    lighting: LightingMode;
    variant: number;
    /** window decals: the film the alternative uses */
    decal?: { type: DecalType; side?: DecalSide; plain?: boolean };
  };
}
