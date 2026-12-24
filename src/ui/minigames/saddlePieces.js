// Les pièces de l'équipement pour la scène où l'on selle (saddle3d.js) : le tapis se pose d'abord, la selle ensuite.
// Les sangles du jeu restent cachées : la scène refait la sienne sur la peau, et la serre.

/** Range les pièces de gearModels.buildGear : { pad, saddle, girths } (girths : aussi dans saddle, à cacher). */
export function saddlePieces(meshes) {
  const isPad = (mesh) => !!mesh.userData.isPad;
  const last = meshes.at(-1); // (la sangle : toujours posée en dernier)
  return {
    pad: meshes.filter(isPad),
    saddle: meshes.filter((mesh) => !isPad(mesh)),
    girths: meshes.filter((mesh) => mesh === last || mesh.userData.girthBuckle),
  };
}
