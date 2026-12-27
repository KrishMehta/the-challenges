/** House of the Eyrie. A blade flanked by two saw-edged wings. */
export const wing =
  'M103 74C94 47 79 30 57 22C39 15 18 15 1 3C9 18 17 25 34 33L28 34L15 30C22 40 35 53 53 55L44 58L32 56C45 69 60 73 74 72L66 76L55 76C72 87 89 88 100 81C90 80 84 76 82 67L79 53L86 58L93 71L99 78Z M80 48C61 28 42 32 22 17C41 25 57 19 80 48Z M73 55Q50 36 36 38Q48 45 66 52L70 66L61 55L49 52Q56 60 77 68Z';
export const blade =
  'M110 2L116 28L113 48L114 63L126 48L121 69L115 79L115 91L110 116L105 91L105 79L99 69L94 48L106 63L107 48L104 28ZM110 57L108 72L110 95L112 72Z';
export const crest = (color = 'currentColor') =>
  `<svg aria-hidden="true" viewBox="0 0 220 118" fill="${color}" fill-rule="evenodd"><path d="${wing}"/><path transform="translate(220) scale(-1 1)" d="${wing}"/><path d="${blade}"/></svg>`;

