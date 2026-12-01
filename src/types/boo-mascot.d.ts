export {};

declare global {
  interface UnfoldMascotConfig {
    watchNetwork?: boolean;
    pageTransitions?: boolean;
    zIndex?: number;
  }

  interface UnfoldMascotApi {
    working(): void;
    done(ok?: boolean): void;
    ask(): void;
    home(): void;
    play(name: string): void;
    hide(): void;
    show(): void;
    gestures: string[];
  }

  interface Window {
    UnfoldMascotConfig?: UnfoldMascotConfig;
    UnfoldMascot?: UnfoldMascotApi;
    /** @deprecated Use UnfoldMascotConfig. */
    SightlineMascotConfig?: UnfoldMascotConfig;
    /** @deprecated Use UnfoldMascot. */
    SightlineMascot?: UnfoldMascotApi;
  }
}
