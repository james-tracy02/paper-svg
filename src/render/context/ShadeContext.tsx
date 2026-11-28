import { createContext, useContext } from "react";

/**
 * Shades a sprite color: the color in shadow. Sprite slots set with `setShadowColorOf` paint as this shade of their
 * source slot. A consumer supplies its own via {@link ShadeProvider} (e.g. a character's shadow tone over the
 * color); without one, those slots show their source color unshaded.
 */
export type Shade = (color: string) => string;

const ShadeContext = createContext<Shade | undefined>(undefined);

export const ShadeProvider = ShadeContext.Provider;

export const useShade = (): Shade | undefined => useContext(ShadeContext);
