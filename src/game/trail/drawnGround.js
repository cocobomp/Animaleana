// Le sol tel qu'il est dessiné : de grands triangles entre des sommets espacés de 2,5 m. world.heightAt, lui, suit la
// colline exacte : une eau ou des galets posés à deux centimètres y perçaient l'herbe par endroits.

const clamp = (v, max) => Math.min(max, Math.max(0, v));

/** Rend (x, z) → la hauteur (m) du terrain dessiné de world ; sans terrain (tests), heightAt. */
export function drawnGround(world) {
  const geometry = world.ground?.mesh.geometry;
  const { width, widthSegments: cells } = geometry?.parameters ?? {};
  if (!cells) return (x, z) => world.heightAt(x, z);
  const { array } = geometry.attributes.position;
  const height = (i, j) => array[(j * (cells + 1) + i) * 3 + 1];
  return (x, z) => {
    const u = (x / width + 0.5) * cells;
    const v = (z / width + 0.5) * cells;
    const i = Math.floor(clamp(u, cells - 1));
    const j = Math.floor(clamp(v, cells - 1));
    const [right, down] = [u - i, v - j];
    const [east, south] = [height(i + 1, j), height(i, j + 1)];
    // (chaque carreau est coupé de son coin sud-ouest à son coin nord-est : PlaneGeometry)
    if (right + down <= 1) {
      const corner = height(i, j);
      return corner + (east - corner) * right + (south - corner) * down;
    }
    const corner = height(i + 1, j + 1);
    return corner + (south - corner) * (1 - right) + (east - corner) * (1 - down);
  };
}
