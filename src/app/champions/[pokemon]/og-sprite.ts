import { MEGA_BY_SLUG } from "@/lib/data/mega-pokemon";

/**
 * Sprite species for a Mega guide's og:image.
 *
 * The route slug is "mega-garchomp" but Showdown names the sprite after the
 * data key, "garchomp-mega". Slugging the route param directly asked for
 * `home/mega-garchomp.png`, which 404s, so every card rendered without a sprite.
 */
export function megaGuideSpecies(routeSlug: string): string {
  return MEGA_BY_SLUG.get(routeSlug)?.dataKey ?? routeSlug;
}
