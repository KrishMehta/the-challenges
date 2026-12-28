import * as T from 'three';

import { tiles } from './atlas';

function slowStart() {
  // Only use the small atlas when this visit has actually been slow.
  // The engine is our largest module and finishes before the hall is built.
  const assets = performance.getEntriesByType('resource');
  return assets.some(r => r.duration > 360 && /\/build\/engine-[\w-]+\.mjs$/.test(r.name));
}

export function hallMaps() {
  const path = import.meta.env.BASE_URL + 'hall/';
  const images = new T.ImageLoader();
  const maps: Record<string, T.Texture> = {};
  const names = Object.keys(tiles) as Array<keyof typeof tiles>;
  for (const name of names) {
    const texture = (maps[name] = new T.Texture());
    if (name !== 'leather-n' && name !== 'leather') texture.colorSpace = T.SRGBColorSpace;
    if (!name.startsWith('ridge')) texture.wrapS = texture.wrapT = T.RepeatWrapping;
    texture.anisotropy = name.startsWith('leather') ? 8 : 2;
  }

  function set(name: keyof typeof tiles, image: HTMLImageElement | HTMLCanvasElement | ImageBitmap) {
    // The deck and the timber frame share an image, with different UVs.
    const target = maps[name];
    const copies = name === 'timber' ? [target, maps.deck] : [target];
    for (const copy of copies) {
      if (copy.image) copy.dispose();
      copy.needsUpdate = true;
    }
    target.image = image;
  }
  async function supply(name: keyof typeof tiles) {
    const image = await images.loadAsync(path + name + '.webp');
    // Keep the atlas in use through the decode of the 2K leather. Uploading
    // an undecoded image blocks the walk just as the other pair closes.
    if (streaming && typeof createImageBitmap === 'function') {
      const bitmap = await createImageBitmap(image, { imageOrientation: 'flipY', premultiplyAlpha: 'none' }).catch(
        () => null
      );
      if (bitmap) return set(name, bitmap);
    }
    set(name, image);
  }
  const full = async () => {
    await Promise.all(names.map(supply));
  };
  async function preview() {
    const atlas = await images.loadAsync(path + 'hall.webp');
    for (const name of names) {
      const [x, y, w, h] = tiles[name];
      const tile = document.createElement('canvas');
      tile.width = w;
      tile.height = h;
      tile.getContext('2d', { alpha: false })!.drawImage(atlas, x, y, w, h, 0, 0, w, h);
      set(name, tile);
    }
    coarse = true;
  }
  let coarse = false;
  async function refine() {
    if (!coarse) return;
    coarse = false;
    // Prioritize the playing surface. A missing detail map leaves that
    // tile's lower mip usable. The menu and the game stay interactive.
    const rest = names.filter(name => !name.startsWith('leather'));
    const mat = await Promise.allSettled([supply('leather'), supply('leather-n')]);
    const walls = await Promise.allSettled(rest.map(supply));
    if (mat.concat(walls).every(t => t.status === 'fulfilled')) performance.mark('hall-refined');
  }
  const streaming = slowStart();
  return { maps, ready: streaming ? preview().catch(full) : full(), refine, streaming };
}
