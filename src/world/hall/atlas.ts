// A first mip of every hall surface, packed in a single 1024 by 512 WebP.
// Each tile has its own canvas so mipmaps and wrapping stay independent.
export const tiles = {
  leather: [0, 0, 512, 512],
  'leather-n': [512, 0, 256, 256],
  timber: [768, 0, 256, 256],
  standard: [512, 256, 128, 256],
  'granite-low': [640, 256, 128, 128],
  'stone-low': [640, 384, 128, 128],
  ridge5: [768, 256, 128, 96],
  ridge0: [896, 256, 128, 96],
  ridge1: [768, 352, 128, 96]
} as const;
