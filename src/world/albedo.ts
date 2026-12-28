import { ShaderChunk } from 'three';

// Chrome on Metal can spend an entire frame uploading a 2048² sRGB texture.
// Keep the encoded samples in RGBA8 and expand the colour before PBR shading.
// Only the two large leather charts opt into this path.
export const leatherColour = ShaderChunk.map_fragment.replace(
  'texture2D( map, vMapUv )',
  'sRGBTransferEOTF( texture2D( map, vMapUv ) )'
);
